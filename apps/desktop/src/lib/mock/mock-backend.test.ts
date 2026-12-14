import { beforeEach, describe, expect, it, vi } from "vitest";

type Invoke = (command: string, args?: unknown) => Promise<unknown>;

let invoke: Invoke;

const paragraph = (text: string) => ({
  type: "paragraph",
  content: text ? [{ type: "text", text }] : [],
});

async function freshBackend() {
  vi.resetModules();
  localStorage.clear();
  const module = await import("@/lib/mock/mock-backend");
  invoke = module.mockInvoke;
}

async function openDemoProject() {
  await invoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
  const workspace = (await invoke("get_workspace")) as {
    documents: Array<{ id: string; title: string }>;
  };
  const chapter = workspace.documents[0];
  if (!chapter) throw new Error("The demo project should contain a chapter.");
  return chapter;
}

describe("mock backend", () => {
  beforeEach(async () => {
    await freshBackend();
  });

  it("seeds a demo project and lists it as recent", async () => {
    const recents = (await invoke("list_recent_projects")) as Array<{ name: string }>;
    expect(recents.map((project) => project.name)).toContain("The Cartographer's Daughter");
  });

  it("creates a project with an empty workspace", async () => {
    const project = (await invoke("create_project", {
      input: { name: "Salt & Iron", parentDirectory: "~/Documents" },
    })) as { id: string; name: string; path: string };
    expect(project.name).toBe("Salt & Iron");
    expect(project.path).toBe("~/Documents/Salt & Iron");

    const workspace = (await invoke("get_workspace")) as {
      project: { id: string };
      books: unknown[];
      documents: unknown[];
    };
    expect(workspace.project.id).toBe(project.id);
    expect(workspace.books).toHaveLength(0);
    expect(workspace.documents).toHaveLength(0);
  });

  it("rejects duplicate project paths and empty names", async () => {
    await expect(
      invoke("create_project", { input: { name: "  ", parentDirectory: "~" } }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await expect(
      invoke("create_project", {
        input: {
          name: "The Cartographer's Daughter",
          parentDirectory: "~/Documents/Writer Copilot",
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
  });

  it("autosaves a recovery draft, recovers it, and commits it", async () => {
    const chapter = await openDemoProject();
    const loaded = (await invoke("load_document", { documentId: chapter.id })) as {
      revisionId: string;
    };

    const content = JSON.stringify({
      type: "doc",
      content: [paragraph("A new sentence arrives.")],
    });

    const draft = (await invoke("save_draft", {
      input: {
        documentId: chapter.id,
        contentJson: content,
        baseRevisionId: loaded.revisionId,
      },
    })) as { pendingRecovery: boolean; wordCount: number };
    expect(draft.pendingRecovery).toBe(true);
    expect(draft.wordCount).toBe(4);

    const recovered = (await invoke("load_document", { documentId: chapter.id })) as {
      recovered: boolean;
      contentJson: string;
      revisionId: string;
    };
    expect(recovered.recovered).toBe(true);
    expect(recovered.contentJson).toBe(content);

    const revision = (await invoke("commit_revision", {
      input: {
        documentId: chapter.id,
        contentJson: content,
        baseRevisionId: recovered.revisionId,
        reason: "manual",
      },
    })) as { revisionNumber: number };
    expect(revision.revisionNumber).toBe(2);

    const committed = (await invoke("load_document", { documentId: chapter.id })) as {
      recovered: boolean;
    };
    expect(committed.recovered).toBe(false);
  });

  it("rejects a commit based on a stale revision", async () => {
    const chapter = await openDemoProject();
    await expect(
      invoke("commit_revision", {
        input: {
          documentId: chapter.id,
          contentJson: JSON.stringify({ type: "doc", content: [paragraph("stale")] }),
          baseRevisionId: "not-the-current-revision",
          reason: "manual",
        },
      }),
    ).rejects.toMatchObject({ code: "revision_conflict" });
  });

  it("creates snapshots and restores them as a new revision", async () => {
    const chapter = await openDemoProject();

    const revisionsBefore = (await invoke("list_revisions", {
      documentId: chapter.id,
    })) as Array<{ id: string; revisionNumber: number }>;
    const original = revisionsBefore.find((revision) => revision.revisionNumber === 1);
    if (!original) throw new Error("The demo chapter should have a first revision.");
    const originalContent = (await invoke("get_revision_content", {
      revisionId: original.id,
    })) as { contentJson: string };

    const snapshot = (await invoke("create_snapshot", {
      input: { documentId: chapter.id, name: "Opening image", revisionId: original.id },
    })) as { id: string; revisionNumber: number };
    expect(snapshot.revisionNumber).toBe(1);

    const next = JSON.stringify({
      type: "doc",
      content: [paragraph("An edited opening.")],
    });
    await invoke("commit_revision", {
      input: {
        documentId: chapter.id,
        contentJson: next,
        baseRevisionId: original.id,
        reason: "manual",
      },
    });

    const restored = (await invoke("restore_snapshot", {
      snapshotId: snapshot.id,
    })) as { contentJson: string };
    expect(restored.contentJson).toBe(originalContent.contentJson);

    const revisions = (await invoke("list_revisions", {
      documentId: chapter.id,
    })) as Array<{ revisionNumber: number; reason: string }>;
    expect(revisions[0]).toMatchObject({ revisionNumber: 3, reason: "restore" });
  });

  it("archives, restores, and reorders chapters", async () => {
    const chapter = await openDemoProject();
    const workspace = (await invoke("get_workspace")) as {
      documents: Array<{ id: string; title: string; position: number }>;
      archivedDocuments: Array<{ document: { id: string } }>;
    };
    expect(workspace.archivedDocuments).toHaveLength(0);

    await invoke("archive_document", { documentId: chapter.id });
    const archived = (await invoke("get_workspace")) as {
      documents: Array<{ id: string }>;
      archivedDocuments: Array<{ document: { id: string } }>;
    };
    expect(archived.documents).toHaveLength(2);
    expect(archived.archivedDocuments[0]?.document.id).toBe(chapter.id);

    await invoke("restore_document", { documentId: chapter.id });
    const restored = (await invoke("get_workspace")) as {
      documents: Array<{ id: string }>;
      archivedDocuments: unknown[];
    };
    expect(restored.documents).toHaveLength(3);
    expect(restored.archivedDocuments).toHaveLength(0);

    const first = restored.documents[0];
    const second = restored.documents[1];
    if (!first || !second) throw new Error("Expected two chapters.");
    await invoke("reorder_document", {
      input: { documentId: first.id, direction: "down" },
    });
    const reordered = (await invoke("get_workspace")) as {
      documents: Array<{ id: string }>;
    };
    expect(reordered.documents[0]?.id).toBe(second.id);
    await expect(
      invoke("reorder_document", {
        input: { documentId: first.id, direction: "up" },
      }),
    ).resolves.toBeNull();
  });

  it("searches committed text and keeps drafts out of results", async () => {
    const chapter = await openDemoProject();
    const loaded = (await invoke("load_document", { documentId: chapter.id })) as {
      revisionId: string;
    };

    const draftContent = JSON.stringify({
      type: "doc",
      content: [paragraph("A draft about a ferryman.")],
    });
    await invoke("save_draft", {
      input: {
        documentId: chapter.id,
        contentJson: draftContent,
        baseRevisionId: loaded.revisionId,
      },
    });

    const draftResults = (await invoke("search_project", {
      input: { query: "ferryman", bookId: null, documentId: null, limit: null },
    })) as unknown[];
    expect(draftResults).toHaveLength(0);

    const results = (await invoke("search_project", {
      input: { query: "harbour", bookId: null, documentId: null, limit: null },
    })) as Array<{ documentId: string; snippet: string }>;
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]?.snippet).toContain("harbour");
  });

  it("imports a sample chapter and exports committed content", async () => {
    await openDemoProject();
    const preview = (await invoke("preview_import", { path: "salt-road.md" })) as {
      format: string;
      title: string;
    };
    expect(preview.format).toBe("markdown");
    expect(preview.title).toBe("salt road");

    const imported = (await invoke("import_manuscript", {
      input: { path: "salt-road.md", bookId: null, title: "Imported Salt" },
    })) as { document: { id: string; title: string }; revision: { reason: string } };
    expect(imported.document.title).toBe("Imported Salt");
    expect(imported.revision.reason).toBe("import");

    const exported = (await invoke("export_project", {
      input: { format: "markdown" },
    })) as { path: string; documentCount: number };
    expect(exported.path).toMatch(/^exports\/.*\.md$/);
    expect(exported.documentCount).toBe(4);
  });

  it("keeps duplicate entity names and shared aliases separate", async () => {
    await openDemoProject();
    const first = (await invoke("create_entity", {
      input: { name: "Mara", kind: "character", description: "Returns home." },
    })) as { id: string };
    const second = (await invoke("create_entity", {
      input: { name: "Mara", kind: "character", description: "A different Mara." },
    })) as { id: string };

    for (const entityId of [first.id, second.id]) {
      await invoke("add_entity_alias", {
        input: { entityId, name: "The Cartographer's Daughter" },
      });
    }

    const detail = (await invoke("get_entity", { entityId: first.id })) as {
      aliases: Array<{ name: string; otherEntities: Array<{ id: string }> }>;
    };
    const alias = detail.aliases.find((entry) => entry.name === "The Cartographer's Daughter");
    expect(alias?.otherEntities.map((entry) => entry.id)).toEqual([second.id]);

    const listed = (await invoke("list_entities", {
      filter: { query: "Mara", kind: null },
    })) as unknown[];
    expect(listed).toHaveLength(2);
  });

  it("creates facts, reviews them, and resets review after an edit", async () => {
    await openDemoProject();
    const entity = (await invoke("create_entity", {
      input: { name: "Mara", kind: "character", description: null },
    })) as { id: string };
    const fact = (await invoke("create_fact", {
      input: {
        subjectEntityId: entity.id,
        predicate: "carries",
        objectEntityId: null,
        objectValue: "a knife",
        valueType: "text",
        frame: "objective",
        timeline: null,
        validFrom: null,
        validTo: null,
        temporalNote: null,
        confidence: null,
      },
    })) as { id: string; reviewStatus: string };
    expect(fact.reviewStatus).toBe("unreviewed");

    const confirmed = (await invoke("review_fact", {
      input: { factId: fact.id, status: "confirmed", note: "Canon." },
    })) as { reviewStatus: string; reviewedAt: string | null };
    expect(confirmed.reviewStatus).toBe("confirmed");
    expect(confirmed.reviewedAt).toBeTruthy();

    const updated = (await invoke("update_fact", {
      input: {
        factId: fact.id,
        predicate: "carries a blade",
        objectEntityId: null,
        objectValue: "a knife",
        valueType: "text",
        frame: "objective",
        timeline: null,
        validFrom: null,
        validTo: null,
        temporalNote: null,
        confidence: null,
      },
    })) as { reviewStatus: string; reviewNote: string; reviewedAt: string | null };
    expect(updated.reviewStatus).toBe("unreviewed");
    expect(updated.reviewNote).toBe("");
    expect(updated.reviewedAt).toBeNull();
  });

  it("keeps a superseded fact terminal", async () => {
    await openDemoProject();
    const entity = (await invoke("create_entity", {
      input: { name: "Mara", kind: "character", description: null },
    })) as { id: string };
    const fact = (await invoke("create_fact", {
      input: {
        subjectEntityId: entity.id,
        predicate: "carries",
        objectEntityId: null,
        objectValue: "a knife",
        valueType: "text",
        frame: "objective",
        timeline: null,
        validFrom: null,
        validTo: null,
        temporalNote: null,
        confidence: null,
      },
    })) as { id: string };
    await invoke("review_fact", {
      input: { factId: fact.id, status: "superseded", note: "Replaced." },
    });

    await expect(
      invoke("review_fact", {
        input: { factId: fact.id, status: "confirmed", note: null },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await expect(
      invoke("update_fact", {
        input: {
          factId: fact.id,
          predicate: "carries a blade",
          objectEntityId: null,
          objectValue: "a knife",
          valueType: "text",
          frame: "objective",
          timeline: null,
          validFrom: null,
          validTo: null,
          temporalNote: null,
          confidence: null,
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
  });

  it("marks evidence stale after the source gets a new revision", async () => {
    const chapter = await openDemoProject();
    const loaded = (await invoke("load_document", { documentId: chapter.id })) as {
      revisionId: string;
    };
    const blocks = (await invoke("list_committed_blocks", {
      documentId: chapter.id,
      revisionId: null,
    })) as { revisionId: string; blocks: Array<{ blockIndex: number; blockId: string }> };
    expect(blocks.blocks[0]?.blockId).toBe("block-0");

    const entity = (await invoke("create_entity", {
      input: { name: "Mara", kind: "character", description: null },
    })) as { id: string };
    const fact = (await invoke("create_fact", {
      input: {
        subjectEntityId: entity.id,
        predicate: "walks into",
        objectEntityId: null,
        objectValue: "the hall",
        valueType: "text",
        frame: "objective",
        timeline: null,
        validFrom: null,
        validTo: null,
        temporalNote: null,
        confidence: null,
      },
    })) as { id: string };
    await invoke("link_fact_evidence", {
      input: {
        factId: fact.id,
        documentId: chapter.id,
        revisionId: blocks.revisionId,
        blockIndex: blocks.blocks[0]?.blockIndex ?? 0,
        charStart: null,
        charEnd: null,
      },
    });

    const current = (await invoke("get_entity", { entityId: entity.id })) as {
      facts: Array<{ evidence: Array<{ status: string; isCurrentRevision: boolean }> }>;
    };
    expect(current.facts[0]?.evidence[0]).toMatchObject({
      status: "current",
      isCurrentRevision: true,
    });

    await invoke("commit_revision", {
      input: {
        documentId: chapter.id,
        contentJson: JSON.stringify({ type: "doc", content: [paragraph("A changed opening.")] }),
        baseRevisionId: loaded.revisionId,
        reason: "manual",
      },
    });
    const stale = (await invoke("get_entity", { entityId: entity.id })) as {
      facts: Array<{ evidence: Array<{ status: string; staleReason: string | null }> }>;
    };
    expect(stale.facts[0]?.evidence[0]).toMatchObject({
      status: "stale",
      staleReason: "The document has a newer revision.",
    });
  });

  it("reports unknown commands as IPC errors", async () => {
    await expect(invoke("unknown_command")).rejects.toMatchObject({
      code: "unknown_command",
    });
  });
});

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
    path: "~/Documents/Coauthor/The Cartographer's Daughter",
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

  it("migrates legacy browser preview state", async () => {
    vi.resetModules();
    localStorage.clear();
    localStorage.setItem(
      "writer-copilot.mock.v1",
      JSON.stringify({ version: 1, currentId: null, projects: [] }),
    );
    const module = await import("@/lib/mock/mock-backend");
    const recents = (await module.mockInvoke("list_recent_projects")) as unknown[];
    expect(recents).toEqual([]);
    expect(localStorage.getItem("coauthor.mock.v1")).not.toBeNull();
    expect(localStorage.getItem("writer-copilot.mock.v1")).toBeNull();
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
          parentDirectory: "~/Documents/Coauthor",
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

    const baseInput = {
      bookId: null,
      documentId: null,
      limit: null,
      caseSensitive: false,
      wholeWord: false,
      phrase: false,
      revisionScope: "current",
      linkedTo: [],
    };
    const draftResults = (await invoke("search_project", {
      input: { ...baseInput, query: "ferryman" },
    })) as { total: number; groups: unknown[] };
    expect(draftResults.total).toBe(0);
    expect(draftResults.groups).toHaveLength(0);

    const results = (await invoke("search_project", {
      input: { ...baseInput, query: "harbour" },
    })) as {
      total: number;
      groups: Array<{
        items: Array<{
          excerpt: string;
          surface: string;
          highlights: Array<{ start: number; end: number }>;
        }>;
      }>;
    };
    expect(results.total).toBeGreaterThan(0);
    const item = results.groups[0]?.items[0];
    expect(item?.surface).toBe("harbour");
    expect(item?.excerpt.slice(item.highlights[0]?.start, item.highlights[0]?.end)).toBe("harbour");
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

  it("creates, reviews, and locks relationships between same-name entities", async () => {
    await openDemoProject();
    const first = (await invoke("create_entity", {
      input: { name: "Mara", kind: "character", description: "Returns home." },
    })) as { id: string };
    const second = (await invoke("create_entity", {
      input: { name: "Mara", kind: "character", description: "A different Mara." },
    })) as { id: string };

    const relationship = (await invoke("create_relationship", {
      input: {
        sourceEntityId: first.id,
        targetEntityId: second.id,
        relationKind: "rival",
        label: "rival of",
        inverseLabel: "rival of",
        direction: "symmetric",
        frame: "objective",
        timeline: null,
        validFrom: null,
        validTo: null,
        confidence: null,
      },
    })) as { id: string; target: { id: string }; reviewStatus: string };
    expect(relationship.target.id).toBe(second.id);
    expect(relationship.reviewStatus).toBe("unreviewed");

    const listed = (await invoke("list_entity_relationships", {
      entityId: first.id,
    })) as { symmetric: Array<{ id: string }>; outgoing: unknown[] };
    expect(listed.symmetric.map((entry) => entry.id)).toEqual([relationship.id]);
    expect(listed.outgoing).toHaveLength(0);

    await invoke("review_relationship", {
      input: { relationshipId: relationship.id, status: "confirmed", note: "Canon." },
    });
    const updated = (await invoke("update_relationship", {
      input: {
        relationshipId: relationship.id,
        targetEntityId: second.id,
        relationKind: "ally",
        label: "allied with",
        inverseLabel: null,
        direction: "symmetric",
        frame: "objective",
        timeline: null,
        validFrom: null,
        validTo: null,
        confidence: null,
      },
    })) as { reviewStatus: string };
    expect(updated.reviewStatus).toBe("unreviewed");

    await invoke("review_relationship", {
      input: { relationshipId: relationship.id, status: "superseded", note: null },
    });
    await expect(
      invoke("review_relationship", {
        input: { relationshipId: relationship.id, status: "confirmed", note: null },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await expect(
      invoke("update_relationship", {
        input: {
          relationshipId: relationship.id,
          targetEntityId: second.id,
          relationKind: "ally",
          label: "allied with",
          inverseLabel: null,
          direction: "symmetric",
          frame: "objective",
          timeline: null,
          validFrom: null,
          validTo: null,
          confidence: null,
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });

    await invoke("archive_relationship", { relationshipId: relationship.id });
    const afterArchive = (await invoke("list_entity_relationships", {
      entityId: first.id,
    })) as { symmetric: unknown[] };
    expect(afterArchive.symmetric).toHaveLength(0);
  });

  it("creates a default frame and enforces frame tree rules", async () => {
    await openDemoProject();
    const initial = (await invoke("get_narrative_structure")) as {
      frames: Array<{ id: string; isDefault: boolean; kind: string }>;
      defaultFrameId: string;
    };
    expect(initial.frames).toHaveLength(1);
    expect(initial.frames[0]?.isDefault).toBe(true);
    expect(initial.frames[0]?.kind).toBe("objective");

    const root = (await invoke("create_narrative_frame", {
      input: { parentId: null, label: "Mirror world", kind: "objective", description: null },
    })) as { id: string };
    const child = (await invoke("create_narrative_frame", {
      input: {
        parentId: initial.defaultFrameId,
        label: "Anna's account",
        kind: "character",
        description: "Her version.",
      },
    })) as { id: string };

    await expect(
      invoke("create_narrative_frame", {
        input: {
          parentId: initial.defaultFrameId,
          label: "anna's account",
          kind: "narrator",
          description: null,
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await expect(
      invoke("update_narrative_frame", {
        input: {
          frameId: initial.defaultFrameId,
          parentId: child.id,
          label: "Outer frame",
          kind: "objective",
          description: null,
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await expect(
      invoke("archive_narrative_frame", { frameId: initial.defaultFrameId }),
    ).rejects.toMatchObject({ code: "validation_error" });

    await invoke("set_default_narrative_frame", { frameId: root.id });
    await invoke("archive_narrative_frame", { frameId: child.id });
    await invoke("archive_narrative_frame", { frameId: initial.defaultFrameId });
    const after = (await invoke("get_narrative_structure")) as {
      defaultFrameId: string;
      frames: Array<{ id: string }>;
    };
    expect(after.defaultFrameId).toBe(root.id);
    expect(after.frames.some((frame) => frame.id === initial.defaultFrameId)).toBe(false);
  });

  it("enforces timeline parent and archive rules", async () => {
    await openDemoProject();
    const story = (await invoke("create_narrative_timeline", {
      input: { parentId: null, label: "Main line", kind: "story", description: null },
    })) as { id: string };
    const branch = (await invoke("create_narrative_timeline", {
      input: { parentId: story.id, label: "What if", kind: "branch", description: null },
    })) as { id: string };

    await expect(
      invoke("create_narrative_timeline", {
        input: { parentId: null, label: "Orphan", kind: "branch", description: null },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await expect(
      invoke("archive_narrative_timeline", { timelineId: story.id }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await invoke("archive_narrative_timeline", { timelineId: branch.id });
    await invoke("archive_narrative_timeline", { timelineId: story.id });
    const after = (await invoke("get_narrative_structure")) as { timelines: unknown[] };
    expect(after.timelines).toHaveLength(0);
  });

  it("creates scenes and events, links sources, and marks stale anchors", async () => {
    const chapter = await openDemoProject();
    const structure = (await invoke("get_narrative_structure")) as {
      defaultFrameId: string;
    };
    const blocks = (await invoke("list_committed_blocks", {
      documentId: chapter.id,
      revisionId: null,
    })) as { revisionId: string };
    const location = (await invoke("create_entity", {
      input: { name: "The harbour", kind: "location", description: null },
    })) as { id: string };
    const actor = (await invoke("create_entity", {
      input: { name: "Mara", kind: "character", description: null },
    })) as { id: string };

    const scene = (await invoke("create_scene", {
      input: {
        documentId: chapter.id,
        revisionId: blocks.revisionId,
        startBlock: 0,
        endBlock: 1,
        title: "The harbour",
        summary: "Mara comes home.",
        frameId: structure.defaultFrameId,
        timelineId: null,
        locationEntityId: location.id,
        order: { storyOrder: 2, revealOrder: 2, manuscriptOrder: 2 },
      },
    })) as { id: string; anchorStatus: string; participants: unknown[] };
    expect(scene.anchorStatus).toBe("current");

    const event = (await invoke("create_event", {
      input: {
        title: "The boat returns",
        summary: null,
        frameId: structure.defaultFrameId,
        timelineId: null,
        locationEntityId: location.id,
        timeLabel: "Dawn",
        validFrom: null,
        validTo: null,
        order: { storyOrder: 2, revealOrder: 2, manuscriptOrder: 2 },
      },
    })) as { id: string; scenes: unknown[]; participants: unknown[]; evidence: unknown[] };

    const linkedScene = (await invoke("link_scene_participant", {
      input: { sceneId: scene.id, entityId: actor.id },
    })) as { participants: Array<{ id: string }> };
    expect(linkedScene.participants[0]?.id).toBe(actor.id);

    const withScene = (await invoke("link_event_scene", {
      input: { eventId: event.id, sceneId: scene.id },
    })) as { scenes: Array<{ id: string }> };
    expect(withScene.scenes[0]?.id).toBe(scene.id);

    const withParticipant = (await invoke("link_event_participant", {
      input: { eventId: event.id, entityId: actor.id },
    })) as { participants: Array<{ id: string }> };
    expect(withParticipant.participants[0]?.id).toBe(actor.id);

    const withEvidence = (await invoke("link_event_evidence", {
      input: {
        eventId: event.id,
        documentId: chapter.id,
        revisionId: blocks.revisionId,
        blockIndex: 0,
        charStart: 0,
        charEnd: 4,
      },
    })) as { evidence: Array<{ excerpt: string; status: string }> };
    expect(withEvidence.evidence[0]).toMatchObject({ excerpt: "The ", status: "current" });

    await invoke("review_event", {
      input: { eventId: event.id, status: "confirmed", note: "Canon." },
    });
    const updated = (await invoke("update_event", {
      input: {
        eventId: event.id,
        title: "The boat comes home",
        summary: null,
        frameId: structure.defaultFrameId,
        timelineId: null,
        locationEntityId: location.id,
        timeLabel: "Dawn",
        validFrom: null,
        validTo: null,
        order: { storyOrder: 2, revealOrder: 2, manuscriptOrder: 2 },
      },
    })) as { reviewStatus: string };
    expect(updated.reviewStatus).toBe("unreviewed");

    await invoke("commit_revision", {
      input: {
        documentId: chapter.id,
        contentJson: JSON.stringify({ type: "doc", content: [paragraph("A changed opening.")] }),
        baseRevisionId: blocks.revisionId,
        reason: "manual",
      },
    });
    const staleScenes = (await invoke("list_scenes", { documentId: chapter.id })) as Array<{
      id: string;
      anchorStatus: string;
      staleReason: string | null;
    }>;
    expect(staleScenes.find((entry) => entry.id === scene.id)).toMatchObject({
      anchorStatus: "stale",
      staleReason: "The document has a newer revision.",
    });
    const staleEvents = (await invoke("list_events")) as Array<{
      id: string;
      evidence: Array<{ status: string }>;
    }>;
    expect(staleEvents.find((entry) => entry.id === event.id)?.evidence[0]?.status).toBe("stale");
  });

  it("enforces scene order, location, participant, and terminal review rules", async () => {
    const chapter = await openDemoProject();
    const structure = (await invoke("get_narrative_structure")) as {
      defaultFrameId: string;
    };
    const blocks = (await invoke("list_committed_blocks", {
      documentId: chapter.id,
      revisionId: null,
    })) as { revisionId: string };
    const actor = (await invoke("create_entity", {
      input: { name: "Mara", kind: "character", description: null },
    })) as { id: string };
    const input = {
      documentId: chapter.id,
      revisionId: blocks.revisionId,
      startBlock: 0,
      endBlock: 1,
      title: "The harbour",
      summary: null,
      frameId: structure.defaultFrameId,
      timelineId: null,
      locationEntityId: null,
      order: { storyOrder: 3, revealOrder: 3, manuscriptOrder: 3 },
    };
    const scene = (await invoke("create_scene", { input })) as { id: string };

    await expect(
      invoke("create_scene", { input: { ...input, title: "Another scene" } }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await expect(
      invoke("create_scene", {
        input: {
          ...input,
          title: "Bad location",
          locationEntityId: actor.id,
          order: { storyOrder: 4, revealOrder: 4, manuscriptOrder: 4 },
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });

    await invoke("link_scene_participant", {
      input: { sceneId: scene.id, entityId: actor.id },
    });
    await expect(
      invoke("link_scene_participant", {
        input: { sceneId: scene.id, entityId: actor.id },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });

    await invoke("review_scene", {
      input: { sceneId: scene.id, status: "superseded", note: null },
    });
    await expect(
      invoke("review_scene", {
        input: { sceneId: scene.id, status: "confirmed", note: null },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await invoke("archive_scene", { sceneId: scene.id });
    const after = (await invoke("list_scenes", { documentId: chapter.id })) as Array<{
      id: string;
    }>;
    expect(after.some((entry) => entry.id === scene.id)).toBe(false);
  });

  it("keeps one static world profile per entity and detects stale evidence", async () => {
    const chapter = await openDemoProject();
    const blocks = (await invoke("list_committed_blocks", {
      documentId: chapter.id,
      revisionId: null,
    })) as { revisionId: string };
    const coast = (await invoke("create_entity", {
      input: { name: "The coast", kind: "location", description: null },
    })) as { id: string };
    const harbour = (await invoke("create_entity", {
      input: { name: "The harbour", kind: "location", description: null },
    })) as { id: string };
    const guild = (await invoke("create_entity", {
      input: { name: "The guild", kind: "organization", description: null },
    })) as { id: string };
    const actor = (await invoke("create_entity", {
      input: { name: "Mara", kind: "character", description: null },
    })) as { id: string };

    const coastProfile = (await invoke("create_world_profile", {
      input: {
        entityId: coast.id,
        parentEntityId: null,
        seatEntityId: null,
        summary: "A long coast.",
        details: null,
        foundedLabel: null,
        dissolvedLabel: null,
      },
    })) as { id: string; kind: string };
    expect(coastProfile.kind).toBe("location");
    await expect(
      invoke("create_world_profile", {
        input: {
          entityId: coast.id,
          parentEntityId: null,
          seatEntityId: null,
          summary: null,
          details: null,
          foundedLabel: null,
          dissolvedLabel: null,
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });

    await invoke("create_world_profile", {
      input: {
        entityId: harbour.id,
        parentEntityId: coast.id,
        seatEntityId: null,
        summary: "A working harbour.",
        details: null,
        foundedLabel: null,
        dissolvedLabel: null,
      },
    });
    await expect(
      invoke("create_world_profile", {
        input: {
          entityId: guild.id,
          parentEntityId: coast.id,
          seatEntityId: actor.id,
          summary: null,
          details: null,
          foundedLabel: null,
          dissolvedLabel: null,
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
    const org = (await invoke("create_world_profile", {
      input: {
        entityId: guild.id,
        parentEntityId: null,
        seatEntityId: harbour.id,
        summary: "The guild keeps the coast road.",
        details: "It meets at the harbour.",
        foundedLabel: "Year 12",
        dissolvedLabel: null,
      },
    })) as { id: string; seat: { id: string }; reviewStatus: string };
    expect(org.seat.id).toBe(harbour.id);
    expect(org.reviewStatus).toBe("unreviewed");

    await expect(
      invoke("update_entity", {
        input: {
          entityId: coast.id,
          name: "The coast",
          kind: "organization",
          description: null,
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });

    await invoke("review_world_profile", {
      input: { profileId: org.id, status: "confirmed", note: "Matches chapter one." },
    });
    const edited = (await invoke("update_world_profile", {
      input: {
        profileId: org.id,
        parentEntityId: null,
        seatEntityId: harbour.id,
        summary: "The guild still keeps the road.",
        details: null,
        foundedLabel: "Year 12",
        dissolvedLabel: null,
      },
    })) as { reviewStatus: string; reviewedAt: string | null };
    expect(edited.reviewStatus).toBe("unreviewed");
    expect(edited.reviewedAt).toBeNull();

    const linked = (await invoke("link_world_profile_evidence", {
      input: {
        profileId: org.id,
        documentId: chapter.id,
        revisionId: blocks.revisionId,
        blockIndex: 0,
        charStart: null,
        charEnd: null,
      },
    })) as { evidence: Array<{ id: string; status: string }> };
    expect(linked.evidence[0]?.status).toBe("current");
    await expect(
      invoke("link_world_profile_evidence", {
        input: {
          profileId: org.id,
          documentId: chapter.id,
          revisionId: blocks.revisionId,
          blockIndex: 0,
          charStart: null,
          charEnd: null,
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });

    const unlinked = (await invoke("unlink_world_profile_evidence", {
      profileId: org.id,
      evidenceId: linked.evidence[0]?.id,
    })) as { evidence: Array<{ id: string }> };
    expect(unlinked.evidence).toHaveLength(0);
    await invoke("link_world_profile_evidence", {
      input: {
        profileId: org.id,
        documentId: chapter.id,
        revisionId: blocks.revisionId,
        blockIndex: 0,
        charStart: null,
        charEnd: null,
      },
    });

    await invoke("commit_revision", {
      input: {
        documentId: chapter.id,
        contentJson: JSON.stringify({
          type: "doc",
          content: [paragraph("The guild has left the harbour.")],
        }),
        baseRevisionId: blocks.revisionId,
        reason: "manual",
      },
    });
    const stale = (await invoke("get_world_profile", { entityId: guild.id })) as {
      evidence: Array<{ status: string }>;
    };
    expect(stale.evidence[0]?.status).toBe("stale");

    await invoke("review_world_profile", {
      input: { profileId: org.id, status: "superseded", note: null },
    });
    await expect(
      invoke("update_world_profile", {
        input: {
          profileId: org.id,
          parentEntityId: null,
          seatEntityId: harbour.id,
          summary: null,
          details: null,
          foundedLabel: null,
          dissolvedLabel: null,
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await invoke("archive_world_profile", { profileId: org.id });
    expect(await invoke("get_world_profile", { entityId: guild.id })).toBeNull();
  });

  it("saves one validated style profile per project", async () => {
    await openDemoProject();
    expect(await invoke("get_project_style_profile")).toBeNull();

    const created = (await invoke("update_project_style_profile", {
      input: {
        audience: " Adult ",
        genres: ["Fantasy", " fantasy ", "Mystery", ""],
        pointOfView: "third_limited",
        tense: "past",
        narrativeDistance: "close",
        voiceNotes: " Dry and precise. ",
        stylePreferences: "Concrete verbs.",
        avoidList: "Purple prose.",
        contentBoundaries: "No on-page torture.",
      },
    })) as {
      projectId: string;
      audience: string;
      genres: string[];
      createdAt: string;
    };
    expect(created.audience).toBe("Adult");
    expect(created.genres).toEqual(["Fantasy", "Mystery"]);

    const updated = (await invoke("update_project_style_profile", {
      input: {
        audience: "Young adult",
        genres: ["Adventure"],
        pointOfView: "first",
        tense: "present",
        narrativeDistance: "intimate",
        voiceNotes: "Warmer.",
        stylePreferences: "Short sentences.",
        avoidList: "",
        contentBoundaries: "",
      },
    })) as { createdAt: string; audience: string; genres: string[] };
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.audience).toBe("Young adult");
    expect(updated.genres).toEqual(["Adventure"]);

    await expect(
      invoke("update_project_style_profile", {
        input: {
          audience: " ",
          genres: [],
          pointOfView: "third_limited",
          tense: "past",
          narrativeDistance: "close",
          voiceNotes: "",
          stylePreferences: "",
          avoidList: "",
          contentBoundaries: "",
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await expect(
      invoke("update_project_style_profile", {
        input: {
          audience: "Adult",
          genres: Array.from({ length: 13 }, (_, index) => `Genre ${index}`),
          pointOfView: "third_limited",
          tense: "past",
          narrativeDistance: "close",
          voiceNotes: "",
          stylePreferences: "",
          avoidList: "",
          contentBoundaries: "",
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await expect(
      invoke("update_project_style_profile", {
        input: {
          audience: "Adult",
          genres: [],
          pointOfView: "first",
          tense: "past",
          narrativeDistance: "close",
          voiceNotes: "bad\u0000text",
          stylePreferences: "",
          avoidList: "",
          contentBoundaries: "",
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await expect(
      invoke("update_project_style_profile", {
        input: {
          audience: "Adult",
          genres: [],
          pointOfView: "first_person",
          tense: "past",
          narrativeDistance: "close",
          voiceNotes: "",
          stylePreferences: "",
          avoidList: "",
          contentBoundaries: "",
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });

    await invoke("create_project", {
      input: { name: "Style Isolation", parentDirectory: "~/Documents" },
    });
    expect(await invoke("get_project_style_profile")).toBeNull();
  });

  it("saves character profiles and time-ordered states with evidence and validation", async () => {
    const chapter = await openDemoProject();
    const blocks = (await invoke("list_committed_blocks", {
      documentId: chapter.id,
      revisionId: null,
    })) as { revisionId: string };
    const structure = (await invoke("get_narrative_structure")) as {
      defaultFrameId: string;
    };
    const actor = (await invoke("create_entity", {
      input: { name: "Mara", kind: "character", description: null },
    })) as { id: string };
    const harbour = (await invoke("create_entity", {
      input: { name: "The harbour", kind: "location", description: null },
    })) as { id: string };
    const timeline = (await invoke("create_narrative_timeline", {
      input: {
        parentId: null,
        label: "Main line",
        kind: "story",
        description: null,
      },
    })) as { id: string };
    const event = (await invoke("create_event", {
      input: {
        title: "The storm",
        summary: null,
        frameId: structure.defaultFrameId,
        timelineId: timeline.id,
        locationEntityId: harbour.id,
        timeLabel: "Night",
        validFrom: "2024-01-01",
        validTo: "2024-01-02",
        order: { storyOrder: 1, revealOrder: null, manuscriptOrder: null },
      },
    })) as { id: string };

    expect(await invoke("get_character_profile", { entityId: actor.id })).toBeNull();
    await expect(
      invoke("save_character_profile", {
        input: {
          entityId: harbour.id,
          summary: null,
          temperament: null,
          valuesNotes: null,
          motivations: null,
          fears: null,
          strengths: null,
          weaknesses: null,
          behaviorPatterns: null,
          speechProfile: null,
          physicalExpression: null,
          socialBehavior: null,
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });

    const profileInput = {
      entityId: actor.id,
      summary: " A cartographer who came home. ",
      temperament: "Quiet, watchful.",
      valuesNotes: "Loyalty to the crew.",
      motivations: "Find her father's charts.",
      fears: "Deep water.",
      strengths: "Patient.",
      weaknesses: "Stubborn.",
      behaviorPatterns: "Grows still under pressure.",
      speechProfile: "Short sentences.",
      physicalExpression: "Rubs a map edge.",
      socialBehavior: "Defers to elders.",
    };
    const created = (await invoke("save_character_profile", {
      input: profileInput,
    })) as { id: string; summary: string; temperament: string };
    expect(created.summary).toBe("A cartographer who came home.");
    expect(created.temperament).toBe("Quiet, watchful.");
    const updated = (await invoke("save_character_profile", {
      input: { ...profileInput, summary: "A cartographer who stayed.", temperament: null },
    })) as { id: string; summary: string; temperament: string };
    expect(updated.id).toBe(created.id);
    expect(updated.summary).toBe("A cartographer who stayed.");
    expect(updated.temperament).toBe("");

    const profileEvidence = (await invoke("link_character_profile_evidence", {
      input: {
        profileId: created.id,
        documentId: chapter.id,
        revisionId: blocks.revisionId,
        blockIndex: 0,
        charStart: null,
        charEnd: null,
      },
    })) as { evidence: Array<{ id: string; status: string }> };
    expect(profileEvidence.evidence[0]?.status).toBe("current");
    await expect(
      invoke("link_character_profile_evidence", {
        input: {
          profileId: created.id,
          documentId: chapter.id,
          revisionId: blocks.revisionId,
          blockIndex: 0,
          charStart: null,
          charEnd: null,
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
    const unlinked = (await invoke("unlink_character_profile_evidence", {
      profileId: created.id,
      evidenceId: profileEvidence.evidence[0]?.id,
    })) as { evidence: unknown[] };
    expect(unlinked.evidence).toHaveLength(0);

    const baseState = {
      stateId: null,
      entityId: actor.id,
      kind: "emotional",
      details: "Held through the storm.",
      frameId: structure.defaultFrameId,
      timelineId: timeline.id,
      eventId: event.id,
      timeLabel: "Night",
      validFrom: "2024-02-01",
      validTo: null,
    };
    const grieving = (await invoke("save_character_state", {
      input: { ...baseState, label: "Grieving" },
    })) as {
      id: string;
      frameLabel: string;
      timelineLabel: string;
      eventTitle: string;
    };
    expect(grieving.timelineLabel).toBe("Main line");
    expect(grieving.eventTitle).toBe("The storm");
    const determined = (await invoke("save_character_state", {
      input: {
        ...baseState,
        kind: "goal",
        label: "Determined",
        validFrom: "2024-01-01",
        timelineId: null,
        eventId: null,
      },
    })) as { id: string };
    const undated = (await invoke("save_character_state", {
      input: { ...baseState, kind: "other", label: "Unsettled", validFrom: null },
    })) as { id: string };
    const listed = (await invoke("list_character_states", { entityId: actor.id })) as Array<{
      id: string;
      label: string;
    }>;
    expect(listed.map((state) => state.id)).toEqual([determined.id, grieving.id, undated.id]);

    const stateEvidence = (await invoke("link_character_state_evidence", {
      input: {
        stateId: grieving.id,
        documentId: chapter.id,
        revisionId: blocks.revisionId,
        blockIndex: 0,
        charStart: null,
        charEnd: null,
      },
    })) as { evidence: Array<{ id: string }> };
    expect(stateEvidence.evidence).toHaveLength(1);
    await expect(
      invoke("save_character_state", {
        input: { ...baseState, stateId: grieving.id, label: "  " },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await expect(
      invoke("save_character_state", {
        input: {
          ...baseState,
          label: "Elsewhere",
          timelineId: "missing-timeline",
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await expect(
      invoke("save_character_state", {
        input: { ...baseState, kind: "bogus", label: "Wrong kind" },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });

    const edited = (await invoke("save_character_state", {
      input: {
        ...baseState,
        stateId: grieving.id,
        kind: "social",
        label: "Withdrawn",
        details: "Keeps to the stern.",
      },
    })) as { id: string; label: string; details: string };
    expect(edited.id).toBe(grieving.id);
    expect(edited.label).toBe("Withdrawn");
    expect(edited.details).toBe("Keeps to the stern.");

    await invoke("archive_character_state", { stateId: grieving.id });
    const afterArchive = (await invoke("list_character_states", {
      entityId: actor.id,
    })) as Array<{ id: string }>;
    expect(afterArchive.some((state) => state.id === grieving.id)).toBe(false);
    await expect(
      invoke("save_character_state", {
        input: { ...baseState, stateId: grieving.id, label: "Back" },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });

    const ageable = (await invoke("link_character_profile_evidence", {
      input: {
        profileId: created.id,
        documentId: chapter.id,
        revisionId: blocks.revisionId,
        blockIndex: 0,
        charStart: null,
        charEnd: null,
      },
    })) as { evidence: Array<{ status: string }> };
    expect(ageable.evidence[0]?.status).toBe("current");
    await invoke("commit_revision", {
      input: {
        documentId: chapter.id,
        contentJson: JSON.stringify({
          type: "doc",
          content: [paragraph("The harbour is quiet now.")],
        }),
        baseRevisionId: blocks.revisionId,
        reason: "manual",
      },
    });
    const stale = (await invoke("get_character_profile", { entityId: actor.id })) as {
      evidence: Array<{ status: string }>;
    };
    expect(stale.evidence[0]?.status).toBe("stale");
  });

  it("reports unknown commands as IPC errors", async () => {
    await expect(invoke("unknown_command")).rejects.toMatchObject({
      code: "unknown_command",
    });
  });
});

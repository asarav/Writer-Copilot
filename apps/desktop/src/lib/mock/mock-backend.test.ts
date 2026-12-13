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

  it("reports unknown commands as IPC errors", async () => {
    await expect(invoke("unknown_command")).rejects.toMatchObject({
      code: "unknown_command",
    });
  });
});

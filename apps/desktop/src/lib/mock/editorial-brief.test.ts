import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DocumentContent, EditorialBrief, WorkspaceSnapshot } from "@writer-copilot/contracts";

type Invoke = (command: string, args?: unknown) => Promise<unknown>;
let invoke: Invoke;
const DEMO_PATH = "~/Documents/Writer Copilot/The Cartographer's Daughter";

async function freshBackend() {
  vi.resetModules();
  localStorage.clear();
  const module = await import("@/lib/mock/mock-backend");
  invoke = module.mockInvoke;
  await invoke("open_project", { path: DEMO_PATH });
}

function paragraphContent(text: string): string {
  return JSON.stringify({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text }],
      },
    ],
  });
}

describe("editorial brief mock parity", () => {
  beforeEach(async () => {
    await freshBackend();
  });

  it("summarizes committed chapters, keeps the brief read-only, and excludes stale signals", async () => {
    const workspace = (await invoke("get_workspace")) as WorkspaceSnapshot;
    const brief = (await invoke("get_editorial_brief")) as EditorialBrief;
    expect(brief.chapterCount).toBe(workspace.documents.length);
    expect(brief.chapters.map((chapter) => chapter.documentId)).toEqual(
      workspace.documents.map((document) => document.id),
    );
    expect(brief.totalWordCount).toBe(
      workspace.documents.reduce((total, document) => total + document.wordCount, 0),
    );
    expect(brief.totalReadingMinutes).toBe(Math.ceil(brief.totalWordCount / 200));
    expect(brief.chapters[0]).toMatchObject({
      title: "The Salt Road",
      bookTitle: "Book One",
      latestRevisionNumber: 1,
      openSignalCount: 0,
      openReviewCount: 0,
    });
    expect(brief.chapters[0]!.paragraphCount).toBeGreaterThan(0);
    expect(brief.chapters[0]!.averageSentenceLength).toBeGreaterThan(0);
    expect(brief.openSignalCount).toBe(0);

    const first = workspace.documents[0]!;
    const loaded = (await invoke("load_document", { documentId: first.id })) as DocumentContent;
    const content = paragraphContent("It was very cold. It was very dark.");
    await invoke("commit_revision", {
      input: {
        documentId: first.id,
        contentJson: content,
        baseRevisionId: loaded.revisionId,
        reason: "manual",
      },
    });
    const scan = (await invoke("scan_editorial_signals")) as { open: number };
    expect(scan.open).toBeGreaterThan(0);
    const withSignals = (await invoke("get_editorial_brief")) as EditorialBrief;
    expect(withSignals.openSignalCount).toBeGreaterThan(0);
    expect(withSignals.chapters[0]!.openSignalCount).toBeGreaterThan(0);
    expect(
      withSignals.chapters.reduce((total, chapter) => total + chapter.openSignalCount, 0),
    ).toBe(withSignals.openSignalCount);
    expect(withSignals.chapters[0]!.wordCount).toBe(8);
    const afterBrief = (await invoke("load_document", {
      documentId: first.id,
    })) as DocumentContent;
    expect(afterBrief.contentJson).toBe(content);

    await invoke("commit_revision", {
      input: {
        documentId: first.id,
        contentJson: paragraphContent("A simple sentence."),
        baseRevisionId: afterBrief.revisionId,
        reason: "manual",
      },
    });
    const stale = (await invoke("get_editorial_brief")) as EditorialBrief;
    expect(stale.chapters[0]!.openSignalCount).toBe(0);
    expect(stale.chapters[0]!.wordCount).toBe(3);
    expect(stale.openSignalCount).toBe(
      withSignals.openSignalCount - withSignals.chapters[0]!.openSignalCount,
    );
  });

  it("counts open review items on current revisions per chapter", async () => {
    await invoke("create_entity", {
      input: { name: "Mara", kind: "character", description: null },
    });
    await invoke("scan_entity_mentions");
    const brief = (await invoke("get_editorial_brief")) as EditorialBrief;
    expect(brief.openReviewCount).toBeGreaterThan(0);
    expect(brief.chapters.reduce((total, chapter) => total + chapter.openReviewCount, 0)).toBe(
      brief.openReviewCount,
    );
  });
});

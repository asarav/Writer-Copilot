import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  BatchReviewResult,
  DocumentContent,
  EditorialSignal,
  EditorialSignalList,
  ProjectArchiveExportResult,
  ProjectArchivePreview,
  SearchRecordsResult,
  SplitChapterResult,
} from "@coauthor/contracts";

type Invoke = (command: string, args?: unknown) => Promise<unknown>;
let invoke: Invoke;
const DEMO_PATH = "~/Documents/Coauthor/The Cartographer's Daughter";

async function freshBackend() {
  vi.resetModules();
  localStorage.clear();
  const module = await import("@/lib/mock/mock-backend");
  invoke = module.mockInvoke;
  await invoke("open_project", { path: DEMO_PATH });
}

describe("product gap mock parity", () => {
  beforeEach(async () => {
    await freshBackend();
  });

  it("exports and inspects project archives and accepts DOCX export", async () => {
    const exported = (await invoke("export_project_archive")) as ProjectArchiveExportResult;
    expect(exported.path).toMatch(/\.coauthorarchive$/);
    expect(exported.entryCount).toBeGreaterThan(3);
    const preview = (await invoke("inspect_project_archive", {
      path: exported.path,
    })) as ProjectArchivePreview;
    expect(preview.format).toBe("coauthor-archive");
    expect(preview.compatible).toBe(true);
    expect(preview.databaseSchemaVersion).toBe(28);
    const docx = (await invoke("export_project", {
      input: { format: "docx" },
    })) as { format: string; path: string };
    expect(docx.format).toBe("docx");
    expect(docx.path).toMatch(/\.docx$/);
    const pdf = (await invoke("export_project", {
      input: { format: "pdf" },
    })) as { format: string; path: string; warnings: string[] };
    expect(pdf.format).toBe("pdf");
    expect(pdf.path).toMatch(/\.pdf$/);
    expect(pdf.warnings).toEqual([]);
    const epub = (await invoke("export_project", {
      input: { format: "epub" },
    })) as { format: string; path: string; warnings: string[] };
    expect(epub.format).toBe("epub");
    expect(epub.path).toMatch(/\.epub$/);
    expect(epub.warnings).toEqual([]);
    await expect(invoke("export_project", { input: { format: "rtf" } })).rejects.toThrow(
      /markdown, text, docx, pdf, or epub/,
    );

    await invoke("close_project");
    const imported = (await invoke("import_project_archive", {
      input: {
        archivePath: "exports/imported-story.coauthorarchive",
        destinationParent: "~/Documents/Coauthor/Restored",
      },
    })) as { project: { name: string; path: string } };
    expect(imported.project.name).toBe("imported story");
    expect(imported.project.path).toBe("~/Documents/Coauthor/Restored/imported story");
    await invoke("close_project");
    await expect(
      invoke("import_project_archive", {
        input: {
          archivePath: "exports/imported-story.coauthorarchive",
          destinationParent: "~/Documents/Coauthor/Restored",
        },
      }),
    ).rejects.toThrow(/already exists/);
  });

  it("refuses archive import while a project is open", async () => {
    await expect(
      invoke("import_project_archive", {
        input: {
          archivePath: "exports/imported-story.coauthorarchive",
          destinationParent: "~/Documents/Coauthor/Restored",
        },
      }),
    ).rejects.toThrow(/Close the open project/);
  });

  it("scans editorial signals, keeps decisions on rescan, and marks newer revisions stale", async () => {
    const workspace = (await invoke("get_workspace")) as {
      documents: Array<{ id: string }>;
    };
    const chapter = workspace.documents[0]!;
    const loaded = (await invoke("load_document", { documentId: chapter.id })) as DocumentContent;
    const longSentence = Array.from({ length: 50 }, (_, index) => `word${index}`).join(" ");
    const content = JSON.stringify({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: `He walked. He walked. He walked ${longSentence}. The lanterns glowed along the old quay.`,
            },
          ],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "It was very cold. The lanterns glowed along the old quay." },
          ],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "At the end of the day, the lanterns glowed along the old quay.",
            },
          ],
        },
      ],
    });
    await invoke("commit_revision", {
      input: {
        documentId: chapter.id,
        contentJson: content,
        baseRevisionId: loaded.revisionId,
        reason: "manual",
      },
    });
    const scan = (await invoke("scan_editorial_signals")) as { open: number };
    expect(scan.open).toBeGreaterThan(0);
    const list = (await invoke("list_editorial_signals", {
      input: { rule: null, status: "open", documentId: null },
    })) as EditorialSignalList;
    expect(list.items.some((item) => item.rule === "long_sentence")).toBe(true);
    expect(list.items.some((item) => item.rule === "repeated_opening")).toBe(true);
    expect(list.items.some((item) => item.rule === "cliche_phrase")).toBe(true);
    expect(list.items.some((item) => item.rule === "repeated_phrase")).toBe(true);
    const filler = list.items.find((item) => item.rule === "filler_phrase");
    expect(filler).toBeDefined();
    const resolved = (await invoke("resolve_editorial_signal", {
      input: { signalId: filler!.id, action: "intentional" },
    })) as EditorialSignal;
    expect(resolved.status).toBe("intentional");
    await invoke("scan_editorial_signals");
    const intentional = (await invoke("list_editorial_signals", {
      input: { rule: null, status: "intentional", documentId: null },
    })) as EditorialSignalList;
    expect(intentional.items.map((item) => item.id)).toEqual([resolved.id]);
    const current = (await invoke("list_revisions", { documentId: chapter.id })) as Array<{
      id: string;
    }>;
    await invoke("commit_revision", {
      input: {
        documentId: chapter.id,
        contentJson: JSON.stringify({
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Short." }] }],
        }),
        baseRevisionId: current[0]!.id,
        reason: "manual",
      },
    });
    await invoke("scan_editorial_signals");
    const stale = (await invoke("list_editorial_signals", {
      input: { rule: null, status: "intentional", documentId: null },
    })) as EditorialSignalList;
    expect(stale.items[0]?.isStale).toBe(true);
  });

  it("searches record titles and summaries and returns batch outcomes", async () => {
    await invoke("create_entity", {
      input: {
        name: "Queryx Harbor",
        kind: "location",
        description: "A quiet place in the archive.",
      },
    });
    const found = (await invoke("search_records", {
      input: { query: "queryx", limit: 10 },
    })) as SearchRecordsResult;
    expect(found.items[0]?.kind).toBe("entity");
    expect(found.items[0]?.title).toBe("Queryx Harbor");
    const bySummary = (await invoke("search_records", {
      input: { query: "quiet place", limit: 10 },
    })) as SearchRecordsResult;
    expect(bySummary.items[0]?.kind).toBe("entity");
    const none = (await invoke("search_records", {
      input: { query: "zzzz-no-record", limit: 10 },
    })) as SearchRecordsResult;
    expect(none.total).toBe(0);

    const workspace = (await invoke("get_workspace")) as { documents: Array<{ id: string }> };
    const chapter = workspace.documents[0]!;
    const loaded = (await invoke("load_document", { documentId: chapter.id })) as DocumentContent;
    await invoke("commit_revision", {
      input: {
        documentId: chapter.id,
        contentJson: JSON.stringify({
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Queryx Harbor was quiet in the morning." }],
            },
          ],
        }),
        baseRevisionId: loaded.revisionId,
        reason: "manual",
      },
    });
    await invoke("scan_entity_mentions");
    const queue = (await invoke("list_review_queue", {
      input: {
        kinds: [],
        status: null,
        documentId: null,
        olderThanDays: null,
        limit: 50,
        offset: 0,
      },
    })) as { items: Array<{ kind: string; id: string; status: string }> };
    const mention = queue.items.find((item) => item.kind === "mention");
    expect(mention).toBeDefined();
    const first = (await invoke("batch_resolve_review_items", {
      input: {
        items: [{ kind: mention!.kind, id: mention!.id }],
        action: "reject",
        note: "Batch mock",
      },
    })) as BatchReviewResult;
    expect(first.updated + first.skipped + first.failed).toBe(1);
    const second = (await invoke("batch_resolve_review_items", {
      input: {
        items: [{ kind: mention!.kind, id: mention!.id }],
        action: "reject",
        note: null,
      },
    })) as BatchReviewResult;
    expect(second.skipped).toBe(1);

    const continuity = (await invoke("batch_resolve_continuity_findings", {
      input: { findingIds: ["missing"], action: "confirm", note: null },
    })) as BatchReviewResult;
    expect(continuity.failed).toBe(1);
  });

  it("splits chapters, renames, duplicates, archives, restores, and relocates", async () => {
    const workspace = (await invoke("get_workspace")) as {
      project: { id: string; name: string; path: string };
      documents: Array<{ id: string; kind: string; position: number }>;
    };
    const chapter = workspace.documents.find((document) => document.kind === "chapter")!;
    const loaded = (await invoke("load_document", { documentId: chapter.id })) as DocumentContent;
    const blocks = Array.from({ length: 4 }, (_, index) => ({
      type: "paragraph",
      attrs: { id: `block-${index}` },
      content: [{ type: "text", text: `Paragraph number ${index + 1}.` }],
    }));
    await invoke("commit_revision", {
      input: {
        documentId: chapter.id,
        contentJson: JSON.stringify({ type: "doc", content: blocks }),
        baseRevisionId: loaded.revisionId,
        reason: "manual",
      },
    });
    const split = (await invoke("split_chapter", {
      input: { documentId: chapter.id, blockIndex: 2, newTitle: "Split Half" },
    })) as SplitChapterResult;
    expect(split.newDocument.title).toBe("Split Half");
    expect(split.newDocument.position).toBe(split.sourceDocument.position + 1);
    const newContent = (await invoke("load_document", {
      documentId: split.newDocument.id,
    })) as DocumentContent;
    expect(newContent.contentJson).toContain("block-2");
    const revisions = (await invoke("list_revisions", {
      documentId: chapter.id,
    })) as Array<{ id: string }>;
    expect(revisions.length).toBe(3);
    expect(revisions[1]?.id).not.toBe(revisions[0]?.id);

    const renamed = (await invoke("rename_project", {
      input: { name: "Renamed Mock" },
    })) as { name: string; path: string };
    expect(renamed.name).toBe("Renamed Mock");
    expect(renamed.path).toBe(workspace.project.path);
    const copy = (await invoke("duplicate_project", {
      input: { name: "Mock Copy", parentDirectory: "~/Documents/Coauthor" },
    })) as { id: string; path: string };
    expect(copy.id).not.toBe(workspace.project.id);
    await expect(
      invoke("duplicate_project", {
        input: { name: "Mock Copy", parentDirectory: "~/Documents/Coauthor" },
      }),
    ).rejects.toThrow();

    await invoke("archive_project", { path: workspace.project.path });
    const recents = (await invoke("list_recent_projects")) as Array<{ path: string }>;
    expect(recents.some((entry) => entry.path === workspace.project.path)).toBe(false);
    const archived = (await invoke("list_archived_projects")) as Array<{ path: string }>;
    expect(archived.some((entry) => entry.path === workspace.project.path)).toBe(true);
    await invoke("restore_project", { path: workspace.project.path });
    const restored = (await invoke("list_recent_projects")) as Array<{ path: string }>;
    expect(restored.some((entry) => entry.path === workspace.project.path)).toBe(true);

    const moved = (await invoke("relocate_project", {
      input: { parentDirectory: "~/Moved" },
    })) as { path: string };
    expect(moved.path.startsWith("~/Moved/")).toBe(true);
    expect((await invoke("current_project")) as { path: string }).toMatchObject({
      path: moved.path,
    });
  });
});

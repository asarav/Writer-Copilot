import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  DocumentSummary,
  ExportResult,
  PublicationPreflight,
  PublicationSettings,
  WorkspaceSnapshot,
} from "@coauthor/contracts";
import { collectMockPublicationWarnings } from "@/lib/mock/publication";

type Invoke = (command: string, args?: unknown) => Promise<unknown>;
let invoke: Invoke;

beforeEach(async () => {
  vi.resetModules();
  localStorage.clear();
  const module = await import("@/lib/mock/mock-backend");
  invoke = module.mockInvoke;
  await invoke("open_project", {
    path: "~/Documents/Coauthor/The Cartographer's Daughter",
  });
});

describe("publication mock parity", () => {
  it("defaults settings from the project and validates input", async () => {
    const defaults = (await invoke("get_publication_settings")) as PublicationSettings;
    expect(defaults.title).toBe("The Cartographer's Daughter");
    expect(defaults.language).toBe("en");
    expect(defaults.trimSize).toBe("trade");
    expect(defaults.bodyFontSize).toBe(11);
    expect(defaults.lineHeight).toBe(150);
    expect(defaults.dedication).toBe("");
    expect(defaults.acknowledgments).toBe("");
    expect(defaults.aboutAuthor).toBe("");
    expect(defaults.includeTableOfContents).toBe(true);
    expect(defaults.updatedAt).toBe("");

    const base = {
      title: "The Salt Road",
      author: "A. Author",
      language: "en-GB",
      publisher: "Harbour Press",
      rights: "All rights reserved.",
      trimSize: "a5" as const,
      bodyFontSize: 12,
      lineHeight: 160,
      dedication: "For the harbour keepers.",
      acknowledgments: "Thanks to the lighthouse crew.",
      aboutAuthor: "A. Author writes by the sea.",
      includeTableOfContents: true,
    };
    await expect(
      invoke("save_publication_settings", { input: { ...base, title: "   " } }),
    ).rejects.toThrow("Publication title is required.");
    await expect(
      invoke("save_publication_settings", { input: { ...base, language: "english" } }),
    ).rejects.toThrow("Use a language code such as en or en-GB.");
    await expect(
      invoke("save_publication_settings", { input: { ...base, bodyFontSize: 22 } }),
    ).rejects.toThrow("Body font size must be between 9 and 14 points.");
    await expect(
      invoke("save_publication_settings", { input: { ...base, lineHeight: 400 } }),
    ).rejects.toThrow("Line spacing must be between 120% and 180%.");
    await expect(
      invoke("save_publication_settings", { input: { ...base, author: "A\nAuthor" } }),
    ).rejects.toThrow("Author must not contain control characters.");
    await expect(
      invoke("save_publication_settings", { input: { ...base, trimSize: "pamphlet" } }),
    ).rejects.toThrow("Trim size must be a5, trade, letter, or a4.");
    await expect(
      invoke("save_publication_settings", {
        input: { ...base, dedication: "x".repeat(1001) },
      }),
    ).rejects.toThrow("Dedication must be 1000 characters or fewer.");
    await expect(
      invoke("save_publication_settings", {
        input: { ...base, acknowledgments: "Bad\u0007text" },
      }),
    ).rejects.toThrow("Acknowledgments must not contain control characters.");
    await expect(
      invoke("save_publication_settings", {
        input: { ...base, aboutAuthor: "x".repeat(2001) },
      }),
    ).rejects.toThrow("About the author must be 2000 characters or fewer.");

    const saved = (await invoke("save_publication_settings", {
      input: {
        ...base,
        title: "  The Salt Road  ",
        dedication: "  For the harbour keepers.\r\n\tAlways.  ",
        includeTableOfContents: false,
      },
    })) as PublicationSettings;
    expect(saved.title).toBe("The Salt Road");
    expect(saved.trimSize).toBe("a5");
    expect(saved.dedication).toBe("For the harbour keepers.\n\tAlways.");
    expect(saved.acknowledgments).toBe("Thanks to the lighthouse crew.");
    expect(saved.aboutAuthor).toBe("A. Author writes by the sea.");
    expect(saved.includeTableOfContents).toBe(false);
    expect(saved.updatedAt).not.toBe("");

    const loaded = (await invoke("get_publication_settings")) as PublicationSettings;
    expect(loaded).toEqual(saved);
  });

  it("reports preflight errors, warnings, and length from committed chapters", async () => {
    const initial = (await invoke("get_publication_preflight")) as PublicationPreflight;
    expect(initial.chapterCount).toBe(3);
    expect(initial.wordCount).toBeGreaterThan(0);
    expect(initial.errorCount).toBe(0);
    expect(initial.canExport).toBe(true);
    expect(initial.checks.find((check) => check.id === "author")?.status).toBe("warning");
    expect(initial.checks.find((check) => check.id === "layout")?.detail).toContain(
      "Trade (6 × 9 in)",
    );
    expect(initial.checks.find((check) => check.id === "contents")?.detail).toBe(
      "Table of contents will list 3 committed chapters in reading order. No dedication, acknowledgments, or about the author page set.",
    );
    expect(initial.estimatedPages).toBeGreaterThanOrEqual(5);

    const saved = (await invoke("save_publication_settings", {
      input: {
        title: "The Cartographer's Daughter",
        author: "Mara Vale",
        language: "en",
        publisher: "Harbour Press",
        rights: "All rights reserved.",
        trimSize: "trade",
        bodyFontSize: 11,
        lineHeight: 150,
        dedication: "For the harbour keepers.",
        acknowledgments: "Thanks to the lighthouse crew.",
        aboutAuthor: "Mara Vale writes by the sea.",
        includeTableOfContents: true,
      },
    })) as PublicationSettings;
    const ready = (await invoke("get_publication_preflight")) as PublicationPreflight;
    expect(ready.warningCount).toBe(0);
    expect(ready.checks.find((check) => check.id === "author")?.detail).toBe("Author name is set.");
    expect(ready.checks.find((check) => check.id === "contents")?.detail).toBe(
      "Table of contents will list 3 committed chapters in reading order. Included: dedication, acknowledgments, about the author.",
    );
    expect(saved.author).toBe("Mara Vale");
    expect(saved.dedication).toBe("For the harbour keepers.");
    expect(saved.includeTableOfContents).toBe(true);

    const workspace = (await invoke("get_workspace")) as WorkspaceSnapshot;
    const bookId = workspace.books[0]!.id;
    const created = (await invoke("create_document", {
      input: {
        bookId,
        parentId: null,
        kind: "chapter",
        title: "Unwritten",
      },
    })) as DocumentSummary;
    const uncommitted = (await invoke("get_publication_preflight")) as PublicationPreflight;
    expect(uncommitted.chapterCount).toBe(3);
    expect(uncommitted.checks.find((check) => check.id === "uncommitted")?.status).toBe("warning");
    expect(uncommitted.canExport).toBe(true);

    await invoke("commit_revision", {
      input: {
        documentId: created.id,
        contentJson: JSON.stringify({ type: "doc", content: [] }),
        baseRevisionId: null,
        reason: "manual",
      },
    });
    const withEmpty = (await invoke("get_publication_preflight")) as PublicationPreflight;
    expect(withEmpty.chapterCount).toBe(4);
    expect(withEmpty.checks.find((check) => check.id === "chapter_text")?.status).toBe("warning");
  });

  it("exports PDF and EPUB and reports unsupported formatting", async () => {
    const pdf = (await invoke("export_project", {
      input: { format: "pdf" },
    })) as ExportResult;
    expect(pdf.format).toBe("pdf");
    expect(pdf.path).toMatch(/\.pdf$/);
    expect(pdf.warnings).toEqual([]);
    const epub = (await invoke("export_project", {
      input: { format: "epub" },
    })) as ExportResult;
    expect(epub.format).toBe("epub");
    expect(epub.path).toMatch(/\.epub$/);
    await expect(invoke("export_project", { input: { format: "rtf" } })).rejects.toThrow(
      "Export format must be markdown, text, docx, pdf, or epub.",
    );

    const content = JSON.stringify({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "A link", marks: [{ type: "link" }] },
            { type: "text", text: " and 漢字." },
          ],
        },
        { type: "codeBlock", content: [{ type: "text", text: "let x = 1;" }] },
        { type: "mystery", content: [{ type: "text", text: "Hidden" }] },
      ],
    });
    const epubWarnings = collectMockPublicationWarnings(content, false);
    expect(epubWarnings).toContain("Links were kept as plain text.");
    expect(epubWarnings).toContain("Code blocks were exported as plain text.");
    expect(epubWarnings).toContain("Unsupported block 'mystery' was exported as plain text.");
    expect(epubWarnings.join(" ")).not.toContain("built-in PDF fonts");
    const pdfWarnings = collectMockPublicationWarnings(content, true);
    expect(pdfWarnings.join(" ")).toContain("built-in PDF fonts");
  });
});

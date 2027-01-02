import type {
  HealthStatus,
  PublicationPreflight,
  PublicationPreflightCheck,
  PublicationSettings,
  SavePublicationSettingsInput,
  TrimSize,
} from "@coauthor/contracts";
import { IpcError } from "@/lib/errors";
import { PUBLICATION_TEXT_LIMITS, trimLabel } from "@/lib/publication";

const TRIM_POINTS: Record<TrimSize, [number, number]> = {
  a5: [419.53, 595.28],
  trade: [432, 648],
  letter: [612, 792],
  a4: [595.28, 841.89],
};

export const PUBLICATION_WARNINGS = {
  link: "Links were kept as plain text.",
  underline: "Underlined text was kept as plain text.",
  strike: "Strike-through was kept as plain text.",
  code: "Inline code was kept as plain text.",
  codeBlock: "Code blocks were exported as plain text.",
  pdfCharacters:
    "Some characters could not be represented in the built-in PDF fonts and were replaced with '?'.",
} as const;

export interface MockPublicationDocument {
  id: string;
  bookId: string;
  title: string;
  position: number;
  wordCount: number;
}

export interface MockPublicationProject {
  name: string;
  books: Array<{ id: string; title: string; position: number }>;
  documents: MockPublicationDocument[];
  revisions: Record<string, Array<{ id: string; wordCount: number; createdAt: string }>>;
  revisionContent: Record<string, string>;
  drafts: Record<string, unknown>;
}

export function defaultMockPublicationSettings(projectName: string): PublicationSettings {
  return {
    title: projectName,
    author: "",
    language: "en",
    publisher: "",
    rights: "",
    trimSize: "trade",
    bodyFontSize: 11,
    lineHeight: 150,
    dedication: "",
    acknowledgments: "",
    aboutAuthor: "",
    includeTableOfContents: true,
    updatedAt: "",
  };
}

export function migrateMockPublication(project: {
  publicationSettings?: PublicationSettings | null;
}): void {
  const stored = project.publicationSettings as Partial<PublicationSettings> | null | undefined;
  project.publicationSettings = stored
    ? {
        title: stored.title ?? "",
        author: stored.author ?? "",
        language: stored.language ?? "en",
        publisher: stored.publisher ?? "",
        rights: stored.rights ?? "",
        trimSize: stored.trimSize ?? "trade",
        bodyFontSize: stored.bodyFontSize ?? 11,
        lineHeight: stored.lineHeight ?? 150,
        dedication: stored.dedication ?? "",
        acknowledgments: stored.acknowledgments ?? "",
        aboutAuthor: stored.aboutAuthor ?? "",
        includeTableOfContents: stored.includeTableOfContents ?? true,
        updatedAt: stored.updatedAt ?? "",
      }
    : null;
}

function hasControlCharacters(text: string): boolean {
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) return true;
  }
  return false;
}

function validateText(value: string, label: string, max: number, required: boolean): string {
  const text = value.trim();
  if (required && !text) {
    throw new IpcError("validation_error", `${label} is required.`);
  }
  if ([...text].length > max) {
    throw new IpcError("validation_error", `${label} must be ${max} characters or fewer.`);
  }
  if (hasControlCharacters(text)) {
    throw new IpcError("validation_error", `${label} must not contain control characters.`);
  }
  return text;
}

function validateMatter(value: string, label: string, max: number): string {
  const text = value.replace(/\r\n?/g, "\n").trim();
  if ([...text].length > max) {
    throw new IpcError("validation_error", `${label} must be ${max} characters or fewer.`);
  }
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    const control = code <= 0x1f || (code >= 0x7f && code <= 0x9f);
    if (control && character !== "\n" && character !== "\t") {
      throw new IpcError("validation_error", `${label} must not contain control characters.`);
    }
  }
  return text;
}

function validateLanguage(value: string): string {
  const language = value.trim();
  if (!/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(language) || language.length > 35) {
    throw new IpcError("validation_error", "Use a language code such as en or en-GB.");
  }
  return language;
}

export function saveMockPublicationSettings(
  input: SavePublicationSettingsInput,
  timestamp: string,
): PublicationSettings {
  const title = validateText(input.title, "Publication title", 200, true);
  const author = validateText(input.author, "Author", 200, false);
  const language = validateLanguage(input.language);
  const publisher = validateText(input.publisher, "Publisher", 200, false);
  const rights = validateText(input.rights, "Rights notice", 500, false);
  const dedication = validateMatter(
    input.dedication,
    "Dedication",
    PUBLICATION_TEXT_LIMITS.dedication,
  );
  const acknowledgments = validateMatter(
    input.acknowledgments,
    "Acknowledgments",
    PUBLICATION_TEXT_LIMITS.acknowledgments,
  );
  const aboutAuthor = validateMatter(
    input.aboutAuthor,
    "About the author",
    PUBLICATION_TEXT_LIMITS.aboutAuthor,
  );
  if (typeof input.includeTableOfContents !== "boolean") {
    throw new IpcError("validation_error", "Include table of contents must be true or false.");
  }
  if (!Object.prototype.hasOwnProperty.call(TRIM_POINTS, input.trimSize)) {
    throw new IpcError("validation_error", "Trim size must be a5, trade, letter, or a4.");
  }
  if (!Number.isInteger(input.bodyFontSize) || input.bodyFontSize < 9 || input.bodyFontSize > 14) {
    throw new IpcError("validation_error", "Body font size must be between 9 and 14 points.");
  }
  if (!Number.isInteger(input.lineHeight) || input.lineHeight < 120 || input.lineHeight > 180) {
    throw new IpcError("validation_error", "Line spacing must be between 120% and 180%.");
  }
  return {
    title,
    author,
    language,
    publisher,
    rights,
    trimSize: input.trimSize,
    bodyFontSize: input.bodyFontSize,
    lineHeight: input.lineHeight,
    dedication,
    acknowledgments,
    aboutAuthor,
    includeTableOfContents: input.includeTableOfContents,
    updatedAt: timestamp,
  };
}

interface ScanState {
  warnings: string[];
  pdfUnsupported: boolean;
}

function addWarning(state: ScanState, message: string): void {
  if (!state.warnings.includes(message)) state.warnings.push(message);
}

function isWinAnsi(character: string): boolean {
  const code = character.codePointAt(0) ?? 0;
  if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa1 && code <= 0xff)) return true;
  return (
    character === "\u00a0" ||
    character === "\u2018" ||
    character === "\u2019" ||
    character === "\u201c" ||
    character === "\u201d" ||
    character === "\u2022" ||
    character === "\u2013" ||
    character === "\u2014" ||
    character === "\u2026"
  );
}

function scanText(text: string, pdf: boolean, state: ScanState): void {
  if (!pdf) return;
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    const control = code < 0x20 || (code >= 0x7f && code <= 0x9f);
    if (!control && !isWinAnsi(character)) state.pdfUnsupported = true;
  }
}

function nodeText(node: Record<string, unknown>): string {
  if (typeof node.text === "string") return node.text;
  if (!Array.isArray(node.content)) return "";
  return node.content
    .map((child) =>
      child && typeof child === "object" ? nodeText(child as Record<string, unknown>) : "",
    )
    .join("\n");
}

function scanInline(node: Record<string, unknown>, pdf: boolean, state: ScanState): void {
  if (typeof node.text === "string") {
    if (Array.isArray(node.marks)) {
      for (const mark of node.marks) {
        const type =
          mark && typeof mark === "object" ? (mark as { type?: string }).type : undefined;
        if (type === "link") addWarning(state, PUBLICATION_WARNINGS.link);
        if (type === "underline") addWarning(state, PUBLICATION_WARNINGS.underline);
        if (type === "strike") addWarning(state, PUBLICATION_WARNINGS.strike);
        if (type === "code") addWarning(state, PUBLICATION_WARNINGS.code);
      }
    }
    scanText(node.text, pdf, state);
  }
  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      if (child && typeof child === "object") {
        scanInline(child as Record<string, unknown>, pdf, state);
      }
    }
  }
}

function scanBlock(node: Record<string, unknown>, pdf: boolean, state: ScanState): void {
  const type = typeof node.type === "string" ? node.type : "";
  switch (type) {
    case "paragraph":
    case "heading":
      scanInline(node, pdf, state);
      return;
    case "blockquote":
    case "bulletList":
    case "orderedList":
    case "listItem":
      if (Array.isArray(node.content)) {
        for (const child of node.content) {
          if (child && typeof child === "object") {
            scanBlock(child as Record<string, unknown>, pdf, state);
          }
        }
      }
      return;
    case "codeBlock":
      addWarning(state, PUBLICATION_WARNINGS.codeBlock);
      scanText(nodeText(node), pdf, state);
      return;
    case "horizontalRule":
    case "hardBreak":
      return;
    default: {
      const text = nodeText(node);
      if (text.trim()) {
        addWarning(state, `Unsupported block '${type}' was exported as plain text.`);
        scanText(text, pdf, state);
      }
    }
  }
}

export function collectMockPublicationWarnings(contentJson: string, pdf: boolean): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(contentJson);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== "object") return [];
  const state: ScanState = { warnings: [], pdfUnsupported: false };
  const root = parsed as Record<string, unknown>;
  if (Array.isArray(root.content)) {
    for (const child of root.content) {
      if (child && typeof child === "object") {
        scanBlock(child as Record<string, unknown>, pdf, state);
      }
    }
  }
  if (pdf && state.pdfUnsupported) addWarning(state, PUBLICATION_WARNINGS.pdfCharacters);
  return state.warnings;
}

function countLabel(count: number, singular: string, plural: string): string {
  return count === 1 ? `1 ${singular}` : `${count} ${plural}`;
}

function check(
  id: string,
  label: string,
  status: HealthStatus,
  detail: string,
): PublicationPreflightCheck {
  return { id, label, status, detail };
}

export function committedPublicationDocuments(project: MockPublicationProject) {
  const bookOrder = new Map(
    [...project.books]
      .sort(
        (left, right) => left.position - right.position || left.title.localeCompare(right.title),
      )
      .map((book, index) => [book.id, index]),
  );
  return project.documents
    .filter((document) => bookOrder.has(document.bookId))
    .map((document) => ({
      document,
      revision: project.revisions[document.id]?.[0] ?? null,
      bookIndex: bookOrder.get(document.bookId) ?? 0,
    }))
    .filter((entry): entry is typeof entry & { revision: { id: string; wordCount: number } } =>
      Boolean(entry.revision),
    )
    .sort(
      (left, right) =>
        left.bookIndex - right.bookIndex ||
        left.document.position - right.document.position ||
        left.document.title.localeCompare(right.document.title),
    );
}

export function publicationWarningsForProject(
  project: MockPublicationProject,
  pdf: boolean,
): string[] {
  const warnings: string[] = [];
  for (const entry of committedPublicationDocuments(project)) {
    const content = project.revisionContent[entry.revision.id] ?? "";
    for (const warning of collectMockPublicationWarnings(content, pdf)) {
      if (!warnings.includes(warning)) warnings.push(warning);
    }
  }
  return warnings;
}

export function mockPublicationPreflight(
  project: MockPublicationProject,
  settings: PublicationSettings,
): PublicationPreflight {
  const committed = committedPublicationDocuments(project);
  const chapterCount = committed.length;
  const wordCount = committed.reduce((total, entry) => total + entry.revision.wordCount, 0);
  const uncommitted = project.documents.filter(
    (document) => (project.revisions[document.id]?.length ?? 0) === 0,
  ).length;

  let emptyChapters = 0;
  let recoveryDrafts = 0;
  const formattingWarnings: string[] = [];
  const chapterWords: number[] = [];
  for (const entry of committed) {
    const content = project.revisionContent[entry.revision.id] ?? "";
    let text: string;
    try {
      text = nodeText(JSON.parse(content) as Record<string, unknown>);
    } catch {
      text = "";
    }
    if (!text.trim()) emptyChapters += 1;
    for (const warning of collectMockPublicationWarnings(content, true)) {
      if (!formattingWarnings.includes(warning)) formattingWarnings.push(warning);
    }
    chapterWords.push(entry.revision.wordCount);
    if (project.drafts[entry.document.id]) recoveryDrafts += 1;
  }

  const [pageWidth, pageHeight] = TRIM_POINTS[settings.trimSize];
  // Mirrors domain::publication::page_metrics in Rust so preflight estimates
  // match the PDF writer's usable area.
  const marginX = Math.max(pageWidth * 0.11, 36);
  const marginTop = Math.max(pageHeight * 0.095, 42);
  const marginBottom = Math.max(pageHeight * 0.11, 46);
  const usableWidth = pageWidth - 2 * marginX;
  const usableHeight = pageHeight - marginTop - marginBottom;
  const leading = (settings.bodyFontSize * settings.lineHeight) / 100;
  const linesPerPage = Math.max(Math.floor(usableHeight / leading), 1);
  const charsPerLine = Math.max(Math.floor(usableWidth / (settings.bodyFontSize * 0.48)), 10);
  const wordsPerPage = Math.max(Math.floor(linesPerPage * (charsPerLine / 6)), 1);
  let estimatedPages = 1 + (settings.includeTableOfContents ? 1 : 0);
  if (settings.dedication.trim()) estimatedPages += 1;
  if (settings.acknowledgments.trim()) estimatedPages += 1;
  if (settings.aboutAuthor.trim()) estimatedPages += 1;
  for (const words of chapterWords) {
    estimatedPages += Math.max(Math.ceil(words / wordsPerPage), 1);
  }

  const checks: PublicationPreflightCheck[] = [];
  checks.push(
    chapterCount === 0
      ? check(
          "chapters",
          "Committed chapters",
          "error",
          "This project has no committed chapters to export.",
        )
      : check(
          "chapters",
          "Committed chapters",
          "ok",
          `${countLabel(chapterCount, "committed chapter", "committed chapters")} in reading order.`,
        ),
  );
  checks.push(
    chapterCount === 0
      ? check("chapter_text", "Chapter text", "ok", "Nothing to check yet.")
      : emptyChapters > 0
        ? check(
            "chapter_text",
            "Chapter text",
            "warning",
            `${countLabel(emptyChapters, "committed chapter", "committed chapters")} with no text will export as a title-only page.`,
          )
        : check("chapter_text", "Chapter text", "ok", "Every committed chapter has text."),
  );
  checks.push(
    uncommitted > 0
      ? check(
          "uncommitted",
          "Uncommitted chapters",
          "warning",
          uncommitted === 1
            ? "1 active document has no committed revision and will be skipped. Commit it before export."
            : `${uncommitted} active documents have no committed revision and will be skipped. Commit them before export.`,
        )
      : check(
          "uncommitted",
          "Uncommitted chapters",
          "ok",
          "Every active chapter has a committed revision.",
        ),
  );
  checks.push(
    recoveryDrafts > 0
      ? check(
          "recovery_drafts",
          "Unsaved recovery drafts",
          "warning",
          recoveryDrafts === 1
            ? "1 chapter has an unsaved recovery draft. Export uses the last committed revision."
            : `${recoveryDrafts} chapters have an unsaved recovery draft. Export uses the last committed revision.`,
        )
      : check(
          "recovery_drafts",
          "Unsaved recovery drafts",
          "ok",
          "No unsaved recovery drafts found.",
        ),
  );
  checks.push(
    settings.author.trim()
      ? check("author", "Author metadata", "ok", "Author name is set.")
      : check(
          "author",
          "Author metadata",
          "warning",
          "Add an author name for the PDF title page and EPUB metadata.",
        ),
  );
  checks.push(
    check(
      "metadata",
      "Publication metadata",
      "ok",
      `Language ${settings.language}. Publisher ${
        settings.publisher.trim() ? "set" : "not set"
      }. Rights notice ${settings.rights.trim() ? "set" : "not set"}.`,
    ),
  );
  checks.push(
    check(
      "layout",
      "Page setup",
      "ok",
      `${trimLabel(settings.trimSize)}; ${settings.bodyFontSize} pt body; ${settings.lineHeight}% line spacing. PDF uses built-in Times fonts; EPUB reflows to the reader's screen.`,
    ),
  );
  checks.push(
    formattingWarnings.length === 0
      ? check(
          "formatting",
          "Formatting",
          "ok",
          "Bold, italic, headings, lists, quotes, scene breaks, and code blocks are supported. Links and underlines are kept as plain text.",
        )
      : check("formatting", "Formatting", "warning", formattingWarnings.join(" ")),
  );
  const matter: string[] = [];
  if (settings.dedication.trim()) matter.push("dedication");
  if (settings.acknowledgments.trim()) matter.push("acknowledgments");
  if (settings.aboutAuthor.trim()) matter.push("about the author");
  const tocDetail = settings.includeTableOfContents
    ? `Table of contents will list ${countLabel(chapterCount, "committed chapter", "committed chapters")} in reading order.`
    : "Table of contents is turned off.";
  const matterDetail = matter.length
    ? `Included: ${matter.join(", ")}.`
    : "No dedication, acknowledgments, or about the author page set.";
  checks.push(check("contents", "Contents and book matter", "ok", `${tocDetail} ${matterDetail}`));
  checks.push(
    check(
      "length",
      "Length",
      "ok",
      `${countLabel(wordCount, "word", "words")}; about ${
        estimatedPages === 1 ? "1 estimated page" : `${estimatedPages} estimated pages`
      }.`,
    ),
  );

  const warningCount = checks.filter((item) => item.status === "warning").length;
  const errorCount = checks.filter((item) => item.status === "error").length;
  return {
    checks,
    chapterCount,
    wordCount,
    estimatedPages,
    warningCount,
    errorCount,
    canExport: errorCount === 0,
  };
}

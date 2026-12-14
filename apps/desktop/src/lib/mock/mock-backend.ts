import type {
  AppInfo,
  ArchivedDocumentSummary,
  BookSummary,
  CommitRevisionInput,
  CreateBookInput,
  CreateDocumentInput,
  CreateProjectInput,
  CreateSnapshotInput,
  DocumentContent,
  DocumentSummary,
  ExportResult,
  ImportPreview,
  ImportResult,
  ProjectHealth,
  ProjectSummary,
  RecentProject,
  RenameDocumentInput,
  ReorderDocumentInput,
  RevisionContent,
  RevisionSummary,
  SaveDraftInput,
  SaveDraftResult,
  SearchInput,
  SearchResult,
  SnapshotSummary,
  WorkspaceSnapshot,
} from "@writer-copilot/contracts";
import {
  EMPTY_DOCUMENT_JSON,
  countWordsInDocument,
  parseEditorDocument,
  textBlocks,
} from "@/lib/editor-content";
import { IpcError } from "@/lib/errors";

const STORAGE_KEY = "writer-copilot.mock.v1";
const DEFAULT_PARENT = "~/Documents/Writer Copilot";

interface MockDraft {
  contentJson: string;
  baseRevisionId: string | null;
  savedAt: string;
}

interface MockProject {
  id: string;
  name: string;
  path: string;
  schemaVersion: number;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string;
  listed: boolean;
  books: BookSummary[];
  documents: DocumentSummary[];
  archived: ArchivedDocumentSummary[];
  revisions: Record<string, RevisionSummary[]>;
  revisionContent: Record<string, string>;
  snapshots: Record<string, SnapshotSummary[]>;
  drafts: Record<string, MockDraft>;
}

interface MockState {
  version: 1;
  currentId: string | null;
  projects: MockProject[];
}

function now(): string {
  return new Date().toISOString();
}

function id(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (character) =>
    (Number(character) ^ (Math.floor(Math.random() * 16) >> (Number(character) / 4))).toString(16),
  );
}

function hashContent(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function contentWordCount(contentJson: string): number {
  return countWordsInDocument(parseEditorDocument(contentJson));
}

function sameContent(left: string, right: string): boolean {
  try {
    return JSON.stringify(JSON.parse(left)) === JSON.stringify(JSON.parse(right));
  } catch {
    return left === right;
  }
}

function importTitle(path: string): string {
  const name = path.split(/[\\/]/).pop() ?? "Imported manuscript";
  return name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ") || "Imported manuscript";
}

function mockSnippet(text: string, needle: string): string {
  const index = text.toLocaleLowerCase().indexOf(needle);
  if (index === -1) return text.slice(0, 120);
  const start = Math.max(0, index - 40);
  const end = Math.min(text.length, index + needle.length + 40);
  return `${start > 0 ? "…" : ""}${text.slice(start, index)}‹${text.slice(
    index,
    index + needle.length,
  )}›${text.slice(index + needle.length, end)}${end < text.length ? "…" : ""}`;
}

function buildDocument(paragraphs: string[]): string {
  return JSON.stringify({
    type: "doc",
    content: paragraphs.map((text) => ({
      type: "paragraph",
      content: text ? [{ type: "text", text }] : [],
    })),
  });
}

function seedProject(): MockProject {
  const createdAt = new Date(Date.now() - 1000 * 60 * 60 * 30).toISOString();
  const chapterOneId = id();
  const chapterTwoId = id();
  const chapterThreeId = id();
  const bookId = id();
  const projectId = id();
  const opening = buildDocument([
    "The tide went out at dawn and did not come back.",
    "Mara found the boat where the gulls had left it, keel up in the eelgrass, its name still legible beneath a decade of salt: The Cartographer's Daughter.",
    "She had come home to bury her father. The sea, apparently, had other plans.",
  ]);
  const second = buildDocument([
    "Every map in the house was wrong in the same place.",
    "Her father had drawn the coastline from memory, and memory, like any good liar, had improved the story. The harbour was wider. The reef was closer. The road inland curved toward a village that no longer existed.",
    "Mara set the map against the window and traced the missing road with one finger.",
  ]);
  const third = buildDocument([
    "By evening the wind had turned, and with it the house.",
    "Doors opened by themselves. The kettle sang in a key her father used to whistle. Somewhere below the floorboards, water moved through a channel no survey had ever recorded.",
  ]);

  const revisions: Record<string, RevisionSummary[]> = {};
  const revisionContent: Record<string, string> = {};
  const documents: DocumentSummary[] = [];
  const chapters = [
    { id: chapterOneId, title: "The Salt Road", content: opening, position: 0 },
    { id: chapterTwoId, title: "A Map of Small Lies", content: second, position: 1 },
    { id: chapterThreeId, title: "What the Tide Left", content: third, position: 2 },
  ];

  for (const chapter of chapters) {
    const revisionId = id();
    const words = contentWordCount(chapter.content);
    revisions[chapter.id] = [
      {
        id: revisionId,
        documentId: chapter.id,
        revisionNumber: 1,
        wordCount: words,
        reason: "manual",
        contentHash: hashContent(chapter.content),
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 20).toISOString(),
        isCurrent: true,
      },
    ];
    revisionContent[revisionId] = chapter.content;
    documents.push({
      id: chapter.id,
      bookId,
      parentId: null,
      kind: "chapter",
      title: chapter.title,
      position: chapter.position,
      wordCount: words,
      updatedAt: createdAt,
    });
  }

  const openingRevision = revisions[chapterOneId]?.[0];
  const project: MockProject = {
    id: projectId,
    name: "The Cartographer's Daughter",
    path: `${DEFAULT_PARENT}/The Cartographer's Daughter`,
    schemaVersion: 1,
    createdAt,
    updatedAt: createdAt,
    lastOpenedAt: createdAt,
    listed: true,
    books: [
      {
        id: bookId,
        title: "Book One",
        position: 0,
        createdAt,
        updatedAt: createdAt,
      },
    ],
    documents,
    archived: [],
    revisions,
    revisionContent,
    snapshots: openingRevision
      ? {
          [chapterOneId]: [
            {
              id: id(),
              documentId: chapterOneId,
              name: "Opening image",
              revisionId: openingRevision.id,
              revisionNumber: 1,
              wordCount: openingRevision.wordCount,
              createdAt: new Date(Date.now() - 1000 * 60 * 60 * 10).toISOString(),
            },
          ],
        }
      : {},
    drafts: {},
  };
  return project;
}

function initialState(): MockState {
  return {
    version: 1,
    currentId: null,
    projects: [seedProject()],
  };
}

function loadState(): MockState {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return initialState();
    const parsed = JSON.parse(stored) as MockState;
    if (parsed.version !== 1 || !Array.isArray(parsed.projects)) return initialState();
    for (const project of parsed.projects) project.archived ??= [];
    return parsed;
  } catch {
    return initialState();
  }
}

class MockBackend {
  private state: MockState;

  constructor() {
    this.state = loadState();
  }

  private save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // The mock is a development aid; persistence is best-effort.
    }
  }

  private get currentProject(): MockProject {
    const project = this.state.projects.find((entry) => entry.id === this.state.currentId);
    if (!project) {
      throw new IpcError("no_project_open", "No project is currently open.");
    }
    return project;
  }

  private projectSummary(project: MockProject): ProjectSummary {
    return {
      id: project.id,
      name: project.name,
      path: project.path,
      schemaVersion: project.schemaVersion,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
      bookCount: project.books.length,
      documentCount: project.documents.length,
      wordCount: project.documents.reduce((total, document) => total + document.wordCount, 0),
    };
  }

  private revisionBackedProject(project: MockProject): MockProject {
    return project;
  }

  invoke(command: string, args?: unknown): unknown {
    switch (command) {
      case "app_info":
        return {
          name: "Writer Copilot",
          version: "0.1.0-preview",
          schemaVersion: 1,
          platform: "web-preview",
        } satisfies AppInfo;
      case "default_project_parent":
        return DEFAULT_PARENT;
      case "list_recent_projects":
        return this.state.projects
          .filter((project) => project.listed)
          .sort((left, right) => right.lastOpenedAt.localeCompare(left.lastOpenedAt))
          .map((project): RecentProject => ({
            id: project.id,
            name: project.name,
            path: project.path,
            lastOpenedAt: project.lastOpenedAt,
            available: true,
          }));
      case "remove_recent_project": {
        const { path } = args as { path: string };
        const project = this.state.projects.find((entry) => entry.path === path);
        if (project) project.listed = false;
        this.save();
        return null;
      }
      case "create_project": {
        const input = args as { input: CreateProjectInput };
        const name = input.input.name.trim();
        if (!name) {
          throw new IpcError("validation_error", "Enter a project name before continuing.");
        }
        const path = `${input.input.parentDirectory}/${name}`;
        if (this.state.projects.some((project) => project.path === path)) {
          throw new IpcError(
            "validation_error",
            `A file or folder named '${name}' already exists in that location.`,
          );
        }
        const timestamp = now();
        const project: MockProject = {
          id: id(),
          name,
          path,
          schemaVersion: 1,
          createdAt: timestamp,
          updatedAt: timestamp,
          lastOpenedAt: timestamp,
          listed: true,
          books: [],
          documents: [],
          archived: [],
          revisions: {},
          revisionContent: {},
          snapshots: {},
          drafts: {},
        };
        this.state.projects.push(project);
        this.state.currentId = project.id;
        this.save();
        return this.projectSummary(project);
      }
      case "open_project": {
        const { path } = args as { path: string };
        const project = this.state.projects.find((entry) => entry.path === path);
        if (!project) {
          throw new IpcError("project_not_found", `No project exists at ${path}.`);
        }
        project.listed = true;
        project.lastOpenedAt = now();
        this.state.currentId = project.id;
        this.save();
        return this.projectSummary(project);
      }
      case "close_project":
        this.state.currentId = null;
        this.save();
        return null;
      case "current_project": {
        const project = this.state.projects.find((entry) => entry.id === this.state.currentId);
        return project ? this.projectSummary(project) : null;
      }
      case "check_project_health": {
        const project = this.currentProject;
        const drafts = Object.values(project.drafts).length;
        return {
          status: drafts > 0 ? "warning" : "ok",
          checkedAt: now(),
          checks: [
            { id: "manifest", label: "Project manifest", status: "ok", detail: project.path },
            {
              id: "schema",
              label: "Project schema",
              status: "ok",
              detail: "version 1 (supported: 1)",
            },
            {
              id: "database-integrity",
              label: "Database integrity",
              status: "ok",
              detail: "ok",
            },
            {
              id: "recovery",
              label: "Unsaved recovery drafts",
              status: drafts > 0 ? "warning" : "ok",
              detail: `${drafts} recovery draft(s), 0 pending write marker(s)`,
            },
          ],
        } satisfies ProjectHealth;
      }
      case "get_workspace": {
        const project = this.revisionBackedProject(this.currentProject);
        return {
          project: this.projectSummary(project),
          books: [...project.books].sort((left, right) => left.position - right.position),
          documents: [...project.documents].sort((left, right) => left.position - right.position),
          archivedDocuments: [...project.archived].sort((left, right) =>
            right.archivedAt.localeCompare(left.archivedAt),
          ),
        } satisfies WorkspaceSnapshot;
      }
      case "create_book": {
        const input = args as { input: CreateBookInput };
        const project = this.currentProject;
        const title = input.input.title.trim();
        if (!title) throw new IpcError("validation_error", "Give this book a title.");
        const timestamp = now();
        const book: BookSummary = {
          id: id(),
          title,
          position: project.books.length,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        project.books.push(book);
        project.updatedAt = timestamp;
        this.save();
        return book;
      }
      case "create_document": {
        const input = args as { input: CreateDocumentInput };
        const project = this.currentProject;
        const title = input.input.title.trim();
        if (!title) throw new IpcError("validation_error", "Give this chapter a title.");
        if (!project.books.some((book) => book.id === input.input.bookId)) {
          throw new IpcError("validation_error", "That book no longer exists in this project.");
        }
        const timestamp = now();
        const position = project.documents.filter(
          (document) => document.bookId === input.input.bookId,
        ).length;
        const document: DocumentSummary = {
          id: id(),
          bookId: input.input.bookId,
          parentId: input.input.parentId ?? null,
          kind: input.input.kind,
          title,
          position,
          wordCount: 0,
          updatedAt: timestamp,
        };
        project.documents.push(document);
        project.revisions[document.id] = [];
        project.updatedAt = timestamp;
        this.save();
        return document;
      }
      case "rename_document": {
        const input = args as { input: RenameDocumentInput };
        const project = this.currentProject;
        const document = project.documents.find((entry) => entry.id === input.input.documentId);
        if (!document) {
          throw new IpcError("validation_error", "That document no longer exists.");
        }
        const title = input.input.title.trim();
        if (!title) throw new IpcError("validation_error", "Give this document a title.");
        document.title = title;
        document.updatedAt = now();
        this.save();
        return document;
      }
      case "archive_document": {
        const { documentId } = args as { documentId: string };
        const project = this.currentProject;
        const target = project.documents.find((entry) => entry.id === documentId);
        if (!target) {
          throw new IpcError("validation_error", "That document no longer exists.");
        }
        const ids = new Set<string>([documentId]);
        let changed = true;
        while (changed) {
          changed = false;
          for (const document of project.documents) {
            if (document.parentId && ids.has(document.parentId) && !ids.has(document.id)) {
              ids.add(document.id);
              changed = true;
            }
          }
        }
        const timestamp = now();
        for (const id of ids) {
          const document = project.documents.find((entry) => entry.id === id);
          if (!document) continue;
          const bookTitle =
            project.books.find((book) => book.id === document.bookId)?.title ?? "Manuscript";
          project.archived.push({ document, bookTitle, archivedAt: timestamp });
          project.documents = project.documents.filter((entry) => entry.id !== id);
        }
        project.updatedAt = timestamp;
        this.save();
        return null;
      }
      case "restore_document": {
        const { documentId } = args as { documentId: string };
        const project = this.currentProject;
        const entry = project.archived.find((item) => item.document.id === documentId);
        if (!entry) {
          throw new IpcError("validation_error", "That document is already active.");
        }
        project.archived = project.archived.filter((item) => item.document.id !== documentId);
        const document = {
          ...entry.document,
          position: project.documents.filter(
            (item) =>
              item.bookId === entry.document.bookId && item.parentId === entry.document.parentId,
          ).length,
          updatedAt: now(),
        };
        project.documents.push(document);
        project.updatedAt = now();
        this.save();
        return null;
      }
      case "reorder_document": {
        const { input } = args as { input: ReorderDocumentInput };
        const project = this.currentProject;
        const document = project.documents.find((entry) => entry.id === input.documentId);
        if (!document) {
          throw new IpcError("validation_error", "That document no longer exists.");
        }
        if (input.direction !== "up" && input.direction !== "down") {
          throw new IpcError("validation_error", "Reorder direction must be up or down.");
        }
        const siblings = project.documents
          .filter(
            (entry) => entry.bookId === document.bookId && entry.parentId === document.parentId,
          )
          .sort((left, right) => left.position - right.position);
        const index = siblings.findIndex((entry) => entry.id === document.id);
        const target = input.direction === "up" ? index - 1 : index + 1;
        if (index === -1 || target < 0 || target >= siblings.length) {
          throw new IpcError(
            "validation_error",
            input.direction === "up"
              ? "This document is already first."
              : "This document is already last.",
          );
        }
        [siblings[index], siblings[target]] = [siblings[target]!, siblings[index]!];
        siblings.forEach((entry, position) => {
          entry.position = position;
          entry.updatedAt = now();
        });
        this.save();
        return null;
      }
      case "search_project": {
        const { input } = args as { input: SearchInput };
        const project = this.currentProject;
        const query = input.query.trim();
        if (query.length < 2) return [];
        const needle = query.toLocaleLowerCase();
        const results: SearchResult[] = [];
        for (const document of project.documents) {
          if (input.bookId && document.bookId !== input.bookId) continue;
          if (input.documentId && document.id !== input.documentId) continue;
          const revision = (project.revisions[document.id] ?? [])[0];
          if (!revision) continue;
          const contentJson = project.revisionContent[revision.id] ?? EMPTY_DOCUMENT_JSON;
          const bookTitle =
            project.books.find((book) => book.id === document.bookId)?.title ?? "Manuscript";
          for (const block of textBlocks(parseEditorDocument(contentJson))) {
            if (!block.text.toLocaleLowerCase().includes(needle)) continue;
            results.push({
              documentId: document.id,
              documentTitle: document.title,
              bookId: document.bookId,
              bookTitle,
              revisionId: revision.id,
              blockId: block.id,
              snippet: mockSnippet(block.text, needle),
              score: results.length,
            });
          }
        }
        return results.slice(0, Math.min(input.limit ?? 40, 100));
      }
      case "rebuild_search_index": {
        const project = this.currentProject;
        let documents = 0;
        let blocks = 0;
        for (const document of project.documents) {
          const revision = (project.revisions[document.id] ?? [])[0];
          if (!revision) continue;
          documents += 1;
          blocks += textBlocks(
            parseEditorDocument(project.revisionContent[revision.id] ?? EMPTY_DOCUMENT_JSON),
          ).length;
        }
        return { indexedDocuments: documents, indexedBlocks: blocks, rebuiltAt: now() };
      }
      case "preview_import": {
        const { path } = args as { path: string };
        const extension = path.split(".").pop()?.toLocaleLowerCase() ?? "";
        if (!["txt", "text", "md", "markdown", "docx"].includes(extension)) {
          throw new IpcError(
            "validation_error",
            "Choose a .txt, .md, .markdown, or .docx manuscript file.",
          );
        }
        const title = importTitle(path);
        return {
          path,
          format: extension === "docx" ? "docx" : extension === "txt" ? "text" : "markdown",
          title,
          headings: [`${title} — scene one`],
          wordCount: 14,
          warnings: ["Browser preview imports a sample chapter instead of reading this file."],
        } satisfies ImportPreview;
      }
      case "import_manuscript": {
        const input = args as {
          input: { path: string; bookId: string | null; title: string | null };
        };
        const project = this.currentProject;
        let bookId = input.input.bookId;
        if (!bookId) {
          bookId = project.books[0]?.id ?? null;
          if (!bookId) {
            const book = this.invoke("create_book", {
              input: { title: "Book One" },
            }) as BookSummary;
            bookId = book.id;
          }
        }
        if (!project.books.some((book) => book.id === bookId)) {
          throw new IpcError("validation_error", "That book no longer exists in this project.");
        }
        const title = input.input.title?.trim() || importTitle(input.input.path);
        const document = this.invoke("create_document", {
          input: { bookId, parentId: null, kind: "chapter", title },
        }) as DocumentSummary;
        const contentJson = JSON.stringify({
          type: "doc",
          content: [
            { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: title }] },
            {
              type: "paragraph",
              content: [
                { type: "text", text: "The lighthouse keeper was waiting with two cups of tea." },
              ],
            },
          ],
        });
        const loaded = this.invoke("load_document", { documentId: document.id }) as {
          revisionId: string | null;
        };
        const revision = this.invoke("commit_revision", {
          input: {
            documentId: document.id,
            contentJson,
            baseRevisionId: loaded.revisionId,
            reason: "import",
          },
        }) as RevisionSummary;
        return {
          document,
          revision,
          sourceCopyPath: `imports/mock-${revision.id}/source.${input.input.path.split(".").pop() ?? "md"}`,
          format: input.input.path.toLocaleLowerCase().endsWith(".docx") ? "docx" : "markdown",
          wordCount: revision.wordCount,
          warnings: ["Browser preview imports a sample chapter instead of reading this file."],
        } satisfies ImportResult;
      }
      case "export_project": {
        const { input } = args as { input: { format: string } };
        if (input.format !== "markdown" && input.format !== "text") {
          throw new IpcError("validation_error", "Export format must be markdown or text.");
        }
        const project = this.currentProject;
        const committed = project.documents.filter(
          (document) => (project.revisions[document.id] ?? []).length > 0,
        );
        if (committed.length === 0) {
          throw new IpcError(
            "validation_error",
            "This project has no committed chapters to export.",
          );
        }
        const slug =
          project.name
            .toLocaleLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "") || "manuscript";
        return {
          path: `exports/${slug}-${Date.now()}.${input.format === "text" ? "txt" : "md"}`,
          format: input.format,
          documentCount: committed.length,
          wordCount: committed.reduce((total, document) => total + document.wordCount, 0),
          warnings: input.format === "text" ? ["Plain text does not preserve emphasis."] : [],
        } satisfies ExportResult;
      }
      case "load_document": {
        const { documentId } = args as { documentId: string };
        const project = this.currentProject;
        const document = project.documents.find((entry) => entry.id === documentId);
        if (!document) {
          throw new IpcError("validation_error", "That document no longer exists.");
        }
        const revisions = project.revisions[documentId] ?? [];
        const current = revisions[0];
        let contentJson = EMPTY_DOCUMENT_JSON;
        let wordCount = 0;
        if (current) {
          contentJson = project.revisionContent[current.id] ?? EMPTY_DOCUMENT_JSON;
          wordCount = current.wordCount;
        }
        const draft = project.drafts[documentId];
        const recovered = Boolean(draft && !sameContent(draft.contentJson, contentJson));
        if (recovered && draft) {
          contentJson = draft.contentJson;
          wordCount = contentWordCount(draft.contentJson);
        }
        return {
          documentId: document.id,
          bookId: document.bookId,
          kind: document.kind,
          title: document.title,
          contentJson,
          revisionId: current?.id ?? null,
          revisionNumber: current?.revisionNumber ?? 0,
          wordCount,
          recovered,
          recoveredAt: recovered ? (draft?.savedAt ?? null) : null,
          updatedAt: document.updatedAt,
        } satisfies DocumentContent;
      }
      case "save_draft": {
        const input = args as { input: SaveDraftInput };
        const project = this.currentProject;
        const document = project.documents.find((entry) => entry.id === input.input.documentId);
        if (!document) throw new IpcError("validation_error", "That document no longer exists.");
        const revisions = project.revisions[document.id] ?? [];
        const current = revisions[0];
        const currentContent = current ? project.revisionContent[current.id] : undefined;
        if (currentContent && sameContent(currentContent, input.input.contentJson)) {
          delete project.drafts[document.id];
          this.save();
          return {
            savedAt: now(),
            wordCount: contentWordCount(input.input.contentJson),
            contentHash: hashContent(input.input.contentJson),
            pendingRecovery: false,
          } satisfies SaveDraftResult;
        }
        const savedAt = now();
        project.drafts[document.id] = {
          contentJson: input.input.contentJson,
          baseRevisionId: current?.id ?? input.input.baseRevisionId ?? null,
          savedAt,
        };
        this.save();
        return {
          savedAt,
          wordCount: contentWordCount(input.input.contentJson),
          contentHash: hashContent(input.input.contentJson),
          pendingRecovery: true,
        } satisfies SaveDraftResult;
      }
      case "discard_draft": {
        const { documentId } = args as { documentId: string };
        const project = this.currentProject;
        delete project.drafts[documentId];
        this.save();
        return null;
      }
      case "commit_revision": {
        const input = args as { input: CommitRevisionInput };
        const project = this.currentProject;
        const document = project.documents.find((entry) => entry.id === input.input.documentId);
        if (!document) throw new IpcError("validation_error", "That document no longer exists.");
        const revisions = project.revisions[document.id] ?? [];
        const current = revisions[0];
        if (input.input.baseRevisionId !== (current?.id ?? null)) {
          throw new IpcError(
            "revision_conflict",
            "This document changed since you opened it. Reopen it to continue.",
          );
        }
        if (
          current &&
          sameContent(project.revisionContent[current.id] ?? "", input.input.contentJson)
        ) {
          delete project.drafts[document.id];
          this.save();
          return current;
        }
        const timestamp = now();
        const revision: RevisionSummary = {
          id: id(),
          documentId: document.id,
          revisionNumber: (current?.revisionNumber ?? 0) + 1,
          wordCount: contentWordCount(input.input.contentJson),
          reason: input.input.reason,
          contentHash: hashContent(input.input.contentJson),
          createdAt: timestamp,
          isCurrent: true,
        };
        for (const existing of revisions) existing.isCurrent = false;
        revisions.unshift(revision);
        project.revisions[document.id] = revisions;
        project.revisionContent[revision.id] = input.input.contentJson;
        document.wordCount = revision.wordCount;
        document.updatedAt = timestamp;
        delete project.drafts[document.id];
        this.save();
        return revision;
      }
      case "list_revisions": {
        const { documentId } = args as { documentId: string };
        const project = this.currentProject;
        return project.revisions[documentId] ?? [];
      }
      case "get_revision_content": {
        const { revisionId } = args as { revisionId: string };
        const project = this.currentProject;
        for (const [documentId, revisions] of Object.entries(project.revisions)) {
          const revision = revisions.find((entry) => entry.id === revisionId);
          if (revision) {
            return {
              id: revision.id,
              documentId,
              revisionNumber: revision.revisionNumber,
              wordCount: revision.wordCount,
              reason: revision.reason,
              createdAt: revision.createdAt,
              contentJson: project.revisionContent[revision.id] ?? EMPTY_DOCUMENT_JSON,
            } satisfies RevisionContent;
          }
        }
        throw new IpcError("validation_error", "That revision no longer exists.");
      }
      case "create_snapshot": {
        const input = args as { input: CreateSnapshotInput };
        const project = this.currentProject;
        const name = input.input.name.trim();
        if (!name) {
          throw new IpcError("validation_error", "Give this snapshot a name before saving it.");
        }
        const revisions = project.revisions[input.input.documentId] ?? [];
        const revision = input.input.revisionId
          ? revisions.find((entry) => entry.id === input.input.revisionId)
          : revisions[0];
        if (!revision) {
          throw new IpcError(
            "validation_error",
            "Save a revision of this document before creating a snapshot.",
          );
        }
        const snapshot: SnapshotSummary = {
          id: id(),
          documentId: input.input.documentId,
          name,
          revisionId: revision.id,
          revisionNumber: revision.revisionNumber,
          wordCount: revision.wordCount,
          createdAt: now(),
        };
        project.snapshots[input.input.documentId] = [
          snapshot,
          ...(project.snapshots[input.input.documentId] ?? []),
        ];
        this.save();
        return snapshot;
      }
      case "list_snapshots": {
        const { documentId } = args as { documentId: string };
        return this.currentProject.snapshots[documentId] ?? [];
      }
      case "restore_snapshot": {
        const { snapshotId } = args as { snapshotId: string };
        const project = this.currentProject;
        for (const [documentId, snapshots] of Object.entries(project.snapshots)) {
          const snapshot = snapshots.find((entry) => entry.id === snapshotId);
          if (snapshot) {
            const revisions = project.revisions[documentId] ?? [];
            this.invoke("commit_revision", {
              input: {
                documentId,
                contentJson: project.revisionContent[snapshot.revisionId] ?? EMPTY_DOCUMENT_JSON,
                baseRevisionId: revisions[0]?.id ?? null,
                reason: "restore",
              },
            });
            return this.invoke("load_document", { documentId });
          }
        }
        throw new IpcError("validation_error", "That snapshot no longer exists.");
      }
      default:
        throw new IpcError("unknown_command", `The preview bridge does not implement ${command}.`);
    }
  }
}

let backend: MockBackend | null = null;

export function mockInvoke(command: string, args?: unknown): Promise<unknown> {
  backend ??= new MockBackend();
  try {
    const result = backend.invoke(command, args);
    // Test-only hook: the perf spec holds save_draft open so it can measure
    // keystrokes while an autosave promise is in flight. Production never sets
    // this key.
    if (command === "save_draft") {
      const delay = Number(localStorage.getItem("writer-copilot.mock-save-delay-ms") ?? 0);
      if (Number.isFinite(delay) && delay > 0) {
        return new Promise((resolve) => window.setTimeout(() => resolve(result), delay));
      }
    }
    return Promise.resolve(result);
  } catch (error) {
    return Promise.reject(error);
  }
}

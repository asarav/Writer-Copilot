import type {
  ResearchNote,
  ResearchNoteLink,
  ResearchNoteSource,
  ResearchSource,
  ResearchSourceType,
  ResearchTargetKind,
  SaveResearchNoteInput,
  SaveResearchSourceInput,
  WorldRuleCertainty,
} from "@writer-copilot/contracts";
import { IpcError } from "@/lib/errors";
import { newId, now } from "@/lib/mock/records";

export interface MockResearchSource {
  id: string;
  title: string;
  sourceType: ResearchSourceType;
  author: string;
  publisher: string;
  url: string;
  publishedLabel: string;
  accessedLabel: string;
  locator: string;
  summary: string;
  certainty: WorldRuleCertainty;
  qualityNote: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MockResearchNoteSource {
  sourceId: string;
  locator: string;
  excerpt: string;
  createdAt: string;
}

export interface MockResearchNoteLink {
  kind: ResearchTargetKind;
  id: string;
}

export interface MockResearchNote {
  id: string;
  title: string;
  question: string;
  finding: string;
  intendedUse: string;
  certainty: WorldRuleCertainty;
  uncertainty: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  sources: MockResearchNoteSource[];
  links: MockResearchNoteLink[];
}

export interface ResearchProject {
  documents: Array<{ id: string; title: string }>;
  archived: Array<{ document: { id: string; title: string } }>;
  entities: Array<{
    id: string;
    name: string;
    status: "active" | "archived";
    archivedAt: string | null;
  }>;
  scenes: Array<{ id: string; title: string; archivedAt: string | null }>;
  events: Array<{ id: string; title: string; archivedAt: string | null }>;
  researchSources: MockResearchSource[];
  researchNotes: MockResearchNote[];
}

const SOURCE_TYPES: ResearchSourceType[] = [
  "book",
  "article",
  "website",
  "interview",
  "archive",
  "other",
];
const TARGET_KINDS: ResearchTargetKind[] = ["document", "scene", "event", "entity"];
const CERTAINTIES: WorldRuleCertainty[] = [
  "certain",
  "likely",
  "possible",
  "speculative",
  "disputed",
];

function requiredText(value: string, label: string, max: number): string {
  const text = value.trim();
  if (!text) throw new IpcError("validation_error", `Enter a ${label} before saving.`);
  if ([...text].length > max) {
    throw new IpcError("validation_error", `${label} must be ${max} characters or fewer.`);
  }
  if (
    [...text].some(
      (character) =>
        /\p{Cc}/u.test(character) && character !== "\n" && character !== "\r" && character !== "\t",
    )
  ) {
    throw new IpcError("validation_error", `${label} must not contain control characters.`);
  }
  return text;
}

function optionalText(value: string, label: string, max: number): string {
  const text = value.trim();
  if (!text) return "";
  if ([...text].length > max) {
    throw new IpcError("validation_error", `${label} must be ${max} characters or fewer.`);
  }
  if (
    [...text].some(
      (character) =>
        /\p{Cc}/u.test(character) && character !== "\n" && character !== "\r" && character !== "\t",
    )
  ) {
    throw new IpcError("validation_error", `${label} must not contain control characters.`);
  }
  return text;
}

function targetInfo(
  project: ResearchProject,
  kind: ResearchTargetKind,
  targetId: string,
): { title: string; archived: boolean } | null {
  if (kind === "document") {
    const active = project.documents.find((document) => document.id === targetId);
    if (active) return { title: active.title, archived: false };
    const archived = project.archived.find((entry) => entry.document.id === targetId);
    return archived ? { title: archived.document.title, archived: true } : null;
  }
  if (kind === "entity") {
    const entity = project.entities.find((entry) => entry.id === targetId);
    return entity
      ? {
          title: entity.name,
          archived: entity.status === "archived" || Boolean(entity.archivedAt),
        }
      : null;
  }
  const collection = kind === "scene" ? project.scenes : project.events;
  const entry = collection.find((item) => item.id === targetId);
  return entry ? { title: entry.title, archived: Boolean(entry.archivedAt) } : null;
}

function sourceDto(project: ResearchProject, source: MockResearchSource): ResearchSource {
  const linkedNoteCount = project.researchNotes.filter(
    (note) => !note.archivedAt && note.sources.some((link) => link.sourceId === source.id),
  ).length;
  return {
    id: source.id,
    title: source.title,
    sourceType: source.sourceType,
    author: source.author,
    publisher: source.publisher,
    url: source.url,
    publishedLabel: source.publishedLabel,
    accessedLabel: source.accessedLabel,
    locator: source.locator,
    summary: source.summary,
    certainty: source.certainty,
    qualityNote: source.qualityNote,
    archivedAt: source.archivedAt,
    createdAt: source.createdAt,
    updatedAt: source.updatedAt,
    linkedNoteCount,
  };
}

function noteDto(project: ResearchProject, note: MockResearchNote): ResearchNote {
  const sources: ResearchNoteSource[] = note.sources
    .map((link) => {
      const source = project.researchSources.find((entry) => entry.id === link.sourceId);
      if (!source) return null;
      return {
        sourceId: source.id,
        title: source.title,
        sourceType: source.sourceType,
        author: source.author,
        publisher: source.publisher,
        url: source.url,
        publishedLabel: source.publishedLabel,
        accessedLabel: source.accessedLabel,
        locator: source.locator,
        summary: source.summary,
        certainty: source.certainty,
        qualityNote: source.qualityNote,
        archived: Boolean(source.archivedAt),
        linkLocator: link.locator,
        excerpt: link.excerpt,
      } satisfies ResearchNoteSource;
    })
    .filter((entry): entry is ResearchNoteSource => entry !== null)
    .sort(
      (left, right) =>
        left.title.localeCompare(right.title) || left.sourceId.localeCompare(right.sourceId),
    );
  const links: ResearchNoteLink[] = note.links
    .map((link) => {
      const info = targetInfo(project, link.kind, link.id);
      if (!info) return null;
      return {
        kind: link.kind,
        id: link.id,
        title: info.title,
        archived: info.archived,
      } satisfies ResearchNoteLink;
    })
    .filter((entry): entry is ResearchNoteLink => entry !== null)
    .sort(
      (left, right) =>
        left.kind.localeCompare(right.kind) ||
        left.title.localeCompare(right.title) ||
        left.id.localeCompare(right.id),
    );
  return {
    id: note.id,
    title: note.title,
    question: note.question,
    finding: note.finding,
    intendedUse: note.intendedUse,
    certainty: note.certainty,
    uncertainty: note.uncertainty,
    archivedAt: note.archivedAt,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
    sources,
    links,
  };
}

export function migrateMockResearch(project: ResearchProject): void {
  project.researchSources ??= [];
  project.researchNotes ??= [];
  for (const note of project.researchNotes) {
    note.sources ??= [];
    note.links ??= [];
  }
}

export function seedMockResearch(
  project: ResearchProject,
  ids: { documentId: string; entityId: string; sceneId: string; timestamp: string },
): void {
  if (project.researchSources.length > 0 || project.researchNotes.length > 0) return;
  const source: MockResearchSource = {
    id: newId(),
    title: "Saltmere harbour survey notes",
    sourceType: "archive",
    author: "Harbour Office",
    publisher: "Local survey records",
    url: "https://example.invalid/archive/saltmere-survey",
    publishedLabel: "1892",
    accessedLabel: "2026-12-17",
    locator: "Box 4, folder 2",
    summary:
      "Survey notes describing the harbour channel, the quay light, and the inland road left off later maps.",
    certainty: "likely",
    qualityNote: "A later transcription; check the original ledger before relying on exact dates.",
    archivedAt: null,
    createdAt: ids.timestamp,
    updatedAt: ids.timestamp,
  };
  project.researchSources.push(source);
  project.researchNotes.push({
    id: newId(),
    title: "Harbour light and the inland road",
    question: "Why do the survey maps leave the inland road off?",
    finding:
      "The survey notes place a light on the quay and describe an inland road that later maps omit.",
    intendedUse: "Ground the opening chapter's harbour geography and the missing road.",
    certainty: "possible",
    uncertainty: "The survey is a later transcription, so the exact date is uncertain.",
    archivedAt: null,
    createdAt: ids.timestamp,
    updatedAt: ids.timestamp,
    sources: [
      {
        sourceId: source.id,
        locator: "p. 12",
        excerpt: "A light was kept on the quay, and the road inland was marked by stakes.",
        createdAt: ids.timestamp,
      },
    ],
    links: [
      { kind: "document", id: ids.documentId },
      { kind: "entity", id: ids.entityId },
      { kind: "scene", id: ids.sceneId },
    ],
  });
}

export function listMockResearchSources(project: ResearchProject): ResearchSource[] {
  return project.researchSources
    .filter((source) => !source.archivedAt)
    .map((source) => sourceDto(project, source))
    .sort(
      (left, right) =>
        left.title.localeCompare(right.title) ||
        left.createdAt.localeCompare(right.createdAt) ||
        left.id.localeCompare(right.id),
    );
}

export function saveMockResearchSource(
  project: ResearchProject,
  input: SaveResearchSourceInput,
): ResearchSource {
  const title = requiredText(input.title, "source title", 200);
  if (!SOURCE_TYPES.includes(input.sourceType)) {
    throw new IpcError("validation_error", "Choose a valid source type.");
  }
  if (!CERTAINTIES.includes(input.certainty)) {
    throw new IpcError("validation_error", "Choose a valid certainty.");
  }
  const author = optionalText(input.author, "source author", 200);
  const publisher = optionalText(input.publisher, "source publisher", 200);
  const url = optionalText(input.url, "source URL", 2000);
  const publishedLabel = optionalText(input.publishedLabel, "published date", 100);
  const accessedLabel = optionalText(input.accessedLabel, "accessed date", 100);
  const locator = optionalText(input.locator, "source locator", 1000);
  const summary = optionalText(input.summary, "source summary", 4000);
  const qualityNote = optionalText(input.qualityNote, "source quality note", 1000);
  const timestamp = now();
  const sourceId = input.sourceId?.trim();
  if (sourceId) {
    const existing = project.researchSources.find((source) => source.id === sourceId);
    if (!existing) {
      throw new IpcError(
        "validation_error",
        "That research source no longer exists in this project.",
      );
    }
    if (existing.archivedAt) {
      throw new IpcError("validation_error", "An archived research source cannot be changed.");
    }
    Object.assign(existing, {
      title,
      sourceType: input.sourceType,
      author,
      publisher,
      url,
      publishedLabel,
      accessedLabel,
      locator,
      summary,
      certainty: input.certainty,
      qualityNote,
      updatedAt: timestamp,
    });
    return sourceDto(project, existing);
  }
  const source: MockResearchSource = {
    id: newId(),
    title,
    sourceType: input.sourceType,
    author,
    publisher,
    url,
    publishedLabel,
    accessedLabel,
    locator,
    summary,
    certainty: input.certainty,
    qualityNote,
    archivedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  project.researchSources.push(source);
  return sourceDto(project, source);
}

export function archiveMockResearchSource(project: ResearchProject, sourceId: string): void {
  const source = project.researchSources.find((entry) => entry.id === sourceId);
  if (!source) {
    throw new IpcError(
      "validation_error",
      "That research source no longer exists in this project.",
    );
  }
  if (source.archivedAt) {
    throw new IpcError("validation_error", "That research source is already archived.");
  }
  const timestamp = now();
  source.archivedAt = timestamp;
  source.updatedAt = timestamp;
}

export function listMockResearchNotes(project: ResearchProject): ResearchNote[] {
  return project.researchNotes
    .filter((note) => !note.archivedAt)
    .map((note) => noteDto(project, note))
    .sort(
      (left, right) =>
        right.updatedAt.localeCompare(left.updatedAt) ||
        left.title.localeCompare(right.title) ||
        left.id.localeCompare(right.id),
    );
}

export function saveMockResearchNote(
  project: ResearchProject,
  input: SaveResearchNoteInput,
): ResearchNote {
  const title = requiredText(input.title, "research note title", 200);
  const question = optionalText(input.question, "research question", 2000);
  const finding = requiredText(input.finding, "research finding", 8000);
  const intendedUse = optionalText(input.intendedUse, "intended use", 1000);
  if (!CERTAINTIES.includes(input.certainty)) {
    throw new IpcError("validation_error", "Choose a valid certainty.");
  }
  const uncertainty = optionalText(input.uncertainty, "research uncertainty", 2000);
  const noteId = input.noteId?.trim();
  const existing = noteId ? project.researchNotes.find((note) => note.id === noteId) : undefined;
  if (noteId && !existing) {
    throw new IpcError("validation_error", "That research note no longer exists in this project.");
  }
  if (existing?.archivedAt) {
    throw new IpcError("validation_error", "An archived research note cannot be changed.");
  }
  const existingSourceIds = new Set(existing?.sources.map((source) => source.sourceId) ?? []);
  const existingLinkKeys = new Set(existing?.links.map((link) => `${link.kind}:${link.id}`) ?? []);
  const seenSources = new Set<string>();
  const sources = input.sources.map((source) => {
    const sourceId = source.sourceId.trim();
    if (!sourceId) throw new IpcError("validation_error", "Choose a source before saving.");
    if (seenSources.has(sourceId)) {
      throw new IpcError("validation_error", "Each source can be linked only once.");
    }
    seenSources.add(sourceId);
    const record = project.researchSources.find((entry) => entry.id === sourceId);
    if (!record) throw new IpcError("validation_error", "Choose a source from this project.");
    if (record.archivedAt && !existingSourceIds.has(sourceId)) {
      throw new IpcError("validation_error", "Choose an active source.");
    }
    return {
      sourceId,
      locator: optionalText(source.locator, "source link locator", 500),
      excerpt: optionalText(source.excerpt, "source link excerpt", 2000),
      createdAt: now(),
    } satisfies MockResearchNoteSource;
  });
  const seenLinks = new Set<string>();
  const links = input.links.map((link) => {
    if (!TARGET_KINDS.includes(link.kind)) {
      throw new IpcError("validation_error", "Choose a valid research link target.");
    }
    const targetId = link.id.trim();
    if (!targetId) throw new IpcError("validation_error", "Choose a record before saving.");
    const key = `${link.kind}:${targetId}`;
    if (seenLinks.has(key)) {
      throw new IpcError("validation_error", "Each record can be linked only once.");
    }
    seenLinks.add(key);
    const info = targetInfo(project, link.kind, targetId);
    const label =
      link.kind === "document"
        ? "chapter"
        : link.kind === "scene"
          ? "scene"
          : link.kind === "event"
            ? "event"
            : "entity";
    if (!info) {
      throw new IpcError("validation_error", `Choose a ${label} from this project.`);
    }
    if (info.archived && !existingLinkKeys.has(key)) {
      throw new IpcError("validation_error", `Choose an active ${label}.`);
    }
    return { kind: link.kind, id: targetId } satisfies MockResearchNoteLink;
  });
  const timestamp = now();
  if (existing) {
    Object.assign(existing, {
      title,
      question,
      finding,
      intendedUse,
      certainty: input.certainty,
      uncertainty,
      updatedAt: timestamp,
      sources,
      links,
    });
    return noteDto(project, existing);
  }
  const note: MockResearchNote = {
    id: newId(),
    title,
    question,
    finding,
    intendedUse,
    certainty: input.certainty,
    uncertainty,
    archivedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    sources,
    links,
  };
  project.researchNotes.push(note);
  return noteDto(project, note);
}

export function archiveMockResearchNote(project: ResearchProject, noteId: string): void {
  const note = project.researchNotes.find((entry) => entry.id === noteId);
  if (!note) {
    throw new IpcError("validation_error", "That research note no longer exists in this project.");
  }
  if (note.archivedAt) {
    throw new IpcError("validation_error", "That research note is already archived.");
  }
  const timestamp = now();
  note.archivedAt = timestamp;
  note.updatedAt = timestamp;
}

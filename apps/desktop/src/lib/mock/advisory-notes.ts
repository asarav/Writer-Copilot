import type {
  AdvisoryAnchorKind,
  AdvisoryAnchorState,
  AdvisoryNote,
  AdvisoryNoteAnchor,
  AdvisoryNoteList,
  AdvisoryNoteStatus,
  ContextPackage,
  ContextPackageEntry,
  LocalAssistantTemplateId,
} from "@writer-copilot/contracts";

export const MOCK_ADVISORY_STATUSES: AdvisoryNoteStatus[] = ["open", "intentional", "dismissed"];

const MAX_NOTES = 6;
const MAX_ANCHORS = 8;
const MAX_TITLE = 120;
const MAX_BODY = 1200;
const MAX_EXCERPT = 600;

const MANUSCRIPT_CHANGED = "The chapter changed since this note was made.";
const MANUSCRIPT_MISSING = "This passage is no longer in the committed chapter.";
const RECORD_CHANGED = "This record is no longer active in the project.";

export function mockTextHash(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function cleanText(value: string, max: number): string {
  const cleaned = value
    .replaceAll("\r\n", "\n")
    .replaceAll("\r", "\n")
    .split("")
    .map((character) => {
      const code = character.codePointAt(0) ?? 0;
      if (character === "\n") return character;
      if (character === "\t") return " ";
      return code < 32 || code === 127 ? "" : character;
    })
    .join("")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const chars = [...cleaned];
  if (chars.length <= max) return cleaned;
  return `${chars.slice(0, max - 1).join("")}…`;
}

function truncateExcerpt(value: string): string {
  const chars = [...value.trim()];
  if (chars.length <= MAX_EXCERPT) return chars.join("");
  return `${chars.slice(0, MAX_EXCERPT - 1).join("")}…`;
}

function stripLeadingMarkup(line: string): string {
  return line.trim().replace(/^[#*\-_\s]+/, "");
}

function extractCitations(value: string, labels: string[]): string {
  return value.replace(/\[c(\d+)\]/gi, (_match, digits: string) => {
    const normalized = `C${Number(digits)}`;
    if (!labels.includes(normalized) && labels.length < MAX_ANCHORS) {
      labels.push(normalized);
    }
    return "";
  });
}

function collectSourceLabels(value: string, labels: string[]) {
  for (const match of value.matchAll(/[Cc](\d+)/g)) {
    const normalized = `C${Number(match[1])}`;
    if (!labels.includes(normalized) && labels.length < MAX_ANCHORS) {
      labels.push(normalized);
    }
  }
}

interface DraftNote {
  title: string;
  observation: string;
  suggestion: string;
  sources: string[];
}

function finishDraft(draft: DraftNote, fallbackTitle: string): DraftNote & { labels: string[] } {
  const labels: string[] = [];
  const title = extractCitations(draft.title, labels);
  const observation = extractCitations(draft.observation, labels);
  const suggestion = extractCitations(draft.suggestion, labels);
  for (const source of draft.sources) collectSourceLabels(source, labels);
  return {
    title: cleanText(title, MAX_TITLE) || cleanText(fallbackTitle, MAX_TITLE),
    observation: cleanText(observation, MAX_BODY),
    suggestion: cleanText(suggestion, MAX_BODY),
    sources: [],
    labels,
  };
}

export function parseMockAdvisoryNotes(
  content: string,
  fallbackTitle: string,
): Array<{ title: string; observation: string; suggestion: string; labels: string[] }> {
  const finished: Array<{
    title: string;
    observation: string;
    suggestion: string;
    labels: string[];
  }> = [];
  let current: DraftNote | null = null;
  let active: "title" | "observation" | "suggestion" | "sources" | null = null;
  let structured = false;

  const flush = () => {
    if (!current) return;
    const note = finishDraft(current, fallbackTitle);
    if (note.observation) finished.push(note);
    current = null;
  };

  for (const rawLine of content.split("\n")) {
    const line = stripLeadingMarkup(rawLine);
    const field = /^(NOTE|OBSERVATION|SUGGESTION|SOURCES):\s*(.*)$/i.exec(line);
    if (field) {
      const key = field[1]!.toUpperCase();
      const value = field[2]!.replace(/^[*_\s]+/, "").trim();
      structured = true;
      if (key === "NOTE") {
        flush();
        if (finished.length >= MAX_NOTES) break;
        current = { title: value, observation: "", suggestion: "", sources: [] };
        active = "title";
      } else if (key === "OBSERVATION") {
        current ??= { title: "", observation: "", suggestion: "", sources: [] };
        current.observation = current.observation ? `${current.observation}\n${value}` : value;
        active = "observation";
      } else if (key === "SUGGESTION") {
        current ??= { title: "", observation: "", suggestion: "", sources: [] };
        current.suggestion = current.suggestion ? `${current.suggestion}\n${value}` : value;
        active = "suggestion";
      } else {
        current?.sources.push(value);
        active = "sources";
      }
      continue;
    }
    if (!current) continue;
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (active === "suggestion") {
      current.suggestion = current.suggestion ? `${current.suggestion}\n${trimmed}` : trimmed;
    } else if (active === "sources") {
      current.sources.push(trimmed);
    } else {
      current.observation = current.observation ? `${current.observation}\n${trimmed}` : trimmed;
    }
  }
  flush();

  if (!structured || finished.length === 0) {
    const fallback = finishDraft(
      { title: fallbackTitle, observation: content, suggestion: "", sources: [] },
      fallbackTitle,
    );
    return fallback.observation ? [fallback] : [];
  }
  return finished.slice(0, MAX_NOTES);
}

const CITABLE_RECORDS = new Set([
  "entity",
  "fact",
  "relationship",
  "scene",
  "event",
  "character_profile",
  "character_state",
  "character_knowledge",
  "reader_reveal",
  "continuity_finding",
  "meaning_record",
  "editorial_signal",
]);

function labelEntries(scope: ContextPackage): Map<string, ContextPackageEntry> {
  const map = new Map<string, ContextPackageEntry>();
  let counter = 0;
  for (const section of scope.sections) {
    for (const entry of section.entries) {
      counter += 1;
      map.set(`C${counter}`, entry);
    }
  }
  return map;
}

export function mockNoteCountForSuggestion(notes: AdvisoryNote[], suggestionId: string): number {
  return notes.filter((note) => note.suggestionId === suggestionId).length;
}

export function createMockAdvisoryNotes({
  projectId,
  runId,
  suggestionId,
  templateId,
  templateVersion,
  content,
  contextPackage,
  now,
  newId,
  fallbackTitle,
}: {
  projectId: string;
  runId: string;
  suggestionId: string;
  templateId: LocalAssistantTemplateId;
  templateVersion: number;
  content: string;
  contextPackage: ContextPackage;
  now: string;
  newId: () => string;
  fallbackTitle: string;
}): AdvisoryNote[] {
  const entries = labelEntries(contextPackage);
  const parsed = parseMockAdvisoryNotes(content, fallbackTitle);
  const notes: AdvisoryNote[] = [];
  for (const note of parsed) {
    const anchors: AdvisoryNoteAnchor[] = [];
    const seen = new Set<string>();
    for (const label of note.labels) {
      const entry = entries.get(label);
      if (!entry) continue;
      const source = entry.source;
      if (entry.kind === "manuscript_block" && !source.recordKind) {
        if (
          !source.documentId ||
          !source.documentTitle ||
          !source.revisionId ||
          source.revisionNumber == null ||
          source.blockIndex == null
        ) {
          continue;
        }
        const key = `manuscript|${source.documentId}|${source.revisionId}|${source.blockIndex}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const charStart = source.charStart ?? 0;
        const charEnd = source.charEnd ?? [...entry.content].length;
        if (charEnd < charStart) continue;
        anchors.push({
          id: newId(),
          kind: "manuscript" satisfies AdvisoryAnchorKind,
          ordinal: anchors.length,
          documentId: source.documentId,
          documentTitle: source.documentTitle,
          revisionId: source.revisionId,
          revisionNumber: source.revisionNumber,
          blockIndex: source.blockIndex,
          charStart,
          charEnd,
          recordId: null,
          recordKind: null,
          recordLabel: null,
          excerpt: truncateExcerpt(entry.content),
          excerptHash: mockTextHash(entry.content),
          state: "current" satisfies AdvisoryAnchorState,
          staleReason: null,
        });
      } else if (source.recordKind && CITABLE_RECORDS.has(source.recordKind) && source.recordId) {
        const key = `record|${source.recordKind}|${source.recordId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        anchors.push({
          id: newId(),
          kind: "record" satisfies AdvisoryAnchorKind,
          ordinal: anchors.length,
          documentId: null,
          documentTitle: null,
          revisionId: null,
          revisionNumber: null,
          blockIndex: null,
          charStart: null,
          charEnd: null,
          recordId: source.recordId,
          recordKind: source.recordKind,
          recordLabel: truncateExcerpt(entry.title),
          excerpt: truncateExcerpt(entry.content),
          excerptHash: null,
          state: "current" satisfies AdvisoryAnchorState,
          staleReason: null,
        });
      }
      if (anchors.length >= MAX_ANCHORS) break;
    }
    if (anchors.length === 0) continue;
    notes.push({
      id: newId(),
      projectId,
      runId,
      suggestionId,
      templateId,
      templateVersion,
      title: note.title,
      observation: note.observation,
      suggestion: note.suggestion,
      status: "open",
      createdAt: now,
      updatedAt: now,
      decidedAt: null,
      anchors,
    });
  }
  return notes;
}

export interface MockAdvisoryFreshness {
  documentActive(documentId: string): boolean;
  currentRevisionId(documentId: string): string | null;
  blockText(documentId: string, revisionId: string, blockIndex: number): string | null;
  recordActive(kind: string, recordId: string): boolean;
}

function withFreshness(note: AdvisoryNote, freshness: MockAdvisoryFreshness): AdvisoryNote {
  return {
    ...note,
    anchors: note.anchors.map((anchor) => {
      let state: AdvisoryAnchorState = "current";
      let staleReason: string | null = null;
      if (anchor.kind === "manuscript") {
        const documentId = anchor.documentId;
        const revisionId = anchor.revisionId;
        const blockIndex = anchor.blockIndex;
        if (!documentId || !revisionId || blockIndex == null) {
          state = "stale";
          staleReason = MANUSCRIPT_MISSING;
        } else if (
          !freshness.documentActive(documentId) ||
          freshness.currentRevisionId(documentId) !== revisionId
        ) {
          state = "stale";
          staleReason = MANUSCRIPT_CHANGED;
        } else {
          const block = freshness.blockText(documentId, revisionId, blockIndex);
          if (block == null || mockTextHash(block) !== anchor.excerptHash) {
            state = "stale";
            staleReason = MANUSCRIPT_MISSING;
          }
        }
      } else if (
        !anchor.recordKind ||
        !anchor.recordId ||
        !freshness.recordActive(anchor.recordKind, anchor.recordId)
      ) {
        state = "stale";
        staleReason = RECORD_CHANGED;
      }
      return { ...anchor, state, staleReason };
    }),
  };
}

export function listMockAdvisoryNotes(
  project: { advisoryNotes: AdvisoryNote[] },
  freshness: MockAdvisoryFreshness,
): AdvisoryNoteList {
  const notes = [...project.advisoryNotes]
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .slice(0, 100)
    .map((note) => withFreshness(structuredClone(note), freshness));
  return { notes };
}

export function setMockAdvisoryNoteStatus(
  project: { advisoryNotes: AdvisoryNote[] },
  noteId: string,
  status: AdvisoryNoteStatus,
  now: string,
): AdvisoryNote {
  const note = project.advisoryNotes.find((entry) => entry.id === noteId);
  if (!note) {
    throw new Error("That advisory note is not available in this project.");
  }
  if (note.status !== status) {
    note.status = status;
    note.updatedAt = now;
    note.decidedAt = status === "open" ? null : now;
  }
  return structuredClone(note);
}

export function dismissMockAdvisoryNotes(
  project: { advisoryNotes: AdvisoryNote[] },
  suggestionId: string,
  now: string,
): number {
  let count = 0;
  for (const note of project.advisoryNotes) {
    if (note.suggestionId === suggestionId && note.status === "open") {
      note.status = "dismissed";
      note.updatedAt = now;
      note.decidedAt = now;
      count += 1;
    }
  }
  return count;
}

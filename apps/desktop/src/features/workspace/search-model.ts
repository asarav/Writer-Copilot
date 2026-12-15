import type {
  SearchGroup,
  SearchHighlight,
  SearchInput,
  SearchLinkedRecord,
  SearchResultItem,
  SearchRevisionScope,
} from "@writer-copilot/contracts";

export const SEARCH_PAGE_LIMIT = 50;

export interface SearchState {
  query: string;
  phrase: boolean;
  wholeWord: boolean;
  caseSensitive: boolean;
  revisionScope: SearchRevisionScope;
  linkedTo: SearchLinkedRecord[];
  bookId: string | null;
  documentId: string | null;
  limit: number;
}

export type SearchSelectOutcome =
  { type: "stay"; error?: string } | { type: "close"; onClosed?: () => void };

export const REVISION_SCOPE_OPTIONS: ReadonlyArray<{
  value: SearchRevisionScope;
  label: string;
}> = [
  { value: "current", label: "Current revisions" },
  { value: "historical", label: "Earlier revisions" },
  { value: "all", label: "All revisions" },
];

export const LINKED_RECORD_OPTIONS: ReadonlyArray<{
  value: SearchLinkedRecord;
  label: string;
}> = [
  { value: "mention", label: "Mentions" },
  { value: "scene", label: "Scenes" },
  { value: "event", label: "Events" },
  { value: "fact", label: "Facts" },
];

export const LINKED_RECORD_LABELS: Record<SearchLinkedRecord, string> = {
  mention: "Mention",
  scene: "Scene",
  event: "Event",
  fact: "Fact",
};

export function defaultSearchState(): SearchState {
  return {
    query: "",
    phrase: false,
    wholeWord: false,
    caseSensitive: false,
    revisionScope: "current",
    linkedTo: [],
    bookId: null,
    documentId: null,
    limit: SEARCH_PAGE_LIMIT,
  };
}

export function resetSearchOptions(state: SearchState): SearchState {
  return {
    ...state,
    phrase: false,
    wholeWord: false,
    caseSensitive: false,
    revisionScope: "current",
    linkedTo: [],
    bookId: null,
    documentId: null,
  };
}

export function hasSearchOptions(state: SearchState): boolean {
  return (
    state.phrase ||
    state.wholeWord ||
    state.caseSensitive ||
    state.revisionScope !== "current" ||
    state.linkedTo.length > 0 ||
    state.bookId !== null ||
    state.documentId !== null
  );
}

export function buildSearchInput(state: SearchState, query = state.query): SearchInput {
  return {
    query: query.trim(),
    bookId: state.bookId,
    documentId: state.documentId,
    limit: state.limit,
    caseSensitive: state.caseSensitive,
    wholeWord: state.wholeWord,
    phrase: state.phrase,
    revisionScope: state.revisionScope,
    linkedTo: [...state.linkedTo],
  };
}

export function toggleLinkedRecord(
  current: SearchLinkedRecord[],
  record: SearchLinkedRecord,
): SearchLinkedRecord[] {
  return current.includes(record)
    ? current.filter((entry) => entry !== record)
    : [...current, record];
}

export function scalarLength(value: string): number {
  return [...value].length;
}

/** Convert a Unicode scalar offset to a JavaScript UTF-16 offset. */
export function scalarToUtf16(text: string, scalarOffset: number): number {
  const characters = [...text];
  const clamped = Math.min(Math.max(0, Math.trunc(scalarOffset)), characters.length);
  return characters.slice(0, clamped).join("").length;
}

export interface HighlightSegment {
  text: string;
  highlighted: boolean;
}

/** Split text into plain and highlighted spans using scalar offsets. */
export function highlightSegments(text: string, highlights: SearchHighlight[]): HighlightSegment[] {
  const characters = [...text];
  if (characters.length === 0) return [];
  const ranges = highlights
    .map((highlight) => ({
      start: Math.min(Math.max(0, Math.trunc(highlight.start)), characters.length),
      end: Math.min(Math.max(0, Math.trunc(highlight.end)), characters.length),
    }))
    .filter((range) => range.end > range.start)
    .sort((left, right) => left.start - right.start || left.end - right.end);
  const merged: Array<{ start: number; end: number }> = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end) {
      last.end = Math.max(last.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }

  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (const range of merged) {
    if (range.start > cursor) {
      segments.push({
        text: characters.slice(cursor, range.start).join(""),
        highlighted: false,
      });
    }
    if (range.end > cursor) {
      segments.push({
        text: characters.slice(Math.max(cursor, range.start), range.end).join(""),
        highlighted: true,
      });
      cursor = range.end;
    }
  }
  if (cursor < characters.length) {
    segments.push({ text: characters.slice(cursor).join(""), highlighted: false });
  }
  return segments;
}

export function revisionLabel(
  group: Pick<SearchGroup, "isCurrentRevision" | "revisionNumber" | "currentRevisionNumber">,
): string {
  if (group.isCurrentRevision) {
    return `Current · revision ${group.revisionNumber}`;
  }
  if (group.currentRevisionNumber !== null) {
    return `Earlier · revision ${group.revisionNumber} (current is revision ${group.currentRevisionNumber})`;
  }
  return `Earlier · revision ${group.revisionNumber}`;
}

export function resultAriaLabel(group: SearchGroup, item: SearchResultItem): string {
  const revision = group.isCurrentRevision ? "" : `, revision ${group.revisionNumber}`;
  const block = item.blockIndex !== null ? `block ${item.blockIndex + 1}` : "source";
  const surface = item.surface ? `: ${item.surface}` : "";
  return `Open ${group.documentTitle}${revision}, ${block}${surface}`;
}

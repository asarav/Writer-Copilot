import type {
  SearchGroup,
  SearchHighlight,
  SearchIndexStatus,
  SearchInput,
  SearchLinkedRecord,
  SearchResponse,
  SearchResultItem,
  SearchRevisionScope,
} from "@writer-copilot/contracts";
import {
  EMPTY_DOCUMENT_JSON,
  nodeText,
  parseEditorDocument,
  type EditorNode,
} from "@/lib/editor-content";
import { IpcError } from "@/lib/errors";

const MAX_QUERY_SCALARS = 200;
const MAX_TERMS = 12;
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const EXCERPT_CONTEXT = 90;
const MAX_EXCERPT = 500;
const ALPHANUMERIC = /[\p{L}\p{N}]/u;

interface SearchBook {
  id: string;
  title: string;
  position: number;
}

interface SearchDocument {
  id: string;
  bookId: string;
  title: string;
  position: number;
}

interface SearchRevision {
  id: string;
  revisionNumber: number;
}

interface SearchEvidence {
  documentId: string;
  revisionId: string;
  blockIndex: number;
}

interface SearchEntity {
  facts: Array<{ evidence: SearchEvidence[] }>;
}

interface SearchMention {
  documentId: string;
  revisionId: string;
  blockIndex: number;
  status: string;
}

interface SearchScene {
  documentId: string;
  revisionId: string;
  startBlock: number;
  endBlock: number;
  archivedAt: string | null;
}

interface SearchEvent {
  archivedAt: string | null;
  evidence: SearchEvidence[];
}

export interface SearchProject {
  books: SearchBook[];
  documents: SearchDocument[];
  revisions: Record<string, SearchRevision[]>;
  revisionContent: Record<string, string>;
  mentions: SearchMention[];
  scenes: SearchScene[];
  events: SearchEvent[];
  entities: SearchEntity[];
}

interface SearchOptions {
  phrase: boolean;
  caseSensitive: boolean;
  wholeWord: boolean;
}

interface Hit {
  start: number;
  end: number;
}

function keyOf(documentId: string, revisionId: string, blockIndex: number): string {
  return `${documentId}\u0000${revisionId}\u0000${blockIndex}`;
}

function validationError(message: string): IpcError {
  return new IpcError("validation_error", message);
}

function emptyResponse(
  query: string,
  revisionScope: SearchRevisionScope,
  limit: number,
): SearchResponse {
  return { query, revisionScope, total: 0, limit, groups: [] };
}

function isAlphanumeric(character: string | undefined): boolean {
  return character !== undefined && ALPHANUMERIC.test(character);
}

function findOccurrences(text: string, needle: string, caseSensitive: boolean): Hit[] {
  if (!needle) return [];
  const original = [...text];
  const hits: Hit[] = [];
  if (caseSensitive) {
    const needleChars = [...needle];
    if (needleChars.length > original.length) return [];
    let index = 0;
    while (index + needleChars.length <= original.length) {
      let matched = true;
      for (let offset = 0; offset < needleChars.length; offset += 1) {
        if (original[index + offset] !== needleChars[offset]) {
          matched = false;
          break;
        }
      }
      if (matched) {
        hits.push({ start: index, end: index + needleChars.length });
        index += needleChars.length;
      } else {
        index += 1;
      }
    }
    return hits;
  }

  const normalized: string[] = [];
  const charMap: number[] = [];
  original.forEach((character, index) => {
    for (const lower of character.toLowerCase()) {
      normalized.push(lower);
      charMap.push(index);
    }
  });
  const needleChars = [...needle].flatMap((character) => [...character.toLowerCase()]);
  if (needleChars.length === 0 || needleChars.length > normalized.length) return [];
  let index = 0;
  while (index + needleChars.length <= normalized.length) {
    let matched = true;
    for (let offset = 0; offset < needleChars.length; offset += 1) {
      if (normalized[index + offset] !== needleChars[offset]) {
        matched = false;
        break;
      }
    }
    if (matched) {
      const start = charMap[index]!;
      const end = charMap[index + needleChars.length - 1]! + 1;
      const startsWhole = index === 0 || charMap[index] !== charMap[index - 1];
      const endsWhole =
        index + needleChars.length === normalized.length ||
        charMap[index + needleChars.length] !== charMap[index + needleChars.length - 1];
      if (startsWhole && endsWhole) hits.push({ start, end });
      index += needleChars.length;
    } else {
      index += 1;
    }
  }
  return hits;
}

function locateHits(text: string, terms: string[], options: SearchOptions): Hit[] {
  if (!text || terms.length === 0) return [];
  const chars = [...text];
  const hits: Hit[] = [];
  for (const term of terms) {
    const termHits = findOccurrences(text, term, options.caseSensitive).filter(
      (hit) =>
        !options.wholeWord ||
        (!isAlphanumeric(chars[hit.start - 1]) && !isAlphanumeric(chars[hit.end])),
    );
    if (termHits.length === 0) return [];
    hits.push(...termHits);
  }
  hits.sort((left, right) => left.start - right.start || left.end - right.end);
  const unique: Hit[] = [];
  let previous = "";
  for (const hit of hits) {
    const key = `${hit.start}:${hit.end}`;
    if (key === previous) continue;
    previous = key;
    unique.push(hit);
  }
  return unique;
}

const EXCERPT_ALIGN_WINDOW = 32;

function alignExcerptStart(chars: string[], start: number, primaryStart: number): number {
  if (start === 0 || start >= primaryStart) return start;
  const limit = Math.min(start + EXCERPT_ALIGN_WINDOW, primaryStart);
  if (limit <= start) return start;
  const offset = chars.slice(start, limit).findIndex((character) => /\s/u.test(character));
  if (offset >= 0) {
    let aligned = start + offset;
    while (aligned < primaryStart && /\s/u.test(chars[aligned] ?? "")) aligned += 1;
    if (aligned <= primaryStart) return aligned;
  }
  return start;
}

function alignExcerptEnd(chars: string[], end: number, primaryEnd: number): number {
  if (end >= chars.length || end <= primaryEnd) return end;
  const floor = Math.max(end - EXCERPT_ALIGN_WINDOW, primaryEnd);
  if (floor >= end) return end;
  for (let index = end - 1; index >= floor; index -= 1) {
    if (/\s/u.test(chars[index] ?? "")) {
      if (index >= primaryEnd && index > 0) return index;
      break;
    }
  }
  return end;
}

function buildMatch(text: string, hits: Hit[]) {
  const primary = hits[0];
  if (!primary) return null;
  const chars = [...text];
  const total = chars.length;
  const rawStart = Math.max(0, primary.start - EXCERPT_CONTEXT);
  let end = Math.min(total, Math.max(primary.end + EXCERPT_CONTEXT, rawStart + 1));
  if (end - rawStart > MAX_EXCERPT) end = rawStart + MAX_EXCERPT;
  const start = alignExcerptStart(chars, rawStart, primary.start);
  end = alignExcerptEnd(chars, end, primary.end);
  const excerpt = chars.slice(start, end).join("");
  const relative: SearchHighlight[] = [];
  for (const hit of hits) {
    if (hit.start >= start && hit.end <= end && hit.end > hit.start) {
      relative.push({ start: hit.start - start, end: hit.end - start });
    }
  }
  relative.sort((left, right) => left.start - right.start || left.end - right.end);
  const highlights: SearchHighlight[] = [];
  for (const range of relative) {
    const last = highlights[highlights.length - 1];
    if (last && range.start <= last.end) {
      last.end = Math.max(last.end, range.end);
    } else {
      highlights.push({ ...range });
    }
  }
  return {
    primary,
    surface: chars.slice(primary.start, primary.end).join(""),
    excerpt,
    excerptStart: start,
    highlights,
    truncatedBefore: start > 0,
    truncatedAfter: end < total,
  };
}

function searchableBlocks(contentJson: string): Array<{ index: number; text: string }> {
  const document = parseEditorDocument(contentJson);
  const blocks: Array<{ index: number; text: string }> = [];
  (document.content ?? []).forEach((node: EditorNode, index) => {
    const text = nodeText(node);
    if (text.trim().length > 0) blocks.push({ index, text });
  });
  return blocks;
}

function validateQuery(raw: string): string {
  const trimmed = raw.trim();
  if ([...trimmed].length > MAX_QUERY_SCALARS) {
    throw validationError(`Search queries must be ${MAX_QUERY_SCALARS} characters or fewer.`);
  }
  if ([...trimmed].some((character) => /\p{Cc}/u.test(character) && !/\s/u.test(character))) {
    throw validationError("The search query contains unsupported control characters.");
  }
  return trimmed;
}

function parseTerms(trimmed: string, phrase: boolean): string[] {
  if (phrase) return [trimmed];
  const terms = trimmed.split(/\s+/u).filter(Boolean);
  if (terms.length > MAX_TERMS) {
    throw validationError(`Use ${MAX_TERMS} search terms or fewer.`);
  }
  return terms;
}

export function searchMockProject(project: SearchProject, input: SearchInput): SearchResponse {
  const revisionScope = input.revisionScope ?? "current";
  const limit = Math.min(Math.max(input.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
  const raw = input.query.trim();
  if ([...raw].length < 2) return emptyResponse(raw, revisionScope, limit);
  const query = validateQuery(raw);
  const options: SearchOptions = {
    phrase: input.phrase ?? false,
    caseSensitive: input.caseSensitive ?? false,
    wholeWord: input.wholeWord ?? false,
  };
  const terms = parseTerms(query, options.phrase);
  if (!terms.some((term) => [...term].some((character) => ALPHANUMERIC.test(character)))) {
    return emptyResponse(query, revisionScope, limit);
  }
  const linkedTo = [...new Set(input.linkedTo ?? [])];

  const mentionKeys = new Set<string>();
  for (const mention of project.mentions ?? []) {
    if (mention.status !== "rejected") {
      mentionKeys.add(keyOf(mention.documentId, mention.revisionId, mention.blockIndex));
    }
  }
  const sceneKeys = new Set<string>();
  for (const scene of project.scenes ?? []) {
    if (scene.archivedAt) continue;
    for (let block = scene.startBlock; block <= scene.endBlock; block += 1) {
      sceneKeys.add(keyOf(scene.documentId, scene.revisionId, block));
    }
  }
  const eventKeys = new Set<string>();
  for (const event of project.events ?? []) {
    if (event.archivedAt) continue;
    for (const evidence of event.evidence ?? []) {
      eventKeys.add(keyOf(evidence.documentId, evidence.revisionId, evidence.blockIndex));
    }
  }
  const factKeys = new Set<string>();
  for (const entity of project.entities ?? []) {
    for (const fact of entity.facts ?? []) {
      for (const evidence of fact.evidence ?? []) {
        factKeys.add(keyOf(evidence.documentId, evidence.revisionId, evidence.blockIndex));
      }
    }
  }

  const bookPositions = new Map(project.books.map((book) => [book.id, book.position]));
  const documents = [...project.documents].sort(
    (left, right) =>
      (bookPositions.get(left.bookId) ?? Number.MAX_SAFE_INTEGER) -
        (bookPositions.get(right.bookId) ?? Number.MAX_SAFE_INTEGER) ||
      left.position - right.position ||
      left.id.localeCompare(right.id),
  );

  let total = 0;
  let returned = 0;
  const groups: SearchGroup[] = [];
  for (const document of documents) {
    if (input.bookId && document.bookId !== input.bookId) continue;
    if (input.documentId && document.id !== input.documentId) continue;
    const revisions = [...(project.revisions[document.id] ?? [])].sort(
      (left, right) => right.revisionNumber - left.revisionNumber,
    );
    const current = revisions[0];
    if (!current) continue;
    const scoped = revisions.filter((revision) => {
      if (revisionScope === "current") return revision.id === current.id;
      if (revisionScope === "historical") return revision.id !== current.id;
      return true;
    });
    const bookTitle =
      project.books.find((book) => book.id === document.bookId)?.title ?? "Manuscript";
    for (const revision of scoped) {
      const contentJson = project.revisionContent[revision.id] ?? EMPTY_DOCUMENT_JSON;
      for (const block of searchableBlocks(contentJson)) {
        const hits = locateHits(block.text, terms, options);
        if (hits.length === 0) continue;
        const found = buildMatch(block.text, hits);
        if (!found) continue;
        const key = keyOf(document.id, revision.id, block.index);
        const linkedRecords: SearchLinkedRecord[] = [];
        if (mentionKeys.has(key)) linkedRecords.push("mention");
        if (sceneKeys.has(key)) linkedRecords.push("scene");
        if (eventKeys.has(key)) linkedRecords.push("event");
        if (factKeys.has(key)) linkedRecords.push("fact");
        if (linkedTo.length > 0 && !linkedTo.every((kind) => linkedRecords.includes(kind))) {
          continue;
        }
        total += 1;
        if (returned >= limit) continue;
        const item: SearchResultItem = {
          kind: "manuscript",
          id: `manuscript:${revision.id}:${block.index}:${found.primary.start}:${found.primary.end}`,
          recordLabel: null,
          blockIndex: block.index,
          blockId: `block-${block.index}`,
          charStart: found.primary.start,
          charEnd: found.primary.end,
          surface: found.surface,
          excerpt: found.excerpt,
          excerptStart: found.excerptStart,
          highlights: found.highlights,
          truncatedBefore: found.truncatedBefore,
          truncatedAfter: found.truncatedAfter,
          linkedRecords,
        };
        const last = groups[groups.length - 1];
        if (last && last.documentId === document.id && last.revisionId === revision.id) {
          last.items.push(item);
        } else {
          groups.push({
            documentId: document.id,
            documentTitle: document.title,
            bookId: document.bookId,
            bookTitle,
            documentPosition: document.position,
            revisionId: revision.id,
            revisionNumber: revision.revisionNumber,
            isCurrentRevision: revision.id === current.id,
            currentRevisionNumber: current.revisionNumber,
            items: [item],
          });
        }
        returned += 1;
      }
    }
  }
  return { query, revisionScope, total, limit, groups };
}

export function rebuildMockSearchIndex(project: SearchProject): SearchIndexStatus {
  let documents = 0;
  let revisions = 0;
  let blocks = 0;
  for (const document of project.documents) {
    const documentRevisions = project.revisions[document.id] ?? [];
    if (documentRevisions.length === 0) continue;
    documents += 1;
    revisions += documentRevisions.length;
    for (const revision of documentRevisions) {
      blocks += searchableBlocks(
        project.revisionContent[revision.id] ?? EMPTY_DOCUMENT_JSON,
      ).length;
    }
  }
  return {
    indexedDocuments: documents,
    indexedRevisions: revisions,
    indexedBlocks: blocks,
    rebuiltAt: new Date().toISOString(),
  };
}

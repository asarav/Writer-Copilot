import type {
  ArchivedDocumentSummary,
  DialogueAttribution,
  DialogueAttributionCounts,
  DialogueAttributionList,
  DialogueBasis,
  DialogueSpeakerCandidate,
  DialogueStatus,
  DialogueTagPosition,
  DocumentSummary,
  ListDialogueAttributionsInput,
  MentionMatchKind,
  ResolveDialogueAttributionInput,
  RevisionSummary,
  ScanDialogueAttributionsResult,
} from "@writer-copilot/contracts";
import { IpcError } from "@/lib/errors";

const MAX_QUOTE = 500;
const MAX_EXCERPT = 500;
const EXCERPT_CONTEXT = 120;
const TAG_WINDOW = 160;
const TAG_NAME_DISTANCE = 40;
const TAG_CLAUSE_DISTANCE = 80;
const SPEECH_VERBS = new Set([
  "said",
  "says",
  "asked",
  "asks",
  "replied",
  "answers",
  "answered",
  "whispered",
  "shouted",
  "murmured",
  "called",
  "cried",
  "added",
  "continued",
  "told",
  "muttered",
  "exclaimed",
  "explained",
  "insisted",
  "admitted",
  "agreed",
  "argued",
  "begged",
  "demanded",
  "gasped",
  "laughed",
  "lied",
  "noted",
  "promised",
  "repeated",
  "responded",
  "suggested",
  "warned",
  "wondered",
]);
const PRONOUNS = new Set(["he", "she", "they", "him", "her", "them", "i", "we", "you", "it"]);
const WORD_CHAR = /[\p{L}\p{N}'’-]/u;

export interface DialogueAlias {
  name: string;
}

export interface DialogueEntity {
  id: string;
  kind: string;
  name: string;
  description: string;
  status: "active" | "archived";
  aliases: DialogueAlias[];
}

export interface DialogueProject {
  documents: DocumentSummary[];
  archived: ArchivedDocumentSummary[];
  revisions: Record<string, RevisionSummary[]>;
  revisionContent: Record<string, string>;
  entities: DialogueEntity[];
  dialogueAttributions: DialogueAttribution[];
}

interface Pattern {
  entityId: string;
  text: string;
  kind: MentionMatchKind;
  words: string[];
}

interface WordRange {
  word: string;
  start: number;
  end: number;
}

interface MatchInfo {
  start: number;
  end: number;
  surface: string;
  entityId: string;
  matchKind: MentionMatchKind;
}

interface Draft {
  blockIndex: number;
  quoteCharStart: number;
  quoteCharEnd: number;
  quoteText: string;
  excerpt: string;
  excerptStart: number;
  status: DialogueStatus;
  speakerCandidates: DialogueSpeakerCandidate[];
  addresseeEntityId: string | null;
  tagVerb: string;
  tagPosition: DialogueTagPosition;
  basis: DialogueBasis;
  explanation: string;
}

function now(): string {
  return new Date().toISOString();
}

function newId(): string {
  return crypto.randomUUID();
}

function nodeText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const record = node as { text?: unknown; content?: unknown };
  if (typeof record.text === "string") return record.text;
  if (Array.isArray(record.content)) return record.content.map(nodeText).join("");
  return "";
}

function blockTexts(contentJson: string): string[] {
  try {
    const parsed = JSON.parse(contentJson) as { content?: unknown };
    if (!Array.isArray(parsed.content)) return [];
    return parsed.content.map((node) => nodeText(node));
  } catch {
    return [];
  }
}

function isWordChar(character: string | undefined): boolean {
  return character !== undefined && WORD_CHAR.test(character);
}

function wordRanges(chars: string[], start: number, end: number): WordRange[] {
  const words: WordRange[] = [];
  let index = start;
  while (index < end) {
    if (!isWordChar(chars[index])) {
      index += 1;
      continue;
    }
    let cursor = index;
    while (cursor < end && isWordChar(chars[cursor])) cursor += 1;
    words.push({
      word: chars.slice(index, cursor).join(""),
      start: index,
      end: cursor,
    });
    index = cursor;
  }
  return words;
}

const TITLE_ABBREVIATIONS = new Set([
  "mr",
  "mrs",
  "ms",
  "dr",
  "prof",
  "sr",
  "jr",
  "st",
  "mt",
  "capt",
  "col",
  "gen",
  "lt",
  "rev",
  "hon",
  "mme",
  "mlle",
  "vs",
  "etc",
]);

function containsBoundary(chars: string[], start: number, end: number): boolean {
  for (let index = start; index < end; index += 1) {
    const character = chars[index] ?? "";
    if (["!", "?", "…"].includes(character)) return true;
    if (character !== ".") continue;
    let wordStart = index;
    while (wordStart > 0 && isWordChar(chars[wordStart - 1])) wordStart -= 1;
    const word = chars.slice(wordStart, index).join("").toLocaleLowerCase();
    if (!TITLE_ABBREVIATIONS.has(word)) return true;
  }
  return false;
}

function activePatterns(entities: DialogueEntity[]): Pattern[] {
  const patterns: Pattern[] = [];
  const seen = new Set<string>();
  for (const entity of entities) {
    if (entity.status !== "active" || entity.kind !== "character") continue;
    const entries: Array<[string, MentionMatchKind]> = [[entity.name, "name"]];
    for (const alias of entity.aliases) entries.push([alias.name, "alias"]);
    for (const [text, kind] of entries) {
      const words = (text.match(/[\p{L}\p{N}'’-]+/gu) ?? []).map((word) =>
        word.toLocaleLowerCase(),
      );
      if (words.length === 0) continue;
      const key = `${entity.id}|${text.toLocaleLowerCase()}|${kind}`;
      if (seen.has(key)) continue;
      seen.add(key);
      patterns.push({ entityId: entity.id, text, kind, words });
    }
  }
  return patterns.sort((left, right) => right.words.length - left.words.length);
}

function findMatches(
  chars: string[],
  start: number,
  end: number,
  patterns: Pattern[],
  entities: Map<string, DialogueEntity>,
): MatchInfo[] {
  if (patterns.length === 0) return [];
  const words = wordRanges(chars, start, end);
  const matches: MatchInfo[] = [];
  for (const pattern of patterns) {
    for (let index = 0; index + pattern.words.length <= words.length; index += 1) {
      let matchesAll = true;
      for (let offset = 0; offset < pattern.words.length; offset += 1) {
        if (words[index + offset]?.word.toLocaleLowerCase() !== pattern.words[offset]) {
          matchesAll = false;
          break;
        }
      }
      if (!matchesAll) continue;
      const first = words[index]!;
      const last = words[index + pattern.words.length - 1]!;
      const entity = entities.get(pattern.entityId);
      if (!entity) continue;
      matches.push({
        start: first.start,
        end: last.end,
        surface: chars.slice(first.start, last.end).join(""),
        entityId: pattern.entityId,
        matchKind: pattern.kind,
      });
    }
  }
  matches.sort((left, right) => left.start - right.start || right.end - left.end);
  const kept: MatchInfo[] = [];
  for (const match of matches) {
    const duplicate = kept.some(
      (entry) =>
        entry.entityId === match.entityId && entry.start === match.start && entry.end === match.end,
    );
    if (!duplicate) kept.push(match);
  }
  return kept;
}

function speakerCandidates(
  matches: MatchInfo[],
  entities: Map<string, DialogueEntity>,
): DialogueSpeakerCandidate[] {
  const byEntity = new Map<string, DialogueSpeakerCandidate>();
  for (const match of matches) {
    if (byEntity.has(match.entityId)) continue;
    const entity = entities.get(match.entityId);
    if (!entity) continue;
    byEntity.set(match.entityId, {
      entityId: entity.id,
      entityName: entity.name,
      entityKind: entity.kind as DialogueSpeakerCandidate["entityKind"],
      entityDescription: entity.description,
      matchKind: match.matchKind,
      entityArchived: entity.status === "archived",
    });
  }
  return [...byEntity.values()].sort((left, right) =>
    left.entityName.localeCompare(right.entityName, undefined, { sensitivity: "base" }),
  );
}

function excerptForQuote(
  chars: string[],
  start: number,
  end: number,
): { excerpt: string; excerptStart: number } {
  const length = end - start;
  if (length > 480) {
    return { excerpt: chars.slice(start, end).join(""), excerptStart: 0 };
  }
  const budget = Math.max(0, MAX_EXCERPT - length - 2);
  const context = Math.min(Math.floor(budget / 2), EXCERPT_CONTEXT);
  let contextStart = Math.max(0, start - context);
  let contextEnd = Math.min(chars.length, end + context);
  while (contextStart < start && /\s/.test(chars[contextStart] ?? "")) contextStart += 1;
  while (contextEnd > end && /\s/.test(chars[contextEnd - 1] ?? "")) contextEnd -= 1;
  const prefix = contextStart > 0 ? "…" : "";
  const suffix = contextEnd < chars.length ? "…" : "";
  return {
    excerpt: `${prefix}${chars.slice(contextStart, contextEnd).join("")}${suffix}`,
    excerptStart: (prefix ? 1 : 0) + (start - contextStart),
  };
}

function findQuotes(chars: string[]): {
  spans: Array<{ start: number; end: number }>;
  unclosed: number;
  long: number;
} {
  const spans: Array<{ start: number; end: number }> = [];
  let unclosed = 0;
  let long = 0;
  let index = 0;
  while (index < chars.length) {
    const character = chars[index];
    const close =
      character === "“" ? "”" : character === "‘" ? "’" : character === '"' ? '"' : null;
    if (close === null) {
      index += 1;
      continue;
    }
    if (character === "‘" && index > 0 && /[\p{L}\p{N}]/u.test(chars[index - 1] ?? "")) {
      index += 1;
      continue;
    }
    let cursor = index + 1;
    let closing = -1;
    while (cursor < chars.length) {
      if (chars[cursor] === close) {
        if (
          character === "‘" &&
          cursor + 1 < chars.length &&
          /[\p{L}\p{N}]/u.test(chars[cursor + 1] ?? "")
        ) {
          cursor += 1;
          continue;
        }
        closing = cursor;
        break;
      }
      cursor += 1;
    }
    if (closing === -1) {
      unclosed += 1;
      break;
    }
    const end = closing + 1;
    if (end - index > MAX_QUOTE) {
      long += 1;
      index = end;
      continue;
    }
    const inner = chars.slice(index + 1, closing);
    if (inner.some((entry) => /\p{L}/u.test(entry))) {
      spans.push({ start: index, end });
    }
    index = end;
  }
  return { spans, unclosed, long };
}

function findBeforeVerb(
  chars: string[],
  start: number,
  end: number,
): { word: string; start: number; end: number } | null {
  for (const entry of wordRanges(chars, start, end).reverse()) {
    const word = entry.word.toLocaleLowerCase();
    if (!SPEECH_VERBS.has(word)) continue;
    if (end - entry.end > TAG_CLAUSE_DISTANCE) continue;
    if (containsBoundary(chars, entry.end, end)) continue;
    return { word, start: entry.start, end: entry.end };
  }
  return null;
}

function findAfterVerb(
  chars: string[],
  start: number,
  end: number,
): { word: string; start: number; end: number } | null {
  for (const entry of wordRanges(chars, start, end)) {
    const word = entry.word.toLocaleLowerCase();
    if (!SPEECH_VERBS.has(word)) continue;
    if (entry.start - start > TAG_CLAUSE_DISTANCE) continue;
    if (containsBoundary(chars, start, entry.start)) continue;
    return { word, start: entry.start, end: entry.end };
  }
  return null;
}

function hasPronounNear(chars: string[], start: number, end: number): boolean {
  const from = Math.max(0, start - 40);
  const to = Math.min(chars.length, end + 40);
  return wordRanges(chars, from, to).some((entry) => PRONOUNS.has(entry.word.toLocaleLowerCase()));
}

function extractBlock(
  text: string,
  blockIndex: number,
  patterns: Pattern[],
  entities: Map<string, DialogueEntity>,
): { drafts: Draft[]; unclosed: number; long: number } {
  const chars = [...text];
  const { spans, unclosed, long } = findQuotes(chars);
  const drafts: Draft[] = [];
  for (const span of spans) {
    const quoteText = chars.slice(span.start, span.end).join("");
    const { excerpt, excerptStart } = excerptForQuote(chars, span.start, span.end);
    const beforeStart = Math.max(0, span.start - TAG_WINDOW);
    const beforeVerb = findBeforeVerb(chars, beforeStart, span.start);
    const afterEnd = Math.min(chars.length, span.end + TAG_WINDOW);
    const afterVerb = findAfterVerb(chars, span.end, afterEnd);

    let chosen: {
      verb: string;
      verbStart: number;
      verbEnd: number;
      position: DialogueTagPosition;
      windowStart: number;
      windowEnd: number;
    } | null = null;
    if (beforeVerb && afterVerb) {
      const beforeGap = span.start - beforeVerb.end;
      const afterGap = afterVerb.start - span.end;
      chosen =
        beforeGap <= afterGap
          ? {
              verb: beforeVerb.word,
              verbStart: beforeVerb.start,
              verbEnd: beforeVerb.end,
              position: "before",
              windowStart: beforeStart,
              windowEnd: span.start,
            }
          : {
              verb: afterVerb.word,
              verbStart: afterVerb.start,
              verbEnd: afterVerb.end,
              position: "after",
              windowStart: span.end,
              windowEnd: Math.max(afterEnd, afterVerb.end),
            };
    } else if (beforeVerb) {
      chosen = {
        verb: beforeVerb.word,
        verbStart: beforeVerb.start,
        verbEnd: beforeVerb.end,
        position: "before",
        windowStart: beforeStart,
        windowEnd: span.start,
      };
    } else if (afterVerb) {
      chosen = {
        verb: afterVerb.word,
        verbStart: afterVerb.start,
        verbEnd: afterVerb.end,
        position: "after",
        windowStart: span.end,
        windowEnd: Math.max(afterEnd, afterVerb.end),
      };
    }

    if (!chosen) {
      drafts.push({
        blockIndex,
        quoteCharStart: span.start,
        quoteCharEnd: span.end,
        quoteText,
        excerpt,
        excerptStart,
        status: "unattributed",
        speakerCandidates: [],
        addresseeEntityId: null,
        tagVerb: "",
        tagPosition: "none",
        basis: "noTag",
        explanation: "No explicit speech tag in this block; alternating speakers are not inferred.",
      });
      continue;
    }

    const matches = findMatches(chars, chosen.windowStart, chosen.windowEnd, patterns, entities);
    const addresseeMatches: MatchInfo[] = [];
    const speakerSide: MatchInfo[] = [];
    for (const match of matches) {
      const before = wordRanges(chars, Math.max(chosen.windowStart, match.start - 12), match.start);
      const previous = before[before.length - 1]?.word.toLocaleLowerCase();
      if (previous === "to" || previous === "told") addresseeMatches.push(match);
      else speakerSide.push(match);
    }
    let addresseeEntityId: string | null = null;
    let addresseeSurface: string | null = null;
    let addresseeAmbiguous = false;
    const addresseeCandidateIds = [...new Set(addresseeMatches.map((entry) => entry.entityId))];
    if (addresseeCandidateIds.length === 1) {
      addresseeEntityId = addresseeCandidateIds[0] ?? null;
      addresseeSurface = addresseeMatches[0]?.surface ?? null;
    } else if (addresseeCandidateIds.length > 1) {
      addresseeAmbiguous = true;
    }

    const beforeSide = speakerSide.filter(
      (entry) => entry.end <= chosen.verbStart && chosen.verbStart - entry.end <= TAG_NAME_DISTANCE,
    );
    const afterSide = speakerSide.filter(
      (entry) => entry.start >= chosen.verbEnd && entry.start - chosen.verbEnd <= TAG_NAME_DISTANCE,
    );
    let speakerMatches: MatchInfo[];
    if (chosen.verb === "told") {
      speakerMatches = beforeSide;
    } else if (chosen.position === "before") {
      speakerMatches = beforeSide.length > 0 ? beforeSide : afterSide;
    } else {
      speakerMatches = afterSide.length > 0 ? afterSide : beforeSide;
    }
    const candidates = speakerCandidates(speakerMatches, entities);
    const speakerSurface = speakerMatches[0]?.surface ?? null;
    const pronoun = hasPronounNear(chars, chosen.verbStart, chosen.verbEnd);

    let status: DialogueStatus;
    let basis: DialogueBasis;
    let explanation: string;
    if (candidates.length > 1) {
      status = "ambiguous";
      basis = "ambiguousTag";
      explanation = `The ${chosen.position} speech tag “${chosen.verb}” matches ${candidates.length} character candidates.`;
    } else if (speakerSurface) {
      status = "candidate";
      basis = "explicitTag";
      explanation = `The ${chosen.position} speech tag “${chosen.verb}” names “${speakerSurface}”.`;
    } else if (pronoun) {
      status = "unattributed";
      basis = "pronounTag";
      explanation = `The ${chosen.position} tag “${chosen.verb}” uses a pronoun; the speaker is not resolved.`;
    } else {
      status = "unattributed";
      basis = "explicitTag";
      explanation = `The ${chosen.position} speech tag “${chosen.verb}” has no matching active character.`;
    }
    if (addresseeSurface) {
      explanation += ` Addressee: “${addresseeSurface}”.`;
    } else if (addresseeAmbiguous) {
      explanation += " The addressee is ambiguous.";
    }

    drafts.push({
      blockIndex,
      quoteCharStart: span.start,
      quoteCharEnd: span.end,
      quoteText,
      excerpt,
      excerptStart,
      status,
      speakerCandidates: candidates,
      addresseeEntityId,
      tagVerb: chosen.verb,
      tagPosition: chosen.position,
      basis,
      explanation,
    });
  }
  return { drafts, unclosed, long };
}

function activeDocuments(project: DialogueProject): Array<{
  document: DocumentSummary;
  revision: RevisionSummary;
  content: string;
}> {
  const documents: Array<{
    document: DocumentSummary;
    revision: RevisionSummary;
    content: string;
  }> = [];
  for (const document of project.documents) {
    const revision = project.revisions[document.id]?.[0];
    if (!revision) continue;
    documents.push({
      document,
      revision,
      content: project.revisionContent[revision.id] ?? "",
    });
  }
  return documents.sort(
    (left, right) =>
      left.document.position - right.document.position ||
      left.document.id.localeCompare(right.document.id),
  );
}

function hydrate(project: DialogueProject, attribution: DialogueAttribution): DialogueAttribution {
  const entities = new Map(project.entities.map((entity) => [entity.id, entity]));
  const candidates = attribution.candidates.map((candidate) => {
    const entity = entities.get(candidate.entityId);
    if (!entity) return { ...candidate, entityArchived: true };
    return {
      ...candidate,
      entityName: entity.name,
      entityDescription: entity.description,
      entityArchived: entity.status === "archived",
    };
  });
  const speaker = attribution.speakerEntityId
    ? entities.get(attribution.speakerEntityId)
    : undefined;
  const addressee = attribution.addresseeEntityId
    ? entities.get(attribution.addresseeEntityId)
    : undefined;
  return {
    ...attribution,
    speakerName: speaker?.name ?? attribution.speakerName,
    addresseeName: addressee?.name ?? attribution.addresseeName,
    candidates,
  };
}

export function scanMockDialogue(project: DialogueProject): ScanDialogueAttributionsResult {
  const started = Date.now();
  project.dialogueAttributions ??= [];
  const entities = new Map(project.entities.map((entity) => [entity.id, entity]));
  const patterns = activePatterns(project.entities);
  const documents = activeDocuments(project);
  const currentRevisionIds = new Set(documents.map((entry) => entry.revision.id));
  let removed = 0;
  project.dialogueAttributions = project.dialogueAttributions.filter((entry) => {
    const unreviewed = entry.status !== "confirmed" && entry.status !== "rejected";
    if (unreviewed && !currentRevisionIds.has(entry.revisionId)) {
      removed += 1;
      return false;
    }
    return true;
  });

  let created = 0;
  let updated = 0;
  let blocksScanned = 0;
  let unclosedQuotesSkipped = 0;
  let longQuotesSkipped = 0;
  let unattributed = 0;
  let ambiguous = 0;

  for (const { document, revision, content } of documents) {
    const blocks = blockTexts(content);
    blocksScanned += blocks.length;
    const drafts: Draft[] = [];
    blocks.forEach((text, blockIndex) => {
      if (!text.trim()) return;
      const result = extractBlock(text, blockIndex, patterns, entities);
      unclosedQuotesSkipped += result.unclosed;
      longQuotesSkipped += result.long;
      drafts.push(...result.drafts);
    });
    const matchedKeys = new Set<string>();
    for (const draft of drafts) {
      if (draft.status === "unattributed") unattributed += 1;
      if (draft.status === "ambiguous") ambiguous += 1;
      const key = `${draft.blockIndex}:${draft.quoteCharStart}:${draft.quoteCharEnd}`;
      matchedKeys.add(key);
      const existing = project.dialogueAttributions.find(
        (entry) =>
          entry.documentId === document.id &&
          entry.revisionId === revision.id &&
          entry.blockIndex === draft.blockIndex &&
          entry.quoteCharStart === draft.quoteCharStart &&
          entry.quoteCharEnd === draft.quoteCharEnd,
      );
      if (existing) {
        if (existing.status === "confirmed" || existing.status === "rejected") continue;
        Object.assign(existing, {
          documentTitle: document.title,
          revisionNumber: revision.revisionNumber,
          blockId: `block-${draft.blockIndex}`,
          quoteText: draft.quoteText,
          excerpt: draft.excerpt,
          excerptStart: draft.excerptStart,
          status: draft.status,
          speakerEntityId: null,
          speakerName: null,
          addresseeEntityId: draft.addresseeEntityId,
          addresseeName: draft.addresseeEntityId
            ? (entities.get(draft.addresseeEntityId)?.name ?? null)
            : null,
          tagVerb: draft.tagVerb,
          tagPosition: draft.tagPosition,
          basis: draft.basis,
          explanation: draft.explanation,
          candidates: draft.speakerCandidates,
        });
        updated += 1;
      } else {
        project.dialogueAttributions.push({
          id: newId(),
          documentId: document.id,
          documentTitle: document.title,
          revisionId: revision.id,
          revisionNumber: revision.revisionNumber,
          blockIndex: draft.blockIndex,
          blockId: `block-${draft.blockIndex}`,
          quoteCharStart: draft.quoteCharStart,
          quoteCharEnd: draft.quoteCharEnd,
          quoteText: draft.quoteText,
          excerpt: draft.excerpt,
          excerptStart: draft.excerptStart,
          status: draft.status,
          speakerEntityId: null,
          speakerName: null,
          addresseeEntityId: draft.addresseeEntityId,
          addresseeName: draft.addresseeEntityId
            ? (entities.get(draft.addresseeEntityId)?.name ?? null)
            : null,
          tagVerb: draft.tagVerb,
          tagPosition: draft.tagPosition,
          basis: draft.basis,
          explanation: draft.explanation,
          reviewNote: "",
          createdAt: new Date().toISOString(),
          reviewedAt: null,
          candidates: draft.speakerCandidates,
        });
        created += 1;
      }
    }
    project.dialogueAttributions = project.dialogueAttributions.filter((entry) => {
      const unreviewed = entry.status !== "confirmed" && entry.status !== "rejected";
      if (!unreviewed) return true;
      if (entry.documentId !== document.id || entry.revisionId !== revision.id) return true;
      const key = `${entry.blockIndex}:${entry.quoteCharStart}:${entry.quoteCharEnd}`;
      if (matchedKeys.has(key)) return true;
      removed += 1;
      return false;
    });
  }

  return {
    documentsScanned: documents.length,
    blocksScanned,
    attributionsCreated: created,
    attributionsUpdated: updated,
    attributionsRemoved: removed,
    unattributed,
    ambiguous,
    skippedArchivedDocuments: project.archived?.length ?? 0,
    unclosedQuotesSkipped,
    longQuotesSkipped,
    scanTimeMs: Date.now() - started,
  };
}

function emptyCounts(): DialogueAttributionCounts {
  return { unattributed: 0, candidate: 0, ambiguous: 0, confirmed: 0, rejected: 0 };
}

function currentAttributions(
  project: DialogueProject,
  documentId: string | null,
): DialogueAttribution[] {
  const documents = new Map(activeDocuments(project).map((entry) => [entry.document.id, entry]));
  return project.dialogueAttributions.filter((entry) => {
    const document = documents.get(entry.documentId);
    if (!document || document.revision.id !== entry.revisionId) return false;
    if (documentId && entry.documentId !== documentId) return false;
    return true;
  });
}

export function listMockDialogue(
  project: DialogueProject,
  input: ListDialogueAttributionsInput,
): DialogueAttributionList {
  project.dialogueAttributions ??= [];
  const documentId = input.documentId?.trim() ? input.documentId : null;
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 100);
  const offset = Math.max(input.offset ?? 0, 0);
  const visible = currentAttributions(project, documentId);
  const counts = emptyCounts();
  for (const entry of visible) counts[entry.status] += 1;
  const filtered = input.status
    ? visible.filter((entry) => entry.status === input.status)
    : visible;
  const documentPosition = new Map(
    project.documents.map((document) => [document.id, document.position]),
  );
  const sorted = [...filtered].sort(
    (left, right) =>
      (documentPosition.get(left.documentId) ?? 0) -
        (documentPosition.get(right.documentId) ?? 0) ||
      left.blockIndex - right.blockIndex ||
      left.quoteCharStart - right.quoteCharStart ||
      left.id.localeCompare(right.id),
  );
  return {
    items: sorted.slice(offset, offset + limit).map((entry) => hydrate(project, entry)),
    total: sorted.length,
    limit,
    offset,
    counts,
  };
}

function validateNote(note: string | null): string {
  const trimmed = note?.trim() ?? "";
  if (trimmed.length > 1_000) {
    throw new IpcError("validation_error", "Review notes must be 1000 characters or fewer.");
  }
  if (
    [...trimmed].some(
      (character) => /\p{Cc}/u.test(character) && character !== "\n" && character !== "\t",
    )
  ) {
    throw new IpcError("validation_error", "Review notes cannot contain control characters.");
  }
  return trimmed;
}

function requireActiveCharacter(project: DialogueProject, entityId: string): DialogueEntity {
  const entity = project.entities.find((entry) => entry.id === entityId);
  if (!entity || entity.status !== "active" || entity.kind !== "character") {
    throw new IpcError("validation_error", "Choose an active character in this project.");
  }
  return entity;
}

export function resolveMockDialogueAttribution(
  project: DialogueProject,
  input: ResolveDialogueAttributionInput,
): DialogueAttribution {
  const attribution = project.dialogueAttributions?.find(
    (entry) => entry.id === input.attributionId,
  );
  if (!attribution) {
    throw new IpcError(
      "validation_error",
      "That dialogue attribution no longer exists in this project.",
    );
  }
  const document = project.documents.find((entry) => entry.id === attribution.documentId);
  const currentRevision = document ? project.revisions[document.id]?.[0] : undefined;
  if (!document || currentRevision?.id !== attribution.revisionId) {
    throw new IpcError(
      "validation_error",
      "That dialogue attribution belongs to an older revision. Scan the project again.",
    );
  }
  if (attribution.status === "rejected") {
    throw new IpcError(
      "validation_error",
      "A rejected dialogue attribution is final in this version.",
    );
  }
  const note = validateNote(input.note);
  if (input.action === "reject") {
    attribution.status = "rejected";
    attribution.speakerEntityId = null;
    attribution.speakerName = null;
    attribution.addresseeEntityId = null;
    attribution.addresseeName = null;
    attribution.reviewNote = note;
    attribution.reviewedAt = now();
    return hydrate(project, attribution);
  }
  if (!input.speakerEntityId) {
    throw new IpcError("validation_error", "Choose a speaker before confirming.");
  }
  const speaker = requireActiveCharacter(project, input.speakerEntityId);
  let addressee: DialogueEntity | null = null;
  if (input.addresseeEntityId) {
    addressee = requireActiveCharacter(project, input.addresseeEntityId);
    if (addressee.id === speaker.id) {
      throw new IpcError("validation_error", "Choose an addressee different from the speaker.");
    }
  }
  attribution.status = "confirmed";
  attribution.speakerEntityId = speaker.id;
  attribution.speakerName = speaker.name;
  attribution.addresseeEntityId = addressee?.id ?? null;
  attribution.addresseeName = addressee?.name ?? null;
  attribution.reviewNote = note;
  attribution.reviewedAt = now();
  return hydrate(project, attribution);
}

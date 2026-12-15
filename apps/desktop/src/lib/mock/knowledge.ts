import type {
  CharacterKnowledge,
  CharacterKnowledgeAccuracy,
  CharacterKnowledgeStance,
  DocumentSummary,
  EntityEvidence,
  FactReviewStatus,
  LinkCharacterKnowledgeEvidenceInput,
  ReaderReveal,
  ReaderRevealKnowledgeRef,
  ReaderRevealReference,
  ReviewCharacterKnowledgeInput,
  RevisionSummary,
  SaveCharacterKnowledgeInput,
  SaveReaderRevealInput,
} from "@writer-copilot/contracts";
import { EMPTY_DOCUMENT_JSON, nodeText, parseEditorDocument } from "@/lib/editor-content";
import { IpcError } from "@/lib/errors";
import type { CharacterEntity, MockCharacterEvidence } from "@/lib/mock/characters";

export type MockKnowledgeEvidence = MockCharacterEvidence;

export interface MockCharacterKnowledge {
  id: string;
  characterEntityId: string;
  claim: string;
  normalizedClaim: string;
  stance: CharacterKnowledgeStance;
  accuracy: CharacterKnowledgeAccuracy;
  frameId: string;
  timelineId: string | null;
  eventId: string | null;
  timeLabel: string | null;
  validFrom: string | null;
  validTo: string | null;
  reviewStatus: FactReviewStatus;
  reviewNote: string;
  reviewedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  evidence: MockKnowledgeEvidence[];
}

export interface MockReaderReveal {
  id: string;
  claim: string;
  normalizedClaim: string;
  documentId: string;
  revisionId: string;
  blockIndex: number;
  charStart: number | null;
  charEnd: number | null;
  excerpt: string;
  excerptHash: string;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

export interface KnowledgeProject {
  documents: DocumentSummary[];
  revisions: Record<string, RevisionSummary[]>;
  revisionContent: Record<string, string>;
  entities: CharacterEntity[];
  narrativeFrames: Array<{ id: string; label: string; archivedAt: string | null }>;
  narrativeTimelines: Array<{ id: string; label: string; archivedAt: string | null }>;
  events: Array<{ id: string; title: string; archivedAt: string | null }>;
  characterKnowledge: MockCharacterKnowledge[];
  readerReveals: MockReaderReveal[];
  updatedAt: string;
}

export type KnowledgeEvidenceBuilder = (evidence: MockKnowledgeEvidence) => EntityEvidence;

const STANCES: CharacterKnowledgeStance[] = [
  "knows",
  "believes",
  "suspects",
  "misunderstands",
  "conceals",
];
const ACCURACIES: CharacterKnowledgeAccuracy[] = ["accurate", "inaccurate", "unknown"];
const REVIEW_STATUSES: FactReviewStatus[] = [
  "unreviewed",
  "confirmed",
  "rejected",
  "deferred",
  "superseded",
];
const MAX_CLAIM_CHARS = 4_000;
const MAX_LABEL_CHARS = 200;
const MAX_REVIEW_NOTE_CHARS = 1_000;

function now(): string {
  return new Date().toISOString();
}

function newId(): string {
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

function blockTextAt(contentJson: string, index: number): string | null {
  const block = parseEditorDocument(contentJson).content?.[index];
  if (!block) return null;
  const text = nodeText(block).trim();
  return text || null;
}

function validateClaim(value: string): string {
  const claim = value.trim();
  if (!claim) {
    throw new IpcError("validation_error", "Enter a claim before saving.");
  }
  if ([...claim].length > MAX_CLAIM_CHARS) {
    throw new IpcError("validation_error", "The claim must be 4000 characters or fewer.");
  }
  if (
    [...claim].some(
      (character) =>
        /\p{Cc}/u.test(character) && character !== "\n" && character !== "\r" && character !== "\t",
    )
  ) {
    throw new IpcError("validation_error", "The claim must not contain control characters.");
  }
  return claim;
}

export function normalizeMockClaim(value: string): string {
  return value.split(/\s+/u).filter(Boolean).join(" ").toLowerCase();
}

function optionalLabel(value: string | null | undefined, label: string): string | null {
  const text = value?.trim() ?? "";
  if (!text) return null;
  if ([...text].length > MAX_LABEL_CHARS) {
    throw new IpcError(
      "validation_error",
      `${label} must be ${MAX_LABEL_CHARS} characters or fewer.`,
    );
  }
  if ([...text].some((character) => /\p{Cc}/u.test(character))) {
    throw new IpcError("validation_error", `${label} must not contain control characters.`);
  }
  return text;
}

function validateReviewNote(value: string | null | undefined): string {
  const note = value?.trim() ?? "";
  if ([...note].length > MAX_REVIEW_NOTE_CHARS) {
    throw new IpcError(
      "validation_error",
      `Review notes must be ${MAX_REVIEW_NOTE_CHARS} characters or fewer.`,
    );
  }
  if (
    [...note].some(
      (character) => /\p{Cc}/u.test(character) && character !== "\n" && character !== "\t",
    )
  ) {
    throw new IpcError(
      "validation_error",
      "The review note contains unsupported control characters.",
    );
  }
  return note;
}

function ensureCharacter(project: KnowledgeProject, entityId: string): CharacterEntity {
  const entity = project.entities.find((entry) => entry.id === entityId);
  if (!entity) {
    throw new IpcError("validation_error", "That entity no longer exists in this project.");
  }
  if (entity.status !== "active") {
    throw new IpcError("validation_error", "Choose an active character.");
  }
  if (entity.kind !== "character") {
    throw new IpcError("validation_error", "Character knowledge belongs only to characters.");
  }
  return entity;
}

function validateTargets(
  project: KnowledgeProject,
  frameId: string,
  timelineId: string | null,
  eventId: string | null,
): void {
  const frame = project.narrativeFrames.find((entry) => entry.id === frameId && !entry.archivedAt);
  if (!frame) {
    throw new IpcError("validation_error", "Choose an active narrative frame.");
  }
  if (timelineId) {
    const timeline = project.narrativeTimelines.find(
      (entry) => entry.id === timelineId && !entry.archivedAt,
    );
    if (!timeline) {
      throw new IpcError("validation_error", "Choose an active narrative timeline.");
    }
  }
  if (eventId) {
    const event = project.events.find((entry) => entry.id === eventId && !entry.archivedAt);
    if (!event) {
      throw new IpcError("validation_error", "Choose an active event.");
    }
  }
}

export function mockKnowledgeConflicts(
  leftStance: CharacterKnowledgeStance,
  leftAccuracy: CharacterKnowledgeAccuracy,
  rightStance: CharacterKnowledgeStance,
  rightAccuracy: CharacterKnowledgeAccuracy,
): boolean {
  const accuracyDisagrees =
    leftAccuracy !== "unknown" && rightAccuracy !== "unknown" && leftAccuracy !== rightAccuracy;
  const stanceDisagrees =
    (leftStance === "knows" && rightStance === "misunderstands") ||
    (leftStance === "misunderstands" && rightStance === "knows");
  return accuracyDisagrees || stanceDisagrees;
}

function isResolvedForConflicts(reviewStatus: FactReviewStatus): boolean {
  return reviewStatus === "rejected" || reviewStatus === "superseded";
}

function documentOrder(project: KnowledgeProject): Map<string, number> {
  const ordered = [...project.documents].sort(
    (left, right) =>
      left.position - right.position ||
      left.title.localeCompare(right.title) ||
      left.id.localeCompare(right.id),
  );
  return new Map(ordered.map((document, index) => [document.id, index]));
}

function revealRevision(project: KnowledgeProject, reveal: MockReaderReveal) {
  const revision = (project.revisions[reveal.documentId] ?? []).find(
    (entry) => entry.id === reveal.revisionId,
  );
  return revision ?? null;
}

function evaluateReveal(
  project: KnowledgeProject,
  reveal: MockReaderReveal,
): Pick<ReaderReveal, "status" | "staleReason" | "isCurrentRevision"> {
  const document = project.documents.find((entry) => entry.id === reveal.documentId);
  if (!document) {
    return {
      status: "stale",
      staleReason: "The source document is missing.",
      isCurrentRevision: false,
    };
  }
  const revisions = project.revisions[document.id] ?? [];
  const revision = revisions.find((entry) => entry.id === reveal.revisionId);
  if (!revision) {
    return {
      status: "stale",
      staleReason: "The source revision is missing.",
      isCurrentRevision: false,
    };
  }
  const isCurrentRevision = revisions[0]?.id === revision.id;
  if (!isCurrentRevision) {
    return {
      status: "stale",
      staleReason: "The document has a newer revision.",
      isCurrentRevision: false,
    };
  }
  const block = blockTextAt(
    project.revisionContent[revision.id] ?? EMPTY_DOCUMENT_JSON,
    reveal.blockIndex,
  );
  if (!block) {
    return {
      status: "stale",
      staleReason: "The anchored block no longer exists.",
      isCurrentRevision,
    };
  }
  const chars = [...block];
  const start = reveal.charStart ?? 0;
  const end = reveal.charEnd ?? chars.length;
  if (start > end || end > chars.length) {
    return {
      status: "stale",
      staleReason: "The anchored range is outside the block.",
      isCurrentRevision,
    };
  }
  const actual = chars.slice(start, end).join("");
  if (actual !== reveal.excerpt || hashContent(actual) !== reveal.excerptHash) {
    return {
      status: "stale",
      staleReason: "The source text changed.",
      isCurrentRevision,
    };
  }
  return { status: "current", staleReason: null, isCurrentRevision };
}

function revealReference(
  project: KnowledgeProject,
  reveal: MockReaderReveal,
): ReaderRevealReference {
  const document = project.documents.find((entry) => entry.id === reveal.documentId);
  const revision = revealRevision(project, reveal);
  return {
    id: reveal.id,
    claim: reveal.claim,
    documentId: reveal.documentId,
    documentTitle: document?.title ?? "",
    revisionId: reveal.revisionId,
    revisionNumber: revision?.revisionNumber ?? 0,
    blockIndex: reveal.blockIndex,
    blockId: `block-${reveal.blockIndex}`,
    excerpt: reveal.excerpt,
    charStart: reveal.charStart,
    charEnd: reveal.charEnd,
    ...evaluateReveal(project, reveal),
  };
}

function matchingReveals(
  project: KnowledgeProject,
  normalizedClaim: string,
): ReaderRevealReference[] {
  const order = documentOrder(project);
  return project.readerReveals
    .filter((entry) => !entry.archivedAt && entry.normalizedClaim === normalizedClaim)
    .sort(
      (left, right) =>
        (order.get(left.documentId) ?? Number.MAX_SAFE_INTEGER) -
          (order.get(right.documentId) ?? Number.MAX_SAFE_INTEGER) ||
        left.blockIndex - right.blockIndex ||
        (left.charStart ?? 0) - (right.charStart ?? 0) ||
        left.createdAt.localeCompare(right.createdAt) ||
        left.id.localeCompare(right.id),
    )
    .map((entry) => revealReference(project, entry));
}

function knowledgeRefs(
  project: KnowledgeProject,
  normalizedClaim: string,
): ReaderRevealKnowledgeRef[] {
  return project.characterKnowledge
    .filter((entry) => !entry.archivedAt && entry.normalizedClaim === normalizedClaim)
    .map((entry) => {
      const entity = project.entities.find((candidate) => candidate.id === entry.characterEntityId);
      return {
        id: entry.id,
        characterEntityId: entry.characterEntityId,
        characterName: entity?.name ?? "",
        stance: entry.stance,
        accuracy: entry.accuracy,
        reviewStatus: entry.reviewStatus,
      };
    })
    .sort(
      (left, right) =>
        left.characterName.toLowerCase().localeCompare(right.characterName.toLowerCase()) ||
        left.id.localeCompare(right.id),
    );
}

function conflictIds(project: KnowledgeProject, record: MockCharacterKnowledge): string[] {
  if (record.archivedAt || isResolvedForConflicts(record.reviewStatus)) return [];
  return project.characterKnowledge
    .filter(
      (other) =>
        other.id !== record.id &&
        !other.archivedAt &&
        !isResolvedForConflicts(other.reviewStatus) &&
        other.characterEntityId === record.characterEntityId &&
        other.normalizedClaim === record.normalizedClaim &&
        other.frameId === record.frameId &&
        other.timelineId === record.timelineId &&
        mockKnowledgeConflicts(record.stance, record.accuracy, other.stance, other.accuracy),
    )
    .map((other) => other.id)
    .sort();
}

function buildKnowledge(
  project: KnowledgeProject,
  record: MockCharacterKnowledge,
  buildEvidence: KnowledgeEvidenceBuilder,
): CharacterKnowledge {
  const entity = project.entities.find((entry) => entry.id === record.characterEntityId);
  if (!entity) {
    throw new IpcError("validation_error", "That entity no longer exists in this project.");
  }
  const frame = project.narrativeFrames.find((entry) => entry.id === record.frameId);
  const timeline = record.timelineId
    ? project.narrativeTimelines.find((entry) => entry.id === record.timelineId)
    : undefined;
  const event = record.eventId
    ? project.events.find((entry) => entry.id === record.eventId)
    : undefined;
  return {
    id: record.id,
    characterEntityId: record.characterEntityId,
    characterName: entity.name,
    claim: record.claim,
    normalizedClaim: record.normalizedClaim,
    stance: record.stance,
    accuracy: record.accuracy,
    frameId: record.frameId,
    frameLabel: frame?.label ?? "",
    timelineId: record.timelineId,
    timelineLabel: timeline?.label ?? null,
    eventId: record.eventId,
    eventTitle: event?.title ?? null,
    timeLabel: record.timeLabel,
    validFrom: record.validFrom,
    validTo: record.validTo,
    reviewStatus: record.reviewStatus,
    reviewNote: record.reviewNote,
    reviewedAt: record.reviewedAt,
    archivedAt: record.archivedAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    evidence: record.evidence.map(buildEvidence),
    conflictIds: conflictIds(project, record),
    matchingReveals: matchingReveals(project, record.normalizedClaim),
  };
}

function buildReveal(project: KnowledgeProject, reveal: MockReaderReveal): ReaderReveal {
  const document = project.documents.find((entry) => entry.id === reveal.documentId);
  const revision = revealRevision(project, reveal);
  return {
    id: reveal.id,
    claim: reveal.claim,
    normalizedClaim: reveal.normalizedClaim,
    documentId: reveal.documentId,
    documentTitle: document?.title ?? "",
    revisionId: reveal.revisionId,
    revisionNumber: revision?.revisionNumber ?? 0,
    blockIndex: reveal.blockIndex,
    blockId: `block-${reveal.blockIndex}`,
    charStart: reveal.charStart,
    charEnd: reveal.charEnd,
    excerpt: reveal.excerpt,
    ...evaluateReveal(project, reveal),
    createdAt: reveal.createdAt,
    updatedAt: reveal.updatedAt,
    archivedAt: reveal.archivedAt,
    matchingKnowledge: knowledgeRefs(project, reveal.normalizedClaim),
  };
}

function ensureMutableKnowledge(
  project: KnowledgeProject,
  knowledgeId: string,
): MockCharacterKnowledge {
  const record = project.characterKnowledge.find((entry) => entry.id === knowledgeId);
  if (!record) {
    throw new IpcError(
      "validation_error",
      "That character knowledge record no longer exists in this project.",
    );
  }
  if (record.archivedAt) {
    throw new IpcError("validation_error", "An archived knowledge record cannot be changed.");
  }
  if (record.reviewStatus === "superseded") {
    throw new IpcError("validation_error", "A superseded knowledge record cannot be changed.");
  }
  return record;
}

function evidenceFromInput(
  project: KnowledgeProject,
  input: {
    documentId: string;
    revisionId: string;
    blockIndex: number;
    charStart: number | null;
    charEnd: number | null;
  },
): MockKnowledgeEvidence {
  const document = project.documents.find((entry) => entry.id === input.documentId);
  if (!document) {
    throw new IpcError("validation_error", "Choose an active document from this project.");
  }
  const revision = (project.revisions[document.id] ?? []).find(
    (entry) => entry.id === input.revisionId,
  );
  if (!revision) {
    throw new IpcError("validation_error", "Choose a committed revision from this project.");
  }
  const block = blockTextAt(
    project.revisionContent[revision.id] ?? EMPTY_DOCUMENT_JSON,
    input.blockIndex,
  );
  if (!block) {
    throw new IpcError("validation_error", "The selected source block no longer exists.");
  }
  const chars = [...block];
  const start = input.charStart ?? 0;
  const end = input.charEnd ?? chars.length;
  if (start > end || end > chars.length) {
    throw new IpcError("validation_error", "The evidence range is outside the selected block.");
  }
  const excerpt = chars.slice(start, end).join("");
  if (!excerpt.trim()) {
    throw new IpcError("validation_error", "The evidence range is empty.");
  }
  return {
    id: newId(),
    documentId: document.id,
    revisionId: revision.id,
    blockIndex: input.blockIndex,
    charStart: input.charStart,
    charEnd: input.charEnd,
    excerpt,
    excerptHash: hashContent(excerpt),
    createdAt: now(),
  };
}

function revealAnchorFromInput(
  project: KnowledgeProject,
  input: Pick<
    SaveReaderRevealInput,
    "documentId" | "revisionId" | "blockIndex" | "charStart" | "charEnd"
  >,
): Pick<
  MockReaderReveal,
  "documentId" | "revisionId" | "blockIndex" | "charStart" | "charEnd" | "excerpt" | "excerptHash"
> {
  const anchor = evidenceFromInput(project, input);
  return {
    documentId: anchor.documentId,
    revisionId: anchor.revisionId,
    blockIndex: anchor.blockIndex,
    charStart: anchor.charStart,
    charEnd: anchor.charEnd,
    excerpt: anchor.excerpt,
    excerptHash: anchor.excerptHash,
  };
}

function sameEvidenceAnchor(left: MockKnowledgeEvidence, right: MockKnowledgeEvidence): boolean {
  return (
    left.documentId === right.documentId &&
    left.revisionId === right.revisionId &&
    left.blockIndex === right.blockIndex &&
    left.charStart === right.charStart &&
    left.charEnd === right.charEnd
  );
}

export function listMockCharacterKnowledge(
  project: KnowledgeProject,
  entityId: string,
  buildEvidence: KnowledgeEvidenceBuilder,
): CharacterKnowledge[] {
  ensureCharacter(project, entityId);
  return project.characterKnowledge
    .filter((entry) => entry.characterEntityId === entityId && !entry.archivedAt)
    .sort(
      (left, right) =>
        Number(!left.validFrom) - Number(!right.validFrom) ||
        (left.validFrom ?? "").localeCompare(right.validFrom ?? "") ||
        left.createdAt.localeCompare(right.createdAt) ||
        left.id.localeCompare(right.id),
    )
    .map((entry) => buildKnowledge(project, entry, buildEvidence));
}

export function saveMockCharacterKnowledge(
  project: KnowledgeProject,
  input: SaveCharacterKnowledgeInput,
  buildEvidence: KnowledgeEvidenceBuilder,
): CharacterKnowledge {
  ensureCharacter(project, input.entityId);
  if (!STANCES.includes(input.stance)) {
    throw new IpcError("validation_error", "Choose a valid knowledge stance.");
  }
  if (!ACCURACIES.includes(input.accuracy)) {
    throw new IpcError("validation_error", "Choose a valid knowledge accuracy.");
  }
  const claim = validateClaim(input.claim);
  const normalizedClaim = normalizeMockClaim(claim);
  const frameId = input.frameId.trim();
  if (!frameId) {
    throw new IpcError("validation_error", "Choose an active narrative frame.");
  }
  const timelineId = input.timelineId?.trim() || null;
  const eventId = input.eventId?.trim() || null;
  const timeLabel = optionalLabel(input.timeLabel, "Time label");
  const validFrom = optionalLabel(input.validFrom, "Valid from");
  const validTo = optionalLabel(input.validTo, "Valid to");
  validateTargets(project, frameId, timelineId, eventId);
  const timestamp = now();
  let record: MockCharacterKnowledge | undefined;
  if (input.knowledgeId) {
    record = project.characterKnowledge.find(
      (entry) => entry.id === input.knowledgeId && entry.characterEntityId === input.entityId,
    );
    if (!record) {
      throw new IpcError(
        "validation_error",
        "That character knowledge record no longer exists in this project.",
      );
    }
    if (record.archivedAt) {
      throw new IpcError("validation_error", "An archived knowledge record cannot be changed.");
    }
    if (record.reviewStatus === "superseded") {
      throw new IpcError("validation_error", "A superseded knowledge record cannot be changed.");
    }
    Object.assign(record, {
      claim,
      normalizedClaim,
      stance: input.stance,
      accuracy: input.accuracy,
      frameId,
      timelineId,
      eventId,
      timeLabel,
      validFrom,
      validTo,
      reviewStatus: "unreviewed",
      reviewNote: "",
      reviewedAt: null,
      updatedAt: timestamp,
    });
  } else {
    record = {
      id: newId(),
      characterEntityId: input.entityId,
      claim,
      normalizedClaim,
      stance: input.stance,
      accuracy: input.accuracy,
      frameId,
      timelineId,
      eventId,
      timeLabel,
      validFrom,
      validTo,
      reviewStatus: "unreviewed",
      reviewNote: "",
      reviewedAt: null,
      archivedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
      evidence: [],
    };
    project.characterKnowledge.push(record);
  }
  project.updatedAt = timestamp;
  return buildKnowledge(project, record, buildEvidence);
}

export function reviewMockCharacterKnowledge(
  project: KnowledgeProject,
  input: ReviewCharacterKnowledgeInput,
  buildEvidence: KnowledgeEvidenceBuilder,
): CharacterKnowledge {
  if (!REVIEW_STATUSES.includes(input.status)) {
    throw new IpcError("validation_error", "Choose a valid review state.");
  }
  const note = validateReviewNote(input.note);
  const record = ensureMutableKnowledge(project, input.knowledgeId);
  const timestamp = now();
  record.reviewStatus = input.status;
  record.reviewNote = note;
  record.reviewedAt = input.status === "unreviewed" ? null : timestamp;
  record.updatedAt = timestamp;
  project.updatedAt = timestamp;
  return buildKnowledge(project, record, buildEvidence);
}

export function archiveMockCharacterKnowledge(
  project: KnowledgeProject,
  knowledgeId: string,
): null {
  const record = project.characterKnowledge.find(
    (entry) => entry.id === knowledgeId && !entry.archivedAt,
  );
  if (!record) {
    throw new IpcError(
      "validation_error",
      "That character knowledge record no longer exists in this project.",
    );
  }
  record.archivedAt = now();
  record.updatedAt = record.archivedAt;
  project.updatedAt = record.updatedAt;
  return null;
}

export function linkMockCharacterKnowledgeEvidence(
  project: KnowledgeProject,
  input: LinkCharacterKnowledgeEvidenceInput,
  buildEvidence: KnowledgeEvidenceBuilder,
): CharacterKnowledge {
  const record = ensureMutableKnowledge(project, input.knowledgeId);
  const evidence = evidenceFromInput(project, input);
  if (record.evidence.some((entry) => sameEvidenceAnchor(entry, evidence))) {
    throw new IpcError(
      "validation_error",
      "That source passage is already attached to this knowledge record.",
    );
  }
  record.evidence.push(evidence);
  record.updatedAt = evidence.createdAt;
  project.updatedAt = record.updatedAt;
  return buildKnowledge(project, record, buildEvidence);
}

export function unlinkMockCharacterKnowledgeEvidence(
  project: KnowledgeProject,
  knowledgeId: string,
  evidenceId: string,
  buildEvidence: KnowledgeEvidenceBuilder,
): CharacterKnowledge {
  const record = ensureMutableKnowledge(project, knowledgeId);
  if (!record.evidence.some((entry) => entry.id === evidenceId)) {
    throw new IpcError("validation_error", "That evidence is not linked to this knowledge record.");
  }
  record.evidence = record.evidence.filter((entry) => entry.id !== evidenceId);
  record.updatedAt = now();
  project.updatedAt = record.updatedAt;
  return buildKnowledge(project, record, buildEvidence);
}

export function listMockReaderReveals(project: KnowledgeProject): ReaderReveal[] {
  const order = documentOrder(project);
  return project.readerReveals
    .filter((entry) => !entry.archivedAt)
    .sort(
      (left, right) =>
        (order.get(left.documentId) ?? Number.MAX_SAFE_INTEGER) -
          (order.get(right.documentId) ?? Number.MAX_SAFE_INTEGER) ||
        left.blockIndex - right.blockIndex ||
        (left.charStart ?? 0) - (right.charStart ?? 0) ||
        left.createdAt.localeCompare(right.createdAt) ||
        left.id.localeCompare(right.id),
    )
    .map((entry) => buildReveal(project, entry));
}

export function saveMockReaderReveal(
  project: KnowledgeProject,
  input: SaveReaderRevealInput,
): ReaderReveal {
  const claim = validateClaim(input.claim);
  const normalizedClaim = normalizeMockClaim(claim);
  const anchor = revealAnchorFromInput(project, input);
  const timestamp = now();
  let reveal: MockReaderReveal | undefined;
  if (input.revealId) {
    reveal = project.readerReveals.find((entry) => entry.id === input.revealId);
    if (!reveal) {
      throw new IpcError(
        "validation_error",
        "That reader reveal no longer exists in this project.",
      );
    }
    if (reveal.archivedAt) {
      throw new IpcError("validation_error", "An archived reader reveal cannot be changed.");
    }
    Object.assign(reveal, anchor, {
      claim,
      normalizedClaim,
      updatedAt: timestamp,
    });
  } else {
    reveal = {
      id: newId(),
      claim,
      normalizedClaim,
      ...anchor,
      createdAt: timestamp,
      updatedAt: timestamp,
      archivedAt: null,
    };
    project.readerReveals.push(reveal);
  }
  project.updatedAt = timestamp;
  return buildReveal(project, reveal);
}

export function archiveMockReaderReveal(project: KnowledgeProject, revealId: string): null {
  const reveal = project.readerReveals.find((entry) => entry.id === revealId && !entry.archivedAt);
  if (!reveal) {
    throw new IpcError("validation_error", "That reader reveal no longer exists in this project.");
  }
  reveal.archivedAt = now();
  reveal.updatedAt = reveal.archivedAt;
  project.updatedAt = reveal.updatedAt;
  return null;
}

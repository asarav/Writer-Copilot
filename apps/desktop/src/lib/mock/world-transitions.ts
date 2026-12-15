import type {
  DocumentSummary,
  EntityKind,
  FactReviewStatus,
  LinkWorldTransitionEvidenceInput,
  ReviewWorldTransitionInput,
  RevisionSummary,
  SaveWorldTransitionInput,
  WorldTransition,
  WorldTransitionBasis,
  WorldTransitionCategory,
  WorldTransitionCertainty,
  WorldTransitionDirectness,
  WorldTransitionTiming,
} from "@writer-copilot/contracts";
import { IpcError } from "@/lib/errors";
import {
  evidenceFromInput,
  newId,
  now,
  optionalLabel,
  sameEvidenceAnchor,
  validateReviewNote,
} from "@/lib/mock/records";
import type { CharacterEntity, MockCharacterEvidence } from "@/lib/mock/characters";
import type { KnowledgeEvidenceBuilder } from "@/lib/mock/knowledge";

export type MockWorldTransitionEvidence = MockCharacterEvidence;

export interface MockWorldTransition {
  id: string;
  affectedEntityId: string;
  eventId: string;
  frameId: string;
  timelineId: string | null;
  priorState: string;
  newState: string;
  timing: WorldTransitionTiming;
  consequenceCategory: WorldTransitionCategory;
  directness: WorldTransitionDirectness;
  basis: WorldTransitionBasis;
  certainty: WorldTransitionCertainty;
  validFrom: string | null;
  validTo: string | null;
  reviewStatus: FactReviewStatus;
  reviewNote: string;
  reviewedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  evidence: MockWorldTransitionEvidence[];
}

export interface WorldTransitionProject {
  documents: DocumentSummary[];
  revisions: Record<string, RevisionSummary[]>;
  revisionContent: Record<string, string>;
  entities: CharacterEntity[];
  narrativeFrames: Array<{ id: string; label: string; archivedAt: string | null }>;
  narrativeTimelines: Array<{ id: string; label: string; archivedAt: string | null }>;
  events: Array<{ id: string; title: string; archivedAt: string | null }>;
  worldTransitions: MockWorldTransition[];
  updatedAt: string;
}

const TIMINGS: WorldTransitionTiming[] = ["immediate", "delayed"];
const CATEGORIES: WorldTransitionCategory[] = [
  "physical",
  "environmental",
  "demographic",
  "social",
  "cultural",
  "political",
  "military",
  "economic",
  "institutional",
  "symbolicThematic",
];
const DIRECTNESSES: WorldTransitionDirectness[] = ["direct", "indirect"];
const BASES: WorldTransitionBasis[] = ["explicit", "deterministic", "hypothesis"];
const CERTAINTIES: WorldTransitionCertainty[] = ["certain", "likely", "possible", "speculative"];
const REVIEW_STATUSES: FactReviewStatus[] = [
  "unreviewed",
  "confirmed",
  "rejected",
  "deferred",
  "superseded",
];
const MAX_STATE_CHARS = 4_000;

function validateState(value: string, label: string): string {
  const state = value.trim();
  if (!state) {
    throw new IpcError("validation_error", `Enter the ${label} before saving.`);
  }
  if ([...state].length > MAX_STATE_CHARS) {
    throw new IpcError(
      "validation_error",
      `The ${label} must be ${MAX_STATE_CHARS} characters or fewer.`,
    );
  }
  if (
    [...state].some(
      (character) =>
        /\p{Cc}/u.test(character) && character !== "\n" && character !== "\r" && character !== "\t",
    )
  ) {
    throw new IpcError("validation_error", `The ${label} must not contain control characters.`);
  }
  return state;
}

function findWorldEntity(project: WorldTransitionProject, entityId: string): CharacterEntity {
  const entity = project.entities.find((entry) => entry.id === entityId);
  if (!entity) {
    throw new IpcError("validation_error", "That entity no longer exists in this project.");
  }
  if (entity.kind !== "location" && entity.kind !== "organization") {
    throw new IpcError(
      "validation_error",
      "World state changes belong only to locations and organizations.",
    );
  }
  return entity;
}

function ensureWorldEntity(project: WorldTransitionProject, entityId: string): CharacterEntity {
  const entity = findWorldEntity(project, entityId);
  if (entity.status !== "active") {
    throw new IpcError("validation_error", "Choose an active location or organization.");
  }
  return entity;
}

function ensureActiveEvent(
  project: WorldTransitionProject,
  eventId: string,
): WorldTransitionProject["events"][number] {
  const event = project.events.find((entry) => entry.id === eventId);
  if (!event) {
    throw new IpcError("validation_error", "Choose an active event.");
  }
  if (event.archivedAt) {
    throw new IpcError("validation_error", "Choose an active event.");
  }
  return event;
}

function ensureActiveFrame(project: WorldTransitionProject, frameId: string): void {
  const frame = project.narrativeFrames.find((entry) => entry.id === frameId && !entry.archivedAt);
  if (!frame) {
    throw new IpcError("validation_error", "Choose an active narrative frame.");
  }
}

function ensureActiveTimeline(project: WorldTransitionProject, timelineId: string | null): void {
  if (!timelineId) return;
  const timeline = project.narrativeTimelines.find(
    (entry) => entry.id === timelineId && !entry.archivedAt,
  );
  if (!timeline) {
    throw new IpcError("validation_error", "Choose an active narrative timeline.");
  }
}

function validateTargets(
  project: WorldTransitionProject,
  entityId: string,
  eventId: string,
  frameId: string,
  timelineId: string | null,
): void {
  ensureWorldEntity(project, entityId);
  ensureActiveEvent(project, eventId);
  ensureActiveFrame(project, frameId);
  ensureActiveTimeline(project, timelineId);
}

function validateOptions(input: SaveWorldTransitionInput): void {
  if (!TIMINGS.includes(input.timing)) {
    throw new IpcError("validation_error", "Choose a valid transition timing.");
  }
  if (!CATEGORIES.includes(input.consequenceCategory)) {
    throw new IpcError("validation_error", "Choose a valid consequence category.");
  }
  if (!DIRECTNESSES.includes(input.directness)) {
    throw new IpcError("validation_error", "Choose whether the consequence is direct or indirect.");
  }
  if (!BASES.includes(input.basis)) {
    throw new IpcError("validation_error", "Choose a valid consequence basis.");
  }
  if (!CERTAINTIES.includes(input.certainty)) {
    throw new IpcError("validation_error", "Choose a valid consequence certainty.");
  }
}

function ensureMutableTransition(
  project: WorldTransitionProject,
  transitionId: string,
): MockWorldTransition {
  const record = project.worldTransitions.find((entry) => entry.id === transitionId);
  if (!record) {
    throw new IpcError(
      "validation_error",
      "That world state transition no longer exists in this project.",
    );
  }
  if (record.archivedAt) {
    throw new IpcError("validation_error", "An archived world state transition cannot be changed.");
  }
  if (record.reviewStatus === "superseded") {
    throw new IpcError(
      "validation_error",
      "A superseded world state transition cannot be changed.",
    );
  }
  return record;
}

function buildWorldTransition(
  project: WorldTransitionProject,
  record: MockWorldTransition,
  buildEvidence: KnowledgeEvidenceBuilder,
): WorldTransition {
  const entity = project.entities.find((entry) => entry.id === record.affectedEntityId);
  if (!entity) {
    throw new IpcError("validation_error", "That entity no longer exists in this project.");
  }
  const event = project.events.find((entry) => entry.id === record.eventId);
  const frame = project.narrativeFrames.find((entry) => entry.id === record.frameId);
  const timeline = record.timelineId
    ? project.narrativeTimelines.find((entry) => entry.id === record.timelineId)
    : null;
  return {
    id: record.id,
    affectedEntityId: record.affectedEntityId,
    affectedEntityName: entity.name,
    affectedEntityKind: entity.kind as EntityKind,
    eventId: record.eventId,
    eventTitle: event?.title ?? "",
    frameId: record.frameId,
    frameLabel: frame?.label ?? "",
    timelineId: record.timelineId,
    timelineLabel: timeline?.label ?? null,
    priorState: record.priorState,
    newState: record.newState,
    timing: record.timing,
    consequenceCategory: record.consequenceCategory,
    directness: record.directness,
    basis: record.basis,
    certainty: record.certainty,
    validFrom: record.validFrom,
    validTo: record.validTo,
    reviewStatus: record.reviewStatus,
    reviewNote: record.reviewNote,
    reviewedAt: record.reviewedAt,
    archivedAt: record.archivedAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    evidence: record.evidence.map(buildEvidence),
  };
}

export function listMockWorldTransitions(
  project: WorldTransitionProject,
  entityId: string | null | undefined,
  eventId: string | null | undefined,
  buildEvidence: KnowledgeEvidenceBuilder,
): WorldTransition[] {
  const targetEntityId = entityId?.trim() || null;
  const targetEventId = eventId?.trim() || null;
  if (!targetEntityId && !targetEventId) {
    throw new IpcError(
      "validation_error",
      "Choose an entity or event to list world state transitions.",
    );
  }
  if (targetEntityId) findWorldEntity(project, targetEntityId);
  if (targetEventId) {
    const event = project.events.find((entry) => entry.id === targetEventId);
    if (!event) {
      throw new IpcError("validation_error", "That event no longer exists in this project.");
    }
  }
  return project.worldTransitions
    .filter(
      (entry) =>
        !entry.archivedAt &&
        (!targetEntityId || entry.affectedEntityId === targetEntityId) &&
        (!targetEventId || entry.eventId === targetEventId),
    )
    .sort((left, right) => {
      const leftDated = left.validFrom ? 0 : 1;
      const rightDated = right.validFrom ? 0 : 1;
      if (leftDated !== rightDated) return leftDated - rightDated;
      if (left.validFrom && right.validFrom) {
        const compared = left.validFrom.localeCompare(right.validFrom);
        if (compared !== 0) return compared;
      }
      const leftTiming = left.timing === "immediate" ? 0 : 1;
      const rightTiming = right.timing === "immediate" ? 0 : 1;
      if (leftTiming !== rightTiming) return leftTiming - rightTiming;
      const created = left.createdAt.localeCompare(right.createdAt);
      if (created !== 0) return created;
      return left.id.localeCompare(right.id);
    })
    .map((entry) => buildWorldTransition(project, entry, buildEvidence));
}

export function saveMockWorldTransition(
  project: WorldTransitionProject,
  input: SaveWorldTransitionInput,
  buildEvidence: KnowledgeEvidenceBuilder,
): WorldTransition {
  validateOptions(input);
  const priorState = validateState(input.priorState, "prior state");
  const newState = validateState(input.newState, "new state");
  const validFrom = optionalLabel(input.validFrom, "Valid from");
  const validTo = optionalLabel(input.validTo, "Valid to");
  const timelineId = input.timelineId?.trim() || null;
  const affectedEntityId = input.affectedEntityId.trim();
  const eventId = input.eventId.trim();
  const frameId = input.frameId.trim();
  validateTargets(project, affectedEntityId, eventId, frameId, timelineId);
  const timestamp = now();
  if (input.transitionId) {
    const record = ensureMutableTransition(project, input.transitionId);
    record.affectedEntityId = affectedEntityId;
    record.eventId = eventId;
    record.frameId = frameId;
    record.timelineId = timelineId;
    record.priorState = priorState;
    record.newState = newState;
    record.timing = input.timing;
    record.consequenceCategory = input.consequenceCategory;
    record.directness = input.directness;
    record.basis = input.basis;
    record.certainty = input.certainty;
    record.validFrom = validFrom;
    record.validTo = validTo;
    record.reviewStatus = "unreviewed";
    record.reviewNote = "";
    record.reviewedAt = null;
    record.updatedAt = timestamp;
    project.updatedAt = timestamp;
    return buildWorldTransition(project, record, buildEvidence);
  }
  const record: MockWorldTransition = {
    id: newId(),
    affectedEntityId,
    eventId,
    frameId,
    timelineId,
    priorState,
    newState,
    timing: input.timing,
    consequenceCategory: input.consequenceCategory,
    directness: input.directness,
    basis: input.basis,
    certainty: input.certainty,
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
  project.worldTransitions.push(record);
  project.updatedAt = timestamp;
  return buildWorldTransition(project, record, buildEvidence);
}

export function reviewMockWorldTransition(
  project: WorldTransitionProject,
  input: ReviewWorldTransitionInput,
  buildEvidence: KnowledgeEvidenceBuilder,
): WorldTransition {
  if (!REVIEW_STATUSES.includes(input.status)) {
    throw new IpcError("validation_error", "Choose a valid review state.");
  }
  const note = validateReviewNote(input.note);
  const record = ensureMutableTransition(project, input.transitionId);
  const timestamp = now();
  record.reviewStatus = input.status;
  record.reviewNote = note;
  record.reviewedAt = input.status === "unreviewed" ? null : timestamp;
  record.updatedAt = timestamp;
  project.updatedAt = timestamp;
  return buildWorldTransition(project, record, buildEvidence);
}

export function archiveMockWorldTransition(
  project: WorldTransitionProject,
  transitionId: string,
): null {
  const record = project.worldTransitions.find(
    (entry) => entry.id === transitionId && !entry.archivedAt,
  );
  if (!record) {
    throw new IpcError(
      "validation_error",
      "That world state transition no longer exists in this project.",
    );
  }
  record.archivedAt = now();
  record.updatedAt = record.archivedAt;
  project.updatedAt = record.updatedAt;
  return null;
}

export function linkMockWorldTransitionEvidence(
  project: WorldTransitionProject,
  input: LinkWorldTransitionEvidenceInput,
  buildEvidence: KnowledgeEvidenceBuilder,
): WorldTransition {
  const record = ensureMutableTransition(project, input.transitionId);
  const evidence = evidenceFromInput(project, input);
  if (record.evidence.some((entry) => sameEvidenceAnchor(entry, evidence))) {
    throw new IpcError(
      "validation_error",
      "That source passage is already attached to this world change.",
    );
  }
  record.evidence.push(evidence);
  record.updatedAt = evidence.createdAt;
  project.updatedAt = record.updatedAt;
  return buildWorldTransition(project, record, buildEvidence);
}

export function unlinkMockWorldTransitionEvidence(
  project: WorldTransitionProject,
  transitionId: string,
  evidenceId: string,
  buildEvidence: KnowledgeEvidenceBuilder,
): WorldTransition {
  const record = ensureMutableTransition(project, transitionId);
  if (!record.evidence.some((entry) => entry.id === evidenceId)) {
    throw new IpcError("validation_error", "That evidence is not linked to this world change.");
  }
  record.evidence = record.evidence.filter((entry) => entry.id !== evidenceId);
  record.updatedAt = now();
  project.updatedAt = record.updatedAt;
  return buildWorldTransition(project, record, buildEvidence);
}

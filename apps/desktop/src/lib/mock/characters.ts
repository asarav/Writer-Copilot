import type {
  CharacterProfile,
  CharacterState,
  CharacterStateKind,
  DocumentSummary,
  EntityEvidence,
  EntityKind,
  LinkCharacterProfileEvidenceInput,
  LinkCharacterStateEvidenceInput,
  RevisionSummary,
  SaveCharacterProfileInput,
  SaveCharacterStateInput,
} from "@writer-copilot/contracts";
import { EMPTY_DOCUMENT_JSON, nodeText, parseEditorDocument } from "@/lib/editor-content";
import { IpcError } from "@/lib/errors";

export interface MockCharacterEvidence {
  id: string;
  documentId: string;
  revisionId: string;
  blockIndex: number;
  charStart: number | null;
  charEnd: number | null;
  excerpt: string;
  excerptHash: string;
  createdAt: string;
}

export interface MockCharacterProfile {
  id: string;
  entityId: string;
  summary: string;
  temperament: string;
  valuesNotes: string;
  motivations: string;
  fears: string;
  strengths: string;
  weaknesses: string;
  behaviorPatterns: string;
  speechProfile: string;
  physicalExpression: string;
  socialBehavior: string;
  createdAt: string;
  updatedAt: string;
  evidence: MockCharacterEvidence[];
}

export interface MockCharacterState {
  id: string;
  characterEntityId: string;
  kind: CharacterStateKind;
  label: string;
  details: string;
  frameId: string;
  timelineId: string | null;
  eventId: string | null;
  timeLabel: string | null;
  validFrom: string | null;
  validTo: string | null;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  evidence: MockCharacterEvidence[];
}

export interface CharacterEntity {
  id: string;
  kind: EntityKind;
  name: string;
  status: "active" | "archived";
}

export interface CharacterProject {
  documents: DocumentSummary[];
  revisions: Record<string, RevisionSummary[]>;
  revisionContent: Record<string, string>;
  entities: CharacterEntity[];
  narrativeFrames: Array<{ id: string; label: string; archivedAt: string | null }>;
  narrativeTimelines: Array<{ id: string; label: string; archivedAt: string | null }>;
  events: Array<{ id: string; title: string; archivedAt: string | null }>;
  characterProfiles: MockCharacterProfile[];
  characterStates: MockCharacterState[];
  updatedAt: string;
}

export type CharacterEvidenceBuilder = (evidence: MockCharacterEvidence) => EntityEvidence;

const CHARACTER_STATE_KINDS: CharacterStateKind[] = [
  "emotional",
  "physical",
  "social",
  "goal",
  "belief",
  "other",
];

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

export function ensureCharacterEntity(
  project: CharacterProject,
  entityId: string,
): CharacterEntity {
  const entity = project.entities.find((entry) => entry.id === entityId);
  if (!entity) {
    throw new IpcError("validation_error", "That entity no longer exists in this project.");
  }
  if (entity.status !== "active") {
    throw new IpcError("validation_error", "Choose an active character.");
  }
  if (entity.kind !== "character") {
    throw new IpcError("validation_error", "Character profiles belong only to characters.");
  }
  return entity;
}

function characterLine(value: string | null | undefined, label: string): string {
  const text = value?.trim() ?? "";
  if ([...text].length > 4_000) {
    throw new IpcError("validation_error", `${label} must be 4000 characters or fewer.`);
  }
  if ([...text].some((character) => /\p{Cc}/u.test(character))) {
    throw new IpcError("validation_error", `${label} must not contain control characters.`);
  }
  return text;
}

function characterText(value: string | null | undefined, label: string): string {
  const text = value?.trim() ?? "";
  if ([...text].length > 20_000) {
    throw new IpcError("validation_error", `${label} must be 20000 characters or fewer.`);
  }
  if (
    [...text].some(
      (character) => /\p{Cc}/u.test(character) && character !== "\n" && character !== "\t",
    )
  ) {
    throw new IpcError("validation_error", `${label} must not contain control characters.`);
  }
  return text;
}

function characterStateLabel(value: string): string {
  const label = value.trim();
  if (!label) {
    throw new IpcError("validation_error", "Give the character state a label.");
  }
  if ([...label].length > 200) {
    throw new IpcError(
      "validation_error",
      "Character state labels must be 200 characters or fewer.",
    );
  }
  if ([...label].some((character) => /\p{Cc}/u.test(character))) {
    throw new IpcError(
      "validation_error",
      "The character state label must not contain control characters.",
    );
  }
  return label;
}

function optionalCharacterLabel(value: string | null | undefined, label: string): string | null {
  const text = value?.trim() ?? "";
  if (!text) return null;
  if ([...text].length > 200) {
    throw new IpcError("validation_error", `${label} must be 200 characters or fewer.`);
  }
  if ([...text].some((character) => /\p{Cc}/u.test(character))) {
    throw new IpcError("validation_error", `${label} must not contain control characters.`);
  }
  return text;
}

function validateCharacterStateTargets(
  project: CharacterProject,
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

function characterEvidenceFromInput(
  project: CharacterProject,
  input: {
    documentId: string;
    revisionId: string;
    blockIndex: number;
    charStart?: number | null;
    charEnd?: number | null;
  },
): MockCharacterEvidence {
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
    charStart: input.charStart ?? null,
    charEnd: input.charEnd ?? null,
    excerpt,
    excerptHash: hashContent(excerpt),
    createdAt: now(),
  };
}

function sameEvidenceAnchor(left: MockCharacterEvidence, right: MockCharacterEvidence): boolean {
  return (
    left.documentId === right.documentId &&
    left.revisionId === right.revisionId &&
    left.blockIndex === right.blockIndex &&
    left.charStart === right.charStart &&
    left.charEnd === right.charEnd
  );
}

export function buildMockCharacterProfile(
  project: CharacterProject,
  profile: MockCharacterProfile,
  buildEvidence: CharacterEvidenceBuilder,
): CharacterProfile {
  const entity = project.entities.find((entry) => entry.id === profile.entityId);
  if (!entity) {
    throw new IpcError("validation_error", "That entity no longer exists in this project.");
  }
  return {
    id: profile.id,
    entity: { id: entity.id, name: entity.name, kind: entity.kind },
    summary: profile.summary,
    temperament: profile.temperament,
    valuesNotes: profile.valuesNotes,
    motivations: profile.motivations,
    fears: profile.fears,
    strengths: profile.strengths,
    weaknesses: profile.weaknesses,
    behaviorPatterns: profile.behaviorPatterns,
    speechProfile: profile.speechProfile,
    physicalExpression: profile.physicalExpression,
    socialBehavior: profile.socialBehavior,
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
    evidence: profile.evidence.map(buildEvidence),
  };
}

export function buildMockCharacterState(
  project: CharacterProject,
  state: MockCharacterState,
  buildEvidence: CharacterEvidenceBuilder,
): CharacterState {
  const frame = project.narrativeFrames.find((entry) => entry.id === state.frameId);
  const timeline = state.timelineId
    ? project.narrativeTimelines.find((entry) => entry.id === state.timelineId)
    : undefined;
  const event = state.eventId
    ? project.events.find((entry) => entry.id === state.eventId)
    : undefined;
  return {
    id: state.id,
    characterEntityId: state.characterEntityId,
    kind: state.kind,
    label: state.label,
    details: state.details,
    frameId: state.frameId,
    frameLabel: frame?.label ?? "",
    timelineId: state.timelineId,
    timelineLabel: timeline?.label ?? null,
    eventId: state.eventId,
    eventTitle: event?.title ?? null,
    timeLabel: state.timeLabel,
    validFrom: state.validFrom,
    validTo: state.validTo,
    createdAt: state.createdAt,
    updatedAt: state.updatedAt,
    archivedAt: state.archivedAt,
    evidence: state.evidence.map(buildEvidence),
  };
}

export function getMockCharacterProfile(
  project: CharacterProject,
  entityId: string,
  buildEvidence: CharacterEvidenceBuilder,
): CharacterProfile | null {
  ensureCharacterEntity(project, entityId);
  const profile = project.characterProfiles.find((entry) => entry.entityId === entityId);
  return profile ? buildMockCharacterProfile(project, profile, buildEvidence) : null;
}

export function saveMockCharacterProfile(
  project: CharacterProject,
  input: SaveCharacterProfileInput,
  buildEvidence: CharacterEvidenceBuilder,
): CharacterProfile {
  ensureCharacterEntity(project, input.entityId);
  const fields = {
    summary: characterLine(input.summary, "The character summary"),
    temperament: characterText(input.temperament, "Temperament"),
    valuesNotes: characterText(input.valuesNotes, "Values notes"),
    motivations: characterText(input.motivations, "Motivations"),
    fears: characterText(input.fears, "Fears"),
    strengths: characterText(input.strengths, "Strengths"),
    weaknesses: characterText(input.weaknesses, "Weaknesses"),
    behaviorPatterns: characterText(input.behaviorPatterns, "Behavior patterns"),
    speechProfile: characterText(input.speechProfile, "Speech profile"),
    physicalExpression: characterText(input.physicalExpression, "Physical expression"),
    socialBehavior: characterText(input.socialBehavior, "Social behavior"),
  };
  const timestamp = now();
  let profile = project.characterProfiles.find((entry) => entry.entityId === input.entityId);
  if (profile) {
    Object.assign(profile, fields, { updatedAt: timestamp });
  } else {
    profile = {
      id: newId(),
      entityId: input.entityId,
      ...fields,
      createdAt: timestamp,
      updatedAt: timestamp,
      evidence: [],
    };
    project.characterProfiles.push(profile);
  }
  project.updatedAt = timestamp;
  return buildMockCharacterProfile(project, profile, buildEvidence);
}

export function linkMockCharacterProfileEvidence(
  project: CharacterProject,
  input: LinkCharacterProfileEvidenceInput,
  buildEvidence: CharacterEvidenceBuilder,
): CharacterProfile {
  const profile = project.characterProfiles.find((entry) => entry.id === input.profileId);
  if (!profile) {
    throw new IpcError(
      "validation_error",
      "That character profile no longer exists in this project.",
    );
  }
  const evidence = characterEvidenceFromInput(project, input);
  if (profile.evidence.some((entry) => sameEvidenceAnchor(entry, evidence))) {
    throw new IpcError(
      "validation_error",
      "That source passage is already attached to this character profile.",
    );
  }
  profile.evidence.push(evidence);
  profile.updatedAt = evidence.createdAt;
  project.updatedAt = profile.updatedAt;
  return buildMockCharacterProfile(project, profile, buildEvidence);
}

export function unlinkMockCharacterProfileEvidence(
  project: CharacterProject,
  profileId: string,
  evidenceId: string,
  buildEvidence: CharacterEvidenceBuilder,
): CharacterProfile {
  const profile = project.characterProfiles.find((entry) => entry.id === profileId);
  if (!profile) {
    throw new IpcError(
      "validation_error",
      "That character profile no longer exists in this project.",
    );
  }
  if (!profile.evidence.some((entry) => entry.id === evidenceId)) {
    throw new IpcError(
      "validation_error",
      "That evidence is not linked to this character profile.",
    );
  }
  profile.evidence = profile.evidence.filter((entry) => entry.id !== evidenceId);
  profile.updatedAt = now();
  project.updatedAt = profile.updatedAt;
  return buildMockCharacterProfile(project, profile, buildEvidence);
}

export function listMockCharacterStates(
  project: CharacterProject,
  entityId: string,
  buildEvidence: CharacterEvidenceBuilder,
): CharacterState[] {
  ensureCharacterEntity(project, entityId);
  return project.characterStates
    .filter((state) => state.characterEntityId === entityId && !state.archivedAt)
    .sort((left, right) => {
      const leftUndated = left.validFrom?.trim() ? 0 : 1;
      const rightUndated = right.validFrom?.trim() ? 0 : 1;
      if (leftUndated !== rightUndated) return leftUndated - rightUndated;
      const leftFrom = left.validFrom ?? "";
      const rightFrom = right.validFrom ?? "";
      if (leftFrom !== rightFrom) return leftFrom < rightFrom ? -1 : 1;
      if (left.createdAt !== right.createdAt) return left.createdAt < right.createdAt ? -1 : 1;
      if (left.id === right.id) return 0;
      return left.id < right.id ? -1 : 1;
    })
    .map((state) => buildMockCharacterState(project, state, buildEvidence));
}

export function saveMockCharacterState(
  project: CharacterProject,
  input: SaveCharacterStateInput,
  buildEvidence: CharacterEvidenceBuilder,
): CharacterState {
  ensureCharacterEntity(project, input.entityId);
  if (!CHARACTER_STATE_KINDS.includes(input.kind)) {
    throw new IpcError("validation_error", "Choose a valid character state kind.");
  }
  const frameId = input.frameId.trim();
  if (!frameId) {
    throw new IpcError("validation_error", "Choose an active narrative frame.");
  }
  const timelineId = input.timelineId?.trim() || null;
  const eventId = input.eventId?.trim() || null;
  const fields = {
    kind: input.kind,
    label: characterStateLabel(input.label),
    details: characterText(input.details, "Character state details"),
    frameId,
    timelineId,
    eventId,
    timeLabel: optionalCharacterLabel(input.timeLabel, "The time label"),
    validFrom: optionalCharacterLabel(input.validFrom, "The valid-from label"),
    validTo: optionalCharacterLabel(input.validTo, "The valid-to label"),
  };
  validateCharacterStateTargets(project, frameId, timelineId, eventId);
  const timestamp = now();
  if (input.stateId) {
    const state = project.characterStates.find((entry) => entry.id === input.stateId);
    if (!state || state.characterEntityId !== input.entityId) {
      throw new IpcError(
        "validation_error",
        "That character state no longer exists in this project.",
      );
    }
    if (state.archivedAt) {
      throw new IpcError("validation_error", "An archived character state cannot be edited.");
    }
    Object.assign(state, fields, { updatedAt: timestamp });
    project.updatedAt = timestamp;
    return buildMockCharacterState(project, state, buildEvidence);
  }
  const state: MockCharacterState = {
    id: newId(),
    characterEntityId: input.entityId,
    ...fields,
    createdAt: timestamp,
    updatedAt: timestamp,
    archivedAt: null,
    evidence: [],
  };
  project.characterStates.push(state);
  project.updatedAt = timestamp;
  return buildMockCharacterState(project, state, buildEvidence);
}

export function archiveMockCharacterState(project: CharacterProject, stateId: string): null {
  const state = project.characterStates.find((entry) => entry.id === stateId && !entry.archivedAt);
  if (!state) {
    throw new IpcError(
      "validation_error",
      "That character state no longer exists in this project.",
    );
  }
  state.archivedAt = now();
  state.updatedAt = state.archivedAt;
  project.updatedAt = state.updatedAt;
  return null;
}

export function linkMockCharacterStateEvidence(
  project: CharacterProject,
  input: LinkCharacterStateEvidenceInput,
  buildEvidence: CharacterEvidenceBuilder,
): CharacterState {
  const state = project.characterStates.find(
    (entry) => entry.id === input.stateId && !entry.archivedAt,
  );
  if (!state) {
    throw new IpcError(
      "validation_error",
      "That character state no longer exists in this project.",
    );
  }
  const evidence = characterEvidenceFromInput(project, input);
  if (state.evidence.some((entry) => sameEvidenceAnchor(entry, evidence))) {
    throw new IpcError(
      "validation_error",
      "That source passage is already attached to this character state.",
    );
  }
  state.evidence.push(evidence);
  state.updatedAt = evidence.createdAt;
  project.updatedAt = state.updatedAt;
  return buildMockCharacterState(project, state, buildEvidence);
}

export function unlinkMockCharacterStateEvidence(
  project: CharacterProject,
  stateId: string,
  evidenceId: string,
  buildEvidence: CharacterEvidenceBuilder,
): CharacterState {
  const state = project.characterStates.find((entry) => entry.id === stateId && !entry.archivedAt);
  if (!state) {
    throw new IpcError(
      "validation_error",
      "That character state no longer exists in this project.",
    );
  }
  if (!state.evidence.some((entry) => entry.id === evidenceId)) {
    throw new IpcError("validation_error", "That evidence is not linked to this character state.");
  }
  state.evidence = state.evidence.filter((entry) => entry.id !== evidenceId);
  state.updatedAt = now();
  project.updatedAt = state.updatedAt;
  return buildMockCharacterState(project, state, buildEvidence);
}

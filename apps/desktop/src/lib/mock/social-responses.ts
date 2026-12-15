import type {
  FactReviewStatus,
  LinkSocialResponseEvidenceInput,
  ReviewSocialResponseInput,
  SaveSocialResponseInput,
  SocialResponse,
  SocialResponseStance,
  WorldRuleCertainty,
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

export interface MockSocialResponse {
  id: string;
  eventId: string;
  frameId: string;
  timelineId: string | null;
  responderEntityId: string | null;
  responderLabel: string;
  parentEntityId: string | null;
  stance: SocialResponseStance;
  summary: string;
  affectedPopulation: string | null;
  incentives: string | null;
  informationAccess: string | null;
  validFrom: string | null;
  validTo: string | null;
  certainty: WorldRuleCertainty;
  reviewStatus: FactReviewStatus;
  reviewNote: string;
  reviewedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  evidence: MockCharacterEvidence[];
}

export interface SocialResponseProject {
  documents: Array<{ id: string }>;
  revisions: Record<string, Array<{ id: string }>>;
  revisionContent: Record<string, string>;
  entities: CharacterEntity[];
  narrativeFrames: Array<{ id: string; label: string; archivedAt: string | null }>;
  narrativeTimelines: Array<{ id: string; label: string; archivedAt: string | null }>;
  events: Array<{ id: string; title: string; archivedAt: string | null }>;
  socialResponses: MockSocialResponse[];
  updatedAt: string;
}

const STANCES: SocialResponseStance[] = [
  "supportive",
  "opposed",
  "cautious",
  "divided",
  "opportunistic",
  "neutral",
];
const CERTAINTIES: WorldRuleCertainty[] = [
  "certain",
  "likely",
  "possible",
  "speculative",
  "disputed",
];
const REVIEW_STATUSES: FactReviewStatus[] = [
  "unreviewed",
  "confirmed",
  "rejected",
  "deferred",
  "superseded",
];
const PARENT_KINDS = ["organization", "location", "group", "institution"];

function requiredText(value: string, label: string, max: number): string {
  const text = value.trim();
  if (!text) throw new IpcError("validation_error", `Enter ${label} before saving.`);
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

function optionalText(value: string | null | undefined, label: string, max: number): string | null {
  const text = value?.trim() ?? "";
  if (!text) return null;
  if ([...text].length > max) {
    throw new IpcError("validation_error", `${label} must be ${max} characters or fewer.`);
  }
  if ([...text].some((character) => /\p{Cc}/u.test(character))) {
    throw new IpcError("validation_error", `${label} must not contain control characters.`);
  }
  return text;
}

function activeEntity(project: SocialResponseProject, entityId: string): CharacterEntity {
  const entity = project.entities.find(
    (entry) => entry.id === entityId && entry.status === "active",
  );
  if (!entity) throw new IpcError("validation_error", "Choose an active entity from this project.");
  return entity;
}

function validateTargets(project: SocialResponseProject, input: SaveSocialResponseInput): void {
  if (!project.events.some((entry) => entry.id === input.eventId && !entry.archivedAt)) {
    throw new IpcError("validation_error", "Choose an active event.");
  }
  if (!project.narrativeFrames.some((entry) => entry.id === input.frameId && !entry.archivedAt)) {
    throw new IpcError("validation_error", "Choose an active narrative frame.");
  }
  if (
    input.timelineId &&
    !project.narrativeTimelines.some((entry) => entry.id === input.timelineId && !entry.archivedAt)
  ) {
    throw new IpcError("validation_error", "Choose an active narrative timeline.");
  }
  if (input.responderEntityId) activeEntity(project, input.responderEntityId);
  if (input.parentEntityId) {
    const parent = activeEntity(project, input.parentEntityId);
    if (!PARENT_KINDS.includes(parent.kind)) {
      throw new IpcError(
        "validation_error",
        "A response parent must be an organization, location, group, or institution.",
      );
    }
  }
}

function ensureMutableResponse(
  project: SocialResponseProject,
  responseId: string,
): MockSocialResponse {
  const response = project.socialResponses.find((entry) => entry.id === responseId);
  if (!response) {
    throw new IpcError(
      "validation_error",
      "That social response no longer exists in this project.",
    );
  }
  if (response.archivedAt) {
    throw new IpcError("validation_error", "An archived social response cannot be changed.");
  }
  if (response.reviewStatus === "superseded") {
    throw new IpcError("validation_error", "A superseded social response cannot be changed.");
  }
  return response;
}

function buildResponse(
  project: SocialResponseProject,
  response: MockSocialResponse,
  buildEvidence: KnowledgeEvidenceBuilder,
): SocialResponse {
  const entity = (id: string | null) => project.entities.find((entry) => entry.id === id);
  const event = project.events.find((entry) => entry.id === response.eventId);
  const frame = project.narrativeFrames.find((entry) => entry.id === response.frameId);
  const timeline = response.timelineId
    ? project.narrativeTimelines.find((entry) => entry.id === response.timelineId)
    : null;
  return {
    id: response.id,
    eventId: response.eventId,
    eventTitle: event?.title ?? "Unknown event",
    frameId: response.frameId,
    frameLabel: frame?.label ?? "Unknown frame",
    timelineId: response.timelineId,
    timelineLabel: timeline?.label ?? null,
    responderEntityId: response.responderEntityId,
    responderEntityName: entity(response.responderEntityId)?.name ?? null,
    responderLabel: response.responderLabel,
    parentEntityId: response.parentEntityId,
    parentEntityName: entity(response.parentEntityId)?.name ?? null,
    stance: response.stance,
    summary: response.summary,
    affectedPopulation: response.affectedPopulation,
    incentives: response.incentives,
    informationAccess: response.informationAccess,
    validFrom: response.validFrom,
    validTo: response.validTo,
    certainty: response.certainty,
    reviewStatus: response.reviewStatus,
    reviewNote: response.reviewNote,
    reviewedAt: response.reviewedAt,
    archivedAt: response.archivedAt,
    createdAt: response.createdAt,
    updatedAt: response.updatedAt,
    evidence: response.evidence.map((entry) => buildEvidence(entry)),
  };
}

export function listMockSocialResponses(
  project: SocialResponseProject,
  eventId: string | null | undefined,
  entityId: string | null | undefined,
  buildEvidence: KnowledgeEvidenceBuilder,
): SocialResponse[] {
  const targetEventId = eventId?.trim() || null;
  const targetEntityId = entityId?.trim() || null;
  if (!targetEventId && !targetEntityId) {
    throw new IpcError("validation_error", "Choose an event or entity to list social responses.");
  }
  if (targetEventId && !project.events.some((entry) => entry.id === targetEventId)) {
    throw new IpcError("validation_error", "That event no longer exists in this project.");
  }
  if (targetEntityId && !project.entities.some((entry) => entry.id === targetEntityId)) {
    throw new IpcError("validation_error", "That entity no longer exists in this project.");
  }
  return project.socialResponses
    .filter(
      (entry) =>
        !entry.archivedAt &&
        (!targetEventId || entry.eventId === targetEventId) &&
        (!targetEntityId ||
          entry.responderEntityId === targetEntityId ||
          entry.parentEntityId === targetEntityId),
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    .map((response) => buildResponse(project, response, buildEvidence));
}

export function saveMockSocialResponse(
  project: SocialResponseProject,
  input: SaveSocialResponseInput,
  buildEvidence: KnowledgeEvidenceBuilder,
): SocialResponse {
  const responderLabel = requiredText(input.responderLabel, "a responder label", 200);
  const summary = requiredText(input.summary, "a response summary", 4_000);
  if (!STANCES.includes(input.stance)) {
    throw new IpcError("validation_error", "Choose a valid stance.");
  }
  if (!CERTAINTIES.includes(input.certainty)) {
    throw new IpcError("validation_error", "Choose a valid certainty.");
  }
  const affectedPopulation = optionalText(input.affectedPopulation, "Affected population", 200);
  const incentives = optionalText(input.incentives, "Incentives", 1_000);
  const informationAccess = optionalText(input.informationAccess, "Information access", 1_000);
  const validFrom = optionalLabel(input.validFrom, "Valid from");
  const validTo = optionalLabel(input.validTo, "Valid to");
  const responderEntityId = input.responderEntityId?.trim() || null;
  const parentEntityId = input.parentEntityId?.trim() || null;
  const timelineId = input.timelineId?.trim() || null;
  if (input.responseId) ensureMutableResponse(project, input.responseId);
  validateTargets(project, { ...input, responderEntityId, parentEntityId, timelineId });
  const timestamp = now();
  const fields = {
    eventId: input.eventId,
    frameId: input.frameId,
    timelineId,
    responderEntityId,
    responderLabel,
    parentEntityId,
    stance: input.stance,
    summary,
    affectedPopulation,
    incentives,
    informationAccess,
    validFrom,
    validTo,
    certainty: input.certainty,
    updatedAt: timestamp,
  };
  if (input.responseId) {
    const response = project.socialResponses.find((entry) => entry.id === input.responseId)!;
    Object.assign(response, {
      ...fields,
      reviewStatus: "unreviewed" as FactReviewStatus,
      reviewNote: "",
      reviewedAt: null,
    });
    project.updatedAt = timestamp;
    return buildResponse(project, response, buildEvidence);
  }
  const response: MockSocialResponse = {
    id: newId(),
    ...fields,
    reviewStatus: "unreviewed",
    reviewNote: "",
    reviewedAt: null,
    archivedAt: null,
    createdAt: timestamp,
    evidence: [],
  };
  project.socialResponses.push(response);
  project.updatedAt = timestamp;
  return buildResponse(project, response, buildEvidence);
}

export function reviewMockSocialResponse(
  project: SocialResponseProject,
  input: ReviewSocialResponseInput,
  buildEvidence: KnowledgeEvidenceBuilder,
): SocialResponse {
  const response = ensureMutableResponse(project, input.responseId);
  if (!REVIEW_STATUSES.includes(input.status)) {
    throw new IpcError("validation_error", "Choose a valid review status.");
  }
  const note = validateReviewNote(input.note);
  const timestamp = now();
  response.reviewStatus = input.status;
  response.reviewNote = note;
  response.reviewedAt = input.status === "unreviewed" ? null : timestamp;
  response.updatedAt = timestamp;
  project.updatedAt = timestamp;
  return buildResponse(project, response, buildEvidence);
}

export function archiveMockSocialResponse(
  project: SocialResponseProject,
  responseId: string,
): void {
  const response = project.socialResponses.find((entry) => entry.id === responseId);
  if (!response) {
    throw new IpcError(
      "validation_error",
      "That social response no longer exists in this project.",
    );
  }
  if (response.archivedAt) {
    throw new IpcError("validation_error", "That social response is already archived.");
  }
  const timestamp = now();
  response.archivedAt = timestamp;
  response.updatedAt = timestamp;
  project.updatedAt = timestamp;
}

export function linkMockSocialResponseEvidence(
  project: SocialResponseProject,
  input: LinkSocialResponseEvidenceInput,
  buildEvidence: KnowledgeEvidenceBuilder,
): SocialResponse {
  const response = ensureMutableResponse(project, input.responseId);
  const evidence = evidenceFromInput(project, input);
  if (response.evidence.some((entry) => sameEvidenceAnchor(entry, evidence))) {
    throw new IpcError(
      "validation_error",
      "That source passage is already attached to this social response.",
    );
  }
  response.evidence.push(evidence);
  response.updatedAt = evidence.createdAt;
  project.updatedAt = evidence.createdAt;
  return buildResponse(project, response, buildEvidence);
}

export function unlinkMockSocialResponseEvidence(
  project: SocialResponseProject,
  responseId: string,
  evidenceId: string,
  buildEvidence: KnowledgeEvidenceBuilder,
): SocialResponse {
  const response = ensureMutableResponse(project, responseId);
  if (!response.evidence.some((entry) => entry.id === evidenceId)) {
    throw new IpcError("validation_error", "That evidence is not linked to this social response.");
  }
  response.evidence = response.evidence.filter((entry) => entry.id !== evidenceId);
  response.updatedAt = now();
  project.updatedAt = response.updatedAt;
  return buildResponse(project, response, buildEvidence);
}

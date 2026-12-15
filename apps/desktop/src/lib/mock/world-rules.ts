import type {
  FactReviewStatus,
  LinkWorldRuleEvidenceInput,
  ReviewWorldRuleInput,
  SaveWorldRuleExceptionInput,
  SaveWorldRuleInput,
  SaveWorldRuleInterpretationInput,
  WorldRule,
  WorldRuleCertainty,
  WorldRuleException,
  WorldRuleInterpretation,
  WorldRuleKind,
  WorldRuleScope,
  WorldRuleSuggestion,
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
import type { MockWorldTransition } from "@/lib/mock/world-transitions";

export interface MockWorldRuleException {
  id: string;
  ruleId: string;
  description: string;
  scopeEntityId: string | null;
  eventId: string | null;
  validFrom: string | null;
  validTo: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MockWorldRuleInterpretation {
  id: string;
  ruleId: string;
  label: string;
  interpretation: string;
  sourceEntityId: string | null;
  certainty: WorldRuleCertainty;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MockWorldRule {
  id: string;
  title: string;
  statement: string;
  kind: WorldRuleKind;
  scope: WorldRuleScope;
  scopeEntityId: string | null;
  scopeCustomText: string | null;
  frameId: string;
  timelineId: string | null;
  validFrom: string | null;
  validTo: string | null;
  certainty: WorldRuleCertainty;
  reviewStatus: FactReviewStatus;
  reviewNote: string;
  reviewedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  exceptions: MockWorldRuleException[];
  interpretations: MockWorldRuleInterpretation[];
  evidence: MockCharacterEvidence[];
}

export interface WorldRuleProject {
  documents: Array<{ id: string }>;
  revisions: Record<string, Array<{ id: string }>>;
  revisionContent: Record<string, string>;
  entities: CharacterEntity[];
  narrativeFrames: Array<{ id: string; label: string; archivedAt: string | null }>;
  narrativeTimelines: Array<{ id: string; label: string; archivedAt: string | null }>;
  events: Array<{ id: string; title: string; archivedAt: string | null }>;
  worldTransitions: MockWorldTransition[];
  worldRules: MockWorldRule[];
  updatedAt: string;
}

const KINDS: WorldRuleKind[] = [
  "physical",
  "magical",
  "supernatural",
  "technological",
  "legal",
  "social",
  "cultural",
  "economic",
  "religious",
  "other",
];
const SCOPES: WorldRuleScope[] = ["global", "entity", "custom"];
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

function ensureActiveEntity(project: WorldRuleProject, entityId: string): CharacterEntity {
  const entity = project.entities.find(
    (entry) => entry.id === entityId && entry.status === "active",
  );
  if (!entity) throw new IpcError("validation_error", "Choose an active entity from this project.");
  return entity;
}

function ensureOptionalActiveEntity(
  project: WorldRuleProject,
  entityId: string | null | undefined,
): string | null {
  const id = entityId?.trim() || null;
  if (!id) return null;
  ensureActiveEntity(project, id);
  return id;
}

function ensureFrame(project: WorldRuleProject, frameId: string): void {
  if (!project.narrativeFrames.some((entry) => entry.id === frameId && !entry.archivedAt)) {
    throw new IpcError("validation_error", "Choose an active narrative frame.");
  }
}

function ensureTimeline(project: WorldRuleProject, timelineId: string | null): void {
  if (
    timelineId &&
    !project.narrativeTimelines.some((entry) => entry.id === timelineId && !entry.archivedAt)
  ) {
    throw new IpcError("validation_error", "Choose an active narrative timeline.");
  }
}

function ensureEvent(project: WorldRuleProject, eventId: string): void {
  if (!project.events.some((entry) => entry.id === eventId && !entry.archivedAt)) {
    throw new IpcError("validation_error", "Choose an active event.");
  }
}

function validateEnums(input: SaveWorldRuleInput): void {
  if (!KINDS.includes(input.kind))
    throw new IpcError("validation_error", "Choose a valid rule kind.");
  if (!SCOPES.includes(input.scope))
    throw new IpcError("validation_error", "Choose a valid rule scope.");
  if (!CERTAINTIES.includes(input.certainty)) {
    throw new IpcError("validation_error", "Choose a valid certainty.");
  }
}

function ensureMutableRule(project: WorldRuleProject, ruleId: string): MockWorldRule {
  const rule = project.worldRules.find((entry) => entry.id === ruleId);
  if (!rule)
    throw new IpcError("validation_error", "That world rule no longer exists in this project.");
  if (rule.archivedAt)
    throw new IpcError("validation_error", "An archived world rule cannot be changed.");
  if (rule.reviewStatus === "superseded") {
    throw new IpcError("validation_error", "A superseded world rule cannot be changed.");
  }
  return rule;
}

function resetParentReview(rule: MockWorldRule, timestamp: string): void {
  rule.reviewStatus = "unreviewed";
  rule.reviewNote = "";
  rule.reviewedAt = null;
  rule.updatedAt = timestamp;
}

function validOverlap(
  leftFrom: string | null,
  leftTo: string | null,
  rightFrom: string | null,
  rightTo: string | null,
): boolean {
  if (leftFrom && rightTo && leftFrom > rightTo) return false;
  if (leftTo && rightFrom && leftTo < rightFrom) return false;
  return true;
}

function buildRule(
  project: WorldRuleProject,
  rule: MockWorldRule,
  buildEvidence: KnowledgeEvidenceBuilder,
): WorldRule {
  const entity = (id: string | null) => project.entities.find((entry) => entry.id === id);
  const frame = project.narrativeFrames.find((entry) => entry.id === rule.frameId);
  const timeline = rule.timelineId
    ? project.narrativeTimelines.find((entry) => entry.id === rule.timelineId)
    : null;
  return {
    id: rule.id,
    title: rule.title,
    statement: rule.statement,
    kind: rule.kind,
    scope: rule.scope,
    scopeEntityId: rule.scopeEntityId,
    scopeEntityName: entity(rule.scopeEntityId)?.name ?? null,
    scopeCustomText: rule.scopeCustomText,
    frameId: rule.frameId,
    frameLabel: frame?.label ?? "Unknown frame",
    timelineId: rule.timelineId,
    timelineLabel: timeline?.label ?? null,
    validFrom: rule.validFrom,
    validTo: rule.validTo,
    certainty: rule.certainty,
    reviewStatus: rule.reviewStatus,
    reviewNote: rule.reviewNote,
    reviewedAt: rule.reviewedAt,
    archivedAt: rule.archivedAt,
    createdAt: rule.createdAt,
    updatedAt: rule.updatedAt,
    exceptions: rule.exceptions
      .filter((entry) => !entry.archivedAt)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
      .map((entry): WorldRuleException => ({
        ...entry,
        scopeEntityName: entity(entry.scopeEntityId)?.name ?? null,
        eventTitle: project.events.find((event) => event.id === entry.eventId)?.title ?? null,
      })),
    interpretations: rule.interpretations
      .filter((entry) => !entry.archivedAt)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
      .map((entry): WorldRuleInterpretation => ({
        ...entry,
        sourceEntityName: entity(entry.sourceEntityId)?.name ?? null,
      })),
    evidence: rule.evidence.map((entry) => buildEvidence(entry)),
  };
}

export function listMockWorldRules(
  project: WorldRuleProject,
  buildEvidence: KnowledgeEvidenceBuilder,
): WorldRule[] {
  return project.worldRules
    .filter((entry) => !entry.archivedAt)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    .map((rule) => buildRule(project, rule, buildEvidence));
}

export function saveMockWorldRule(
  project: WorldRuleProject,
  input: SaveWorldRuleInput,
  buildEvidence: KnowledgeEvidenceBuilder,
): WorldRule {
  validateEnums(input);
  const title = requiredText(input.title, "a rule title", 200);
  const statement = requiredText(input.statement, "a rule statement", 4_000);
  const scopeEntityId = input.scopeEntityId?.trim() || null;
  const scopeCustomText = input.scopeCustomText?.trim() || null;
  if (input.scope === "global" && (scopeEntityId || scopeCustomText)) {
    throw new IpcError(
      "validation_error",
      "A global rule has no scope entity or custom scope text.",
    );
  }
  if (input.scope === "entity") {
    if (!scopeEntityId)
      throw new IpcError("validation_error", "Choose an entity for an entity-scoped rule.");
    ensureActiveEntity(project, scopeEntityId);
    if (scopeCustomText)
      throw new IpcError("validation_error", "An entity-scoped rule has no custom scope text.");
  }
  if (input.scope === "custom") {
    if (!scopeCustomText)
      throw new IpcError("validation_error", "Enter custom scope text for a custom rule.");
    if ([...scopeCustomText].length > 200) {
      throw new IpcError("validation_error", "Custom scope text must be 200 characters or fewer.");
    }
    if ([...scopeCustomText].some((character) => /\p{Cc}/u.test(character))) {
      throw new IpcError(
        "validation_error",
        "Custom scope text must not contain control characters.",
      );
    }
    if (scopeEntityId)
      throw new IpcError("validation_error", "A custom-scoped rule has no scope entity.");
  }
  const frameId = input.frameId.trim();
  ensureFrame(project, frameId);
  const timelineId = input.timelineId?.trim() || null;
  ensureTimeline(project, timelineId);
  const validFrom = optionalLabel(input.validFrom, "Valid from");
  const validTo = optionalLabel(input.validTo, "Valid to");
  const timestamp = now();
  if (input.ruleId) {
    const rule = ensureMutableRule(project, input.ruleId);
    Object.assign(rule, {
      title,
      statement,
      kind: input.kind,
      scope: input.scope,
      scopeEntityId,
      scopeCustomText,
      frameId,
      timelineId,
      validFrom,
      validTo,
      certainty: input.certainty,
      reviewStatus: "unreviewed" as FactReviewStatus,
      reviewNote: "",
      reviewedAt: null,
      updatedAt: timestamp,
    });
    project.updatedAt = timestamp;
    return buildRule(project, rule, buildEvidence);
  }
  const rule: MockWorldRule = {
    id: newId(),
    title,
    statement,
    kind: input.kind,
    scope: input.scope,
    scopeEntityId,
    scopeCustomText,
    frameId,
    timelineId,
    validFrom,
    validTo,
    certainty: input.certainty,
    reviewStatus: "unreviewed",
    reviewNote: "",
    reviewedAt: null,
    archivedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    exceptions: [],
    interpretations: [],
    evidence: [],
  };
  project.worldRules.push(rule);
  project.updatedAt = timestamp;
  return buildRule(project, rule, buildEvidence);
}

export function reviewMockWorldRule(
  project: WorldRuleProject,
  input: ReviewWorldRuleInput,
  buildEvidence: KnowledgeEvidenceBuilder,
): WorldRule {
  const rule = ensureMutableRule(project, input.ruleId);
  if (!REVIEW_STATUSES.includes(input.status)) {
    throw new IpcError("validation_error", "Choose a valid review status.");
  }
  if (rule.reviewStatus === "superseded") {
    throw new IpcError("validation_error", "A superseded world rule cannot be changed.");
  }
  const note = validateReviewNote(input.note);
  const timestamp = now();
  rule.reviewStatus = input.status;
  rule.reviewNote = note;
  rule.reviewedAt = input.status === "unreviewed" ? null : timestamp;
  rule.updatedAt = timestamp;
  project.updatedAt = timestamp;
  return buildRule(project, rule, buildEvidence);
}

export function archiveMockWorldRule(project: WorldRuleProject, ruleId: string): void {
  const rule = project.worldRules.find((entry) => entry.id === ruleId);
  if (!rule)
    throw new IpcError("validation_error", "That world rule no longer exists in this project.");
  if (rule.archivedAt)
    throw new IpcError("validation_error", "That world rule is already archived.");
  const timestamp = now();
  rule.archivedAt = timestamp;
  rule.updatedAt = timestamp;
  project.updatedAt = timestamp;
}

export function saveMockWorldRuleException(
  project: WorldRuleProject,
  input: SaveWorldRuleExceptionInput,
  buildEvidence: KnowledgeEvidenceBuilder,
): WorldRule {
  const rule = ensureMutableRule(project, input.ruleId);
  const description = requiredText(input.description, "an exception description", 4_000);
  const scopeEntityId = ensureOptionalActiveEntity(project, input.scopeEntityId);
  const eventId = input.eventId?.trim() || null;
  if (eventId) ensureEvent(project, eventId);
  const validFrom = optionalLabel(input.validFrom, "Valid from");
  const validTo = optionalLabel(input.validTo, "Valid to");
  const timestamp = now();
  if (input.exceptionId) {
    const existing = rule.exceptions.find((entry) => entry.id === input.exceptionId);
    if (!existing) throw new IpcError("validation_error", "That rule exception no longer exists.");
    if (existing.archivedAt)
      throw new IpcError("validation_error", "An archived rule exception cannot be changed.");
    Object.assign(existing, {
      description,
      scopeEntityId,
      eventId,
      validFrom,
      validTo,
      updatedAt: timestamp,
    });
  } else {
    rule.exceptions.push({
      id: newId(),
      ruleId: rule.id,
      description,
      scopeEntityId,
      eventId,
      validFrom,
      validTo,
      archivedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }
  resetParentReview(rule, timestamp);
  project.updatedAt = timestamp;
  return buildRule(project, rule, buildEvidence);
}

export function archiveMockWorldRuleException(
  project: WorldRuleProject,
  exceptionId: string,
  buildEvidence: KnowledgeEvidenceBuilder,
): WorldRule {
  const rule = project.worldRules.find((entry) =>
    entry.exceptions.some((exception) => exception.id === exceptionId),
  );
  if (!rule) throw new IpcError("validation_error", "That rule exception no longer exists.");
  if (rule.archivedAt || rule.reviewStatus === "superseded") {
    throw new IpcError("validation_error", "This world rule is locked and cannot be changed.");
  }
  const exception = rule.exceptions.find((entry) => entry.id === exceptionId)!;
  if (exception.archivedAt)
    throw new IpcError("validation_error", "That rule exception is already archived.");
  const timestamp = now();
  exception.archivedAt = timestamp;
  exception.updatedAt = timestamp;
  resetParentReview(rule, timestamp);
  project.updatedAt = timestamp;
  return buildRule(project, rule, buildEvidence);
}

export function saveMockWorldRuleInterpretation(
  project: WorldRuleProject,
  input: SaveWorldRuleInterpretationInput,
  buildEvidence: KnowledgeEvidenceBuilder,
): WorldRule {
  const rule = ensureMutableRule(project, input.ruleId);
  const label = requiredText(input.label, "an interpretation label", 200);
  const interpretation = requiredText(input.interpretation, "an interpretation", 4_000);
  if (!CERTAINTIES.includes(input.certainty)) {
    throw new IpcError("validation_error", "Choose a valid certainty.");
  }
  const sourceEntityId = ensureOptionalActiveEntity(project, input.sourceEntityId);
  const timestamp = now();
  if (input.interpretationId) {
    const existing = rule.interpretations.find((entry) => entry.id === input.interpretationId);
    if (!existing) throw new IpcError("validation_error", "That interpretation no longer exists.");
    if (existing.archivedAt) {
      throw new IpcError("validation_error", "An archived interpretation cannot be changed.");
    }
    Object.assign(existing, {
      label,
      interpretation,
      sourceEntityId,
      certainty: input.certainty,
      updatedAt: timestamp,
    });
  } else {
    rule.interpretations.push({
      id: newId(),
      ruleId: rule.id,
      label,
      interpretation,
      sourceEntityId,
      certainty: input.certainty,
      archivedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }
  resetParentReview(rule, timestamp);
  project.updatedAt = timestamp;
  return buildRule(project, rule, buildEvidence);
}

export function archiveMockWorldRuleInterpretation(
  project: WorldRuleProject,
  interpretationId: string,
  buildEvidence: KnowledgeEvidenceBuilder,
): WorldRule {
  const rule = project.worldRules.find((entry) =>
    entry.interpretations.some((interpretation) => interpretation.id === interpretationId),
  );
  if (!rule) throw new IpcError("validation_error", "That interpretation no longer exists.");
  if (rule.archivedAt || rule.reviewStatus === "superseded") {
    throw new IpcError("validation_error", "This world rule is locked and cannot be changed.");
  }
  const interpretation = rule.interpretations.find((entry) => entry.id === interpretationId)!;
  if (interpretation.archivedAt) {
    throw new IpcError("validation_error", "That interpretation is already archived.");
  }
  const timestamp = now();
  interpretation.archivedAt = timestamp;
  interpretation.updatedAt = timestamp;
  resetParentReview(rule, timestamp);
  project.updatedAt = timestamp;
  return buildRule(project, rule, buildEvidence);
}

export function linkMockWorldRuleEvidence(
  project: WorldRuleProject,
  input: LinkWorldRuleEvidenceInput,
  buildEvidence: KnowledgeEvidenceBuilder,
): WorldRule {
  const rule = ensureMutableRule(project, input.ruleId);
  const evidence = evidenceFromInput(project, input);
  if (rule.evidence.some((entry) => sameEvidenceAnchor(entry, evidence))) {
    throw new IpcError("validation_error", "That source passage is already attached to this rule.");
  }
  rule.evidence.push(evidence);
  rule.updatedAt = evidence.createdAt;
  project.updatedAt = evidence.createdAt;
  return buildRule(project, rule, buildEvidence);
}

export function unlinkMockWorldRuleEvidence(
  project: WorldRuleProject,
  ruleId: string,
  evidenceId: string,
  buildEvidence: KnowledgeEvidenceBuilder,
): WorldRule {
  const rule = ensureMutableRule(project, ruleId);
  if (!rule.evidence.some((entry) => entry.id === evidenceId)) {
    throw new IpcError("validation_error", "That evidence is not linked to this rule.");
  }
  rule.evidence = rule.evidence.filter((entry) => entry.id !== evidenceId);
  rule.updatedAt = now();
  project.updatedAt = rule.updatedAt;
  return buildRule(project, rule, buildEvidence);
}

export function listMockWorldRuleSuggestions(
  project: WorldRuleProject,
  entityId: string | null | undefined,
  eventId: string | null | undefined,
): WorldRuleSuggestion[] {
  const targetEntityId = entityId?.trim() || null;
  const targetEventId = eventId?.trim() || null;
  if (!targetEntityId && !targetEventId) {
    throw new IpcError("validation_error", "Choose an entity or event to list rule suggestions.");
  }
  if (targetEntityId && !project.entities.some((entry) => entry.id === targetEntityId)) {
    throw new IpcError("validation_error", "That entity no longer exists in this project.");
  }
  if (targetEventId && !project.events.some((entry) => entry.id === targetEventId)) {
    throw new IpcError("validation_error", "That event no longer exists in this project.");
  }
  const activeRules = project.worldRules.filter(
    (rule) => !rule.archivedAt && rule.reviewStatus !== "rejected",
  );
  const transitions = project.worldTransitions.filter(
    (transition) =>
      !transition.archivedAt &&
      transition.basis === "deterministic" &&
      transition.reviewStatus !== "rejected" &&
      transition.reviewStatus !== "superseded" &&
      (!targetEntityId || transition.affectedEntityId === targetEntityId) &&
      (!targetEventId || transition.eventId === targetEventId),
  );
  const suggestions: WorldRuleSuggestion[] = [];
  for (const transition of transitions) {
    const matching = activeRules.filter(
      (rule) =>
        rule.frameId === transition.frameId &&
        (!rule.timelineId || rule.timelineId === transition.timelineId) &&
        validOverlap(rule.validFrom, rule.validTo, transition.validFrom, transition.validTo) &&
        (rule.scope === "global" ||
          (rule.scope === "entity" && rule.scopeEntityId === transition.affectedEntityId) ||
          rule.scope === "custom"),
    );
    if (matching.length === 0) {
      suggestions.push({
        transitionId: transition.id,
        kind: "no_matching_rule",
        message: "No active world rule matches this change.",
        ruleId: null,
        ruleTitle: null,
      });
      continue;
    }
    const exceptionRule = matching.find((rule) =>
      rule.exceptions.some(
        (exception) =>
          !exception.archivedAt &&
          (!exception.scopeEntityId || exception.scopeEntityId === transition.affectedEntityId) &&
          (!exception.eventId || exception.eventId === transition.eventId) &&
          validOverlap(
            exception.validFrom,
            exception.validTo,
            transition.validFrom,
            transition.validTo,
          ),
      ),
    );
    if (exceptionRule) {
      suggestions.push({
        transitionId: transition.id,
        kind: "possible_exception",
        message: `Possible exception: ${exceptionRule.title} has an active exception for this change.`,
        ruleId: exceptionRule.id,
        ruleTitle: exceptionRule.title,
      });
    }
  }
  return suggestions;
}

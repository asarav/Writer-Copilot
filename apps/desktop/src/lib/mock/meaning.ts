import type {
  ArchivedDocumentSummary,
  FactReviewStatus,
  LinkMeaningRecordEvidenceInput,
  MeaningRecord,
  MeaningRecordKind,
  MeaningTarget,
  MeaningTargetKind,
  ReviewMeaningRecordInput,
  SaveMeaningRecordInput,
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
import type { MockCharacterEvidence } from "@/lib/mock/characters";
import type { KnowledgeEvidenceBuilder } from "@/lib/mock/knowledge";

export interface MockMeaningTarget {
  kind: MeaningTargetKind;
  id: string;
}

export interface MockMeaningRecord {
  id: string;
  kind: MeaningRecordKind;
  title: string;
  statement: string;
  labels: string[];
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
  targets: MockMeaningTarget[];
  evidence: MockCharacterEvidence[];
}

export interface MeaningProject {
  documents: Array<{ id: string; title: string }>;
  archived: ArchivedDocumentSummary[];
  revisions: Record<string, Array<{ id: string }>>;
  revisionContent: Record<string, string>;
  narrativeFrames: Array<{ id: string; label: string; archivedAt: string | null }>;
  narrativeTimelines: Array<{ id: string; label: string; archivedAt: string | null }>;
  scenes: Array<{ id: string; title: string; archivedAt: string | null }>;
  events: Array<{ id: string; title: string; archivedAt: string | null }>;
  meaningRecords: MockMeaningRecord[];
  updatedAt: string;
}

const KINDS: MeaningRecordKind[] = [
  "theme",
  "motif",
  "thematicStatement",
  "tonalIntent",
  "emotionalBeat",
];
const TARGET_KINDS: MeaningTargetKind[] = ["document", "scene", "event"];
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
const MAX_LABELS = 20;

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

function validateLabels(labels: string[]): string[] {
  if (labels.length > MAX_LABELS) {
    throw new IpcError("validation_error", `Use ${MAX_LABELS} labels or fewer.`);
  }
  const seen = new Set<string>();
  return labels.map((raw) => {
    const label = requiredText(raw, "label", 200);
    const key = label.toLowerCase();
    if (seen.has(key)) {
      throw new IpcError("validation_error", "Each label must be unique.");
    }
    seen.add(key);
    return label;
  });
}

function validateContext(project: MeaningProject, input: SaveMeaningRecordInput): void {
  if (!project.narrativeFrames.some((frame) => frame.id === input.frameId && !frame.archivedAt)) {
    throw new IpcError("validation_error", "Choose an active narrative frame.");
  }
  if (
    input.timelineId &&
    !project.narrativeTimelines.some(
      (timeline) => timeline.id === input.timelineId && !timeline.archivedAt,
    )
  ) {
    throw new IpcError("validation_error", "Choose an active narrative timeline.");
  }
  const seen = new Set<string>();
  for (const target of input.targets) {
    if (!TARGET_KINDS.includes(target.kind)) {
      throw new IpcError("validation_error", "Choose a valid target kind.");
    }
    const targetId = target.id.trim();
    if (!targetId) {
      throw new IpcError("validation_error", "Choose a target before saving.");
    }
    const key = `${target.kind}:${targetId}`;
    if (seen.has(key)) {
      throw new IpcError("validation_error", "Each target can be linked only once.");
    }
    seen.add(key);
    const active =
      target.kind === "document"
        ? project.documents.some((document) => document.id === targetId)
        : target.kind === "scene"
          ? project.scenes.some((scene) => scene.id === targetId && !scene.archivedAt)
          : project.events.some((event) => event.id === targetId && !event.archivedAt);
    if (!active) {
      const label =
        target.kind === "document"
          ? "active chapter"
          : target.kind === "scene"
            ? "active scene"
            : "active event";
      throw new IpcError("validation_error", `Choose an ${label}.`);
    }
  }
}

function mutableRecord(project: MeaningProject, meaningRecordId: string): MockMeaningRecord {
  const record = project.meaningRecords.find((entry) => entry.id === meaningRecordId);
  if (!record) {
    throw new IpcError("validation_error", "That meaning record no longer exists in this project.");
  }
  if (record.archivedAt) {
    throw new IpcError("validation_error", "An archived meaning record cannot be changed.");
  }
  if (record.reviewStatus === "superseded") {
    throw new IpcError("validation_error", "A superseded meaning record cannot be changed.");
  }
  return record;
}

function resolveTargets(project: MeaningProject, record: MockMeaningRecord): MeaningTarget[] {
  return record.targets
    .map((target): MeaningTarget => {
      if (target.kind === "document") {
        const active = project.documents.find((document) => document.id === target.id);
        if (active)
          return { kind: target.kind, id: target.id, title: active.title, archived: false };
        const archived = project.archived.find((entry) => entry.document.id === target.id);
        return {
          kind: target.kind,
          id: target.id,
          title: archived?.document.title ?? target.id,
          archived: Boolean(archived),
        };
      }
      if (target.kind === "scene") {
        const scene = project.scenes.find((entry) => entry.id === target.id);
        return {
          kind: target.kind,
          id: target.id,
          title: scene?.title ?? target.id,
          archived: scene ? Boolean(scene.archivedAt) : true,
        };
      }
      const event = project.events.find((entry) => entry.id === target.id);
      return {
        kind: target.kind,
        id: target.id,
        title: event?.title ?? target.id,
        archived: event ? Boolean(event.archivedAt) : true,
      };
    })
    .sort(
      (left, right) =>
        left.kind.localeCompare(right.kind) ||
        left.title.localeCompare(right.title, undefined, { sensitivity: "base" }) ||
        left.id.localeCompare(right.id),
    );
}

function buildRecord(
  project: MeaningProject,
  record: MockMeaningRecord,
  buildEvidence: KnowledgeEvidenceBuilder,
): MeaningRecord {
  const frame = project.narrativeFrames.find((entry) => entry.id === record.frameId);
  const timeline = record.timelineId
    ? project.narrativeTimelines.find((entry) => entry.id === record.timelineId)
    : undefined;
  return {
    id: record.id,
    kind: record.kind,
    title: record.title,
    statement: record.statement,
    labels: [...record.labels],
    frameId: record.frameId,
    frameLabel: frame?.label ?? "",
    timelineId: record.timelineId,
    timelineLabel: timeline?.label ?? null,
    validFrom: record.validFrom,
    validTo: record.validTo,
    certainty: record.certainty,
    reviewStatus: record.reviewStatus,
    reviewNote: record.reviewNote,
    reviewedAt: record.reviewedAt,
    archivedAt: record.archivedAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    targets: resolveTargets(project, record),
    evidence: record.evidence.map(buildEvidence),
  };
}

function sortRecords(project: MeaningProject, records: MockMeaningRecord[]): MockMeaningRecord[] {
  const frameLabel = (id: string) =>
    project.narrativeFrames.find((frame) => frame.id === id)?.label ?? "";
  const timelineLabel = (id: string | null) =>
    id ? (project.narrativeTimelines.find((timeline) => timeline.id === id)?.label ?? "") : "";
  return [...records].sort((left, right) => {
    const leftUndated = left.validFrom?.trim() ? 0 : 1;
    const rightUndated = right.validFrom?.trim() ? 0 : 1;
    if (leftUndated !== rightUndated) return leftUndated - rightUndated;
    const leftFrom = left.validFrom ?? "";
    const rightFrom = right.validFrom ?? "";
    if (leftFrom !== rightFrom) return leftFrom < rightFrom ? -1 : 1;
    const leftFrame = frameLabel(left.frameId);
    const rightFrame = frameLabel(right.frameId);
    if (leftFrame !== rightFrame) return leftFrame < rightFrame ? -1 : 1;
    const leftTimeline = timelineLabel(left.timelineId);
    const rightTimeline = timelineLabel(right.timelineId);
    if (leftTimeline !== rightTimeline) return leftTimeline < rightTimeline ? -1 : 1;
    const titleOrder = left.title.localeCompare(right.title, undefined, { sensitivity: "base" });
    if (titleOrder !== 0) return titleOrder;
    if (left.createdAt !== right.createdAt) return left.createdAt < right.createdAt ? -1 : 1;
    return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
  });
}

export function listMockMeaningRecords(
  project: MeaningProject,
  buildEvidence: KnowledgeEvidenceBuilder,
): MeaningRecord[] {
  return sortRecords(
    project,
    project.meaningRecords.filter((record) => !record.archivedAt),
  ).map((record) => buildRecord(project, record, buildEvidence));
}

export function saveMockMeaningRecord(
  project: MeaningProject,
  input: SaveMeaningRecordInput,
  buildEvidence: KnowledgeEvidenceBuilder,
): MeaningRecord {
  if (!KINDS.includes(input.kind)) {
    throw new IpcError("validation_error", "Choose a valid meaning kind.");
  }
  if (!CERTAINTIES.includes(input.certainty)) {
    throw new IpcError("validation_error", "Choose a valid certainty.");
  }
  const title = requiredText(input.title, "meaning title", 200);
  const statement = requiredText(input.statement, "meaning statement", 4000);
  const labels = validateLabels(input.labels ?? []);
  const validFrom = optionalLabel(input.validFrom, "Valid from");
  const validTo = optionalLabel(input.validTo, "Valid to");
  const frameId = input.frameId.trim();
  const timelineId = input.timelineId?.trim() || null;
  validateContext(project, {
    ...input,
    frameId,
    timelineId,
    targets: input.targets.map((target) => ({ ...target, id: target.id.trim() })),
  });
  const targets = input.targets.map((target) => ({ kind: target.kind, id: target.id.trim() }));
  const timestamp = now();
  if (input.meaningRecordId) {
    const record = mutableRecord(project, input.meaningRecordId);
    Object.assign(record, {
      kind: input.kind,
      title,
      statement,
      labels,
      frameId,
      timelineId,
      validFrom,
      validTo,
      certainty: input.certainty,
      reviewStatus: "unreviewed",
      reviewNote: "",
      reviewedAt: null,
      updatedAt: timestamp,
      targets,
    });
    project.updatedAt = timestamp;
    return buildRecord(project, record, buildEvidence);
  }
  const record: MockMeaningRecord = {
    id: newId(),
    kind: input.kind,
    title,
    statement,
    labels,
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
    targets,
    evidence: [],
  };
  project.meaningRecords.push(record);
  project.updatedAt = timestamp;
  return buildRecord(project, record, buildEvidence);
}

export function reviewMockMeaningRecord(
  project: MeaningProject,
  input: ReviewMeaningRecordInput,
  buildEvidence: KnowledgeEvidenceBuilder,
): MeaningRecord {
  if (!REVIEW_STATUSES.includes(input.status)) {
    throw new IpcError("validation_error", "Choose a valid review state.");
  }
  const note = validateReviewNote(input.note);
  const record = mutableRecord(project, input.meaningRecordId);
  const timestamp = now();
  record.reviewStatus = input.status;
  record.reviewNote = note;
  record.reviewedAt = input.status === "unreviewed" ? null : timestamp;
  record.updatedAt = timestamp;
  project.updatedAt = timestamp;
  return buildRecord(project, record, buildEvidence);
}

export function archiveMockMeaningRecord(project: MeaningProject, meaningRecordId: string): void {
  const record = project.meaningRecords.find((entry) => entry.id === meaningRecordId);
  if (!record) {
    throw new IpcError("validation_error", "That meaning record no longer exists in this project.");
  }
  if (record.archivedAt) {
    throw new IpcError("validation_error", "That meaning record is already archived.");
  }
  const timestamp = now();
  record.archivedAt = timestamp;
  record.updatedAt = timestamp;
  project.updatedAt = timestamp;
}

export function linkMockMeaningRecordEvidence(
  project: MeaningProject,
  input: LinkMeaningRecordEvidenceInput,
  buildEvidence: KnowledgeEvidenceBuilder,
): MeaningRecord {
  const record = mutableRecord(project, input.meaningRecordId);
  const evidence = evidenceFromInput(project, input);
  if (record.evidence.some((entry) => sameEvidenceAnchor(entry, evidence))) {
    throw new IpcError(
      "validation_error",
      "That source passage is already attached to this meaning record.",
    );
  }
  const stored = {
    ...evidence,
    id: newId(),
  };
  record.evidence.push(stored);
  record.updatedAt = stored.createdAt;
  project.updatedAt = stored.createdAt;
  return buildRecord(project, record, buildEvidence);
}

export function unlinkMockMeaningRecordEvidence(
  project: MeaningProject,
  meaningRecordId: string,
  evidenceId: string,
  buildEvidence: KnowledgeEvidenceBuilder,
): MeaningRecord {
  const record = mutableRecord(project, meaningRecordId);
  if (!record.evidence.some((entry) => entry.id === evidenceId)) {
    throw new IpcError("validation_error", "That evidence is not linked to this meaning record.");
  }
  record.evidence = record.evidence.filter((entry) => entry.id !== evidenceId);
  record.updatedAt = now();
  project.updatedAt = record.updatedAt;
  return buildRecord(project, record, buildEvidence);
}

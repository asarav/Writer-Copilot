import type {
  ContinuityFinding,
  ContinuityFindingCounts,
  ContinuityFindingList,
  ContinuityPassage,
  ContinuityRecordKind,
  ContinuityResolutionAction,
  ContinuityRule,
  ContinuitySide,
  ContinuityStatus,
  ContinuityStatusFilter,
  FactFrame,
  FactReviewStatus,
  ListContinuityFindingsInput,
  ResolveContinuityFindingInput,
  ScanContinuityResult,
} from "@writer-copilot/contracts";
import { nodeText, parseEditorDocument } from "@/lib/editor-content";
import { IpcError } from "@/lib/errors";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const MAX_SCENE_EXCERPT_CHARS = 500;
const MAX_NOTE_CHARS = 1000;

export interface ContinuityEvidence {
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

export interface ContinuityFact {
  id: string;
  subjectEntityId: string;
  predicate: string;
  objectEntityId: string | null;
  objectValue: string | null;
  frame: FactFrame;
  timeline: string | null;
  validFrom: string | null;
  validTo: string | null;
  reviewStatus: FactReviewStatus;
  evidence: ContinuityEvidence[];
}

export interface ContinuityEntity {
  id: string;
  kind: string;
  name: string;
  status: "active" | "archived";
  facts: ContinuityFact[];
}

export interface ContinuityFrame {
  id: string;
  label: string;
  archivedAt: string | null;
}

export interface ContinuityTimeline {
  id: string;
  label: string;
  archivedAt: string | null;
}

export interface ContinuityScene {
  id: string;
  documentId: string;
  revisionId: string;
  startBlock: number;
  endBlock: number;
  title: string;
  summary: string;
  frameId: string;
  timelineId: string | null;
  locationEntityId: string | null;
  reviewStatus: FactReviewStatus;
  archivedAt: string | null;
}

export interface ContinuityEvent {
  id: string;
  title: string;
  summary: string;
  frameId: string;
  timelineId: string | null;
  locationEntityId: string | null;
  timeLabel: string | null;
  validFrom: string | null;
  validTo: string | null;
  reviewStatus: FactReviewStatus;
  archivedAt: string | null;
  participantEntityIds: string[];
  sceneIds: string[];
  evidence: ContinuityEvidence[];
}

export interface ContinuityDocument {
  id: string;
  title: string;
}

export interface ContinuityRevision {
  id: string;
  revisionNumber: number;
}

export interface ContinuityArchivedDocument {
  document: { id: string; title: string };
}

export interface MockContinuityFinding {
  id: string;
  fingerprint: string;
  rule: ContinuityRule;
  status: ContinuityStatus;
  title: string;
  explanation: string;
  recordAKind: ContinuityRecordKind;
  recordAId: string;
  recordBKind: ContinuityRecordKind;
  recordBId: string;
  reviewNote: string;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
}

export interface ContinuityProject {
  documents: ContinuityDocument[];
  archived?: ContinuityArchivedDocument[];
  revisions: Record<string, ContinuityRevision[]>;
  revisionContent: Record<string, string>;
  entities: ContinuityEntity[];
  narrativeFrames: ContinuityFrame[];
  narrativeTimelines: ContinuityTimeline[];
  scenes: ContinuityScene[];
  events: ContinuityEvent[];
  continuityFindings: MockContinuityFinding[];
}

interface FactCandidate {
  id: string;
  subjectId: string;
  subjectName: string;
  predicate: string;
  valueKey: string;
  valueDisplay: string;
  frame: string;
  timeline: string | null;
  validFrom: string | null;
  validTo: string | null;
}

interface SceneCandidate {
  id: string;
  title: string;
  locationId: string | null;
  locationName: string | null;
  frameId: string;
  timelineId: string | null;
}

interface EventCandidate {
  id: string;
  title: string;
  locationId: string | null;
  locationName: string | null;
  frameId: string;
  timelineId: string | null;
  participants: Array<{ id: string; name: string }>;
  validFrom: string | null;
  validTo: string | null;
}

interface FindingDraft {
  rule: ContinuityRule;
  status: ContinuityStatus;
  fingerprint: string;
  title: string;
  explanation: string;
  recordAKind: ContinuityRecordKind;
  recordAId: string;
  recordBKind: ContinuityRecordKind;
  recordBId: string;
  ruleKey: string;
}

interface IsoDate {
  ordinal: number;
  text: string;
}

interface IsoWindow {
  from: IsoDate;
  to: IsoDate;
}

const RULE_KEY: Record<ContinuityRule, string> = {
  factValueConflict: "fact_value_conflict",
  sceneEventLocation: "scene_event_location",
  participantDoubleBooking: "participant_double_booking",
};

const KIND_ORDER: Record<ContinuityRecordKind, number> = {
  fact: 0,
  scene: 1,
  event: 2,
};

const STATUS_ORDER: Record<ContinuityStatus, number> = {
  likely: 0,
  possible: 1,
  confirmed: 2,
  dismissed: 3,
};

function now(): string {
  return new Date().toISOString();
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return "20000000-2000-4000-8000-200000000000".replace(/[028]/g, (character) =>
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

function normalizeCompare(value: string): string {
  return value.trim().split(/\s+/).join(" ").toLowerCase();
}

function cleanDisplay(value: string): string {
  return value.trim().split(/\s+/).join(" ");
}

function normalizeTimeline(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const normalized = normalizeCompare(value);
  return normalized || null;
}

function sameTimeline(left: string | null | undefined, right: string | null | undefined): boolean {
  return normalizeTimeline(left) === normalizeTimeline(right);
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function parseIsoDate(value: string | null | undefined): IsoDate | null {
  if (value === null || value === undefined) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return {
    ordinal: year * 10000 + month * 100 + day,
    text: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
  };
}

function parseIsoWindow(
  from: string | null | undefined,
  to: string | null | undefined,
): IsoWindow | null {
  const start = parseIsoDate(from);
  const end = parseIsoDate(to);
  if (!start || !end || start.ordinal > end.ordinal) return null;
  return { from: start, to: end };
}

function windowsOverlap(left: IsoWindow, right: IsoWindow): boolean {
  return left.from.ordinal <= right.to.ordinal && right.from.ordinal <= left.to.ordinal;
}

function sortedRefs(
  left: { kind: ContinuityRecordKind; id: string },
  right: { kind: ContinuityRecordKind; id: string },
): [{ kind: ContinuityRecordKind; id: string }, { kind: ContinuityRecordKind; id: string }] {
  if (
    KIND_ORDER[left.kind] < KIND_ORDER[right.kind] ||
    (KIND_ORDER[left.kind] === KIND_ORDER[right.kind] && left.id <= right.id)
  ) {
    return [left, right];
  }
  return [right, left];
}

function makeDraft(
  rule: ContinuityRule,
  status: ContinuityStatus,
  leftKind: ContinuityRecordKind,
  leftId: string,
  rightKind: ContinuityRecordKind,
  rightId: string,
  title: string,
  explanation: string,
): FindingDraft {
  const [first, second] = sortedRefs(
    { kind: leftKind, id: leftId },
    { kind: rightKind, id: rightId },
  );
  return {
    rule,
    status,
    fingerprint: `${RULE_KEY[rule]}|${first.kind}:${first.id}|${second.kind}:${second.id}`,
    title,
    explanation,
    recordAKind: first.kind,
    recordAId: first.id,
    recordBKind: second.kind,
    recordBId: second.id,
    ruleKey: RULE_KEY[rule],
  };
}

function activeEntityMap(project: ContinuityProject): Map<string, ContinuityEntity> {
  return new Map(
    project.entities
      .filter((entity) => entity.status === "active")
      .map((entity) => [entity.id, entity]),
  );
}

function loadFactCandidates(project: ContinuityProject): FactCandidate[] {
  const active = activeEntityMap(project);
  const facts: FactCandidate[] = [];
  for (const entity of project.entities) {
    if (entity.status !== "active") continue;
    for (const fact of entity.facts) {
      if (fact.reviewStatus !== "confirmed") continue;
      const objectEntity = fact.objectEntityId
        ? project.entities.find((entry) => entry.id === fact.objectEntityId)
        : undefined;
      if (fact.objectEntityId && !active.has(fact.objectEntityId)) continue;
      const valueKey = fact.objectEntityId
        ? `entity:${fact.objectEntityId}`
        : `value:${normalizeCompare(fact.objectValue ?? "")}`;
      const valueDisplay = fact.objectEntityId
        ? objectEntity?.name.trim() || fact.objectEntityId
        : fact.objectValue?.trim() || "(empty value)";
      facts.push({
        id: fact.id,
        subjectId: entity.id,
        subjectName: entity.name,
        predicate: fact.predicate,
        valueKey,
        valueDisplay,
        frame: fact.frame,
        timeline: fact.timeline,
        validFrom: fact.validFrom,
        validTo: fact.validTo,
      });
    }
  }
  return facts.sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
}

function loadSceneCandidates(project: ContinuityProject): SceneCandidate[] {
  const active = activeEntityMap(project);
  const activeDocuments = new Set(project.documents.map((document) => document.id));
  return project.scenes
    .filter(
      (scene) =>
        scene.reviewStatus === "confirmed" &&
        !scene.archivedAt &&
        activeDocuments.has(scene.documentId),
    )
    .map((scene) => {
      const location = scene.locationEntityId ? active.get(scene.locationEntityId) : undefined;
      return {
        id: scene.id,
        title: scene.title,
        locationId: location?.id ?? null,
        locationName: location?.name ?? null,
        frameId: scene.frameId,
        timelineId: scene.timelineId,
      };
    })
    .sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
}

function loadEventCandidates(project: ContinuityProject): EventCandidate[] {
  const active = activeEntityMap(project);
  return project.events
    .filter((event) => event.reviewStatus === "confirmed" && !event.archivedAt)
    .map((event) => {
      const location = event.locationEntityId ? active.get(event.locationEntityId) : undefined;
      const participants: Array<{ id: string; name: string }> = [];
      const seen = new Set<string>();
      for (const entityId of event.participantEntityIds) {
        if (seen.has(entityId)) continue;
        const entity = active.get(entityId);
        if (!entity) continue;
        seen.add(entityId);
        participants.push({ id: entity.id, name: entity.name });
      }
      return {
        id: event.id,
        title: event.title,
        locationId: location?.id ?? null,
        locationName: location?.name ?? null,
        frameId: event.frameId,
        timelineId: event.timelineId,
        participants,
        validFrom: event.validFrom,
        validTo: event.validTo,
      };
    })
    .sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
}

function factValueConflict(a: FactCandidate, b: FactCandidate): FindingDraft | null {
  if (a.subjectId !== b.subjectId) return null;
  if (normalizeCompare(a.predicate) !== normalizeCompare(b.predicate)) return null;
  if (a.frame !== b.frame || !sameTimeline(a.timeline, b.timeline)) return null;
  if (a.valueKey === b.valueKey) return null;
  const windowA = parseIsoWindow(a.validFrom, a.validTo);
  const windowB = parseIsoWindow(b.validFrom, b.validTo);
  let status: ContinuityStatus;
  let rangeNote: string;
  if (windowA && windowB) {
    if (!windowsOverlap(windowA, windowB)) return null;
    status = "likely";
    rangeNote = "Their date ranges overlap, so both cannot be true at once.";
  } else {
    status = "possible";
    rangeNote = "At least one fact has no usable date range, so this is a possible conflict.";
  }
  const [first, second] = a.id <= b.id ? [a, b] : [b, a];
  const predicate = cleanDisplay(first.predicate);
  return makeDraft(
    "factValueConflict",
    status,
    "fact",
    a.id,
    "fact",
    b.id,
    `Conflicting ${predicate} for ${first.subjectName}`,
    `Confirmed facts give ${first.subjectName}'s ${predicate} as "${first.valueDisplay}" and "${second.valueDisplay}". ${rangeNote}`,
  );
}

function sceneEventLocation(
  sceneId: string,
  scene: SceneCandidate,
  event: EventCandidate,
): FindingDraft | null {
  if (scene.frameId !== event.frameId || !sameTimeline(scene.timelineId, event.timelineId)) {
    return null;
  }
  if (!scene.locationId || !event.locationId || scene.locationId === event.locationId) {
    return null;
  }
  const sceneLocation = scene.locationName?.trim() || scene.locationId;
  const eventLocation = event.locationName?.trim() || event.locationId;
  return makeDraft(
    "sceneEventLocation",
    "likely",
    "scene",
    sceneId,
    "event",
    event.id,
    "Scene and event name different locations",
    `Scene "${scene.title}" is set in ${sceneLocation}, but its linked event "${event.title}" places it in ${eventLocation}.`,
  );
}

function participantDoubleBooking(a: EventCandidate, b: EventCandidate): FindingDraft | null {
  if (a.frameId !== b.frameId || !sameTimeline(a.timelineId, b.timelineId)) return null;
  if (!a.locationId || !b.locationId || a.locationId === b.locationId) return null;
  const windowA = parseIsoWindow(a.validFrom, a.validTo);
  const windowB = parseIsoWindow(b.validFrom, b.validTo);
  if (!windowA || !windowB || !windowsOverlap(windowA, windowB)) return null;
  const shared = a.participants.filter((participant) =>
    b.participants.some((other) => other.id === participant.id),
  );
  if (shared.length === 0) return null;
  const names = [...new Set(shared.map((participant) => participant.name.trim()))].sort();
  const participantNames = names.join(", ");
  const locationA = a.locationName?.trim() || a.locationId;
  const locationB = b.locationName?.trim() || b.locationId;
  return makeDraft(
    "participantDoubleBooking",
    "likely",
    "event",
    a.id,
    "event",
    b.id,
    `Double booking for ${participantNames}`,
    `Events "${a.title}" and "${b.title}" both include ${participantNames} in ${locationA} and ${locationB} during overlapping dates (${windowA.from.text} to ${windowA.to.text} and ${windowB.from.text} to ${windowB.to.text}).`,
  );
}

function generateFindings(project: ContinuityProject): FindingDraft[] {
  const facts = loadFactCandidates(project);
  const scenes = loadSceneCandidates(project);
  const events = loadEventCandidates(project);
  const drafts = new Map<string, FindingDraft>();

  for (let first = 0; first < facts.length; first += 1) {
    for (let second = first + 1; second < facts.length; second += 1) {
      const draft = factValueConflict(facts[first]!, facts[second]!);
      if (draft) drafts.set(draft.fingerprint, draft);
    }
  }

  const scenesById = new Map(scenes.map((scene) => [scene.id, scene]));
  const eventsById = new Map(events.map((event) => [event.id, event]));
  const links: Array<{ sceneId: string; eventId: string }> = [];
  for (const event of project.events) {
    if (event.reviewStatus !== "confirmed" || event.archivedAt) continue;
    for (const sceneId of event.sceneIds) links.push({ sceneId, eventId: event.id });
  }
  links.sort((left, right) =>
    left.sceneId < right.sceneId
      ? -1
      : left.sceneId > right.sceneId
        ? 1
        : left.eventId < right.eventId
          ? -1
          : left.eventId > right.eventId
            ? 1
            : 0,
  );
  for (const link of links) {
    const scene = scenesById.get(link.sceneId);
    const event = eventsById.get(link.eventId);
    if (!scene || !event) continue;
    const draft = sceneEventLocation(link.sceneId, scene, event);
    if (draft) drafts.set(draft.fingerprint, draft);
  }

  for (let first = 0; first < events.length; first += 1) {
    for (let second = first + 1; second < events.length; second += 1) {
      const draft = participantDoubleBooking(events[first]!, events[second]!);
      if (draft) drafts.set(draft.fingerprint, draft);
    }
  }

  return [...drafts.values()].sort((left, right) => {
    const ruleOrder = left.ruleKey < right.ruleKey ? -1 : left.ruleKey > right.ruleKey ? 1 : 0;
    if (ruleOrder !== 0) return ruleOrder;
    return left.fingerprint < right.fingerprint ? -1 : left.fingerprint > right.fingerprint ? 1 : 0;
  });
}

export function scanMockContinuity(project: ContinuityProject): ScanContinuityResult {
  project.continuityFindings ??= [];
  const drafts = generateFindings(project);
  const existingByFingerprint = new Map(
    project.continuityFindings.map((finding) => [finding.fingerprint, finding]),
  );
  const draftFingerprints = new Set(drafts.map((draft) => draft.fingerprint));
  const timestamp = now();
  let created = 0;
  let updated = 0;
  let unchanged = 0;
  let removed = 0;

  for (const draft of drafts) {
    const current = existingByFingerprint.get(draft.fingerprint);
    if (current) {
      if (current.status !== "possible" && current.status !== "likely") {
        continue;
      }
      const matches =
        current.rule === draft.rule &&
        current.status === draft.status &&
        current.title === draft.title &&
        current.explanation === draft.explanation &&
        current.recordAKind === draft.recordAKind &&
        current.recordAId === draft.recordAId &&
        current.recordBKind === draft.recordBKind &&
        current.recordBId === draft.recordBId;
      if (matches) {
        unchanged += 1;
        continue;
      }
      current.status = draft.status;
      current.title = draft.title;
      current.explanation = draft.explanation;
      current.recordAKind = draft.recordAKind;
      current.recordAId = draft.recordAId;
      current.recordBKind = draft.recordBKind;
      current.recordBId = draft.recordBId;
      current.updatedAt = timestamp;
      updated += 1;
      continue;
    }
    const finding: MockContinuityFinding = {
      id: newId(),
      fingerprint: draft.fingerprint,
      rule: draft.rule,
      status: draft.status,
      title: draft.title,
      explanation: draft.explanation,
      recordAKind: draft.recordAKind,
      recordAId: draft.recordAId,
      recordBKind: draft.recordBKind,
      recordBId: draft.recordBId,
      reviewNote: "",
      createdAt: timestamp,
      updatedAt: timestamp,
      reviewedAt: null,
    };
    project.continuityFindings.push(finding);
    created += 1;
  }

  const kept: MockContinuityFinding[] = [];
  for (const finding of project.continuityFindings) {
    const isOpen = finding.status === "possible" || finding.status === "likely";
    if (isOpen && !draftFingerprints.has(finding.fingerprint)) {
      removed += 1;
      continue;
    }
    kept.push(finding);
  }
  project.continuityFindings = kept;
  const open = kept.filter(
    (finding) => finding.status === "possible" || finding.status === "likely",
  ).length;
  return { created, updated, removed, unchanged, open };
}

function factFrameLabel(frame: string): string {
  switch (frame) {
    case "objective":
      return "Objective";
    case "narrator":
      return "Narrator";
    case "character":
      return "Character";
    case "legend":
      return "Legend";
    case "dream":
      return "Dream";
    case "vision":
      return "Vision";
    case "hypothetical":
      return "Hypothetical";
    case "forged":
      return "Forged";
    case "embedded":
      return "Embedded";
    case "reader_inference":
      return "Reader inference";
    case "unresolved":
      return "Unresolved";
    default:
      return frame;
  }
}

function frameLabel(project: ContinuityProject, frameId: string): string {
  if (!frameId.trim()) return "Unknown frame";
  return (
    project.narrativeFrames.find((frame) => frame.id === frameId)?.label.trim() || "Unknown frame"
  );
}

function timelineLabel(project: ContinuityProject, timelineId: string | null): string {
  if (!timelineId || !timelineId.trim()) return "No timeline";
  return (
    project.narrativeTimelines.find((timeline) => timeline.id === timelineId)?.label.trim() ||
    "Unknown timeline"
  );
}

function timelineTextLabel(timeline: string | null): string {
  const value = timeline?.trim();
  return value || "No timeline";
}

function documentInfo(
  project: ContinuityProject,
  documentId: string,
): { status: "active" | "archived" | "missing"; title: string } {
  const document = project.documents.find((entry) => entry.id === documentId);
  if (document) return { status: "active", title: document.title };
  const archived = project.archived?.find((entry) => entry.document.id === documentId);
  if (archived) return { status: "archived", title: archived.document.title };
  return { status: "missing", title: "Unknown document" };
}

function rawBlockTextAt(contentJson: string, index: number): string | null {
  const block = parseEditorDocument(contentJson).content?.[index];
  return block ? nodeText(block) : null;
}

function buildEvidencePassage(
  project: ContinuityProject,
  evidence: ContinuityEvidence,
): ContinuityPassage {
  const document = documentInfo(project, evidence.documentId);
  const revisions = project.revisions[evidence.documentId] ?? [];
  const current = revisions[0];
  const revision = revisions.find((entry) => entry.id === evidence.revisionId);
  const isCurrentRevision = current?.id === evidence.revisionId;
  let isStale = false;
  let staleReason: string | null = null;
  if (document.status === "missing" || !revision) {
    isStale = true;
    staleReason = "The source document or revision is missing.";
  } else if (document.status === "archived") {
    isStale = true;
    staleReason = "The source document is archived.";
  } else if (!isCurrentRevision) {
    isStale = true;
    staleReason = "The document has a newer revision.";
  } else {
    const content = project.revisionContent[evidence.revisionId];
    if (content === undefined) {
      isStale = true;
      staleReason = "The source revision could not be read.";
    } else {
      const rawBlock = rawBlockTextAt(content, evidence.blockIndex);
      if (rawBlock === null) {
        isStale = true;
        staleReason = "The anchored block no longer exists.";
      } else {
        const block = rawBlock.trim();
        const chars = [...block];
        const start = evidence.charStart ?? 0;
        const end = evidence.charEnd ?? chars.length;
        if (start > end || end > chars.length) {
          isStale = true;
          staleReason = "The anchored range is outside the block.";
        } else {
          const actual = chars.slice(start, end).join("");
          if (actual.trim() === "") {
            isStale = true;
            staleReason = "The anchored range is outside the block.";
          } else if (actual !== evidence.excerpt || hashContent(actual) !== evidence.excerptHash) {
            isStale = true;
            staleReason = "The source text changed.";
          }
        }
      }
    }
  }
  return {
    documentId: evidence.documentId,
    documentTitle: document.title,
    revisionId: evidence.revisionId,
    revisionNumber: revision?.revisionNumber ?? 0,
    blockIndex: evidence.blockIndex,
    endBlock: null,
    charStart: evidence.charStart,
    charEnd: evidence.charEnd,
    excerpt: evidence.excerpt,
    isCurrentRevision,
    isStale,
    staleReason,
  };
}

function truncateExcerpt(text: string, maxChars: number): string {
  const trimmed = text.trim();
  const chars = [...trimmed];
  if (chars.length <= maxChars) return trimmed;
  return `${chars.slice(0, maxChars).join("").trimEnd()}...`;
}

function buildScenePassage(project: ContinuityProject, scene: ContinuityScene): ContinuityPassage {
  const document = documentInfo(project, scene.documentId);
  const revisions = project.revisions[scene.documentId] ?? [];
  const current = revisions[0];
  const revision = revisions.find((entry) => entry.id === scene.revisionId);
  const isCurrentRevision = current?.id === scene.revisionId;
  let isStale = false;
  let staleReason: string | null = null;
  let excerpt = "";
  if (document.status === "missing" || !revision) {
    isStale = true;
    staleReason = "The source document or revision is missing.";
  } else if (document.status === "archived") {
    isStale = true;
    staleReason = "The source document is archived.";
  } else if (!isCurrentRevision) {
    isStale = true;
    staleReason = "The document has a newer revision.";
  } else {
    const content = project.revisionContent[scene.revisionId];
    if (content === undefined) {
      isStale = true;
      staleReason = "The source revision could not be read.";
    } else {
      const pieces: string[] = [];
      let missingBlock = false;
      for (let index = scene.startBlock; index <= scene.endBlock; index += 1) {
        const raw = rawBlockTextAt(content, index);
        if (raw === null) {
          missingBlock = true;
          break;
        }
        pieces.push(raw.trim());
      }
      if (missingBlock) {
        isStale = true;
        staleReason = "The anchored block range no longer exists.";
      } else {
        excerpt = truncateExcerpt(pieces.join("\n\n"), MAX_SCENE_EXCERPT_CHARS);
      }
    }
  }
  return {
    documentId: scene.documentId,
    documentTitle: document.title,
    revisionId: scene.revisionId,
    revisionNumber: revision?.revisionNumber ?? 0,
    blockIndex: scene.startBlock,
    endBlock: scene.endBlock,
    charStart: null,
    charEnd: null,
    excerpt,
    isCurrentRevision: document.status === "missing" ? false : isCurrentRevision,
    isStale,
    staleReason,
  };
}

function evidencePassages(
  project: ContinuityProject,
  evidence: ContinuityEvidence[],
): ContinuityPassage[] {
  return [...evidence]
    .sort((left, right) =>
      left.createdAt < right.createdAt
        ? -1
        : left.createdAt > right.createdAt
          ? 1
          : left.id < right.id
            ? -1
            : left.id > right.id
              ? 1
              : 0,
    )
    .map((entry) => buildEvidencePassage(project, entry));
}

function missingSide(kind: ContinuityRecordKind, id: string): ContinuitySide {
  return {
    kind,
    id,
    title: `Missing ${kind}`,
    summary: "This record no longer exists in the project.",
    frameLabel: "Unknown frame",
    timelineLabel: "No timeline",
    isStale: true,
    passages: [],
  };
}

function buildFactSide(project: ContinuityProject, id: string): ContinuitySide {
  const subject = project.entities.find((entity) => entity.facts.some((fact) => fact.id === id));
  const fact = subject?.facts.find((entry) => entry.id === id);
  if (!subject || !fact) return missingSide("fact", id);
  const objectEntity = fact.objectEntityId
    ? project.entities.find((entry) => entry.id === fact.objectEntityId)
    : undefined;
  const isStale =
    fact.reviewStatus !== "confirmed" ||
    subject.status !== "active" ||
    Boolean(fact.objectEntityId && objectEntity?.status !== "active");
  const valueDisplay = fact.objectEntityId
    ? objectEntity?.name.trim() || fact.objectEntityId
    : fact.objectValue?.trim() || "(empty value)";
  return {
    kind: "fact",
    id,
    title: subject.name.trim() || "Unknown subject",
    summary: `${fact.predicate}: ${valueDisplay}`,
    frameLabel: factFrameLabel(fact.frame),
    timelineLabel: timelineTextLabel(fact.timeline),
    isStale,
    passages: evidencePassages(project, fact.evidence),
  };
}

function buildSceneSide(project: ContinuityProject, id: string): ContinuitySide {
  const scene = project.scenes.find((entry) => entry.id === id);
  if (!scene) return missingSide("scene", id);
  const document = documentInfo(project, scene.documentId);
  const isStale =
    scene.reviewStatus !== "confirmed" || Boolean(scene.archivedAt) || document.status !== "active";
  const summary = scene.summary.trim()
    ? scene.summary
    : `Blocks ${scene.startBlock} to ${scene.endBlock} in ${document.title}`;
  return {
    kind: "scene",
    id,
    title: scene.title,
    summary,
    frameLabel: frameLabel(project, scene.frameId),
    timelineLabel: timelineLabel(project, scene.timelineId),
    isStale,
    passages: [buildScenePassage(project, scene)],
  };
}

function buildEventSide(project: ContinuityProject, id: string): ContinuitySide {
  const event = project.events.find((entry) => entry.id === id);
  if (!event) return missingSide("event", id);
  const isStale = event.reviewStatus !== "confirmed" || Boolean(event.archivedAt);
  const summary = event.summary.trim() ? event.summary : event.timeLabel?.trim() || "No summary.";
  return {
    kind: "event",
    id,
    title: event.title,
    summary,
    frameLabel: frameLabel(project, event.frameId),
    timelineLabel: timelineLabel(project, event.timelineId),
    isStale,
    passages: evidencePassages(project, event.evidence),
  };
}

function buildSide(
  project: ContinuityProject,
  kind: ContinuityRecordKind,
  id: string,
): ContinuitySide {
  if (kind === "fact") return buildFactSide(project, id);
  if (kind === "scene") return buildSceneSide(project, id);
  return buildEventSide(project, id);
}

function buildFinding(project: ContinuityProject, row: MockContinuityFinding): ContinuityFinding {
  const sideA = buildSide(project, row.recordAKind, row.recordAId);
  const sideB = buildSide(project, row.recordBKind, row.recordBId);
  return {
    id: row.id,
    rule: row.rule,
    status: row.status,
    title: row.title,
    explanation: row.explanation,
    recordAKind: row.recordAKind,
    recordAId: row.recordAId,
    recordBKind: row.recordBKind,
    recordBId: row.recordBId,
    sideA,
    sideB,
    reviewNote: row.reviewNote,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    reviewedAt: row.reviewedAt,
    isStale: sideA.isStale || sideB.isStale,
  };
}

function matchesStatus(
  finding: MockContinuityFinding,
  status: ContinuityStatusFilter | null,
): boolean {
  if (status === null) return true;
  if (status === "open") return finding.status === "possible" || finding.status === "likely";
  return finding.status === status;
}

export function listMockContinuity(
  project: ContinuityProject,
  input: ListContinuityFindingsInput,
): ContinuityFindingList {
  project.continuityFindings ??= [];
  const rule = input.rule ?? null;
  const status = input.status ?? null;
  const limit = Math.min(MAX_LIMIT, Math.max(1, input.limit ?? DEFAULT_LIMIT));
  const offset = Math.max(0, input.offset ?? 0);
  const ruleScoped = rule
    ? project.continuityFindings.filter((finding) => finding.rule === rule)
    : project.continuityFindings;
  const counts: ContinuityFindingCounts = {
    open: 0,
    possible: 0,
    likely: 0,
    confirmed: 0,
    dismissed: 0,
  };
  for (const finding of ruleScoped) {
    if (finding.status === "possible") {
      counts.possible += 1;
      counts.open += 1;
    } else if (finding.status === "likely") {
      counts.likely += 1;
      counts.open += 1;
    } else if (finding.status === "confirmed") {
      counts.confirmed += 1;
    } else if (finding.status === "dismissed") {
      counts.dismissed += 1;
    }
  }
  const filtered = ruleScoped
    .filter((finding) => matchesStatus(finding, status))
    .sort((left, right) => {
      const statusOrder = STATUS_ORDER[left.status] - STATUS_ORDER[right.status];
      if (statusOrder !== 0) return statusOrder;
      const leftRule = RULE_KEY[left.rule];
      const rightRule = RULE_KEY[right.rule];
      if (leftRule !== rightRule) return leftRule < rightRule ? -1 : 1;
      if (left.fingerprint !== right.fingerprint) {
        return left.fingerprint < right.fingerprint ? -1 : 1;
      }
      return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
    });
  const page = filtered.slice(offset, offset + limit);
  return {
    items: page.map((finding) => buildFinding(project, finding)),
    total: filtered.length,
    limit,
    offset,
    counts,
  };
}

function validateNote(note: string | null | undefined): string {
  const value = (note ?? "").trim();
  if ([...value].length > MAX_NOTE_CHARS) {
    throw new IpcError(
      "validation_error",
      `Review notes must be ${MAX_NOTE_CHARS} characters or fewer.`,
    );
  }
  if (
    [...value].some(
      (character) => /\p{Cc}/u.test(character) && character !== "\n" && character !== "\t",
    )
  ) {
    throw new IpcError(
      "validation_error",
      "The review note contains unsupported control characters.",
    );
  }
  return value;
}

export function resolveMockContinuity(
  project: ContinuityProject,
  input: ResolveContinuityFindingInput,
): ContinuityFinding {
  project.continuityFindings ??= [];
  const note = validateNote(input.note);
  const finding = project.continuityFindings.find((entry) => entry.id === input.findingId);
  if (!finding) {
    throw new IpcError(
      "validation_error",
      "That continuity finding no longer exists in this project.",
    );
  }
  if (finding.status !== "possible" && finding.status !== "likely") {
    throw new IpcError("validation_error", "This continuity finding is already resolved.");
  }
  const action: ContinuityResolutionAction = input.action;
  const timestamp = now();
  finding.status = action === "confirm" ? "confirmed" : "dismissed";
  finding.reviewNote = note;
  finding.reviewedAt = timestamp;
  finding.updatedAt = timestamp;
  return buildFinding(project, finding);
}

import type {
  CanonReviewCategory,
  CanonReviewCounts,
  CanonReviewIssue,
  CanonReviewItem,
  CanonReviewItemList,
  CanonReviewNavigation,
  CanonReviewSource,
  CanonReviewSummary,
  EntityEvidence,
  FactReviewStatus,
  ListCanonReviewItemsInput,
} from "@writer-copilot/contracts";

export interface CanonEvidenceEntry {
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

export type CanonEvidenceBuilder = (entry: CanonEvidenceEntry) => EntityEvidence;

interface CanonFact {
  id: string;
  subjectEntityId: string;
  predicate: string;
  objectEntityId: string | null;
  objectValue: string | null;
  reviewStatus: string;
  evidence: CanonEvidenceEntry[];
}

interface CanonEntity {
  id: string;
  name: string;
  facts: CanonFact[];
}

interface CanonRelationship {
  id: string;
  sourceEntityId: string;
  label: string;
  reviewStatus: string;
  archivedAt: string | null;
  evidence: CanonEvidenceEntry[];
}

interface CanonScene {
  id: string;
  documentId: string;
  title: string;
  reviewStatus: string;
  archivedAt: string | null;
}

interface CanonEvent {
  id: string;
  title: string;
  reviewStatus: string;
  archivedAt: string | null;
  evidence: CanonEvidenceEntry[];
}

interface CanonWorldProfile {
  id: string;
  entityId: string;
  reviewStatus: string;
  archivedAt: string | null;
  evidence: CanonEvidenceEntry[];
}

interface CanonCharacterState {
  id: string;
  characterEntityId: string;
  label: string;
  archivedAt: string | null;
  evidence: CanonEvidenceEntry[];
}

interface CanonKnowledge {
  id: string;
  characterEntityId: string;
  claim: string;
  normalizedClaim: string;
  stance: string;
  accuracy: string;
  reviewStatus: string;
  archivedAt: string | null;
  evidence: CanonEvidenceEntry[];
}

interface CanonTransition {
  id: string;
  affectedEntityId: string;
  priorState: string;
  newState: string;
  reviewStatus: string;
  archivedAt: string | null;
  evidence: CanonEvidenceEntry[];
}

interface CanonRule {
  id: string;
  title: string;
  reviewStatus: string;
  archivedAt: string | null;
  evidence: CanonEvidenceEntry[];
}

interface CanonResponse {
  id: string;
  eventId: string;
  responderLabel: string;
  reviewStatus: string;
  archivedAt: string | null;
  evidence: CanonEvidenceEntry[];
}

interface CanonMeaningRecord {
  id: string;
  title: string;
  reviewStatus: string;
  archivedAt: string | null;
  evidence: CanonEvidenceEntry[];
}

interface CanonContinuityFinding {
  id: string;
  status: string;
  title: string;
  explanation: string;
}

export interface CanonProject {
  entities: CanonEntity[];
  relationships: CanonRelationship[];
  scenes: CanonScene[];
  events: CanonEvent[];
  worldProfiles: CanonWorldProfile[];
  characterStates: CanonCharacterState[];
  characterKnowledge: CanonKnowledge[];
  worldTransitions: CanonTransition[];
  worldRules: CanonRule[];
  socialResponses: CanonResponse[];
  meaningRecords: CanonMeaningRecord[];
  continuityFindings: CanonContinuityFinding[];
}

type CanonIssue = CanonReviewIssue;

const CATEGORY_ORDER: CanonReviewCategory[] = [
  "facts",
  "relationships",
  "scenes",
  "events",
  "world_profiles",
  "character_states",
  "character_knowledge",
  "world_transitions",
  "world_rules",
  "social_responses",
  "meaning_records",
  "continuity",
];

const ISSUE_ORDER: CanonReviewIssue[] = [
  "unreviewed",
  "deferred",
  "stale_evidence",
  "open_continuity",
  "knowledge_conflict",
];

function navigation(
  surface: CanonReviewNavigation["surface"],
  ids: Partial<Omit<CanonReviewNavigation, "surface">> = {},
): CanonReviewNavigation {
  return {
    surface,
    entityId: ids.entityId ?? null,
    eventId: ids.eventId ?? null,
    sceneId: ids.sceneId ?? null,
    documentId: ids.documentId ?? null,
  };
}

function sourcesFromEvidence(evidence: EntityEvidence[]): CanonReviewSource[] {
  return evidence.map((entry) => ({
    label: `${entry.documentTitle} · revision ${entry.revisionNumber}`,
    documentId: entry.documentId,
    documentTitle: entry.documentTitle,
    revisionId: entry.revisionId,
    revisionNumber: entry.revisionNumber,
    blockIndex: entry.blockIndex,
    charStart: entry.charStart,
    charEnd: entry.charEnd,
    excerpt: entry.excerpt,
    stale: entry.status === "stale",
  }));
}

function provenance(evidence: EntityEvidence[], sources: CanonReviewSource[]): string {
  if (evidence.length > 0) {
    return `${evidence.length} source passage${evidence.length === 1 ? "" : "s"} attached.`;
  }
  if (sources.length > 0) return `${sources.length} recorded source passages.`;
  return "Author-entered. No source passage attached.";
}

interface Seed {
  id: string;
  title: string;
  reviewStatus: string | null;
  category: CanonReviewCategory;
  recordKind: string;
  navigation: CanonReviewNavigation;
  evidence: EntityEvidence[];
}

function reviewItems(seed: Seed): CanonReviewItem[] {
  const items: CanonReviewItem[] = [];
  const sources = sourcesFromEvidence(seed.evidence);
  const provenanceText = provenance(seed.evidence, sources);
  const status = seed.reviewStatus;
  if (status === "unreviewed" || status === "deferred") {
    const issue: CanonIssue = status === "unreviewed" ? "unreviewed" : "deferred";
    items.push({
      id: `${issue}:${seed.category}:${seed.id}`,
      recordId: seed.id,
      recordKind: seed.recordKind,
      category: seed.category,
      issue,
      title: seed.title.trim() || "(untitled record)",
      reviewStatus: status as FactReviewStatus | null,
      reason:
        issue === "unreviewed"
          ? "This record has not been reviewed yet."
          : "This record is marked for later review.",
      provenance: provenanceText,
      evidence: seed.evidence,
      sources,
      navigation: seed.navigation,
    });
  }
  const stale = seed.evidence.find((entry) => entry.status === "stale");
  if (stale) {
    items.push({
      id: `stale_evidence:${seed.category}:${seed.id}`,
      recordId: seed.id,
      recordKind: seed.recordKind,
      category: seed.category,
      issue: "stale_evidence",
      title: seed.title.trim() || "(untitled record)",
      reviewStatus: status as FactReviewStatus | null,
      reason: stale.staleReason ?? "A cited source passage is stale.",
      provenance: provenanceText,
      evidence: seed.evidence,
      sources,
      navigation: seed.navigation,
    });
  }
  return items;
}

function knowledgeConflict(left: CanonKnowledge, right: CanonKnowledge): boolean {
  const accuracyDisagrees =
    left.accuracy !== "unknown" && right.accuracy !== "unknown" && left.accuracy !== right.accuracy;
  const stanceDisagrees =
    (left.stance === "knows" && right.stance === "misunderstands") ||
    (left.stance === "misunderstands" && right.stance === "knows");
  return accuracyDisagrees || stanceDisagrees;
}

function collectItems(
  project: CanonProject,
  buildEvidence: CanonEvidenceBuilder,
): CanonReviewItem[] {
  const items: CanonReviewItem[] = [];
  const push = (seed: Seed) => items.push(...reviewItems(seed));
  const evidenceFor = (entries: CanonEvidenceEntry[]) => entries.map(buildEvidence);

  for (const entity of project.entities) {
    for (const fact of entity.facts) {
      push({
        id: fact.id,
        title: `${fact.predicate} ${fact.objectValue ?? fact.objectEntityId ?? ""}`,
        reviewStatus: fact.reviewStatus,
        category: "facts",
        recordKind: "fact",
        navigation: navigation("entities", { entityId: fact.subjectEntityId }),
        evidence: evidenceFor(fact.evidence),
      });
    }
  }
  for (const relationship of project.relationships) {
    if (relationship.archivedAt) continue;
    push({
      id: relationship.id,
      title: relationship.label,
      reviewStatus: relationship.reviewStatus,
      category: "relationships",
      recordKind: "relationship",
      navigation: navigation("entities", { entityId: relationship.sourceEntityId }),
      evidence: evidenceFor(relationship.evidence),
    });
  }
  for (const scene of project.scenes) {
    if (scene.archivedAt) continue;
    push({
      id: scene.id,
      title: scene.title,
      reviewStatus: scene.reviewStatus,
      category: "scenes",
      recordKind: "scene",
      navigation: navigation("scenes_events", {
        sceneId: scene.id,
        documentId: scene.documentId,
      }),
      evidence: [],
    });
  }
  for (const event of project.events) {
    if (event.archivedAt) continue;
    push({
      id: event.id,
      title: event.title,
      reviewStatus: event.reviewStatus,
      category: "events",
      recordKind: "event",
      navigation: navigation("scenes_events", { eventId: event.id }),
      evidence: evidenceFor(event.evidence),
    });
  }
  for (const profile of project.worldProfiles) {
    if (profile.archivedAt) continue;
    const entity = project.entities.find((entry) => entry.id === profile.entityId);
    push({
      id: profile.id,
      title: entity?.name ?? "",
      reviewStatus: profile.reviewStatus,
      category: "world_profiles",
      recordKind: "world_profile",
      navigation: navigation("entities", { entityId: profile.entityId }),
      evidence: evidenceFor(profile.evidence),
    });
  }
  for (const state of project.characterStates) {
    if (state.archivedAt) continue;
    push({
      id: state.id,
      title: state.label,
      reviewStatus: null,
      category: "character_states",
      recordKind: "character_state",
      navigation: navigation("entities", { entityId: state.characterEntityId }),
      evidence: evidenceFor(state.evidence),
    });
  }
  const activeKnowledge = project.characterKnowledge.filter(
    (entry) =>
      !entry.archivedAt && entry.reviewStatus !== "rejected" && entry.reviewStatus !== "superseded",
  );
  for (const knowledge of project.characterKnowledge) {
    if (knowledge.archivedAt) continue;
    const evidence = evidenceFor(knowledge.evidence);
    const seed: Seed = {
      id: knowledge.id,
      title: knowledge.claim,
      reviewStatus: knowledge.reviewStatus as FactReviewStatus,
      category: "character_knowledge",
      recordKind: "character_knowledge",
      navigation: navigation("entities", { entityId: knowledge.characterEntityId }),
      evidence,
    };
    push(seed);
    if (
      seed.reviewStatus !== "rejected" &&
      seed.reviewStatus !== "superseded" &&
      activeKnowledge.some(
        (other) =>
          other.id !== knowledge.id &&
          other.normalizedClaim === knowledge.normalizedClaim &&
          knowledgeConflict(knowledge, other),
      )
    ) {
      const conflicts = activeKnowledge.filter(
        (other) =>
          other.id !== knowledge.id &&
          other.normalizedClaim === knowledge.normalizedClaim &&
          knowledgeConflict(knowledge, other),
      );
      const sources = sourcesFromEvidence(evidence);
      items.push({
        id: `knowledge_conflict:character_knowledge:${knowledge.id}`,
        recordId: knowledge.id,
        recordKind: "character_knowledge",
        category: "character_knowledge",
        issue: "knowledge_conflict",
        title: knowledge.claim.trim() || "(untitled record)",
        reviewStatus: knowledge.reviewStatus as FactReviewStatus,
        reason: `This claim conflicts with ${conflicts.length} other recorded claim${conflicts.length === 1 ? "" : "s"}.`,
        provenance: provenance(evidence, sources),
        evidence,
        sources,
        navigation: navigation("entities", { entityId: knowledge.characterEntityId }),
      });
    }
  }
  for (const transition of project.worldTransitions) {
    if (transition.archivedAt) continue;
    push({
      id: transition.id,
      title: `${transition.priorState} → ${transition.newState}`,
      reviewStatus: transition.reviewStatus,
      category: "world_transitions",
      recordKind: "world_transition",
      navigation: navigation("entities", { entityId: transition.affectedEntityId }),
      evidence: evidenceFor(transition.evidence),
    });
  }
  for (const rule of project.worldRules) {
    if (rule.archivedAt) continue;
    push({
      id: rule.id,
      title: rule.title,
      reviewStatus: rule.reviewStatus,
      category: "world_rules",
      recordKind: "world_rule",
      navigation: navigation("project_rules"),
      evidence: evidenceFor(rule.evidence),
    });
  }
  for (const response of project.socialResponses) {
    if (response.archivedAt) continue;
    push({
      id: response.id,
      title: response.responderLabel,
      reviewStatus: response.reviewStatus,
      category: "social_responses",
      recordKind: "social_response",
      navigation: navigation("scenes_events", { eventId: response.eventId }),
      evidence: evidenceFor(response.evidence),
    });
  }
  for (const record of project.meaningRecords) {
    if (record.archivedAt) continue;
    push({
      id: record.id,
      title: record.title,
      reviewStatus: record.reviewStatus,
      category: "meaning_records",
      recordKind: "meaning_record",
      navigation: navigation("project_meaning"),
      evidence: evidenceFor(record.evidence),
    });
  }
  for (const finding of project.continuityFindings) {
    if (finding.status !== "possible" && finding.status !== "likely") continue;
    items.push({
      id: `open_continuity:continuity:${finding.id}`,
      recordId: finding.id,
      recordKind: "continuity_finding",
      category: "continuity",
      issue: "open_continuity",
      title: finding.title,
      reviewStatus: null,
      reason: finding.explanation,
      provenance: "Open continuity for source passages.",
      evidence: [],
      sources: [],
      navigation: navigation("project_continuity"),
    });
  }
  items.sort((left, right) => {
    const issueOrder = ISSUE_ORDER.indexOf(left.issue) - ISSUE_ORDER.indexOf(right.issue);
    if (issueOrder !== 0) return issueOrder;
    const categoryOrder =
      CATEGORY_ORDER.indexOf(left.category) - CATEGORY_ORDER.indexOf(right.category);
    if (categoryOrder !== 0) return categoryOrder;
    const titleOrder = left.title.toLowerCase().localeCompare(right.title.toLowerCase());
    if (titleOrder !== 0) return titleOrder;
    return left.id.localeCompare(right.id);
  });
  return items;
}

function emptyCounts(): CanonReviewCounts {
  return {
    unreviewed: 0,
    deferred: 0,
    staleEvidence: 0,
    openContinuity: 0,
    knowledgeConflict: 0,
    total: 0,
  };
}

function addIssue(counts: CanonReviewCounts, issue: CanonReviewIssue): void {
  if (issue === "unreviewed") counts.unreviewed += 1;
  if (issue === "deferred") counts.deferred += 1;
  if (issue === "stale_evidence") counts.staleEvidence += 1;
  if (issue === "open_continuity") counts.openContinuity += 1;
  if (issue === "knowledge_conflict") counts.knowledgeConflict += 1;
  counts.total += 1;
}

export function getMockCanonReviewSummary(
  project: CanonProject,
  buildEvidence: CanonEvidenceBuilder,
): CanonReviewSummary {
  const items = collectItems(project, buildEvidence);
  const counts = emptyCounts();
  const byCategory = new Map<CanonReviewCategory, CanonReviewCounts>();
  for (const item of items) {
    addIssue(counts, item.issue);
    const entry = byCategory.get(item.category) ?? emptyCounts();
    addIssue(entry, item.issue);
    byCategory.set(item.category, entry);
  }
  return {
    counts,
    categories: CATEGORY_ORDER.map((category) => ({
      category,
      counts: byCategory.get(category) ?? emptyCounts(),
    })),
  };
}

export function listMockCanonReviewItems(
  project: CanonProject,
  input: ListCanonReviewItemsInput,
  buildEvidence: CanonEvidenceBuilder,
): CanonReviewItemList {
  if (input.filter && !ISSUE_ORDER.includes(input.filter)) {
    throw new Error("Choose a valid canon review filter.");
  }
  if (input.category && !CATEGORY_ORDER.includes(input.category)) {
    throw new Error("Choose a valid canon review category.");
  }
  const limit = Math.min(100, Math.max(1, input.limit ?? 50));
  const offset = Math.max(0, input.offset ?? 0);
  const items = collectItems(project, buildEvidence).filter(
    (item) =>
      (!input.filter || item.issue === input.filter) &&
      (!input.category || item.category === input.category),
  );
  const total = items.length;
  const page = items.slice(offset, offset + limit);
  return {
    items: page,
    total,
    limit,
    offset,
    hasMore: offset + page.length < total,
  };
}

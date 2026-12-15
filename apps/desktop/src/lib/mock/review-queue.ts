import type {
  DialogueAttribution,
  DocumentSummary,
  EntityMention,
  ReviewQueueCounts,
  ReviewQueueInput,
  ReviewQueueItem,
  ReviewQueueKind,
  ReviewQueueResponse,
  ReviewQueueStatus,
  SceneEventProposal,
} from "@writer-copilot/contracts";

interface ReviewProject {
  documents: DocumentSummary[];
  mentions: EntityMention[];
  sceneProposals: SceneEventProposal[];
  eventProposals: SceneEventProposal[];
  dialogueAttributions: DialogueAttribution[];
  revisions: Record<string, { id: string }[]>;
}

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const MAX_AGE_DAYS = 3650;

function mentionStatus(status: EntityMention["status"]): ReviewQueueStatus {
  if (status === "confirmed") return "confirmed";
  if (status === "rejected") return "rejected";
  if (status === "ambiguous") return "ambiguous";
  return "needsReview";
}

function proposalStatus(status: SceneEventProposal["status"]): ReviewQueueStatus {
  if (status === "confirmed") return "confirmed";
  if (status === "rejected") return "rejected";
  return "needsReview";
}

function dialogueStatus(status: DialogueAttribution["status"]): ReviewQueueStatus {
  if (status === "confirmed") return "confirmed";
  if (status === "rejected") return "rejected";
  if (status === "ambiguous") return "ambiguous";
  return "needsReview";
}

function currentRevision(project: ReviewProject, documentId: string): string | null {
  return project.revisions[documentId]?.[0]?.id ?? null;
}

function isCurrent(project: ReviewProject, documentId: string, revisionId: string): boolean {
  return (
    project.documents.some((document) => document.id === documentId) &&
    currentRevision(project, documentId) === revisionId
  );
}

function documentOrder(project: ReviewProject, documentId: string): number {
  return project.documents.findIndex((document) => document.id === documentId);
}

function matchesKind(kind: ReviewQueueKind, kinds: ReviewQueueKind[]): boolean {
  return kinds.length === 0 || kinds.includes(kind);
}

function matchesStatus(status: ReviewQueueStatus, filter: ReviewQueueStatus | null): boolean {
  if (!filter) return true;
  if (filter === "needsReview") return status === "needsReview" || status === "ambiguous";
  return status === filter;
}

function matchesAge(createdAt: string, cutoff: number | null): boolean {
  return cutoff === null || Date.parse(createdAt) <= cutoff;
}

export function listMockReviewQueue(
  project: ReviewProject,
  input: ReviewQueueInput,
): ReviewQueueResponse {
  const limit = Math.min(Math.max(input.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
  const offset = Math.max(input.offset ?? 0, 0);
  if ((input.olderThanDays ?? 0) > MAX_AGE_DAYS) {
    throw new Error("The age filter must be 3650 days or less.");
  }
  const cutoff =
    input.olderThanDays === null || input.olderThanDays === undefined
      ? null
      : Date.now() - input.olderThanDays * 24 * 60 * 60 * 1000;
  const documentId = input.documentId?.trim() || null;

  const all: ReviewQueueItem[] = [];

  for (const mention of project.mentions) {
    if (!isCurrent(project, mention.documentId, mention.revisionId)) continue;
    if (documentId && mention.documentId !== documentId) continue;
    if (!matchesAge(mention.createdAt ?? "", cutoff)) continue;
    const status = mentionStatus(mention.status);
    if (!matchesKind("mention", input.kinds)) continue;
    all.push({
      kind: "mention",
      status,
      id: mention.id,
      documentId: mention.documentId,
      documentTitle: mention.documentTitle,
      revisionId: mention.revisionId,
      revisionNumber: mention.revisionNumber,
      blockIndex: mention.blockIndex,
      charStart: mention.charStart,
      charEnd: mention.charEnd,
      surface: mention.surface,
      excerpt: mention.excerpt,
      reviewNote: mention.reviewNote,
      createdAt: mention.createdAt ?? "",
      reviewedAt: mention.reviewedAt,
      mention,
      proposal: null,
      dialogue: null,
    });
  }

  for (const proposal of [...project.sceneProposals, ...project.eventProposals]) {
    if (!isCurrent(project, proposal.documentId, proposal.revisionId)) continue;
    if (documentId && proposal.documentId !== documentId) continue;
    if (!matchesAge(proposal.createdAt, cutoff)) continue;
    const status = proposalStatus(proposal.status);
    if (!matchesKind(proposal.kind, input.kinds)) continue;
    all.push({
      kind: proposal.kind,
      status,
      id: proposal.id,
      documentId: proposal.documentId,
      documentTitle: proposal.documentTitle,
      revisionId: proposal.revisionId,
      revisionNumber: proposal.revisionNumber,
      blockIndex: proposal.startBlock,
      charStart: proposal.charStart,
      charEnd: proposal.charEnd,
      surface: proposal.title,
      excerpt: proposal.excerpt,
      reviewNote: proposal.reviewNote,
      createdAt: proposal.createdAt,
      reviewedAt: proposal.reviewedAt,
      mention: null,
      proposal,
      dialogue: null,
    });
  }

  for (const dialogue of project.dialogueAttributions) {
    if (!isCurrent(project, dialogue.documentId, dialogue.revisionId)) continue;
    if (documentId && dialogue.documentId !== documentId) continue;
    if (!matchesAge(dialogue.createdAt ?? "", cutoff)) continue;
    const status = dialogueStatus(dialogue.status);
    if (!matchesKind("dialogue", input.kinds)) continue;
    all.push({
      kind: "dialogue",
      status,
      id: dialogue.id,
      documentId: dialogue.documentId,
      documentTitle: dialogue.documentTitle,
      revisionId: dialogue.revisionId,
      revisionNumber: dialogue.revisionNumber,
      blockIndex: dialogue.blockIndex,
      charStart: dialogue.quoteCharStart,
      charEnd: dialogue.quoteCharEnd,
      surface: dialogue.quoteText,
      excerpt: dialogue.excerpt,
      reviewNote: dialogue.reviewNote,
      createdAt: dialogue.createdAt ?? "",
      reviewedAt: dialogue.reviewedAt,
      mention: null,
      proposal: null,
      dialogue,
    });
  }

  all.sort((left, right) => {
    const document =
      documentOrder(project, left.documentId) - documentOrder(project, right.documentId);
    if (document !== 0) return document;
    if (left.blockIndex !== right.blockIndex) return left.blockIndex - right.blockIndex;
    const char = (left.charStart ?? 0) - (right.charStart ?? 0);
    if (char !== 0) return char;
    const kind = left.kind.localeCompare(right.kind);
    if (kind !== 0) return kind;
    return left.id.localeCompare(right.id);
  });

  const counts: ReviewQueueCounts = {
    needsReview: 0,
    ambiguous: 0,
    confirmed: 0,
    rejected: 0,
  };
  for (const item of all) {
    if (item.status === "needsReview") counts.needsReview += 1;
    if (item.status === "ambiguous") {
      counts.ambiguous += 1;
      counts.needsReview += 1;
    }
    if (item.status === "confirmed") counts.confirmed += 1;
    if (item.status === "rejected") counts.rejected += 1;
  }

  const filtered = all.filter((item) => matchesStatus(item.status, input.status ?? null));

  return {
    items: filtered.slice(offset, offset + limit),
    total: filtered.length,
    limit,
    offset,
    counts,
  };
}

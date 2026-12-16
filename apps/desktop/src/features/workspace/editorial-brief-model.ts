import type { EditorialBrief } from "@writer-copilot/contracts";
import type { ReviewSection } from "@/features/workspace/workspace-navigation";

export interface EditorialBriefAction {
  id: "review-queue" | "editorial-signals" | "continuity" | "canon";
  title: string;
  detail: string;
  buttonLabel: string;
  target: { kind: "review"; section: ReviewSection } | { kind: "continuity" };
}

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export function canonIssueDetail(brief: EditorialBrief): string {
  const parts: string[] = [];
  if (brief.unreviewedCanonCount > 0) {
    parts.push(`${plural(brief.unreviewedCanonCount, "unreviewed record")}`);
  }
  if (brief.deferredCanonCount > 0) {
    parts.push(`${plural(brief.deferredCanonCount, "deferred record")}`);
  }
  if (brief.staleEvidenceCount > 0) {
    parts.push(`${plural(brief.staleEvidenceCount, "stale evidence link")}`);
  }
  if (brief.knowledgeConflictCount > 0) {
    parts.push(`${plural(brief.knowledgeConflictCount, "knowledge conflict")}`);
  }
  return parts.join(" · ");
}

export function editorialBriefActions(brief: EditorialBrief): EditorialBriefAction[] {
  const actions: EditorialBriefAction[] = [];
  if (brief.openReviewCount > 0) {
    actions.push({
      id: "review-queue",
      title: "Review queue",
      detail: `${plural(brief.openReviewCount, "derived item")} need${brief.openReviewCount === 1 ? "s" : ""} a decision.`,
      buttonLabel: "Open review queue",
      target: { kind: "review", section: "queue" },
    });
  }
  if (brief.openSignalCount > 0) {
    actions.push({
      id: "editorial-signals",
      title: "Editorial signals",
      detail: `${plural(brief.openSignalCount, "open signal")} on current revisions.`,
      buttonLabel: "Open signals",
      target: { kind: "review", section: "signals" },
    });
  }
  if (brief.openContinuityCount > 0) {
    actions.push({
      id: "continuity",
      title: "Continuity",
      detail: `${plural(brief.openContinuityCount, "open finding")} to confirm or dismiss.`,
      buttonLabel: "Open continuity",
      target: { kind: "continuity" },
    });
  }
  const canonTotal =
    brief.unreviewedCanonCount +
    brief.deferredCanonCount +
    brief.staleEvidenceCount +
    brief.knowledgeConflictCount;
  if (canonTotal > 0) {
    actions.push({
      id: "canon",
      title: "Canon overview",
      detail: canonIssueDetail(brief),
      buttonLabel: "Open canon overview",
      target: { kind: "review", section: "canon" },
    });
  }
  return actions;
}

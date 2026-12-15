import type {
  ContinuityPassage,
  ContinuityRecordKind,
  ContinuityRule,
  ContinuityStatus,
  ContinuityStatusFilter,
  ScanContinuityResult,
} from "@writer-copilot/contracts";
import type { SourceTarget } from "@/features/workspace/source-target";

export type RuleFilter = "all" | ContinuityRule;

export const RULE_LABELS: Record<ContinuityRule, string> = {
  factValueConflict: "Fact value conflict",
  sceneEventLocation: "Scene and event locations",
  participantDoubleBooking: "Participant double booking",
};

export const RULE_FILTERS: Array<{ value: RuleFilter; label: string }> = [
  { value: "all", label: "All rules" },
  { value: "factValueConflict", label: RULE_LABELS.factValueConflict },
  { value: "sceneEventLocation", label: RULE_LABELS.sceneEventLocation },
  { value: "participantDoubleBooking", label: RULE_LABELS.participantDoubleBooking },
];

export const STATUS_LABELS: Record<ContinuityStatus, string> = {
  possible: "Possible",
  likely: "Likely",
  confirmed: "Confirmed",
  dismissed: "Dismissed",
};

export const FILTER_STATUS_ORDER: ContinuityStatusFilter[] = [
  "open",
  "possible",
  "likely",
  "confirmed",
  "dismissed",
];

export const STATUS_FILTER_LABELS: Record<ContinuityStatusFilter, string> = {
  open: "Open",
  possible: "Possible",
  likely: "Likely",
  confirmed: "Confirmed",
  dismissed: "Dismissed",
};

export const RECORD_KIND_LABELS: Record<ContinuityRecordKind, string> = {
  fact: "Fact",
  scene: "Scene",
  event: "Event",
};

export function isOpenStatus(status: ContinuityStatus): boolean {
  return status === "possible" || status === "likely";
}

export function scanFeedback(result: ScanContinuityResult): string {
  const parts = [`${result.created} new`, `${result.updated} updated`, `${result.removed} removed`];
  if (result.unchanged > 0) parts.push(`${result.unchanged} unchanged`);
  return `Scan complete: ${parts.join(", ")}. ${result.open} open ${
    result.open === 1 ? "finding" : "findings"
  }.`;
}

export function passageContextLabel(passage: ContinuityPassage): string {
  const blocks =
    passage.endBlock !== null && passage.endBlock !== passage.blockIndex
      ? `blocks ${passage.blockIndex + 1}–${passage.endBlock + 1}`
      : `block ${passage.blockIndex + 1}`;
  return `${passage.documentTitle} · revision ${passage.revisionNumber} · ${blocks}`;
}

export function passageSourceTarget(passage: ContinuityPassage): SourceTarget {
  const hasRange = passage.charStart !== null && passage.charEnd !== null;
  return {
    documentId: passage.documentId,
    blockIndex: passage.blockIndex,
    excerpt: passage.excerpt,
    revisionId: passage.revisionId,
    charStart: passage.charStart,
    charEnd: passage.charEnd,
    surface: hasRange ? passage.excerpt : null,
  };
}

import { ExternalLink } from "lucide-react";
import type { DialogueAttribution } from "@writer-copilot/contracts";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DIALOGUE_STATUS_LABELS } from "@/features/workspace/dialogue-model";

const BASIS_LABELS: Record<DialogueAttribution["basis"], string> = {
  explicitTag: "Explicit tag",
  pronounTag: "Pronoun tag",
  noTag: "No tag",
  ambiguousTag: "Ambiguous tag",
};

const POSITION_LABELS: Record<DialogueAttribution["tagPosition"], string> = {
  before: "tag before quote",
  after: "tag after quote",
  none: "no speech tag",
};

export function DialogueRow({
  attribution,
  onOpenSource,
  onReview,
}: {
  attribution: DialogueAttribution;
  onOpenSource: (
    documentId: string,
    blockIndex: number,
    excerpt: string,
    revisionId?: string,
    charStart?: number | null,
    charEnd?: number | null,
    surface?: string | null,
  ) => void;
  onReview: () => void;
}) {
  const singleCandidate =
    attribution.status === "candidate" && attribution.candidates.length === 1
      ? attribution.candidates[0]
      : null;
  const speakerLabel =
    attribution.speakerName ??
    (attribution.status === "ambiguous"
      ? `Ambiguous match · ${attribution.candidates.length} candidates`
      : singleCandidate
        ? `Suggested: ${singleCandidate.entityName}`
        : "No speaker yet");

  return (
    <li className="px-4 py-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="eyebrow text-vermilion">Dialogue attribution</p>
          <p className="mt-1 font-mono text-micro uppercase tracking-[0.1em] text-ink">
            {attribution.documentTitle} · revision {attribution.revisionNumber} ·{" "}
            {attribution.blockId}
          </p>
        </div>
        <span
          className={cn(
            "border px-2 py-1 font-mono text-micro uppercase tracking-[0.1em]",
            attribution.status === "confirmed" && "border-moss/40 bg-moss/[0.06] text-moss",
            attribution.status === "rejected" &&
              "border-vermilion/40 bg-vermilion/[0.05] text-vermilion-deep",
            attribution.status === "ambiguous" && "border-brass/50 bg-brass/[0.06] text-brass-deep",
            (attribution.status === "candidate" || attribution.status === "unattributed") &&
              "border-rule text-ink",
          )}
        >
          {DIALOGUE_STATUS_LABELS[attribution.status]}
        </span>
      </div>

      <blockquote className="mt-3 border-l-2 border-rule-strong pl-3 font-serif text-[0.98rem] leading-relaxed text-ink">
        {attribution.quoteText}
      </blockquote>
      <p className="mt-2 font-mono text-micro uppercase tracking-[0.1em] text-ink">
        {speakerLabel}
        {attribution.addresseeName ? ` → ${attribution.addresseeName}` : ""}
      </p>
      <p className="mt-2 text-xs leading-relaxed text-ink">{attribution.explanation}</p>
      <p className="mt-1 font-mono text-micro uppercase tracking-[0.1em] text-ink">
        {BASIS_LABELS[attribution.basis]} · {POSITION_LABELS[attribution.tagPosition]}
        {attribution.tagVerb ? ` “${attribution.tagVerb}”` : ""}
      </p>
      {attribution.reviewNote ? (
        <p className="mt-2 px-2 py-1 text-meta italic text-ink">Note: {attribution.reviewNote}</p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-1">
        <Button
          size="sm"
          variant="quiet"
          onClick={() =>
            onOpenSource(
              attribution.documentId,
              attribution.blockIndex,
              attribution.excerpt,
              attribution.revisionId,
              attribution.quoteCharStart,
              attribution.quoteCharEnd,
              attribution.quoteText,
            )
          }
        >
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
          Open source
        </Button>
        <Button
          size="sm"
          variant={
            attribution.status === "confirmed" || attribution.status === "rejected"
              ? "quiet"
              : "primary"
          }
          onClick={onReview}
        >
          {attribution.status === "confirmed"
            ? "Correct attribution"
            : attribution.status === "rejected"
              ? "View decision"
              : "Review"}
        </Button>
      </div>
    </li>
  );
}

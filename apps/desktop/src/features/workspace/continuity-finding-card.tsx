import { useState } from "react";
import { AlertTriangle, ChevronDown, ExternalLink } from "lucide-react";
import type {
  ContinuityFinding,
  ContinuityPassage,
  ContinuitySide,
  ContinuityStatus,
} from "@writer-copilot/contracts";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import {
  RECORD_KIND_LABELS,
  RULE_LABELS,
  STATUS_LABELS,
  isOpenStatus,
  passageContextLabel,
  passageSourceTarget,
} from "@/features/workspace/continuity-model";

export function ContinuityStatusBadge({ status }: { status: ContinuityStatus }) {
  return (
    <span
      className={cn(
        "border px-2 py-1 font-mono text-micro uppercase tracking-[0.1em]",
        status === "likely" && "border-vermilion/40 bg-vermilion/[0.05] text-vermilion-deep",
        status === "possible" && "border-brass/50 bg-brass/[0.06] text-ink",
        status === "confirmed" && "border-moss/40 bg-moss/[0.05] text-moss",
        status === "dismissed" && "border-rule bg-paper text-ink-faint",
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

function PassageList({
  side,
  onOpenSource,
  collapseAfterTwo,
}: {
  side: ContinuitySide;
  onOpenSource: SourceOpenHandler;
  collapseAfterTwo: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const passages = side.passages;
  if (passages.length === 0) {
    return (
      <p className="mt-2 text-meta italic text-ink-soft">
        No source passage is linked to this record.
      </p>
    );
  }
  const hiddenCount = Math.max(0, passages.length - 2);
  const visible =
    collapseAfterTwo && !expanded && passages.length > 2 ? passages.slice(0, 2) : passages;

  return (
    <div className="mt-2 space-y-2">
      {visible.map((passage) => (
        <PassageItem key={passageKey(passage)} passage={passage} onOpenSource={onOpenSource} />
      ))}
      {collapseAfterTwo && hiddenCount > 0 ? (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1 text-meta text-ink-soft underline decoration-rule underline-offset-2 transition-colors hover:text-ink focus-visible:outline-vermilion"
        >
          <ChevronDown
            className={cn("h-3 w-3 transition-transform", expanded && "rotate-180")}
            aria-hidden="true"
          />
          {expanded ? "Show fewer passages" : `Show ${hiddenCount} more passages`}
        </button>
      ) : null}
    </div>
  );
}

function passageKey(passage: ContinuityPassage): string {
  return [
    passage.documentId,
    passage.revisionId,
    passage.blockIndex,
    passage.endBlock ?? "",
    passage.charStart ?? "",
    passage.charEnd ?? "",
  ].join(":");
}

function PassageItem({
  passage,
  onOpenSource,
}: {
  passage: ContinuityPassage;
  onOpenSource: SourceOpenHandler;
}) {
  return (
    <div
      className={cn(
        "border-l-2 px-3 py-2",
        passage.isStale ? "border-vermilion/60 bg-vermilion/[0.04]" : "border-rule-strong bg-paper",
      )}
    >
      <blockquote className="font-serif text-[0.88rem] leading-relaxed text-ink">
        {passage.excerpt || "Source text is unavailable."}
      </blockquote>
      <p className="mt-1 font-mono text-micro uppercase tracking-[0.08em] text-ink-soft">
        {passageContextLabel(passage)}
      </p>
      {passage.isStale ? (
        <>
          <p className="mt-2 flex items-start gap-2 text-meta leading-relaxed text-vermilion-deep">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
            <span>
              Stale source. {passage.staleReason ?? "The source text changed."} This passage cannot
              be opened.
            </span>
          </p>
          <Button
            className="mt-1"
            size="sm"
            variant="quiet"
            disabled
            title={passage.staleReason ?? "This passage is stale."}
          >
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
            Open source
          </Button>
        </>
      ) : (
        <Button
          className="mt-1"
          size="sm"
          variant="quiet"
          onClick={() => onOpenSource(passageSourceTarget(passage))}
        >
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
          Open source
        </Button>
      )}
    </div>
  );
}

export function ContinuitySideBlock({
  side,
  onOpenSource,
  collapseAfterTwo = true,
}: {
  side: ContinuitySide;
  onOpenSource: SourceOpenHandler;
  collapseAfterTwo?: boolean;
}) {
  return (
    <section
      className={cn(
        "min-w-0 border p-3",
        side.isStale ? "border-vermilion/40 bg-vermilion/[0.025]" : "border-rule bg-paper",
      )}
      aria-label={`${RECORD_KIND_LABELS[side.kind]}: ${side.title}`}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="eyebrow text-vermilion">{RECORD_KIND_LABELS[side.kind]}</span>
        {side.isStale ? (
          <span className="font-mono text-micro uppercase tracking-[0.08em] text-vermilion-deep">
            Stale record
          </span>
        ) : null}
      </div>
      <h4 className="mt-1 font-serif text-[1.02rem] leading-snug text-ink">{side.title}</h4>
      <p className="mt-1 text-xs leading-relaxed text-ink-soft">{side.summary}</p>
      <div className="mt-2 flex flex-wrap gap-1">
        <span className="border border-rule bg-paper-raised px-1.5 py-0.5 font-mono text-micro uppercase tracking-[0.06em] text-ink-soft">
          Frame: {side.frameLabel}
        </span>
        <span className="border border-rule bg-paper-raised px-1.5 py-0.5 font-mono text-micro uppercase tracking-[0.06em] text-ink-soft">
          Timeline: {side.timelineLabel}
        </span>
      </div>
      {side.isStale ? (
        <p className="mt-2 flex items-start gap-2 text-meta leading-relaxed text-vermilion-deep">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          This record is no longer confirmed and active in the project.
        </p>
      ) : null}
      <PassageList side={side} onOpenSource={onOpenSource} collapseAfterTwo={collapseAfterTwo} />
    </section>
  );
}

export function ContinuityFindingCard({
  finding,
  onOpenSource,
  onReview,
}: {
  finding: ContinuityFinding;
  onOpenSource: SourceOpenHandler;
  onReview: (finding: ContinuityFinding) => void;
}) {
  const open = isOpenStatus(finding.status);
  return (
    <article className="border border-rule bg-paper-raised p-3" aria-label={finding.title}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="eyebrow text-vermilion">{RULE_LABELS[finding.rule]}</p>
          <h4 className="mt-1 font-serif text-lg leading-snug text-ink">{finding.title}</h4>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1">
          {finding.isStale ? (
            <span className="border border-vermilion/50 bg-vermilion/[0.05] px-2 py-1 font-mono text-micro uppercase tracking-[0.1em] text-vermilion-deep">
              Stale record
            </span>
          ) : null}
          <ContinuityStatusBadge status={finding.status} />
        </div>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-ink">{finding.explanation}</p>

      <div className="mt-3 grid gap-2 md:grid-cols-2">
        <ContinuitySideBlock side={finding.sideA} onOpenSource={onOpenSource} />
        <ContinuitySideBlock side={finding.sideB} onOpenSource={onOpenSource} />
      </div>

      {finding.reviewNote ? (
        <p className="mt-2 border-l-2 border-rule px-3 text-meta italic leading-relaxed text-ink-soft">
          Review note: {finding.reviewNote}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-meta text-ink-soft">
          {open ? "Unreviewed. Decisions are final." : "Decision recorded and kept across scans."}
        </span>
        <Button size="sm" variant={open ? "primary" : "outline"} onClick={() => onReview(finding)}>
          {open ? "Review finding" : "View decision"}
        </Button>
      </div>
    </article>
  );
}

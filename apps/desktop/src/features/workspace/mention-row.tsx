import { ArrowUpRight, Check, CircleHelp, Flag, ScanSearch } from "lucide-react";
import type { EntityMention, MentionStatus } from "@writer-copilot/contracts";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const MENTION_STATUS_LABELS: Record<MentionStatus, string> = {
  unresolved: "Unresolved",
  candidate: "Candidate",
  ambiguous: "Ambiguous",
  confirmed: "Confirmed",
  rejected: "Rejected",
};

const STATUS_CLASSES: Record<MentionStatus, string> = {
  unresolved: "border-rule bg-paper text-ink-soft",
  candidate: "border-amber-700/30 bg-amber-700/[0.07] text-amber-900",
  ambiguous: "border-vermilion/30 bg-vermilion/[0.06] text-vermilion-deep",
  confirmed: "border-emerald-800/30 bg-emerald-800/[0.06] text-emerald-900",
  rejected: "border-rule bg-rule/20 text-ink-faint line-through",
};

const STATUS_ICONS = {
  unresolved: CircleHelp,
  candidate: ScanSearch,
  ambiguous: Flag,
  confirmed: Check,
  rejected: Flag,
} as const;

export function MentionStatusBadge({ status }: { status: MentionStatus }) {
  const Icon = STATUS_ICONS[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[0.65rem] uppercase tracking-[0.12em]",
        STATUS_CLASSES[status],
      )}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {MENTION_STATUS_LABELS[status]}
    </span>
  );
}

export function MentionRow({
  mention,
  onReview,
  onSource,
}: {
  mention: EntityMention;
  onReview: (mention: EntityMention) => void;
  onSource: (mention: EntityMention) => void;
}) {
  const excerptChars = [...mention.excerpt];
  const surfaceLength = [...mention.surface].length;
  const before = excerptChars.slice(0, mention.excerptStart).join("");
  const marked = excerptChars
    .slice(mention.excerptStart, mention.excerptStart + surfaceLength)
    .join("");
  const after = excerptChars.slice(mention.excerptStart + surfaceLength).join("");
  const canReview = mention.status !== "rejected";
  const confirmed = mention.candidates.find(
    (candidate) => candidate.entityId === mention.confirmedEntityId,
  );

  return (
    <article className="border border-rule bg-paper-raised p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <MentionStatusBadge status={mention.status} />
            <span className="font-mono text-[0.65rem] uppercase tracking-[0.1em] text-ink-faint">
              {mention.documentTitle} · revision {mention.revisionNumber} · block{" "}
              {mention.blockIndex + 1}
            </span>
          </div>
          <p className="mt-2 font-serif text-lg leading-snug text-ink">
            “{before}
            <mark className="bg-vermilion/15 px-0.5 text-ink">{marked}</mark>
            {after}”
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onSource(mention)}
            aria-label={`Open source for ${mention.surface}`}
            title="Open source"
          >
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            Source
          </Button>
          {canReview ? (
            <Button size="sm" variant="outline" onClick={() => onReview(mention)}>
              {mention.status === "confirmed" ? "Change decision" : "Review"}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.72rem] text-ink-soft">
        {confirmed ? (
          <span>
            Confirmed as <strong className="font-medium text-ink">{confirmed.entityName}</strong>
          </span>
        ) : mention.candidates.length > 0 ? (
          <span>
            {mention.candidates.length === 1
              ? "One possible entity"
              : `${mention.candidates.length} possible entities`}
          </span>
        ) : (
          <span>No active candidate. Confirm a new match in a later pass.</span>
        )}
        {mention.reviewNote ? <span>Note: {mention.reviewNote}</span> : null}
      </div>

      {mention.candidates.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Mention candidates">
          {mention.candidates.map((candidate) => (
            <li
              key={candidate.entityId}
              className="flex items-center gap-2 border border-rule bg-paper px-2 py-1 text-[0.72rem] text-ink-soft"
            >
              <span className="font-medium text-ink">{candidate.entityName}</span>
              <span className="font-mono text-[0.65rem] uppercase tracking-[0.1em] text-ink-faint">
                {candidate.entityKind} · {candidate.matchKind}
              </span>
              {candidate.entityArchived ? (
                <span className="font-mono text-[0.65rem] uppercase tracking-[0.1em] text-vermilion-deep">
                  archived
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}

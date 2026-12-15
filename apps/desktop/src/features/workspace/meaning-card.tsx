import type { FactReviewStatus, MeaningRecord } from "@writer-copilot/contracts";
import { Archive, Check, Clock3, Link2, Pencil, Sparkles, XCircle } from "lucide-react";
import { formatNumber } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { EvidenceCard } from "@/features/workspace/evidence-card";
import { StatusBadge } from "@/features/workspace/scene-event-shared";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import {
  formatMeaningValidity,
  MEANING_KIND_LABELS,
  MEANING_TARGET_KIND_LABELS,
} from "@/features/workspace/meaning-model";
import { WORLD_RULE_CERTAINTY_LABELS } from "@/features/workspace/world-rules-model";

export function MeaningCard({
  record,
  busy,
  onEdit,
  onReview,
  onSupersede,
  onArchive,
  onAttachEvidence,
  onRemoveEvidence,
  onOpenSource,
}: {
  record: MeaningRecord;
  busy: boolean;
  onEdit: () => void;
  onReview: (status: FactReviewStatus) => void;
  onSupersede: () => void;
  onArchive: () => void;
  onAttachEvidence: () => void;
  onRemoveEvidence: (evidenceId: string) => void;
  onOpenSource: SourceOpenHandler;
}) {
  const terminal = record.reviewStatus === "superseded";
  const locked = terminal || Boolean(record.archivedAt);
  const validity = formatMeaningValidity(record.validFrom, record.validTo);
  const meta = [
    `Frame · ${record.frameLabel}`,
    record.timelineLabel ? `Timeline · ${record.timelineLabel}` : null,
    validity,
    `Author-entered · ${formatNumber(record.targets.length)} target${record.targets.length === 1 ? "" : "s"}`,
  ].filter((entry): entry is string => Boolean(entry));

  return (
    <li
      aria-label={`Meaning record: ${record.title}`}
      className="border border-rule bg-paper-raised/40 p-4"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="border border-rule-strong px-2 py-0.5 font-sans text-meta text-ink">
          {MEANING_KIND_LABELS[record.kind]}
        </span>
        <span className="border border-rule px-2 py-0.5 font-sans text-meta text-ink-soft">
          {WORLD_RULE_CERTAINTY_LABELS[record.certainty]}
        </span>
        <StatusBadge status={record.reviewStatus} />
      </div>
      <h3 className="mt-3 font-serif text-[1.25rem] leading-tight text-ink">{record.title}</h3>
      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">
        {record.statement}
      </p>
      <div className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-meta text-ink-faint">
        {meta.map((entry, index) => (
          <span key={entry}>
            {entry}
            {index < meta.length - 1 ? " ·" : null}
          </span>
        ))}
      </div>
      {record.labels.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-1" aria-label="Meaning labels">
          {record.labels.map((label) => (
            <li
              key={label}
              className="border border-rule px-2 py-0.5 font-mono text-micro uppercase tracking-[0.08em] text-ink-soft"
            >
              {label}
            </li>
          ))}
        </ul>
      ) : null}

      {record.targets.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-1" aria-label="Linked meaning targets">
          {record.targets.map((target) => (
            <li
              key={`${target.kind}:${target.id}`}
              className="border border-rule px-2 py-0.5 text-meta text-ink-soft"
            >
              {MEANING_TARGET_KIND_LABELS[target.kind]} · {target.title}
              {target.archived ? " (archived)" : ""}
            </li>
          ))}
        </ul>
      ) : null}

      {!locked ? (
        <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-rule/70 pt-3">
          <Button size="sm" variant="quiet" onClick={onEdit} disabled={busy}>
            <Pencil className="h-3 w-3" aria-hidden="true" />
            Edit
          </Button>
          {record.reviewStatus !== "confirmed" ? (
            <Button size="sm" variant="quiet" onClick={() => onReview("confirmed")} disabled={busy}>
              <Check className="h-3 w-3" aria-hidden="true" />
              Confirm
            </Button>
          ) : null}
          {record.reviewStatus !== "rejected" ? (
            <Button size="sm" variant="quiet" onClick={() => onReview("rejected")} disabled={busy}>
              <XCircle className="h-3 w-3" aria-hidden="true" />
              Reject
            </Button>
          ) : null}
          {record.reviewStatus !== "deferred" ? (
            <Button size="sm" variant="quiet" onClick={() => onReview("deferred")} disabled={busy}>
              <Clock3 className="h-3 w-3" aria-hidden="true" />
              Defer
            </Button>
          ) : null}
          <Button size="sm" variant="quiet" onClick={onSupersede} disabled={busy}>
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Supersede
          </Button>
          <Button
            size="sm"
            variant="quiet"
            className="ml-auto text-vermilion"
            onClick={onArchive}
            disabled={busy}
          >
            <Archive className="h-3 w-3" aria-hidden="true" />
            Archive
          </Button>
        </div>
      ) : (
        <p className="mt-3 border-t border-rule/70 pt-3 text-meta text-ink-faint">
          {terminal
            ? "Superseded meaning records are read-only."
            : "Archived meaning records are read-only."}
        </p>
      )}

      {record.reviewNote ? (
        <p className="mt-2 text-meta text-ink-soft">Review note · {record.reviewNote}</p>
      ) : null}

      <div className="mt-4 border-t border-rule/70 pt-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="eyebrow text-ink-faint">
            Evidence · {formatNumber(record.evidence.length)}
          </h4>
          {!locked ? (
            <Button size="sm" variant="quiet" onClick={onAttachEvidence}>
              <Link2 className="h-3 w-3" aria-hidden="true" />
              Attach
            </Button>
          ) : null}
        </div>
        {record.evidence.length === 0 ? (
          <p className="mt-1 text-meta text-ink-faint">
            Author-entered. No source passage attached.
          </p>
        ) : (
          <ul className="mt-2 space-y-3">
            {record.evidence.map((evidence) => (
              <EvidenceCard
                key={evidence.id}
                evidence={evidence}
                removable={!locked}
                onRemove={() => onRemoveEvidence(evidence.id)}
                onOpenSource={onOpenSource}
              />
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

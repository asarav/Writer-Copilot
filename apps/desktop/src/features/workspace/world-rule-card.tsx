import type { FactReviewStatus, WorldRule } from "@writer-copilot/contracts";
import { Archive, Check, Clock3, Pencil, Plus, Sparkles, XCircle } from "lucide-react";
import { formatNumber } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { EvidenceCard } from "@/features/workspace/evidence-card";
import { StatusBadge } from "@/features/workspace/scene-event-shared";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import {
  WORLD_RULE_CERTAINTY_LABELS,
  WORLD_RULE_KIND_LABELS,
} from "@/features/workspace/world-rules-model";

export function WorldRuleCard({
  rule,
  onEdit,
  onReview,
  onSupersede,
  onArchive,
  onAddException,
  onEditException,
  onArchiveException,
  onAddInterpretation,
  onEditInterpretation,
  onArchiveInterpretation,
  onAttachEvidence,
  onRemoveEvidence,
  onOpenSource,
  busy,
}: {
  rule: WorldRule;
  onEdit: () => void;
  onReview: (status: FactReviewStatus) => void;
  onSupersede: () => void;
  onArchive: () => void;
  onAddException: () => void;
  onEditException: (exception: WorldRule["exceptions"][number]) => void;
  onArchiveException: (exception: WorldRule["exceptions"][number]) => void;
  onAddInterpretation: () => void;
  onEditInterpretation: (interpretation: WorldRule["interpretations"][number]) => void;
  onArchiveInterpretation: (interpretation: WorldRule["interpretations"][number]) => void;
  onAttachEvidence: () => void;
  onRemoveEvidence: (evidenceId: string) => void;
  onOpenSource: SourceOpenHandler;
  busy: boolean;
}) {
  const terminal = rule.reviewStatus === "superseded";
  const locked = terminal || Boolean(rule.archivedAt);
  const meta = [
    `Frame · ${rule.frameLabel}`,
    rule.timelineLabel ? `Timeline · ${rule.timelineLabel}` : null,
    rule.validFrom || rule.validTo
      ? `Valid · ${rule.validFrom ?? "…"}${rule.validTo ? ` to ${rule.validTo}` : ""}`
      : null,
    `Author-entered · ${formatNumber(rule.exceptions.length)} exception${rule.exceptions.length === 1 ? "" : "s"}`,
  ].filter((entry): entry is string => Boolean(entry));
  return (
    <li
      aria-label={`World rule: ${rule.title}`}
      className="border border-rule bg-paper-raised/40 p-4"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="border border-rule-strong px-2 py-0.5 font-sans text-meta text-ink">
          {WORLD_RULE_KIND_LABELS[rule.kind]}
        </span>
        <span className="border border-rule px-2 py-0.5 font-sans text-meta text-ink-soft">
          {rule.scope === "entity"
            ? `Scope · ${rule.scopeEntityName ?? "Entity"}`
            : rule.scope === "custom"
              ? `Scope · ${rule.scopeCustomText}`
              : "Scope · Global"}
        </span>
        <span className="border border-rule px-2 py-0.5 font-sans text-meta text-ink-soft">
          {WORLD_RULE_CERTAINTY_LABELS[rule.certainty]}
        </span>
        <StatusBadge status={rule.reviewStatus} />
      </div>
      <h3 className="mt-3 font-serif text-[1.25rem] leading-tight text-ink">{rule.title}</h3>
      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">
        {rule.statement}
      </p>
      <div className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-meta text-ink-faint">
        {meta.map((entry, index) => (
          <span key={entry}>
            {entry}
            {index < meta.length - 1 ? " ·" : null}
          </span>
        ))}
      </div>

      {!locked ? (
        <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-rule/70 pt-3">
          <Button size="sm" variant="quiet" onClick={onEdit} disabled={busy}>
            <Pencil className="h-3 w-3" aria-hidden="true" />
            Edit
          </Button>
          {rule.reviewStatus !== "confirmed" ? (
            <Button size="sm" variant="quiet" onClick={() => onReview("confirmed")} disabled={busy}>
              <Check className="h-3 w-3" aria-hidden="true" />
              Confirm
            </Button>
          ) : null}
          {rule.reviewStatus !== "rejected" ? (
            <Button size="sm" variant="quiet" onClick={() => onReview("rejected")} disabled={busy}>
              <XCircle className="h-3 w-3" aria-hidden="true" />
              Reject
            </Button>
          ) : null}
          {rule.reviewStatus !== "deferred" ? (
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
          Superseded rules are read-only.
        </p>
      )}

      <div className="mt-4 border-t border-rule/70 pt-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="eyebrow text-ink-faint">
            Exceptions · {formatNumber(rule.exceptions.length)}
          </h4>
          {!locked ? (
            <Button size="sm" variant="quiet" onClick={onAddException}>
              <Plus className="h-3 w-3" aria-hidden="true" />
              Add exception
            </Button>
          ) : null}
        </div>
        {rule.exceptions.length === 0 ? (
          <p className="mt-1 text-meta text-ink-faint">No exceptions recorded.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {rule.exceptions.map((exception) => (
              <li key={exception.id} className="border border-rule/70 px-3 py-2">
                <p className="whitespace-pre-wrap text-sm text-ink">{exception.description}</p>
                <p className="mt-1 text-meta text-ink-faint">
                  {[
                    exception.scopeEntityName ? `Applies to ${exception.scopeEntityName}` : null,
                    exception.eventTitle ? `At ${exception.eventTitle}` : null,
                    exception.validFrom || exception.validTo
                      ? `Valid · ${exception.validFrom ?? "…"}${exception.validTo ? ` to ${exception.validTo}` : ""}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Applies within the rule's own frame and timeline."}
                </p>
                {!locked ? (
                  <div className="mt-1 flex gap-1">
                    <Button size="sm" variant="quiet" onClick={() => onEditException(exception)}>
                      Edit exception
                    </Button>
                    <Button size="sm" variant="quiet" onClick={() => onArchiveException(exception)}>
                      Archive exception
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-4 border-t border-rule/70 pt-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="eyebrow text-ink-faint">
            Interpretations · {formatNumber(rule.interpretations.length)}
          </h4>
          {!locked ? (
            <Button size="sm" variant="quiet" onClick={onAddInterpretation}>
              <Plus className="h-3 w-3" aria-hidden="true" />
              Add interpretation
            </Button>
          ) : null}
        </div>
        {rule.interpretations.length === 0 ? (
          <p className="mt-1 text-meta text-ink-faint">No interpretations recorded.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {rule.interpretations.map((entry) => (
              <li key={entry.id} className="border border-rule/70 px-3 py-2">
                <p className="font-serif text-sm text-ink">{entry.label}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-ink-soft">
                  {entry.interpretation}
                </p>
                <p className="mt-1 text-meta text-ink-faint">
                  {WORLD_RULE_CERTAINTY_LABELS[entry.certainty]}
                  {entry.sourceEntityName ? ` · Source entity · ${entry.sourceEntityName}` : ""}
                </p>
                {!locked ? (
                  <div className="mt-1 flex gap-1">
                    <Button size="sm" variant="quiet" onClick={() => onEditInterpretation(entry)}>
                      Edit interpretation
                    </Button>
                    <Button
                      size="sm"
                      variant="quiet"
                      onClick={() => onArchiveInterpretation(entry)}
                    >
                      Archive interpretation
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-4 border-t border-rule/70 pt-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="eyebrow text-ink-faint">
            Evidence · {formatNumber(rule.evidence.length)}
          </h4>
          {!locked ? (
            <Button size="sm" variant="quiet" onClick={onAttachEvidence}>
              Attach
            </Button>
          ) : null}
        </div>
        {rule.evidence.length === 0 ? (
          <p className="mt-2 text-meta text-ink-faint">
            Author-entered. No source passage attached.
          </p>
        ) : (
          <ul className="mt-2 space-y-3">
            {rule.evidence.map((evidence) => (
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

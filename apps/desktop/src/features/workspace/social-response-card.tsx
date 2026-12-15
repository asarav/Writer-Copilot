import type { FactReviewStatus, SocialResponse } from "@writer-copilot/contracts";
import { Archive, Check, Clock3, Link2, Pencil, Sparkles, XCircle } from "lucide-react";
import { formatNumber } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { EvidenceCard } from "@/features/workspace/evidence-card";
import { StatusBadge } from "@/features/workspace/scene-event-shared";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import {
  SOCIAL_RESPONSE_STANCE_LABELS,
  WORLD_RULE_CERTAINTY_LABELS,
} from "@/features/workspace/world-rules-model";

export function SocialResponseCard({
  response,
  mode,
  locked,
  cardRef,
  editRef,
  reviewPending,
  onEdit,
  onReview,
  onSupersede,
  onArchive,
  onAttach,
  onRemoveEvidence,
  onOpenSource,
}: {
  response: SocialResponse;
  mode: "event" | "entity";
  locked: boolean;
  cardRef: (node: HTMLLIElement | null) => void;
  editRef: (node: HTMLButtonElement | null) => void;
  reviewPending: boolean;
  onEdit: () => void;
  onReview: (status: FactReviewStatus) => void;
  onSupersede: () => void;
  onArchive: () => void;
  onAttach: () => void;
  onRemoveEvidence: (evidenceId: string) => void;
  onOpenSource: SourceOpenHandler;
}) {
  const terminal = response.reviewStatus === "superseded";
  const rowLocked = locked || terminal;
  return (
    <li
      ref={cardRef}
      tabIndex={-1}
      aria-label={`Social response from ${response.responderLabel}: ${response.summary}`}
      className="border border-rule bg-paper-raised/40 p-4 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="border border-rule-strong px-2 py-0.5 font-sans text-meta text-ink">
          {SOCIAL_RESPONSE_STANCE_LABELS[response.stance]}
        </span>
        <span className="border border-rule px-2 py-0.5 font-sans text-meta text-ink-soft">
          {WORLD_RULE_CERTAINTY_LABELS[response.certainty]}
        </span>
        <StatusBadge status={response.reviewStatus} />
      </div>
      <h4 className="mt-3 font-serif text-[1.2rem] leading-tight text-ink">
        {response.responderLabel}
        {response.responderEntityName && response.responderEntityName !== response.responderLabel
          ? ` · ${response.responderEntityName}`
          : ""}
      </h4>
      {response.parentEntityName ? (
        <p className="mt-1 text-meta text-ink-faint">
          Within or part of · {response.parentEntityName}
        </p>
      ) : null}
      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">
        {response.summary}
      </p>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
        {response.affectedPopulation ? (
          <div>
            <dt className="eyebrow text-ink-faint">Affected population</dt>
            <dd className="mt-1 text-ink-soft">{response.affectedPopulation}</dd>
          </div>
        ) : null}
        {response.incentives ? (
          <div>
            <dt className="eyebrow text-ink-faint">Incentives</dt>
            <dd className="mt-1 text-ink-soft">{response.incentives}</dd>
          </div>
        ) : null}
        {response.informationAccess ? (
          <div>
            <dt className="eyebrow text-ink-faint">What they know</dt>
            <dd className="mt-1 text-ink-soft">{response.informationAccess}</dd>
          </div>
        ) : null}
      </dl>
      <p className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-meta text-ink-faint">
        {[
          mode === "entity" ? `At event · ${response.eventTitle}` : null,
          `Frame · ${response.frameLabel}`,
          response.timelineLabel ? `Timeline · ${response.timelineLabel}` : null,
          response.validFrom || response.validTo
            ? `Valid · ${response.validFrom ?? "…"}${response.validTo ? ` to ${response.validTo}` : ""}`
            : null,
        ]
          .filter(Boolean)
          .map((entry) => (
            <span key={entry}>{entry}</span>
          ))}
      </p>
      {!rowLocked ? (
        <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-rule/70 pt-3">
          <Button ref={editRef} size="sm" variant="quiet" onClick={onEdit}>
            <Pencil className="h-3 w-3" aria-hidden="true" />
            Edit
          </Button>
          {response.reviewStatus !== "confirmed" ? (
            <Button
              size="sm"
              variant="quiet"
              onClick={() => onReview("confirmed")}
              disabled={reviewPending}
            >
              <Check className="h-3 w-3" aria-hidden="true" />
              Confirm
            </Button>
          ) : null}
          {response.reviewStatus !== "rejected" ? (
            <Button
              size="sm"
              variant="quiet"
              onClick={() => onReview("rejected")}
              disabled={reviewPending}
            >
              <XCircle className="h-3 w-3" aria-hidden="true" />
              Reject
            </Button>
          ) : null}
          {response.reviewStatus !== "deferred" ? (
            <Button
              size="sm"
              variant="quiet"
              onClick={() => onReview("deferred")}
              disabled={reviewPending}
            >
              <Clock3 className="h-3 w-3" aria-hidden="true" />
              Defer
            </Button>
          ) : null}
          <Button size="sm" variant="quiet" onClick={onSupersede} disabled={reviewPending}>
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Supersede
          </Button>
          <Button size="sm" variant="quiet" className="ml-auto text-vermilion" onClick={onArchive}>
            <Archive className="h-3 w-3" aria-hidden="true" />
            Archive
          </Button>
        </div>
      ) : terminal && !locked ? (
        <p className="mt-3 border-t border-rule/70 pt-3 text-meta text-ink-faint">
          Superseded responses are read-only.
        </p>
      ) : null}
      <div className="mt-3 border-t border-rule/70 pt-3">
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow text-ink-faint">
            Evidence · {formatNumber(response.evidence.length)}
          </p>
          {!rowLocked ? (
            <Button size="sm" variant="quiet" onClick={onAttach}>
              <Link2 className="h-3 w-3" aria-hidden="true" />
              Attach
            </Button>
          ) : null}
        </div>
        {response.evidence.length === 0 ? (
          <p className="mt-2 text-meta text-ink-faint">
            Author-entered. No source passage attached.
          </p>
        ) : (
          <ul className="mt-2 space-y-3">
            {response.evidence.map((evidence) => (
              <EvidenceCard
                key={evidence.id}
                evidence={evidence}
                removable={!rowLocked}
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

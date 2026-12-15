import { useRef, useState } from "react";
import { Archive, Ban, Check, Clock3, Link2, Pencil, XCircle } from "lucide-react";
import type { FactReviewStatus, WorldTransition } from "@writer-copilot/contracts";
import { formatDate, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import { EvidenceCard } from "@/features/workspace/evidence-card";
import { REVIEW_LABELS } from "@/features/workspace/entity-model";
import {
  WORLD_TRANSITION_BASIS_CLASSES,
  WORLD_TRANSITION_BASIS_LABELS,
  WORLD_TRANSITION_CATEGORY_LABELS,
  WORLD_TRANSITION_CERTAINTY_LABELS,
  WORLD_TRANSITION_DIRECTNESS_LABELS,
  WORLD_TRANSITION_TIMING_LABELS,
} from "@/features/workspace/world-transition-model";

export function WorldTransitionCard({
  transition,
  mode,
  locked,
  reviewPending,
  archivePending,
  onEdit,
  onReview,
  onArchive,
  onAttachEvidence,
  onRemoveEvidence,
  onOpenSource,
  cardRef,
  editRef,
  ruleNote,
}: {
  transition: WorldTransition;
  mode: "entity" | "event";
  locked: boolean;
  reviewPending: boolean;
  archivePending: boolean;
  onEdit: () => void;
  onReview: (status: FactReviewStatus) => void;
  onArchive: () => void;
  onAttachEvidence: () => void;
  onRemoveEvidence: (evidenceId: string) => void;
  onOpenSource: SourceOpenHandler;
  cardRef: (node: HTMLLIElement | null) => void;
  editRef: (node: HTMLButtonElement | null) => void;
  ruleNote?: string;
}) {
  const [supersedeOpen, setSupersedeOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const focusEdit = () => {
    window.setTimeout(() => editButtonRef.current?.focus(), 0);
  };
  const terminal = transition.reviewStatus === "superseded";
  const context = [
    transition.timelineLabel ? `Timeline · ${transition.timelineLabel}` : null,
    transition.validFrom || transition.validTo
      ? `Valid · ${transition.validFrom ?? "…"}${
          transition.validTo ? ` to ${transition.validTo}` : ""
        }`
      : null,
  ].filter((entry): entry is string => Boolean(entry));
  const metaLine = [
    mode === "entity" ? `Triggered by event · ${transition.eventTitle}` : null,
    mode === "event" ? `Affected · ${transition.affectedEntityName}` : null,
    `Frame · ${transition.frameLabel}`,
    ...context,
    `Author-entered · ${formatDate(transition.createdAt)}`,
  ].filter((entry): entry is string => Boolean(entry));

  return (
    <li
      ref={cardRef}
      tabIndex={-1}
      aria-label={`World change for ${transition.affectedEntityName}: ${transition.priorState} to ${transition.newState}`}
      className="border border-rule bg-paper-raised/40 p-4 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="border border-rule-strong px-2 py-0.5 font-sans text-meta text-ink">
          {WORLD_TRANSITION_TIMING_LABELS[transition.timing]}
        </span>
        <span
          className={cn(
            "border px-2 py-0.5 font-sans text-meta",
            WORLD_TRANSITION_BASIS_CLASSES[transition.basis],
          )}
        >
          {WORLD_TRANSITION_BASIS_LABELS[transition.basis]}
        </span>
        <span className="border border-rule px-2 py-0.5 font-sans text-meta text-ink-soft">
          {REVIEW_LABELS[transition.reviewStatus]}
        </span>
        <span className="ml-auto font-sans text-meta text-ink-faint">
          {WORLD_TRANSITION_CATEGORY_LABELS[transition.consequenceCategory]} consequence ·{" "}
          {WORLD_TRANSITION_DIRECTNESS_LABELS[transition.directness]} ·{" "}
          {WORLD_TRANSITION_CERTAINTY_LABELS[transition.certainty]} certainty
        </span>
      </div>

      <div className="mt-3 border-l-2 border-rule-strong pl-3">
        <p className="eyebrow text-ink-faint">Prior state → new state</p>
        <p className="mt-1 whitespace-pre-wrap font-serif text-sm leading-relaxed text-ink-soft">
          {transition.priorState}
        </p>
        <p className="my-1 font-sans text-meta text-ink-faint">→ New state</p>
        <p className="whitespace-pre-wrap font-serif text-sm leading-relaxed text-ink">
          {transition.newState}
        </p>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-2 gap-y-1 font-sans text-meta text-ink-faint">
        {metaLine.map((entry, index) => (
          <span key={entry}>
            {entry}
            {index < metaLine.length - 1 ? " ·" : null}
          </span>
        ))}
      </div>

      {transition.reviewNote ? (
        <p className="mt-2 text-meta leading-relaxed text-ink-soft">
          Review note: {transition.reviewNote}
        </p>
      ) : null}

      {ruleNote ? (
        <p className="mt-3 border-l-2 border-brass bg-brass/[0.06] px-3 py-2 text-meta leading-relaxed text-ink-soft">
          <span className="font-mono text-micro uppercase tracking-[0.1em] text-brass-deep">
            Rule note ·{" "}
          </span>
          {ruleNote}
        </p>
      ) : null}

      {locked ? (
        <p className="mt-3 text-meta leading-relaxed text-ink-faint">
          This record is archived. Its history stays readable but cannot be changed.
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-1">
          <Button
            ref={(node) => {
              editButtonRef.current = node;
              editRef(node);
            }}
            size="sm"
            variant="ghost"
            onClick={onEdit}
            disabled={reviewPending || archivePending || terminal}
          >
            <Pencil className="h-3 w-3" aria-hidden="true" />
            Edit
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onReview("confirmed")}
            disabled={reviewPending || terminal || transition.reviewStatus === "confirmed"}
          >
            <Check className="h-3 w-3" aria-hidden="true" />
            Confirm
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onReview("rejected")}
            disabled={reviewPending || terminal || transition.reviewStatus === "rejected"}
          >
            <XCircle className="h-3 w-3" aria-hidden="true" />
            Reject
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onReview("deferred")}
            disabled={reviewPending || terminal || transition.reviewStatus === "deferred"}
          >
            <Clock3 className="h-3 w-3" aria-hidden="true" />
            Defer
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setSupersedeOpen(true)}
            disabled={reviewPending || terminal}
          >
            <Ban className="h-3 w-3" aria-hidden="true" />
            Supersede
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setArchiveOpen(true)}
            disabled={archivePending}
          >
            <Archive className="h-3 w-3" aria-hidden="true" />
            Archive
          </Button>
        </div>
      )}

      {terminal && !locked ? (
        <p className="mt-2 text-meta leading-relaxed text-ink-faint">
          This world change is kept as history. It cannot be edited, reviewed, or given new
          evidence.
        </p>
      ) : null}

      <div className="mt-3 border-t border-rule/70 pt-3">
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow text-ink-faint">
            Evidence · {formatNumber(transition.evidence.length)}
          </p>
          {!terminal && !locked ? (
            <Button size="sm" variant="quiet" onClick={onAttachEvidence}>
              <Link2 className="h-3 w-3" aria-hidden="true" />
              Attach
            </Button>
          ) : null}
        </div>
        {transition.evidence.length === 0 ? (
          <p className="mt-2 text-meta text-ink-faint">
            Author-entered. No source passage attached.
          </p>
        ) : (
          <ul className="mt-2 space-y-3">
            {transition.evidence.map((evidence) => (
              <EvidenceCard
                key={evidence.id}
                evidence={evidence}
                removable={!terminal && !locked}
                onRemove={() => onRemoveEvidence(evidence.id)}
                onOpenSource={onOpenSource}
              />
            ))}
          </ul>
        )}
      </div>

      <Dialog
        open={supersedeOpen}
        onOpenChange={(next) => {
          setSupersedeOpen(next);
          if (!next) focusEdit();
        }}
      >
        <DialogContent
          aria-describedby={`supersede-world-transition-description-${transition.id}`}
          onCloseAutoFocus={(closeEvent) => {
            closeEvent.preventDefault();
            editButtonRef.current?.focus();
          }}
        >
          <DialogHeader>
            <p className="eyebrow text-vermilion">Terminal review</p>
            <DialogTitle>Supersede this world change?</DialogTitle>
            <DialogDescription id={`supersede-world-transition-description-${transition.id}`}>
              A superseded world change stays in the project as history. It cannot be edited,
              reviewed, or given new evidence again.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-6">
            <Button
              variant="ghost"
              onClick={() => {
                setSupersedeOpen(false);
                focusEdit();
              }}
              disabled={reviewPending}
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                setSupersedeOpen(false);
                onReview("superseded");
              }}
              disabled={reviewPending}
              autoFocus
            >
              Supersede change
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={archiveOpen}
        onOpenChange={(next) => {
          setArchiveOpen(next);
          if (!next) focusEdit();
        }}
      >
        <DialogContent
          aria-describedby={`archive-world-transition-description-${transition.id}`}
          onCloseAutoFocus={(closeEvent) => {
            closeEvent.preventDefault();
            editButtonRef.current?.focus();
          }}
        >
          <DialogHeader>
            <p className="eyebrow text-vermilion">Keep the history</p>
            <DialogTitle>Archive this world change?</DialogTitle>
            <DialogDescription id={`archive-world-transition-description-${transition.id}`}>
              It leaves the active list. Its evidence and review history stay in the project record.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-6">
            <Button
              variant="ghost"
              onClick={() => {
                setArchiveOpen(false);
                focusEdit();
              }}
              disabled={archivePending}
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                setArchiveOpen(false);
                onArchive();
              }}
              disabled={archivePending}
              autoFocus
            >
              {archivePending ? "Archiving…" : "Archive change"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}

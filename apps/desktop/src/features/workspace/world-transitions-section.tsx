import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Ban, Check, Clock3, Link2, Loader2, Pencil, Plus, XCircle } from "lucide-react";
import { toast } from "sonner";
import type {
  DocumentSummary,
  EntitySummary,
  FactReviewStatus,
  NarrativeEvent,
  WorldTransition,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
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
import { EvidenceDialog } from "@/features/workspace/entity-dialogs";
import { REVIEW_LABELS } from "@/features/workspace/entity-model";
import { WorldTransitionDialog } from "@/features/workspace/world-transition-dialog";
import {
  WORLD_TRANSITION_BASIS_CLASSES,
  WORLD_TRANSITION_BASIS_LABELS,
  WORLD_TRANSITION_CATEGORY_LABELS,
  WORLD_TRANSITION_CERTAINTY_LABELS,
  WORLD_TRANSITION_DIRECTNESS_LABELS,
  WORLD_TRANSITION_TIMING_LABELS,
} from "@/features/workspace/world-transition-model";

export function EntityWorldHistorySection({
  entity,
  documents,
  onOpenSource,
}: {
  entity: EntitySummary;
  documents: DocumentSummary[];
  onOpenSource: SourceOpenHandler;
}) {
  if (entity.kind !== "location" && entity.kind !== "organization") return null;
  return (
    <WorldTransitionsSection
      mode="entity"
      entity={entity}
      documents={documents}
      onOpenSource={onOpenSource}
    />
  );
}

export function EventWorldConsequencesSection({
  event,
  documents,
  onOpenSource,
}: {
  event: NarrativeEvent;
  documents: DocumentSummary[];
  onOpenSource: SourceOpenHandler;
}) {
  return (
    <WorldTransitionsSection
      mode="event"
      event={event}
      documents={documents}
      onOpenSource={onOpenSource}
    />
  );
}

function WorldTransitionsSection({
  mode,
  entity,
  event,
  documents,
  onOpenSource,
}: {
  mode: "entity" | "event";
  entity?: EntitySummary;
  event?: NarrativeEvent;
  documents: DocumentSummary[];
  onOpenSource: SourceOpenHandler;
}) {
  const queryClient = useQueryClient();
  const [dialogTarget, setDialogTarget] = useState<{ transition?: WorldTransition } | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<WorldTransition | null>(null);
  const [supersedeTarget, setSupersedeTarget] = useState<WorldTransition | null>(null);
  const [evidenceTarget, setEvidenceTarget] = useState<WorldTransition | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const editRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const cardRefs = useRef<Record<string, HTMLLIElement | null>>({});

  const entityId = entity?.id ?? null;
  const eventId = event?.id ?? null;
  const itemsQuery = useQuery({
    queryKey: queryKeys.worldTransitions(entityId, eventId),
    queryFn: () => command("list_world_transitions", { entityId, eventId }),
    staleTime: 0,
  });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["world-transitions"] });
  };

  const focusCard = (transitionId: string) => {
    window.setTimeout(() => {
      const node = cardRefs.current[transitionId];
      if (typeof node?.scrollIntoView === "function") {
        node.scrollIntoView({ block: "center" });
      }
      node?.focus({ preventScroll: true });
    }, 0);
  };

  const focusTrigger = (transition?: WorldTransition) => {
    window.setTimeout(() => {
      if (transition) editRefs.current[transition.id]?.focus();
      else addRef.current?.focus();
    }, 0);
  };

  const review = useMutation({
    mutationFn: ({ transitionId, status }: { transitionId: string; status: FactReviewStatus }) =>
      command("review_world_transition", {
        input: { transitionId, status, note: null },
      }),
    onSuccess: async (_data, variables) => {
      await refresh();
      focusCard(variables.transitionId);
    },
    onError: (error) =>
      toast.error("Could not change the world change review.", {
        description: errorMessage(error),
      }),
  });

  const archive = useMutation({
    mutationFn: (transitionId: string) => command("archive_world_transition", { transitionId }),
    onSuccess: async () => {
      setArchiveTarget(null);
      await refresh();
      window.setTimeout(() => addRef.current?.focus(), 0);
    },
    onError: (error) =>
      toast.error("Could not archive the world change.", { description: errorMessage(error) }),
  });

  const removeEvidence = (transitionId: string, evidenceId: string) => {
    void command("unlink_world_transition_evidence", { transitionId, evidenceId })
      .then(refresh)
      .catch((error) =>
        toast.error("Could not remove the evidence.", { description: errorMessage(error) }),
      );
  };

  const headingId = mode === "entity" ? "world-history-heading" : "world-consequences-heading";
  const heading = mode === "entity" ? "World state history" : "World consequences";
  const helper =
    mode === "entity"
      ? `Record how ${entity?.name ?? "this place"} changes at a story event. Each change is authored and reviewed on its own; nothing cascades automatically.`
      : "Record what changes in the world because of this event. Immediate and delayed consequences stay listed here; nothing cascades automatically.";
  const addLabel = mode === "entity" ? "Record a world change" : "Add consequence";
  const items = itemsQuery.data ?? [];
  const error = itemsQuery.isError ? errorMessage(itemsQuery.error) : null;

  const renderCard = (transition: WorldTransition) => {
    const terminal = transition.reviewStatus === "superseded";
    const meta = [
      `Triggered by event · ${transition.eventTitle}`,
      `Frame · ${transition.frameLabel}`,
      transition.timelineLabel ? `Timeline · ${transition.timelineLabel}` : null,
      transition.validFrom || transition.validTo
        ? `Valid · ${transition.validFrom ?? "…"}${
            transition.validTo ? ` to ${transition.validTo}` : ""
          }`
        : null,
    ].filter((entry): entry is string => Boolean(entry));
    return (
      <li
        key={transition.id}
        ref={(node) => {
          cardRefs.current[transition.id] = node;
        }}
        tabIndex={-1}
        aria-label={`World change for ${transition.affectedEntityName}: ${transition.priorState} to ${transition.newState}`}
        className="border border-rule bg-paper-raised/40 p-4 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion"
      >
        <div className="flex flex-wrap gap-1.5">
          <span className="border border-rule-strong px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em] text-ink">
            {WORLD_TRANSITION_TIMING_LABELS[transition.timing]}
          </span>
          <span className="border border-rule px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em] text-ink-faint">
            {WORLD_TRANSITION_DIRECTNESS_LABELS[transition.directness]}
          </span>
          <span className="border border-rule px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em] text-ink-faint">
            {WORLD_TRANSITION_CATEGORY_LABELS[transition.consequenceCategory]}
          </span>
          <span
            className={cn(
              "border px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em]",
              WORLD_TRANSITION_BASIS_CLASSES[transition.basis],
            )}
          >
            {WORLD_TRANSITION_BASIS_LABELS[transition.basis]}
          </span>
          <span className="border border-rule px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em] text-ink-faint">
            Certainty · {WORLD_TRANSITION_CERTAINTY_LABELS[transition.certainty]}
          </span>
          <span className="border border-rule px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em] text-ink-faint">
            {REVIEW_LABELS[transition.reviewStatus]}
          </span>
        </div>

        <p className="mt-3 text-meta text-ink-faint">Affected · {transition.affectedEntityName}</p>
        <div className="mt-2 border-l-2 border-rule-strong pl-3">
          <p className="eyebrow text-ink-faint">Prior state → new state</p>
          <p className="mt-1 whitespace-pre-wrap font-serif text-sm leading-relaxed text-ink-soft">
            {transition.priorState}
          </p>
          <p className="my-1 font-mono text-micro uppercase tracking-[0.1em] text-ink-faint">
            → New state
          </p>
          <p className="whitespace-pre-wrap font-serif text-sm leading-relaxed text-ink">
            {transition.newState}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {meta.map((entry) => (
            <span
              key={entry}
              className="border border-rule px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em] text-ink-faint"
            >
              {entry}
            </span>
          ))}
          <span className="border border-rule px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em] text-ink-faint">
            Author-entered · {formatDate(transition.createdAt)}
          </span>
        </div>

        {transition.reviewNote ? (
          <p className="mt-2 text-meta leading-relaxed text-ink-soft">
            Review note: {transition.reviewNote}
          </p>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-1">
          <Button
            ref={(node) => {
              editRefs.current[transition.id] = node;
            }}
            size="sm"
            variant="ghost"
            onClick={() => setDialogTarget({ transition })}
            disabled={review.isPending || archive.isPending || terminal}
          >
            <Pencil className="h-3 w-3" aria-hidden="true" />
            Edit
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => review.mutate({ transitionId: transition.id, status: "confirmed" })}
            disabled={review.isPending || terminal || transition.reviewStatus === "confirmed"}
          >
            <Check className="h-3 w-3" aria-hidden="true" />
            Confirm
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => review.mutate({ transitionId: transition.id, status: "rejected" })}
            disabled={review.isPending || terminal || transition.reviewStatus === "rejected"}
          >
            <XCircle className="h-3 w-3" aria-hidden="true" />
            Reject
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => review.mutate({ transitionId: transition.id, status: "deferred" })}
            disabled={review.isPending || terminal || transition.reviewStatus === "deferred"}
          >
            <Clock3 className="h-3 w-3" aria-hidden="true" />
            Defer
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setSupersedeTarget(transition)}
            disabled={review.isPending || terminal}
          >
            <Ban className="h-3 w-3" aria-hidden="true" />
            Supersede
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setArchiveTarget(transition)}
            disabled={archive.isPending}
          >
            <Archive className="h-3 w-3" aria-hidden="true" />
            Archive
          </Button>
        </div>

        {terminal ? (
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
            {!terminal ? (
              <Button size="sm" variant="quiet" onClick={() => setEvidenceTarget(transition)}>
                <Link2 className="h-3 w-3" aria-hidden="true" />
                Attach
              </Button>
            ) : null}
          </div>
          {transition.evidence.length === 0 ? (
            <p className="mt-2 text-meta text-ink-faint">
              No source passage attached. The consequence stands without evidence.
            </p>
          ) : (
            <ul className="mt-2 space-y-3">
              {transition.evidence.map((evidence) => (
                <EvidenceCard
                  key={evidence.id}
                  evidence={evidence}
                  removable={!terminal}
                  onRemove={() => removeEvidence(transition.id, evidence.id)}
                  onOpenSource={onOpenSource}
                />
              ))}
            </ul>
          )}
        </div>

        <Dialog
          open={supersedeTarget?.id === transition.id}
          onOpenChange={(next) => {
            if (!next) {
              setSupersedeTarget(null);
              editRefs.current[transition.id]?.focus();
            }
          }}
        >
          <DialogContent
            aria-describedby={`supersede-world-transition-description-${transition.id}`}
            onCloseAutoFocus={(closeEvent) => {
              closeEvent.preventDefault();
              editRefs.current[transition.id]?.focus();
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
                onClick={() => setSupersedeTarget(null)}
                disabled={review.isPending}
              >
                Cancel
              </Button>
              <Button
                onClick={() => {
                  setSupersedeTarget(null);
                  review.mutate({ transitionId: transition.id, status: "superseded" });
                }}
                disabled={review.isPending}
              >
                Supersede change
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog
          open={archiveTarget?.id === transition.id}
          onOpenChange={(next) => {
            if (!next && !archive.isPending) {
              setArchiveTarget(null);
              editRefs.current[transition.id]?.focus();
            }
          }}
        >
          <DialogContent
            aria-describedby={`archive-world-transition-description-${transition.id}`}
            onCloseAutoFocus={(closeEvent) => {
              closeEvent.preventDefault();
              editRefs.current[transition.id]?.focus();
            }}
          >
            <DialogHeader>
              <p className="eyebrow text-vermilion">Keep the history</p>
              <DialogTitle>Archive this world change?</DialogTitle>
              <DialogDescription id={`archive-world-transition-description-${transition.id}`}>
                It leaves the active list. Its evidence and review history stay in the project
                record.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="mt-6">
              <Button
                variant="ghost"
                onClick={() => setArchiveTarget(null)}
                disabled={archive.isPending}
              >
                Cancel
              </Button>
              <Button onClick={() => archive.mutate(transition.id)} disabled={archive.isPending}>
                {archive.isPending ? "Archiving…" : "Archive change"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </li>
    );
  };

  return (
    <section
      className={cn(
        mode === "entity" ? "border-t border-rule px-6 py-5" : "mt-5 border-t border-rule/70 pt-4",
      )}
      aria-labelledby={headingId}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3
            id={headingId}
            className={cn("eyebrow", mode === "entity" ? "text-ink-faint" : "text-ink")}
          >
            {heading}
          </h3>
          <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-faint">{helper}</p>
        </div>
        <Button ref={addRef} size="sm" variant="outline" onClick={() => setDialogTarget({})}>
          <Plus className="h-3 w-3" aria-hidden="true" />
          {addLabel}
        </Button>
      </div>

      {itemsQuery.isPending ? (
        <div className="mt-4 flex items-center gap-2 text-sm text-ink-soft">
          <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
          {mode === "entity" ? "Reading world state history…" : "Reading world consequences…"}
        </div>
      ) : error ? (
        <p className="mt-4 text-sm text-vermilion" role="alert">
          {error}
        </p>
      ) : items.length === 0 ? (
        <p className="mt-4 border border-dashed border-rule px-4 py-6 text-center text-sm text-ink-soft">
          {mode === "entity"
            ? "No world state changes recorded yet. Record how this place or organization changes at an event."
            : "No world consequences recorded for this event yet. Add one to show what changes because of this event."}
        </p>
      ) : mode === "event" ? (
        <div className="mt-4 space-y-5">
          {(["immediate", "delayed"] as const).map((timing) => {
            const group = items.filter((entry) => entry.timing === timing);
            if (group.length === 0) return null;
            return (
              <div key={timing}>
                <h4 className="eyebrow text-ink-faint">
                  {WORLD_TRANSITION_TIMING_LABELS[timing]} · {formatNumber(group.length)}
                </h4>
                <ul
                  className="mt-2 space-y-4"
                  aria-label={`${WORLD_TRANSITION_TIMING_LABELS[timing]} consequences`}
                >
                  {group.map(renderCard)}
                </ul>
              </div>
            );
          })}
        </div>
      ) : (
        <ul className="mt-4 space-y-4">{items.map(renderCard)}</ul>
      )}

      {dialogTarget ? (
        <WorldTransitionDialog
          key={dialogTarget.transition?.id ?? `new-world-transition-${entityId ?? eventId}`}
          open
          onOpenChange={(next) => {
            if (!next) {
              const previous = dialogTarget.transition;
              setDialogTarget(null);
              focusTrigger(previous);
            }
          }}
          entity={entity}
          event={event}
          transition={dialogTarget.transition}
          onSaved={async (saved) => {
            await refresh();
            setDialogTarget(null);
            window.setTimeout(() => {
              if (editRefs.current[saved.id]) editRefs.current[saved.id]?.focus();
              else addRef.current?.focus();
            }, 0);
          }}
        />
      ) : null}

      {evidenceTarget ? (
        <EvidenceDialog
          key={`world-transition-evidence-${evidenceTarget.id}`}
          open
          onOpenChange={(next) => {
            if (!next) {
              const previous = evidenceTarget;
              setEvidenceTarget(null);
              focusTrigger(previous);
            }
          }}
          subjectLabel="world state change"
          documents={documents}
          onLink={(input) =>
            command("link_world_transition_evidence", {
              input: { transitionId: evidenceTarget.id, ...input },
            })
          }
          onSaved={async () => {
            const previous = evidenceTarget;
            await refresh();
            setEvidenceTarget(null);
            focusTrigger(previous);
          }}
        />
      ) : null}
    </section>
  );
}

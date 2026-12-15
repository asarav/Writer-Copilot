import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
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
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import { EvidenceDialog } from "@/features/workspace/entity-dialogs";
import { WorldTransitionCard } from "@/features/workspace/world-transition-card";
import { WorldTransitionDialog } from "@/features/workspace/world-transition-dialog";
import { WORLD_TRANSITION_TIMING_LABELS } from "@/features/workspace/world-transition-model";

type StatusFilter = "all" | FactReviewStatus;
const STATUS_FILTERS: StatusFilter[] = [
  "all",
  "unreviewed",
  "confirmed",
  "deferred",
  "rejected",
  "superseded",
];
const STATUS_FILTER_LABELS: Record<StatusFilter, string> = {
  all: "All",
  unreviewed: "Unreviewed",
  confirmed: "Confirmed",
  deferred: "Deferred",
  rejected: "Rejected",
  superseded: "Superseded",
};
const EMPTY_TRANSITIONS: WorldTransition[] = [];

export function EntityWorldHistorySection({
  entity,
  documents,
  onOpenSource,
  ruleNotes,
}: {
  entity: EntitySummary;
  documents: DocumentSummary[];
  onOpenSource: SourceOpenHandler;
  ruleNotes?: Record<string, string>;
}) {
  if (entity.kind !== "location" && entity.kind !== "organization") return null;
  return (
    <WorldTransitionsSection
      mode="entity"
      entity={entity}
      documents={documents}
      onOpenSource={onOpenSource}
      ruleNotes={ruleNotes}
    />
  );
}

export function EventWorldConsequencesSection({
  event,
  documents,
  onOpenSource,
  ruleNotes,
}: {
  event: NarrativeEvent;
  documents: DocumentSummary[];
  onOpenSource: SourceOpenHandler;
  ruleNotes?: Record<string, string>;
}) {
  return (
    <WorldTransitionsSection
      mode="event"
      event={event}
      documents={documents}
      onOpenSource={onOpenSource}
      ruleNotes={ruleNotes}
    />
  );
}

function WorldTransitionsSection({
  mode,
  entity,
  event,
  documents,
  onOpenSource,
  ruleNotes,
}: {
  mode: "entity" | "event";
  entity?: EntitySummary;
  event?: NarrativeEvent;
  documents: DocumentSummary[];
  onOpenSource: SourceOpenHandler;
  ruleNotes?: Record<string, string>;
}) {
  const queryClient = useQueryClient();
  const [dialogTarget, setDialogTarget] = useState<{ transition?: WorldTransition } | null>(null);
  const [evidenceTarget, setEvidenceTarget] = useState<WorldTransition | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const editRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const cardRefs = useRef<Record<string, HTMLLIElement | null>>({});

  const entityId = entity?.id ?? null;
  const eventId = event?.id ?? null;
  const locked = mode === "entity" ? entity?.status !== "active" : Boolean(event?.archivedAt);
  const itemsQuery = useQuery({
    queryKey: queryKeys.worldTransitions(entityId, eventId),
    queryFn: () => command("list_world_transitions", { entityId, eventId }),
    staleTime: 0,
  });
  const suggestionsQuery = useQuery({
    queryKey: queryKeys.worldRuleSuggestions(entityId, eventId),
    queryFn: () => command("list_world_rule_suggestions", { entityId, eventId }),
    staleTime: 0,
  });
  const suggestionNotes = useMemo(() => {
    const notes: Record<string, string> = {};
    for (const suggestion of suggestionsQuery.data ?? []) {
      notes[suggestion.transitionId] = suggestion.message;
    }
    return { ...notes, ...(ruleNotes ?? {}) };
  }, [ruleNotes, suggestionsQuery.data]);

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

  const items = itemsQuery.data ?? EMPTY_TRANSITIONS;
  const statusCounts = useMemo(
    () => ({
      all: items.length,
      unreviewed: items.filter((entry) => entry.reviewStatus === "unreviewed").length,
      confirmed: items.filter((entry) => entry.reviewStatus === "confirmed").length,
      deferred: items.filter((entry) => entry.reviewStatus === "deferred").length,
      rejected: items.filter((entry) => entry.reviewStatus === "rejected").length,
      superseded: items.filter((entry) => entry.reviewStatus === "superseded").length,
    }),
    [items],
  );
  const filteredItems =
    mode === "entity" && statusFilter !== "all"
      ? items.filter((entry) => entry.reviewStatus === statusFilter)
      : items;
  const latestConfirmedState =
    mode === "entity"
      ? (items.filter((entry) => entry.reviewStatus === "confirmed").at(-1)?.newState ?? null)
      : null;

  useEffect(() => {
    if (!pendingFocusId) return;
    if (!cardRefs.current[pendingFocusId]) return;
    const timer = window.setTimeout(() => {
      const node = cardRefs.current[pendingFocusId];
      if (!node) return;
      if (typeof node.scrollIntoView === "function") {
        node.scrollIntoView({ block: "center" });
      }
      node.focus({ preventScroll: true });
      setPendingFocusId(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [itemsQuery.data, filteredItems, pendingFocusId]);

  const headingId = mode === "entity" ? "world-history-heading" : "world-consequences-heading";
  const heading = mode === "entity" ? "World state history" : "World consequences";
  const helper =
    mode === "entity"
      ? `Record how ${entity?.name ?? "this record"} changes at a story event. Each change is authored and reviewed on its own; nothing cascades automatically.`
      : "Record what changes in the world because of this event. Each change is authored and reviewed on its own; nothing cascades automatically.";
  const addLabel = mode === "entity" ? "Record a world change" : "Add consequence";
  const error = itemsQuery.isError ? errorMessage(itemsQuery.error) : null;
  const emptyFiltered = mode === "entity" && items.length > 0 && filteredItems.length === 0;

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
          {locked ? (
            <p className="mt-2 text-meta leading-relaxed text-ink-faint">
              This record is archived. Its history stays readable but cannot be changed.
            </p>
          ) : null}
        </div>
        {!locked ? (
          <Button ref={addRef} size="sm" variant="outline" onClick={() => setDialogTarget({})}>
            <Plus className="h-3 w-3" aria-hidden="true" />
            {addLabel}
          </Button>
        ) : null}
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
            ? "No world state changes recorded yet. Record how this location or organization changes at an event."
            : "No world consequences recorded for this event yet. Add one to show what changes because of this event."}
        </p>
      ) : (
        <>
          {mode === "entity" ? (
            <div
              className="mt-3 flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filter world state history by status"
            >
              {STATUS_FILTERS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={statusFilter === value}
                  onClick={() => setStatusFilter(value)}
                  className={cn(
                    "border px-2 py-1 font-mono text-micro uppercase tracking-[0.1em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion",
                    statusFilter === value
                      ? "border-ink bg-ink text-paper"
                      : "border-rule text-ink-soft hover:border-rule-strong hover:text-ink",
                  )}
                >
                  {STATUS_FILTER_LABELS[value]} · {formatNumber(statusCounts[value])}
                </button>
              ))}
            </div>
          ) : null}

          {emptyFiltered ? (
            <div className="mt-4 border border-dashed border-rule px-4 py-8 text-center">
              <p className="font-serif text-lg text-ink">No world changes match this filter.</p>
              <Button
                size="sm"
                variant="outline"
                className="mt-3"
                onClick={() => setStatusFilter("all")}
              >
                Show all statuses
              </Button>
            </div>
          ) : mode === "event" ? (
            <div className="mt-4 space-y-5">
              {(["immediate", "delayed"] as const).map((timing) => {
                const group = filteredItems.filter((entry) => entry.timing === timing);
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
                      {group.map((transition) => (
                        <WorldTransitionCard
                          key={transition.id}
                          transition={transition}
                          mode={mode}
                          locked={locked}
                          reviewPending={review.isPending}
                          archivePending={archive.isPending}
                          onEdit={() => setDialogTarget({ transition })}
                          onReview={(status) =>
                            review.mutate({ transitionId: transition.id, status })
                          }
                          onArchive={() => archive.mutate(transition.id)}
                          onAttachEvidence={() => setEvidenceTarget(transition)}
                          onRemoveEvidence={(evidenceId) =>
                            removeEvidence(transition.id, evidenceId)
                          }
                          onOpenSource={onOpenSource}
                          cardRef={(node) => {
                            cardRefs.current[transition.id] = node;
                          }}
                          editRef={(node) => {
                            editRefs.current[transition.id] = node;
                          }}
                          ruleNote={suggestionNotes[transition.id]}
                        />
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          ) : (
            <ul className="mt-4 space-y-4">
              {filteredItems.map((transition) => (
                <WorldTransitionCard
                  key={transition.id}
                  transition={transition}
                  mode={mode}
                  locked={locked}
                  reviewPending={review.isPending}
                  archivePending={archive.isPending}
                  onEdit={() => setDialogTarget({ transition })}
                  onReview={(status) => review.mutate({ transitionId: transition.id, status })}
                  onArchive={() => archive.mutate(transition.id)}
                  onAttachEvidence={() => setEvidenceTarget(transition)}
                  onRemoveEvidence={(evidenceId) => removeEvidence(transition.id, evidenceId)}
                  onOpenSource={onOpenSource}
                  cardRef={(node) => {
                    cardRefs.current[transition.id] = node;
                  }}
                  editRef={(node) => {
                    editRefs.current[transition.id] = node;
                  }}
                  ruleNote={suggestionNotes[transition.id]}
                />
              ))}
            </ul>
          )}
        </>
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
          priorSuggestion={latestConfirmedState}
          onSaved={async (saved) => {
            await refresh();
            setStatusFilter("all");
            setDialogTarget(null);
            setPendingFocusId(saved.id);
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

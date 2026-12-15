import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  Check,
  Clock3,
  Link2,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type {
  DocumentSummary,
  EntitySummary,
  FactReviewStatus,
  NarrativeEvent,
  NarrativeFrame,
  NarrativeTimeline,
  SocialResponse,
  SocialResponseStance,
  WorldRuleCertainty,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EvidenceDialog } from "@/features/workspace/entity-dialogs";
import { EvidenceCard } from "@/features/workspace/evidence-card";
import { StatusBadge } from "@/features/workspace/scene-event-shared";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import {
  SOCIAL_RESPONSE_PARENT_KINDS,
  SOCIAL_RESPONSE_STANCES,
  SOCIAL_RESPONSE_STANCE_LABELS,
  WORLD_RULE_CERTAINTIES,
  WORLD_RULE_CERTAINTY_LABELS,
} from "@/features/workspace/world-rules-model";

const fieldClass =
  "mt-1 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink disabled:opacity-60";

function modEnter(event: KeyboardEvent<HTMLFormElement>) {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    event.currentTarget.requestSubmit();
  }
}

export function SocialResponsesSection({
  mode,
  event,
  entity,
  documents,
  onOpenSource,
}: {
  mode: "event" | "entity";
  event?: NarrativeEvent;
  entity?: EntitySummary;
  documents: DocumentSummary[];
  onOpenSource: SourceOpenHandler;
}) {
  if (mode === "entity" && (!entity || !SOCIAL_RESPONSE_PARENT_KINDS.includes(entity.kind))) {
    return null;
  }
  return (
    <SocialResponsesInner
      mode={mode}
      event={event}
      entity={entity}
      documents={documents}
      onOpenSource={onOpenSource}
    />
  );
}

function SocialResponsesInner({
  mode,
  event,
  entity,
  documents,
  onOpenSource,
}: {
  mode: "event" | "entity";
  event?: NarrativeEvent;
  entity?: EntitySummary;
  documents: DocumentSummary[];
  onOpenSource: SourceOpenHandler;
}) {
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<{ response?: SocialResponse } | null>(null);
  const [evidenceTarget, setEvidenceTarget] = useState<SocialResponse | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<SocialResponse | null>(null);
  const [supersedeTarget, setSupersedeTarget] = useState<SocialResponse | null>(null);
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const cardRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const editRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const eventId = mode === "event" ? (event?.id ?? null) : null;
  const entityId = mode === "entity" ? (entity?.id ?? null) : null;
  const locked =
    mode === "event"
      ? Boolean(event?.archivedAt || event?.reviewStatus === "superseded")
      : entity?.status !== "active";

  const query = useQuery({
    queryKey: queryKeys.socialResponses(eventId, entityId),
    queryFn: () => command("list_social_responses", { eventId, entityId }),
    staleTime: 0,
  });
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["social-responses"] });
  };
  const focusTrigger = (response?: SocialResponse) => {
    window.setTimeout(() => {
      if (response) editRefs.current[response.id]?.focus();
      else addRef.current?.focus();
    }, 0);
  };
  const review = useMutation({
    mutationFn: ({ responseId, status }: { responseId: string; status: FactReviewStatus }) =>
      command("review_social_response", { input: { responseId, status, note: null } }),
    onSuccess: async (_data, variables) => {
      await refresh();
      window.setTimeout(
        () => cardRefs.current[variables.responseId]?.focus({ preventScroll: true }),
        0,
      );
    },
    onError: (error) =>
      toast.error("Could not review the social response.", { description: errorMessage(error) }),
  });
  const archive = useMutation({
    mutationFn: (responseId: string) => command("archive_social_response", { responseId }),
    onSuccess: async () => {
      await refresh();
      setArchiveTarget(null);
      window.setTimeout(() => addRef.current?.focus(), 0);
    },
    onError: (error) =>
      toast.error("Could not archive the social response.", { description: errorMessage(error) }),
  });

  useEffect(() => {
    if (!pendingFocusId || !cardRefs.current[pendingFocusId]) return;
    const timer = window.setTimeout(() => {
      const node = cardRefs.current[pendingFocusId];
      if (!node) return;
      node.scrollIntoView?.({ block: "center" });
      node.focus({ preventScroll: true });
      setPendingFocusId(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [query.data, pendingFocusId]);

  const responses = query.data ?? [];
  const headingId =
    mode === "event" ? "social-responses-heading" : "entity-social-responses-heading";
  const helper =
    mode === "event"
      ? "Record how people, factions, and institutions respond to this event. Entries are authored and reviewed one by one; nothing is simulated or changed automatically."
      : "Responses where this organization, location, group, or institution is the responder or the wider body it belongs to.";

  return (
    <section
      className={
        mode === "event" ? "mt-5 border-t border-rule/70 pt-4" : "border-t border-rule px-6 py-5"
      }
      aria-labelledby={headingId}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3
            id={headingId}
            className={mode === "event" ? "eyebrow text-ink" : "eyebrow text-ink-faint"}
          >
            Social responses
          </h3>
          <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-faint">{helper}</p>
          {locked ? (
            <p className="mt-2 text-meta leading-relaxed text-ink-faint">
              This record is archived or locked. Its social responses stay readable but cannot be
              changed.
            </p>
          ) : null}
        </div>
        {!locked ? (
          <Button ref={addRef} size="sm" variant="outline" onClick={() => setDialog({})}>
            <Plus className="h-3 w-3" aria-hidden="true" />
            Add response
          </Button>
        ) : null}
      </div>

      {query.isPending ? (
        <div className="mt-4 flex items-center gap-2 text-sm text-ink-soft">
          <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
          Reading social responses…
        </div>
      ) : query.isError ? (
        <p className="mt-4 text-sm text-vermilion" role="alert">
          {errorMessage(query.error)}
        </p>
      ) : responses.length === 0 ? (
        <p className="mt-4 border border-dashed border-rule px-4 py-6 text-center text-sm text-ink-soft">
          {mode === "event"
            ? "No social responses yet. Record how a person, faction, or institution responds to this event."
            : "No social responses recorded yet."}
        </p>
      ) : (
        <ul className="mt-4 space-y-4">
          {responses.map((response) => {
            const terminal = response.reviewStatus === "superseded";
            const rowLocked = locked || terminal;
            return (
              <li
                key={response.id}
                ref={(node) => {
                  cardRefs.current[response.id] = node;
                }}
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
                  {response.responderEntityName &&
                  response.responderEntityName !== response.responderLabel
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
                    <Button
                      ref={(node) => {
                        editRefs.current[response.id] = node;
                      }}
                      size="sm"
                      variant="quiet"
                      onClick={() => setDialog({ response })}
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" />
                      Edit
                    </Button>
                    {response.reviewStatus !== "confirmed" ? (
                      <Button
                        size="sm"
                        variant="quiet"
                        onClick={() =>
                          review.mutate({ responseId: response.id, status: "confirmed" })
                        }
                        disabled={review.isPending}
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                        Confirm
                      </Button>
                    ) : null}
                    {response.reviewStatus !== "rejected" ? (
                      <Button
                        size="sm"
                        variant="quiet"
                        onClick={() =>
                          review.mutate({ responseId: response.id, status: "rejected" })
                        }
                        disabled={review.isPending}
                      >
                        <XCircle className="h-3 w-3" aria-hidden="true" />
                        Reject
                      </Button>
                    ) : null}
                    {response.reviewStatus !== "deferred" ? (
                      <Button
                        size="sm"
                        variant="quiet"
                        onClick={() =>
                          review.mutate({ responseId: response.id, status: "deferred" })
                        }
                        disabled={review.isPending}
                      >
                        <Clock3 className="h-3 w-3" aria-hidden="true" />
                        Defer
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="quiet"
                      onClick={() => setSupersedeTarget(response)}
                      disabled={review.isPending}
                    >
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      Supersede
                    </Button>
                    <Button
                      size="sm"
                      variant="quiet"
                      className="ml-auto text-vermilion"
                      onClick={() => setArchiveTarget(response)}
                    >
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
                      <Button size="sm" variant="quiet" onClick={() => setEvidenceTarget(response)}>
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
                          onRemove={() => {
                            void command("unlink_social_response_evidence", {
                              responseId: response.id,
                              evidenceId: evidence.id,
                            })
                              .then(refresh)
                              .catch((error) =>
                                toast.error("Could not remove the evidence.", {
                                  description: errorMessage(error),
                                }),
                              );
                          }}
                          onOpenSource={onOpenSource}
                        />
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {dialog ? (
        <SocialResponseDialog
          key={dialog.response?.id ?? `new-response-${eventId ?? entityId}`}
          mode={mode}
          event={mode === "event" ? event : undefined}
          entity={mode === "entity" ? entity : undefined}
          response={dialog.response}
          onClose={() => {
            const previous = dialog.response;
            setDialog(null);
            focusTrigger(previous);
          }}
          onSaved={async (saved) => {
            await refresh();
            setDialog(null);
            setPendingFocusId(saved.id);
          }}
        />
      ) : null}
      {evidenceTarget ? (
        <EvidenceDialog
          key={`response-evidence-${evidenceTarget.id}`}
          open
          onOpenChange={(next) => {
            if (!next) {
              const previous = evidenceTarget;
              setEvidenceTarget(null);
              focusTrigger(previous);
            }
          }}
          subjectLabel="social response"
          documents={documents}
          onLink={(input) =>
            command("link_social_response_evidence", {
              input: { responseId: evidenceTarget.id, ...input },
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

      <ConfirmDialogWithFocus
        open={Boolean(archiveTarget)}
        onOpenChange={(next) => {
          if (!next) {
            const previous = archiveTarget;
            setArchiveTarget(null);
            focusTrigger(previous ?? undefined);
          }
        }}
        title="Archive this social response?"
        description="The response leaves the active list and its evidence stays attached until the response is archived."
        actionLabel="Archive response"
        busy={archive.isPending}
        onConfirm={() => archiveTarget && archive.mutate(archiveTarget.id)}
      />
      <ConfirmDialogWithFocus
        open={Boolean(supersedeTarget)}
        onOpenChange={(next) => {
          if (!next) {
            const previous = supersedeTarget;
            setSupersedeTarget(null);
            focusTrigger(previous ?? undefined);
          }
        }}
        title="Supersede this social response?"
        description="Superseded responses are kept as history and cannot be edited, reviewed, or given new evidence."
        actionLabel="Supersede response"
        busy={review.isPending}
        onConfirm={() => {
          if (!supersedeTarget) return;
          review.mutate(
            { responseId: supersedeTarget.id, status: "superseded" },
            { onSuccess: () => setSupersedeTarget(null) },
          );
        }}
      />
    </section>
  );
}

function ConfirmDialogWithFocus({
  open,
  onOpenChange,
  title,
  description,
  actionLabel,
  busy,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  actionLabel: string;
  busy: boolean;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby="social-response-confirm-description">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Confirmation</p>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription id="social-response-confirm-description">
            {description}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-6">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={onConfirm} disabled={busy}>
            {busy ? "Working…" : actionLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SocialResponseDialog({
  mode,
  event,
  entity,
  response,
  onClose,
  onSaved,
}: {
  mode: "event" | "entity";
  event?: NarrativeEvent;
  entity?: EntitySummary;
  response?: SocialResponse;
  onClose: () => void;
  onSaved: (saved: SocialResponse) => Promise<void>;
}) {
  const labelRef = useRef<HTMLInputElement>(null);
  const entitiesQuery = useQuery({
    queryKey: queryKeys.entities("", null),
    queryFn: () => command("list_entities", { filter: { query: null, kind: null } }),
    staleTime: 0,
  });
  const structureQuery = useQuery({
    queryKey: queryKeys.narrativeStructure,
    queryFn: () => command("get_narrative_structure"),
    staleTime: 0,
  });
  const eventsQuery = useQuery({
    queryKey: queryKeys.events,
    queryFn: () => command("list_events"),
    staleTime: 0,
    enabled: mode === "entity",
  });
  const entities: EntitySummary[] = entitiesQuery.data ?? [];
  const frames: NarrativeFrame[] = structureQuery.data?.frames ?? [];
  const timelines: NarrativeTimeline[] = structureQuery.data?.timelines ?? [];
  const events: NarrativeEvent[] = eventsQuery.data ?? [];
  const ready =
    !entitiesQuery.isPending &&
    !structureQuery.isPending &&
    (mode === "event" || (!eventsQuery.isPending && !eventsQuery.isError));
  const activeEntities = entities.filter((entry) => entry.status === "active");
  const parentEntities = activeEntities.filter((entry) =>
    SOCIAL_RESPONSE_PARENT_KINDS.includes(entry.kind),
  );
  const defaultFrame = structureQuery.data?.defaultFrameId ?? "";
  const [eventId, setEventId] = useState(response?.eventId ?? event?.id ?? "");
  const [frameId, setFrameId] = useState(response?.frameId ?? event?.frameId ?? defaultFrame);
  const selectedFrameId = frameId || defaultFrame;
  const [timelineId, setTimelineId] = useState(response?.timelineId ?? event?.timelineId ?? "");
  const [responderEntityId, setResponderEntityId] = useState(
    response?.responderEntityId ?? (mode === "entity" && entity ? entity.id : ""),
  );
  const [responderLabel, setResponderLabel] = useState(
    response?.responderLabel ?? (mode === "entity" && entity ? entity.name : ""),
  );
  const [parentEntityId, setParentEntityId] = useState(response?.parentEntityId ?? "");
  const [stance, setStance] = useState<SocialResponseStance>(response?.stance ?? "neutral");
  const [certainty, setCertainty] = useState<WorldRuleCertainty>(response?.certainty ?? "likely");
  const [summary, setSummary] = useState(response?.summary ?? "");
  const [affectedPopulation, setAffectedPopulation] = useState(response?.affectedPopulation ?? "");
  const [incentives, setIncentives] = useState(response?.incentives ?? "");
  const [informationAccess, setInformationAccess] = useState(response?.informationAccess ?? "");
  const [validFrom, setValidFrom] = useState(response?.validFrom ?? "");
  const [validTo, setValidTo] = useState(response?.validTo ?? "");
  const [error, setError] = useState<string | null>(null);
  const lockedEvent = mode === "event" && Boolean(event);

  useEffect(() => {
    labelRef.current?.focus();
  }, []);

  const save = useMutation({
    mutationFn: () =>
      command("save_social_response", {
        input: {
          responseId: response?.id ?? null,
          eventId,
          frameId: selectedFrameId,
          timelineId: timelineId || null,
          responderEntityId: responderEntityId || null,
          responderLabel,
          parentEntityId: parentEntityId || null,
          stance,
          summary,
          affectedPopulation: affectedPopulation.trim() || null,
          incentives: incentives.trim() || null,
          informationAccess: informationAccess.trim() || null,
          validFrom: validFrom.trim() || null,
          validTo: validTo.trim() || null,
          certainty,
        },
      }),
    onSuccess: onSaved,
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });
  const submit = (formEvent: FormEvent) => {
    formEvent.preventDefault();
    if (save.isPending) return;
    setError(null);
    save.mutate();
  };
  const canSave =
    ready &&
    Boolean(eventId) &&
    Boolean(selectedFrameId) &&
    responderLabel.trim().length > 0 &&
    summary.trim().length > 0;
  const activeFrames = frames.filter((frame) => !frame.archivedAt);
  const activeTimelines = timelines.filter((timeline) => !timeline.archivedAt);
  const activeEvents = events.filter((entry) => !entry.archivedAt);

  return (
    <Dialog open onOpenChange={(next) => !save.isPending && !next && onClose()}>
      <DialogContent
        aria-describedby="social-response-dialog-description"
        className="max-w-2xl"
        onOpenAutoFocus={(focusEvent) => {
          focusEvent.preventDefault();
          labelRef.current?.focus();
        }}
      >
        <DialogHeader>
          <p className="eyebrow text-vermilion">Social response</p>
          <DialogTitle>{response ? "Edit social response." : "Add a social response."}</DialogTitle>
          <DialogDescription id="social-response-dialog-description">
            Record how a person, faction, or institution responds. Editing resets review to
            Unreviewed; nothing changes automatically.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} onKeyDown={modEnter} className="mt-5 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="response-event" className="eyebrow block text-ink-faint">
                Event
              </label>
              <select
                id="response-event"
                value={eventId}
                disabled={!ready || lockedEvent || save.isPending}
                onChange={(change) => setEventId(change.target.value)}
                className={fieldClass}
              >
                <option value="">Choose an event</option>
                {activeEvents.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="response-frame" className="eyebrow block text-ink-faint">
                Frame
              </label>
              <select
                id="response-frame"
                value={selectedFrameId}
                disabled={!ready || save.isPending}
                onChange={(change) => setFrameId(change.target.value)}
                className={fieldClass}
              >
                <option value="">Choose a frame</option>
                {activeFrames.map((frame) => (
                  <option key={frame.id} value={frame.id}>
                    {frame.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="response-responder-entity" className="eyebrow block text-ink-faint">
                Responder entity
              </label>
              <select
                id="response-responder-entity"
                value={responderEntityId}
                disabled={!ready || save.isPending}
                onChange={(change) => setResponderEntityId(change.target.value)}
                className={fieldClass}
              >
                <option value="">No linked entity</option>
                {activeEntities.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="response-responder-label" className="eyebrow block text-ink-faint">
                Responder label
              </label>
              <input
                ref={labelRef}
                id="response-responder-label"
                value={responderLabel}
                onChange={(change) => setResponderLabel(change.target.value)}
                className={fieldClass}
                maxLength={200}
              />
            </div>
            <div>
              <label htmlFor="response-parent" className="eyebrow block text-ink-faint">
                Parent or within entity
              </label>
              <select
                id="response-parent"
                value={parentEntityId}
                disabled={!ready || save.isPending}
                onChange={(change) => setParentEntityId(change.target.value)}
                className={fieldClass}
              >
                <option value="">None</option>
                {parentEntities.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="response-timeline" className="eyebrow block text-ink-faint">
                Timeline
              </label>
              <select
                id="response-timeline"
                value={timelineId}
                disabled={!ready || save.isPending}
                onChange={(change) => setTimelineId(change.target.value)}
                className={fieldClass}
              >
                <option value="">All timelines</option>
                {activeTimelines.map((timeline) => (
                  <option key={timeline.id} value={timeline.id}>
                    {timeline.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="response-stance" className="eyebrow block text-ink-faint">
                Stance
              </label>
              <select
                id="response-stance"
                value={stance}
                onChange={(change) => setStance(change.target.value as SocialResponseStance)}
                className={fieldClass}
              >
                {SOCIAL_RESPONSE_STANCES.map((value) => (
                  <option key={value} value={value}>
                    {SOCIAL_RESPONSE_STANCE_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="response-certainty" className="eyebrow block text-ink-faint">
                Certainty
              </label>
              <select
                id="response-certainty"
                value={certainty}
                onChange={(change) => setCertainty(change.target.value as WorldRuleCertainty)}
                className={fieldClass}
              >
                {WORLD_RULE_CERTAINTIES.map((value) => (
                  <option key={value} value={value}>
                    {WORLD_RULE_CERTAINTY_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="response-summary" className="eyebrow block text-ink-faint">
              Summary
            </label>
            <textarea
              id="response-summary"
              value={summary}
              onChange={(change) => setSummary(change.target.value)}
              className={`${fieldClass} min-h-20 py-2`}
              maxLength={4000}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="response-population" className="eyebrow block text-ink-faint">
                Affected population
              </label>
              <input
                id="response-population"
                value={affectedPopulation}
                onChange={(change) => setAffectedPopulation(change.target.value)}
                className={fieldClass}
                maxLength={200}
              />
            </div>
            <div>
              <label htmlFor="response-incentives" className="eyebrow block text-ink-faint">
                Incentives
              </label>
              <input
                id="response-incentives"
                value={incentives}
                onChange={(change) => setIncentives(change.target.value)}
                className={fieldClass}
                maxLength={1000}
              />
            </div>
            <div>
              <label htmlFor="response-information" className="eyebrow block text-ink-faint">
                What they know
              </label>
              <input
                id="response-information"
                value={informationAccess}
                onChange={(change) => setInformationAccess(change.target.value)}
                className={fieldClass}
                maxLength={1000}
              />
            </div>
            <div>
              <label htmlFor="response-valid-from" className="eyebrow block text-ink-faint">
                Valid from
              </label>
              <input
                id="response-valid-from"
                value={validFrom}
                onChange={(change) => setValidFrom(change.target.value)}
                className={fieldClass}
                maxLength={200}
              />
            </div>
            <div>
              <label htmlFor="response-valid-to" className="eyebrow block text-ink-faint">
                Valid to
              </label>
              <input
                id="response-valid-to"
                value={validTo}
                onChange={(change) => setValidTo(change.target.value)}
                className={fieldClass}
                maxLength={200}
              />
            </div>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-vermilion">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <span className="mr-auto self-center text-meta text-ink-faint">
              Ctrl/Cmd+Enter to save
            </span>
            <Button type="button" variant="ghost" onClick={onClose} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSave || save.isPending}>
              {save.isPending ? "Saving…" : response ? "Save response" : "Add response"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

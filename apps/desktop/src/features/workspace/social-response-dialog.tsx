import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type {
  EntitySummary,
  NarrativeEvent,
  NarrativeFrame,
  NarrativeTimeline,
  SocialResponse,
  SocialResponseStance,
  WorldRuleCertainty,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { modShortcut } from "@/lib/shortcuts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

export function ConfirmDialogWithFocus({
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

export function SocialResponseDialog({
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
              {modShortcut("Enter")} to save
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

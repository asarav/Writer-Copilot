import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import type {
  EntitySummary,
  NarrativeEvent,
  WorldTransition,
  WorldTransitionBasis,
  WorldTransitionCategory,
  WorldTransitionCertainty,
  WorldTransitionDirectness,
  WorldTransitionTiming,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { submitOnModEnter } from "@/lib/keyboard";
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
import { Input } from "@/components/ui/input";
import {
  WORLD_TRANSITION_BASES,
  WORLD_TRANSITION_BASIS_HELP,
  WORLD_TRANSITION_BASIS_LABELS,
  WORLD_TRANSITION_CATEGORIES,
  WORLD_TRANSITION_CATEGORY_LABELS,
  WORLD_TRANSITION_CERTAINTIES,
  WORLD_TRANSITION_CERTAINTY_LABELS,
  WORLD_TRANSITION_DIRECTNESSES,
  WORLD_TRANSITION_DIRECTNESS_LABELS,
  WORLD_TRANSITION_TIMINGS,
  WORLD_TRANSITION_TIMING_LABELS,
} from "@/features/workspace/world-transition-model";

const fieldClass =
  "mt-2 w-full border border-rule bg-paper-raised px-3 py-2 font-serif text-sm leading-relaxed text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion";
const selectClass =
  "mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink disabled:opacity-60";

export function WorldTransitionDialog({
  open,
  onOpenChange,
  entity,
  event,
  transition,
  priorSuggestion,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entity?: EntitySummary | null;
  event?: NarrativeEvent | null;
  transition?: WorldTransition | null;
  priorSuggestion?: string | null;
  onSaved: (saved: WorldTransition) => Promise<void>;
}) {
  const edit = transition ?? null;
  const fixedEntity = entity ?? null;
  const eventLocked = Boolean(event?.id && !fixedEntity && !edit);
  const [affectedEntityId, setAffectedEntityId] = useState(
    edit?.affectedEntityId ?? fixedEntity?.id ?? "",
  );
  const [eventId, setEventId] = useState(edit?.eventId ?? event?.id ?? "");
  const [frameId, setFrameId] = useState(edit?.frameId ?? event?.frameId ?? "");
  const [timelineId, setTimelineId] = useState(edit?.timelineId ?? event?.timelineId ?? "");
  const [priorState, setPriorState] = useState(edit?.priorState ?? "");
  const [newState, setNewState] = useState(edit?.newState ?? "");
  const [timing, setTiming] = useState<WorldTransitionTiming>(edit?.timing ?? "immediate");
  const [consequenceCategory, setConsequenceCategory] = useState<WorldTransitionCategory>(
    edit?.consequenceCategory ?? "social",
  );
  const [directness, setDirectness] = useState<WorldTransitionDirectness>(
    edit?.directness ?? "direct",
  );
  const [basis, setBasis] = useState<WorldTransitionBasis>(edit?.basis ?? "explicit");
  const [certainty, setCertainty] = useState<WorldTransitionCertainty>(edit?.certainty ?? "likely");
  const [validFrom, setValidFrom] = useState(edit?.validFrom ?? "");
  const [validTo, setValidTo] = useState(edit?.validTo ?? "");
  const [error, setError] = useState<string | null>(null);
  const entitySelectRef = useRef<HTMLSelectElement>(null);
  const eventSelectRef = useRef<HTMLSelectElement>(null);
  const priorRef = useRef<HTMLTextAreaElement>(null);
  const focusedFirstField = useRef(false);

  const structure = useQuery({
    queryKey: queryKeys.narrativeStructure,
    queryFn: () => command("get_narrative_structure"),
    enabled: open,
    staleTime: 0,
  });
  const events = useQuery({
    queryKey: queryKeys.events,
    queryFn: () => command("list_events"),
    enabled: open,
    staleTime: 0,
  });
  const entities = useQuery({
    queryKey: queryKeys.entities("", null),
    queryFn: () => command("list_entities", { filter: { query: null, kind: null } }),
    enabled: open && !fixedEntity,
    staleTime: 0,
  });

  const loadingStructure = structure.isPending || structure.isFetching;
  const loadingEvents = events.isPending || events.isFetching;
  const loadingEntities = entities.isPending || entities.isFetching;
  const structureReady = Boolean(structure.data) && !loadingStructure && !structure.isError;
  const eventsReady = Boolean(events.data) && !loadingEvents && !events.isError;
  const entitiesReady =
    Boolean(fixedEntity) || (Boolean(entities.data) && !loadingEntities && !entities.isError);
  const activeEntities = (entities.data ?? []).filter(
    (entry) =>
      entry.status === "active" && (entry.kind === "location" || entry.kind === "organization"),
  );
  const activeEvents = (events.data ?? []).filter((entry) => !entry.archivedAt);
  const activeFrames = (structure.data?.frames ?? []).filter((entry) => !entry.archivedAt);
  const activeTimelines = (structure.data?.timelines ?? []).filter((entry) => !entry.archivedAt);
  const missingEntity = Boolean(
    entitiesReady &&
    !fixedEntity &&
    affectedEntityId &&
    !activeEntities.some((entry) => entry.id === affectedEntityId),
  );
  const missingEvent = Boolean(
    eventsReady && eventId && !activeEvents.some((entry) => entry.id === eventId),
  );
  const missingFrame = Boolean(
    structureReady && frameId && !activeFrames.some((entry) => entry.id === frameId),
  );
  const missingTimeline = Boolean(
    structureReady && timelineId && !activeTimelines.some((entry) => entry.id === timelineId),
  );

  useEffect(() => {
    if (!open || focusedFirstField.current) return;
    const target = fixedEntity
      ? eventSelectRef.current
      : event?.id
        ? priorRef.current
        : entitySelectRef.current;
    if (!target || (target instanceof HTMLSelectElement && target.disabled)) return;
    target.focus();
    focusedFirstField.current = true;
  }, [open, fixedEntity, event?.id, eventsReady, entitiesReady]);

  const save = useMutation({
    mutationFn: () =>
      command("save_world_transition", {
        input: {
          transitionId: edit?.id ?? null,
          affectedEntityId: fixedEntity?.id ?? affectedEntityId,
          eventId,
          frameId,
          timelineId: timelineId || null,
          priorState: priorState.trim(),
          newState: newState.trim(),
          timing,
          consequenceCategory,
          directness,
          basis,
          certainty,
          validFrom: validFrom.trim() || null,
          validTo: validTo.trim() || null,
        },
      }),
    onSuccess: async (saved) => {
      await onSaved(saved);
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const canSubmit =
    entitiesReady &&
    eventsReady &&
    structureReady &&
    Boolean(fixedEntity?.id ?? affectedEntityId) &&
    Boolean(eventId) &&
    Boolean(frameId) &&
    !missingEntity &&
    !missingEvent &&
    !missingFrame &&
    !missingTimeline &&
    Boolean(priorState.trim()) &&
    Boolean(newState.trim()) &&
    !save.isPending;

  const submit = (formEvent: FormEvent) => {
    formEvent.preventDefault();
    if (!canSubmit) return;
    setError(null);
    save.mutate();
  };

  const changeEvent = (nextEventId: string) => {
    setEventId(nextEventId);
    if (edit?.eventId === nextEventId) return;
    const chosen = activeEvents.find((entry) => entry.id === nextEventId);
    if (chosen) {
      setFrameId(chosen.frameId);
      setTimelineId(chosen.timelineId ?? "");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] max-w-2xl flex-col overflow-hidden"
        aria-describedby="world-transition-dialog-description"
      >
        <DialogHeader className="shrink-0">
          <p className="eyebrow text-vermilion">World change</p>
          <DialogTitle>{edit ? "Edit world change." : "Record a world change."}</DialogTitle>
          <DialogDescription id="world-transition-dialog-description">
            Record a before-and-after change at a story event.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={submit}
          onKeyDown={submitOnModEnter}
          className="mt-6 flex min-h-0 flex-1 flex-col"
        >
          <div className="scroll-thin min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
            <div className="grid gap-3 sm:grid-cols-2">
              {fixedEntity ? null : (
                <div>
                  <label htmlFor="world-transition-entity" className="eyebrow block text-ink-faint">
                    Affected place or organization
                  </label>
                  <select
                    ref={entitySelectRef}
                    id="world-transition-entity"
                    value={affectedEntityId}
                    disabled={!entitiesReady || save.isPending}
                    onChange={(changeEvent) => setAffectedEntityId(changeEvent.target.value)}
                    className={selectClass}
                  >
                    <option value="" disabled>
                      {loadingEntities ? "Reading places and organizations…" : "Choose an entity"}
                    </option>
                    {missingEntity ? (
                      <option value={affectedEntityId} disabled>
                        {edit?.affectedEntityName ?? "Current entity"} (archived)
                      </option>
                    ) : null}
                    {activeEntities.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label htmlFor="world-transition-event" className="eyebrow block text-ink-faint">
                  Triggered by event
                </label>
                <select
                  ref={eventSelectRef}
                  id="world-transition-event"
                  value={eventId}
                  disabled={!eventsReady || eventLocked || save.isPending}
                  onChange={(change) => changeEvent(change.target.value)}
                  className={selectClass}
                >
                  <option value="" disabled>
                    {loadingEvents ? "Reading events…" : "Choose an event"}
                  </option>
                  {missingEvent ? (
                    <option value={eventId} disabled>
                      {edit?.eventTitle ?? "Current event"} (archived)
                    </option>
                  ) : null}
                  {activeEvents.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <fieldset className="space-y-3">
              <legend className="eyebrow text-ink-faint">Prior state → new state</legend>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="world-transition-prior" className="eyebrow block text-ink-faint">
                    Prior state
                  </label>
                  {!edit && priorSuggestion ? (
                    <button
                      type="button"
                      onClick={() => setPriorState(priorSuggestion)}
                      className="text-meta text-ink-soft underline decoration-rule-strong underline-offset-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion"
                    >
                      Use latest confirmed state
                    </button>
                  ) : null}
                </div>
                <textarea
                  ref={priorRef}
                  id="world-transition-prior"
                  value={priorState}
                  onChange={(change) => setPriorState(change.target.value)}
                  className={`${fieldClass} min-h-24 resize-y`}
                  placeholder="The harbour is open to trade."
                  maxLength={4000}
                />
              </div>
              <div>
                <label htmlFor="world-transition-new" className="eyebrow block text-ink-faint">
                  New state
                </label>
                <textarea
                  id="world-transition-new"
                  value={newState}
                  onChange={(change) => setNewState(change.target.value)}
                  className={`${fieldClass} min-h-24 resize-y`}
                  placeholder="The harbour is closed until the storm passes."
                  maxLength={4000}
                />
              </div>
            </fieldset>

            <fieldset className="space-y-3">
              <legend className="eyebrow text-ink-faint">Timing, category, and certainty</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="world-transition-timing" className="eyebrow block text-ink-faint">
                    Timing
                  </label>
                  <select
                    id="world-transition-timing"
                    value={timing}
                    onChange={(change) => setTiming(change.target.value as WorldTransitionTiming)}
                    className={selectClass}
                  >
                    {WORLD_TRANSITION_TIMINGS.map((value) => (
                      <option key={value} value={value}>
                        {WORLD_TRANSITION_TIMING_LABELS[value]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="world-transition-category"
                    className="eyebrow block text-ink-faint"
                  >
                    Category
                  </label>
                  <select
                    id="world-transition-category"
                    value={consequenceCategory}
                    onChange={(change) =>
                      setConsequenceCategory(change.target.value as WorldTransitionCategory)
                    }
                    className={selectClass}
                  >
                    {WORLD_TRANSITION_CATEGORIES.map((value) => (
                      <option key={value} value={value}>
                        {WORLD_TRANSITION_CATEGORY_LABELS[value]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="world-transition-directness"
                    className="eyebrow block text-ink-faint"
                  >
                    Direct or indirect
                  </label>
                  <select
                    id="world-transition-directness"
                    value={directness}
                    onChange={(change) =>
                      setDirectness(change.target.value as WorldTransitionDirectness)
                    }
                    className={selectClass}
                  >
                    {WORLD_TRANSITION_DIRECTNESSES.map((value) => (
                      <option key={value} value={value}>
                        {WORLD_TRANSITION_DIRECTNESS_LABELS[value]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="world-transition-certainty"
                    className="eyebrow block text-ink-faint"
                  >
                    Certainty
                  </label>
                  <select
                    id="world-transition-certainty"
                    value={certainty}
                    onChange={(change) =>
                      setCertainty(change.target.value as WorldTransitionCertainty)
                    }
                    className={selectClass}
                  >
                    {WORLD_TRANSITION_CERTAINTIES.map((value) => (
                      <option key={value} value={value}>
                        {WORLD_TRANSITION_CERTAINTY_LABELS[value]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="world-transition-basis" className="eyebrow block text-ink-faint">
                  Basis
                </label>
                <select
                  id="world-transition-basis"
                  value={basis}
                  onChange={(change) => setBasis(change.target.value as WorldTransitionBasis)}
                  className={selectClass}
                  aria-describedby="world-transition-basis-help"
                >
                  {WORLD_TRANSITION_BASES.map((value) => (
                    <option key={value} value={value}>
                      {WORLD_TRANSITION_BASIS_LABELS[value]}
                    </option>
                  ))}
                </select>
                <p
                  id="world-transition-basis-help"
                  className="mt-2 text-[0.72rem] leading-relaxed text-ink-faint"
                >
                  {WORLD_TRANSITION_BASIS_HELP[basis]}
                </p>
              </div>
            </fieldset>

            <fieldset className="space-y-3">
              <legend className="eyebrow text-ink-faint">Frame, timeline, and labels</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="world-transition-frame" className="eyebrow block text-ink-faint">
                    Frame
                  </label>
                  <select
                    id="world-transition-frame"
                    value={frameId}
                    disabled={!structureReady || !eventId || save.isPending}
                    onChange={(change) => setFrameId(change.target.value)}
                    className={selectClass}
                  >
                    <option value="" disabled>
                      {loadingStructure
                        ? "Reading story context…"
                        : eventId
                          ? "Choose a frame"
                          : "Choose an event first"}
                    </option>
                    {missingFrame ? (
                      <option value={frameId} disabled>
                        {edit?.frameLabel ?? "Current frame"} (archived)
                      </option>
                    ) : null}
                    {activeFrames.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="world-transition-timeline"
                    className="eyebrow block text-ink-faint"
                  >
                    Timeline
                  </label>
                  <select
                    id="world-transition-timeline"
                    value={timelineId}
                    disabled={!structureReady || !eventId || save.isPending}
                    onChange={(change) => setTimelineId(change.target.value)}
                    className={selectClass}
                  >
                    <option value="">No timeline</option>
                    {missingTimeline ? (
                      <option value={timelineId} disabled>
                        {edit?.timelineLabel ?? "Current timeline"} (archived)
                      </option>
                    ) : null}
                    {activeTimelines.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="world-transition-valid-from"
                    className="eyebrow block text-ink-faint"
                  >
                    Valid from (optional)
                  </label>
                  <Input
                    id="world-transition-valid-from"
                    value={validFrom}
                    onChange={(change) => setValidFrom(change.target.value)}
                    className="mt-2 h-10 text-sm"
                    placeholder="After the storm"
                    maxLength={200}
                  />
                </div>
                <div>
                  <label
                    htmlFor="world-transition-valid-to"
                    className="eyebrow block text-ink-faint"
                  >
                    Valid to (optional)
                  </label>
                  <Input
                    id="world-transition-valid-to"
                    value={validTo}
                    onChange={(change) => setValidTo(change.target.value)}
                    className="mt-2 h-10 text-sm"
                    placeholder="Optional end"
                    maxLength={200}
                  />
                </div>
              </div>
            </fieldset>

            {loadingStructure || loadingEvents || loadingEntities ? (
              <p className="flex items-center gap-2 text-sm text-ink-soft">
                <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
                Reading story context…
              </p>
            ) : structure.isError ? (
              <p className="text-sm text-vermilion" role="alert">
                {errorMessage(structure.error)}
              </p>
            ) : events.isError ? (
              <p className="text-sm text-vermilion" role="alert">
                {errorMessage(events.error)}
              </p>
            ) : entities.isError && !fixedEntity ? (
              <p className="text-sm text-vermilion" role="alert">
                {errorMessage(entities.error)}
              </p>
            ) : null}
            {error ? (
              <p
                className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep"
                role="alert"
              >
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter className="mt-6 shrink-0 border-t border-rule pt-4">
            <p className="mr-auto self-center text-[0.72rem] text-ink-faint">
              {modShortcut("Enter")} to save
            </p>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {save.isPending ? "Saving…" : edit ? "Save world change" : "Record world change"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

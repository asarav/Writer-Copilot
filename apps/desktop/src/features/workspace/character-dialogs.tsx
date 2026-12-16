import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import type {
  CharacterProfile,
  CharacterState,
  CharacterStateKind,
  EntitySummary,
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
  CHARACTER_PROFILE_FIELDS,
  CHARACTER_STATE_KINDS,
  CHARACTER_STATE_KIND_LABELS,
} from "@/features/workspace/character-model";

const fieldClass =
  "mt-2 w-full border border-rule bg-paper-raised px-3 py-2 font-serif text-sm leading-relaxed text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion";

export function CharacterProfileDialog({
  open,
  onOpenChange,
  entity,
  profile,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entity: EntitySummary;
  profile: CharacterProfile | null;
  onSaved: () => Promise<void>;
}) {
  const [summary, setSummary] = useState(profile?.summary ?? "");
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const field of CHARACTER_PROFILE_FIELDS) {
      initial[field.key] = profile?.[field.key] ?? "";
    }
    return initial;
  });
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () =>
      command("save_character_profile", {
        input: {
          entityId: entity.id,
          summary: summary.trim() || null,
          temperament: values.temperament?.trim() || null,
          valuesNotes: values.valuesNotes?.trim() || null,
          motivations: values.motivations?.trim() || null,
          fears: values.fears?.trim() || null,
          strengths: values.strengths?.trim() || null,
          weaknesses: values.weaknesses?.trim() || null,
          behaviorPatterns: values.behaviorPatterns?.trim() || null,
          speechProfile: values.speechProfile?.trim() || null,
          physicalExpression: values.physicalExpression?.trim() || null,
          socialBehavior: values.socialBehavior?.trim() || null,
        },
      }),
    onSuccess: async () => {
      await onSaved();
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (save.isPending) return;
    setError(null);
    save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] max-w-2xl flex-col overflow-hidden"
        aria-describedby="character-profile-dialog-description"
      >
        <DialogHeader className="shrink-0">
          <p className="eyebrow text-vermilion">Enduring character</p>
          <DialogTitle>
            {profile ? "Edit character profile." : "Write a character profile."}
          </DialogTitle>
          <DialogDescription id="character-profile-dialog-description">
            Record who {entity.name} is across the story. Temporary feelings, conditions, and goals
            belong in states over time.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={submit}
          onKeyDown={submitOnModEnter}
          className="mt-6 flex min-h-0 flex-1 flex-col"
        >
          <div className="scroll-thin min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            <div>
              <label htmlFor="character-profile-summary" className="eyebrow block text-ink-faint">
                Summary
              </label>
              <Input
                id="character-profile-summary"
                autoFocus
                value={summary}
                onChange={(event) => setSummary(event.target.value)}
                className="mt-2 h-10 text-sm"
                placeholder="One line that fixes who this character is"
                maxLength={4000}
              />
            </div>
            {CHARACTER_PROFILE_FIELDS.map((field) => (
              <div key={field.key}>
                <label
                  htmlFor={`character-profile-${field.key}`}
                  className="eyebrow block text-ink-faint"
                >
                  {field.label}
                </label>
                <textarea
                  id={`character-profile-${field.key}`}
                  value={values[field.key] ?? ""}
                  onChange={(event) =>
                    setValues((current) => ({ ...current, [field.key]: event.target.value }))
                  }
                  className={`${fieldClass} min-h-20 resize-y`}
                  placeholder={field.placeholder}
                  maxLength={20000}
                />
              </div>
            ))}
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
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Saving…" : profile ? "Save profile" : "Create profile"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CharacterStateDialog({
  open,
  onOpenChange,
  entity,
  state,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entity: EntitySummary;
  state?: CharacterState;
  onSaved: () => Promise<void>;
}) {
  const [kind, setKind] = useState<CharacterStateKind>(state?.kind ?? "emotional");
  const [label, setLabel] = useState(state?.label ?? "");
  const [details, setDetails] = useState(state?.details ?? "");
  const [frameId, setFrameId] = useState(state?.frameId ?? "");
  const [timelineId, setTimelineId] = useState(state?.timelineId ?? "");
  const [eventId, setEventId] = useState(state?.eventId ?? "");
  const [timeLabel, setTimeLabel] = useState(state?.timeLabel ?? "");
  const [validFrom, setValidFrom] = useState(state?.validFrom ?? "");
  const [validTo, setValidTo] = useState(state?.validTo ?? "");
  const [error, setError] = useState<string | null>(null);

  const structure = useQuery({
    queryKey: queryKeys.narrativeStructure,
    queryFn: () => command("get_narrative_structure"),
    enabled: open,
  });
  const events = useQuery({
    queryKey: queryKeys.events,
    queryFn: () => command("list_events"),
    enabled: open,
  });

  const activeFrameId = frameId || structure.data?.defaultFrameId || "";
  const frames = (structure.data?.frames ?? []).filter((frame) => !frame.archivedAt);
  const timelines = (structure.data?.timelines ?? []).filter((timeline) => !timeline.archivedAt);
  const availableEvents = (events.data ?? []).filter((event) => !event.archivedAt);

  const save = useMutation({
    mutationFn: () =>
      command("save_character_state", {
        input: {
          stateId: state?.id ?? null,
          entityId: entity.id,
          kind,
          label: label.trim(),
          details: details.trim() || null,
          frameId: activeFrameId,
          timelineId: timelineId || null,
          eventId: eventId || null,
          timeLabel: timeLabel.trim() || null,
          validFrom: validFrom.trim() || null,
          validTo: validTo.trim() || null,
        },
      }),
    onSuccess: async () => {
      await onSaved();
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });
  const canSubmit =
    Boolean(label.trim()) &&
    Boolean(activeFrameId) &&
    !structure.isPending &&
    !structure.isError &&
    !save.isPending;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setError(null);
    save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] max-w-2xl flex-col overflow-hidden"
        aria-describedby="character-state-dialog-description"
      >
        <DialogHeader className="shrink-0">
          <p className="eyebrow text-vermilion">State over time</p>
          <DialogTitle>{state ? "Edit character state." : "Add a character state."}</DialogTitle>
          <DialogDescription id="character-state-dialog-description">
            Record a temporary emotional, physical, social, goal, or belief state for {entity.name}.
            Link it to a story frame, event, and time so it stays distinct from the profile.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={submit}
          onKeyDown={submitOnModEnter}
          className="mt-6 flex min-h-0 flex-1 flex-col"
        >
          <div className="scroll-thin min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="character-state-kind" className="eyebrow block text-ink-faint">
                  Kind
                </label>
                <select
                  id="character-state-kind"
                  value={kind}
                  onChange={(event) => setKind(event.target.value as CharacterStateKind)}
                  className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
                >
                  {CHARACTER_STATE_KINDS.map((value) => (
                    <option key={value} value={value}>
                      {CHARACTER_STATE_KIND_LABELS[value]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="character-state-label" className="eyebrow block text-ink-faint">
                  Label
                </label>
                <Input
                  id="character-state-label"
                  autoFocus
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                  className="mt-2 h-10 text-sm"
                  placeholder="Grieving, wounded, sworn to return"
                  maxLength={200}
                />
              </div>
            </div>
            <div>
              <label htmlFor="character-state-details" className="eyebrow block text-ink-faint">
                Details
              </label>
              <textarea
                id="character-state-details"
                value={details}
                onChange={(event) => setDetails(event.target.value)}
                className={`${fieldClass} min-h-20 resize-y`}
                placeholder="What this state looks like, what caused it, and how it shows."
                maxLength={20000}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="character-state-frame" className="eyebrow block text-ink-faint">
                  Frame
                </label>
                <select
                  id="character-state-frame"
                  value={activeFrameId}
                  onChange={(event) => setFrameId(event.target.value)}
                  disabled={structure.isPending || !frames.length}
                  className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink disabled:opacity-60"
                >
                  {frames.map((frame) => (
                    <option key={frame.id} value={frame.id}>
                      {frame.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="character-state-timeline" className="eyebrow block text-ink-faint">
                  Timeline
                </label>
                <select
                  id="character-state-timeline"
                  value={timelineId}
                  onChange={(event) => setTimelineId(event.target.value)}
                  className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
                >
                  <option value="">No timeline</option>
                  {timelines.map((timeline) => (
                    <option key={timeline.id} value={timeline.id}>
                      {timeline.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="character-state-event" className="eyebrow block text-ink-faint">
                Linked event
              </label>
              <select
                id="character-state-event"
                value={eventId}
                onChange={(event) => setEventId(event.target.value)}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                <option value="">No event</option>
                {availableEvents.map((event) => (
                  <option key={event.id} value={event.id}>
                    {event.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="character-state-time" className="eyebrow block text-ink-faint">
                  Time label
                </label>
                <Input
                  id="character-state-time"
                  value={timeLabel}
                  onChange={(event) => setTimeLabel(event.target.value)}
                  className="mt-2 h-10 text-sm"
                  placeholder="Night, Year 12"
                  maxLength={200}
                />
              </div>
              <div>
                <label htmlFor="character-state-from" className="eyebrow block text-ink-faint">
                  Valid from
                </label>
                <Input
                  id="character-state-from"
                  value={validFrom}
                  onChange={(event) => setValidFrom(event.target.value)}
                  className="mt-2 h-10 text-sm"
                  placeholder="YYYY-MM-DD or label"
                  maxLength={200}
                />
              </div>
              <div>
                <label htmlFor="character-state-to" className="eyebrow block text-ink-faint">
                  Valid to
                </label>
                <Input
                  id="character-state-to"
                  value={validTo}
                  onChange={(event) => setValidTo(event.target.value)}
                  className="mt-2 h-10 text-sm"
                  placeholder="Optional end"
                  maxLength={200}
                />
              </div>
            </div>
            {structure.isPending ? (
              <p className="flex items-center gap-2 text-sm text-ink-soft">
                <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
                Reading story structure…
              </p>
            ) : structure.isError ? (
              <p className="text-sm text-vermilion" role="alert">
                {errorMessage(structure.error)}
              </p>
            ) : null}
            {events.isError ? (
              <p className="text-sm text-vermilion" role="alert">
                {errorMessage(events.error)}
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
              {save.isPending ? "Saving…" : state ? "Save state" : "Add state"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

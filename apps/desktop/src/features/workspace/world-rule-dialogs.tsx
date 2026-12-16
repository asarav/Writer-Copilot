import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import type {
  EntitySummary,
  NarrativeEvent,
  NarrativeFrame,
  NarrativeTimeline,
  WorldRule,
  WorldRuleCertainty,
  WorldRuleKind,
  WorldRuleScope,
} from "@writer-copilot/contracts";
import { command } from "@/lib/api";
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
  WORLD_RULE_CERTAINTIES,
  WORLD_RULE_CERTAINTY_LABELS,
  WORLD_RULE_KINDS,
  WORLD_RULE_KIND_LABELS,
  WORLD_RULE_SCOPES,
  WORLD_RULE_SCOPE_LABELS,
} from "@/features/workspace/world-rules-model";

const fieldClass =
  "mt-1 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink disabled:opacity-60";

function modEnter(event: KeyboardEvent<HTMLFormElement>) {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    event.currentTarget.requestSubmit();
  }
}

export function WorldRuleDialog({
  rule,
  entities,
  frames,
  timelines,
  ready,
  onClose,
  onSaved,
}: {
  rule?: WorldRule;
  entities: EntitySummary[];
  frames: NarrativeFrame[];
  timelines: NarrativeTimeline[];
  ready: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const titleRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(rule?.title ?? "");
  const [statement, setStatement] = useState(rule?.statement ?? "");
  const [kind, setKind] = useState<WorldRuleKind>(rule?.kind ?? "physical");
  const [scope, setScope] = useState<WorldRuleScope>(rule?.scope ?? "global");
  const [scopeEntityId, setScopeEntityId] = useState(rule?.scopeEntityId ?? "");
  const [scopeCustomText, setScopeCustomText] = useState(rule?.scopeCustomText ?? "");
  const [frameId, setFrameId] = useState(rule?.frameId ?? "");
  const [timelineId, setTimelineId] = useState(rule?.timelineId ?? "");
  const [certainty, setCertainty] = useState<WorldRuleCertainty>(rule?.certainty ?? "certain");
  const [validFrom, setValidFrom] = useState(rule?.validFrom ?? "");
  const [validTo, setValidTo] = useState(rule?.validTo ?? "");
  const [error, setError] = useState<string | null>(null);
  const activeFrames = frames.filter((frame) => !frame.archivedAt);
  const activeTimelines = timelines.filter((timeline) => !timeline.archivedAt);
  const selectedFrameId = frameId || activeFrames[0]?.id || "";

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const save = useMutation({
    mutationFn: () =>
      command("save_world_rule", {
        input: {
          ruleId: rule?.id ?? null,
          title,
          statement,
          kind,
          scope,
          scopeEntityId: scope === "entity" ? scopeEntityId || null : null,
          scopeCustomText: scope === "custom" ? scopeCustomText || null : null,
          frameId: selectedFrameId,
          timelineId: timelineId || null,
          certainty,
          validFrom: validFrom.trim() || null,
          validTo: validTo.trim() || null,
        },
      }),
    onSuccess: onSaved,
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (save.isPending) return;
    setError(null);
    save.mutate();
  };
  const canSave =
    ready &&
    title.trim().length > 0 &&
    statement.trim().length > 0 &&
    Boolean(selectedFrameId) &&
    (scope !== "entity" || Boolean(scopeEntityId)) &&
    (scope !== "custom" || scopeCustomText.trim().length > 0);

  return (
    <Dialog open onOpenChange={(next) => !save.isPending && !next && onClose()}>
      <DialogContent aria-describedby="world-rule-dialog-description" className="max-w-2xl">
        <DialogHeader>
          <p className="eyebrow text-vermilion">World rule</p>
          <DialogTitle>{rule ? "Edit world rule." : "Add a world rule."}</DialogTitle>
          <DialogDescription id="world-rule-dialog-description">
            Describe what normally holds in this world. Editing resets review to Unreviewed.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} onKeyDown={modEnter} className="mt-5 space-y-4">
          <div>
            <label htmlFor="rule-title" className="eyebrow block text-ink-faint">
              Title
            </label>
            <input
              ref={titleRef}
              id="rule-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className={fieldClass}
              maxLength={200}
            />
          </div>
          <div>
            <label htmlFor="rule-statement" className="eyebrow block text-ink-faint">
              Statement
            </label>
            <textarea
              id="rule-statement"
              value={statement}
              onChange={(event) => setStatement(event.target.value)}
              className={`${fieldClass} min-h-24 py-2`}
              maxLength={4000}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="rule-kind" className="eyebrow block text-ink-faint">
                Kind
              </label>
              <select
                id="rule-kind"
                value={kind}
                onChange={(event) => setKind(event.target.value as WorldRuleKind)}
                className={fieldClass}
              >
                {WORLD_RULE_KINDS.map((value) => (
                  <option key={value} value={value}>
                    {WORLD_RULE_KIND_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rule-scope" className="eyebrow block text-ink-faint">
                Scope
              </label>
              <select
                id="rule-scope"
                value={scope}
                onChange={(event) => setScope(event.target.value as WorldRuleScope)}
                className={fieldClass}
              >
                {WORLD_RULE_SCOPES.map((value) => (
                  <option key={value} value={value}>
                    {WORLD_RULE_SCOPE_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
            {scope === "entity" ? (
              <div>
                <label htmlFor="rule-scope-entity" className="eyebrow block text-ink-faint">
                  Scope entity
                </label>
                <select
                  id="rule-scope-entity"
                  value={scopeEntityId}
                  disabled={!ready || save.isPending}
                  onChange={(event) => setScopeEntityId(event.target.value)}
                  className={fieldClass}
                >
                  <option value="">Choose an entity</option>
                  {entities.map((entity) => (
                    <option key={entity.id} value={entity.id}>
                      {entity.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            {scope === "custom" ? (
              <div>
                <label htmlFor="rule-scope-custom" className="eyebrow block text-ink-faint">
                  Custom scope
                </label>
                <input
                  id="rule-scope-custom"
                  value={scopeCustomText}
                  onChange={(event) => setScopeCustomText(event.target.value)}
                  className={fieldClass}
                  maxLength={200}
                />
              </div>
            ) : null}
            <div>
              <label htmlFor="rule-frame" className="eyebrow block text-ink-faint">
                Frame
              </label>
              <select
                id="rule-frame"
                value={selectedFrameId}
                disabled={!ready || save.isPending}
                onChange={(event) => setFrameId(event.target.value)}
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
              <label htmlFor="rule-timeline" className="eyebrow block text-ink-faint">
                Timeline
              </label>
              <select
                id="rule-timeline"
                value={timelineId}
                disabled={!ready || save.isPending}
                onChange={(event) => setTimelineId(event.target.value)}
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
              <label htmlFor="rule-certainty" className="eyebrow block text-ink-faint">
                Certainty
              </label>
              <select
                id="rule-certainty"
                value={certainty}
                onChange={(event) => setCertainty(event.target.value as WorldRuleCertainty)}
                className={fieldClass}
              >
                {WORLD_RULE_CERTAINTIES.map((value) => (
                  <option key={value} value={value}>
                    {WORLD_RULE_CERTAINTY_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rule-valid-from" className="eyebrow block text-ink-faint">
                Valid from
              </label>
              <input
                id="rule-valid-from"
                value={validFrom}
                onChange={(event) => setValidFrom(event.target.value)}
                className={fieldClass}
                maxLength={200}
              />
            </div>
            <div>
              <label htmlFor="rule-valid-to" className="eyebrow block text-ink-faint">
                Valid to
              </label>
              <input
                id="rule-valid-to"
                value={validTo}
                onChange={(event) => setValidTo(event.target.value)}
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
              {save.isPending ? "Saving…" : rule ? "Save rule" : "Add rule"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RuleExceptionDialog({
  rule,
  exception,
  entities,
  events,
  ready,
  onClose,
  onSaved,
}: {
  rule: WorldRule;
  exception?: WorldRule["exceptions"][number];
  entities: EntitySummary[];
  events: NarrativeEvent[];
  ready: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const [description, setDescription] = useState(exception?.description ?? "");
  const [scopeEntityId, setScopeEntityId] = useState(exception?.scopeEntityId ?? "");
  const [eventId, setEventId] = useState(exception?.eventId ?? "");
  const [validFrom, setValidFrom] = useState(exception?.validFrom ?? "");
  const [validTo, setValidTo] = useState(exception?.validTo ?? "");
  const [error, setError] = useState<string | null>(null);
  const activeEntities = entities.filter((entity) => entity.status === "active");
  const activeEvents = events.filter((event) => !event.archivedAt);
  useEffect(() => {
    descriptionRef.current?.focus();
  }, []);
  const save = useMutation({
    mutationFn: () =>
      command("save_world_rule_exception", {
        input: {
          exceptionId: exception?.id ?? null,
          ruleId: rule.id,
          description,
          scopeEntityId: scopeEntityId || null,
          eventId: eventId || null,
          validFrom: validFrom.trim() || null,
          validTo: validTo.trim() || null,
        },
      }),
    onSuccess: onSaved,
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });
  return (
    <Dialog open onOpenChange={(next) => !save.isPending && !next && onClose()}>
      <DialogContent aria-describedby="rule-exception-description" className="max-w-xl">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Exception</p>
          <DialogTitle>{exception ? "Edit rule exception." : "Add rule exception."}</DialogTitle>
          <DialogDescription id="rule-exception-description">
            An exception stays valid and never blocks a change. Adding or editing one resets the
            rule to Unreviewed.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (save.isPending) return;
            setError(null);
            save.mutate();
          }}
          onKeyDown={modEnter}
          className="mt-5 space-y-4"
        >
          <div>
            <label htmlFor="exception-description" className="eyebrow block text-ink-faint">
              Description
            </label>
            <textarea
              ref={descriptionRef}
              id="exception-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className={`${fieldClass} min-h-24 py-2`}
              maxLength={4000}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="exception-entity" className="eyebrow block text-ink-faint">
                Scope entity
              </label>
              <select
                id="exception-entity"
                value={scopeEntityId}
                disabled={!ready || save.isPending}
                onChange={(event) => setScopeEntityId(event.target.value)}
                className={fieldClass}
              >
                <option value="">Any entity</option>
                {activeEntities.map((entity) => (
                  <option key={entity.id} value={entity.id}>
                    {entity.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="exception-event" className="eyebrow block text-ink-faint">
                Event
              </label>
              <select
                id="exception-event"
                value={eventId}
                disabled={!ready || save.isPending}
                onChange={(event) => setEventId(event.target.value)}
                className={fieldClass}
              >
                <option value="">Any event</option>
                {activeEvents.map((event) => (
                  <option key={event.id} value={event.id}>
                    {event.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="exception-valid-from" className="eyebrow block text-ink-faint">
                Valid from
              </label>
              <input
                id="exception-valid-from"
                value={validFrom}
                onChange={(event) => setValidFrom(event.target.value)}
                className={fieldClass}
                maxLength={200}
              />
            </div>
            <div>
              <label htmlFor="exception-valid-to" className="eyebrow block text-ink-faint">
                Valid to
              </label>
              <input
                id="exception-valid-to"
                value={validTo}
                onChange={(event) => setValidTo(event.target.value)}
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
            <Button type="submit" disabled={!description.trim() || save.isPending}>
              {save.isPending ? "Saving…" : exception ? "Save exception" : "Add exception"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RuleInterpretationDialog({
  rule,
  interpretation,
  entities,
  ready,
  onClose,
  onSaved,
}: {
  rule: WorldRule;
  interpretation?: WorldRule["interpretations"][number];
  entities: EntitySummary[];
  ready: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const labelRef = useRef<HTMLInputElement>(null);
  const [label, setLabel] = useState(interpretation?.label ?? "");
  const [text, setText] = useState(interpretation?.interpretation ?? "");
  const [sourceEntityId, setSourceEntityId] = useState(interpretation?.sourceEntityId ?? "");
  const [certainty, setCertainty] = useState<WorldRuleCertainty>(
    interpretation?.certainty ?? "certain",
  );
  const [error, setError] = useState<string | null>(null);
  const activeEntities = entities.filter((entity) => entity.status === "active");
  useEffect(() => {
    labelRef.current?.focus();
  }, []);
  const save = useMutation({
    mutationFn: () =>
      command("save_world_rule_interpretation", {
        input: {
          interpretationId: interpretation?.id ?? null,
          ruleId: rule.id,
          label,
          interpretation: text,
          sourceEntityId: sourceEntityId || null,
          certainty,
        },
      }),
    onSuccess: onSaved,
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });
  return (
    <Dialog open onOpenChange={(next) => !save.isPending && !next && onClose()}>
      <DialogContent aria-describedby="rule-interpretation-description" className="max-w-xl">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Interpretation</p>
          <DialogTitle>
            {interpretation ? "Edit interpretation." : "Add interpretation."}
          </DialogTitle>
          <DialogDescription id="rule-interpretation-description">
            Record a reading of the rule. Adding or editing one resets the rule to Unreviewed.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (save.isPending) return;
            setError(null);
            save.mutate();
          }}
          onKeyDown={modEnter}
          className="mt-5 space-y-4"
        >
          <div>
            <label htmlFor="interpretation-label" className="eyebrow block text-ink-faint">
              Label
            </label>
            <input
              ref={labelRef}
              id="interpretation-label"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              className={fieldClass}
              maxLength={200}
            />
          </div>
          <div>
            <label htmlFor="interpretation-text" className="eyebrow block text-ink-faint">
              Interpretation
            </label>
            <textarea
              id="interpretation-text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              className={`${fieldClass} min-h-24 py-2`}
              maxLength={4000}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="interpretation-source" className="eyebrow block text-ink-faint">
                Source entity
              </label>
              <select
                id="interpretation-source"
                value={sourceEntityId}
                disabled={!ready || save.isPending}
                onChange={(event) => setSourceEntityId(event.target.value)}
                className={fieldClass}
              >
                <option value="">No source entity</option>
                {activeEntities.map((entity) => (
                  <option key={entity.id} value={entity.id}>
                    {entity.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="interpretation-certainty" className="eyebrow block text-ink-faint">
                Certainty
              </label>
              <select
                id="interpretation-certainty"
                value={certainty}
                onChange={(event) => setCertainty(event.target.value as WorldRuleCertainty)}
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
            <Button type="submit" disabled={!label.trim() || !text.trim() || save.isPending}>
              {save.isPending
                ? "Saving…"
                : interpretation
                  ? "Save interpretation"
                  : "Add interpretation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

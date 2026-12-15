import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import type {
  DocumentSummary,
  MeaningRecord,
  MeaningRecordKind,
  MeaningTargetKind,
  SaveMeaningTargetInput,
  WorldRuleCertainty,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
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
  MEANING_KINDS,
  MEANING_KIND_LABELS,
  MEANING_TARGET_KINDS,
  MEANING_TARGET_KIND_LABELS,
} from "@/features/workspace/meaning-model";
import {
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

export function MeaningDialog({
  documents,
  record,
  onClose,
  onSaved,
}: {
  documents: DocumentSummary[];
  record?: MeaningRecord;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const titleRef = useRef<HTMLInputElement>(null);
  const locked = Boolean(record?.archivedAt) || record?.reviewStatus === "superseded";
  const [kind, setKind] = useState<MeaningRecordKind>(record?.kind ?? "theme");
  const [title, setTitle] = useState(record?.title ?? "");
  const [statement, setStatement] = useState(record?.statement ?? "");
  const [frameId, setFrameId] = useState(record?.frameId ?? "");
  const [timelineId, setTimelineId] = useState(record?.timelineId ?? "");
  const [validFrom, setValidFrom] = useState(record?.validFrom ?? "");
  const [validTo, setValidTo] = useState(record?.validTo ?? "");
  const [certainty, setCertainty] = useState<WorldRuleCertainty>(record?.certainty ?? "likely");
  const [labelsInput, setLabelsInput] = useState((record?.labels ?? []).join(", "));
  const [targets, setTargets] = useState<SaveMeaningTargetInput[]>(
    (record?.targets ?? []).map((target) => ({ kind: target.kind, id: target.id })),
  );
  const [targetFilter, setTargetFilter] = useState("");
  const [error, setError] = useState<string | null>(null);

  const structure = useQuery({
    queryKey: queryKeys.narrativeStructure,
    queryFn: () => command("get_narrative_structure"),
    staleTime: 0,
  });
  const scenes = useQuery({
    queryKey: queryKeys.scenes(null),
    queryFn: () => command("list_scenes", { documentId: null }),
    staleTime: 0,
  });
  const events = useQuery({
    queryKey: queryKeys.events,
    queryFn: () => command("list_events"),
    staleTime: 0,
  });
  const loading = structure.isPending || scenes.isPending || events.isPending;
  const loadError = structure.isError || scenes.isError || events.isError;
  const ready = !loading && !loadError;
  const activeFrames = (structure.data?.frames ?? []).filter((frame) => !frame.archivedAt);
  const activeTimelines = (structure.data?.timelines ?? []).filter(
    (timeline) => !timeline.archivedAt,
  );
  const selectedFrameId = frameId || activeFrames[0]?.id || "";

  const options: Array<{ kind: MeaningTargetKind; id: string; title: string }> = [
    ...documents.map((document) => ({
      kind: "document" as const,
      id: document.id,
      title: document.title,
    })),
    ...(scenes.data ?? []).map((scene) => ({
      kind: "scene" as const,
      id: scene.id,
      title: scene.title,
    })),
    ...(events.data ?? []).map((event) => ({
      kind: "event" as const,
      id: event.id,
      title: event.title,
    })),
  ];
  const selectedKeys = new Set(targets.map((target) => `${target.kind}:${target.id}`));
  const query = targetFilter.trim().toLowerCase();
  const filteredOptions = options.filter(
    (option) => !query || option.title.toLowerCase().includes(query),
  );
  const archivedTargets = (record?.targets ?? []).filter((target) => target.archived);

  const titleForTarget = (kind: MeaningTargetKind, id: string) =>
    options.find((option) => option.kind === kind && option.id === id)?.title ??
    record?.targets.find((target) => target.kind === kind && target.id === id)?.title ??
    "Unknown target";

  const toggleTarget = (kind: MeaningTargetKind, id: string) => {
    const key = `${kind}:${id}`;
    setTargets((current) =>
      current.some((target) => `${target.kind}:${target.id}` === key)
        ? current.filter((target) => `${target.kind}:${target.id}` !== key)
        : [...current, { kind, id }],
    );
  };
  const removeTarget = (kind: MeaningTargetKind, id: string) =>
    setTargets((current) =>
      current.filter((target) => !(target.kind === kind && target.id === id)),
    );

  const save = useMutation({
    mutationFn: () =>
      command("save_meaning_record", {
        input: {
          meaningRecordId: record?.id ?? null,
          kind,
          title,
          statement,
          labels: labelsInput
            .split(",")
            .map((label) => label.trim())
            .filter(Boolean),
          frameId: selectedFrameId,
          timelineId: timelineId || null,
          validFrom: validFrom.trim() || null,
          validTo: validTo.trim() || null,
          certainty,
          targets,
        },
      }),
    onSuccess: onSaved,
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (save.isPending || locked) return;
    setError(null);
    save.mutate();
  };
  const canSave =
    ready &&
    !locked &&
    title.trim().length > 0 &&
    statement.trim().length > 0 &&
    Boolean(selectedFrameId);

  return (
    <Dialog open onOpenChange={(next) => !save.isPending && !next && onClose()}>
      <DialogContent
        aria-describedby="meaning-dialog-description"
        className="max-h-[calc(100dvh-2rem)] max-w-2xl overflow-y-auto scroll-thin"
        onOpenAutoFocus={(focusEvent) => {
          focusEvent.preventDefault();
          titleRef.current?.focus();
        }}
      >
        <DialogHeader>
          <p className="eyebrow text-vermilion">Meaning record</p>
          <DialogTitle>{record ? "Edit meaning record." : "Add a meaning record."}</DialogTitle>
          <DialogDescription id="meaning-dialog-description">
            Record what you intend the story to mean. Editing resets review to Unreviewed and never
            changes the manuscript or other records.
          </DialogDescription>
        </DialogHeader>
        {locked ? (
          <div className="mt-5 space-y-4">
            <p role="alert" className="border border-rule bg-paper/60 px-3 py-2 text-sm text-ink">
              {record?.archivedAt
                ? "Archived meaning records are read-only."
                : "Superseded meaning records are read-only."}
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={submit} onKeyDown={modEnter} className="mt-5 space-y-4">
            {error ? (
              <p
                role="alert"
                className="border border-vermilion/40 bg-vermilion/5 px-3 py-2 text-sm text-vermilion"
              >
                {error}
              </p>
            ) : null}
            {loadError ? (
              <p
                role="alert"
                className="border border-vermilion/40 px-3 py-2 text-sm text-vermilion"
              >
                Could not load frames, chapters, scenes, or events. Close the dialog and try again.
              </p>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="meaning-kind" className="eyebrow block text-ink-faint">
                  Kind
                </label>
                <select
                  id="meaning-kind"
                  value={kind}
                  onChange={(event) => setKind(event.target.value as MeaningRecordKind)}
                  className={fieldClass}
                >
                  {MEANING_KINDS.map((option) => (
                    <option key={option} value={option}>
                      {MEANING_KIND_LABELS[option]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="meaning-certainty" className="eyebrow block text-ink-faint">
                  Certainty
                </label>
                <select
                  id="meaning-certainty"
                  value={certainty}
                  onChange={(event) => setCertainty(event.target.value as WorldRuleCertainty)}
                  className={fieldClass}
                >
                  {WORLD_RULE_CERTAINTIES.map((option) => (
                    <option key={option} value={option}>
                      {WORLD_RULE_CERTAINTY_LABELS[option]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="meaning-title" className="eyebrow block text-ink-faint">
                Title
              </label>
              <input
                ref={titleRef}
                id="meaning-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className={fieldClass}
                maxLength={200}
              />
            </div>
            <div>
              <label htmlFor="meaning-statement" className="eyebrow block text-ink-faint">
                Statement
              </label>
              <textarea
                id="meaning-statement"
                value={statement}
                onChange={(event) => setStatement(event.target.value)}
                className={`${fieldClass} min-h-28 py-2`}
                maxLength={4000}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="meaning-frame" className="eyebrow block text-ink-faint">
                  Frame
                </label>
                <select
                  id="meaning-frame"
                  value={ready ? selectedFrameId : ""}
                  onChange={(event) => setFrameId(event.target.value)}
                  disabled={!ready}
                  className={fieldClass}
                >
                  {!ready ? <option value="">Loading frames…</option> : null}
                  {activeFrames.map((frame) => (
                    <option key={frame.id} value={frame.id}>
                      {frame.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="meaning-timeline" className="eyebrow block text-ink-faint">
                  Timeline (optional)
                </label>
                <select
                  id="meaning-timeline"
                  value={timelineId}
                  onChange={(event) => setTimelineId(event.target.value)}
                  disabled={!ready}
                  className={fieldClass}
                >
                  <option value="">No timeline</option>
                  {activeTimelines.map((timeline) => (
                    <option key={timeline.id} value={timeline.id}>
                      {timeline.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="meaning-valid-from" className="eyebrow block text-ink-faint">
                  Valid from (optional)
                </label>
                <input
                  id="meaning-valid-from"
                  value={validFrom}
                  onChange={(event) => setValidFrom(event.target.value)}
                  className={fieldClass}
                  maxLength={200}
                  placeholder="e.g. Act I"
                />
              </div>
              <div>
                <label htmlFor="meaning-valid-to" className="eyebrow block text-ink-faint">
                  Valid to (optional)
                </label>
                <input
                  id="meaning-valid-to"
                  value={validTo}
                  onChange={(event) => setValidTo(event.target.value)}
                  className={fieldClass}
                  maxLength={200}
                  placeholder="e.g. Act III"
                />
              </div>
            </div>
            <div>
              <label htmlFor="meaning-labels" className="eyebrow block text-ink-faint">
                Labels (optional)
              </label>
              <input
                id="meaning-labels"
                value={labelsInput}
                onChange={(event) => setLabelsInput(event.target.value)}
                className={fieldClass}
                placeholder="Separate labels with commas"
              />
              <p className="mt-1 text-meta text-ink-faint">Up to 20 unique labels.</p>
            </div>

            <div className="border border-rule p-3">
              <label htmlFor="meaning-target-filter" className="eyebrow block text-ink-faint">
                Link chapters, scenes, and events
              </label>
              <input
                id="meaning-target-filter"
                value={targetFilter}
                onChange={(event) => setTargetFilter(event.target.value)}
                className={fieldClass}
                placeholder="Filter targets by title"
              />
              {targets.length > 0 ? (
                <ul className="mt-3 flex flex-wrap gap-1" aria-label="Selected targets">
                  {targets.map((target) => {
                    const archived = archivedTargets.some(
                      (entry) => entry.kind === target.kind && entry.id === target.id,
                    );
                    const title = titleForTarget(target.kind, target.id);
                    return (
                      <li
                        key={`${target.kind}:${target.id}`}
                        className="flex items-center gap-1 border border-rule-strong bg-paper px-2 py-1 text-meta text-ink"
                      >
                        <span>
                          {MEANING_TARGET_KIND_LABELS[target.kind]} · {title}
                          {archived ? " (archived)" : ""}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove target ${title}`}
                          onClick={() => removeTarget(target.kind, target.id)}
                          className="text-ink-faint hover:text-vermilion focus-visible:outline-2 focus-visible:outline-vermilion"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {!ready ? (
                <p className="mt-3 text-meta text-ink-faint">Loading targets…</p>
              ) : filteredOptions.length === 0 ? (
                <p className="mt-3 text-meta text-ink-faint">
                  No active targets match this filter.
                </p>
              ) : (
                <div className="mt-3 max-h-56 space-y-3 overflow-y-auto scroll-thin pr-1">
                  {MEANING_TARGET_KINDS.map((targetKind) => {
                    const group = filteredOptions.filter((option) => option.kind === targetKind);
                    if (group.length === 0) return null;
                    const label = MEANING_TARGET_KIND_LABELS[targetKind];
                    return (
                      <div key={targetKind} role="group" aria-label={`${label}s`}>
                        <p className="eyebrow text-ink-faint">{label}s</p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {group.map((option) => {
                            const selected = selectedKeys.has(`${option.kind}:${option.id}`);
                            return (
                              <button
                                key={option.id}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => toggleTarget(option.kind, option.id)}
                                className={`border px-2 py-1 text-left text-meta transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion ${
                                  selected
                                    ? "border-ink bg-ink text-paper"
                                    : "border-rule text-ink-soft hover:border-rule-strong hover:text-ink"
                                }`}
                              >
                                {option.title}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose} disabled={save.isPending}>
                Cancel
              </Button>
              <Button type="submit" variant="outline" disabled={!canSave || save.isPending}>
                {save.isPending ? "Saving…" : record ? "Save changes" : "Add meaning"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

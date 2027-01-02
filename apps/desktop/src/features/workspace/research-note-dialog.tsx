import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import type {
  DocumentSummary,
  ResearchNote,
  ResearchSource,
  ResearchTargetKind,
  SaveResearchNoteInput,
  WorldRuleCertainty,
} from "@coauthor/contracts";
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
import { RESEARCH_TARGET_KIND_LABELS } from "@/features/workspace/research-model";
import {
  WORLD_RULE_CERTAINTIES,
  WORLD_RULE_CERTAINTY_LABELS,
} from "@/features/workspace/world-rules-model";

const fieldClass =
  "mt-1 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink disabled:opacity-60";
const textareaClass =
  "mt-1 w-full border border-rule bg-paper-raised px-2 py-1.5 text-sm text-ink disabled:opacity-60";

function modEnter(event: KeyboardEvent<HTMLFormElement>) {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    event.currentTarget.requestSubmit();
  }
}

interface LinkOption {
  kind: ResearchTargetKind;
  id: string;
  title: string;
  archived: boolean;
}

export function ResearchNoteDialog({
  documents,
  sources,
  note,
  onClose,
  onSaved,
}: {
  documents: DocumentSummary[];
  sources: ResearchSource[];
  note?: ResearchNote;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const queryClient = useQueryClient();
  const titleRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(note?.title ?? "");
  const [question, setQuestion] = useState(note?.question ?? "");
  const [finding, setFinding] = useState(note?.finding ?? "");
  const [intendedUse, setIntendedUse] = useState(note?.intendedUse ?? "");
  const [certainty, setCertainty] = useState<WorldRuleCertainty>(note?.certainty ?? "possible");
  const [uncertainty, setUncertainty] = useState(note?.uncertainty ?? "");
  const [selectedSources, setSelectedSources] = useState<
    Record<string, { locator: string; excerpt: string }>
  >(() =>
    Object.fromEntries(
      (note?.sources ?? []).map((source) => [
        source.sourceId,
        { locator: source.linkLocator, excerpt: source.excerpt },
      ]),
    ),
  );
  const [selectedLinks, setSelectedLinks] = useState<Set<string>>(
    () => new Set((note?.links ?? []).map((link) => `${link.kind}:${link.id}`)),
  );
  const [linkFilter, setLinkFilter] = useState("");
  const [error, setError] = useState<string | null>(null);

  const entities = useQuery({
    queryKey: queryKeys.entities("", null),
    queryFn: () => command("list_entities", { filter: { query: "", kind: null } }),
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
  const loading = entities.isPending || scenes.isPending || events.isPending;
  const loadError = entities.isError || scenes.isError || events.isError;

  const sourceOptions = useMemo(() => {
    const active = sources.map((source) => ({
      id: source.id,
      title: source.title,
      archived: false,
    }));
    const activeIds = new Set(active.map((source) => source.id));
    const archived = (note?.sources ?? [])
      .filter((source) => source.archived && !activeIds.has(source.sourceId))
      .map((source) => ({ id: source.sourceId, title: source.title, archived: true }));
    return [...active, ...archived];
  }, [note?.sources, sources]);

  const linkOptions = useMemo(() => {
    const options: LinkOption[] = [
      ...documents.map((document) => ({
        kind: "document" as const,
        id: document.id,
        title: document.title,
        archived: false,
      })),
      ...(entities.data ?? [])
        .filter((entity) => entity.status === "active")
        .map((entity) => ({
          kind: "entity" as const,
          id: entity.id,
          title: entity.name,
          archived: false,
        })),
      ...(scenes.data ?? [])
        .filter((scene) => !scene.archivedAt)
        .map((scene) => ({
          kind: "scene" as const,
          id: scene.id,
          title: scene.title,
          archived: false,
        })),
      ...(events.data ?? [])
        .filter((event) => !event.archivedAt)
        .map((event) => ({
          kind: "event" as const,
          id: event.id,
          title: event.title,
          archived: false,
        })),
    ];
    const activeKeys = new Set(options.map((option) => `${option.kind}:${option.id}`));
    for (const link of note?.links ?? []) {
      const key = `${link.kind}:${link.id}`;
      if (link.archived && !activeKeys.has(key)) {
        options.push({ kind: link.kind, id: link.id, title: link.title, archived: true });
      }
    }
    const order = { document: 0, entity: 1, scene: 2, event: 3 } as const;
    return options.sort(
      (left, right) =>
        order[left.kind] - order[right.kind] || left.title.localeCompare(right.title),
    );
  }, [documents, entities.data, events.data, note?.links, scenes.data]);

  const query = linkFilter.trim().toLowerCase();
  const filteredLinks = linkOptions.filter(
    (option) =>
      !query ||
      option.title.toLowerCase().includes(query) ||
      RESEARCH_TARGET_KIND_LABELS[option.kind].toLowerCase().includes(query),
  );

  const mutation = useMutation({
    mutationFn: (input: SaveResearchNoteInput) => command("save_research_note", { input }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.researchNotes }),
        queryClient.invalidateQueries({ queryKey: queryKeys.researchSources }),
      ]);
      await onSaved();
      onClose();
    },
    onError: (caught) => setError(errorMessage(caught)),
  });

  const toggleSource = (sourceId: string) => {
    setSelectedSources((current) => {
      if (sourceId in current) {
        const next = { ...current };
        delete next[sourceId];
        return next;
      }
      return { ...current, [sourceId]: { locator: "", excerpt: "" } };
    });
  };

  const updateSourceLink = (sourceId: string, field: "locator" | "excerpt", value: string) => {
    setSelectedSources((current) => ({
      ...current,
      [sourceId]: { ...current[sourceId]!, [field]: value },
    }));
  };

  const toggleLink = (key: string) => {
    setSelectedLinks((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim()) {
      setError("Enter a research note title before saving.");
      titleRef.current?.focus();
      return;
    }
    if (!finding.trim()) {
      setError("Enter a research finding before saving.");
      return;
    }
    if (title.trim().length > 200 || finding.trim().length > 8000) {
      setError("Shorten the title or finding before saving.");
      return;
    }
    setError(null);
    const inputs = Object.entries(selectedSources).map(([sourceId, detail]) => ({
      sourceId,
      locator: detail.locator,
      excerpt: detail.excerpt,
    }));
    const links = [...selectedLinks].map((key) => {
      const separator = key.indexOf(":");
      return {
        kind: key.slice(0, separator) as ResearchTargetKind,
        id: key.slice(separator + 1),
      };
    });
    mutation.mutate({
      noteId: note?.id ?? null,
      title,
      question,
      finding,
      intendedUse,
      certainty,
      uncertainty,
      sources: inputs,
      links,
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] max-w-3xl flex-col overflow-hidden sm:p-7">
        <DialogHeader className="shrink-0">
          <p className="eyebrow text-vermilion">Research note</p>
          <DialogTitle>{note ? "Edit research note" : "Add research note"}</DialogTitle>
          <DialogDescription>
            Record a question, finding, and provenance yourself. Notes stay local and never change
            the manuscript or canon.
          </DialogDescription>
        </DialogHeader>
        <form className="mt-4 flex min-h-0 flex-1 flex-col" onSubmit={submit} onKeyDown={modEnter}>
          <div className="scroll-thin min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
            <div>
              <label htmlFor="research-note-title" className="text-meta font-medium text-ink">
                Title
              </label>
              <input
                id="research-note-title"
                ref={titleRef}
                autoFocus
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
                disabled={mutation.isPending}
                className={fieldClass}
              />
            </div>
            <div>
              <label htmlFor="research-note-question" className="text-meta font-medium text-ink">
                Research question
              </label>
              <textarea
                id="research-note-question"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                maxLength={2000}
                disabled={mutation.isPending}
                className={textareaClass}
              />
            </div>
            <div>
              <label htmlFor="research-note-finding" className="text-meta font-medium text-ink">
                Finding
              </label>
              <textarea
                id="research-note-finding"
                value={finding}
                onChange={(event) => setFinding(event.target.value)}
                maxLength={8000}
                disabled={mutation.isPending}
                className={`${textareaClass} min-h-28`}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="research-note-use" className="text-meta font-medium text-ink">
                  Intended use
                </label>
                <textarea
                  id="research-note-use"
                  value={intendedUse}
                  onChange={(event) => setIntendedUse(event.target.value)}
                  maxLength={1000}
                  disabled={mutation.isPending}
                  className={textareaClass}
                />
              </div>
              <div>
                <label
                  htmlFor="research-note-uncertainty"
                  className="text-meta font-medium text-ink"
                >
                  Uncertainty
                </label>
                <textarea
                  id="research-note-uncertainty"
                  value={uncertainty}
                  onChange={(event) => setUncertainty(event.target.value)}
                  maxLength={2000}
                  disabled={mutation.isPending}
                  className={textareaClass}
                />
              </div>
            </div>
            <div className="max-w-xs">
              <label htmlFor="research-note-certainty" className="text-meta font-medium text-ink">
                Certainty
              </label>
              <select
                id="research-note-certainty"
                value={certainty}
                onChange={(event) => setCertainty(event.target.value as WorldRuleCertainty)}
                disabled={mutation.isPending}
                className={fieldClass}
              >
                {WORLD_RULE_CERTAINTIES.map((value) => (
                  <option key={value} value={value}>
                    {WORLD_RULE_CERTAINTY_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>

            <fieldset className="border border-rule p-3">
              <legend className="px-1 text-meta font-medium text-ink">Sources</legend>
              {sourceOptions.length === 0 ? (
                <p className="text-meta text-ink-soft">
                  No active sources yet. Add a source on the Sources section first.
                </p>
              ) : (
                <div className="space-y-2">
                  {sourceOptions.map((source) => {
                    const selected = source.id in selectedSources;
                    const detail = selectedSources[source.id];
                    return (
                      <div key={source.id} className="border border-rule/70 p-2">
                        <label className="flex items-start gap-2 text-sm text-ink">
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleSource(source.id)}
                            disabled={mutation.isPending}
                            className="mt-1"
                          />
                          <span>
                            {source.title}
                            {source.archived ? " (archived)" : ""}
                          </span>
                        </label>
                        {selected && detail ? (
                          <div className="mt-2 grid gap-2 sm:grid-cols-2">
                            <label className="text-meta text-ink-soft">
                              Link locator
                              <input
                                value={detail.locator}
                                onChange={(event) =>
                                  updateSourceLink(source.id, "locator", event.target.value)
                                }
                                maxLength={500}
                                disabled={mutation.isPending}
                                className={fieldClass}
                              />
                            </label>
                            <label className="text-meta text-ink-soft">
                              Excerpt
                              <textarea
                                value={detail.excerpt}
                                onChange={(event) =>
                                  updateSourceLink(source.id, "excerpt", event.target.value)
                                }
                                maxLength={2000}
                                disabled={mutation.isPending}
                                className={textareaClass}
                              />
                            </label>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </fieldset>

            <fieldset className="border border-rule p-3">
              <legend className="px-1 text-meta font-medium text-ink">Linked records</legend>
              {loading ? (
                <p className="text-meta text-ink-soft">Reading project records…</p>
              ) : loadError ? (
                <p className="text-meta text-ink-soft">
                  Could not read project records. You can still save the note without links.
                </p>
              ) : (
                <>
                  <label className="text-meta text-ink-soft">
                    Filter records
                    <input
                      value={linkFilter}
                      onChange={(event) => setLinkFilter(event.target.value)}
                      disabled={mutation.isPending}
                      className={fieldClass}
                    />
                  </label>
                  {filteredLinks.length === 0 ? (
                    <p className="mt-2 text-meta text-ink-soft">No records match this filter.</p>
                  ) : (
                    <div className="mt-2 grid max-h-48 gap-1 overflow-y-auto sm:grid-cols-2">
                      {filteredLinks.map((option) => {
                        const key = `${option.kind}:${option.id}`;
                        return (
                          <label key={key} className="flex items-start gap-2 text-sm text-ink">
                            <input
                              type="checkbox"
                              checked={selectedLinks.has(key)}
                              onChange={() => toggleLink(key)}
                              disabled={mutation.isPending}
                              className="mt-1"
                            />
                            <span>
                              <span className="text-meta uppercase tracking-[0.06em] text-ink-faint">
                                {RESEARCH_TARGET_KIND_LABELS[option.kind]}
                              </span>{" "}
                              {option.title}
                              {option.archived ? " (archived)" : ""}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </fieldset>
          </div>
          <div aria-live="polite" role={error ? "alert" : "status"} className="mt-2 shrink-0">
            {error ? (
              <p className="flex items-start gap-2 border border-vermilion/40 bg-vermilion/5 p-2 text-sm text-ink">
                <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-vermilion" aria-hidden="true" />
                {error}
              </p>
            ) : mutation.isPending ? (
              <p className="text-meta text-ink-soft">Saving research note…</p>
            ) : null}
          </div>
          <DialogFooter className="mt-3 shrink-0 items-center border-t border-rule pt-3 sm:justify-between">
            <p className="text-meta text-ink-faint">
              Press {modShortcut("Enter")} to save. Esc closes.
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="ghost" onClick={onClose} disabled={mutation.isPending}>
                Cancel
              </Button>
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? "Saving…" : "Save note"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

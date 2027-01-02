import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import type {
  ResearchSource,
  ResearchSourceType,
  SaveResearchSourceInput,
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
import {
  RESEARCH_SOURCE_TYPES,
  RESEARCH_SOURCE_TYPE_LABELS,
} from "@/features/workspace/research-model";
import {
  WORLD_RULE_CERTAINTIES,
  WORLD_RULE_CERTAINTY_LABELS,
} from "@/features/workspace/world-rules-model";

const fieldClass =
  "mt-1 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink disabled:opacity-60";
const textareaClass =
  "mt-1 min-h-24 w-full border border-rule bg-paper-raised px-2 py-1.5 text-sm text-ink disabled:opacity-60";

function modEnter(event: KeyboardEvent<HTMLFormElement>) {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    event.currentTarget.requestSubmit();
  }
}

export function ResearchSourceDialog({
  source,
  onClose,
  onSaved,
}: {
  source?: ResearchSource;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const queryClient = useQueryClient();
  const titleRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(source?.title ?? "");
  const [sourceType, setSourceType] = useState<ResearchSourceType>(source?.sourceType ?? "book");
  const [author, setAuthor] = useState(source?.author ?? "");
  const [publisher, setPublisher] = useState(source?.publisher ?? "");
  const [url, setUrl] = useState(source?.url ?? "");
  const [publishedLabel, setPublishedLabel] = useState(source?.publishedLabel ?? "");
  const [accessedLabel, setAccessedLabel] = useState(source?.accessedLabel ?? "");
  const [locator, setLocator] = useState(source?.locator ?? "");
  const [summary, setSummary] = useState(source?.summary ?? "");
  const [certainty, setCertainty] = useState<WorldRuleCertainty>(source?.certainty ?? "possible");
  const [qualityNote, setQualityNote] = useState(source?.qualityNote ?? "");
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (input: SaveResearchSourceInput) => command("save_research_source", { input }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.researchSources }),
        queryClient.invalidateQueries({ queryKey: queryKeys.researchNotes }),
      ]);
      await onSaved();
      onClose();
    },
    onError: (caught) => setError(errorMessage(caught)),
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim()) {
      setError("Enter a source title before saving.");
      titleRef.current?.focus();
      return;
    }
    if (url.trim().length > 2000) {
      setError("Source URL must be 2000 characters or fewer.");
      return;
    }
    setError(null);
    mutation.mutate({
      sourceId: source?.id ?? null,
      title,
      sourceType,
      author,
      publisher,
      url,
      publishedLabel,
      accessedLabel,
      locator,
      summary,
      certainty,
      qualityNote,
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] max-w-2xl flex-col overflow-hidden sm:p-7">
        <DialogHeader className="shrink-0">
          <p className="eyebrow text-vermilion">Research source</p>
          <DialogTitle>{source ? "Edit source" : "Add source"}</DialogTitle>
          <DialogDescription>
            Record citation details yourself. A URL is citation text only; this app never opens or
            fetches links.
          </DialogDescription>
        </DialogHeader>
        <form className="mt-4 flex min-h-0 flex-1 flex-col" onSubmit={submit} onKeyDown={modEnter}>
          <div className="scroll-thin min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
            <div>
              <label htmlFor="research-source-title" className="text-meta font-medium text-ink">
                Title
              </label>
              <input
                id="research-source-title"
                ref={titleRef}
                autoFocus
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
                disabled={mutation.isPending}
                className={fieldClass}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="research-source-type" className="text-meta font-medium text-ink">
                  Source type
                </label>
                <select
                  id="research-source-type"
                  value={sourceType}
                  onChange={(event) => setSourceType(event.target.value as ResearchSourceType)}
                  disabled={mutation.isPending}
                  className={fieldClass}
                >
                  {RESEARCH_SOURCE_TYPES.map((value) => (
                    <option key={value} value={value}>
                      {RESEARCH_SOURCE_TYPE_LABELS[value]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="research-source-certainty"
                  className="text-meta font-medium text-ink"
                >
                  Certainty
                </label>
                <select
                  id="research-source-certainty"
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
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="research-source-author" className="text-meta font-medium text-ink">
                  Author
                </label>
                <input
                  id="research-source-author"
                  value={author}
                  onChange={(event) => setAuthor(event.target.value)}
                  maxLength={200}
                  disabled={mutation.isPending}
                  className={fieldClass}
                />
              </div>
              <div>
                <label
                  htmlFor="research-source-publisher"
                  className="text-meta font-medium text-ink"
                >
                  Publisher
                </label>
                <input
                  id="research-source-publisher"
                  value={publisher}
                  onChange={(event) => setPublisher(event.target.value)}
                  maxLength={200}
                  disabled={mutation.isPending}
                  className={fieldClass}
                />
              </div>
            </div>
            <div>
              <label htmlFor="research-source-url" className="text-meta font-medium text-ink">
                URL (citation text only)
              </label>
              <input
                id="research-source-url"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                maxLength={2000}
                disabled={mutation.isPending}
                className={fieldClass}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="research-source-published"
                  className="text-meta font-medium text-ink"
                >
                  Published date or label
                </label>
                <input
                  id="research-source-published"
                  value={publishedLabel}
                  onChange={(event) => setPublishedLabel(event.target.value)}
                  maxLength={100}
                  disabled={mutation.isPending}
                  className={fieldClass}
                />
              </div>
              <div>
                <label
                  htmlFor="research-source-accessed"
                  className="text-meta font-medium text-ink"
                >
                  Accessed date or label
                </label>
                <input
                  id="research-source-accessed"
                  value={accessedLabel}
                  onChange={(event) => setAccessedLabel(event.target.value)}
                  maxLength={100}
                  disabled={mutation.isPending}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="research-source-locator" className="text-meta font-medium text-ink">
                  Locator
                </label>
                <input
                  id="research-source-locator"
                  value={locator}
                  onChange={(event) => setLocator(event.target.value)}
                  maxLength={1000}
                  disabled={mutation.isPending}
                  className={fieldClass}
                />
              </div>
            </div>
            <div>
              <label htmlFor="research-source-summary" className="text-meta font-medium text-ink">
                Summary
              </label>
              <textarea
                id="research-source-summary"
                value={summary}
                onChange={(event) => setSummary(event.target.value)}
                maxLength={4000}
                disabled={mutation.isPending}
                className={textareaClass}
              />
            </div>
            <div>
              <label htmlFor="research-source-quality" className="text-meta font-medium text-ink">
                Quality note
              </label>
              <textarea
                id="research-source-quality"
                value={qualityNote}
                onChange={(event) => setQualityNote(event.target.value)}
                maxLength={1000}
                disabled={mutation.isPending}
                className={textareaClass}
              />
            </div>
          </div>
          <div aria-live="polite" role={error ? "alert" : "status"} className="mt-2 shrink-0">
            {error ? (
              <p className="flex items-start gap-2 border border-vermilion/40 bg-vermilion/5 p-2 text-sm text-ink">
                <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-vermilion" aria-hidden="true" />
                {error}
              </p>
            ) : mutation.isPending ? (
              <p className="text-meta text-ink-soft">Saving source…</p>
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
                {mutation.isPending ? "Saving…" : "Save source"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

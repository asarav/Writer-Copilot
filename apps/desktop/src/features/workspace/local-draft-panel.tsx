import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, Settings2, Square } from "lucide-react";
import type {
  ContextPackage,
  ContextPackageInput,
  LocalAssistantRunEvent,
  LocalAssistantSuggestion,
  LocalAssistantTemplateId,
} from "@writer-copilot/contracts";
import {
  command,
  queryKeys,
  subscribeLocalAssistantEvents,
  type LocalAssistantStreamEvent,
} from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatRelative } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { LocalAssistantSettingsDialog } from "@/features/workspace/local-assistant-settings-dialog";

interface LocalDraftPanelProps {
  projectId: string;
  packageInput: ContextPackageInput;
  contextPackage: ContextPackage;
  onOpenAdvisoryNotes?: () => void;
}

function runStatusLabel(status: string, suggestionStatus: string | undefined): string {
  if (suggestionStatus === "dismissed") return "Dismissed";
  if (status === "completed") return "Completed";
  if (status === "cancelled") return "Cancelled";
  if (status === "failed") return "Failed";
  return "Running";
}

export function LocalDraftPanel({
  projectId,
  packageInput,
  contextPackage,
  onOpenAdvisoryNotes,
}: LocalDraftPanelProps) {
  const queryClient = useQueryClient();
  const [templateId, setTemplateId] = useState<LocalAssistantTemplateId>("summarize_scope");
  const [draft, setDraft] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<LocalAssistantSuggestion | null>(null);
  const [copied, setCopied] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const startingRef = useRef(false);
  const activeRunRef = useRef<string | null>(null);
  const earlyEventsRef = useRef<LocalAssistantStreamEvent[]>([]);
  const outputRef = useRef<HTMLElement | null>(null);

  const settings = useQuery({
    queryKey: queryKeys.localAssistantSettings,
    queryFn: () => command("get_local_assistant_settings"),
    staleTime: 0,
  });
  const permission = useQuery({
    queryKey: queryKeys.localAssistantPermission(projectId),
    queryFn: () => command("get_project_local_assistant_permission"),
    staleTime: 0,
  });
  const templates = useQuery({
    queryKey: queryKeys.localAssistantTemplates,
    queryFn: () => command("list_local_assistant_templates"),
    staleTime: Infinity,
  });
  const runs = useQuery({
    queryKey: queryKeys.localAssistantRuns(projectId),
    queryFn: () => command("list_local_assistant_runs"),
    staleTime: 0,
  });
  const suggestions = useQuery({
    queryKey: queryKeys.localAssistantSuggestions(projectId),
    queryFn: () => command("list_local_assistant_suggestions"),
    staleTime: 0,
  });

  const refreshProvenance = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.localAssistantRuns(projectId) });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.localAssistantSuggestions(projectId),
    });
    void queryClient.invalidateQueries({ queryKey: queryKeys.advisoryNotes(projectId) });
  };

  const applyEvent = (event: LocalAssistantStreamEvent) => {
    if (event.type === "chunk") {
      setDraft((previous) => previous + event.payload.delta);
      return;
    }
    const payload: LocalAssistantRunEvent = event.payload;
    activeRunRef.current = null;
    startingRef.current = false;
    setRunning(false);
    if (payload.status === "completed" && payload.suggestion) {
      setSuggestion(payload.suggestion);
      setDraft(payload.suggestion.content);
      setError(null);
      setNotice(null);
    } else if (payload.status === "failed") {
      setDraft("");
      setSuggestion(null);
      setError(payload.errorMessage ?? "The local draft failed. Try again.");
    } else if (payload.status === "cancelled") {
      setDraft("");
      setSuggestion(null);
      setNotice("Draft cancelled. No text was kept.");
    }
    refreshProvenance();
  };

  const applyEventRef = useRef(applyEvent);
  useEffect(() => {
    applyEventRef.current = applyEvent;
  });

  useEffect(() => {
    if (suggestion?.status !== "ready") return;
    outputRef.current?.scrollIntoView?.({ block: "nearest", behavior: "auto" });
  }, [suggestion?.id, suggestion?.status]);

  useEffect(() => {
    return subscribeLocalAssistantEvents((event) => {
      const active = activeRunRef.current;
      if (!active) {
        if (startingRef.current) earlyEventsRef.current.push(event);
        return;
      }
      if (event.payload.runId !== active) return;
      applyEventRef.current(event);
    });
  }, []);

  const handleRun = async () => {
    if (running || startingRef.current) return;
    setError(null);
    setNotice(null);
    setDraft("");
    setSuggestion(null);
    setCopied(false);
    startingRef.current = true;
    earlyEventsRef.current = [];
    setRunning(true);
    try {
      const started = await command("start_local_assistant_run", {
        input: {
          contextPackage: packageInput,
          templateId,
          expectedDigest: contextPackage.digest,
        },
      });
      activeRunRef.current = started.runId;
      const early = earlyEventsRef.current.filter((event) => event.payload.runId === started.runId);
      earlyEventsRef.current = [];
      for (const event of early) applyEventRef.current(event);
      if (activeRunRef.current === started.runId) {
        // No complete event arrived yet; keep waiting.
      }
    } catch (cause) {
      startingRef.current = false;
      activeRunRef.current = null;
      setRunning(false);
      setError(errorMessage(cause));
    }
  };

  const handleCancel = async () => {
    const runId = activeRunRef.current;
    if (!runId) return;
    try {
      await command("cancel_local_assistant_run", { runId });
    } catch (cause) {
      setError(errorMessage(cause));
    }
  };

  const handleCopy = async () => {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      setNotice("Draft copied to the clipboard.");
    } catch {
      setError("Could not copy the draft to the clipboard.");
    }
  };

  const handleDismiss = async () => {
    if (!suggestion) return;
    try {
      await command("dismiss_local_assistant_suggestion", {
        suggestionId: suggestion.id,
      });
      setSuggestion(null);
      setDraft("");
      setCopied(false);
      setError(null);
      setNotice("Draft dismissed.");
      refreshProvenance();
    } catch (cause) {
      setError(errorMessage(cause));
    }
  };

  const loadingOptions = settings.isPending || permission.isPending || templates.isPending;
  const optionsError = settings.isError || permission.isError || templates.isError;
  const off = !settings.data?.enabled;
  const denied = !permission.data?.allowed;
  const templateList = templates.data?.templates ?? [];
  const selectedTemplate =
    templateList.find((template) => template.id === templateId) ?? templateList[0];
  const suggestionsByRun = new Map(
    (suggestions.data?.suggestions ?? []).map((entry) => [entry.runId, entry]),
  );
  const recentRuns = (runs.data?.runs ?? []).slice(0, 5);

  return (
    <>
      <section
        aria-labelledby="local-draft-heading"
        className="mt-7 min-w-0 border-t border-rule/70 pt-5"
      >
        <div className="max-w-2xl">
          <h3 id="local-draft-heading" className="font-serif text-xl text-ink">
            Local draft
          </h3>
          <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-soft">
            Optional advice from a model on this computer, using only the scope above. Creative
            templates offer exploratory interpretations, not scores or originality verdicts. Nothing
            runs until you click Run local draft. Drafts are untrusted text and are never applied to
            the manuscript or canon automatically.
          </p>
        </div>

        {loadingOptions ? (
          <p role="status" className="mt-3 flex items-center gap-2 text-[0.76rem] text-ink-soft">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Loading local assistant options…
          </p>
        ) : optionsError ? (
          <div className="mt-3 space-y-2">
            <p role="alert" className="text-[0.76rem] leading-relaxed text-vermilion-deep">
              {errorMessage(settings.error ?? permission.error ?? templates.error)}
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                void settings.refetch();
                void permission.refetch();
                void templates.refetch();
              }}
            >
              Try again
            </Button>
          </div>
        ) : off || denied ? (
          <div
            role="note"
            className="mt-3 border border-rule bg-paper-raised/60 px-3 py-3 text-[0.76rem] leading-relaxed text-ink-soft"
          >
            <p className="font-medium text-ink">
              {off ? "Local assistant is off." : "Local assistant is not allowed in this project."}
            </p>
            <p className="mt-1">
              {off
                ? "Turn it on in Local assistant settings, choose a loopback endpoint and model, and allow it in this project."
                : "Turn on Allow in this project in Local assistant settings to run local drafts here."}
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-3"
              onClick={() => setSettingsOpen(true)}
            >
              <Settings2 className="size-3.5" aria-hidden="true" />
              Open local assistant settings
            </Button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <dl className="grid gap-x-6 gap-y-1 border border-rule bg-paper-raised/60 px-3 py-2.5 text-[0.72rem] sm:grid-cols-[auto_minmax(0,1fr)]">
              <dt className="font-medium text-ink">Scope digest</dt>
              <dd className="break-all font-mono text-[0.68rem] text-ink-soft">
                {contextPackage.digest}
              </dd>
              <dt className="font-medium text-ink">Model</dt>
              <dd className="break-words font-mono text-[0.7rem] text-ink-soft">
                {settings.data.model} · {settings.data.timeoutSeconds}s timeout ·{" "}
                {settings.data.maxOutputTokens} max output tokens
              </dd>
            </dl>

            <div className="grid gap-3 sm:grid-cols-[minmax(0,260px)_minmax(0,1fr)] sm:items-end">
              <div className="block min-w-0 text-[0.72rem] text-ink-soft">
                <label htmlFor="local-draft-template" className="block">
                  <span className="font-medium text-ink">Draft template</span>
                </label>
                <select
                  id="local-draft-template"
                  value={templateId}
                  disabled={running}
                  aria-describedby={
                    selectedTemplate ? "local-draft-template-description" : undefined
                  }
                  onChange={(event) =>
                    setTemplateId(event.target.value as LocalAssistantTemplateId)
                  }
                  className="mt-1 h-9 w-full border border-rule bg-paper px-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion"
                >
                  {templateList.map((template) => (
                    <option key={template.id} value={template.id}>
                      {template.title}
                    </option>
                  ))}
                </select>
                {selectedTemplate ? (
                  <span
                    id="local-draft-template-description"
                    className="mt-1 block text-[0.7rem] leading-relaxed text-ink-soft"
                  >
                    {selectedTemplate.description}
                  </span>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={running || !selectedTemplate}
                  onClick={() => void handleRun()}
                >
                  {running ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                  {running ? "Running local draft…" : "Run local draft"}
                </Button>
                {running ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleCancel()}
                  >
                    <Square className="size-3.5" aria-hidden="true" />
                    Cancel
                  </Button>
                ) : null}
              </div>
            </div>

            {selectedTemplate ? (
              <details className="border border-rule bg-paper/55 px-3 py-2">
                <summary className="cursor-pointer text-[0.74rem] font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion">
                  What this template asks (version {selectedTemplate.version})
                </summary>
                <p className="mt-2 text-[0.72rem] leading-relaxed text-ink-soft">
                  {selectedTemplate.description}
                </p>
                <p className="mt-2 whitespace-pre-wrap break-words font-mono text-[0.68rem] leading-relaxed text-ink-faint">
                  {selectedTemplate.instructions}
                </p>
              </details>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="border-l-2 border-vermilion bg-vermilion/[0.06] px-3 py-2 text-[0.76rem] leading-relaxed text-vermilion-deep"
              >
                <p>{error}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleRun()}
                  >
                    Retry
                  </Button>
                </div>
              </div>
            ) : null}

            {draft || running || suggestion ? (
              <section
                ref={outputRef}
                aria-labelledby="local-draft-output-heading"
                aria-busy={running}
                className="min-w-0 border border-rule bg-paper px-3 py-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 id="local-draft-output-heading" className="font-serif text-base text-ink">
                      Untrusted draft
                    </h4>
                    <p className="mt-0.5 text-[0.68rem] leading-relaxed text-ink-faint">
                      Untrusted advice. Check it against your manuscript. Nothing is inserted,
                      applied, or saved to the manuscript or canon.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!draft}
                      onClick={() => void handleCopy()}
                    >
                      <Copy className="size-3.5" aria-hidden="true" />
                      Copy
                    </Button>
                    {suggestion && suggestion.status === "ready" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleDismiss()}
                      >
                        Dismiss
                      </Button>
                    ) : null}
                  </div>
                </div>
                {running && !draft ? (
                  <p role="status" className="mt-2 text-[0.76rem] text-ink-soft">
                    Streaming draft from the local model…
                  </p>
                ) : null}
                <div
                  role="region"
                  aria-label="Local draft text"
                  aria-live="polite"
                  className="mt-2 whitespace-pre-wrap break-words font-serif text-[0.82rem] leading-relaxed text-ink [overflow-wrap:anywhere]"
                >
                  {draft}
                </div>
                {suggestion && suggestion.status === "ready" ? (
                  <div className="mt-2.5 border-t border-rule/60 pt-2.5">
                    {suggestion.advisoryNoteCount > 0 ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[0.72rem] leading-relaxed text-ink-soft">
                          {suggestion.advisoryNoteCount} cited note
                          {suggestion.advisoryNoteCount === 1 ? "" : "s"} saved to Review → Advisory
                          notes.
                        </p>
                        {onOpenAdvisoryNotes ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={onOpenAdvisoryNotes}
                          >
                            View advisory notes
                          </Button>
                        ) : null}
                      </div>
                    ) : (
                      <p className="text-[0.72rem] leading-relaxed text-ink-soft">
                        No cited notes were extracted from this draft. You can still copy the raw
                        draft or run again with source citations.
                      </p>
                    )}
                  </div>
                ) : null}
              </section>
            ) : null}

            {notice ? (
              <p role="status" className="text-[0.72rem] leading-relaxed text-ink-soft">
                {notice}
                {copied ? " You can paste it into your manuscript draft yourself." : ""}
              </p>
            ) : null}
          </div>
        )}

        <section aria-labelledby="local-draft-recent-heading" className="mt-5 min-w-0">
          <h4 id="local-draft-recent-heading" className="font-serif text-base text-ink">
            Recent local drafts
          </h4>
          {runs.isPending ? (
            <p className="mt-1 text-[0.72rem] text-ink-soft">Loading recent drafts…</p>
          ) : runs.isError ? (
            <p role="alert" className="mt-1 text-[0.72rem] text-vermilion-deep">
              {errorMessage(runs.error)}
            </p>
          ) : recentRuns.length === 0 ? (
            <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-soft">
              No local drafts in this project yet.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-rule/60 border-y border-rule/60">
              {recentRuns.map((run) => {
                const template = templateList.find((entry) => entry.id === run.templateId);
                const suggestionStatus = suggestionsByRun.get(run.id)?.status;
                return (
                  <li
                    key={run.id}
                    className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2"
                  >
                    <div className="min-w-0">
                      <p className="break-words text-[0.76rem] font-medium text-ink">
                        {template?.title ?? run.templateId.replaceAll("_", " ")}
                      </p>
                      <p className="mt-0.5 break-words font-mono text-[0.68rem] text-ink-faint">
                        {run.model} · {formatRelative(run.createdAt)}
                      </p>
                    </div>
                    <span className="font-mono text-[0.7rem] uppercase tracking-wide text-ink-soft">
                      {runStatusLabel(run.status, suggestionStatus)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </section>
      <LocalAssistantSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        projectId={projectId}
        projectName="this project"
      />
    </>
  );
}

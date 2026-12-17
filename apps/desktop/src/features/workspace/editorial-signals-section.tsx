import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Play } from "lucide-react";
import type {
  EditorialSignalRule,
  EditorialSignalStatus,
  ListEditorialSignalsInput,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { SourceOpenHandler } from "@/features/workspace/source-target";

const RULE_LABELS: Record<EditorialSignalRule, string> = {
  long_paragraph: "Long paragraph",
  long_sentence: "Long sentence",
  repeated_opening: "Repeated opening",
  filler_phrase: "Possible filler phrase",
  cliche_phrase: "Possible cliché phrase",
  repeated_phrase: "Repeated phrase",
  chapter_metrics: "Chapter metrics",
};

const STATUS_LABELS: Record<EditorialSignalStatus, string> = {
  open: "Open",
  intentional: "Intentional",
  dismissed: "Dismissed",
};

export function EditorialSignalsSection({ onOpenSource }: { onOpenSource: SourceOpenHandler }) {
  const queryClient = useQueryClient();
  const [rule, setRule] = useState<"all" | EditorialSignalRule>("all");
  const [status, setStatus] = useState<"all" | EditorialSignalStatus>("open");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const input: ListEditorialSignalsInput = {
    rule: rule === "all" ? null : rule,
    status: status === "all" ? null : status,
    documentId: null,
  };
  const signals = useQuery({
    queryKey: queryKeys.editorialSignals(input),
    queryFn: () => command("list_editorial_signals", { input }),
  });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["editorial-signals"] });
  };

  const scan = async () => {
    setScanning(true);
    setError(null);
    setNotice(null);
    try {
      const result = await command("scan_editorial_signals");
      setNotice(
        `Scan complete: ${result.open} open signal${result.open === 1 ? "" : "s"}. No manuscript text changed.`,
      );
      await refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setScanning(false);
    }
  };

  const resolve = async (signalId: string, action: "intentional" | "dismissed") => {
    setBusyId(signalId);
    setError(null);
    try {
      await command("resolve_editorial_signal", { input: { signalId, action } });
      await refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusyId(null);
    }
  };

  const counts = signals.data?.counts ?? { open: 0, intentional: 0, dismissed: 0 };
  const items = signals.data?.items ?? [];

  return (
    <section aria-labelledby="editorial-signals-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl">
          <h3 id="editorial-signals-heading" className="font-serif text-xl text-ink">
            Editorial signals
          </h3>
          <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-soft">
            Local checks from saved revisions. Signals are suggestions, not scores, and no AI runs.
            Cliché and repetition checks are observations, not defects. Scanning never edits the
            manuscript.
          </p>
        </div>
        <Button type="button" size="sm" onClick={() => void scan()} disabled={scanning}>
          {scanning ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Play className="size-3.5" aria-hidden="true" />
          )}
          Scan committed text
        </Button>
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="text-[0.7rem] text-ink-soft">
          Rule
          <select
            className="ml-2 h-8 rounded-sm border border-rule bg-paper px-2 text-[0.72rem] text-ink"
            value={rule}
            onChange={(event) => setRule(event.target.value as "all" | EditorialSignalRule)}
          >
            <option value="all">All rules</option>
            {Object.entries(RULE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-[0.7rem] text-ink-soft">
          Status
          <select
            className="ml-2 h-8 rounded-sm border border-rule bg-paper px-2 text-[0.72rem] text-ink"
            value={status}
            onChange={(event) => setStatus(event.target.value as "all" | EditorialSignalStatus)}
          >
            <option value="all">All</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <p className="text-[0.7rem] tabular-nums text-ink-soft" aria-live="polite">
          Open {counts.open} · Intentional {counts.intentional} · Dismissed {counts.dismissed}
        </p>
      </div>

      {notice ? (
        <p role="status" className="mt-3 text-[0.72rem] text-ink-soft">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-[0.72rem] text-red-700">
          {error}
        </p>
      ) : null}

      {signals.isPending ? (
        <p className="mt-4 text-[0.72rem] text-ink-soft">Loading editorial signals…</p>
      ) : signals.isError ? (
        <div role="alert" className="mt-4 text-[0.72rem] text-red-700">
          {errorMessage(signals.error)}{" "}
          <button type="button" className="underline" onClick={() => void signals.refetch()}>
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <p className="mt-4 text-[0.72rem] text-ink-soft">
          {status === "open"
            ? "No open signals match these filters. Scan committed text to check the latest revisions."
            : "No signals match these filters."}
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {items.map((signal) => (
            <li
              key={signal.id}
              className="rounded-sm border border-rule/70 bg-paper-raised p-3"
              aria-label={`${RULE_LABELS[signal.rule]} in ${signal.documentTitle}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[0.72rem] font-medium text-ink">
                  {RULE_LABELS[signal.rule]}
                  <span className="ml-2 font-normal text-ink-soft">
                    {signal.documentTitle} · revision {signal.revisionNumber}
                    {signal.rule === "chapter_metrics"
                      ? " · summary"
                      : ` · block ${signal.blockIndex + 1}`}
                  </span>
                </p>
                <span
                  className={cn(
                    "rounded-sm border px-1.5 py-0.5 text-micro uppercase tracking-wide",
                    signal.isStale
                      ? "border-amber-500/60 text-amber-800"
                      : "border-rule text-ink-soft",
                  )}
                >
                  {signal.status === "open" && signal.isStale
                    ? "Stale"
                    : STATUS_LABELS[signal.status]}
                </span>
              </div>
              {signal.excerpt && signal.rule !== "chapter_metrics" ? (
                <blockquote className="mt-2 border-l-2 border-rule pl-3 text-[0.78rem] leading-relaxed text-ink">
                  {signal.excerpt}
                </blockquote>
              ) : null}
              <p className="mt-2 text-[0.7rem] text-ink-soft">{signal.detail}</p>
              {signal.isStale && signal.staleReason ? (
                <p className="mt-1 flex items-center gap-1 text-[0.68rem] text-amber-800">
                  <AlertTriangle className="size-3" aria-hidden="true" />
                  {signal.staleReason} Scan again before opening or deciding.
                </p>
              ) : null}
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={signal.isStale}
                  onClick={() => {
                    const wholeChapter = signal.rule === "chapter_metrics";
                    onOpenSource({
                      documentId: signal.documentId,
                      blockIndex: signal.blockIndex,
                      excerpt: wholeChapter ? "" : signal.excerpt,
                      revisionId: signal.revisionId,
                      charStart: wholeChapter ? null : signal.charStart,
                      charEnd: wholeChapter ? null : signal.charEnd,
                      noSearch: wholeChapter,
                    });
                  }}
                >
                  {signal.rule === "chapter_metrics" ? "Open chapter" : "Open source"}
                </Button>
                {signal.status === "open" ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      disabled={signal.isStale || busyId === signal.id}
                      onClick={() => void resolve(signal.id, "intentional")}
                    >
                      Mark intentional
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={signal.isStale || busyId === signal.id}
                      onClick={() => void resolve(signal.id, "dismissed")}
                    >
                      Dismiss
                    </Button>
                  </>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

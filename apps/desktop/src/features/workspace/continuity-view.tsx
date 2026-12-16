import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ChevronDown, Loader2, ScanSearch } from "lucide-react";
import type { ContinuityFinding, ContinuityStatusFilter } from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ContinuityFindingCard } from "@/features/workspace/continuity-finding-card";
import { ContinuityReviewDialog } from "@/features/workspace/continuity-review-dialog";
import { BatchReviewDialog } from "@/features/workspace/batch-review-dialog";
import {
  FILTER_STATUS_ORDER,
  RULE_FILTERS,
  RULE_LABELS,
  STATUS_FILTER_LABELS,
  scanFeedback,
  type RuleFilter,
} from "@/features/workspace/continuity-model";
import type { SourceOpenHandler } from "@/features/workspace/source-target";

const PAGE = 50;

export function ContinuityView({ onOpenSource }: { onOpenSource: SourceOpenHandler }) {
  const queryClient = useQueryClient();
  const [rule, setRule] = useState<RuleFilter>("all");
  const [status, setStatus] = useState<ContinuityStatusFilter>("open");
  const [limit, setLimit] = useState(PAGE);
  const [scanNote, setScanNote] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState<ContinuityFinding | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [batchAction, setBatchAction] = useState<"confirm" | "dismiss" | null>(null);

  const input = {
    rule: rule === "all" ? null : rule,
    status,
    limit,
    offset: 0,
  };

  const findings = useQuery({
    queryKey: queryKeys.continuityFindings(input),
    queryFn: () => command("list_continuity_findings", { input }),
    staleTime: 0,
  });

  const scan = useMutation({
    mutationFn: () => command("scan_continuity"),
    onSuccess: async (result) => {
      setScanError(null);
      setScanNote(scanFeedback(result));
      setLimit(PAGE);
      await queryClient.invalidateQueries({ queryKey: ["continuity-findings"] });
    },
    onError: (error) => {
      setScanNote(null);
      setScanError(errorMessage(error));
    },
  });

  const counts = findings.data?.counts ?? {
    open: 0,
    possible: 0,
    likely: 0,
    confirmed: 0,
    dismissed: 0,
  };
  const items = findings.data?.items ?? [];
  const total = findings.data?.total ?? 0;
  const batchLabels = Object.fromEntries(
    items
      .filter((finding) => selected.has(finding.id))
      .map((finding) => [`continuity:${finding.id}`, finding.title]),
  );

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["continuity-findings"] });
  };

  return (
    <div
      role="tabpanel"
      id="project-panel-continuity"
      aria-labelledby="project-tab-continuity"
      className="mt-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl">
          <h3 className="font-serif text-xl text-ink">Continuity analysis</h3>
          <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-soft">
            Deterministic checks over confirmed facts, linked scenes and events, and shared
            participants in the same frame and timeline. Scans never change facts, scenes, events,
            or the manuscript.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => scan.mutate()} disabled={scan.isPending}>
          {scan.isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <ScanSearch className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {scan.isPending ? "Scanning…" : "Scan continuity"}
        </Button>
      </div>

      {scanNote ? (
        <p
          role="status"
          className="mt-3 border-l-2 border-moss bg-moss/[0.05] px-3 py-2 text-meta leading-relaxed text-ink"
        >
          {scanNote}
        </p>
      ) : null}
      {scanError ? (
        <p
          role="alert"
          className="mt-3 flex items-start gap-2 border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-meta leading-relaxed text-vermilion-deep"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Could not scan continuity. {scanError}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-1" role="group" aria-label="Filter findings by rule">
        {RULE_FILTERS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => {
              setRule(option.value);
              setLimit(PAGE);
              setSelected(new Set());
            }}
            aria-pressed={rule === option.value}
            className={cn(
              "border px-2 py-1 text-micro transition-colors focus-visible:outline-vermilion",
              rule === option.value
                ? "border-ink bg-ink text-paper"
                : "border-rule bg-paper-raised text-ink hover:border-ink",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div
        className="mt-2 flex flex-wrap gap-1"
        role="group"
        aria-label="Filter findings by status"
      >
        {FILTER_STATUS_ORDER.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => {
              setStatus(option);
              setLimit(PAGE);
              setSelected(new Set());
            }}
            aria-pressed={status === option}
            className={cn(
              "border px-2 py-1 text-micro transition-colors focus-visible:outline-vermilion",
              status === option
                ? "border-vermilion bg-vermilion/[0.06] text-vermilion-deep"
                : "border-rule bg-paper-raised text-ink hover:border-ink",
            )}
          >
            {STATUS_FILTER_LABELS[option]} · {counts[option]}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[0.72rem] text-ink-soft">
        <span>
          {total === 1 ? "1 finding" : `${total} findings`}
          {rule !== "all" ? ` · ${RULE_LABELS[rule]}` : ""}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {findings.isFetching && !findings.isPending ? <span>Refreshing…</span> : null}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={
              !items.some((finding) => finding.status === "possible" || finding.status === "likely")
            }
            onClick={() =>
              setSelected(
                new Set(
                  items
                    .filter(
                      (finding) => finding.status === "possible" || finding.status === "likely",
                    )
                    .map((finding) => finding.id),
                ),
              )
            }
          >
            Select all shown
          </Button>
          {selected.size > 0 ? (
            <>
              <span className="tabular-nums">{selected.size} selected</span>
              <Button type="button" size="sm" onClick={() => setBatchAction("confirm")}>
                Confirm selected
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setBatchAction("dismiss")}
              >
                Dismiss selected
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <div className="mt-2 space-y-2">
        {findings.isPending ? (
          <div className="flex items-center gap-2 py-10 text-sm text-ink-soft">
            <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
            Checking continuity…
          </div>
        ) : findings.isError ? (
          <div className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep">
            <p>{errorMessage(findings.error)}</p>
            <Button
              className="mt-2"
              size="sm"
              variant="outline"
              onClick={() => void findings.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="border border-dashed border-rule bg-paper px-4 py-10 text-center">
            <p className="font-serif text-lg text-ink">No findings in this view.</p>
            <p className="mt-1 text-sm text-ink-soft">
              {status === "open"
                ? "Scan continuity after confirming facts, scenes, and events, or change the filters."
                : "Change the filters to see findings in another state."}
            </p>
          </div>
        ) : (
          items.map((finding) => (
            <div key={finding.id} className="flex items-start gap-2">
              <input
                type="checkbox"
                aria-label={`Select continuity finding ${finding.title}`}
                checked={selected.has(finding.id)}
                disabled={finding.status !== "possible" && finding.status !== "likely"}
                onChange={(event) => {
                  setSelected((previous) => {
                    const next = new Set(previous);
                    if (event.target.checked) next.add(finding.id);
                    else next.delete(finding.id);
                    return next;
                  });
                }}
                className="mt-3 size-3.5 shrink-0 accent-vermilion"
              />
              <div className="min-w-0 flex-1">
                <ContinuityFindingCard
                  finding={finding}
                  onOpenSource={onOpenSource}
                  onReview={setReviewing}
                />
              </div>
            </div>
          ))
        )}

        {items.length > 0 && items.length < total ? (
          <div className="flex justify-center py-2">
            <Button variant="outline" size="sm" onClick={() => setLimit((value) => value + PAGE)}>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              Load more
            </Button>
          </div>
        ) : null}
      </div>

      <BatchReviewDialog
        open={batchAction !== null}
        onOpenChange={(open) => {
          if (!open) setBatchAction(null);
        }}
        title={
          batchAction === "confirm" ? "Confirm selected findings" : "Dismiss selected findings"
        }
        description={`${selected.size} selected finding${selected.size === 1 ? "" : "s"}. Each runs in its own transaction, so one failure does not undo the others.`}
        confirmLabel={batchAction === "confirm" ? "Confirm selected" : "Dismiss selected"}
        skippedHelp="Already-decided and stale findings are skipped with a reason. Confirm and dismiss follow the same terminal rules as the single-finding dialog."
        labels={batchLabels}
        onRun={(noteText) =>
          command("batch_resolve_continuity_findings", {
            input: {
              findingIds: [...selected],
              action: batchAction === "confirm" ? "confirm" : "dismiss",
              note: noteText || null,
            },
          })
        }
        onDone={async () => {
          setSelected(new Set());
          await refresh();
        }}
      />

      {reviewing ? (
        <ContinuityReviewDialog
          key={reviewing.id}
          finding={reviewing}
          onClose={() => setReviewing(null)}
          onResolved={async () => {
            setReviewing(null);
            await refresh();
          }}
          onOpenSource={onOpenSource}
        />
      ) : null}
    </div>
  );
}

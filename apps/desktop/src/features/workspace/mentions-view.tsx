import { useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, ScanSearch } from "lucide-react";
import { toast } from "sonner";
import type {
  DocumentSummary,
  EntityMention,
  MentionCounts,
  MentionStatus,
  ScanEntityMentionsResult,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { MentionRow } from "@/features/workspace/mention-row";
import { MentionReviewDialog } from "@/features/workspace/mention-review-dialog";

export interface MentionFilters {
  status: MentionStatus | null;
  documentId: string | null;
}

const MENTION_STATUS_LABELS: Record<MentionStatus, string> = {
  unresolved: "Unresolved",
  candidate: "Candidate",
  ambiguous: "Ambiguous",
  confirmed: "Confirmed",
  rejected: "Rejected",
};

const STATUS_ORDER: MentionStatus[] = [
  "unresolved",
  "candidate",
  "ambiguous",
  "confirmed",
  "rejected",
];

const EMPTY_COUNTS: MentionCounts = {
  unresolved: 0,
  candidate: 0,
  ambiguous: 0,
  confirmed: 0,
  rejected: 0,
};

export function MentionsView({
  filters,
  onFiltersChange,
  documents,
  onSource,
}: {
  filters: MentionFilters;
  onFiltersChange: (filters: MentionFilters) => void;
  documents: DocumentSummary[];
  onSource: (mention: EntityMention) => void;
}) {
  const queryClient = useQueryClient();
  const [reviewTarget, setReviewTarget] = useState<EntityMention | null>(null);
  const [scanResult, setScanResult] = useState<ScanEntityMentionsResult | null>(null);

  const mentions = useInfiniteQuery({
    queryKey: queryKeys.entityMentions(filters.status, filters.documentId),
    queryFn: ({ pageParam }) =>
      command("list_entity_mentions", {
        input: {
          status: filters.status,
          documentId: filters.documentId,
          limit: 50,
          offset: pageParam,
        },
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) =>
      pages.length * lastPage.limit < lastPage.total ? pages.length * lastPage.limit : undefined,
  });

  const scan = useMutation({
    mutationFn: () => command("scan_entity_mentions"),
    onSuccess: async (result) => {
      setScanResult(result);
      await queryClient.invalidateQueries({ queryKey: ["entity-mentions"] });
    },
    onError: (error) => {
      toast.error("Could not scan for mentions.", { description: errorMessage(error) });
    },
  });

  const items = mentions.data?.pages.flatMap((page) => page.items) ?? [];
  const counts = mentions.data?.pages[0]?.counts ?? EMPTY_COUNTS;
  const total = mentions.data?.pages[0]?.total ?? 0;
  const allCount = STATUS_ORDER.reduce((sum, status) => sum + counts[status], 0);

  return (
    <div
      role="tabpanel"
      id="project-panel-mentions"
      aria-labelledby="project-tab-mentions"
      className="mt-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl">
          <h3 className="font-serif text-xl text-ink">Entity mentions</h3>
          <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-soft">
            Names and aliases found in committed chapters. Review a mention to link it to one
            entity. A shared surface can hold more than one candidate.
          </p>
        </div>
        <Button onClick={() => scan.mutate()} disabled={scan.isPending}>
          {scan.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <ScanSearch className="h-4 w-4" aria-hidden="true" />
          )}
          {scan.isPending ? "Scanning…" : "Scan project"}
        </Button>
      </div>

      {scanResult ? (
        <p
          role="status"
          className="mt-3 border-l-2 border-rule bg-paper px-3 py-2 text-[0.72rem] leading-relaxed text-ink-soft"
        >
          {scanResult.documentsScanned} chapters · {scanResult.blocksScanned} blocks.{" "}
          {scanResult.mentionsCreated} new, {scanResult.mentionsUpdated} updated,{" "}
          {scanResult.mentionsRemoved} removed, {scanResult.mentionsUnresolved} unresolved.{" "}
          {scanResult.scanTimeMs} ms.
          {scanResult.skippedArchivedDocuments > 0
            ? ` ${scanResult.skippedArchivedDocuments} archived chapters skipped.`
            : ""}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filter mentions by status">
          <StatusChip
            label="All"
            count={allCount}
            active={filters.status === null}
            onClick={() => onFiltersChange({ ...filters, status: null })}
          />
          {STATUS_ORDER.map((status) => (
            <StatusChip
              key={status}
              label={MENTION_STATUS_LABELS[status]}
              count={counts[status]}
              active={filters.status === status}
              onClick={() => onFiltersChange({ ...filters, status })}
            />
          ))}
        </div>
        <div>
          <label htmlFor="mention-document-filter" className="sr-only">
            Filter mentions by chapter
          </label>
          <select
            id="mention-document-filter"
            value={filters.documentId ?? ""}
            onChange={(event) =>
              onFiltersChange({
                ...filters,
                documentId: event.target.value || null,
              })
            }
            className="h-9 min-w-44 border border-rule bg-paper-raised px-2 font-sans text-xs text-ink-soft focus-visible:outline-vermilion"
          >
            <option value="">All chapters</option>
            {documents.map((document) => (
              <option key={document.id} value={document.id}>
                {document.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 text-[0.72rem] text-ink-soft">
        <span>
          {total === 1 ? "1 mention" : `${total} mentions`}
          {filters.status ? ` · ${MENTION_STATUS_LABELS[filters.status]}` : ""}
        </span>
        {mentions.isFetching && !mentions.isPending ? <span>Refreshing…</span> : null}
      </div>

      <div className="scroll-thin mt-2 max-h-[50vh] space-y-2 overflow-y-auto pr-1">
        {mentions.isPending ? (
          <div className="flex items-center gap-2 py-10 text-sm text-ink-soft">
            <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
            Reading mentions…
          </div>
        ) : mentions.isError ? (
          <div className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep">
            <p>{errorMessage(mentions.error)}</p>
            <Button
              className="mt-2"
              size="sm"
              variant="outline"
              onClick={() => void mentions.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="border border-dashed border-rule bg-paper px-4 py-10 text-center">
            <p className="font-serif text-lg text-ink">
              {filters.status || filters.documentId
                ? "No mentions match these filters."
                : "No mentions yet."}
            </p>
            <p className="mt-1 text-sm text-ink-soft">
              Scan the project to find names and aliases in committed chapters.
            </p>
          </div>
        ) : (
          items.map((mention) => (
            <MentionRow
              key={mention.id}
              mention={mention}
              onReview={setReviewTarget}
              onSource={onSource}
            />
          ))
        )}

        {mentions.hasNextPage ? (
          <div className="flex justify-center py-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void mentions.fetchNextPage()}
              disabled={mentions.isFetchingNextPage}
            >
              {mentions.isFetchingNextPage ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : null}
              Load more
            </Button>
          </div>
        ) : null}
      </div>

      {reviewTarget ? (
        <MentionReviewDialog
          mention={reviewTarget}
          onClose={() => setReviewTarget(null)}
          onResolved={() => setReviewTarget(null)}
        />
      ) : null}
    </div>
  );
}

function StatusChip({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "border px-2 py-1 font-sans text-[0.72rem] transition-colors focus-visible:outline-vermilion",
        active
          ? "border-vermilion bg-vermilion/[0.07] text-ink"
          : "border-rule bg-paper-raised text-ink-soft hover:text-ink",
      )}
    >
      {label}
      <span className="ml-1 font-mono text-[0.65rem] text-ink-faint">{count}</span>
    </button>
  );
}

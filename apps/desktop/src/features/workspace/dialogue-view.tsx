import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Loader2, ScanSearch } from "lucide-react";
import { toast } from "sonner";
import type {
  DialogueAttribution,
  DialogueStatus,
  DocumentSummary,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DialogueReviewDialog } from "@/features/workspace/dialogue-review-dialog";
import { DIALOGUE_STATUS_LABELS } from "@/features/workspace/dialogue-model";
import { DialogueRow } from "@/features/workspace/dialogue-row";

const PAGE = 50;

type StatusFilter = "all" | DialogueStatus;

const STATUS_FILTERS: StatusFilter[] = [
  "all",
  "unattributed",
  "candidate",
  "ambiguous",
  "confirmed",
  "rejected",
];

export function DialogueView({
  documents,
  onOpenSource,
}: {
  documents: DocumentSummary[];
  onOpenSource: (
    documentId: string,
    blockIndex: number,
    excerpt: string,
    revisionId?: string,
    charStart?: number | null,
    charEnd?: number | null,
    surface?: string | null,
  ) => void;
}) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<StatusFilter>("all");
  const [documentId, setDocumentId] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [reviewing, setReviewing] = useState<DialogueAttribution | null>(null);
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);
  const [showSkipped, setShowSkipped] = useState(false);

  const attributions = useQuery({
    queryKey: queryKeys.dialogueAttributions(status, documentId),
    queryFn: () =>
      command("list_dialogue_attributions", {
        input: {
          status: status === "all" ? null : status,
          documentId: documentId || null,
          limit,
          offset: 0,
        },
      }),
  });
  const characters = useQuery({
    queryKey: queryKeys.entities("", "character"),
    queryFn: () => command("list_entities", { filter: { query: null, kind: "character" } }),
  });

  const scan = useMutation({
    mutationFn: () => command("scan_dialogue_attributions"),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["dialogue-attributions"] });
      setScanFeedback(
        `${result.attributionsCreated + result.attributionsUpdated} dialogue line${
          result.attributionsCreated + result.attributionsUpdated === 1 ? "" : "s"
        } from ${result.documentsScanned} chapter${result.documentsScanned === 1 ? "" : "s"}.`,
      );
    },
    onError: (error) =>
      toast.error("Could not scan for dialogue.", { description: errorMessage(error) }),
  });

  const counts = attributions.data?.counts ?? {
    unattributed: 0,
    candidate: 0,
    ambiguous: 0,
    confirmed: 0,
    rejected: 0,
  };
  const items = attributions.data?.items ?? [];
  const total = attributions.data?.total ?? 0;

  return (
    <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
      <div className="border-b border-rule px-4 py-4">
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor="dialogue-document-filter" className="eyebrow block text-ink">
              Chapter
            </label>
            <select
              id="dialogue-document-filter"
              value={documentId}
              onChange={(input) => {
                setDocumentId(input.target.value);
                setLimit(PAGE);
              }}
              className="mt-1 h-9 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
            >
              <option value="">All chapters</option>
              {documents.map((document) => (
                <option key={document.id} value={document.id}>
                  {document.title}
                </option>
              ))}
            </select>
          </div>
          <Button onClick={() => scan.mutate()} disabled={scan.isPending}>
            {scan.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <ScanSearch className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {scan.isPending ? "Scanning…" : "Scan dialogue"}
          </Button>
        </div>
        <p className="mt-2 text-meta leading-relaxed text-ink">
          Local rules find quoted speech and explicit tags for active characters. No speaker is
          guessed from alternation, and the manuscript is never changed.
        </p>
        {scanFeedback ? (
          <p
            className="mt-2 border-l-2 border-moss bg-moss/[0.05] px-3 py-2 text-xs text-ink"
            role="status"
          >
            Dialogue is up to date. {scanFeedback}
          </p>
        ) : null}
        {attributions.data ? (
          <div className="mt-3 flex flex-wrap items-center gap-1">
            {STATUS_FILTERS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => {
                  setStatus(option);
                  setLimit(PAGE);
                }}
                aria-pressed={status === option}
                className={cn(
                  "border px-2 py-1 text-micro transition-colors focus-visible:outline-vermilion",
                  status === option
                    ? "border-vermilion bg-vermilion/[0.06] text-vermilion-deep"
                    : "border-rule bg-paper-raised text-ink hover:border-ink",
                )}
              >
                {option === "all" ? "All statuses" : DIALOGUE_STATUS_LABELS[option]}
                {option !== "all" ? ` · ${counts[option]}` : ""}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {attributions.isPending ? (
        <p className="flex items-center gap-2 px-4 py-8 text-sm text-ink">
          <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
          Reading dialogue…
        </p>
      ) : attributions.isError ? (
        <p className="px-4 py-6 text-sm text-vermilion" role="alert">
          {errorMessage(attributions.error)}
        </p>
      ) : items.length === 0 ? (
        <div className="px-4 py-10">
          <p className="font-serif text-xl text-ink">No dialogue in this view.</p>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-ink">
            Add quoted speech to a committed chapter and active characters, then scan. Unclosed
            quotes and quotes over 500 characters are skipped.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-rule/70" aria-label="Dialogue attributions">
          {items.map((attribution) => (
            <DialogueRow
              key={attribution.id}
              attribution={attribution}
              onOpenSource={onOpenSource}
              onReview={() => setReviewing(attribution)}
            />
          ))}
        </ul>
      )}

      {scan.data &&
      (scan.data.unclosedQuotesSkipped > 0 ||
        scan.data.longQuotesSkipped > 0 ||
        scan.data.skippedArchivedDocuments > 0) ? (
        <div className="border-t border-rule px-4 py-3 text-meta text-ink">
          <button
            type="button"
            onClick={() => setShowSkipped((value) => !value)}
            aria-expanded={showSkipped}
            className="font-mono text-micro uppercase tracking-[0.1em] underline decoration-rule underline-offset-2 focus-visible:outline-vermilion"
          >
            {showSkipped ? "Hide" : "Show"} skipped sources
          </button>
          {showSkipped ? (
            <ul className="mt-2 list-disc space-y-1 pl-4">
              {scan.data.unclosedQuotesSkipped > 0 ? (
                <li>{scan.data.unclosedQuotesSkipped} unclosed quote(s)</li>
              ) : null}
              {scan.data.longQuotesSkipped > 0 ? (
                <li>{scan.data.longQuotesSkipped} quote(s) over 500 characters</li>
              ) : null}
              {scan.data.skippedArchivedDocuments > 0 ? (
                <li>{scan.data.skippedArchivedDocuments} archived chapter(s)</li>
              ) : null}
            </ul>
          ) : null}
        </div>
      ) : null}

      {items.length > 0 && items.length < total ? (
        <div className="border-t border-rule px-4 py-4">
          <Button variant="quiet" onClick={() => setLimit((value) => value + PAGE)}>
            Load more
            <ChevronDown className="h-3 w-3" aria-hidden="true" />
          </Button>
          <span className="ml-2 font-mono text-micro uppercase tracking-[0.1em] text-ink">
            {items.length} of {total}
          </span>
        </div>
      ) : null}

      {reviewing ? (
        <DialogueReviewDialog
          key={reviewing.id}
          attribution={reviewing}
          characters={characters.data ?? []}
          onOpenSource={onOpenSource}
          onClose={() => setReviewing(null)}
        />
      ) : null}
    </div>
  );
}

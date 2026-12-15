import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, TriangleAlert } from "lucide-react";
import type { SearchResultItem } from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { nodeText, parseEditorDocument } from "@/lib/editor-content";
import { errorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { HighlightedExcerpt } from "@/features/workspace/search-result-group";
import { revisionLabel } from "@/features/workspace/search-model";

export interface HistoricalSourceRequest {
  documentId: string;
  documentTitle: string;
  bookTitle: string;
  revisionId: string;
  revisionNumber: number;
  currentRevisionNumber: number | null;
  staleNotice: boolean;
  item: SearchResultItem;
}

type BlockState = { status: "ready"; text: string } | { status: "missing" };

export function SearchHistoricalDialog({
  request,
  onClose,
  onBackToSearch,
}: {
  request: HistoricalSourceRequest | null;
  onClose: () => void;
  onBackToSearch: () => void;
}) {
  const revisionId = request?.revisionId ?? null;
  const revisionQuery = useQuery({
    queryKey: queryKeys.revisionContent(revisionId ?? "none"),
    queryFn: () => {
      if (!revisionId) throw new Error("No revision selected.");
      return command("get_revision_content", { revisionId });
    },
    enabled: Boolean(request && revisionId),
    staleTime: Infinity,
    retry: false,
  });

  const block = useMemo<BlockState | null>(() => {
    if (!request || !revisionQuery.data) return null;
    const content = parseEditorDocument(revisionQuery.data.contentJson);
    const blockIndex = request.item.blockIndex;
    const node = blockIndex !== null ? content.content?.[blockIndex] : undefined;
    if (!node) return { status: "missing" };
    const text = nodeText(node);
    if (text.trim().length === 0) return { status: "missing" };
    if (request.item.excerpt && !text.includes(request.item.excerpt)) {
      return { status: "missing" };
    }
    return { status: "ready", text };
  }, [request, revisionQuery.data]);

  const label = request
    ? revisionLabel({
        isCurrentRevision: false,
        revisionNumber: request.revisionNumber,
        currentRevisionNumber: request.currentRevisionNumber,
      })
    : "";

  return (
    <Dialog
      open={Boolean(request)}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        className="flex max-h-[min(88vh,46rem)] max-w-2xl flex-col gap-0 overflow-hidden p-0"
        aria-describedby="historical-source-description"
      >
        {request ? (
          <>
            <DialogHeader className="shrink-0 border-b border-rule px-6 py-5">
              <p className="eyebrow text-vermilion">Read-only source</p>
              <DialogTitle className="break-words text-[1.75rem]">
                {request.documentTitle}
              </DialogTitle>
              <DialogDescription id="historical-source-description">
                {request.bookTitle} · {label}
              </DialogDescription>
            </DialogHeader>

            <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-6 py-5">
              {request.staleNotice ? (
                <div
                  role="note"
                  className="mb-4 border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2.5 text-sm leading-relaxed text-ink"
                >
                  <p className="flex items-start gap-2 font-medium">
                    <TriangleAlert
                      className="mt-0.5 h-4 w-4 shrink-0 text-vermilion"
                      aria-hidden="true"
                    />
                    The chapter changed since this search ran.
                  </p>
                  <p className="mt-1 pl-6 text-xs text-ink-soft">
                    Showing revision {request.revisionNumber} from the search result
                    {request.currentRevisionNumber !== null
                      ? `; the chapter is now revision ${request.currentRevisionNumber}`
                      : ""}
                    . Your manuscript was not changed.
                  </p>
                </div>
              ) : (
                <div
                  role="note"
                  className="mb-4 border-l-2 border-brass bg-brass/[0.06] px-3 py-2.5 text-sm leading-relaxed text-ink"
                >
                  <p className="font-medium">
                    Earlier revision {request.revisionNumber}
                    {request.currentRevisionNumber !== null
                      ? ` · current revision is ${request.currentRevisionNumber}`
                      : ""}
                    .
                  </p>
                  <p className="mt-1 text-xs text-ink-soft">
                    You are reading committed history, not the current manuscript. No edits are made
                    here.
                  </p>
                </div>
              )}

              {revisionQuery.isPending ? (
                <div role="status" className="flex items-center gap-2 py-8 text-sm text-ink-soft">
                  <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
                  Loading revision {request.revisionNumber}…
                </div>
              ) : revisionQuery.isError ? (
                <div role="alert" className="border border-rule bg-paper-deep/30 px-4 py-4">
                  <p className="flex items-start gap-2 text-sm font-medium text-ink">
                    <TriangleAlert
                      className="mt-0.5 h-4 w-4 shrink-0 text-vermilion"
                      aria-hidden="true"
                    />
                    This revision could not be opened.
                  </p>
                  <p className="mt-1 pl-6 text-xs leading-relaxed text-ink-soft">
                    {errorMessage(revisionQuery.error)} It may be archived or missing on disk.
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-3 ml-6"
                    onClick={() => void revisionQuery.refetch()}
                  >
                    Try again
                  </Button>
                </div>
              ) : block?.status === "missing" ? (
                <div role="alert" className="border border-rule bg-paper-deep/30 px-4 py-4">
                  <p className="flex items-start gap-2 text-sm font-medium text-ink">
                    <TriangleAlert
                      className="mt-0.5 h-4 w-4 shrink-0 text-vermilion"
                      aria-hidden="true"
                    />
                    The searched passage is not in this revision.
                  </p>
                  <p className="mt-1 pl-6 text-xs leading-relaxed text-ink-soft">
                    The source block may have moved or the index may be out of date. Run the search
                    again or rebuild the index.
                  </p>
                </div>
              ) : block ? (
                <div>
                  <p className="eyebrow text-ink-faint">
                    {request.item.blockIndex !== null
                      ? `Block ${request.item.blockIndex + 1}`
                      : "Source passage"}
                  </p>
                  <blockquote className="mt-2 border-l-2 border-rule-strong pl-4 font-serif text-[1.08rem] leading-[1.8] text-ink">
                    <HighlightedExcerpt
                      item={request.item}
                      className="block whitespace-pre-wrap break-words"
                      markClassName="bg-brass/40"
                    />
                  </blockquote>
                </div>
              ) : null}
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-rule bg-paper-raised px-6 py-3">
              <p className="text-meta text-ink-faint">Read-only. Your manuscript is unchanged.</p>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="ghost" onClick={onBackToSearch}>
                  Back to search
                </Button>
                <Button size="sm" variant="outline" onClick={onClose}>
                  Close
                </Button>
              </div>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

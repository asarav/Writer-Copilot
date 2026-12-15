import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ExternalLink, Loader2, ScanSearch, X } from "lucide-react";
import { toast } from "sonner";
import type {
  DocumentSummary,
  SceneEventProposal,
  SceneEventProposalKind,
  SceneEventProposalStatus,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DialogError } from "@/features/workspace/scene-event-shared";
import { REVIEW_LABELS } from "@/features/workspace/scene-event-model";

const PAGE = 50;

const BASIS_LABELS: Record<SceneEventProposal["titleBasis"], string> = {
  heading: "Title from heading",
  openingSentence: "Title from opening sentence",
  chapterTitle: "Title from chapter",
  sentence: "Title from source sentence",
};

type KindFilter = "all" | SceneEventProposalKind;
type StatusFilter = "all" | SceneEventProposalStatus;

export function SceneEventProposals({
  documents,
  onOpenSource,
  onConfirmed,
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
  onConfirmed: (kind: SceneEventProposalKind, recordId: string, documentId: string) => void;
}) {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<KindFilter>("all");
  const [status, setStatus] = useState<StatusFilter>("unreviewed");
  const [documentId, setDocumentId] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [reviewing, setReviewing] = useState<SceneEventProposal | null>(null);
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);

  const proposals = useQuery({
    queryKey: queryKeys.sceneEventProposals(kind, status, documentId),
    queryFn: () =>
      command("list_scene_event_proposals", {
        input: {
          kind: kind === "all" ? null : kind,
          status: status === "all" ? null : status,
          documentId: documentId || null,
          limit,
          offset: 0,
        },
      }),
  });

  const scan = useMutation({
    mutationFn: () => command("scan_scene_event_proposals"),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["scene-event-proposals"] });
      setScanFeedback(
        `${result.sceneProposalsCreated + result.sceneProposalsUpdated} scene and ${
          result.eventProposalsCreated + result.eventProposalsUpdated
        } event proposals from ${result.documentsScanned} chapter${
          result.documentsScanned === 1 ? "" : "s"
        }.`,
      );
    },
    onError: (error) =>
      toast.error("Could not scan for proposals.", { description: errorMessage(error) }),
  });

  const counts = proposals.data?.counts ?? { unreviewed: 0, confirmed: 0, rejected: 0 };
  const items = proposals.data?.items ?? [];
  const total = proposals.data?.total ?? 0;

  return (
    <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
      <div className="border-b border-rule px-4 py-4">
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor="proposal-document-filter" className="eyebrow block text-ink">
              Chapter
            </label>
            <select
              id="proposal-document-filter"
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
            {scan.isPending ? "Scanning…" : "Scan chapters"}
          </Button>
        </div>
        <p className="mt-2 text-meta leading-relaxed text-ink">
          Scans read committed chapters only. Confirmed and rejected proposals stay, and no scene or
          event is changed without your review.
        </p>
        {scanFeedback ? (
          <p
            className="mt-2 border-l-2 border-moss bg-moss/[0.05] px-3 py-2 text-xs text-ink"
            role="status"
          >
            Proposals are up to date. {scanFeedback}
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap items-center gap-1">
          {(["all", "scene", "event"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                setKind(option);
                setLimit(PAGE);
              }}
              aria-pressed={kind === option}
              className={cn(
                "border px-2 py-1 font-mono text-micro uppercase tracking-[0.1em] focus-visible:outline-vermilion",
                kind === option
                  ? "border-ink bg-ink text-paper"
                  : "border-rule bg-paper-raised text-ink hover:border-ink",
              )}
            >
              {option === "all" ? "All types" : `${option}s`}
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1">
          {(["unreviewed", "confirmed", "rejected", "all"] as const).map((option) => (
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
              {option === "all" ? "All statuses" : REVIEW_LABELS[option]}
              {option !== "all" ? ` · ${counts[option]}` : ""}
            </button>
          ))}
        </div>
      </div>

      {proposals.isPending ? (
        <p className="flex items-center gap-2 px-4 py-8 text-sm text-ink">
          <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
          Reading proposals…
        </p>
      ) : proposals.isError ? (
        <p className="px-4 py-6 text-sm text-vermilion" role="alert">
          {errorMessage(proposals.error)}
        </p>
      ) : items.length === 0 ? (
        <div className="px-4 py-10">
          <p className="font-serif text-xl text-ink">No proposals in this view.</p>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-ink">
            Scan the committed chapters, or change the type and status filters. This queue never
            edits a scene or event on its own.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-rule/70" aria-label="Scene and event proposals">
          {items.map((proposal) => (
            <li key={proposal.id} className="px-4 py-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="eyebrow text-vermilion">
                    {proposal.kind === "scene" ? "Scene proposal" : "Event proposal"}
                  </p>
                  <h3 className="mt-1 font-serif text-[1.35rem] leading-tight text-ink">
                    {proposal.title}
                  </h3>
                  <p className="mt-1 font-mono text-micro uppercase tracking-[0.1em] text-ink">
                    {proposal.documentTitle} · revision {proposal.revisionNumber} · block{" "}
                    {proposal.startBlock}
                    {proposal.kind === "scene" && proposal.endBlock !== proposal.startBlock
                      ? `–${proposal.endBlock}`
                      : ""}
                  </p>
                </div>
                <span
                  className={cn(
                    "border px-2 py-1 font-mono text-micro uppercase tracking-[0.1em]",
                    proposal.status === "confirmed" && "border-moss/40 text-moss",
                    proposal.status === "rejected" && "border-vermilion/40 text-vermilion-deep",
                    proposal.status === "unreviewed" && "border-rule text-ink",
                  )}
                >
                  {REVIEW_LABELS[proposal.status]}
                </span>
              </div>
              <p className="mt-3 font-serif text-[0.95rem] leading-relaxed text-ink">
                “{proposal.excerpt}”
              </p>
              <p className="mt-2 text-meta text-ink">{BASIS_LABELS[proposal.titleBasis]}</p>
              <p className="mt-1 text-xs leading-relaxed text-ink">{proposal.explanation}</p>
              <div className="mt-3 flex flex-wrap items-center gap-1">
                <Button
                  size="sm"
                  variant="quiet"
                  onClick={() =>
                    onOpenSource(
                      proposal.documentId,
                      proposal.startBlock,
                      proposal.excerpt,
                      proposal.revisionId,
                      proposal.charStart,
                      proposal.charEnd,
                      proposal.kind === "event" ? proposal.summary : null,
                    )
                  }
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  Open source
                </Button>
                <Button
                  size="sm"
                  variant={proposal.status === "unreviewed" ? "primary" : "quiet"}
                  onClick={() => setReviewing(proposal)}
                >
                  {proposal.status === "unreviewed" ? "Review" : "View review"}
                </Button>
                {proposal.reviewNote ? (
                  <span className="px-2 py-1 text-meta italic text-ink">
                    Note: {proposal.reviewNote}
                  </span>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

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
        <ProposalReviewDialog
          key={reviewing.id}
          proposal={reviewing}
          documents={documents}
          onOpenSource={onOpenSource}
          onClose={() => setReviewing(null)}
          onConfirmed={onConfirmed}
          onChanged={async () => {
            await queryClient.invalidateQueries({ queryKey: ["scene-event-proposals"] });
          }}
        />
      ) : null}
    </div>
  );
}

export function ProposalReviewDialog({
  proposal,
  documents,
  onOpenSource,
  onClose,
  onConfirmed,
  onChanged,
}: {
  proposal: SceneEventProposal;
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
  onClose: () => void;
  onConfirmed: (kind: SceneEventProposalKind, recordId: string, documentId: string) => void;
  onChanged: () => Promise<void>;
}) {
  const [title, setTitle] = useState(proposal.title);
  const [summary, setSummary] = useState(proposal.summary);
  const [note, setNote] = useState(proposal.reviewNote);
  const [confirmReject, setConfirmReject] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unreviewed = proposal.status === "unreviewed";
  const document = documents.find((entry) => entry.id === proposal.documentId);

  const resolve = useMutation({
    mutationFn: async (action: "confirm" | "reject") => {
      const input = {
        proposalId: proposal.id,
        action,
        title: title.trim() || null,
        summary: summary.trim() || null,
        frameId: null,
        note: note.trim() || null,
      };
      return proposal.kind === "scene"
        ? command("resolve_scene_proposal", { input })
        : command("resolve_event_proposal", { input });
    },
    onSuccess: async (resolved) => {
      await onChanged();
      if (resolved.status === "confirmed") {
        const recordId =
          proposal.kind === "scene" ? resolved.confirmedSceneId : resolved.confirmedEventId;
        if (recordId) {
          onConfirmed(proposal.kind, recordId, proposal.documentId);
          return;
        }
      }
      onClose();
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  return (
    <Dialog open onOpenChange={(next) => !next && !resolve.isPending && onClose()}>
      <DialogContent
        className="flex max-h-[calc(100vh-2rem)] flex-col overflow-hidden"
        aria-describedby="proposal-review-description"
      >
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto pr-1">
          <DialogHeader>
            <p className="eyebrow text-vermilion">
              {proposal.kind === "scene" ? "Scene proposal" : "Event proposal"}
            </p>
            <DialogTitle>Review this {proposal.kind}.</DialogTitle>
            <DialogDescription id="proposal-review-description">
              Confirm to create the record and select it, or reject to keep the source unchanged.
              Rejection is final.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 border-l-2 border-rule-strong pl-3">
            <blockquote className="font-serif text-[0.95rem] leading-relaxed text-ink">
              “{proposal.excerpt}”
            </blockquote>
            <p className="mt-1 font-mono text-micro uppercase tracking-[0.1em] text-ink">
              {document?.title ?? proposal.documentTitle} · revision {proposal.revisionNumber} ·
              block {proposal.startBlock}
            </p>
          </div>
          <p className="mt-3 border-l-2 border-brass bg-brass/[0.05] px-3 py-2 text-xs leading-relaxed text-ink">
            {proposal.explanation}
          </p>
          <p className="mt-1 text-meta text-ink">{BASIS_LABELS[proposal.titleBasis]}</p>

          <div className="mt-4 space-y-3">
            <div>
              <label htmlFor="proposal-title" className="eyebrow block text-ink">
                Title
              </label>
              <Input
                id="proposal-title"
                value={title}
                onChange={(input) => setTitle(input.target.value)}
                disabled={!unreviewed || resolve.isPending}
                className="mt-1"
              />
            </div>
            <div>
              <label htmlFor="proposal-summary" className="eyebrow block text-ink">
                Summary
              </label>
              <textarea
                id="proposal-summary"
                value={summary}
                onChange={(input) => setSummary(input.target.value)}
                disabled={!unreviewed || resolve.isPending}
                rows={4}
                className="mt-1 w-full resize-y border border-rule bg-paper-raised px-3 py-2 text-sm leading-relaxed text-ink disabled:opacity-60 focus-visible:outline-vermilion"
              />
            </div>
            <div>
              <label htmlFor="proposal-note" className="eyebrow block text-ink">
                Review note <span className="normal-case">(optional)</span>
              </label>
              <Input
                id="proposal-note"
                value={note}
                onChange={(input) => setNote(input.target.value)}
                maxLength={1000}
                disabled={!unreviewed || resolve.isPending}
                className="mt-1"
              />
            </div>
          </div>

          {!unreviewed ? (
            <p className="mt-3 text-meta text-ink">
              Reviewed {REVIEW_LABELS[proposal.status].toLowerCase()}. This proposal is read-only.
            </p>
          ) : null}
          {error ? (
            <div className="mt-3">
              <DialogError>{error}</DialogError>
            </div>
          ) : null}
        </div>

        <DialogFooter className="mt-4 shrink-0 border-t border-rule pt-4">
          {unreviewed ? (
            <>
              <Button
                variant="ghost"
                onClick={() =>
                  onOpenSource(
                    proposal.documentId,
                    proposal.startBlock,
                    proposal.excerpt,
                    proposal.revisionId,
                    proposal.charStart,
                    proposal.charEnd,
                    proposal.kind === "event" ? proposal.summary : null,
                  )
                }
                disabled={resolve.isPending}
              >
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                Open source
              </Button>
              <span className="flex-1" />
              {confirmReject ? (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-meta text-vermilion-deep">Reject permanently?</span>
                  <Button
                    variant="ghost"
                    onClick={() => setConfirmReject(false)}
                    disabled={resolve.isPending}
                  >
                    Keep proposal
                  </Button>
                  <Button
                    onClick={() => resolve.mutate("reject")}
                    disabled={resolve.isPending}
                    className="bg-vermilion text-paper hover:bg-vermilion-deep"
                  >
                    {resolve.isPending ? "Rejecting…" : "Reject permanently"}
                  </Button>
                </div>
              ) : (
                <>
                  <Button
                    variant="ghost"
                    onClick={() => setConfirmReject(true)}
                    disabled={resolve.isPending}
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                    Reject
                  </Button>
                  <Button
                    onClick={() => resolve.mutate("confirm")}
                    disabled={resolve.isPending || !title.trim()}
                  >
                    {resolve.isPending ? "Saving…" : "Confirm and create"}
                  </Button>
                </>
              )}
            </>
          ) : (
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

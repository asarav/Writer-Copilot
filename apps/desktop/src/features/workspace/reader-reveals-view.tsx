import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Archive, ExternalLink, Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import type { DocumentSummary, ReaderReveal } from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber } from "@/lib/format";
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
import { ReaderRevealDialog } from "@/features/workspace/knowledge-dialogs";
import { REVIEW_LABELS } from "@/features/workspace/entity-model";
import { KNOWLEDGE_STANCE_LABELS, revealIsCurrent } from "@/features/workspace/knowledge-model";
import type { SourceOpenHandler } from "@/features/workspace/source-target";

type RevealStatusFilter = "all" | "current" | "stale" | "unmatched";

const STATUS_FILTER_LABELS: Record<RevealStatusFilter, string> = {
  all: "All",
  current: "Current",
  stale: "Stale",
  unmatched: "No match",
};
const STATUS_FILTERS: RevealStatusFilter[] = ["all", "current", "stale", "unmatched"];

export function ReaderRevealsView({
  documents,
  onOpenSource,
}: {
  documents: DocumentSummary[];
  onOpenSource: SourceOpenHandler;
}) {
  const queryClient = useQueryClient();
  const [documentId, setDocumentId] = useState("all");
  const [statusFilter, setStatusFilter] = useState<RevealStatusFilter>("all");
  const [dialogTarget, setDialogTarget] = useState<{ reveal?: ReaderReveal } | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ReaderReveal | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const editRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const reveals = useQuery({
    queryKey: queryKeys.readerReveals,
    queryFn: () => command("list_reader_reveals"),
    staleTime: 0,
  });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.readerReveals }),
      queryClient.invalidateQueries({ queryKey: ["reader-reveals"] }),
      queryClient.invalidateQueries({ queryKey: ["character-knowledge"] }),
    ]);
  };

  const archive = useMutation({
    mutationFn: (revealId: string) => command("archive_reader_reveal", { revealId }),
    onSuccess: async () => {
      setArchiveTarget(null);
      await refresh();
      window.setTimeout(() => addRef.current?.focus(), 0);
    },
    onError: (error) =>
      toast.error("Could not archive the reader reveal.", { description: errorMessage(error) }),
  });

  const items = useMemo(() => reveals.data ?? [], [reveals.data]);

  const documentOptions = useMemo(() => {
    const options: { id: string; title: string }[] = [];
    const seen = new Set<string>();
    for (const document of documents) {
      if (seen.has(document.id)) continue;
      seen.add(document.id);
      options.push({ id: document.id, title: document.title });
    }
    for (const reveal of items) {
      if (seen.has(reveal.documentId)) continue;
      seen.add(reveal.documentId);
      options.push({
        id: reveal.documentId,
        title: `${reveal.documentTitle} (inactive)`,
      });
    }
    return options;
  }, [documents, items]);

  const documentFiltered =
    documentId === "all" ? items : items.filter((reveal) => reveal.documentId === documentId);
  const statusCounts: Record<RevealStatusFilter, number> = {
    all: documentFiltered.length,
    current: documentFiltered.filter((reveal) => revealIsCurrent(reveal)).length,
    stale: documentFiltered.filter((reveal) => !revealIsCurrent(reveal)).length,
    unmatched: documentFiltered.filter((reveal) => reveal.matchingKnowledge.length === 0).length,
  };
  const filtered = documentFiltered.filter((reveal) => {
    if (statusFilter === "all") return true;
    if (statusFilter === "current") return revealIsCurrent(reveal);
    if (statusFilter === "stale") return !revealIsCurrent(reveal);
    return reveal.matchingKnowledge.length === 0;
  });

  const closeDialog = () => {
    const target = dialogTarget;
    setDialogTarget(null);
    window.setTimeout(() => {
      if (target?.reveal && editRefs.current[target.reveal.id]) {
        editRefs.current[target.reveal.id]?.focus();
      } else {
        addRef.current?.focus();
      }
    }, 0);
  };

  return (
    <div
      role="tabpanel"
      id="project-panel-reveals"
      aria-labelledby="project-tab-reveals"
      className="mt-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl">
          <h3 className="font-serif text-xl text-ink">Reader reveals</h3>
          <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-soft">
            What the reader has been shown, anchored to committed manuscript blocks. Matching
            character knowledge uses exact wording after lowercase and collapsed spaces; punctuation
            matters. Reveals never move on their own.
          </p>
        </div>
        <Button ref={addRef} size="sm" variant="outline" onClick={() => setDialogTarget({})}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add reveal
        </Button>
      </div>

      {reveals.isPending ? (
        <div className="mt-4 flex items-center gap-2 py-8 text-sm text-ink-soft">
          <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
          Reading reader reveals…
        </div>
      ) : reveals.isError ? (
        <p
          role="alert"
          className="mt-4 border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-meta leading-relaxed text-vermilion-deep"
        >
          {errorMessage(reveals.error)}
        </p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <label htmlFor="reveals-document-filter" className="eyebrow block text-ink-faint">
                Document
              </label>
              <select
                id="reveals-document-filter"
                value={documentId}
                onChange={(event) => {
                  setDocumentId(event.target.value);
                  setStatusFilter("all");
                }}
                className="mt-2 h-9 min-w-52 border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                <option value="all">All documents</option>
                {documentOptions.map((document) => (
                  <option key={document.id} value={document.id}>
                    {document.title}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[0.72rem] text-ink-soft" role="status">
              {filtered.length === 1 ? "1 reveal" : `${formatNumber(filtered.length)} reveals`}
              {documentId !== "all" ? " in this document" : ""}
              {statusFilter !== "all" ? ` · ${STATUS_FILTER_LABELS[statusFilter]}` : ""}
            </p>
          </div>

          {items.length > 0 ? (
            <div
              className="mt-3 flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filter reveals by status"
            >
              {STATUS_FILTERS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={statusFilter === value}
                  onClick={() => setStatusFilter(value)}
                  className={cn(
                    "border px-2 py-1 font-mono text-micro uppercase tracking-[0.1em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion",
                    statusFilter === value
                      ? "border-ink bg-ink text-paper"
                      : "border-rule text-ink-soft hover:border-rule-strong hover:text-ink",
                  )}
                >
                  {STATUS_FILTER_LABELS[value]} · {formatNumber(statusCounts[value])}
                </button>
              ))}
            </div>
          ) : null}

          {items.length === 0 ? (
            <div className="mt-4 border border-dashed border-rule bg-paper px-4 py-10 text-center">
              <p className="font-serif text-lg text-ink">No reader reveals yet.</p>
              <p className="mt-1 text-sm text-ink-soft">
                Add a reveal when a chapter shows the reader a claim for the first time.
              </p>
            </div>
          ) : documentFiltered.length === 0 ? (
            <div className="mt-4 border border-dashed border-rule bg-paper px-4 py-10 text-center">
              <p className="font-serif text-lg text-ink">No reveals in this document.</p>
              <p className="mt-1 text-sm text-ink-soft">
                Choose another document or add a reveal anchored here.
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="mt-4 border border-dashed border-rule bg-paper px-4 py-10 text-center">
              <p className="font-serif text-lg text-ink">No reveals match this filter.</p>
              <p className="mt-1 text-sm text-ink-soft">No saved reveal matches this filter.</p>
              <Button
                size="sm"
                variant="outline"
                className="mt-3"
                onClick={() => setStatusFilter("all")}
              >
                Show all statuses
              </Button>
            </div>
          ) : (
            <ul className="mt-4 space-y-4">
              {filtered.map((reveal) => {
                const current = revealIsCurrent(reveal);
                return (
                  <li key={reveal.id} className="border border-rule bg-paper/45 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <p className="min-w-0 whitespace-pre-line font-serif text-[1.02rem] leading-snug text-ink">
                        {reveal.claim}
                      </p>
                      <span
                        className={cn(
                          "shrink-0 border px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em]",
                          current ? "border-moss/40 text-moss" : "border-brass/50 text-brass-deep",
                        )}
                      >
                        {current ? "Current anchor" : "Stale anchor"}
                      </span>
                    </div>

                    <div className="mt-3 border-l-2 border-rule-strong pl-3">
                      <blockquote className="font-serif text-sm leading-relaxed text-ink-soft">
                        “{reveal.excerpt}”
                      </blockquote>
                      <p className="mt-1 font-mono text-micro uppercase tracking-[0.09em] text-ink-faint">
                        {reveal.documentTitle} · revision {reveal.revisionNumber} · {reveal.blockId}
                      </p>
                    </div>

                    {!current ? (
                      <p className="mt-2 flex items-start gap-2 border-l-2 border-brass bg-brass/[0.06] px-3 py-2 text-meta leading-relaxed text-brass-deep">
                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                        Stale anchor. {reveal.staleReason ?? "The source changed."} The saved
                        excerpt and anchor stay here. Edit to choose a current committed block
                        explicitly.
                      </p>
                    ) : null}

                    <div className="mt-3 flex flex-wrap items-center gap-1">
                      {current ? (
                        <Button
                          size="sm"
                          variant="quiet"
                          onClick={() =>
                            onOpenSource({
                              documentId: reveal.documentId,
                              blockIndex: reveal.blockIndex,
                              excerpt: reveal.excerpt,
                              revisionId: reveal.revisionId,
                              charStart: reveal.charStart,
                              charEnd: reveal.charEnd,
                            })
                          }
                          aria-label={`Open source for ${reveal.documentTitle}`}
                        >
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          Open source
                        </Button>
                      ) : (
                        <span className="px-2 py-1 text-meta text-ink-faint">
                          Source jump unavailable
                        </span>
                      )}
                      <Button
                        ref={(node) => {
                          editRefs.current[reveal.id] = node;
                        }}
                        size="sm"
                        variant="ghost"
                        onClick={() => setDialogTarget({ reveal })}
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setArchiveTarget(reveal)}
                        disabled={archive.isPending}
                      >
                        <Archive className="h-3 w-3" aria-hidden="true" />
                        Archive
                      </Button>
                    </div>

                    <div className="mt-3 border-t border-rule/70 pt-3">
                      <p className="eyebrow text-ink-faint">
                        Matching knowledge · {formatNumber(reveal.matchingKnowledge.length)}
                      </p>
                      {reveal.matchingKnowledge.length === 0 ? (
                        <p className="mt-2 text-meta text-ink-soft">
                          No matching character knowledge.
                        </p>
                      ) : (
                        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Matching knowledge">
                          {reveal.matchingKnowledge.map((match) => (
                            <li
                              key={match.id}
                              className="border border-rule bg-paper-raised px-2 py-1 text-meta leading-snug text-ink-soft"
                            >
                              <span className="font-medium text-ink">{match.characterName}</span>
                              {" · "}
                              {KNOWLEDGE_STANCE_LABELS[match.stance]}
                              {" · "}
                              {REVIEW_LABELS[match.reviewStatus]}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {dialogTarget ? (
        <ReaderRevealDialog
          key={dialogTarget.reveal?.id ?? "new-reader-reveal"}
          open
          onOpenChange={(next) => {
            if (!next) closeDialog();
          }}
          reveal={dialogTarget.reveal}
          documents={documents}
          onSaved={async () => {
            const reveal = dialogTarget.reveal;
            await refresh();
            setDialogTarget(null);
            window.setTimeout(() => {
              if (reveal && editRefs.current[reveal.id]) {
                editRefs.current[reveal.id]?.focus();
              } else {
                addRef.current?.focus();
              }
            }, 0);
          }}
        />
      ) : null}

      {archiveTarget ? (
        <Dialog
          open
          onOpenChange={(next) => {
            if (!next) setArchiveTarget(null);
          }}
        >
          <DialogContent aria-describedby={`archive-reveal-description-${archiveTarget.id}`}>
            <DialogHeader>
              <p className="eyebrow text-vermilion">Keep the history</p>
              <DialogTitle>Archive this reader reveal?</DialogTitle>
              <DialogDescription id={`archive-reveal-description-${archiveTarget.id}`}>
                It leaves the active reveals list. Its claim, anchor, and matching references stay
                in the project record as history.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="mt-6">
              <Button
                variant="ghost"
                onClick={() => setArchiveTarget(null)}
                disabled={archive.isPending}
              >
                Cancel
              </Button>
              <Button onClick={() => archive.mutate(archiveTarget.id)} disabled={archive.isPending}>
                {archive.isPending ? "Archiving…" : "Archive reveal"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}

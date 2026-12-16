import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ExternalLink, Loader2 } from "lucide-react";
import type {
  AdvisoryNoteAnchor,
  CanonReviewNavigation,
  DocumentSummary,
  EntitySummary,
  ReviewQueueItem,
  ReviewQueueKind,
  ReviewQueueStatus,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DialogueReviewDialog } from "@/features/workspace/dialogue-review-dialog";
import { MentionReviewDialog } from "@/features/workspace/mention-review-dialog";
import { ProposalReviewDialog } from "@/features/workspace/scene-event-proposals";
import { CanonReviewSection } from "@/features/workspace/canon-review-section";
import { EditorialSignalsSection } from "@/features/workspace/editorial-signals-section";
import { ContextPreviewSection } from "@/features/workspace/context-preview-section";
import { AdvisoryNotesSection } from "@/features/workspace/advisory-notes-section";
import { BatchReviewDialog } from "@/features/workspace/batch-review-dialog";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import { REVIEW_SECTIONS, type ReviewSection } from "@/features/workspace/workspace-navigation";

const PAGE = 50;

const KIND_LABELS: Record<ReviewQueueKind, string> = {
  mention: "Mention",
  scene: "Scene proposal",
  event: "Event proposal",
  dialogue: "Dialogue",
};

const STATUS_LABELS: Record<ReviewQueueStatus, string> = {
  needsReview: "Needs review",
  ambiguous: "Ambiguous",
  confirmed: "Confirmed",
  rejected: "Rejected",
};

const STATUS_ORDER: ReviewQueueStatus[] = ["needsReview", "ambiguous", "confirmed", "rejected"];

type KindFilter = "all" | ReviewQueueKind;
type StatusFilter = "all" | ReviewQueueStatus;

export function ReviewQueueView({
  projectId,
  documents,
  activeDocumentId,
  section: controlledSection,
  onSectionChange,
  onOpenSource,
  onCanonSource,
  onCanonNavigate,
}: {
  projectId: string;
  documents: DocumentSummary[];
  activeDocumentId?: string | null;
  section?: ReviewSection;
  onSectionChange?: (section: ReviewSection) => void;
  onOpenSource: SourceOpenHandler;
  onCanonSource: SourceOpenHandler;
  onCanonNavigate: (navigation: CanonReviewNavigation) => void;
}) {
  const queryClient = useQueryClient();
  const [internalSection, setInternalSection] = useState<ReviewSection>("queue");
  const section = controlledSection ?? internalSection;
  const setSection = onSectionChange ?? setInternalSection;
  const [kind, setKind] = useState<KindFilter>("all");
  const [status, setStatus] = useState<StatusFilter>("needsReview");
  const [documentId, setDocumentId] = useState("");
  const [age, setAge] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [reviewing, setReviewing] = useState<ReviewQueueItem | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [batchAction, setBatchAction] = useState<"confirm" | "reject" | null>(null);

  const input = {
    kinds: kind === "all" ? [] : [kind],
    status: status === "all" ? null : status,
    documentId: documentId || null,
    olderThanDays: age ? Number(age) : null,
    limit,
    offset: 0,
  };

  const queue = useQuery({
    queryKey: queryKeys.reviewQueue(input),
    queryFn: () => command("list_review_queue", { input }),
    enabled: section === "queue",
  });

  const characters = useQuery({
    queryKey: queryKeys.entities("", "character"),
    queryFn: () => command("list_entities", { filter: { query: null, kind: "character" } }),
    enabled: section === "queue",
  });

  const counts = queue.data?.counts ?? {
    needsReview: 0,
    ambiguous: 0,
    confirmed: 0,
    rejected: 0,
  };
  const items = queue.data?.items ?? [];
  const total = queue.data?.total ?? 0;
  const allCount = counts.needsReview + counts.confirmed + counts.rejected;
  const batchLabels = Object.fromEntries(
    items
      .filter((item) => selected.has(`${item.kind}:${item.id}`))
      .map((item) => {
        const excerpt = item.excerpt.trim();
        const preview = excerpt.length > 72 ? `${excerpt.slice(0, 71)}…` : excerpt;
        return [
          `${item.kind}:${item.id}`,
          `${KIND_LABELS[item.kind]} in ${item.documentTitle}: “${preview}”`,
        ];
      }),
  );

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["review-queue"] });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.canonReviewSummary }),
      queryClient.invalidateQueries({ queryKey: ["canon-review-items"] }),
    ]);
  };

  return (
    <div
      role="tabpanel"
      id="project-panel-review"
      aria-labelledby="project-tab-review"
      className="mt-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-serif text-[1.6rem] leading-tight text-ink">Review</h2>
        <div
          role="group"
          aria-label="Review sections"
          className="flex min-w-0 max-w-full flex-wrap border border-rule bg-paper-raised/60 p-0.5"
        >
          {REVIEW_SECTIONS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={section === value}
              onClick={() => setSection(value)}
              className={cn(
                "border px-3 py-1.5 font-mono text-micro uppercase tracking-[0.1em] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion",
                section === value
                  ? "border-ink bg-ink text-paper"
                  : "border-transparent text-ink-soft hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-ink-soft">
        Review derived records, writing signals, canon items, a local context preview, and cited
        advisory notes. Nothing is accepted or rewritten automatically.
      </p>
      {section === "canon" ? (
        <div className="mt-4">
          <CanonReviewSection onOpenRecord={onCanonNavigate} onOpenSource={onCanonSource} />
        </div>
      ) : section === "signals" ? (
        <div className="mt-4">
          <EditorialSignalsSection onOpenSource={onOpenSource} />
        </div>
      ) : section === "context" ? (
        <div className="mt-4">
          <ContextPreviewSection
            projectId={projectId}
            documents={documents}
            activeDocumentId={activeDocumentId}
            onOpenAdvisoryNotes={() => setSection("notes")}
          />
        </div>
      ) : section === "notes" ? (
        <div className="mt-4">
          <AdvisoryNotesSection
            projectId={projectId}
            onOpenSource={onOpenSource}
            onOpenContextPreview={() => setSection("context")}
            onOpenRecord={(anchor: AdvisoryNoteAnchor) => {
              if (!anchor.recordId) return;
              if (anchor.recordKind === "entity") {
                onCanonNavigate({
                  surface: "entities",
                  entityId: anchor.recordId,
                  eventId: null,
                  sceneId: null,
                  documentId: null,
                });
              } else if (anchor.recordKind === "scene") {
                onCanonNavigate({
                  surface: "scenes_events",
                  entityId: null,
                  eventId: null,
                  sceneId: anchor.recordId,
                  documentId: null,
                });
              } else if (anchor.recordKind === "event") {
                onCanonNavigate({
                  surface: "scenes_events",
                  entityId: null,
                  eventId: anchor.recordId,
                  sceneId: null,
                  documentId: null,
                });
              }
            }}
          />
        </div>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
            <div className="max-w-xl">
              <h3 className="font-serif text-xl text-ink">Review queue</h3>
              <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-soft">
                Derived records from mentions, scene and event proposals, and dialogue. Review opens
                the same dialog as its own queue; no record is accepted automatically.
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-end gap-3">
            <div
              className="flex w-full flex-wrap gap-1"
              role="group"
              aria-label="Filter review records by kind"
            >
              {(["all", "mention", "scene", "event", "dialogue"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => {
                    setKind(option);
                    setLimit(PAGE);
                    setSelected(new Set());
                  }}
                  aria-pressed={kind === option}
                  className={cn(
                    "border px-2 py-1 text-micro transition-colors focus-visible:outline-vermilion",
                    kind === option
                      ? "border-ink bg-ink text-paper"
                      : "border-rule bg-paper-raised text-ink hover:border-ink",
                  )}
                >
                  {option === "all" ? "All kinds" : KIND_LABELS[option]}
                </button>
              ))}
            </div>
            <div>
              <label htmlFor="review-document-filter" className="sr-only">
                Filter review records by chapter
              </label>
              <select
                id="review-document-filter"
                value={documentId}
                onChange={(event) => {
                  setDocumentId(event.target.value);
                  setLimit(PAGE);
                  setSelected(new Set());
                }}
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
            <div>
              <label htmlFor="review-age-filter" className="sr-only">
                Filter review records by age
              </label>
              <select
                id="review-age-filter"
                value={age}
                onChange={(event) => {
                  setAge(event.target.value);
                  setLimit(PAGE);
                  setSelected(new Set());
                }}
                className="h-9 min-w-36 border border-rule bg-paper-raised px-2 font-sans text-xs text-ink-soft focus-visible:outline-vermilion"
              >
                <option value="">Any age</option>
                <option value="7">Older than 7 days</option>
                <option value="30">Older than 30 days</option>
              </select>
            </div>
          </div>

          <div
            className="mt-3 flex flex-wrap gap-1"
            role="group"
            aria-label="Filter review records by status"
          >
            <button
              type="button"
              onClick={() => {
                setStatus("all");
                setLimit(PAGE);
                setSelected(new Set());
              }}
              aria-pressed={status === "all"}
              className={cn(
                "border px-2 py-1 text-micro transition-colors focus-visible:outline-vermilion",
                status === "all"
                  ? "border-vermilion bg-vermilion/[0.06] text-vermilion-deep"
                  : "border-rule bg-paper-raised text-ink hover:border-ink",
              )}
            >
              All statuses · {allCount}
            </button>
            {STATUS_ORDER.map((option) => (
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
                {STATUS_LABELS[option]} · {counts[option]}
              </button>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[0.72rem] text-ink-soft">
            <span>
              {total === 1 ? "1 record" : `${total} records`}
              {status !== "all" ? ` · ${STATUS_LABELS[status]}` : ""}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {queue.isFetching && !queue.isPending ? <span>Refreshing…</span> : null}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={items.every(
                  (item) => item.status === "confirmed" || item.status === "rejected",
                )}
                onClick={() =>
                  setSelected(
                    new Set(
                      items
                        .filter((item) => item.status !== "confirmed" && item.status !== "rejected")
                        .map((item) => `${item.kind}:${item.id}`),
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
                    onClick={() => setBatchAction("reject")}
                  >
                    Reject selected
                  </Button>
                </>
              ) : null}
            </div>
          </div>

          <div className="scroll-thin mt-2 max-h-[50vh] space-y-2 overflow-y-auto pr-1">
            {queue.isPending ? (
              <div className="flex items-center gap-2 py-10 text-sm text-ink-soft">
                <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
                Reading the review queue…
              </div>
            ) : queue.isError ? (
              <div className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep">
                <p>{errorMessage(queue.error)}</p>
                <Button
                  className="mt-2"
                  size="sm"
                  variant="outline"
                  onClick={() => void queue.refetch()}
                >
                  Try again
                </Button>
              </div>
            ) : items.length === 0 ? (
              <div className="border border-dashed border-rule bg-paper px-4 py-10 text-center">
                <p className="font-serif text-lg text-ink">No records in this view.</p>
                <p className="mt-1 text-sm text-ink-soft">
                  Change the filters, or scan mentions, proposals, and dialogue in their own queues.
                </p>
              </div>
            ) : (
              items.map((item) => (
                <article
                  key={`${item.kind}:${item.id}`}
                  className="border border-rule bg-paper-raised p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2">
                      <input
                        type="checkbox"
                        aria-label={`Select ${KIND_LABELS[item.kind]} in ${item.documentTitle}`}
                        checked={selected.has(`${item.kind}:${item.id}`)}
                        disabled={item.status === "confirmed" || item.status === "rejected"}
                        onChange={(event) => {
                          setSelected((previous) => {
                            const next = new Set(previous);
                            const key = `${item.kind}:${item.id}`;
                            if (event.target.checked) next.add(key);
                            else next.delete(key);
                            return next;
                          });
                        }}
                        className="mt-1 size-3.5 accent-vermilion"
                      />
                      <div className="min-w-0">
                        <p className="eyebrow text-vermilion">{KIND_LABELS[item.kind]}</p>
                        <p className="mt-1 font-mono text-micro uppercase tracking-[0.1em] text-ink-soft">
                          {item.documentTitle} · revision {item.revisionNumber} · block{" "}
                          {item.blockIndex + 1}
                        </p>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "border px-2 py-1 font-mono text-micro uppercase tracking-[0.1em]",
                        item.status === "confirmed" && "border-moss/40 text-moss",
                        item.status === "rejected" && "border-vermilion/40 text-vermilion-deep",
                        item.status === "ambiguous" && "border-brass/50 text-ink",
                        item.status === "needsReview" && "border-rule text-ink",
                      )}
                    >
                      {STATUS_LABELS[item.status]}
                    </span>
                  </div>
                  <p className="mt-2 font-serif text-[0.95rem] leading-relaxed text-ink">
                    “{item.excerpt}”
                  </p>
                  {item.reviewNote ? (
                    <p className="mt-1 text-meta italic text-ink-soft">Note: {item.reviewNote}</p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap items-center gap-1">
                    <Button
                      size="sm"
                      variant="quiet"
                      onClick={() =>
                        onOpenSource({
                          documentId: item.documentId,
                          blockIndex: item.blockIndex,
                          excerpt: item.excerpt,
                          revisionId: item.revisionId,
                          charStart: item.charStart,
                          charEnd: item.charEnd,
                          surface: item.surface,
                        })
                      }
                    >
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      Open source
                    </Button>
                    <Button
                      size="sm"
                      variant={item.status === "needsReview" ? "primary" : "quiet"}
                      onClick={() => setReviewing(item)}
                    >
                      {item.status === "needsReview" || item.status === "ambiguous"
                        ? "Review"
                        : "View"}
                    </Button>
                  </div>
                </article>
              ))
            )}

            {items.length > 0 && items.length < total ? (
              <div className="flex justify-center py-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setLimit((value) => value + PAGE)}
                >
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
              batchAction === "confirm"
                ? "Confirm selected review items"
                : "Reject selected review items"
            }
            description={`${selected.size} selected item${selected.size === 1 ? "" : "s"}. Each item runs in its own transaction, so one failure does not undo the others.`}
            confirmLabel={batchAction === "confirm" ? "Confirm selected" : "Reject selected"}
            skippedHelp={
              batchAction === "confirm"
                ? "Mentions and dialogue with zero or several candidates, ambiguous items, and already-decided items are skipped with a reason. Only items that can be confirmed without new input are updated."
                : "Already-decided items are skipped. Reject is terminal for the selected item type."
            }
            labels={batchLabels}
            onRun={(noteText) =>
              command("batch_resolve_review_items", {
                input: {
                  items: [...selected].map((key) => {
                    const [itemKind, ...rest] = key.split(":");
                    return { kind: itemKind as ReviewQueueKind, id: rest.join(":") };
                  }),
                  action: batchAction === "confirm" ? "confirm" : "reject",
                  note: noteText || null,
                },
              })
            }
            onDone={async () => {
              setSelected(new Set());
              await refresh();
            }}
          />

          {reviewing?.mention ? (
            <MentionReviewDialog
              key={reviewing.id}
              mention={reviewing.mention}
              onClose={() => setReviewing(null)}
              onResolved={async () => {
                setReviewing(null);
                await refresh();
              }}
            />
          ) : null}

          {reviewing?.proposal ? (
            <ProposalReviewDialog
              key={reviewing.id}
              proposal={reviewing.proposal}
              documents={documents}
              onOpenSource={onOpenSource}
              onClose={() => setReviewing(null)}
              onConfirmed={() => setReviewing(null)}
              onChanged={refresh}
            />
          ) : null}

          {reviewing?.dialogue ? (
            <DialogueReviewDialog
              key={reviewing.id}
              attribution={reviewing.dialogue}
              characters={(characters.data ?? []) as EntitySummary[]}
              onOpenSource={onOpenSource}
              onClose={async () => {
                setReviewing(null);
                await refresh();
              }}
            />
          ) : null}
        </>
      )}
    </div>
  );
}

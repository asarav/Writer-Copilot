import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Archive,
  Ban,
  Check,
  Clock3,
  ExternalLink,
  Link2,
  Loader2,
  Pencil,
  Plus,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type {
  CharacterKnowledge,
  DocumentSummary,
  EntitySummary,
  FactReviewStatus,
  ReaderRevealReference,
} from "@writer-copilot/contracts";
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
import { CharacterKnowledgeDialog } from "@/features/workspace/knowledge-dialogs";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import { EvidenceCard } from "@/features/workspace/evidence-card";
import { EvidenceDialog } from "@/features/workspace/entity-dialogs";
import { REVIEW_LABELS } from "@/features/workspace/entity-model";
import {
  KNOWLEDGE_ACCURACY_LABELS,
  KNOWLEDGE_STANCE_LABELS,
} from "@/features/workspace/knowledge-model";

function KnowledgeMeta({ knowledge }: { knowledge: CharacterKnowledge }) {
  const meta = [
    knowledge.frameLabel ? `Frame · ${knowledge.frameLabel}` : null,
    knowledge.timelineLabel ? `Timeline · ${knowledge.timelineLabel}` : null,
    knowledge.eventTitle ? `Event · ${knowledge.eventTitle}` : null,
    knowledge.timeLabel ? `Time · ${knowledge.timeLabel}` : null,
    knowledge.validFrom || knowledge.validTo
      ? `Valid · ${knowledge.validFrom ?? "…"}${
          knowledge.validTo ? ` to ${knowledge.validTo}` : ""
        }`
      : null,
  ].filter((entry): entry is string => Boolean(entry));
  if (meta.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {meta.map((entry) => (
        <span
          key={entry}
          className="border border-rule px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em] text-ink-faint"
        >
          {entry}
        </span>
      ))}
    </div>
  );
}

function MatchingRevealRow({
  reveal,
  onOpenSource,
}: {
  reveal: ReaderRevealReference;
  onOpenSource: SourceOpenHandler;
}) {
  const current = reveal.status === "current" && reveal.isCurrentRevision;
  return (
    <li className="border-l-2 border-rule-strong pl-3">
      <p className="font-serif text-sm leading-relaxed text-ink-soft">“{reveal.excerpt}”</p>
      <p className="mt-1 font-mono text-micro uppercase tracking-[0.09em] text-ink-faint">
        {reveal.documentTitle} · revision {reveal.revisionNumber} · {reveal.blockId}
      </p>
      {!current ? (
        <p className="mt-1 flex items-start gap-1.5 text-meta leading-relaxed text-brass-deep">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          Stale reader reveal. {reveal.staleReason ?? "The source changed."}
        </p>
      ) : null}
      {current ? (
        <Button
          size="sm"
          variant="quiet"
          className="mt-1"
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
        <p className="mt-1 text-meta text-ink-faint">The saved excerpt stays here.</p>
      )}
    </li>
  );
}

export function CharacterKnowledgeSection({
  entity,
  documents,
  onOpenSource,
}: {
  entity: EntitySummary;
  documents: DocumentSummary[];
  onOpenSource: SourceOpenHandler;
}) {
  const queryClient = useQueryClient();
  const supported = entity.kind === "character";
  const [dialogTarget, setDialogTarget] = useState<{ knowledge?: CharacterKnowledge } | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<CharacterKnowledge | null>(null);
  const [supersedeTarget, setSupersedeTarget] = useState<CharacterKnowledge | null>(null);
  const [evidenceTarget, setEvidenceTarget] = useState<CharacterKnowledge | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const editRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const cardRefs = useRef<Record<string, HTMLLIElement | null>>({});

  const knowledgeList = useQuery({
    queryKey: queryKeys.characterKnowledge(entity.id),
    queryFn: () => command("list_character_knowledge", { entityId: entity.id }),
    enabled: supported,
    staleTime: 0,
  });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.characterKnowledge(entity.id) }),
      queryClient.invalidateQueries({ queryKey: ["character-knowledge"] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.readerReveals }),
      queryClient.invalidateQueries({ queryKey: ["reader-reveals"] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.entity(entity.id) }),
    ]);
  };

  const focusCard = (knowledgeId: string) => {
    window.setTimeout(() => {
      const node = cardRefs.current[knowledgeId];
      if (typeof node?.scrollIntoView === "function") {
        node.scrollIntoView({ block: "center" });
      }
      node?.focus({ preventScroll: true });
    }, 0);
  };

  const review = useMutation({
    mutationFn: ({ knowledgeId, status }: { knowledgeId: string; status: FactReviewStatus }) =>
      command("review_character_knowledge", {
        input: { knowledgeId, status, note: null },
      }),
    onSuccess: async (_data, variables) => {
      await refresh();
      focusCard(variables.knowledgeId);
    },
    onError: (error) =>
      toast.error("Could not change the knowledge review.", { description: errorMessage(error) }),
  });

  const archive = useMutation({
    mutationFn: (knowledgeId: string) => command("archive_character_knowledge", { knowledgeId }),
    onSuccess: async () => {
      setArchiveTarget(null);
      await refresh();
      window.setTimeout(() => addRef.current?.focus(), 0);
    },
    onError: (error) =>
      toast.error("Could not archive the knowledge record.", { description: errorMessage(error) }),
  });

  const focusTrigger = (knowledge?: CharacterKnowledge) => {
    window.setTimeout(() => {
      if (knowledge) editRefs.current[knowledge.id]?.focus();
      else addRef.current?.focus();
    }, 0);
  };

  const closeDialog = () => {
    const target = dialogTarget;
    setDialogTarget(null);
    focusTrigger(target?.knowledge);
  };

  if (!supported) return null;

  const items = knowledgeList.data ?? [];
  const error = knowledgeList.isError ? errorMessage(knowledgeList.error) : null;

  const removeEvidence = (knowledgeId: string, evidenceId: string) => {
    void command("unlink_character_knowledge_evidence", { knowledgeId, evidenceId })
      .then(refresh)
      .catch((mutationError) =>
        toast.error("Could not remove the evidence.", {
          description: errorMessage(mutationError),
        }),
      );
  };

  return (
    <section
      className="border-t border-rule px-6 py-5"
      aria-labelledby="character-knowledge-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="character-knowledge-heading" className="eyebrow text-ink-faint">
            Knowledge and beliefs
          </h3>
          <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-faint">
            What {entity.name} knows, believes, suspects, misunderstands, or conceals at a story
            point. Author-entered; nothing is inferred or propagated. Reader reveals match only by
            exact wording after lowercase and collapsed spaces; punctuation matters.
          </p>
        </div>
        <Button ref={addRef} size="sm" variant="outline" onClick={() => setDialogTarget({})}>
          <Plus className="h-3 w-3" aria-hidden="true" />
          Add knowledge
        </Button>
      </div>

      {knowledgeList.isPending ? (
        <div className="mt-4 flex items-center gap-2 text-sm text-ink-soft">
          <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
          Reading knowledge and beliefs…
        </div>
      ) : error ? (
        <p className="mt-4 text-sm text-vermilion" role="alert">
          {error}
        </p>
      ) : items.length === 0 ? (
        <p className="mt-4 border border-dashed border-rule px-4 py-6 text-center text-sm text-ink-soft">
          No knowledge records yet. Add one to track what {entity.name} knows or believes at a story
          point.
        </p>
      ) : (
        <ul className="mt-4 space-y-4">
          {items.map((knowledge) => {
            const terminal = knowledge.reviewStatus === "superseded";
            const conflictRecords = knowledge.conflictIds
              .map((id) => items.find((item) => item.id === id))
              .filter((item): item is CharacterKnowledge => Boolean(item));
            return (
              <li
                key={knowledge.id}
                ref={(node) => {
                  cardRefs.current[knowledge.id] = node;
                }}
                tabIndex={-1}
                aria-label={`Knowledge record: ${knowledge.claim}`}
                className="border border-rule bg-paper-raised/40 p-4 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion"
              >
                <div className="flex flex-wrap gap-1.5">
                  <span className="border border-rule-strong px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em] text-ink">
                    {KNOWLEDGE_STANCE_LABELS[knowledge.stance]}
                  </span>
                  <span
                    className={cn(
                      "border px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em]",
                      knowledge.accuracy === "accurate" && "border-moss/40 text-moss",
                      knowledge.accuracy === "inaccurate" && "border-vermilion/40 text-vermilion",
                      knowledge.accuracy === "unknown" && "border-rule-strong text-ink-soft",
                    )}
                  >
                    {KNOWLEDGE_ACCURACY_LABELS[knowledge.accuracy]}
                  </span>
                  <span
                    className={cn(
                      "border px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em]",
                      knowledge.reviewStatus === "confirmed" && "border-moss/40 text-moss",
                      knowledge.reviewStatus === "rejected" && "border-vermilion/40 text-vermilion",
                      knowledge.reviewStatus === "deferred" && "border-brass/40 text-brass",
                      knowledge.reviewStatus === "superseded" &&
                        "border-rule-strong text-ink-faint",
                      knowledge.reviewStatus === "unreviewed" && "border-rule-strong text-ink-soft",
                    )}
                  >
                    {REVIEW_LABELS[knowledge.reviewStatus]}
                  </span>
                  {knowledge.conflictIds.length > 0 ? (
                    <span className="border border-vermilion/40 bg-vermilion/[0.05] px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em] text-vermilion-deep">
                      Conflict
                    </span>
                  ) : null}
                </div>

                <p className="mt-2 whitespace-pre-line font-serif text-[1.02rem] leading-snug text-ink">
                  {knowledge.claim}
                </p>
                <p className="mt-1 text-meta leading-relaxed text-ink-faint">
                  Author-entered claim
                  {knowledge.evidence.length === 0
                    ? " · No evidence attached"
                    : ` · ${formatNumber(knowledge.evidence.length)} source passage${
                        knowledge.evidence.length === 1 ? "" : "s"
                      } attached`}
                </p>
                <KnowledgeMeta knowledge={knowledge} />

                {knowledge.conflictIds.length > 0 ? (
                  <div className="mt-3 border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-meta leading-relaxed text-vermilion-deep">
                    <p className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>
                        Conflicts with {formatNumber(knowledge.conflictIds.length)} other active
                        record{knowledge.conflictIds.length === 1 ? "" : "s"} for this character,
                        claim, frame, and timeline. Both stay visible; review each record yourself.
                      </span>
                    </p>
                    {conflictRecords.length > 0 ? (
                      <ul className="mt-2 space-y-1" aria-label="Conflicting records">
                        {conflictRecords.map((record) => {
                          const summary = `${KNOWLEDGE_STANCE_LABELS[record.stance]} · ${
                            KNOWLEDGE_ACCURACY_LABELS[record.accuracy]
                          } · ${REVIEW_LABELS[record.reviewStatus]}`;
                          return (
                            <li
                              key={record.id}
                              className="flex flex-wrap items-center justify-between gap-2 border-t border-vermilion/15 pt-1"
                            >
                              <span>{summary}</span>
                              <Button
                                size="sm"
                                variant="quiet"
                                onClick={() => focusCard(record.id)}
                                aria-label={`Go to conflicting record: ${summary}`}
                              >
                                Go to record
                              </Button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                  </div>
                ) : null}

                <div className="mt-3 flex flex-wrap items-center gap-1">
                  <Button
                    ref={(node) => {
                      editRefs.current[knowledge.id] = node;
                    }}
                    size="sm"
                    variant="ghost"
                    onClick={() => setDialogTarget({ knowledge })}
                    disabled={review.isPending || archive.isPending || terminal}
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      review.mutate({ knowledgeId: knowledge.id, status: "confirmed" })
                    }
                    disabled={
                      review.isPending || terminal || knowledge.reviewStatus === "confirmed"
                    }
                  >
                    <Check className="h-3 w-3" aria-hidden="true" />
                    Confirm
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => review.mutate({ knowledgeId: knowledge.id, status: "rejected" })}
                    disabled={review.isPending || terminal || knowledge.reviewStatus === "rejected"}
                  >
                    <XCircle className="h-3 w-3" aria-hidden="true" />
                    Reject
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => review.mutate({ knowledgeId: knowledge.id, status: "deferred" })}
                    disabled={review.isPending || terminal || knowledge.reviewStatus === "deferred"}
                  >
                    <Clock3 className="h-3 w-3" aria-hidden="true" />
                    Defer
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setSupersedeTarget(knowledge)}
                    disabled={review.isPending || terminal}
                  >
                    <Ban className="h-3 w-3" aria-hidden="true" />
                    Supersede
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setArchiveTarget(knowledge)}
                    disabled={archive.isPending}
                  >
                    <Archive className="h-3 w-3" aria-hidden="true" />
                    Archive
                  </Button>
                </div>

                {terminal ? (
                  <p className="mt-2 text-meta leading-relaxed text-ink-faint">
                    This knowledge record is kept as history. It cannot be edited, reviewed, or
                    given new evidence.
                  </p>
                ) : null}

                <div className="mt-3 border-t border-rule/70 pt-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="eyebrow text-ink-faint">
                        Matching reader reveals · {formatNumber(knowledge.matchingReveals.length)}
                      </p>
                    </div>
                  </div>
                  {knowledge.matchingReveals.length === 0 ? (
                    <p className="mt-2 text-meta text-ink-soft">No matching reader reveal.</p>
                  ) : (
                    <ul className="mt-2 space-y-3">
                      {knowledge.matchingReveals.map((reveal) => (
                        <MatchingRevealRow
                          key={reveal.id}
                          reveal={reveal}
                          onOpenSource={onOpenSource}
                        />
                      ))}
                    </ul>
                  )}
                </div>

                <div className="mt-3 border-t border-rule/70 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="eyebrow text-ink-faint">
                      Evidence · {formatNumber(knowledge.evidence.length)}
                    </p>
                    {!terminal ? (
                      <Button
                        size="sm"
                        variant="quiet"
                        onClick={() => setEvidenceTarget(knowledge)}
                      >
                        <Link2 className="h-3 w-3" aria-hidden="true" />
                        Attach
                      </Button>
                    ) : null}
                  </div>
                  {knowledge.evidence.length === 0 ? (
                    <p className="mt-2 text-meta text-ink-faint">
                      No source passage attached. The claim stands without evidence.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-3">
                      {knowledge.evidence.map((evidence) => (
                        <EvidenceCard
                          key={evidence.id}
                          evidence={evidence}
                          removable={!terminal}
                          onRemove={() => removeEvidence(knowledge.id, evidence.id)}
                          onOpenSource={onOpenSource}
                        />
                      ))}
                    </ul>
                  )}
                </div>

                <Dialog
                  open={supersedeTarget?.id === knowledge.id}
                  onOpenChange={(next) => {
                    if (!next) setSupersedeTarget(null);
                  }}
                >
                  <DialogContent
                    aria-describedby={`supersede-knowledge-description-${knowledge.id}`}
                    onCloseAutoFocus={(event) => {
                      event.preventDefault();
                      editRefs.current[knowledge.id]?.focus();
                    }}
                  >
                    <DialogHeader>
                      <p className="eyebrow text-vermilion">Terminal review</p>
                      <DialogTitle>Supersede this knowledge record?</DialogTitle>
                      <DialogDescription id={`supersede-knowledge-description-${knowledge.id}`}>
                        A superseded knowledge record stays in the project as history. It cannot be
                        edited, reviewed, or given new evidence again.
                      </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="mt-6">
                      <Button
                        variant="ghost"
                        onClick={() => setSupersedeTarget(null)}
                        disabled={review.isPending}
                      >
                        Cancel
                      </Button>
                      <Button
                        onClick={() => {
                          setSupersedeTarget(null);
                          review.mutate({
                            knowledgeId: knowledge.id,
                            status: "superseded",
                          });
                        }}
                        disabled={review.isPending}
                      >
                        Supersede record
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>

                <Dialog
                  open={archiveTarget?.id === knowledge.id}
                  onOpenChange={(next) => {
                    if (!next) setArchiveTarget(null);
                  }}
                >
                  <DialogContent
                    aria-describedby={`archive-knowledge-description-${knowledge.id}`}
                    onCloseAutoFocus={(event) => {
                      event.preventDefault();
                      editRefs.current[knowledge.id]?.focus();
                    }}
                  >
                    <DialogHeader>
                      <p className="eyebrow text-vermilion">Keep the history</p>
                      <DialogTitle>Archive this knowledge record?</DialogTitle>
                      <DialogDescription id={`archive-knowledge-description-${knowledge.id}`}>
                        It leaves the active list. Its evidence, review history, and reveal matches
                        stay in the project record.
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
                      <Button
                        onClick={() => archive.mutate(knowledge.id)}
                        disabled={archive.isPending}
                      >
                        {archive.isPending ? "Archiving…" : "Archive record"}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </li>
            );
          })}
        </ul>
      )}

      {dialogTarget ? (
        <CharacterKnowledgeDialog
          key={dialogTarget.knowledge?.id ?? `new-knowledge-${entity.id}`}
          open
          onOpenChange={(next) => {
            if (!next) closeDialog();
          }}
          entity={entity}
          knowledge={dialogTarget.knowledge}
          onSaved={async () => {
            const knowledge = dialogTarget.knowledge;
            await refresh();
            setDialogTarget(null);
            focusTrigger(knowledge);
          }}
        />
      ) : null}

      {evidenceTarget ? (
        <EvidenceDialog
          key={`knowledge-evidence-${evidenceTarget.id}`}
          open
          onOpenChange={(next) => {
            if (!next) {
              setEvidenceTarget(null);
              window.setTimeout(() => editRefs.current[evidenceTarget.id]?.focus(), 0);
            }
          }}
          subjectLabel={`${entity.name}'s knowledge record`}
          documents={documents}
          onLink={(input) =>
            command("link_character_knowledge_evidence", {
              input: { knowledgeId: evidenceTarget.id, ...input },
            })
          }
          onSaved={async () => {
            await refresh();
            setEvidenceTarget(null);
          }}
        />
      ) : null}
    </section>
  );
}

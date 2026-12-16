import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import type {
  CharacterKnowledge,
  CharacterKnowledgeAccuracy,
  CharacterKnowledgeStance,
  DocumentSummary,
  EntitySummary,
  ReaderReveal,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { submitOnModEnter } from "@/lib/keyboard";
import { modShortcut } from "@/lib/shortcuts";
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
import {
  KNOWLEDGE_ACCURACIES,
  KNOWLEDGE_ACCURACY_LABELS,
  KNOWLEDGE_STANCES,
  KNOWLEDGE_STANCE_LABELS,
} from "@/features/workspace/knowledge-model";

const fieldClass =
  "mt-2 w-full border border-rule bg-paper-raised px-3 py-2 font-serif text-sm leading-relaxed text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion";

export function CharacterKnowledgeDialog({
  open,
  onOpenChange,
  entity,
  knowledge,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entity: EntitySummary;
  knowledge?: CharacterKnowledge | null;
  onSaved: () => Promise<void>;
}) {
  const [claim, setClaim] = useState(knowledge?.claim ?? "");
  const [stance, setStance] = useState<CharacterKnowledgeStance>(knowledge?.stance ?? "knows");
  const [accuracy, setAccuracy] = useState<CharacterKnowledgeAccuracy>(
    knowledge?.accuracy ?? "unknown",
  );
  const [frameId, setFrameId] = useState(knowledge?.frameId ?? "");
  const [timelineId, setTimelineId] = useState(knowledge?.timelineId ?? "");
  const [eventId, setEventId] = useState(knowledge?.eventId ?? "");
  const [timeLabel, setTimeLabel] = useState(knowledge?.timeLabel ?? "");
  const [validFrom, setValidFrom] = useState(knowledge?.validFrom ?? "");
  const [validTo, setValidTo] = useState(knowledge?.validTo ?? "");
  const [error, setError] = useState<string | null>(null);

  const structure = useQuery({
    queryKey: queryKeys.narrativeStructure,
    queryFn: () => command("get_narrative_structure"),
    enabled: open,
    staleTime: 0,
  });
  const events = useQuery({
    queryKey: queryKeys.events,
    queryFn: () => command("list_events"),
    enabled: open,
    staleTime: 0,
  });

  const loadingStructure = structure.isPending || structure.isFetching;
  const loadingEvents = events.isPending || events.isFetching;
  const structureReady = Boolean(structure.data) && !loadingStructure && !structure.isError;
  const eventsReady = Boolean(events.data) && !loadingEvents && !events.isError;
  const frames = (structure.data?.frames ?? []).filter((frame) => !frame.archivedAt);
  const timelines = (structure.data?.timelines ?? []).filter((timeline) => !timeline.archivedAt);
  const availableEvents = (events.data ?? []).filter((event) => !event.archivedAt);
  const activeFrameId = frameId || structure.data?.defaultFrameId || "";
  const missingCurrentFrame = Boolean(
    structureReady &&
    knowledge &&
    knowledge.frameId === activeFrameId &&
    !frames.some((f) => f.id === knowledge.frameId),
  );
  const missingCurrentTimeline = Boolean(
    structureReady &&
    knowledge?.timelineId &&
    timelineId === knowledge.timelineId &&
    !timelines.some((timeline) => timeline.id === knowledge.timelineId),
  );
  const missingCurrentEvent = Boolean(
    eventsReady &&
    knowledge?.eventId &&
    eventId === knowledge.eventId &&
    !availableEvents.some((event) => event.id === knowledge.eventId),
  );

  const save = useMutation({
    mutationFn: () =>
      command("save_character_knowledge", {
        input: {
          knowledgeId: knowledge?.id ?? null,
          entityId: entity.id,
          claim: claim.trim(),
          stance,
          accuracy,
          frameId: activeFrameId,
          timelineId: timelineId || null,
          eventId: eventId || null,
          timeLabel: timeLabel.trim() || null,
          validFrom: validFrom.trim() || null,
          validTo: validTo.trim() || null,
        },
      }),
    onSuccess: async () => {
      await onSaved();
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const canSubmit =
    Boolean(claim.trim()) &&
    Boolean(activeFrameId) &&
    structureReady &&
    !missingCurrentFrame &&
    !missingCurrentTimeline &&
    !missingCurrentEvent &&
    (eventId === "" || eventsReady) &&
    !save.isPending;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setError(null);
    save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] max-w-2xl flex-col overflow-hidden"
        aria-describedby="character-knowledge-dialog-description"
      >
        <DialogHeader className="shrink-0">
          <p className="eyebrow text-vermilion">Knowledge and belief</p>
          <DialogTitle>
            {knowledge ? "Edit knowledge record." : "Add character knowledge."}
          </DialogTitle>
          <DialogDescription id="character-knowledge-dialog-description">
            State what {entity.name} knows, believes, suspects, misunderstands, or conceals at a
            story point. You record the claim directly; nothing is inferred or propagated.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={submit}
          onKeyDown={submitOnModEnter}
          className="mt-6 flex min-h-0 flex-1 flex-col"
        >
          <div className="scroll-thin min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
            <fieldset className="space-y-3">
              <legend className="eyebrow text-ink-faint">Claim, stance, and accuracy</legend>
              <div>
                <label htmlFor="knowledge-claim" className="eyebrow block text-ink-faint">
                  Claim
                </label>
                <textarea
                  id="knowledge-claim"
                  autoFocus
                  value={claim}
                  onChange={(event) => setClaim(event.target.value)}
                  className={`${fieldClass} min-h-24 resize-y`}
                  placeholder="Mara knows the harbour gate is watched at night."
                  maxLength={4000}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="knowledge-stance" className="eyebrow block text-ink-faint">
                    Stance
                  </label>
                  <select
                    id="knowledge-stance"
                    value={stance}
                    onChange={(event) => setStance(event.target.value as CharacterKnowledgeStance)}
                    className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
                  >
                    {KNOWLEDGE_STANCES.map((value) => (
                      <option key={value} value={value}>
                        {KNOWLEDGE_STANCE_LABELS[value]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="knowledge-accuracy" className="eyebrow block text-ink-faint">
                    Accuracy
                  </label>
                  <select
                    id="knowledge-accuracy"
                    value={accuracy}
                    onChange={(event) =>
                      setAccuracy(event.target.value as CharacterKnowledgeAccuracy)
                    }
                    className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
                  >
                    {KNOWLEDGE_ACCURACIES.map((value) => (
                      <option key={value} value={value}>
                        {KNOWLEDGE_ACCURACY_LABELS[value]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-meta leading-relaxed text-ink-faint">
                Accuracy means whether the claim is true in the story, not whether {entity.name} is
                right to believe it.
              </p>
            </fieldset>

            <fieldset className="space-y-3">
              <legend className="eyebrow text-ink-faint">Story context</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="knowledge-frame" className="eyebrow block text-ink-faint">
                    Frame
                  </label>
                  <select
                    id="knowledge-frame"
                    value={activeFrameId}
                    onChange={(event) => setFrameId(event.target.value)}
                    disabled={!structureReady || !frames.length}
                    className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink disabled:opacity-60"
                  >
                    {missingCurrentFrame && knowledge ? (
                      <option value={knowledge.frameId}>{knowledge.frameLabel} (archived)</option>
                    ) : null}
                    {frames.map((frame) => (
                      <option key={frame.id} value={frame.id}>
                        {frame.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="knowledge-timeline" className="eyebrow block text-ink-faint">
                    Timeline
                  </label>
                  <select
                    id="knowledge-timeline"
                    value={timelineId}
                    onChange={(event) => setTimelineId(event.target.value)}
                    disabled={!structureReady}
                    className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink disabled:opacity-60"
                  >
                    <option value="">No timeline</option>
                    {knowledge?.timelineId &&
                    timelineId === knowledge.timelineId &&
                    !timelines.some((timeline) => timeline.id === knowledge.timelineId) ? (
                      <option value={knowledge.timelineId}>
                        {knowledge.timelineLabel ?? "Current timeline"}
                        {structureReady ? " (archived)" : ""}
                      </option>
                    ) : null}
                    {timelines.map((timeline) => (
                      <option key={timeline.id} value={timeline.id}>
                        {timeline.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="knowledge-event" className="eyebrow block text-ink-faint">
                  Related event
                </label>
                <select
                  id="knowledge-event"
                  value={eventId}
                  onChange={(event) => setEventId(event.target.value)}
                  disabled={loadingEvents || events.isError}
                  className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink disabled:opacity-60"
                >
                  <option value="">No event</option>
                  {knowledge?.eventId &&
                  eventId === knowledge.eventId &&
                  !availableEvents.some((event) => event.id === knowledge.eventId) ? (
                    <option value={knowledge.eventId}>
                      {knowledge.eventTitle ?? "Current event"}
                      {eventsReady ? " (archived)" : ""}
                    </option>
                  ) : null}
                  {availableEvents.map((event) => (
                    <option key={event.id} value={event.id}>
                      {event.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="knowledge-time" className="eyebrow block text-ink-faint">
                    Time label
                  </label>
                  <Input
                    id="knowledge-time"
                    value={timeLabel}
                    onChange={(event) => setTimeLabel(event.target.value)}
                    className="mt-2 h-10 text-sm"
                    placeholder="Before the siege"
                    maxLength={200}
                  />
                </div>
                <div>
                  <label htmlFor="knowledge-valid-from" className="eyebrow block text-ink-faint">
                    Valid from
                  </label>
                  <Input
                    id="knowledge-valid-from"
                    value={validFrom}
                    onChange={(event) => setValidFrom(event.target.value)}
                    className="mt-2 h-10 text-sm"
                    placeholder="YYYY-MM-DD or label"
                    maxLength={200}
                  />
                </div>
                <div>
                  <label htmlFor="knowledge-valid-to" className="eyebrow block text-ink-faint">
                    Valid to
                  </label>
                  <Input
                    id="knowledge-valid-to"
                    value={validTo}
                    onChange={(event) => setValidTo(event.target.value)}
                    className="mt-2 h-10 text-sm"
                    placeholder="Optional end"
                    maxLength={200}
                  />
                </div>
              </div>
            </fieldset>

            {loadingStructure || loadingEvents ? (
              <p className="flex items-center gap-2 text-sm text-ink-soft">
                <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
                Reading story context…
              </p>
            ) : structure.isError ? (
              <p className="text-sm text-vermilion" role="alert">
                {errorMessage(structure.error)}
              </p>
            ) : events.isError ? (
              <p className="text-sm text-vermilion" role="alert">
                {errorMessage(events.error)}
              </p>
            ) : null}
            {error ? (
              <p
                className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep"
                role="alert"
              >
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter className="mt-6 shrink-0 border-t border-rule pt-4">
            <p className="mr-auto self-center text-[0.72rem] text-ink-faint">
              {modShortcut("Enter")} to save
            </p>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {save.isPending ? "Saving…" : knowledge ? "Save knowledge" : "Add knowledge"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ReaderRevealDialog({
  open,
  onOpenChange,
  reveal,
  documents,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reveal?: ReaderReveal | null;
  documents: DocumentSummary[];
  onSaved: () => Promise<void>;
}) {
  const [claim, setClaim] = useState(reveal?.claim ?? "");
  const [documentId, setDocumentId] = useState(reveal?.documentId ?? documents[0]?.id ?? "");
  const [blockIndex, setBlockIndex] = useState<number | null>(
    reveal && revealIsCurrentReveal(reveal) ? reveal.blockIndex : null,
  );
  const [error, setError] = useState<string | null>(null);

  const blocks = useQuery({
    queryKey: queryKeys.committedBlocks(documentId, "current"),
    queryFn: () => command("list_committed_blocks", { documentId, revisionId: null }),
    enabled: open && Boolean(documentId),
    staleTime: 0,
  });

  const activeBlockIndex = blockIndex;
  const selectedBlock = blocks.data?.blocks.find((block) => block.blockIndex === activeBlockIndex);
  const documentOptions = [...documents];
  if (reveal && !documentOptions.some((document) => document.id === reveal.documentId)) {
    documentOptions.unshift({
      id: reveal.documentId,
      title: `${reveal.documentTitle} (inactive)`,
    } as DocumentSummary);
  }

  const save = useMutation({
    mutationFn: () => {
      if (!claim.trim()) {
        throw new Error("Enter a claim before saving.");
      }
      if (activeBlockIndex === null) {
        throw new Error("Choose a committed source block first.");
      }
      if (!blocks.data) {
        throw new Error("Choose a committed revision first.");
      }
      return command("save_reader_reveal", {
        input: {
          revealId: reveal?.id ?? null,
          claim: claim.trim(),
          documentId,
          revisionId: blocks.data.revisionId,
          blockIndex: activeBlockIndex,
          charStart: null,
          charEnd: null,
        },
      });
    },
    onSuccess: async () => {
      await onSaved();
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const loadingBlocks = blocks.isPending || blocks.isFetching;
  const canSubmit =
    Boolean(claim.trim()) &&
    Boolean(selectedBlock) &&
    Boolean(blocks.data) &&
    !loadingBlocks &&
    !save.isPending;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setError(null);
    save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] max-w-2xl flex-col overflow-hidden"
        aria-describedby="reader-reveal-dialog-description"
      >
        <DialogHeader className="shrink-0">
          <p className="eyebrow text-vermilion">Reader reveal</p>
          <DialogTitle>{reveal ? "Edit reader reveal." : "Add a reader reveal."}</DialogTitle>
          <DialogDescription id="reader-reveal-dialog-description">
            Record a claim the reader has been shown and anchor it to a committed source block. A
            reveal never moves on its own when the chapter changes.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={submit}
          onKeyDown={submitOnModEnter}
          className="mt-6 flex min-h-0 flex-1 flex-col"
        >
          <div className="scroll-thin min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            <div>
              <label htmlFor="reader-reveal-claim" className="eyebrow block text-ink-faint">
                Claim
              </label>
              <textarea
                id="reader-reveal-claim"
                autoFocus
                value={claim}
                onChange={(event) => setClaim(event.target.value)}
                className={`${fieldClass} min-h-24 resize-y`}
                placeholder="The reader learns that the harbour gate is watched at night."
                maxLength={4000}
              />
            </div>
            <div>
              <label htmlFor="reader-reveal-document" className="eyebrow block text-ink-faint">
                Document
              </label>
              <select
                id="reader-reveal-document"
                value={documentId}
                onChange={(event) => {
                  setDocumentId(event.target.value);
                  setBlockIndex(null);
                }}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                {documentOptions.map((document) => (
                  <option key={document.id} value={document.id}>
                    {document.title}
                  </option>
                ))}
              </select>
            </div>

            {documentOptions.length === 0 ? (
              <p className="text-sm text-ink-soft">
                This project has no active document to anchor. Create a chapter first.
              </p>
            ) : blocks.isError ? (
              <p className="text-sm text-vermilion" role="alert">
                {errorMessage(blocks.error)}
              </p>
            ) : loadingBlocks ? (
              <div className="flex items-center gap-2 text-sm text-ink-soft">
                <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
                Reading committed blocks…
              </div>
            ) : blocks.data.blocks.length === 0 ? (
              <p className="text-sm text-ink-soft">
                This revision has no text blocks to anchor. Save a revision with text first.
              </p>
            ) : (
              <div>
                <label htmlFor="reader-reveal-block" className="eyebrow block text-ink-faint">
                  Committed block
                </label>
                <select
                  id="reader-reveal-block"
                  value={activeBlockIndex ?? ""}
                  onChange={(event) => setBlockIndex(Number(event.target.value))}
                  className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
                >
                  {activeBlockIndex === null ? (
                    <option value="" disabled>
                      Choose a committed block
                    </option>
                  ) : null}
                  {blocks.data.blocks.map((block) => (
                    <option key={block.blockId} value={block.blockIndex}>
                      {block.blockId} · {block.text.slice(0, 80)}
                      {block.text.length > 80 ? "…" : ""}
                    </option>
                  ))}
                </select>
                <div className="mt-3 border-l-2 border-rule-strong pl-3">
                  <p className="font-serif text-sm leading-relaxed text-ink-soft">
                    {selectedBlock
                      ? `“${selectedBlock.text}”`
                      : "Choose a committed block to preview the exact excerpt."}
                  </p>
                  <p className="mt-1 font-mono text-micro uppercase tracking-[0.09em] text-ink-faint">
                    {selectedBlock
                      ? `Revision ${blocks.data.revisionNumber} · ${selectedBlock.blockId}`
                      : "No committed block selected"}
                  </p>
                </div>
                {reveal && !revealIsCurrentReveal(reveal) ? (
                  <p className="mt-2 text-meta leading-relaxed text-brass-deep">
                    This reveal is stale. Choose a current committed block explicitly to re-anchor
                    it, or cancel to keep the saved excerpt where it is.
                  </p>
                ) : null}
              </div>
            )}

            {error ? (
              <p
                className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep"
                role="alert"
              >
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter className="mt-6 shrink-0 border-t border-rule pt-4">
            <p className="mr-auto self-center text-[0.72rem] text-ink-faint">
              {modShortcut("Enter")} to save
            </p>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {save.isPending ? "Saving…" : reveal ? "Save reveal" : "Add reveal"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function revealIsCurrentReveal(
  reveal: Pick<ReaderReveal, "status" | "isCurrentRevision">,
): boolean {
  return reveal.status === "current" && reveal.isCurrentRevision;
}

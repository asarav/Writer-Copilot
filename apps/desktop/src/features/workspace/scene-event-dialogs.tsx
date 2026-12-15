import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import type {
  CommittedBlocks,
  CreateEventInput,
  CreateSceneInput,
  DocumentSummary,
  EntitySummary,
  NarrativeEvent,
  NarrativeFrame,
  NarrativeTimeline,
  Scene,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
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
import { DialogError, LoadingLine, OrderFields } from "@/features/workspace/scene-event-shared";
import {
  fromOrderState,
  toOrderState,
  type OrderState,
} from "@/features/workspace/scene-event-model";

export function SceneDialog({
  open,
  onOpenChange,
  scene,
  documents,
  frames,
  timelines,
  entities,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scene?: Scene;
  documents: DocumentSummary[];
  frames: NarrativeFrame[];
  timelines: NarrativeTimeline[];
  entities: EntitySummary[];
  onSaved: (scene: Scene) => Promise<void>;
}) {
  const [title, setTitle] = useState(scene?.title ?? "");
  const [summary, setSummary] = useState(scene?.summary ?? "");
  const [documentId, setDocumentId] = useState(scene?.documentId ?? documents[0]?.id ?? "");
  const [anchorRevisionId, setAnchorRevisionId] = useState<string | null>(
    scene?.revisionId ?? null,
  );
  const [startBlock, setStartBlock] = useState<number | null>(scene?.startBlock ?? null);
  const [endBlock, setEndBlock] = useState<number | null>(scene?.endBlock ?? null);
  const [frameId, setFrameId] = useState(
    scene?.frameId ?? frames.find((frame) => frame.isDefault)?.id ?? "",
  );
  const [timelineId, setTimelineId] = useState(scene?.timelineId ?? "");
  const [locationEntityId, setLocationEntityId] = useState(
    scene?.location?.kind === "location" ? scene.location.id : "",
  );
  const [participantIds, setParticipantIds] = useState<string[]>(
    scene?.participants.map((participant) => participant.id) ?? [],
  );
  const [order, setOrder] = useState<OrderState>(toOrderState(scene?.order));
  const [error, setError] = useState<string | null>(null);

  const blocks = useQuery({
    queryKey: queryKeys.committedBlocks(documentId, anchorRevisionId ?? "current"),
    queryFn: () => command("list_committed_blocks", { documentId, revisionId: anchorRevisionId }),
    enabled: open && Boolean(documentId),
  });
  const locations = entities.filter((entity) => entity.kind === "location");
  const firstBlock = blocks.data?.blocks[0]?.blockIndex ?? null;
  const lastBlock = blocks.data?.blocks.at(-1)?.blockIndex ?? null;
  const effectiveStart = startBlock ?? firstBlock;
  const effectiveEnd = endBlock ?? lastBlock;
  const canSubmit = Boolean(
    title.trim() &&
    documentId &&
    frameId &&
    effectiveStart !== null &&
    effectiveEnd !== null &&
    effectiveEnd >= effectiveStart,
  );

  const save = useMutation({
    mutationFn: async () => {
      if (!blocks.data || effectiveStart === null || effectiveEnd === null) {
        throw new Error("Choose committed blocks for this scene.");
      }
      const payload = {
        documentId,
        revisionId: blocks.data.revisionId,
        startBlock: effectiveStart,
        endBlock: effectiveEnd,
        title: title.trim(),
        summary: summary.trim() || null,
        frameId,
        timelineId: timelineId || null,
        locationEntityId: locationEntityId || null,
        order: fromOrderState(order),
      };
      const saved = scene
        ? await command("update_scene", { input: { sceneId: scene.id, ...payload } })
        : await command("create_scene", { input: payload as CreateSceneInput });
      const previous = new Set(scene?.participants.map((participant) => participant.id) ?? []);
      const next = new Set(participantIds);
      for (const entityId of previous) {
        if (!next.has(entityId)) {
          await command("unlink_scene_participant", { sceneId: saved.id, entityId });
        }
      }
      for (const entityId of next) {
        if (!previous.has(entityId)) {
          await command("link_scene_participant", { input: { sceneId: saved.id, entityId } });
        }
      }
      return saved;
    },
    onSuccess: async (saved) => {
      await onSaved(saved);
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit || save.isPending) return;
    setError(null);
    save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent
        className="scroll-thin max-h-[calc(100vh-2rem)] max-w-2xl overflow-y-auto"
        aria-describedby="scene-dialog-description"
      >
        <DialogHeader>
          <p className="eyebrow text-vermilion">Scene</p>
          <DialogTitle>{scene ? "Edit scene." : "Mark a new scene."}</DialogTitle>
          <DialogDescription id="scene-dialog-description">
            A scene points at a committed block range in one document. A newer revision makes the
            anchor stale; it does not move by itself.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="scene-title" className="eyebrow block text-ink">
              Title
            </label>
            <Input
              id="scene-title"
              autoFocus
              value={title}
              onChange={(input) => setTitle(input.target.value)}
              maxLength={200}
              className="mt-1 font-serif text-xl"
            />
          </div>
          <div>
            <label htmlFor="scene-summary" className="eyebrow block text-ink">
              Summary
            </label>
            <textarea
              id="scene-summary"
              value={summary}
              onChange={(input) => setSummary(input.target.value)}
              rows={3}
              maxLength={4000}
              className="mt-2 w-full resize-y border border-rule bg-paper-raised px-3 py-2 text-sm leading-relaxed text-ink outline-none focus:border-vermilion"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="scene-document" className="eyebrow block text-ink">
                Document
              </label>
              <select
                id="scene-document"
                value={documentId}
                onChange={(input) => {
                  setDocumentId(input.target.value);
                  setAnchorRevisionId(null);
                  setStartBlock(null);
                  setEndBlock(null);
                }}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                {documents.map((document) => (
                  <option key={document.id} value={document.id}>
                    {document.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="scene-location" className="eyebrow block text-ink">
                Location
              </label>
              <select
                id="scene-location"
                value={locationEntityId}
                onChange={(input) => setLocationEntityId(input.target.value)}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                <option value="">No location</option>
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="border border-rule/70 bg-paper-deep/20 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="eyebrow text-ink">Committed source</p>
              {scene && anchorRevisionId === scene.revisionId ? (
                <Button
                  type="button"
                  size="sm"
                  variant="quiet"
                  onClick={() => {
                    setAnchorRevisionId(null);
                    setStartBlock(null);
                    setEndBlock(null);
                  }}
                >
                  Use latest revision
                </Button>
              ) : null}
            </div>
            {blocks.isPending ? (
              <LoadingLine label="Reading committed blocks…" />
            ) : blocks.isError ? (
              <p className="mt-2 text-sm text-vermilion" role="alert">
                {errorMessage(blocks.error)}
              </p>
            ) : blocks.data.blocks.length === 0 ? (
              <p className="mt-2 text-sm text-ink">This revision has no text blocks to anchor.</p>
            ) : (
              <>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="scene-start-block" className="eyebrow block text-ink">
                      Start block
                    </label>
                    <select
                      id="scene-start-block"
                      value={effectiveStart ?? ""}
                      onChange={(input) => setStartBlock(Number(input.target.value))}
                      className="mt-1 h-9 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
                    >
                      {blocks.data.blocks.map((block) => (
                        <option key={block.blockId} value={block.blockIndex}>
                          {block.blockId} · {block.text.slice(0, 52)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="scene-end-block" className="eyebrow block text-ink">
                      End block
                    </label>
                    <select
                      id="scene-end-block"
                      value={effectiveEnd ?? ""}
                      onChange={(input) => setEndBlock(Number(input.target.value))}
                      className="mt-1 h-9 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
                    >
                      {blocks.data.blocks.map((block) => (
                        <option key={block.blockId} value={block.blockIndex}>
                          {block.blockId} · {block.text.slice(0, 52)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className="mt-2 font-mono text-micro uppercase tracking-[0.09em] text-ink">
                  Pinned to revision {blocks.data.revisionId.slice(0, 8)}
                  {scene && anchorRevisionId === scene.revisionId ? " · saved revision" : ""}
                </p>
              </>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="scene-frame" className="eyebrow block text-ink">
                Frame
              </label>
              <select
                id="scene-frame"
                value={frameId}
                onChange={(input) => setFrameId(input.target.value)}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                {frames.map((frame) => (
                  <option key={frame.id} value={frame.id}>
                    {frame.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="scene-timeline" className="eyebrow block text-ink">
                Timeline
              </label>
              <select
                id="scene-timeline"
                value={timelineId}
                onChange={(input) => setTimelineId(input.target.value)}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                <option value="">Unplaced</option>
                {timelines.map((timeline) => (
                  <option key={timeline.id} value={timeline.id}>
                    {timeline.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <OrderFields value={order} onChange={setOrder} prefix="scene" />

          <fieldset>
            <legend className="eyebrow text-ink">Participants</legend>
            {entities.length === 0 ? (
              <p className="mt-2 text-[0.75rem] text-ink">
                Add an entity from the Entities drawer first.
              </p>
            ) : (
              <div className="mt-2 grid max-h-32 gap-1 overflow-y-auto border border-rule/70 p-2 sm:grid-cols-2">
                {entities.map((entity) => (
                  <label
                    key={entity.id}
                    className="flex items-center gap-2 px-1 py-0.5 text-[0.76rem] text-ink"
                  >
                    <input
                      type="checkbox"
                      checked={participantIds.includes(entity.id)}
                      onChange={(input) =>
                        setParticipantIds((current) =>
                          input.target.checked
                            ? [...current, entity.id]
                            : current.filter((id) => id !== entity.id),
                        )
                      }
                      className="accent-vermilion"
                    />
                    {entity.name}
                  </label>
                ))}
              </div>
            )}
          </fieldset>

          {error ? <DialogError>{error}</DialogError> : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit || save.isPending}>
              {save.isPending ? "Saving…" : scene ? "Save scene" : "Add scene"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EventDialog({
  open,
  onOpenChange,
  event,
  scenes,
  frames,
  timelines,
  entities,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event?: NarrativeEvent;
  scenes: Scene[];
  frames: NarrativeFrame[];
  timelines: NarrativeTimeline[];
  entities: EntitySummary[];
  onSaved: (event: NarrativeEvent) => Promise<void>;
}) {
  const [title, setTitle] = useState(event?.title ?? "");
  const [summary, setSummary] = useState(event?.summary ?? "");
  const [frameId, setFrameId] = useState(
    event?.frameId ?? frames.find((frame) => frame.isDefault)?.id ?? "",
  );
  const [timelineId, setTimelineId] = useState(event?.timelineId ?? "");
  const [locationEntityId, setLocationEntityId] = useState(
    event?.location?.kind === "location" ? event.location.id : "",
  );
  const [timeLabel, setTimeLabel] = useState(event?.timeLabel ?? "");
  const [validFrom, setValidFrom] = useState(event?.validFrom ?? "");
  const [validTo, setValidTo] = useState(event?.validTo ?? "");
  const [sceneIds, setSceneIds] = useState<string[]>(event?.scenes.map((scene) => scene.id) ?? []);
  const [participantIds, setParticipantIds] = useState<string[]>(
    event?.participants.map((participant) => participant.id) ?? [],
  );
  const [order, setOrder] = useState<OrderState>(toOrderState(event?.order));
  const [error, setError] = useState<string | null>(null);
  const locations = entities.filter((entity) => entity.kind === "location");
  const canSubmit = Boolean(title.trim() && frameId);

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        title: title.trim(),
        summary: summary.trim() || null,
        frameId,
        timelineId: timelineId || null,
        locationEntityId: locationEntityId || null,
        timeLabel: timeLabel.trim() || null,
        validFrom: validFrom.trim() || null,
        validTo: validTo.trim() || null,
        order: fromOrderState(order),
      };
      const saved = event
        ? await command("update_event", { input: { eventId: event.id, ...payload } })
        : await command("create_event", { input: payload as CreateEventInput });
      await syncEventLinks(saved);
      return saved;
    },
    onSuccess: async (saved) => {
      await onSaved(saved);
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const syncEventLinks = async (saved: NarrativeEvent) => {
    const previousScenes = new Set(event?.scenes.map((scene) => scene.id) ?? []);
    const nextScenes = new Set(sceneIds);
    for (const sceneId of previousScenes) {
      if (!nextScenes.has(sceneId)) {
        await command("unlink_event_scene", { eventId: saved.id, sceneId });
      }
    }
    for (const sceneId of nextScenes) {
      if (!previousScenes.has(sceneId)) {
        await command("link_event_scene", { input: { eventId: saved.id, sceneId } });
      }
    }
    const previousParticipants = new Set(
      event?.participants.map((participant) => participant.id) ?? [],
    );
    const nextParticipants = new Set(participantIds);
    for (const entityId of previousParticipants) {
      if (!nextParticipants.has(entityId)) {
        await command("unlink_event_participant", { eventId: saved.id, entityId });
      }
    }
    for (const entityId of nextParticipants) {
      if (!previousParticipants.has(entityId)) {
        await command("link_event_participant", {
          input: { eventId: saved.id, entityId },
        });
      }
    }
  };

  const submit = (input: FormEvent) => {
    input.preventDefault();
    if (!canSubmit || save.isPending) return;
    setError(null);
    save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent
        className="scroll-thin max-h-[calc(100vh-2rem)] max-w-2xl overflow-y-auto"
        aria-describedby="event-dialog-description"
      >
        <DialogHeader>
          <p className="eyebrow text-vermilion">Event</p>
          <DialogTitle>{event ? "Edit event." : "Enter a new event."}</DialogTitle>
          <DialogDescription id="event-dialog-description">
            An event is a story unit that can stand alone or gather scenes, participants, and
            committed evidence. Time labels are free text.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="event-title" className="eyebrow block text-ink">
              Title
            </label>
            <Input
              id="event-title"
              autoFocus
              value={title}
              onChange={(input) => setTitle(input.target.value)}
              maxLength={200}
              className="mt-1 font-serif text-xl"
            />
          </div>
          <div>
            <label htmlFor="event-summary" className="eyebrow block text-ink">
              Summary
            </label>
            <textarea
              id="event-summary"
              value={summary}
              onChange={(input) => setSummary(input.target.value)}
              rows={3}
              maxLength={4000}
              className="mt-2 w-full resize-y border border-rule bg-paper-raised px-3 py-2 text-sm leading-relaxed text-ink outline-none focus:border-vermilion"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="event-frame" className="eyebrow block text-ink">
                Frame
              </label>
              <select
                id="event-frame"
                value={frameId}
                onChange={(input) => setFrameId(input.target.value)}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                {frames.map((frame) => (
                  <option key={frame.id} value={frame.id}>
                    {frame.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="event-timeline" className="eyebrow block text-ink">
                Timeline
              </label>
              <select
                id="event-timeline"
                value={timelineId}
                onChange={(input) => setTimelineId(input.target.value)}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                <option value="">Unplaced</option>
                {timelines.map((timeline) => (
                  <option key={timeline.id} value={timeline.id}>
                    {timeline.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="event-time-label" className="eyebrow block text-ink">
                Time label
              </label>
              <Input
                id="event-time-label"
                value={timeLabel}
                onChange={(input) => setTimeLabel(input.target.value)}
                placeholder="Dusk, three winters ago…"
                maxLength={200}
                className="mt-1"
              />
            </div>
            <div>
              <label htmlFor="event-valid-from" className="eyebrow block text-ink">
                Valid from
              </label>
              <Input
                id="event-valid-from"
                value={validFrom}
                onChange={(input) => setValidFrom(input.target.value)}
                maxLength={200}
                className="mt-1"
              />
            </div>
            <div>
              <label htmlFor="event-valid-to" className="eyebrow block text-ink">
                Valid to
              </label>
              <Input
                id="event-valid-to"
                value={validTo}
                onChange={(input) => setValidTo(input.target.value)}
                maxLength={200}
                className="mt-1"
              />
            </div>
          </div>

          <div>
            <label htmlFor="event-location" className="eyebrow block text-ink">
              Location
            </label>
            <select
              id="event-location"
              value={locationEntityId}
              onChange={(input) => setLocationEntityId(input.target.value)}
              className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
            >
              <option value="">No location</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </select>
          </div>

          <OrderFields value={order} onChange={setOrder} prefix="event" />

          <div className="grid gap-4 sm:grid-cols-2">
            <fieldset>
              <legend className="eyebrow text-ink">Scenes</legend>
              {scenes.length === 0 ? (
                <p className="mt-2 text-[0.75rem] text-ink">No scenes in this document.</p>
              ) : (
                <div className="mt-2 max-h-32 space-y-1 overflow-y-auto border border-rule/70 p-2">
                  {scenes.map((scene) => (
                    <label
                      key={scene.id}
                      className="flex items-center gap-2 px-1 py-0.5 text-[0.76rem] text-ink"
                    >
                      <input
                        type="checkbox"
                        checked={sceneIds.includes(scene.id)}
                        onChange={(input) =>
                          setSceneIds((current) =>
                            input.target.checked
                              ? [...current, scene.id]
                              : current.filter((id) => id !== scene.id),
                          )
                        }
                        className="accent-vermilion"
                      />
                      {scene.title}
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
            <fieldset>
              <legend className="eyebrow text-ink">Participants</legend>
              {entities.length === 0 ? (
                <p className="mt-2 text-[0.75rem] text-ink">No active entities.</p>
              ) : (
                <div className="mt-2 max-h-32 space-y-1 overflow-y-auto border border-rule/70 p-2">
                  {entities.map((entity) => (
                    <label
                      key={entity.id}
                      className="flex items-center gap-2 px-1 py-0.5 text-[0.76rem] text-ink"
                    >
                      <input
                        type="checkbox"
                        checked={participantIds.includes(entity.id)}
                        onChange={(input) =>
                          setParticipantIds((current) =>
                            input.target.checked
                              ? [...current, entity.id]
                              : current.filter((id) => id !== entity.id),
                          )
                        }
                        className="accent-vermilion"
                      />
                      {entity.name}
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          </div>

          {error ? <DialogError>{error}</DialogError> : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit || save.isPending}>
              {save.isPending ? "Saving…" : event ? "Save event" : "Add event"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EvidenceDialog({
  open,
  onOpenChange,
  documents,
  onLink,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documents: DocumentSummary[];
  onLink: (input: {
    documentId: string;
    revisionId: string;
    blockIndex: number;
    charStart: number | null;
    charEnd: number | null;
  }) => Promise<unknown>;
  onSaved: () => Promise<void>;
}) {
  const [documentId, setDocumentId] = useState(documents[0]?.id ?? "");
  const [blockIndex, setBlockIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const blocks = useQuery({
    queryKey: queryKeys.committedBlocks(documentId, "current"),
    queryFn: () => command("list_committed_blocks", { documentId, revisionId: null }),
    enabled: open && Boolean(documentId),
  });
  const activeBlockIndex = blockIndex ?? blocks.data?.blocks[0]?.blockIndex ?? null;
  const selectedBlock = blocks.data?.blocks.find((block) => block.blockIndex === activeBlockIndex);

  const save = useMutation({
    mutationFn: (data: CommittedBlocks) => {
      if (activeBlockIndex === null) throw new Error("Choose a source block first.");
      return onLink({
        documentId,
        revisionId: data.revisionId,
        blockIndex: activeBlockIndex,
        charStart: null,
        charEnd: null,
      });
    },
    onSuccess: async () => {
      toast.success("Evidence attached.", {
        description: "The anchor points at this committed revision.",
      });
      await onSaved();
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const submit = (input: FormEvent) => {
    input.preventDefault();
    if (!blocks.data || !selectedBlock || save.isPending) return;
    setError(null);
    save.mutate(blocks.data);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent
        className="scroll-thin max-h-[calc(100vh-2rem)] overflow-y-auto"
        aria-describedby="event-evidence-description"
      >
        <DialogHeader>
          <p className="eyebrow text-vermilion">Source passage</p>
          <DialogTitle>Attach evidence.</DialogTitle>
          <DialogDescription id="event-evidence-description">
            Add a committed source block to this event. Evidence points at a revision, not a draft.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="event-evidence-document" className="eyebrow block text-ink">
              Document
            </label>
            <select
              id="event-evidence-document"
              value={documentId}
              onChange={(input) => {
                setDocumentId(input.target.value);
                setBlockIndex(null);
              }}
              className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
            >
              {documents.map((document) => (
                <option key={document.id} value={document.id}>
                  {document.title}
                </option>
              ))}
            </select>
          </div>
          {documents.length === 0 ? (
            <p className="text-sm text-ink">
              This project has no active document to quote. Create a chapter first.
            </p>
          ) : blocks.isPending ? (
            <LoadingLine label="Reading committed blocks…" />
          ) : blocks.isError ? (
            <p className="text-sm text-vermilion" role="alert">
              {errorMessage(blocks.error)}
            </p>
          ) : blocks.data.blocks.length === 0 ? (
            <p className="text-sm text-ink">This revision has no text blocks to anchor.</p>
          ) : (
            <div>
              <label htmlFor="event-evidence-block" className="eyebrow block text-ink">
                Block
              </label>
              <select
                id="event-evidence-block"
                value={activeBlockIndex ?? ""}
                onChange={(input) => setBlockIndex(Number(input.target.value))}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                {blocks.data.blocks.map((block) => (
                  <option key={block.blockId} value={block.blockIndex}>
                    {block.blockId} · {block.text.slice(0, 80)}
                    {block.text.length > 80 ? "…" : ""}
                  </option>
                ))}
              </select>
              <div className="mt-3 border-l-2 border-rule-strong pl-3">
                <p className="font-serif text-sm leading-relaxed text-ink">
                  “{selectedBlock?.text ?? "Choose a block."}”
                </p>
                <p className="mt-1 font-mono text-micro uppercase tracking-[0.09em] text-ink">
                  Revision {blocks.data.revisionId.slice(0, 8)} · {selectedBlock?.blockId ?? "—"}
                </p>
              </div>
            </div>
          )}
          {error ? <DialogError>{error}</DialogError> : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={!blocks.data || !selectedBlock || save.isPending}>
              {save.isPending ? "Attaching…" : "Attach evidence"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

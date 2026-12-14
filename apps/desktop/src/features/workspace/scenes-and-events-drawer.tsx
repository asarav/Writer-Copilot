import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Archive,
  Check,
  Clock3,
  ExternalLink,
  Link2,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type {
  CommittedBlocks,
  CreateEventInput,
  CreateSceneInput,
  DocumentSummary,
  EntityEvidence,
  EntitySummary,
  FactReviewStatus,
  NarrativeEvent,
  NarrativeFrame,
  NarrativeOrder,
  NarrativeTimeline,
  Scene,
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

interface ScenesAndEventsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documents: DocumentSummary[];
  onOpenSource: (documentId: string, blockIndex: number, excerpt: string) => void;
}

const REVIEW_LABELS: Record<FactReviewStatus, string> = {
  unreviewed: "Unreviewed",
  confirmed: "Confirmed",
  rejected: "Rejected",
  deferred: "Deferred",
  superseded: "Superseded",
};

type View = "scenes" | "events";

export function ScenesAndEventsDrawer({
  open,
  onOpenChange,
  documents,
  onOpenSource,
}: ScenesAndEventsDrawerProps) {
  const queryClient = useQueryClient();
  const [view, setView] = useState<View>("scenes");
  const [documentFilter, setDocumentFilter] = useState(documents[0]?.id ?? "");
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [sceneDialog, setSceneDialog] = useState<{ scene?: Scene } | null>(null);
  const [eventDialog, setEventDialog] = useState<{ event?: NarrativeEvent } | null>(null);
  const [evidenceEvent, setEvidenceEvent] = useState<NarrativeEvent | null>(null);
  const [confirm, setConfirm] = useState<
    | { kind: "archive-scene"; scene: Scene }
    | { kind: "archive-event"; event: NarrativeEvent }
    | { kind: "supersede-scene"; scene: Scene }
    | { kind: "supersede-event"; event: NarrativeEvent }
    | null
  >(null);

  useEffect(() => {
    if (!open) return;
    void queryClient.invalidateQueries({ queryKey: ["scenes"] });
    void queryClient.invalidateQueries({ queryKey: ["events"] });
    void queryClient.invalidateQueries({ queryKey: queryKeys.narrativeStructure });
    void queryClient.invalidateQueries({ queryKey: ["entities"] });
  }, [open, queryClient]);

  const activeDocumentFilter = documents.some((document) => document.id === documentFilter)
    ? documentFilter
    : (documents[0]?.id ?? "");

  const scenes = useQuery({
    queryKey: queryKeys.scenes(activeDocumentFilter || null),
    queryFn: () => command("list_scenes", { documentId: activeDocumentFilter || null }),
    enabled: open && Boolean(activeDocumentFilter),
  });
  const events = useQuery({
    queryKey: queryKeys.events,
    queryFn: () => command("list_events"),
    enabled: open,
  });
  const structure = useQuery({
    queryKey: queryKeys.narrativeStructure,
    queryFn: () => command("get_narrative_structure"),
    enabled: open,
  });
  const entities = useQuery({
    queryKey: queryKeys.entities("", null),
    queryFn: () => command("list_entities", { filter: { query: null, kind: null } }),
    enabled: open,
  });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["scenes"] }),
      queryClient.invalidateQueries({ queryKey: ["events"] }),
    ]);
  };

  const activeSceneId = useMemo(() => {
    if (selectedSceneId && scenes.data?.some((scene) => scene.id === selectedSceneId)) {
      return selectedSceneId;
    }
    return scenes.data?.[0]?.id ?? null;
  }, [scenes.data, selectedSceneId]);
  const activeScene = scenes.data?.find((scene) => scene.id === activeSceneId) ?? null;

  const activeEventId = useMemo(() => {
    if (selectedEventId && events.data?.some((event) => event.id === selectedEventId)) {
      return selectedEventId;
    }
    return events.data?.[0]?.id ?? null;
  }, [events.data, selectedEventId]);
  const activeEvent = events.data?.find((event) => event.id === activeEventId) ?? null;

  const reviewScene = useMutation({
    mutationFn: (input: { sceneId: string; status: FactReviewStatus }) =>
      command("review_scene", { input: { ...input, note: null } }),
    onSuccess: refresh,
    onError: (error) =>
      toast.error("Could not change the scene review.", { description: errorMessage(error) }),
  });
  const reviewEvent = useMutation({
    mutationFn: (input: { eventId: string; status: FactReviewStatus }) =>
      command("review_event", { input: { ...input, note: null } }),
    onSuccess: refresh,
    onError: (error) =>
      toast.error("Could not change the event review.", { description: errorMessage(error) }),
  });
  const archiveScene = useMutation({
    mutationFn: (sceneId: string) => command("archive_scene", { sceneId }),
    onSuccess: async () => {
      setConfirm(null);
      setSelectedSceneId(null);
      await refresh();
      toast.success("Scene archived.", {
        description: "Its links and source anchor stay in the project record.",
      });
    },
    onError: (error) =>
      toast.error("Could not archive the scene.", { description: errorMessage(error) }),
  });
  const archiveEvent = useMutation({
    mutationFn: (eventId: string) => command("archive_event", { eventId }),
    onSuccess: async () => {
      setConfirm(null);
      setSelectedEventId(null);
      await refresh();
      toast.success("Event archived.", {
        description: "Its links and evidence stay in the project record.",
      });
    },
    onError: (error) =>
      toast.error("Could not archive the event.", { description: errorMessage(error) }),
  });
  const unlinkParticipant = useMutation({
    mutationFn: (input: {
      kind: "scene" | "event";
      id: string;
      entityId: string;
    }): Promise<unknown> =>
      input.kind === "scene"
        ? command("unlink_scene_participant", {
            sceneId: input.id,
            entityId: input.entityId,
          })
        : command("unlink_event_participant", {
            eventId: input.id,
            entityId: input.entityId,
          }),
    onSuccess: refresh,
    onError: (error) =>
      toast.error("Could not remove the participant.", { description: errorMessage(error) }),
  });
  const removeEventScene = useMutation({
    mutationFn: (input: { eventId: string; sceneId: string }) =>
      command("unlink_event_scene", input),
    onSuccess: refresh,
    onError: (error) =>
      toast.error("Could not remove the scene link.", { description: errorMessage(error) }),
  });
  const removeEventEvidence = useMutation({
    mutationFn: (input: { eventId: string; evidenceId: string }) =>
      command("unlink_event_evidence", input),
    onSuccess: refresh,
    onError: (error) =>
      toast.error("Could not remove the evidence.", { description: errorMessage(error) }),
  });

  const documentsById = new Map(documents.map((document) => [document.id, document]));

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className="left-auto right-0 top-0 flex h-full w-full max-w-[52rem] translate-x-0 translate-y-0 flex-col border-y-0 border-r-0 border-l border-rule p-0 data-[state=open]:animate-[drawer-in_260ms_var(--ease-soft)]"
          aria-describedby="scenes-events-description"
        >
          <DialogHeader className="shrink-0 border-b border-rule px-6 py-5">
            <p className="eyebrow text-vermilion">Narrative record</p>
            <DialogTitle className="mt-1 text-[1.9rem]">Scenes &amp; events</DialogTitle>
            <DialogDescription id="scenes-events-description">
              Enter the units of story yourself. Scenes point at committed manuscript blocks; events
              can stand alone or gather scenes, people, and evidence.
            </DialogDescription>
          </DialogHeader>

          <div
            className="flex shrink-0 items-center gap-1 border-b border-rule px-4 py-2"
            role="tablist"
            aria-label="Scenes and events views"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "scenes"}
              onClick={() => setView("scenes")}
              className={cn(
                "border-b-2 px-3 py-2 font-sans text-sm transition-colors focus-visible:outline-vermilion",
                view === "scenes"
                  ? "border-vermilion text-ink"
                  : "border-transparent text-ink hover:text-ink",
              )}
            >
              Scenes
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "events"}
              onClick={() => setView("events")}
              className={cn(
                "border-b-2 px-3 py-2 font-sans text-sm transition-colors focus-visible:outline-vermilion",
                view === "events"
                  ? "border-vermilion text-ink"
                  : "border-transparent text-ink hover:text-ink",
              )}
            >
              Events
            </button>
            <span className="ml-auto font-mono text-[0.56rem] uppercase tracking-[0.12em] text-ink">
              {view === "scenes"
                ? `${scenes.data?.length ?? 0} scene${scenes.data?.length === 1 ? "" : "s"}`
                : `${events.data?.length ?? 0} event${events.data?.length === 1 ? "" : "s"}`}
            </span>
          </div>

          {view === "scenes" ? (
            <div className="flex min-h-0 flex-1 flex-col md:flex-row">
              <aside
                className="flex w-full shrink-0 flex-col border-b border-rule md:w-[19rem] md:border-b-0 md:border-r"
                aria-label="Scene list"
              >
                <div className="space-y-3 border-b border-rule px-4 py-4">
                  <label htmlFor="scene-document-filter" className="sr-only">
                    Filter scenes by document
                  </label>
                  <select
                    id="scene-document-filter"
                    value={activeDocumentFilter}
                    onChange={(event) => {
                      setDocumentFilter(event.target.value);
                      setSelectedSceneId(null);
                    }}
                    className="h-9 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
                  >
                    {documents.length === 0 ? <option value="">No documents</option> : null}
                    {documents.map((document) => (
                      <option key={document.id} value={document.id}>
                        {document.title}
                      </option>
                    ))}
                  </select>
                  <Button
                    className="w-full"
                    size="sm"
                    onClick={() => setSceneDialog({})}
                    disabled={documents.length === 0}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    New scene
                  </Button>
                </div>
                <div className="scroll-thin min-h-[9rem] flex-1 overflow-y-auto">
                  {scenes.isPending ? (
                    <LoadingLine label="Reading scenes…" />
                  ) : scenes.isError ? (
                    <p className="px-4 py-6 text-sm text-vermilion" role="alert">
                      {errorMessage(scenes.error)}
                    </p>
                  ) : scenes.data.length === 0 ? (
                    <EmptyList
                      icon={<Sparkles className="h-5 w-5" aria-hidden="true" />}
                      title="No scenes in this chapter."
                      detail="Mark a committed block range as the first scene."
                    />
                  ) : (
                    <ul className="divide-y divide-rule/70">
                      {scenes.data.map((scene) => (
                        <li key={scene.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedSceneId(scene.id)}
                            aria-current={scene.id === activeSceneId ? "true" : undefined}
                            className={cn(
                              "w-full px-4 py-3 text-left transition-colors hover:bg-paper-deep/35 focus-visible:outline-vermilion",
                              scene.id === activeSceneId && "bg-paper-deep/50",
                            )}
                          >
                            <span className="flex items-start justify-between gap-2">
                              <span className="font-serif text-[1.02rem] leading-tight text-ink">
                                {scene.title}
                              </span>
                              {scene.anchorStatus === "stale" ? (
                                <AlertTriangle
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brass"
                                  aria-label="Stale source anchor"
                                />
                              ) : null}
                            </span>
                            <span className="mt-1 flex items-center justify-between gap-2 font-mono text-[0.56rem] uppercase tracking-[0.1em] text-ink">
                              <span>
                                Blocks {scene.startBlock}–{scene.endBlock}
                              </span>
                              <span>{REVIEW_LABELS[scene.reviewStatus]}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </aside>

              <section className="scroll-thin min-h-0 flex-1 overflow-y-auto" aria-live="polite">
                {!activeScene ? (
                  <EmptyDetail
                    title="Choose a scene, or mark the first one."
                    detail="A scene stores a committed block range and never moves it silently."
                  />
                ) : (
                  <SceneRecord
                    scene={activeScene}
                    documentsById={documentsById}
                    frames={structure.data?.frames ?? []}
                    timelines={structure.data?.timelines ?? []}
                    onEdit={() => setSceneDialog({ scene: activeScene })}
                    onReview={(status) => reviewScene.mutate({ sceneId: activeScene.id, status })}
                    reviewing={reviewScene.isPending}
                    onArchive={() => setConfirm({ kind: "archive-scene", scene: activeScene })}
                    onRemoveParticipant={(entityId) =>
                      unlinkParticipant.mutate({
                        kind: "scene",
                        id: activeScene.id,
                        entityId,
                      })
                    }
                    onOpenSource={onOpenSource}
                  />
                )}
              </section>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col md:flex-row">
              <aside
                className="flex w-full shrink-0 flex-col border-b border-rule md:w-[19rem] md:border-b-0 md:border-r"
                aria-label="Event list"
              >
                <div className="border-b border-rule px-4 py-4">
                  <Button className="w-full" size="sm" onClick={() => setEventDialog({})}>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    New event
                  </Button>
                </div>
                <div className="scroll-thin min-h-[9rem] flex-1 overflow-y-auto">
                  {events.isPending ? (
                    <LoadingLine label="Reading events…" />
                  ) : events.isError ? (
                    <p className="px-4 py-6 text-sm text-vermilion" role="alert">
                      {errorMessage(events.error)}
                    </p>
                  ) : events.data.length === 0 ? (
                    <EmptyList
                      icon={<Clock3 className="h-5 w-5" aria-hidden="true" />}
                      title="No events yet."
                      detail="Add a turning point, arrival, or discovery."
                    />
                  ) : (
                    <ul className="divide-y divide-rule/70">
                      {events.data.map((event) => (
                        <li key={event.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedEventId(event.id)}
                            aria-current={event.id === activeEventId ? "true" : undefined}
                            className={cn(
                              "w-full px-4 py-3 text-left transition-colors hover:bg-paper-deep/35 focus-visible:outline-vermilion",
                              event.id === activeEventId && "bg-paper-deep/50",
                            )}
                          >
                            <span className="block font-serif text-[1.02rem] leading-tight text-ink">
                              {event.title}
                            </span>
                            <span className="mt-1 flex items-center justify-between gap-2 font-mono text-[0.56rem] uppercase tracking-[0.1em] text-ink">
                              <span>{event.timeLabel ?? "No time given"}</span>
                              <span>{REVIEW_LABELS[event.reviewStatus]}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </aside>

              <section className="scroll-thin min-h-0 flex-1 overflow-y-auto" aria-live="polite">
                {!activeEvent ? (
                  <EmptyDetail
                    title="Choose an event, or enter the first one."
                    detail="Events can stand alone or gather the scenes that carry them."
                  />
                ) : (
                  <EventRecord
                    event={activeEvent}
                    frames={structure.data?.frames ?? []}
                    timelines={structure.data?.timelines ?? []}
                    sceneOptions={scenes.data ?? []}
                    entities={entities.data ?? []}
                    onEdit={() => setEventDialog({ event: activeEvent })}
                    onReview={(status) => reviewEvent.mutate({ eventId: activeEvent.id, status })}
                    reviewing={reviewEvent.isPending}
                    onArchive={() => setConfirm({ kind: "archive-event", event: activeEvent })}
                    onAttachEvidence={() => setEvidenceEvent(activeEvent)}
                    onRemoveEvidence={(evidenceId) =>
                      removeEventEvidence.mutate({ eventId: activeEvent.id, evidenceId })
                    }
                    onRemoveScene={(sceneId) =>
                      removeEventScene.mutate({ eventId: activeEvent.id, sceneId })
                    }
                    onRemoveParticipant={(entityId) =>
                      unlinkParticipant.mutate({
                        kind: "event",
                        id: activeEvent.id,
                        entityId,
                      })
                    }
                    onRefresh={refresh}
                    onOpenSource={onOpenSource}
                  />
                )}
              </section>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {sceneDialog ? (
        <SceneDialog
          key={sceneDialog.scene?.id ?? "new-scene"}
          open
          onOpenChange={(next) => !next && setSceneDialog(null)}
          scene={sceneDialog.scene}
          documents={documents}
          frames={structure.data?.frames ?? []}
          timelines={structure.data?.timelines ?? []}
          entities={entities.data ?? []}
          onSaved={async (saved) => {
            setSelectedSceneId(saved.id);
            await refresh();
            setSceneDialog(null);
          }}
        />
      ) : null}

      {eventDialog ? (
        <EventDialog
          key={eventDialog.event?.id ?? "new-event"}
          open
          onOpenChange={(next) => !next && setEventDialog(null)}
          event={eventDialog.event}
          scenes={scenes.data ?? []}
          frames={structure.data?.frames ?? []}
          timelines={structure.data?.timelines ?? []}
          entities={entities.data ?? []}
          onSaved={async (saved) => {
            setView("events");
            setSelectedEventId(saved.id);
            await refresh();
            setEventDialog(null);
          }}
        />
      ) : null}

      {evidenceEvent ? (
        <EvidenceDialog
          open
          onOpenChange={(next) => !next && setEvidenceEvent(null)}
          documents={documents}
          onLink={(input) =>
            command("link_event_evidence", {
              input: { eventId: evidenceEvent.id, ...input },
            })
          }
          onSaved={async () => {
            await refresh();
            setEvidenceEvent(null);
          }}
        />
      ) : null}

      {confirm ? (
        <ConfirmDialog
          open
          onOpenChange={(next) => !next && setConfirm(null)}
          title={
            confirm.kind === "archive-scene" || confirm.kind === "archive-event"
              ? "Archive this record?"
              : "Supersede this record?"
          }
          description={
            confirm.kind === "archive-scene"
              ? "The scene leaves the active list. Its links and source anchor stay in the project record."
              : confirm.kind === "archive-event"
                ? "The event leaves the active list. Its links and evidence stay in the project record."
                : confirm.kind === "supersede-scene"
                  ? "Superseded is terminal. The scene stays as history and cannot be edited or reviewed again."
                  : "Superseded is terminal. The event stays as history and cannot be edited or reviewed again."
          }
          actionLabel={
            confirm.kind === "archive-scene" || confirm.kind === "archive-event"
              ? "Archive"
              : "Supersede"
          }
          busy={
            archiveScene.isPending ||
            archiveEvent.isPending ||
            reviewScene.isPending ||
            reviewEvent.isPending
          }
          onConfirm={() => {
            if (confirm.kind === "archive-scene") archiveScene.mutate(confirm.scene.id);
            else if (confirm.kind === "archive-event") archiveEvent.mutate(confirm.event.id);
            else if (confirm.kind === "supersede-scene") {
              setConfirm(null);
              reviewScene.mutate({ sceneId: confirm.scene.id, status: "superseded" });
            } else {
              setConfirm(null);
              reviewEvent.mutate({ eventId: confirm.event.id, status: "superseded" });
            }
          }}
        />
      ) : null}
    </>
  );
}

function SceneRecord({
  scene,
  documentsById,
  frames,
  timelines,
  onEdit,
  onReview,
  reviewing,
  onArchive,
  onRemoveParticipant,
  onOpenSource,
}: {
  scene: Scene;
  documentsById: Map<string, DocumentSummary>;
  frames: NarrativeFrame[];
  timelines: NarrativeTimeline[];
  onEdit: () => void;
  onReview: (status: FactReviewStatus) => void;
  reviewing: boolean;
  onArchive: () => void;
  onRemoveParticipant: (entityId: string) => void;
  onOpenSource: (documentId: string, blockIndex: number, excerpt: string) => void;
}) {
  const [supersedeOpen, setSupersedeOpen] = useState(false);
  const frame = frames.find((entry) => entry.id === scene.frameId);
  const timeline = timelines.find((entry) => entry.id === scene.timelineId);
  const locked = scene.reviewStatus === "superseded";
  return (
    <article className="px-6 py-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow text-vermilion">Scene</p>
          <h3 className="mt-1 font-serif text-[1.8rem] leading-tight text-ink">{scene.title}</h3>
          <p className="mt-1 font-mono text-[0.56rem] uppercase tracking-[0.11em] text-ink">
            {documentsById.get(scene.documentId)?.title ?? scene.documentTitle} · revision{" "}
            {scene.revisionNumber} · blocks {scene.startBlock}–{scene.endBlock}
          </p>
        </div>
        <StatusBadge status={scene.reviewStatus} />
      </header>

      {scene.anchorStatus === "stale" ? (
        <div className="mt-4 border-l-2 border-brass bg-brass/[0.06] px-3 py-2 text-sm text-brass-deep">
          <p className="flex items-center gap-1.5 font-medium">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            Stale source anchor
          </p>
          <p className="mt-1 text-[0.75rem] leading-relaxed">
            {scene.staleReason ?? "The source changed."} This scene is not re-anchored silently.
          </p>
        </div>
      ) : null}

      {scene.summary ? (
        <p className="mt-4 font-serif text-[0.98rem] leading-relaxed text-ink">{scene.summary}</p>
      ) : (
        <p className="mt-4 text-sm italic text-ink">No summary yet.</p>
      )}

      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-rule/70 py-4 text-sm">
        <Meta label="Frame" value={frame?.label ?? "Unknown frame"} />
        <Meta label="Timeline" value={timeline?.label ?? "Unplaced"} />
        <Meta label="Location" value={scene.location?.name ?? "None"} />
        <Meta
          label="Order"
          value={`Story ${orderText(scene.order.storyOrder)} · Reveal ${orderText(
            scene.order.revealOrder,
          )} · Manuscript ${orderText(scene.order.manuscriptOrder)}`}
        />
      </dl>

      <SectionHeading
        label={`Participants · ${scene.participants.length}`}
        action={
          <span className="font-mono text-[0.54rem] uppercase tracking-[0.09em] text-ink">
            Edit to change
          </span>
        }
      />
      {scene.participants.length === 0 ? (
        <p className="mt-2 text-[0.75rem] text-ink">No participants linked.</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {scene.participants.map((entity) => (
            <li key={entity.id}>
              <span className="inline-flex items-center gap-1 border border-rule bg-paper-raised px-2 py-1 text-[0.72rem] text-ink">
                {entity.name}
                {!locked ? (
                  <button
                    type="button"
                    onClick={() => onRemoveParticipant(entity.id)}
                    className="text-ink hover:text-vermilion focus-visible:outline-vermilion"
                    aria-label={`Remove ${entity.name} from this scene`}
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}

      <SectionHeading label={`Events · ${scene.events.length}`} />
      {scene.events.length === 0 ? (
        <p className="mt-2 text-[0.75rem] text-ink">No events link to this scene.</p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {scene.events.map((event) => (
            <li
              key={event.id}
              className="border-l-2 border-rule-strong pl-2 font-serif text-sm text-ink"
            >
              {event.title}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-1 border-t border-rule/70 pt-4">
        {scene.anchorStatus === "current" ? (
          <Button
            size="sm"
            variant="quiet"
            onClick={() => onOpenSource(scene.documentId, scene.startBlock, scene.title)}
          >
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
            Open source
          </Button>
        ) : null}
        {!locked ? (
          <>
            <Button size="sm" variant="quiet" onClick={onEdit}>
              <Pencil className="h-3 w-3" aria-hidden="true" />
              Edit
            </Button>
            <ReviewButtons
              status={scene.reviewStatus}
              busy={reviewing}
              onReview={onReview}
              onSupersede={() => setSupersedeOpen(true)}
            />
          </>
        ) : (
          <p className="px-2 py-1 text-[0.68rem] text-ink">Superseded scenes are read-only.</p>
        )}
        <Button
          size="sm"
          variant="quiet"
          className="ml-auto text-vermilion"
          onClick={onArchive}
          disabled={locked}
        >
          <Archive className="h-3 w-3" aria-hidden="true" />
          Archive
        </Button>
      </div>

      <ConfirmDialog
        open={supersedeOpen}
        onOpenChange={setSupersedeOpen}
        title="Supersede this scene?"
        description="Superseded is terminal. The scene stays as history and cannot be edited or reviewed again."
        actionLabel="Supersede"
        busy={reviewing}
        onConfirm={() => {
          setSupersedeOpen(false);
          onReview("superseded");
        }}
      />
    </article>
  );
}

function EventRecord({
  event,
  frames,
  timelines,
  sceneOptions,
  entities,
  onEdit,
  onReview,
  reviewing,
  onArchive,
  onAttachEvidence,
  onRemoveEvidence,
  onRemoveScene,
  onRemoveParticipant,
  onRefresh,
  onOpenSource,
}: {
  event: NarrativeEvent;
  frames: NarrativeFrame[];
  timelines: NarrativeTimeline[];
  sceneOptions: Scene[];
  entities: EntitySummary[];
  onEdit: () => void;
  onReview: (status: FactReviewStatus) => void;
  reviewing: boolean;
  onArchive: () => void;
  onAttachEvidence: () => void;
  onRemoveEvidence: (evidenceId: string) => void;
  onRemoveScene: (sceneId: string) => void;
  onRemoveParticipant: (entityId: string) => void;
  onRefresh: () => Promise<void>;
  onOpenSource: (documentId: string, blockIndex: number, excerpt: string) => void;
}) {
  const [supersedeOpen, setSupersedeOpen] = useState(false);
  const [sceneToAdd, setSceneToAdd] = useState("");
  const [participantToAdd, setParticipantToAdd] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);
  const frame = frames.find((entry) => entry.id === event.frameId);
  const timeline = timelines.find((entry) => entry.id === event.timelineId);
  const locked = event.reviewStatus === "superseded";
  const availableScenes = sceneOptions.filter(
    (scene) => !event.scenes.some((linked) => linked.id === scene.id),
  );
  const availableParticipants = entities.filter(
    (entity) => !event.participants.some((linked) => linked.id === entity.id),
  );

  const addScene = async () => {
    if (!sceneToAdd || linkBusy) return;
    setLinkBusy(true);
    try {
      await command("link_event_scene", { input: { eventId: event.id, sceneId: sceneToAdd } });
      setSceneToAdd("");
      await onRefresh();
    } catch (error) {
      toast.error("Could not link the scene.", { description: errorMessage(error) });
    } finally {
      setLinkBusy(false);
    }
  };

  return (
    <article className="px-6 py-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow text-vermilion">Event</p>
          <h3 className="mt-1 font-serif text-[1.8rem] leading-tight text-ink">{event.title}</h3>
          <p className="mt-1 font-mono text-[0.56rem] uppercase tracking-[0.11em] text-ink">
            {event.timeLabel ?? "No time label"}
            {event.validFrom || event.validTo
              ? ` · ${event.validFrom ?? "…"} to ${event.validTo ?? "…"}`
              : ""}
          </p>
        </div>
        <StatusBadge status={event.reviewStatus} />
      </header>

      {event.summary ? (
        <p className="mt-4 font-serif text-[0.98rem] leading-relaxed text-ink">{event.summary}</p>
      ) : (
        <p className="mt-4 text-sm italic text-ink">No summary yet.</p>
      )}

      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-rule/70 py-4 text-sm">
        <Meta label="Frame" value={frame?.label ?? "Unknown frame"} />
        <Meta label="Timeline" value={timeline?.label ?? "Unplaced"} />
        <Meta label="Location" value={event.location?.name ?? "None"} />
        <Meta
          label="Order"
          value={`Story ${orderText(event.order.storyOrder)} · Reveal ${orderText(
            event.order.revealOrder,
          )} · Manuscript ${orderText(event.order.manuscriptOrder)}`}
        />
      </dl>

      <SectionHeading label={`Scenes · ${event.scenes.length}`} />
      {event.scenes.length === 0 ? (
        <p className="mt-2 text-[0.75rem] text-ink">No scenes linked.</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {event.scenes.map((scene) => (
            <li key={scene.id}>
              <span className="inline-flex items-center gap-1 border border-rule bg-paper-raised px-2 py-1 text-[0.72rem] text-ink">
                {scene.title}
                {!locked ? (
                  <button
                    type="button"
                    onClick={() => onRemoveScene(scene.id)}
                    className="text-ink hover:text-vermilion focus-visible:outline-vermilion"
                    aria-label={`Remove ${scene.title} from this event`}
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!locked && availableScenes.length > 0 ? (
        <div className="mt-2 flex items-end gap-2">
          <label htmlFor="event-scene-add" className="sr-only">
            Add a scene
          </label>
          <select
            id="event-scene-add"
            value={sceneToAdd}
            onChange={(input) => setSceneToAdd(input.target.value)}
            className="h-9 min-w-0 flex-1 border border-rule bg-paper-raised px-2 text-xs text-ink"
          >
            <option value="">Choose a scene</option>
            {availableScenes.map((scene) => (
              <option key={scene.id} value={scene.id}>
                {scene.title}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="quiet"
            onClick={() => void addScene()}
            disabled={!sceneToAdd || linkBusy}
          >
            <Link2 className="h-3 w-3" aria-hidden="true" />
            Link
          </Button>
        </div>
      ) : null}

      <SectionHeading label={`Participants · ${event.participants.length}`} />
      {event.participants.length === 0 ? (
        <p className="mt-2 text-[0.75rem] text-ink">No participants linked.</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {event.participants.map((entity) => (
            <li key={entity.id}>
              <span className="inline-flex items-center gap-1 border border-rule bg-paper-raised px-2 py-1 text-[0.72rem] text-ink">
                {entity.name}
                {!locked ? (
                  <button
                    type="button"
                    onClick={() => onRemoveParticipant(entity.id)}
                    className="text-ink hover:text-vermilion focus-visible:outline-vermilion"
                    aria-label={`Remove ${entity.name} from this event`}
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!locked && availableParticipants.length > 0 ? (
        <div className="mt-2 flex items-end gap-2">
          <label htmlFor="event-participant-add" className="sr-only">
            Add a participant
          </label>
          <select
            id="event-participant-add"
            value={participantToAdd}
            onChange={(input) => setParticipantToAdd(input.target.value)}
            className="h-9 min-w-0 flex-1 border border-rule bg-paper-raised px-2 text-xs text-ink"
          >
            <option value="">Choose an entity</option>
            {availableParticipants.map((entity) => (
              <option key={entity.id} value={entity.id}>
                {entity.name}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="quiet"
            disabled={!participantToAdd || linkBusy}
            onClick={() => {
              if (!participantToAdd) return;
              setLinkBusy(true);
              void command("link_event_participant", {
                input: { eventId: event.id, entityId: participantToAdd },
              })
                .then(async () => {
                  setParticipantToAdd("");
                  await onRefresh();
                })
                .catch((error) =>
                  toast.error("Could not link the participant.", {
                    description: errorMessage(error),
                  }),
                )
                .finally(() => setLinkBusy(false));
            }}
          >
            <Link2 className="h-3 w-3" aria-hidden="true" />
            Link
          </Button>
        </div>
      ) : null}

      <div className="mt-5 border-t border-rule/70 pt-4">
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow text-ink">Evidence · {event.evidence.length}</p>
          {!locked ? (
            <Button size="sm" variant="quiet" onClick={onAttachEvidence}>
              <Link2 className="h-3 w-3" aria-hidden="true" />
              Attach
            </Button>
          ) : null}
        </div>
        {event.evidence.length === 0 ? (
          <p className="mt-2 text-[0.75rem] text-ink">No source passage attached.</p>
        ) : (
          <ul className="mt-2 space-y-3">
            {event.evidence.map((evidence) => (
              <EventEvidenceCard
                key={evidence.id}
                evidence={evidence}
                locked={locked}
                onRemove={() => onRemoveEvidence(evidence.id)}
                onOpenSource={onOpenSource}
              />
            ))}
          </ul>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-1 border-t border-rule/70 pt-4">
        {!locked ? (
          <>
            <Button size="sm" variant="quiet" onClick={onEdit}>
              <Pencil className="h-3 w-3" aria-hidden="true" />
              Edit
            </Button>
            <ReviewButtons
              status={event.reviewStatus}
              busy={reviewing}
              onReview={onReview}
              onSupersede={() => setSupersedeOpen(true)}
            />
          </>
        ) : (
          <p className="px-2 py-1 text-[0.68rem] text-ink">Superseded events are read-only.</p>
        )}
        <Button size="sm" variant="quiet" className="ml-auto text-vermilion" onClick={onArchive}>
          <Archive className="h-3 w-3" aria-hidden="true" />
          Archive
        </Button>
      </div>

      <ConfirmDialog
        open={supersedeOpen}
        onOpenChange={setSupersedeOpen}
        title="Supersede this event?"
        description="Superseded is terminal. The event stays as history and cannot be edited or reviewed again."
        actionLabel="Supersede"
        busy={reviewing}
        onConfirm={() => {
          setSupersedeOpen(false);
          onReview("superseded");
        }}
      />
    </article>
  );
}

function EventEvidenceCard({
  evidence,
  locked,
  onRemove,
  onOpenSource,
}: {
  evidence: EntityEvidence;
  locked: boolean;
  onRemove: () => void;
  onOpenSource: (documentId: string, blockIndex: number, excerpt: string) => void;
}) {
  const current = evidence.status === "current" && evidence.isCurrentRevision;
  return (
    <li className="border-l-2 border-rule-strong pl-3">
      <blockquote className="font-serif text-[0.86rem] leading-relaxed text-ink">
        “{evidence.excerpt}”
      </blockquote>
      <p className="mt-1 font-mono text-[0.54rem] uppercase tracking-[0.09em] text-ink">
        {evidence.documentTitle} · revision {evidence.revisionNumber} · {evidence.blockId}
      </p>
      {!current ? (
        <p className="mt-1 flex items-start gap-1.5 text-[0.68rem] leading-relaxed text-brass">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          Stale anchor. {evidence.staleReason ?? "The source changed."}
        </p>
      ) : null}
      <div className="mt-1 flex flex-wrap items-center gap-1">
        {current ? (
          <Button
            size="sm"
            variant="quiet"
            onClick={() => onOpenSource(evidence.documentId, evidence.blockIndex, evidence.excerpt)}
            aria-label={`Open source for ${evidence.documentTitle}`}
          >
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
            Open source
          </Button>
        ) : (
          <span className="px-2 py-1 text-[0.62rem] text-ink">The quoted passage stays here.</span>
        )}
        {!locked ? (
          <Button
            size="icon-sm"
            variant="quiet"
            onClick={onRemove}
            aria-label={`Remove evidence from ${evidence.documentTitle}`}
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </Button>
        ) : null}
      </div>
    </li>
  );
}

function SceneDialog({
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
      toast.success(scene ? "Scene updated." : "Scene added.");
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
                <p className="mt-2 font-mono text-[0.54rem] uppercase tracking-[0.09em] text-ink">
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

function EventDialog({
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
      toast.success(event ? "Event updated." : "Event added.");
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

interface OrderState {
  storyOrder: string;
  revealOrder: string;
  manuscriptOrder: string;
}

function toOrderState(order?: NarrativeOrder): OrderState {
  return {
    storyOrder: order?.storyOrder?.toString() ?? "",
    revealOrder: order?.revealOrder?.toString() ?? "",
    manuscriptOrder: order?.manuscriptOrder?.toString() ?? "",
  };
}

function fromOrderState(order: OrderState): NarrativeOrder {
  return {
    storyOrder: order.storyOrder.trim() ? Number(order.storyOrder) : null,
    revealOrder: order.revealOrder.trim() ? Number(order.revealOrder) : null,
    manuscriptOrder: order.manuscriptOrder.trim() ? Number(order.manuscriptOrder) : null,
  };
}

function OrderFields({
  value,
  onChange,
  prefix,
}: {
  value: OrderState;
  onChange: (value: OrderState) => void;
  prefix: string;
}) {
  return (
    <fieldset>
      <legend className="eyebrow text-ink">Order</legend>
      <div className="mt-2 grid gap-3 sm:grid-cols-3">
        {(
          [
            ["storyOrder", "Story"],
            ["revealOrder", "Reveal"],
            ["manuscriptOrder", "Manuscript"],
          ] as const
        ).map(([field, label]) => (
          <div key={field}>
            <label htmlFor={`${prefix}-${field}`} className="block text-[0.68rem] text-ink">
              {label}
            </label>
            <Input
              id={`${prefix}-${field}`}
              type="number"
              min="0"
              max="1000000"
              value={value[field]}
              onChange={(input) => onChange({ ...value, [field]: input.target.value })}
              className="mt-1"
            />
          </div>
        ))}
      </div>
      <p className="mt-1 text-[0.66rem] leading-relaxed text-ink">
        Order is unique per timeline and axis. A scene and an event may share a position.
      </p>
    </fieldset>
  );
}

function EvidenceDialog({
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
                <p className="mt-1 font-mono text-[0.55rem] uppercase tracking-[0.09em] text-ink">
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

function ReviewButtons({
  status,
  busy,
  onReview,
  onSupersede,
}: {
  status: FactReviewStatus;
  busy: boolean;
  onReview: (status: FactReviewStatus) => void;
  onSupersede: () => void;
}) {
  if (status === "superseded") return null;
  return (
    <>
      {status !== "confirmed" ? (
        <Button size="sm" variant="quiet" onClick={() => onReview("confirmed")} disabled={busy}>
          <Check className="h-3 w-3" aria-hidden="true" />
          Confirm
        </Button>
      ) : null}
      {status !== "rejected" ? (
        <Button size="sm" variant="quiet" onClick={() => onReview("rejected")} disabled={busy}>
          <XCircle className="h-3 w-3" aria-hidden="true" />
          Reject
        </Button>
      ) : null}
      {status !== "deferred" ? (
        <Button size="sm" variant="quiet" onClick={() => onReview("deferred")} disabled={busy}>
          <Clock3 className="h-3 w-3" aria-hidden="true" />
          Defer
        </Button>
      ) : null}
      <Button size="sm" variant="quiet" onClick={onSupersede} disabled={busy}>
        <Sparkles className="h-3 w-3" aria-hidden="true" />
        Supersede
      </Button>
    </>
  );
}

function StatusBadge({ status }: { status: FactReviewStatus }) {
  return (
    <span
      className={cn(
        "shrink-0 border px-2 py-1 font-mono text-[0.56rem] uppercase tracking-[0.1em]",
        status === "confirmed" && "border-moss/40 bg-moss/[0.06] text-moss",
        status === "rejected" && "border-vermilion/40 bg-vermilion/[0.05] text-vermilion-deep",
        status === "superseded" && "border-rule text-ink",
        status === "deferred" && "border-brass/50 bg-brass/[0.06] text-brass-deep",
        status === "unreviewed" && "border-rule text-ink",
      )}
    >
      {REVIEW_LABELS[status]}
    </span>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-mono text-[0.52rem] uppercase tracking-[0.11em] text-ink">{label}</dt>
      <dd className="mt-0.5 leading-snug text-ink">{value}</dd>
    </div>
  );
}

function SectionHeading({ label, action }: { label: string; action?: ReactNode }) {
  return (
    <div className="mt-5 flex items-center justify-between gap-2">
      <p className="eyebrow text-ink">{label}</p>
      {action}
    </div>
  );
}

function EmptyList({ icon, title, detail }: { icon: ReactNode; title: string; detail: string }) {
  return (
    <div className="px-4 py-8">
      <span className="text-ink">{icon}</span>
      <p className="mt-3 font-serif text-lg text-ink">{title}</p>
      <p className="mt-1 text-xs leading-relaxed text-ink">{detail}</p>
    </div>
  );
}

function EmptyDetail({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="flex h-full min-h-[18rem] items-center justify-center px-8 text-center">
      <div className="max-w-xs">
        <Users className="mx-auto h-6 w-6 text-ink" aria-hidden="true" />
        <p className="mt-4 font-serif text-xl text-ink">{title}</p>
        <p className="mt-2 text-sm leading-relaxed text-ink">{detail}</p>
      </div>
    </div>
  );
}

function LoadingLine({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 px-4 py-8 text-sm text-ink">
      <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
      {label}
    </div>
  );
}

function DialogError({ children }: { children: ReactNode }) {
  return (
    <p
      className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep"
      role="alert"
    >
      {children}
    </p>
  );
}

function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  actionLabel,
  busy,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  actionLabel: string;
  busy: boolean;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby="confirm-scene-event-description">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Confirmation</p>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription id="confirm-scene-event-description">{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-6">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={onConfirm} disabled={busy}>
            {busy ? "Working…" : actionLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function orderText(value: number | null): string {
  return value === null ? "—" : String(value);
}

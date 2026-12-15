import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Clock3, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import type {
  DocumentSummary,
  FactReviewStatus,
  NarrativeEvent,
  Scene,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { isEditableTarget } from "@/lib/keyboard";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ConfirmDialog,
  EmptyDetail,
  EmptyList,
  LoadingLine,
} from "@/features/workspace/scene-event-shared";
import { REVIEW_LABELS } from "@/features/workspace/scene-event-model";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import { EventRecord, SceneRecord } from "@/features/workspace/scene-event-records";
import { EventDialog, EvidenceDialog, SceneDialog } from "@/features/workspace/scene-event-dialogs";
import { SceneEventProposals } from "@/features/workspace/scene-event-proposals";
import { DialogueView } from "@/features/workspace/dialogue-view";

interface ScenesAndEventsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documents: DocumentSummary[];
  view?: View;
  onViewChange?: (view: View) => void;
  focusSceneId?: string | null;
  focusSceneDocumentId?: string | null;
  focusEventId?: string | null;
  onOpenSource: SourceOpenHandler;
}

export type View = "scenes" | "events" | "proposals" | "dialogue";

export function ScenesAndEventsDrawer({
  open,
  onOpenChange,
  documents,
  view: controlledView,
  onViewChange,
  focusSceneId,
  focusSceneDocumentId,
  focusEventId,
  onOpenSource,
}: ScenesAndEventsDrawerProps) {
  const queryClient = useQueryClient();
  const [internalView, setInternalView] = useState<View>("scenes");
  const view = controlledView ?? internalView;
  const setView = onViewChange ?? setInternalView;
  const [documentFilter, setDocumentFilter] = useState(
    focusSceneDocumentId && documents.some((document) => document.id === focusSceneDocumentId)
      ? focusSceneDocumentId
      : (documents[0]?.id ?? ""),
  );
  const [sceneQuery, setSceneQuery] = useState("");
  const [eventQuery, setEventQuery] = useState("");
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(focusSceneId ?? null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(focusEventId ?? null);
  const sceneFilterRef = useRef<HTMLInputElement>(null);
  const eventFilterRef = useRef<HTMLInputElement>(null);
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
    void queryClient.invalidateQueries({ queryKey: ["world-transitions"] });
  }, [open, queryClient]);

  useEffect(() => {
    if (!open) return;
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key !== "/" || isEditableTarget(event.target)) return;
      if (document.querySelectorAll('[role="dialog"]').length > 1) return;
      const target =
        view === "scenes"
          ? sceneFilterRef.current
          : view === "events"
            ? eventFilterRef.current
            : null;
      if (!target) return;
      event.preventDefault();
      target.focus();
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [open, view]);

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

  const filteredScenes = useMemo(() => {
    const query = sceneQuery.trim().toLowerCase();
    return (scenes.data ?? []).filter(
      (scene) => !query || scene.title.toLowerCase().includes(query),
    );
  }, [scenes.data, sceneQuery]);
  const filteredEvents = useMemo(() => {
    const query = eventQuery.trim().toLowerCase();
    return (events.data ?? []).filter(
      (event) =>
        !query ||
        event.title.toLowerCase().includes(query) ||
        (event.timeLabel ?? "").toLowerCase().includes(query),
    );
  }, [events.data, eventQuery]);

  const activeSceneId = useMemo(() => {
    if (selectedSceneId && scenes.data?.some((scene) => scene.id === selectedSceneId)) {
      return selectedSceneId;
    }
    return filteredScenes[0]?.id ?? null;
  }, [scenes.data, filteredScenes, selectedSceneId]);
  const activeScene = scenes.data?.find((scene) => scene.id === activeSceneId) ?? null;

  const activeEventId = useMemo(() => {
    if (selectedEventId && events.data?.some((event) => event.id === selectedEventId)) {
      return selectedEventId;
    }
    return filteredEvents[0]?.id ?? null;
  }, [events.data, filteredEvents, selectedEventId]);
  const activeEvent = events.data?.find((event) => event.id === activeEventId) ?? null;

  const handleRowKeyDown = (event: ReactKeyboardEvent<HTMLUListElement>, rowSelector: string) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const rows = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>(rowSelector));
    if (rows.length === 0) return;
    const current = rows.findIndex((row) => row === document.activeElement);
    let next = current;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = rows.length - 1;
    else if (event.key === "ArrowDown") next = current < 0 ? 0 : (current + 1) % rows.length;
    else if (event.key === "ArrowUp")
      next = current < 0 ? rows.length - 1 : (current - 1 + rows.length) % rows.length;
    event.preventDefault();
    rows[next]?.focus();
  };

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

  const handleTabKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const tabs = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    );
    const index = tabs.indexOf(event.target as HTMLButtonElement);
    if (index < 0) return;
    let next: number;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    tabs[next]?.focus();
    const views: View[] = ["scenes", "events", "dialogue", "proposals"];
    setView(views[next] ?? "scenes");
  };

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
            onKeyDown={handleTabKeyDown}
          >
            <button
              type="button"
              role="tab"
              id="scenes-tab-scenes"
              aria-controls="scenes-panel-scenes"
              aria-selected={view === "scenes"}
              tabIndex={view === "scenes" ? 0 : -1}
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
              id="scenes-tab-events"
              aria-controls="scenes-panel-events"
              aria-selected={view === "events"}
              tabIndex={view === "events" ? 0 : -1}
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
            <button
              type="button"
              role="tab"
              id="scenes-tab-dialogue"
              aria-controls="scenes-panel-dialogue"
              aria-selected={view === "dialogue"}
              tabIndex={view === "dialogue" ? 0 : -1}
              onClick={() => setView("dialogue")}
              className={cn(
                "border-b-2 px-3 py-2 font-sans text-sm transition-colors focus-visible:outline-vermilion",
                view === "dialogue"
                  ? "border-vermilion text-ink"
                  : "border-transparent text-ink hover:text-ink",
              )}
            >
              Dialogue
            </button>
            <button
              type="button"
              role="tab"
              id="scenes-tab-proposals"
              aria-controls="scenes-panel-proposals"
              aria-selected={view === "proposals"}
              tabIndex={view === "proposals" ? 0 : -1}
              onClick={() => setView("proposals")}
              className={cn(
                "border-b-2 px-3 py-2 font-sans text-sm transition-colors focus-visible:outline-vermilion",
                view === "proposals"
                  ? "border-vermilion text-ink"
                  : "border-transparent text-ink hover:text-ink",
              )}
            >
              Proposals
            </button>
            {view !== "proposals" ? (
              <span className="ml-auto font-mono text-micro uppercase tracking-[0.12em] text-ink">
                {view === "scenes"
                  ? `${scenes.data?.length ?? 0} scene${scenes.data?.length === 1 ? "" : "s"}`
                  : view === "events"
                    ? `${events.data?.length ?? 0} event${events.data?.length === 1 ? "" : "s"}`
                    : "Local rules"}
              </span>
            ) : null}
          </div>

          {view === "scenes" ? (
            <div
              role="tabpanel"
              id="scenes-panel-scenes"
              aria-labelledby="scenes-tab-scenes"
              className="flex min-h-0 flex-1 flex-col md:flex-row"
            >
              <aside
                className="flex w-full shrink-0 flex-col border-b border-rule md:w-[19rem] md:border-b-0 md:border-r"
                aria-label="Scene list"
              >
                <div className="space-y-3 border-b border-rule px-4 py-4">
                  <label htmlFor="scene-filter" className="sr-only">
                    Filter scenes
                  </label>
                  <input
                    ref={sceneFilterRef}
                    id="scene-filter"
                    value={sceneQuery}
                    onChange={(event) => setSceneQuery(event.target.value)}
                    placeholder="Filter scenes"
                    className="h-9 w-full border border-rule bg-paper-raised px-3 text-sm text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion"
                  />
                  <p className="text-[0.7rem] leading-relaxed text-ink-faint">
                    Press / to filter. Arrow keys move between rows.
                  </p>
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
                  ) : filteredScenes.length === 0 ? (
                    <EmptyList
                      icon={<Sparkles className="h-5 w-5" aria-hidden="true" />}
                      title="No matching scenes."
                      detail="Clear the filter to see all scenes in this chapter."
                    />
                  ) : (
                    <ul
                      className="divide-y divide-rule/70"
                      onKeyDown={(event) => handleRowKeyDown(event, "button[data-scene-row]")}
                    >
                      {filteredScenes.map((scene) => (
                        <li key={scene.id}>
                          <button
                            type="button"
                            data-scene-row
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
                            <span className="mt-1 flex items-center justify-between gap-2 font-mono text-micro uppercase tracking-[0.1em] text-ink">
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
          ) : view === "proposals" ? (
            <div
              role="tabpanel"
              id="scenes-panel-proposals"
              aria-labelledby="scenes-tab-proposals"
              className="flex min-h-0 flex-1 flex-col"
            >
              <SceneEventProposals
                documents={documents}
                onOpenSource={onOpenSource}
                onConfirmed={(kind, recordId, documentId) => {
                  setDocumentFilter(documentId);
                  if (kind === "scene") {
                    setView("scenes");
                    setSelectedSceneId(recordId);
                  } else {
                    setView("events");
                    setSelectedEventId(recordId);
                  }
                  void refresh();
                }}
              />
            </div>
          ) : view === "dialogue" ? (
            <div
              role="tabpanel"
              id="scenes-panel-dialogue"
              aria-labelledby="scenes-tab-dialogue"
              className="flex min-h-0 flex-1 flex-col"
            >
              <DialogueView documents={documents} onOpenSource={onOpenSource} />
            </div>
          ) : (
            <div
              role="tabpanel"
              id="scenes-panel-events"
              aria-labelledby="scenes-tab-events"
              className="flex min-h-0 flex-1 flex-col md:flex-row"
            >
              <aside
                className="flex w-full shrink-0 flex-col border-b border-rule md:w-[19rem] md:border-b-0 md:border-r"
                aria-label="Event list"
              >
                <div className="space-y-3 border-b border-rule px-4 py-4">
                  <label htmlFor="event-filter" className="sr-only">
                    Filter events
                  </label>
                  <input
                    ref={eventFilterRef}
                    id="event-filter"
                    value={eventQuery}
                    onChange={(event) => setEventQuery(event.target.value)}
                    placeholder="Filter events"
                    className="h-9 w-full border border-rule bg-paper-raised px-3 text-sm text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion"
                  />
                  <p className="text-[0.7rem] leading-relaxed text-ink-faint">
                    Press / to filter. Arrow keys move between rows.
                  </p>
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
                  ) : filteredEvents.length === 0 ? (
                    <EmptyList
                      icon={<Clock3 className="h-5 w-5" aria-hidden="true" />}
                      title="No matching events."
                      detail="Clear the filter to see all events."
                    />
                  ) : (
                    <ul
                      className="divide-y divide-rule/70"
                      onKeyDown={(event) => handleRowKeyDown(event, "button[data-event-row]")}
                    >
                      {filteredEvents.map((event) => (
                        <li key={event.id}>
                          <button
                            type="button"
                            data-event-row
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
                            <span className="mt-1 flex items-center justify-between gap-2 font-mono text-micro uppercase tracking-[0.1em] text-ink">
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
                    documents={documents}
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

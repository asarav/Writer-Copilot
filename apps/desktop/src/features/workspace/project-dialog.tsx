import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, HardDrive } from "lucide-react";
import { toast } from "sonner";
import type {
  CanonReviewNavigation,
  DocumentSummary,
  EntityMention,
  NarrativeFrame,
  NarrativeTimeline,
  ProjectSummary,
  TimelineKind,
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
import { ProjectHealthView } from "@/features/workspace/project-health-view";
import {
  ArchiveNarrativeDialog,
  FrameDialog,
  NarrativeView,
  TimelineDialog,
} from "@/features/workspace/narrative-structure-view";
import { StyleProfileView } from "@/features/workspace/style-profile-view";
import { MentionsView, type MentionFilters } from "@/features/workspace/mentions-view";
import { ReviewQueueView } from "@/features/workspace/review-queue-view";
import { ContinuityView } from "@/features/workspace/continuity-view";
import { ReaderRevealsView } from "@/features/workspace/reader-reveals-view";
import { WorldRulesView } from "@/features/workspace/world-rules-view";
import { MeaningView } from "@/features/workspace/meaning-view";
import { VisualsStudioView } from "@/features/workspace/visual-studio-view";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import type { StoryMapSection } from "@/features/workspace/story-map-model";
import {
  PROJECT_TABS,
  type ProjectView,
  type ReviewSection,
  type VisualsSection,
} from "@/features/workspace/workspace-navigation";

interface ProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: ProjectSummary;
  onCloseProject: () => void;
  closing: boolean;
  documents: DocumentSummary[];
  activeDocumentId?: string | null;
  onOpenChapter: (documentId: string) => void;
  onMentionSource: (mention: EntityMention) => void;
  onReviewSource: SourceOpenHandler;
  onRulesSource: SourceOpenHandler;
  onMeaningSource: SourceOpenHandler;
  onCanonSource: SourceOpenHandler;
  onCanonNavigate: (navigation: CanonReviewNavigation) => void;
  onContinuitySource: SourceOpenHandler;
  onRevealSource: SourceOpenHandler;
  onOpenStoryEntity: (entityId: string | null) => void;
  onOpenStoryScene: (sceneId: string | null, documentId: string | null) => void;
  onOpenStoryEvent: (eventId: string | null) => void;
  onStoryMapSource: SourceOpenHandler;
  view: View;
  onViewChange: (view: View) => void;
  narrativeSection?: StoryMapSection;
  onNarrativeSectionChange?: (section: StoryMapSection) => void;
  reviewSection?: ReviewSection;
  onReviewSectionChange?: (section: ReviewSection) => void;
  visualsSection?: VisualsSection;
  onVisualsSectionChange?: (section: VisualsSection) => void;
}

export type View = ProjectView;

const TAB_ORDER: View[] = PROJECT_TABS.map((tab) => tab.view);

export function ProjectDialog({
  open,
  onOpenChange,
  project,
  onCloseProject,
  closing,
  documents,
  activeDocumentId,
  onOpenChapter,
  onMentionSource,
  onReviewSource,
  onRulesSource,
  onMeaningSource,
  onCanonSource,
  onCanonNavigate,
  onContinuitySource,
  onRevealSource,
  onOpenStoryEntity,
  onOpenStoryScene,
  onOpenStoryEvent,
  onStoryMapSource,
  view,
  onViewChange,
  narrativeSection,
  onNarrativeSectionChange,
  reviewSection,
  onReviewSectionChange,
  visualsSection,
  onVisualsSectionChange,
}: ProjectDialogProps) {
  const [mentionFilters, setMentionFilters] = useState<MentionFilters>({
    status: null,
    documentId: null,
  });
  const [frameEditor, setFrameEditor] = useState<{
    frame?: NarrativeFrame;
    parentId: string | null;
  } | null>(null);
  const [timelineEditor, setTimelineEditor] = useState<{
    timeline?: NarrativeTimeline;
    parentId: string | null;
    kind: TimelineKind;
  } | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<{
    kind: "frame" | "timeline";
    id: string;
    label: string;
  } | null>(null);
  const [internalNarrativeSection, setInternalNarrativeSection] =
    useState<StoryMapSection>("graph");
  const [internalReviewSection, setInternalReviewSection] = useState<ReviewSection>("queue");
  const [internalVisualsSection, setInternalVisualsSection] = useState<VisualsSection>("library");
  const activeNarrativeSection = narrativeSection ?? internalNarrativeSection;
  const setActiveNarrativeSection = onNarrativeSectionChange ?? setInternalNarrativeSection;
  const activeReviewSection = reviewSection ?? internalReviewSection;
  const setActiveReviewSection = onReviewSectionChange ?? setInternalReviewSection;
  const activeVisualsSection = visualsSection ?? internalVisualsSection;
  const setActiveVisualsSection = onVisualsSectionChange ?? setInternalVisualsSection;

  const resetEditors = () => {
    setFrameEditor(null);
    setTimelineEditor(null);
    setArchiveTarget(null);
  };

  const panelRef = useRef<HTMLDivElement>(null);
  const tablistRef = useRef<HTMLDivElement>(null);
  const [tabScroll, setTabScroll] = useState({ overflow: false, left: false, right: false });

  const updateTabScroll = useCallback(() => {
    const node = tablistRef.current;
    if (!node) return;
    const max = node.scrollWidth - node.clientWidth;
    const next = {
      overflow: max > 1,
      left: node.scrollLeft > 1,
      right: node.scrollLeft < max - 1,
    };
    setTabScroll((previous) =>
      previous.overflow === next.overflow &&
      previous.left === next.left &&
      previous.right === next.right
        ? previous
        : next,
    );
  }, []);

  useEffect(() => {
    if (!open) return;
    if (panelRef.current) panelRef.current.scrollTop = 0;
    const tab = document.getElementById(`project-tab-${view}`);
    if (tab && typeof tab.scrollIntoView === "function") {
      tab.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    let observer: ResizeObserver | null = null;
    let cancelled = false;
    const connect = () => {
      if (cancelled) return;
      updateTabScroll();
      const node = tablistRef.current;
      if (node && !observer && typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(updateTabScroll);
        observer.observe(node);
      }
    };
    connect();
    const frame =
      typeof requestAnimationFrame === "function" ? requestAnimationFrame(connect) : undefined;
    const timer = window.setTimeout(connect, 80);
    if (typeof document.fonts?.ready?.then === "function") {
      void document.fonts.ready.then(connect);
    }
    window.addEventListener("resize", connect);
    return () => {
      cancelled = true;
      if (frame !== undefined && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(frame);
      }
      window.clearTimeout(timer);
      observer?.disconnect();
      window.removeEventListener("resize", connect);
    };
  }, [open, view, updateTabScroll]);

  const scrollTabs = (direction: -1 | 1) => {
    const node = tablistRef.current;
    if (!node) return;
    node.scrollLeft += direction * Math.max(180, node.clientWidth * 0.5);
  };

  const handleOpenChange = (next: boolean) => {
    if (closing) return;
    if (!next) resetEditors();
    onOpenChange(next);
  };

  const handleCloseProject = () => {
    resetEditors();
    onCloseProject();
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = TAB_ORDER.indexOf(view);
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % TAB_ORDER.length;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = TAB_ORDER.length - 1;
    if (nextIndex === index) return;
    event.preventDefault();
    const next = TAB_ORDER[nextIndex];
    onViewChange(next);
    document.getElementById(`project-tab-${next}`)?.focus();
  };

  const health = useQuery({
    queryKey: queryKeys.projectHealth,
    queryFn: () => command("check_project_health"),
    enabled: open,
    staleTime: 0,
  });

  const structure = useQuery({
    queryKey: queryKeys.narrativeStructure,
    queryFn: () => command("get_narrative_structure"),
    enabled: open,
    staleTime: 0,
  });

  const storyMap = useQuery({
    queryKey: queryKeys.storyMap,
    queryFn: () => command("get_story_map"),
    enabled: open && view === "narrative",
    staleTime: 0,
  });

  const locationMap = useQuery({
    queryKey: queryKeys.locationMap,
    queryFn: () => command("get_location_map"),
    enabled: open && view === "narrative" && activeNarrativeSection === "map",
    staleTime: 0,
  });

  const refresh = async () => {
    await Promise.all([
      structure.refetch(),
      storyMap.refetch(),
      locationMap.refetch(),
      health.refetch(),
    ]);
  };

  const setDefaultFrame = useMutation({
    mutationFn: (frameId: string) => command("set_default_narrative_frame", { frameId }),
    onSuccess: async () => {
      await refresh();
    },
    onError: (error) => {
      toast.error("Could not set the default frame.", { description: errorMessage(error) });
    },
  });

  const archiveFrame = useMutation({
    mutationFn: (frameId: string) => command("archive_narrative_frame", { frameId }),
    onSuccess: async () => {
      await refresh();
    },
    onError: (error) => {
      toast.error("Could not archive the frame.", { description: errorMessage(error) });
    },
  });

  const archiveTimeline = useMutation({
    mutationFn: (timelineId: string) => command("archive_narrative_timeline", { timelineId }),
    onSuccess: async () => {
      await refresh();
    },
    onError: (error) => {
      toast.error("Could not archive the timeline.", { description: errorMessage(error) });
    },
  });

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          className="flex max-h-[calc(100vh-2rem)] max-w-4xl flex-col overflow-hidden"
          aria-describedby="project-dialog-description"
        >
          <DialogHeader className="shrink-0">
            <p className="eyebrow text-vermilion">Project desk</p>
            <DialogTitle>{project.name}</DialogTitle>
            <DialogDescription id="project-dialog-description">
              Local project health and settings, plus the story record, review, and continuity.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-5 flex shrink-0 items-center gap-1 border-b border-rule">
            {tabScroll.overflow ? (
              <button
                type="button"
                aria-label="Scroll project tabs left"
                disabled={!tabScroll.left}
                onClick={() => scrollTabs(-1)}
                className="flex h-7 w-6 shrink-0 items-center justify-center border border-rule bg-paper-raised text-ink-soft transition-colors hover:text-ink disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
            <div
              ref={tablistRef}
              className="scroll-thin flex min-w-0 flex-1 flex-nowrap items-center gap-x-1 overflow-x-auto overflow-y-hidden"
              role="tablist"
              aria-label="Project views"
              onKeyDown={handleTabKeyDown}
              onScroll={updateTabScroll}
            >
              {PROJECT_TABS.map((tab) => (
                <TabButton
                  key={tab.view}
                  active={view === tab.view}
                  tabId={`project-tab-${tab.view}`}
                  panelId={`project-panel-${tab.view}`}
                  onClick={() => onViewChange(tab.view)}
                >
                  {tab.label}
                </TabButton>
              ))}
            </div>
            {tabScroll.overflow ? (
              <button
                type="button"
                aria-label="Scroll project tabs right"
                disabled={!tabScroll.right}
                onClick={() => scrollTabs(1)}
                className="flex h-7 w-6 shrink-0 items-center justify-center border border-rule bg-paper-raised text-ink-soft transition-colors hover:text-ink disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div ref={panelRef} className="scroll-thin min-h-0 flex-1 overflow-y-auto">
            {view === "project" ? (
              <ProjectHealthView
                project={project}
                health={health}
                documents={documents}
                onOpenChapter={onOpenChapter}
                onOpenReviewSection={(section) => {
                  setActiveReviewSection(section);
                  onViewChange("review");
                }}
                onOpenContinuity={() => onViewChange("continuity")}
              />
            ) : view === "reveals" ? (
              <ReaderRevealsView documents={documents} onOpenSource={onRevealSource} />
            ) : view === "style" ? (
              <StyleProfileView />
            ) : view === "mentions" ? (
              <MentionsView
                filters={mentionFilters}
                onFiltersChange={setMentionFilters}
                documents={documents}
                onSource={onMentionSource}
              />
            ) : view === "rules" ? (
              <WorldRulesView documents={documents} onOpenSource={onRulesSource} />
            ) : view === "meaning" ? (
              <MeaningView documents={documents} onOpenSource={onMeaningSource} />
            ) : view === "visuals" ? (
              <VisualsStudioView
                section={activeVisualsSection}
                onSectionChange={setActiveVisualsSection}
              />
            ) : view === "review" ? (
              <ReviewQueueView
                projectId={project.id}
                documents={documents}
                activeDocumentId={activeDocumentId}
                section={activeReviewSection}
                onSectionChange={setActiveReviewSection}
                onOpenSource={onReviewSource}
                onCanonSource={onCanonSource}
                onCanonNavigate={onCanonNavigate}
              />
            ) : view === "continuity" ? (
              <ContinuityView onOpenSource={onContinuitySource} />
            ) : (
              <NarrativeView
                structure={structure}
                storyMap={storyMap}
                locationMap={locationMap}
                onOpenStoryEntity={onOpenStoryEntity}
                onOpenStoryScene={onOpenStoryScene}
                onOpenStoryEvent={onOpenStoryEvent}
                onOpenStorySource={onStoryMapSource}
                onAddRootFrame={() => setFrameEditor({ parentId: null })}
                onAddChildFrame={(parentId) => setFrameEditor({ parentId })}
                onEditFrame={(frame) => setFrameEditor({ frame, parentId: frame.parentId })}
                onSetDefaultFrame={(frameId) => setDefaultFrame.mutate(frameId)}
                onArchiveFrame={(frame) =>
                  setArchiveTarget({ kind: "frame", id: frame.id, label: frame.label })
                }
                onAddStory={() => setTimelineEditor({ parentId: null, kind: "story" })}
                onAddBranch={(parentId) => setTimelineEditor({ parentId, kind: "branch" })}
                onEditTimeline={(timeline) =>
                  setTimelineEditor({
                    timeline,
                    parentId: timeline.parentId,
                    kind: timeline.kind,
                  })
                }
                onArchiveTimeline={(timeline) =>
                  setArchiveTarget({ kind: "timeline", id: timeline.id, label: timeline.label })
                }
                settingDefault={setDefaultFrame.isPending}
                section={activeNarrativeSection}
                onSectionChange={setActiveNarrativeSection}
              />
            )}
          </div>

          <p className="mt-5 flex shrink-0 items-start gap-2 text-[0.72rem] leading-relaxed text-ink-soft">
            <HardDrive className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Closing commits the open chapter first. Recovery drafts remain available if the app is
            interrupted.
          </p>

          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={closing}>
              Keep writing
            </Button>
            <Button variant="outline" onClick={handleCloseProject} disabled={closing}>
              {closing ? "Closing…" : "Close project"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {frameEditor ? (
        <FrameDialog
          open
          onOpenChange={(next) => {
            if (!next) setFrameEditor(null);
          }}
          frame={frameEditor.frame}
          initialParentId={frameEditor.parentId}
          frames={structure.data?.frames ?? []}
          onSaved={async () => {
            await refresh();
            setFrameEditor(null);
          }}
        />
      ) : null}

      {timelineEditor ? (
        <TimelineDialog
          open
          onOpenChange={(next) => {
            if (!next) setTimelineEditor(null);
          }}
          timeline={timelineEditor.timeline}
          initialParentId={timelineEditor.parentId}
          initialKind={timelineEditor.kind}
          timelines={structure.data?.timelines ?? []}
          onSaved={async () => {
            await refresh();
            setTimelineEditor(null);
          }}
        />
      ) : null}

      <ArchiveNarrativeDialog
        target={archiveTarget}
        busy={archiveFrame.isPending || archiveTimeline.isPending}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => {
          if (!archiveTarget) return;
          if (archiveTarget.kind === "frame") {
            archiveFrame.mutate(archiveTarget.id);
          } else {
            archiveTimeline.mutate(archiveTarget.id);
          }
          setArchiveTarget(null);
        }}
      />
    </>
  );
}

function TabButton({
  active,
  tabId,
  panelId,
  onClick,
  children,
}: {
  active: boolean;
  tabId: string;
  panelId: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      id={tabId}
      aria-controls={panelId}
      aria-selected={active}
      tabIndex={active ? 0 : -1}
      onClick={onClick}
      onFocus={(event) => {
        if (typeof event.currentTarget.scrollIntoView === "function") {
          event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
      }}
      className={`shrink-0 whitespace-nowrap border-b-2 px-2 py-2 text-meta uppercase tracking-[0.12em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion ${
        active ? "border-vermilion text-ink" : "border-transparent text-ink-faint hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { HardDrive } from "lucide-react";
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
import type { SourceOpenHandler } from "@/features/workspace/source-target";

interface ProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: ProjectSummary;
  onCloseProject: () => void;
  closing: boolean;
  documents: DocumentSummary[];
  onMentionSource: (mention: EntityMention) => void;
  onReviewSource: SourceOpenHandler;
  onRulesSource: SourceOpenHandler;
  onMeaningSource: SourceOpenHandler;
  onCanonSource: SourceOpenHandler;
  onCanonNavigate: (navigation: CanonReviewNavigation) => void;
  onContinuitySource: SourceOpenHandler;
  onRevealSource: SourceOpenHandler;
  view: View;
  onViewChange: (view: View) => void;
}

export type View =
  | "project"
  | "narrative"
  | "rules"
  | "meaning"
  | "reveals"
  | "style"
  | "mentions"
  | "review"
  | "continuity";

const TAB_ORDER: View[] = [
  "project",
  "narrative",
  "rules",
  "meaning",
  "reveals",
  "style",
  "mentions",
  "review",
  "continuity",
];

export function ProjectDialog({
  open,
  onOpenChange,
  project,
  onCloseProject,
  closing,
  documents,
  onMentionSource,
  onReviewSource,
  onRulesSource,
  onMeaningSource,
  onCanonSource,
  onCanonNavigate,
  onContinuitySource,
  onRevealSource,
  view,
  onViewChange,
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

  const resetEditors = () => {
    setFrameEditor(null);
    setTimelineEditor(null);
    setArchiveTarget(null);
  };

  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    if (panelRef.current) panelRef.current.scrollTop = 0;
    const tab = document.getElementById(`project-tab-${view}`);
    if (tab && typeof tab.scrollIntoView === "function") {
      tab.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [open, view]);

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

  const refresh = async () => {
    await Promise.all([structure.refetch(), health.refetch()]);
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
              Local project settings, health, the intended style, the frames and timelines behind
              the story, reader reveals, the derived records that need review, and continuity
              findings.
            </DialogDescription>
          </DialogHeader>

          <div
            className="scroll-thin mt-5 flex shrink-0 flex-nowrap items-center gap-x-1 overflow-x-auto overflow-y-hidden border-b border-rule"
            role="tablist"
            aria-label="Project views"
            onKeyDown={handleTabKeyDown}
          >
            <TabButton
              active={view === "project"}
              tabId="project-tab-project"
              panelId="project-panel-project"
              onClick={() => onViewChange("project")}
            >
              Project
            </TabButton>
            <TabButton
              active={view === "narrative"}
              tabId="project-tab-narrative"
              panelId="project-panel-narrative"
              onClick={() => onViewChange("narrative")}
            >
              Narrative structure
            </TabButton>
            <TabButton
              active={view === "rules"}
              tabId="project-tab-rules"
              panelId="project-panel-rules"
              onClick={() => onViewChange("rules")}
            >
              World rules
            </TabButton>
            <TabButton
              active={view === "meaning"}
              tabId="project-tab-meaning"
              panelId="project-panel-meaning"
              onClick={() => onViewChange("meaning")}
            >
              Themes &amp; tone
            </TabButton>
            <TabButton
              active={view === "reveals"}
              tabId="project-tab-reveals"
              panelId="project-panel-reveals"
              onClick={() => onViewChange("reveals")}
            >
              Reveals
            </TabButton>
            <TabButton
              active={view === "style"}
              tabId="project-tab-style"
              panelId="project-panel-style"
              onClick={() => onViewChange("style")}
            >
              Style profile
            </TabButton>
            <TabButton
              active={view === "mentions"}
              tabId="project-tab-mentions"
              panelId="project-panel-mentions"
              onClick={() => onViewChange("mentions")}
            >
              Mentions
            </TabButton>
            <TabButton
              active={view === "review"}
              tabId="project-tab-review"
              panelId="project-panel-review"
              onClick={() => onViewChange("review")}
            >
              Review
            </TabButton>
            <TabButton
              active={view === "continuity"}
              tabId="project-tab-continuity"
              panelId="project-panel-continuity"
              onClick={() => onViewChange("continuity")}
            >
              Continuity
            </TabButton>
          </div>

          <div ref={panelRef} className="scroll-thin min-h-0 flex-1 overflow-y-auto">
            {view === "project" ? (
              <ProjectHealthView project={project} health={health} />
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
            ) : view === "review" ? (
              <ReviewQueueView
                documents={documents}
                onOpenSource={onReviewSource}
                onCanonSource={onCanonSource}
                onCanonNavigate={onCanonNavigate}
              />
            ) : view === "continuity" ? (
              <ContinuityView onOpenSource={onContinuitySource} />
            ) : (
              <NarrativeView
                structure={structure}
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

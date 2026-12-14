import { useState, type KeyboardEvent, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { HardDrive } from "lucide-react";
import { toast } from "sonner";
import type {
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

interface ProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: ProjectSummary;
  onCloseProject: () => void;
  closing: boolean;
}

type View = "project" | "narrative" | "style";

const TAB_ORDER: View[] = ["project", "narrative", "style"];

export function ProjectDialog({
  open,
  onOpenChange,
  project,
  onCloseProject,
  closing,
}: ProjectDialogProps) {
  const [view, setView] = useState<View>("project");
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
    setView(next);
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
      toast.success("Default frame changed.");
    },
    onError: (error) => {
      toast.error("Could not set the default frame.", { description: errorMessage(error) });
    },
  });

  const archiveFrame = useMutation({
    mutationFn: (frameId: string) => command("archive_narrative_frame", { frameId }),
    onSuccess: async () => {
      await refresh();
      toast.success("Frame archived.");
    },
    onError: (error) => {
      toast.error("Could not archive the frame.", { description: errorMessage(error) });
    },
  });

  const archiveTimeline = useMutation({
    mutationFn: (timelineId: string) => command("archive_narrative_timeline", { timelineId }),
    onSuccess: async () => {
      await refresh();
      toast.success("Timeline archived.");
    },
    onError: (error) => {
      toast.error("Could not archive the timeline.", { description: errorMessage(error) });
    },
  });

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-4xl" aria-describedby="project-dialog-description">
          <DialogHeader>
            <p className="eyebrow text-vermilion">Project desk</p>
            <DialogTitle>{project.name}</DialogTitle>
            <DialogDescription id="project-dialog-description">
              Local project settings, health, the intended style, and the frames and timelines
              behind the story.
            </DialogDescription>
          </DialogHeader>

          <div
            className="mt-5 flex gap-1 border-b border-rule"
            role="tablist"
            aria-label="Project views"
            onKeyDown={handleTabKeyDown}
          >
            <TabButton
              active={view === "project"}
              tabId="project-tab-project"
              panelId="project-panel-project"
              onClick={() => setView("project")}
            >
              Project
            </TabButton>
            <TabButton
              active={view === "narrative"}
              tabId="project-tab-narrative"
              panelId="project-panel-narrative"
              onClick={() => setView("narrative")}
            >
              Narrative structure
            </TabButton>
            <TabButton
              active={view === "style"}
              tabId="project-tab-style"
              panelId="project-panel-style"
              onClick={() => setView("style")}
            >
              Style profile
            </TabButton>
          </div>

          {view === "project" ? (
            <ProjectHealthView project={project} health={health} />
          ) : view === "style" ? (
            <StyleProfileView />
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

          <p className="mt-5 flex items-start gap-2 text-[0.72rem] leading-relaxed text-ink-soft">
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
      className={`-mb-px border-b-2 px-3 py-2 text-meta uppercase tracking-[0.12em] transition-colors focus-visible:outline-vermilion ${
        active ? "border-vermilion text-ink" : "border-transparent text-ink-faint hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

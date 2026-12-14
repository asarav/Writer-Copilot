import { useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { useMutation, useQuery, type UseQueryResult } from "@tanstack/react-query";
import {
  Archive,
  CheckCircle2,
  CircleAlert,
  GitBranch,
  HardDrive,
  Loader2,
  Pencil,
  Plus,
  Star,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type {
  FactFrame,
  HealthStatus,
  NarrativeFrame,
  NarrativeStructure,
  NarrativeTimeline,
  ProjectHealth,
  ProjectSummary,
  TimelineKind,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber, formatRelative, truncateMiddle } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { StyleProfileView } from "@/features/workspace/style-profile-view";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: ProjectSummary;
  onCloseProject: () => void;
  closing: boolean;
  returnFocusRef?: RefObject<HTMLButtonElement | null>;
}

type View = "project" | "narrative" | "style";

const TAB_ORDER: View[] = ["project", "narrative", "style"];

const FRAME_OPTIONS: { value: FactFrame; label: string }[] = [
  { value: "objective", label: "Objective" },
  { value: "narrator", label: "Narrator" },
  { value: "character", label: "Character account" },
  { value: "legend", label: "Legend" },
  { value: "dream", label: "Dream" },
  { value: "vision", label: "Vision" },
  { value: "hypothetical", label: "Hypothetical" },
  { value: "forged", label: "Forged account" },
  { value: "embedded", label: "Embedded story" },
  { value: "readerInference", label: "Reader inference" },
  { value: "unresolved", label: "Unresolved" },
];

const TIMELINE_KIND_LABELS: Record<TimelineKind, string> = {
  story: "Story",
  branch: "Branch",
};

export function ProjectDialog({
  open,
  onOpenChange,
  project,
  onCloseProject,
  closing,
  returnFocusRef,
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

  const resetViews = () => {
    setView("project");
    setFrameEditor(null);
    setTimelineEditor(null);
    setArchiveTarget(null);
  };

  const handleOpenChange = (next: boolean) => {
    if (closing) return;
    if (!next) resetViews();
    onOpenChange(next);
  };

  const handleCloseProject = () => {
    resetViews();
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
        <DialogContent
          className={
            view === "narrative" ? "max-w-4xl" : view === "style" ? "max-w-3xl" : "max-w-2xl"
          }
          aria-describedby="project-dialog-description"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocusRef?.current?.focus();
          }}
        >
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
            <ProjectView project={project} health={health} />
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
      className={`-mb-px border-b-2 px-3 py-2 text-[0.7rem] uppercase tracking-[0.12em] transition-colors focus-visible:outline-vermilion ${
        active ? "border-vermilion text-ink" : "border-transparent text-ink-faint hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

function ProjectView({
  project,
  health,
}: {
  project: ProjectSummary;
  health: UseQueryResult<ProjectHealth>;
}) {
  return (
    <div role="tabpanel" id="project-panel-project" aria-labelledby="project-tab-project">
      <div className="mt-6 border border-rule bg-paper/55 p-4">
        <p className="eyebrow text-ink-faint">Location</p>
        <p className="mt-1.5 break-all font-mono text-[0.68rem] leading-relaxed text-ink-soft">
          {truncateMiddle(project.path, 96)}
        </p>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[0.6rem] uppercase tracking-[0.12em] text-ink-faint">
          <span>Schema {project.schemaVersion}</span>
          <span>{formatNumber(project.documentCount)} documents</span>
          <span>{formatNumber(project.wordCount)} words</span>
          <span>Updated {formatRelative(project.updatedAt)}</span>
        </div>
      </div>

      <div className="mt-6">
        <p className="eyebrow text-ink-faint">Health check</p>
        {health.isPending ? (
          <div className="mt-3 space-y-2">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="h-9 animate-pulse bg-paper-deep/40" />
            ))}
          </div>
        ) : health.isError ? (
          <p className="mt-3 border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep">
            {errorMessage(health.error)}
          </p>
        ) : health.data ? (
          <ul className="mt-3 divide-y divide-rule/60 border-y border-rule/60">
            {health.data.checks.map((check) => (
              <li key={check.id} className="flex items-start gap-3 py-2.5">
                <StatusIcon status={check.status} />
                <div className="min-w-0 flex-1">
                  <p className="text-[0.8rem] text-ink">{check.label}</p>
                  {check.detail ? (
                    <p className="mt-0.5 break-words font-mono text-[0.58rem] leading-relaxed text-ink-faint">
                      {check.detail}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

function NarrativeView({
  structure,
  onAddRootFrame,
  onAddChildFrame,
  onEditFrame,
  onSetDefaultFrame,
  onArchiveFrame,
  onAddStory,
  onAddBranch,
  onEditTimeline,
  onArchiveTimeline,
  settingDefault,
}: {
  structure: UseQueryResult<NarrativeStructure>;
  onAddRootFrame: () => void;
  onAddChildFrame: (parentId: string) => void;
  onEditFrame: (frame: NarrativeFrame) => void;
  onSetDefaultFrame: (frameId: string) => void;
  onArchiveFrame: (frame: NarrativeFrame) => void;
  onAddStory: () => void;
  onAddBranch: (parentId: string) => void;
  onEditTimeline: (timeline: NarrativeTimeline) => void;
  onArchiveTimeline: (timeline: NarrativeTimeline) => void;
  settingDefault: boolean;
}) {
  return (
    <div
      role="tabpanel"
      id="project-panel-narrative"
      aria-labelledby="project-tab-narrative"
      className="mt-5"
    >
      {structure.isPending ? (
        <div className="flex items-center gap-2 py-10 text-sm text-ink-soft">
          <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
          Reading narrative structure…
        </div>
      ) : structure.isError ? (
        <p className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep">
          {errorMessage(structure.error)}
        </p>
      ) : structure.data ? (
        <div className="scroll-thin max-h-[58vh] space-y-7 overflow-y-auto pr-1">
          <section aria-labelledby="frames-heading">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 id="frames-heading" className="font-serif text-xl text-ink">
                  Frames
                </h3>
                <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-soft">
                  Accounts, legends, dreams, and stories inside the story. One objective frame is
                  the default.
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={onAddRootFrame}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add root frame
              </Button>
            </div>
            <FrameTree
              frames={structure.data.frames}
              defaultFrameId={structure.data.defaultFrameId}
              parentId={null}
              depth={0}
              settingDefault={settingDefault}
              onAddChild={onAddChildFrame}
              onEdit={onEditFrame}
              onSetDefault={onSetDefaultFrame}
              onArchive={onArchiveFrame}
            />
          </section>

          <section aria-labelledby="timelines-heading">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 id="timelines-heading" className="font-serif text-xl text-ink">
                  Timelines
                </h3>
                <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-soft">
                  Story roots and branches. A branch needs a parent timeline.
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={onAddStory}>
                <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                Add story timeline
              </Button>
            </div>
            <TimelineTree
              timelines={structure.data.timelines}
              parentId={null}
              depth={0}
              onAddBranch={onAddBranch}
              onEdit={onEditTimeline}
              onArchive={onArchiveTimeline}
            />
          </section>
        </div>
      ) : null}
    </div>
  );
}

function FrameTree({
  frames,
  defaultFrameId,
  parentId,
  depth,
  settingDefault,
  onAddChild,
  onEdit,
  onSetDefault,
  onArchive,
}: {
  frames: NarrativeFrame[];
  defaultFrameId: string;
  parentId: string | null;
  depth: number;
  settingDefault: boolean;
  onAddChild: (parentId: string) => void;
  onEdit: (frame: NarrativeFrame) => void;
  onSetDefault: (frameId: string) => void;
  onArchive: (frame: NarrativeFrame) => void;
}) {
  const items = frames.filter((frame) => (frame.parentId ?? null) === parentId);
  if (items.length === 0) {
    if (depth > 0) return null;
    return (
      <p className="mt-3 border border-dashed border-rule px-4 py-6 text-center text-sm text-ink-soft">
        No frames yet. Add the outer frame first.
      </p>
    );
  }
  return (
    <ul className={depth === 0 ? "mt-3 space-y-2" : "mt-2 space-y-2"}>
      {items.map((frame) => {
        const isDefault = frame.id === defaultFrameId;
        return (
          <li key={frame.id}>
            <div
              className="border border-rule bg-paper/45 px-4 py-3"
              style={{ marginLeft: `${depth * 1.1}rem` }}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-serif text-[1.02rem] text-ink">
                    {frame.label}
                    {isDefault ? (
                      <span className="inline-flex items-center gap-1 border border-moss/40 px-1.5 py-0.5 font-mono text-[0.52rem] uppercase tracking-[0.1em] text-moss">
                        <Star className="h-2.5 w-2.5" aria-hidden="true" />
                        Default
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-1 font-mono text-[0.55rem] uppercase tracking-[0.09em] text-ink-faint">
                    {FRAME_OPTIONS.find((option) => option.value === frame.kind)?.label ??
                      frame.kind}
                    {frame.parentId ? " · Nested frame" : " · Root frame"}
                  </p>
                  {frame.description ? (
                    <p className="mt-2 text-[0.72rem] leading-relaxed text-ink-soft">
                      {frame.description}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onAddChild(frame.id)}
                    aria-label={`Add child frame to ${frame.label}`}
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    Child
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onEdit(frame)}
                    aria-label={`Edit ${frame.label}`}
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    Edit
                  </Button>
                  {!isDefault && !frame.parentId && frame.kind === "objective" ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onSetDefault(frame.id)}
                      disabled={settingDefault}
                      aria-label={`Set ${frame.label} as default`}
                    >
                      <Star className="h-3 w-3" aria-hidden="true" />
                      Set default
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onArchive(frame)}
                    disabled={isDefault}
                    aria-label={`Archive ${frame.label}`}
                  >
                    <Archive className="h-3 w-3" aria-hidden="true" />
                    Archive
                  </Button>
                </div>
              </div>
            </div>
            <FrameTree
              frames={frames}
              defaultFrameId={defaultFrameId}
              parentId={frame.id}
              depth={depth + 1}
              settingDefault={settingDefault}
              onAddChild={onAddChild}
              onEdit={onEdit}
              onSetDefault={onSetDefault}
              onArchive={onArchive}
            />
          </li>
        );
      })}
    </ul>
  );
}

function TimelineTree({
  timelines,
  parentId,
  depth,
  onAddBranch,
  onEdit,
  onArchive,
}: {
  timelines: NarrativeTimeline[];
  parentId: string | null;
  depth: number;
  onAddBranch: (parentId: string) => void;
  onEdit: (timeline: NarrativeTimeline) => void;
  onArchive: (timeline: NarrativeTimeline) => void;
}) {
  const items = timelines.filter((timeline) => (timeline.parentId ?? null) === parentId);
  if (items.length === 0) {
    if (depth > 0) return null;
    return (
      <p className="mt-3 border border-dashed border-rule px-4 py-6 text-center text-sm text-ink-soft">
        No timelines yet. Add a story timeline to begin.
      </p>
    );
  }
  return (
    <ul className={depth === 0 ? "mt-3 space-y-2" : "mt-2 space-y-2"}>
      {items.map((timeline) => (
        <li key={timeline.id}>
          <div
            className="border border-rule bg-paper/45 px-4 py-3"
            style={{ marginLeft: `${depth * 1.1}rem` }}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-serif text-[1.02rem] text-ink">
                  {timeline.label}
                  <span className="border border-rule-strong px-1.5 py-0.5 font-mono text-[0.52rem] uppercase tracking-[0.1em] text-ink-faint">
                    {TIMELINE_KIND_LABELS[timeline.kind]}
                  </span>
                </p>
                {timeline.description ? (
                  <p className="mt-2 text-[0.72rem] leading-relaxed text-ink-soft">
                    {timeline.description}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onAddBranch(timeline.id)}
                  aria-label={`Add branch under ${timeline.label}`}
                >
                  <GitBranch className="h-3 w-3" aria-hidden="true" />
                  Branch
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onEdit(timeline)}
                  aria-label={`Edit ${timeline.label}`}
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onArchive(timeline)}
                  aria-label={`Archive ${timeline.label}`}
                >
                  <Archive className="h-3 w-3" aria-hidden="true" />
                  Archive
                </Button>
              </div>
            </div>
          </div>
          <TimelineTree
            timelines={timelines}
            parentId={timeline.id}
            depth={depth + 1}
            onAddBranch={onAddBranch}
            onEdit={onEdit}
            onArchive={onArchive}
          />
        </li>
      ))}
    </ul>
  );
}

function FrameDialog({
  open,
  onOpenChange,
  frame,
  initialParentId,
  frames,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  frame?: NarrativeFrame;
  initialParentId: string | null;
  frames: NarrativeFrame[];
  onSaved: () => Promise<void>;
}) {
  const [label, setLabel] = useState(frame?.label ?? "");
  const [kind, setKind] = useState<FactFrame>(frame?.kind ?? "objective");
  const [parentId, setParentId] = useState(initialParentId ?? "");
  const [description, setDescription] = useState(frame?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const isDefault = frame?.isDefault ?? false;
  const blocked = frame ? new Set(collectFrameDescendants(frames, frame.id)) : new Set<string>();
  const parents = frames.filter((entry) => entry.id !== frame?.id && !blocked.has(entry.id));
  const canSubmit = Boolean(label.trim() && (isDefault || kind !== "objective" || !parentId));

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        parentId: parentId || null,
        label: label.trim(),
        kind,
        description: description.trim() || null,
      };
      return frame
        ? command("update_narrative_frame", {
            input: { frameId: frame.id, ...payload },
          })
        : command("create_narrative_frame", { input: payload });
    },
    onSuccess: async () => {
      toast.success(frame ? "Frame updated." : "Frame added.");
      await onSaved();
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent aria-describedby="frame-dialog-description">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Narrative frame</p>
          <DialogTitle>{frame ? "Edit frame." : "Add a frame."}</DialogTitle>
          <DialogDescription id="frame-dialog-description">
            Frames nest accounts inside the objective story. The default frame is the outer
            objective frame.
          </DialogDescription>
        </DialogHeader>
        <form
          className="mt-6 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSubmit || save.isPending) return;
            setError(null);
            save.mutate();
          }}
        >
          <div>
            <label htmlFor="frame-label" className="eyebrow block text-ink-soft">
              Label
            </label>
            <Input
              id="frame-label"
              autoFocus
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              maxLength={200}
              className="mt-1"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="frame-kind" className="eyebrow block text-ink-soft">
                Kind
              </label>
              <select
                id="frame-kind"
                value={kind}
                onChange={(event) => setKind(event.target.value as FactFrame)}
                disabled={isDefault}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                {FRAME_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="frame-parent" className="eyebrow block text-ink-soft">
                Parent
              </label>
              <select
                id="frame-parent"
                value={parentId}
                onChange={(event) => setParentId(event.target.value)}
                disabled={isDefault}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                <option value="">Root frame</option>
                {parents.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="frame-description" className="eyebrow block text-ink-soft">
              Description
            </label>
            <textarea
              id="frame-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={4000}
              rows={3}
              className="mt-2 w-full border border-rule bg-paper-raised px-3 py-2 text-sm text-ink outline-none focus:border-vermilion"
            />
          </div>
          {error ? (
            <p
              className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep"
              role="alert"
            >
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit || save.isPending}>
              {save.isPending ? "Saving…" : frame ? "Save frame" : "Add frame"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TimelineDialog({
  open,
  onOpenChange,
  timeline,
  initialParentId,
  initialKind,
  timelines,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  timeline?: NarrativeTimeline;
  initialParentId: string | null;
  initialKind: TimelineKind;
  timelines: NarrativeTimeline[];
  onSaved: () => Promise<void>;
}) {
  const [label, setLabel] = useState(timeline?.label ?? "");
  const [kind, setKind] = useState<TimelineKind>(timeline?.kind ?? initialKind);
  const [parentId, setParentId] = useState(initialParentId ?? "");
  const [description, setDescription] = useState(timeline?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const blocked = timeline
    ? new Set(collectTimelineDescendants(timelines, timeline.id))
    : new Set<string>();
  const parents = timelines.filter((entry) => entry.id !== timeline?.id && !blocked.has(entry.id));
  const canSubmit = Boolean(label.trim() && (kind === "story" || parentId));

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        parentId: kind === "branch" ? parentId : null,
        label: label.trim(),
        kind,
        description: description.trim() || null,
      };
      return timeline
        ? command("update_narrative_timeline", {
            input: { timelineId: timeline.id, ...payload },
          })
        : command("create_narrative_timeline", { input: payload });
    },
    onSuccess: async () => {
      toast.success(timeline ? "Timeline updated." : "Timeline added.");
      await onSaved();
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent aria-describedby="timeline-dialog-description">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Narrative time</p>
          <DialogTitle>{timeline ? "Edit timeline." : "Add a timeline."}</DialogTitle>
          <DialogDescription id="timeline-dialog-description">
            A story timeline can stand alone. A branch must belong to a parent timeline.
          </DialogDescription>
        </DialogHeader>
        <form
          className="mt-6 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSubmit || save.isPending) return;
            setError(null);
            save.mutate();
          }}
        >
          <div>
            <label htmlFor="timeline-label" className="eyebrow block text-ink-soft">
              Label
            </label>
            <Input
              id="timeline-label"
              autoFocus
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              maxLength={200}
              className="mt-1"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="timeline-kind" className="eyebrow block text-ink-soft">
                Kind
              </label>
              <select
                id="timeline-kind"
                value={kind}
                onChange={(event) => setKind(event.target.value as TimelineKind)}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                <option value="story">Story</option>
                <option value="branch">Branch</option>
              </select>
            </div>
            <div>
              <label htmlFor="timeline-parent" className="eyebrow block text-ink-soft">
                Parent timeline
              </label>
              <select
                id="timeline-parent"
                value={parentId}
                onChange={(event) => setParentId(event.target.value)}
                disabled={kind === "story"}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                <option value="">Choose a parent</option>
                {parents.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="timeline-description" className="eyebrow block text-ink-soft">
              Description
            </label>
            <textarea
              id="timeline-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={4000}
              rows={3}
              className="mt-2 w-full border border-rule bg-paper-raised px-3 py-2 text-sm text-ink outline-none focus:border-vermilion"
            />
          </div>
          {error ? (
            <p
              className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep"
              role="alert"
            >
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit || save.isPending}>
              {save.isPending ? "Saving…" : timeline ? "Save timeline" : "Add timeline"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ArchiveNarrativeDialog({
  target,
  busy,
  onCancel,
  onConfirm,
}: {
  target: { kind: "frame" | "timeline"; id: string; label: string } | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={Boolean(target)} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent aria-describedby="archive-narrative-description">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Keep the history</p>
          <DialogTitle>
            Archive {target?.kind === "frame" ? "this frame" : "this timeline"}?
          </DialogTitle>
          <DialogDescription id="archive-narrative-description">
            “{target?.label}” leaves the active structure. Its row and audit history stay in the
            project.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-7">
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={onConfirm} disabled={busy}>
            {busy ? "Archiving…" : "Archive"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function collectFrameDescendants(frames: NarrativeFrame[], frameId: string): string[] {
  const children = frames.filter((frame) => frame.parentId === frameId);
  return children.flatMap((child) => [child.id, ...collectFrameDescendants(frames, child.id)]);
}

function collectTimelineDescendants(timelines: NarrativeTimeline[], timelineId: string): string[] {
  const children = timelines.filter((timeline) => timeline.parentId === timelineId);
  return children.flatMap((child) => [
    child.id,
    ...collectTimelineDescendants(timelines, child.id),
  ]);
}

function StatusIcon({ status }: { status: HealthStatus }) {
  if (status === "ok") {
    return <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-moss" aria-hidden="true" />;
  }
  if (status === "warning") {
    return <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-brass" aria-hidden="true" />;
  }
  return <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-vermilion" aria-hidden="true" />;
}

import { useEffect, useRef, useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import type { StoryMap } from "@writer-copilot/contracts";
import { CalendarClock, Loader2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/errors";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import {
  EMPTY_GRAPH_FILTERS,
  EMPTY_TIMELINE_FILTERS,
  resolveStoryMapSelection,
  type StoryMapAxis,
  type StoryMapGraphFilters,
  type StoryMapSelection,
  type StoryMapTimelineFilters,
} from "@/features/workspace/story-map-model";
import { StoryMapGraph } from "@/features/workspace/story-map-graph";
import { StoryMapInspector } from "@/features/workspace/story-map-inspector";
import { StoryMapTimeline } from "@/features/workspace/story-map-timeline";

export function StoryMapView({
  section,
  storyMap,
  onOpenEntity,
  onOpenScene,
  onOpenEvent,
  onOpenSource,
}: {
  section: "graph" | "timeline";
  storyMap: UseQueryResult<StoryMap>;
  onOpenEntity: (entityId: string | null) => void;
  onOpenScene: (sceneId: string | null, documentId: string | null) => void;
  onOpenEvent: (eventId: string | null) => void;
  onOpenSource: SourceOpenHandler;
}) {
  const [graphFilters, setGraphFilters] = useState<StoryMapGraphFilters>(EMPTY_GRAPH_FILTERS);
  const [timelineFilters, setTimelineFilters] =
    useState<StoryMapTimelineFilters>(EMPTY_TIMELINE_FILTERS);
  const [axis, setAxis] = useState<StoryMapAxis>("storyOrder");
  const [graphTableView, setGraphTableView] = useState(false);
  const [timelineTableView, setTimelineTableView] = useState(false);
  const [rawSelection, setRawSelection] = useState<StoryMapSelection | null>(null);
  const graphSearchRef = useRef<HTMLInputElement>(null);
  const timelineSearchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key !== "/") return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelectorAll('[role="dialog"]').length > 1) return;
      const input = section === "graph" ? graphSearchRef.current : timelineSearchRef.current;
      if (!input) return;
      event.preventDefault();
      input.focus();
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [section]);

  if (storyMap.isPending) {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-ink-soft">
        <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
        Reading story map…
      </div>
    );
  }

  if (storyMap.isError) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center gap-3 border border-vermilion/40 bg-vermilion/5 px-4 py-3 text-sm text-vermilion"
      >
        <span>Could not load the story map. {errorMessage(storyMap.error)}</span>
        <Button size="sm" variant="outline" onClick={() => void storyMap.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  if (!storyMap.data) return null;
  const map = storyMap.data;
  const selection = resolveStoryMapSelection(rawSelection, map);
  const setSelection = (next: StoryMapSelection) => setRawSelection(next);

  if (section === "graph" && map.entities.length === 0) {
    return (
      <div className="border border-dashed border-rule px-5 py-9 text-center">
        <Users className="mx-auto h-6 w-6 text-ink-faint" aria-hidden="true" />
        <p className="mt-2 font-serif text-lg text-ink">No story entities yet.</p>
        <p className="mx-auto mt-1 max-w-lg text-sm leading-relaxed text-ink-soft">
          Add characters, places, and things in Entities, then connect them with saved relationships
          to see the story graph.
        </p>
        <Button size="sm" variant="outline" className="mt-4" onClick={() => onOpenEntity(null)}>
          Open story entities
        </Button>
      </div>
    );
  }

  if (section === "timeline" && map.scenes.length === 0 && map.events.length === 0) {
    return (
      <div className="border border-dashed border-rule px-5 py-9 text-center">
        <CalendarClock className="mx-auto h-6 w-6 text-ink-faint" aria-hidden="true" />
        <p className="mt-2 font-serif text-lg text-ink">No scenes or events yet.</p>
        <p className="mx-auto mt-1 max-w-lg text-sm leading-relaxed text-ink-soft">
          Mark scenes and enter events in Scenes &amp; events. Set story, reveal, or manuscript
          order on each record to place it on the timeline.
        </p>
        <Button
          size="sm"
          variant="outline"
          className="mt-4"
          onClick={() => onOpenScene(null, null)}
        >
          Open scenes &amp; events
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
      <div className="min-w-0">
        {section === "graph" ? (
          <StoryMapGraph
            map={map}
            filters={graphFilters}
            onFiltersChange={setGraphFilters}
            onResetFilters={() => setGraphFilters(EMPTY_GRAPH_FILTERS)}
            selection={selection}
            onSelect={setSelection}
            searchInputRef={graphSearchRef}
            tableView={graphTableView}
            onToggleTableView={() => setGraphTableView((value) => !value)}
          />
        ) : (
          <StoryMapTimeline
            map={map}
            axis={axis}
            onAxisChange={setAxis}
            filters={timelineFilters}
            onFiltersChange={setTimelineFilters}
            onResetFilters={() => setTimelineFilters(EMPTY_TIMELINE_FILTERS)}
            selection={selection}
            onSelect={setSelection}
            searchInputRef={timelineSearchRef}
            tableView={timelineTableView}
            onToggleTableView={() => setTimelineTableView((value) => !value)}
            onOpenScenesAndEvents={() => onOpenScene(null, null)}
          />
        )}
      </div>
      <StoryMapInspector
        map={map}
        selection={selection}
        onSelect={setSelection}
        onOpenEntity={(entityId) => onOpenEntity(entityId)}
        onOpenScene={(sceneId, documentId) => onOpenScene(sceneId, documentId)}
        onOpenEvent={(eventId) => onOpenEvent(eventId)}
        onOpenSource={onOpenSource}
      />
    </div>
  );
}

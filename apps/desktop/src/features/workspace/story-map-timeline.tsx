import type { RefObject } from "react";
import type { StoryMap } from "@writer-copilot/contracts";
import { CalendarClock, RotateCcw, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  axisLabel,
  frameLabel,
  reviewLabel,
  STORY_MAP_AXES,
  timelineFiltersActive,
  timelineItems,
  timelineLabel,
  type StoryMapAxis,
  type StoryMapItemScope,
  type StoryMapSelection,
  type StoryMapTimelineFilters,
  type StoryMapTimelineRowWithOrder,
} from "@/features/workspace/story-map-model";
import { StoryMapItemsTable } from "@/features/workspace/story-map-tables";

const selectClass =
  "mt-1 h-9 w-full border border-rule bg-paper-raised px-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion";

function rowMeta(map: StoryMap, row: StoryMapTimelineRowWithOrder): string {
  if (row.type === "scene") {
    const location = row.scene.location ? ` · ${row.scene.location.name}` : "";
    return `${row.scene.documentTitle} · blocks ${row.scene.startBlock}–${row.scene.endBlock} · ${frameLabel(map, row.frameId)} · ${timelineLabel(map, row.timelineId)}${location}`;
  }
  const time = row.event.timeLabel ? `${row.event.timeLabel} · ` : "";
  return `${time}${frameLabel(map, row.frameId)} · ${timelineLabel(map, row.timelineId)}`;
}

function TimelineRow({
  map,
  row,
  axis,
  selected,
  onSelect,
}: {
  map: StoryMap;
  row: StoryMapTimelineRowWithOrder;
  axis: StoryMapAxis;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <li className="min-w-0">
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={`flex w-full items-start gap-3 border px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion ${
          selected
            ? "border-vermilion bg-vermilion/[0.06]"
            : "border-rule bg-paper-raised/55 hover:border-rule-strong"
        }`}
      >
        <span className="w-8 shrink-0 pt-0.5 text-center font-serif text-lg leading-none text-ink-soft">
          {row.order ?? "—"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="border border-rule-strong bg-paper px-1.5 py-0.5 font-mono text-micro uppercase tracking-[0.08em] text-ink-soft">
              {row.type === "scene" ? "Scene" : "Event"}
            </span>
            <span className="break-words font-serif text-[1.02rem] leading-snug text-ink">
              {row.title}
            </span>
            <span className="ml-auto whitespace-nowrap font-mono text-micro uppercase tracking-[0.08em] text-ink-faint">
              {reviewLabel(row.reviewStatus)}
            </span>
          </span>
          {row.type === "scene" && row.scene.summary ? (
            <span className="mt-1 line-clamp-2 block text-meta leading-relaxed text-ink-soft">
              {row.scene.summary}
            </span>
          ) : null}
          {row.type === "event" && row.event.summary ? (
            <span className="mt-1 line-clamp-2 block text-meta leading-relaxed text-ink-soft">
              {row.event.summary}
            </span>
          ) : null}
          <span className="mt-1 block text-meta leading-snug text-ink-faint">
            {rowMeta(map, row)}
          </span>
        </span>
      </button>
      <span className="sr-only">Order axis: {axisLabel(axis)}</span>
    </li>
  );
}

export function StoryMapTimeline({
  map,
  axis,
  onAxisChange,
  filters,
  onFiltersChange,
  onResetFilters,
  selection,
  onSelect,
  searchInputRef,
  tableView,
  onToggleTableView,
  onOpenScenesAndEvents,
}: {
  map: StoryMap;
  axis: StoryMapAxis;
  onAxisChange: (axis: StoryMapAxis) => void;
  filters: StoryMapTimelineFilters;
  onFiltersChange: (next: StoryMapTimelineFilters) => void;
  onResetFilters: () => void;
  selection: StoryMapSelection | null;
  onSelect: (selection: StoryMapSelection) => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
  tableView: boolean;
  onToggleTableView: () => void;
  onOpenScenesAndEvents: () => void;
}) {
  const { ordered, unplaced } = timelineItems(map, filters, axis);
  const allRows = [...ordered, ...unplaced];
  const sceneRows = allRows.filter(
    (row): row is StoryMapTimelineRowWithOrder & { type: "scene" } => row.type === "scene",
  );
  const eventRows = allRows.filter(
    (row): row is StoryMapTimelineRowWithOrder & { type: "event" } => row.type === "event",
  );
  const activeFilters = timelineFiltersActive(filters);
  const totalItems = map.scenes.length + map.events.length;
  const selectedId = selection && selection.type !== "relationship" ? selection.id : null;
  const selectedType = selection && selection.type !== "relationship" ? selection.type : null;
  const scopeOptions: Array<{ value: StoryMapItemScope; label: string }> = [
    { value: "all", label: "Scenes and events" },
    { value: "scenes", label: "Scenes only" },
    { value: "events", label: "Events only" },
  ];

  const renderRow = (row: StoryMapTimelineRowWithOrder) => (
    <TimelineRow
      key={`${row.type}-${row.id}`}
      map={map}
      row={row}
      axis={axis}
      selected={selectedType === row.type && selectedId === row.id}
      onSelect={() => onSelect({ type: row.type, id: row.id })}
    />
  );

  if (totalItems === 0) {
    return (
      <div className="border border-dashed border-rule px-5 py-9 text-center">
        <CalendarClock className="mx-auto h-6 w-6 text-ink-faint" aria-hidden="true" />
        <p className="mt-2 font-serif text-lg text-ink">No scenes or events yet.</p>
        <p className="mx-auto mt-1 max-w-lg text-sm leading-relaxed text-ink-soft">
          Mark scenes and enter events in Scenes &amp; events. Set story, reveal, or manuscript
          order on each record to place it on the timeline.
        </p>
        <Button size="sm" variant="outline" className="mt-4" onClick={onOpenScenesAndEvents}>
          Open scenes &amp; events
        </Button>
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <p className="text-meta leading-relaxed text-ink-soft">
        Scenes and events placed by authored order. Story, reveal, and manuscript order stay
        independent; missing values remain visible under No order set.
      </p>

      <div
        role="group"
        aria-label="Timeline order axis"
        className="mt-3 inline-flex flex-wrap border border-rule bg-paper-raised p-0.5"
      >
        {STORY_MAP_AXES.map((entry) => (
          <button
            key={entry.value}
            type="button"
            aria-pressed={axis === entry.value}
            onClick={() => onAxisChange(entry.value)}
            className={`border px-2.5 py-1.5 font-mono text-micro uppercase tracking-[0.09em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion ${
              axis === entry.value
                ? "border-ink bg-ink text-paper"
                : "border-transparent text-ink-soft hover:text-ink"
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>

      <div className="mt-3 space-y-3">
        <div>
          <label htmlFor="story-map-timeline-search" className="eyebrow block text-ink-soft">
            Search timeline
          </label>
          <div className="mt-1 flex items-center gap-2">
            <input
              ref={searchInputRef}
              id="story-map-timeline-search"
              type="search"
              value={filters.search}
              onChange={(event) => onFiltersChange({ ...filters, search: event.target.value })}
              placeholder="Search scene or event titles and summaries"
              autoComplete="off"
              className="h-9 min-w-0 max-w-md flex-1 border border-rule bg-paper-raised px-2 text-sm text-ink placeholder:text-ink-faint focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion"
            />
            <span className="shrink-0 whitespace-nowrap text-meta text-ink-faint">
              Press / to search.
            </span>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="text-meta text-ink-soft">
            <span className="eyebrow block text-ink-soft">Items</span>
            <select
              value={filters.scope}
              onChange={(event) =>
                onFiltersChange({
                  ...filters,
                  scope: event.target.value as StoryMapItemScope,
                })
              }
              className={selectClass}
            >
              {scopeOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-meta text-ink-soft">
            <span className="eyebrow block text-ink-soft">Frame</span>
            <select
              value={filters.frameId}
              onChange={(event) => onFiltersChange({ ...filters, frameId: event.target.value })}
              className={selectClass}
            >
              <option value="all">All frames</option>
              {map.frames.map((frame) => (
                <option key={frame.id} value={frame.id}>
                  {frame.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-meta text-ink-soft">
            <span className="eyebrow block text-ink-soft">Timeline</span>
            <select
              value={filters.timelineId}
              onChange={(event) => onFiltersChange({ ...filters, timelineId: event.target.value })}
              className={selectClass}
            >
              <option value="all">All timelines</option>
              <option value="none">No timeline</option>
              {map.timelines.map((timeline) => (
                <option key={timeline.id} value={timeline.id}>
                  {timeline.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-meta text-ink-soft" aria-live="polite">
          Showing {allRows.length} of {totalItems} items by {axisLabel(axis).toLowerCase()}
        </p>
        <div className="flex flex-wrap items-center gap-1">
          {activeFilters && allRows.length > 0 ? (
            <Button size="sm" variant="quiet" onClick={onResetFilters}>
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset filters
            </Button>
          ) : null}
          <Button size="sm" variant="outline" aria-pressed={tableView} onClick={onToggleTableView}>
            <Table2 className="h-3 w-3" aria-hidden="true" />
            {tableView ? "Show timeline" : "Table view"}
          </Button>
        </div>
      </div>

      {allRows.length === 0 ? (
        <div className="mt-4 border border-dashed border-rule px-4 py-8 text-center">
          <p className="font-serif text-lg text-ink">No scenes or events match these filters.</p>
          <p className="mt-1 text-sm text-ink-soft">
            Clear the search or filters to see the rest of the timeline.
          </p>
          <Button size="sm" variant="outline" className="mt-3" onClick={onResetFilters}>
            Reset filters
          </Button>
        </div>
      ) : tableView ? (
        <div className="mt-4 space-y-4">
          <StoryMapItemsTable
            title="Scenes"
            emptyLabel="No scenes in this view."
            rows={sceneRows}
            map={map}
            axis={axis}
            selectedId={selectedType === "scene" ? selectedId : null}
            onSelect={onSelect}
          />
          <StoryMapItemsTable
            title="Events"
            emptyLabel="No events in this view."
            rows={eventRows}
            map={map}
            axis={axis}
            selectedId={selectedType === "event" ? selectedId : null}
            onSelect={onSelect}
          />
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {ordered.length > 0 ? (
            <ol className="space-y-2" aria-label={`Ordered timeline by ${axisLabel(axis)}`}>
              {ordered.map(renderRow)}
            </ol>
          ) : null}
          {unplaced.length > 0 ? (
            <section aria-labelledby="story-map-unplaced-heading">
              <h4 id="story-map-unplaced-heading" className="eyebrow text-ink">
                No order set · {unplaced.length}
              </h4>
              <p className="mt-1 text-meta leading-relaxed text-ink-soft">
                These records have no {axisLabel(axis).toLowerCase()} value. Edit the scene or event
                to place it on the timeline.
              </p>
              <ol
                className="mt-2 space-y-2"
                aria-label={`Unplaced timeline items without ${axisLabel(axis)}`}
              >
                {unplaced.map(renderRow)}
              </ol>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}

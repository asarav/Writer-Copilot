import { useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from "react";
import type { EntitySummary, StoryMap } from "@writer-copilot/contracts";
import { RotateCcw, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  entityKindLabel,
  entityKindOptions,
  filterGraph,
  graphFiltersActive,
  graphGridDimensions,
  layoutGraphNodes,
  relationshipEndpointLabel,
  relationshipKindOptions,
  reviewLabel,
  type StoryMapGraphFilters,
  type StoryMapSelection,
} from "@/features/workspace/story-map-model";
import { StoryMapRelationshipTable } from "@/features/workspace/story-map-tables";

const selectClass =
  "mt-1 h-9 w-full border border-rule bg-paper-raised px-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion";

function GraphNodeButton({
  entity,
  x,
  y,
  selected,
  tabbable,
  buttonRef,
  onClick,
  onFocus,
  onKeyDown,
}: {
  entity: EntitySummary;
  x: number;
  y: number;
  selected: boolean;
  tabbable: boolean;
  buttonRef: (node: HTMLButtonElement | null) => void;
  onClick: () => void;
  onFocus: () => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      tabIndex={tabbable ? 0 : -1}
      aria-pressed={selected}
      onClick={onClick}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      style={{ left: `${x}%`, top: `${y}%` }}
      className={`absolute z-10 w-[7.5rem] max-w-[42%] -translate-x-1/2 -translate-y-1/2 border px-2 py-1.5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion sm:w-[8.75rem] ${
        selected
          ? "border-vermilion bg-paper text-ink shadow-lift"
          : "border-rule-strong bg-paper-raised text-ink hover:border-ink"
      }`}
    >
      <span className="block font-mono text-micro uppercase tracking-[0.08em] text-ink-faint">
        {entityKindLabel(entity.kind)}
      </span>
      <span className="mt-0.5 block break-words font-serif text-meta leading-tight">
        {entity.name}
      </span>
    </button>
  );
}

export function StoryMapGraph({
  map,
  filters,
  onFiltersChange,
  onResetFilters,
  selection,
  onSelect,
  searchInputRef,
  tableView,
  onToggleTableView,
}: {
  map: StoryMap;
  filters: StoryMapGraphFilters;
  onFiltersChange: (next: StoryMapGraphFilters) => void;
  onResetFilters: () => void;
  selection: StoryMapSelection | null;
  onSelect: (selection: StoryMapSelection) => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
  tableView: boolean;
  onToggleTableView: () => void;
}) {
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const nodeRefs = useRef(new Map<string, HTMLButtonElement>());
  const { entities, relationships } = filterGraph(map, filters);
  const layouts = layoutGraphNodes(entities);
  const positions = new Map(layouts.map((layout) => [layout.entity.id, layout]));
  const kinds = entityKindOptions(map.entities);
  const relationKinds = relationshipKindOptions(map.relationships);
  const selectedEntityId = selection?.type === "entity" ? selection.id : null;
  const selectedRelationshipId = selection?.type === "relationship" ? selection.id : null;
  const activeFocusId = entities.some((entity) => entity.id === focusedId)
    ? focusedId
    : entities.some((entity) => entity.id === selectedEntityId)
      ? selectedEntityId
      : (entities[0]?.id ?? null);
  const activeFilters = graphFiltersActive(filters);
  const { rows } = graphGridDimensions(entities.length);

  const focusNode = (entityId: string) => {
    setFocusedId(entityId);
    nodeRefs.current.get(entityId)?.focus();
  };

  const handleNodeKeyDown = (index: number, event: ReactKeyboardEvent<HTMLButtonElement>) => {
    let next: number;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      next = (index + 1) % entities.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      next = (index - 1 + entities.length) % entities.length;
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = entities.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const target = entities[next];
    if (target) focusNode(target.id);
  };

  return (
    <div className="min-w-0">
      <p className="text-meta leading-relaxed text-ink-soft">
        Only saved relationships are drawn; chronology is not treated as cause. The layout is
        deterministic and read-only.
      </p>

      <div className="mt-3 space-y-3">
        <div>
          <label htmlFor="story-map-search" className="eyebrow block text-ink-soft">
            Search graph
          </label>
          <div className="mt-1 flex items-center gap-2">
            <input
              ref={searchInputRef}
              id="story-map-search"
              type="search"
              value={filters.search}
              onChange={(event) => onFiltersChange({ ...filters, search: event.target.value })}
              placeholder="Search entities by name"
              autoComplete="off"
              className="h-9 min-w-0 max-w-sm flex-1 border border-rule bg-paper-raised px-2 text-sm text-ink placeholder:text-ink-faint focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion"
            />
            <span className="shrink-0 whitespace-nowrap text-meta text-ink-faint">
              Press / to search.
            </span>
          </div>
        </div>
        <div className="grid items-end gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-meta text-ink-soft">
            <span className="eyebrow block text-ink-soft">Entity kind</span>
            <select
              value={filters.entityKind}
              onChange={(event) =>
                onFiltersChange({
                  ...filters,
                  entityKind: event.target.value as StoryMapGraphFilters["entityKind"],
                })
              }
              className={selectClass}
            >
              <option value="all">All kinds</option>
              {kinds.map((kind) => (
                <option key={kind} value={kind}>
                  {entityKindLabel(kind)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-meta text-ink-soft">
            <span className="eyebrow block text-ink-soft">Relationship kind</span>
            <select
              value={filters.relationshipKind}
              onChange={(event) =>
                onFiltersChange({ ...filters, relationshipKind: event.target.value })
              }
              className={selectClass}
            >
              <option value="all">All relationship kinds</option>
              {relationKinds.map((kind) => (
                <option key={kind} value={kind}>
                  {kind}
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
          Showing {entities.length} of {map.entities.length} entities · {relationships.length} of{" "}
          {map.relationships.length} relationships
        </p>
        <div className="flex flex-wrap items-center gap-1">
          {activeFilters && entities.length > 0 ? (
            <Button size="sm" variant="quiet" onClick={onResetFilters}>
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset filters
            </Button>
          ) : null}
          <Button size="sm" variant="outline" aria-pressed={tableView} onClick={onToggleTableView}>
            <Table2 className="h-3 w-3" aria-hidden="true" />
            {tableView ? "Show graph" : "Table view"}
          </Button>
        </div>
      </div>

      {entities.length === 0 ? (
        <div className="mt-4 border border-dashed border-rule px-4 py-8 text-center">
          <p className="font-serif text-lg text-ink">No entities match these filters.</p>
          <p className="mt-1 text-sm text-ink-soft">
            Clear the search or filters to see the rest of the story graph.
          </p>
          <Button size="sm" variant="outline" className="mt-3" onClick={onResetFilters}>
            Reset filters
          </Button>
        </div>
      ) : tableView ? (
        <div className="mt-4">
          <StoryMapRelationshipTable
            map={map}
            relationships={relationships}
            selectedId={selectedRelationshipId}
            onSelect={(id) => onSelect({ type: "relationship", id })}
          />
        </div>
      ) : (
        <>
          <div
            role="group"
            aria-label="Story graph"
            className="relative mt-4 overflow-hidden border border-rule bg-paper/60"
            style={{ height: `${Math.max(300, rows * 104 + 100)}px` }}
          >
            <svg
              className="absolute inset-0 h-full w-full"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {relationships.map((relationship) => {
                const source = positions.get(relationship.source.id);
                const target = positions.get(relationship.target.id);
                if (!source || !target) return null;
                const selected = selectedRelationshipId === relationship.id;
                const connected =
                  selectedEntityId === relationship.source.id ||
                  selectedEntityId === relationship.target.id;
                return (
                  <line
                    key={relationship.id}
                    x1={source.x}
                    y1={source.y}
                    x2={target.x}
                    y2={target.y}
                    stroke={selected ? "var(--color-vermilion)" : "var(--color-rule-strong)"}
                    strokeWidth={selected ? 2 : connected ? 1.6 : 1.1}
                    strokeOpacity={selected || connected ? 0.95 : 0.65}
                    strokeDasharray={relationship.reviewStatus === "rejected" ? "4 4" : undefined}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}
            </svg>
            {layouts.map(({ entity, x, y }, index) => (
              <GraphNodeButton
                key={entity.id}
                entity={entity}
                x={x}
                y={y}
                selected={selectedEntityId === entity.id}
                tabbable={activeFocusId === entity.id}
                buttonRef={(node) => {
                  if (node) nodeRefs.current.set(entity.id, node);
                  else nodeRefs.current.delete(entity.id);
                }}
                onClick={() => {
                  setFocusedId(entity.id);
                  onSelect({ type: "entity", id: entity.id });
                }}
                onFocus={() => setFocusedId(entity.id)}
                onKeyDown={(event) => handleNodeKeyDown(index, event)}
              />
            ))}
          </div>
          <p className="mt-1.5 text-meta text-ink-faint">
            Use arrow keys to move between nodes, then Enter to inspect. Edges are also listed in
            Connections and in Table view.
          </p>

          <section aria-labelledby="story-map-connections-heading" className="mt-4">
            <h4 id="story-map-connections-heading" className="eyebrow text-ink">
              Connections · {relationships.length}
            </h4>
            {relationships.length === 0 ? (
              <p className="mt-2 border border-dashed border-rule px-3 py-3 text-sm text-ink-soft">
                No saved relationships match these filters. Add a relationship from an entity record
                to connect nodes.
              </p>
            ) : (
              <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {relationships.map((relationship) => (
                  <li key={relationship.id} className="min-w-0">
                    <button
                      type="button"
                      aria-pressed={selectedRelationshipId === relationship.id}
                      onClick={() => onSelect({ type: "relationship", id: relationship.id })}
                      className={`w-full border px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion ${
                        selectedRelationshipId === relationship.id
                          ? "border-vermilion bg-vermilion/[0.06]"
                          : "border-rule bg-paper-raised/60 hover:border-rule-strong"
                      }`}
                    >
                      <span className="block break-words text-meta leading-snug text-ink">
                        {relationship.label} · {relationshipEndpointLabel(relationship)}
                      </span>
                      <span className="mt-0.5 block font-mono text-micro uppercase tracking-[0.08em] text-ink-faint">
                        {relationship.relationKind} · {reviewLabel(relationship.reviewStatus)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

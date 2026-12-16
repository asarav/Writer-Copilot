import type {
  EntityKind,
  EntityRelationship,
  EntitySummary,
  FactReviewStatus,
  NarrativeEvent,
  NarrativeOrder,
  Scene,
  StoryMap,
} from "@writer-copilot/contracts";
import { FRAME_LABELS, KIND_LABELS, REVIEW_LABELS } from "@/features/workspace/entity-model";

export type StoryMapSection = "graph" | "timeline" | "structure" | "map";
export type StoryMapAxis = "storyOrder" | "revealOrder" | "manuscriptOrder";
export type StoryMapItemScope = "all" | "scenes" | "events";

export type StoryMapSelection =
  | { type: "entity"; id: string }
  | { type: "relationship"; id: string }
  | { type: "scene"; id: string }
  | { type: "event"; id: string };

export interface StoryMapGraphFilters {
  entityKind: "all" | EntityKind;
  relationshipKind: "all" | string;
  frameId: "all" | string;
  timelineId: "all" | "none" | string;
  search: string;
}

export interface StoryMapTimelineFilters {
  scope: StoryMapItemScope;
  frameId: "all" | string;
  timelineId: "all" | "none" | string;
  search: string;
}

export const EMPTY_GRAPH_FILTERS: StoryMapGraphFilters = {
  entityKind: "all",
  relationshipKind: "all",
  frameId: "all",
  timelineId: "all",
  search: "",
};

export const EMPTY_TIMELINE_FILTERS: StoryMapTimelineFilters = {
  scope: "all",
  frameId: "all",
  timelineId: "all",
  search: "",
};

export const STORY_MAP_AXES: Array<{ value: StoryMapAxis; label: string; short: string }> = [
  { value: "storyOrder", label: "Story order", short: "Story" },
  { value: "revealOrder", label: "Reveal order", short: "Reveal" },
  { value: "manuscriptOrder", label: "Manuscript order", short: "Manuscript" },
];

export function axisLabel(axis: StoryMapAxis): string {
  return STORY_MAP_AXES.find((entry) => entry.value === axis)?.label ?? "Story order";
}

export function frameLabel(map: StoryMap, frameId: string | null): string {
  if (!frameId) return "No frame";
  const frame = map.frames.find((entry) => entry.id === frameId);
  return frame?.label ?? "Unknown frame";
}

export function timelineLabel(map: StoryMap, timelineId: string | null): string {
  if (!timelineId) return "No timeline";
  const timeline = map.timelines.find((entry) => entry.id === timelineId);
  return timeline?.label ?? "Unknown timeline";
}

export function reviewLabel(status: FactReviewStatus | EntityRelationship["reviewStatus"]): string {
  return REVIEW_LABELS[status as FactReviewStatus] ?? status;
}

export function relationshipEndpointLabel(relationship: EntityRelationship): string {
  const arrow = relationship.direction === "symmetric" ? "↔" : "→";
  return `${relationship.source.name} ${arrow} ${relationship.target.name}`;
}

export function relationshipText(relationship: EntityRelationship): string {
  return `${relationship.label} · ${relationshipEndpointLabel(relationship)}`;
}

export function entityKindLabel(kind: EntityKind): string {
  return KIND_LABELS[kind];
}

export function relationshipKindOptions(relationships: EntityRelationship[]): string[] {
  return [...new Set(relationships.map((entry) => entry.relationKind))].sort((left, right) =>
    left.localeCompare(right),
  );
}

export function entityKindOptions(entities: EntitySummary[]): EntityKind[] {
  const present = new Set(entities.map((entry) => entry.kind));
  return (Object.keys(KIND_LABELS) as EntityKind[]).filter((kind) => present.has(kind));
}

export function filterGraph(
  map: StoryMap,
  filters: StoryMapGraphFilters,
): { entities: EntitySummary[]; relationships: EntityRelationship[] } {
  const query = filters.search.trim().toLocaleLowerCase();
  const entities = map.entities
    .filter(
      (entity) =>
        (filters.entityKind === "all" || entity.kind === filters.entityKind) &&
        (!query || entity.name.toLocaleLowerCase().includes(query)),
    )
    .sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id));
  const activeIds = new Set(entities.map((entity) => entity.id));
  const selectedFrame =
    filters.frameId === "all"
      ? undefined
      : map.frames.find((frame) => frame.id === filters.frameId);
  const selectedTimeline =
    filters.timelineId === "all" || filters.timelineId === "none"
      ? undefined
      : map.timelines.find((timeline) => timeline.id === filters.timelineId);
  const relationships = map.relationships
    .filter((relationship) => {
      if (!activeIds.has(relationship.source.id) || !activeIds.has(relationship.target.id)) {
        return false;
      }
      if (
        filters.relationshipKind !== "all" &&
        relationship.relationKind !== filters.relationshipKind
      ) {
        return false;
      }
      if (selectedFrame && relationship.frame !== selectedFrame.kind) return false;
      if (filters.timelineId === "none" && relationship.timeline?.trim()) return false;
      if (
        selectedTimeline &&
        (relationship.timeline ?? "").trim().toLocaleLowerCase() !==
          selectedTimeline.label.trim().toLocaleLowerCase()
      ) {
        return false;
      }
      return true;
    })
    .sort(
      (left, right) =>
        left.relationKind.localeCompare(right.relationKind) ||
        left.label.localeCompare(right.label) ||
        left.id.localeCompare(right.id),
    );
  return { entities, relationships };
}

export function graphFiltersActive(filters: StoryMapGraphFilters): boolean {
  return (
    filters.entityKind !== "all" ||
    filters.relationshipKind !== "all" ||
    filters.frameId !== "all" ||
    filters.timelineId !== "all" ||
    filters.search.trim().length > 0
  );
}

export function timelineFiltersActive(filters: StoryMapTimelineFilters): boolean {
  return (
    filters.scope !== "all" ||
    filters.frameId !== "all" ||
    filters.timelineId !== "all" ||
    filters.search.trim().length > 0
  );
}

export interface GraphNodeLayout {
  entity: EntitySummary;
  x: number;
  y: number;
}

/** Deterministic grid shape shared by the layout and the panel height. */
export function graphGridDimensions(count: number): { columns: number; rows: number } {
  if (count <= 0) return { columns: 1, rows: 1 };
  const columns = count <= 4 ? 2 : 3;
  return { columns, rows: Math.ceil(count / columns) };
}

/** Deterministic grid positions derived only from the current filtered order. */
export function layoutGraphNodes(entities: EntitySummary[]): GraphNodeLayout[] {
  const count = entities.length;
  if (count === 0) return [];
  if (count === 1) return [{ entity: entities[0]!, x: 50, y: 50 }];
  const { columns, rows } = graphGridDimensions(count);
  const xStep = columns === 1 ? 0 : 68 / (columns - 1);
  const yStep = rows === 1 ? 0 : 72 / (rows - 1);
  return entities.map((entity, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    return {
      entity,
      x: 16 + column * xStep,
      y: rows === 1 ? 50 : 14 + row * yStep,
    };
  });
}

export type StoryMapTimelineRowWithOrder =
  | {
      type: "scene";
      id: string;
      title: string;
      scene: Scene;
      order: number | null;
      frameId: string;
      timelineId: string | null;
      reviewStatus: FactReviewStatus;
    }
  | {
      type: "event";
      id: string;
      title: string;
      event: NarrativeEvent;
      order: number | null;
      frameId: string;
      timelineId: string | null;
      reviewStatus: FactReviewStatus;
    };

function sceneRow(scene: Scene): StoryMapTimelineRowWithOrder {
  return {
    type: "scene",
    id: scene.id,
    title: scene.title,
    scene,
    order: null,
    frameId: scene.frameId,
    timelineId: scene.timelineId,
    reviewStatus: scene.reviewStatus,
  };
}

function eventRow(event: NarrativeEvent): StoryMapTimelineRowWithOrder {
  return {
    type: "event",
    id: event.id,
    title: event.title,
    event,
    order: null,
    frameId: event.frameId,
    timelineId: event.timelineId,
    reviewStatus: event.reviewStatus,
  };
}

export function orderValue(order: NarrativeOrder, axis: StoryMapAxis): number | null {
  return order[axis];
}

export function timelineItems(
  map: StoryMap,
  filters: StoryMapTimelineFilters,
  axis: StoryMapAxis,
): { ordered: StoryMapTimelineRowWithOrder[]; unplaced: StoryMapTimelineRowWithOrder[] } {
  const query = filters.search.trim().toLocaleLowerCase();
  const rows: StoryMapTimelineRowWithOrder[] = [];
  const matches = (
    title: string,
    summary: string,
    frameId: string,
    timelineId: string | null,
  ): boolean =>
    (filters.frameId === "all" || frameId === filters.frameId) &&
    (filters.timelineId === "all" ||
      (filters.timelineId === "none" ? !timelineId : timelineId === filters.timelineId)) &&
    (!query ||
      title.toLocaleLowerCase().includes(query) ||
      summary.toLocaleLowerCase().includes(query));
  if (filters.scope !== "events") {
    for (const scene of map.scenes) {
      if (matches(scene.title, scene.summary, scene.frameId, scene.timelineId)) {
        rows.push({ ...sceneRow(scene), order: orderValue(scene.order, axis) });
      }
    }
  }
  if (filters.scope !== "scenes") {
    for (const event of map.events) {
      if (matches(event.title, event.summary, event.frameId, event.timelineId)) {
        rows.push({ ...eventRow(event), order: orderValue(event.order, axis) });
      }
    }
  }
  const byTitleThenKind = (
    left: StoryMapTimelineRowWithOrder,
    right: StoryMapTimelineRowWithOrder,
  ) =>
    left.title.localeCompare(right.title) ||
    left.type.localeCompare(right.type) ||
    left.id.localeCompare(right.id);
  const ordered = rows
    .filter((row) => row.order !== null)
    .sort((left, right) => left.order! - right.order! || byTitleThenKind(left, right));
  const unplaced = rows.filter((row) => row.order === null).sort(byTitleThenKind);
  return { ordered, unplaced };
}

export function resolveStoryMapSelection(
  selection: StoryMapSelection | null,
  map: StoryMap,
): StoryMapSelection | null {
  if (!selection) return null;
  if (selection.type === "entity") {
    return map.entities.some((entity) => entity.id === selection.id) ? selection : null;
  }
  if (selection.type === "relationship") {
    return map.relationships.some((relationship) => relationship.id === selection.id)
      ? selection
      : null;
  }
  if (selection.type === "scene") {
    return map.scenes.some((scene) => scene.id === selection.id) ? selection : null;
  }
  return map.events.some((event) => event.id === selection.id) ? selection : null;
}

export function frameKindLabel(kind: EntityRelationship["frame"]): string {
  return FRAME_LABELS[kind];
}

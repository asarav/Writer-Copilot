import type { EntityRelationship, StoryMap } from "@writer-copilot/contracts";
import {
  axisLabel,
  frameKindLabel,
  frameLabel,
  relationshipEndpointLabel,
  reviewLabel,
  timelineLabel,
  type StoryMapAxis,
  type StoryMapTimelineRowWithOrder,
} from "@/features/workspace/story-map-model";

const cellClass = "border-t border-rule/70 px-2.5 py-2 align-top text-meta text-ink";
const headClass =
  "whitespace-nowrap px-2.5 pb-2 text-left font-mono text-micro uppercase tracking-[0.09em] text-ink-faint";

export function StoryMapRelationshipTable({
  map,
  relationships,
  selectedId,
  onSelect,
}: {
  map: StoryMap;
  relationships: EntityRelationship[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div
      role="region"
      aria-label="Relationships table"
      tabIndex={0}
      className="scroll-thin overflow-x-auto border border-rule focus-visible:outline-2 focus-visible:outline-vermilion"
    >
      <table className="w-full min-w-[36rem] border-collapse text-left">
        <caption className="sr-only">
          Saved relationships, read-only table fallback for the story graph
        </caption>
        <thead>
          <tr>
            <th scope="col" className={headClass}>
              Relationship
            </th>
            <th scope="col" className={headClass}>
              Kind
            </th>
            <th scope="col" className={headClass}>
              Frame
            </th>
            <th scope="col" className={headClass}>
              Timeline
            </th>
            <th scope="col" className={headClass}>
              Review
            </th>
          </tr>
        </thead>
        <tbody>
          {relationships.length === 0 ? (
            <tr>
              <td colSpan={5} className={`${cellClass} text-ink-soft`}>
                No saved relationships match these filters.
              </td>
            </tr>
          ) : (
            relationships.map((relationship) => (
              <tr key={relationship.id}>
                <td className={cellClass}>
                  <button
                    type="button"
                    aria-pressed={selectedId === relationship.id}
                    onClick={() => onSelect(relationship.id)}
                    className="text-left font-medium text-ink underline decoration-rule-strong underline-offset-2 hover:decoration-vermilion focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion"
                  >
                    {relationship.label} · {relationshipEndpointLabel(relationship)}
                  </button>
                </td>
                <td className={cellClass}>{relationship.relationKind}</td>
                <td className={cellClass}>{frameKindLabel(relationship.frame)}</td>
                <td className={cellClass}>{relationship.timeline?.trim() || "No timeline"}</td>
                <td className={cellClass}>{reviewLabel(relationship.reviewStatus)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <p className="sr-only">
        Frames: {map.frames.length}; timelines: {map.timelines.length}.
      </p>
    </div>
  );
}

export function StoryMapItemsTable({
  title,
  emptyLabel,
  rows,
  map,
  axis,
  selectedId,
  onSelect,
}: {
  title: string;
  emptyLabel: string;
  rows: StoryMapTimelineRowWithOrder[];
  map: StoryMap;
  axis: StoryMapAxis;
  selectedId: string | null;
  onSelect: (selection: { type: "scene" | "event"; id: string }) => void;
}) {
  return (
    <div
      role="region"
      aria-label={`${title} table`}
      tabIndex={0}
      className="scroll-thin overflow-x-auto border border-rule focus-visible:outline-2 focus-visible:outline-vermilion"
    >
      <table className="w-full min-w-[40rem] border-collapse text-left">
        <caption className="sr-only">
          {title}, read-only table fallback for the timeline ordered by {axisLabel(axis)}
        </caption>
        <thead>
          <tr>
            <th scope="col" className={headClass}>
              {title.replace(/s$/, "")}
            </th>
            <th scope="col" className={headClass}>
              {axisLabel(axis)}
            </th>
            <th scope="col" className={headClass}>
              Frame
            </th>
            <th scope="col" className={headClass}>
              Timeline
            </th>
            <th scope="col" className={headClass}>
              Review
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={5} className={`${cellClass} text-ink-soft`}>
                {emptyLabel}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={`${row.type}-${row.id}`}>
                <td className={cellClass}>
                  <button
                    type="button"
                    aria-pressed={selectedId === row.id}
                    onClick={() => onSelect({ type: row.type, id: row.id })}
                    className="text-left font-medium text-ink underline decoration-rule-strong underline-offset-2 hover:decoration-vermilion focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion"
                  >
                    {row.title}
                  </button>
                </td>
                <td className={cellClass}>{row.order === null ? "No order set" : row.order}</td>
                <td className={cellClass}>{frameLabel(map, row.frameId)}</td>
                <td className={cellClass}>{timelineLabel(map, row.timelineId)}</td>
                <td className={cellClass}>{reviewLabel(row.reviewStatus)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

import { describe, expect, it } from "vitest";
import type { EntitySummary } from "@writer-copilot/contracts";
import { graphGridDimensions, layoutGraphNodes } from "@/features/workspace/story-map-model";

function entities(count: number): EntitySummary[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `entity-${index}`,
    name: `Entity ${String(index).padStart(2, "0")}`,
    kind: "character",
  })) as EntitySummary[];
}

describe("story map graph layout", () => {
  it("keeps every node inside the panel bounds for small and large graphs", () => {
    for (const count of [1, 2, 4, 5, 9, 12]) {
      const layout = layoutGraphNodes(entities(count));
      const { columns, rows } = graphGridDimensions(count);
      expect(layout).toHaveLength(count);
      expect(rows * columns).toBeGreaterThanOrEqual(count);
      const points = new Set<string>();
      for (const node of layout) {
        expect(node.x).toBeGreaterThanOrEqual(16);
        expect(node.x).toBeLessThanOrEqual(84);
        expect(node.y).toBeGreaterThanOrEqual(14);
        expect(node.y).toBeLessThanOrEqual(86);
        points.add(`${node.x},${node.y}`);
      }
      expect(points.size).toBe(count);
    }
  });

  it("uses two columns for up to four nodes and three columns after that", () => {
    expect(layoutGraphNodes(entities(4)).map(({ x, y }) => [x, y])).toEqual([
      [16, 14],
      [84, 14],
      [16, 86],
      [84, 86],
    ]);
    expect(layoutGraphNodes(entities(5)).map(({ x, y }) => [x, y])).toEqual([
      [16, 14],
      [50, 14],
      [84, 14],
      [16, 86],
      [50, 86],
    ]);
    expect(graphGridDimensions(5)).toEqual({ columns: 3, rows: 2 });
    expect(graphGridDimensions(10)).toEqual({ columns: 3, rows: 4 });
  });
});

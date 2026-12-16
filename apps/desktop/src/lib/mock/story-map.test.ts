import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StoryMap, WorkspaceSnapshot } from "@writer-copilot/contracts";
import { STORY_GRAPH_IDS } from "@/lib/mock/story-graph";

type Invoke = (command: string, args?: unknown) => Promise<unknown>;
let invoke: Invoke;

async function freshBackend() {
  vi.resetModules();
  localStorage.clear();
  const module = await import("@/lib/mock/mock-backend");
  invoke = module.mockInvoke;
}

async function openDemoProject(): Promise<WorkspaceSnapshot> {
  await invoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
  return (await invoke("get_workspace")) as WorkspaceSnapshot;
}

beforeEach(async () => {
  await freshBackend();
});

describe("mock get_story_map", () => {
  it("returns the seeded active story graph deterministically", async () => {
    await openDemoProject();
    const first = (await invoke("get_story_map")) as StoryMap;
    expect(first.entities.map((entity) => entity.name)).toEqual([
      "Ivo Marrow",
      "Saltmere",
      "The Harbour Office",
      "The Inland Road",
      "The Salt Boat",
    ]);
    expect(first.relationships).toHaveLength(4);
    expect(first.scenes).toHaveLength(1);
    expect(first.events).toHaveLength(1);
    expect(first.scenes[0]?.location?.name).toBe("Saltmere");
    expect(first.events[0]?.location?.name).toBe("Saltmere");
    expect(first.relationships.every((relationship) => relationship.evidence.length === 0)).toBe(
      true,
    );

    const second = (await invoke("get_story_map")) as StoryMap;
    expect(second).toEqual(first);
  });

  it("keeps evidence, excludes archived records, and removes dangling relationships", async () => {
    const workspace = await openDemoProject();
    const document = workspace.documents[0]!;
    const revisions = (await invoke("list_revisions", {
      documentId: document.id,
    })) as Array<{ id: string }>;
    const created = (await invoke("create_relationship", {
      input: {
        sourceEntityId: STORY_GRAPH_IDS.cartographer,
        targetEntityId: STORY_GRAPH_IDS.harbour,
        relationKind: "residence",
        label: "lives in",
        inverseLabel: "home of",
        direction: "directed",
        frame: "objective",
        timeline: null,
        validFrom: null,
        validTo: null,
        confidence: null,
      },
    })) as { id: string };
    await invoke("link_relationship_evidence", {
      input: {
        relationshipId: created.id,
        documentId: document.id,
        revisionId: revisions[0]!.id,
        blockIndex: 0,
        charStart: null,
        charEnd: null,
      },
    });

    let map = (await invoke("get_story_map")) as StoryMap;
    const withEvidence = map.relationships.find((relationship) => relationship.id === created.id);
    expect(withEvidence?.evidence).toHaveLength(1);
    expect(withEvidence?.evidence[0]?.excerpt).toContain("The tide went out at dawn");

    const createdRelationship = map.relationships.find(
      (relationship) => relationship.id === created.id,
    )!;
    await invoke("archive_relationship", { relationshipId: created.id });
    await invoke("archive_entity", { entityId: STORY_GRAPH_IDS.office });

    map = (await invoke("get_story_map")) as StoryMap;
    expect(map.entities.map((entity) => entity.name)).not.toContain("The Harbour Office");
    expect(
      map.relationships.some((relationship) => relationship.id === createdRelationship.id),
    ).toBe(false);
    expect(
      map.relationships.some(
        (relationship) =>
          relationship.source.id === STORY_GRAPH_IDS.office ||
          relationship.target.id === STORY_GRAPH_IDS.office,
      ),
    ).toBe(false);
    expect(map.relationships.map((relationship) => relationship.id).sort()).toEqual(
      [STORY_GRAPH_IDS.built, STORY_GRAPH_IDS.moored].sort(),
    );
  });

  it("returns an empty snapshot for a new project without demo records", async () => {
    await openDemoProject();
    await invoke("create_project", {
      input: { name: "Clean map project", parentDirectory: "~" },
    });
    const map = (await invoke("get_story_map")) as StoryMap;
    expect(map.frames).toHaveLength(1);
    expect(map.entities).toEqual([]);
    expect(map.relationships).toEqual([]);
    expect(map.scenes).toEqual([]);
    expect(map.events).toEqual([]);
  });
});

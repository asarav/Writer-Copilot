import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LocationMap, LocationMapPlacement } from "@writer-copilot/contracts";
import { LOCATION_MAP_IDS } from "@/lib/mock/location-map";
import { STORY_GRAPH_IDS } from "@/lib/mock/story-graph";

type Invoke = (command: string, args?: unknown) => Promise<unknown>;
type StoredProject = {
  name: string;
  databaseSchemaVersion?: number;
  locationMapPlacements?: Array<{ entityId: string; regionLabel: string }>;
  entities?: Array<{ id: string; name: string; kind: string; status: string }>;
  worldProfiles?: Array<{ entityId: string; archivedAt: string | null }>;
};
type StoredState = { currentId: string | null; projects: StoredProject[] };

const STORAGE_KEY = "writer-copilot.mock.v1";
const DEMO_PATH = "~/Documents/Writer Copilot/The Cartographer's Daughter";
let invoke: Invoke;

async function freshBackend(storage?: string) {
  vi.resetModules();
  localStorage.clear();
  if (storage !== undefined) localStorage.setItem(STORAGE_KEY, storage);
  const module = await import("@/lib/mock/mock-backend");
  invoke = module.mockInvoke;
}

async function reloadBackend() {
  vi.resetModules();
  const module = await import("@/lib/mock/mock-backend");
  invoke = module.mockInvoke;
}

async function openDemoProject() {
  await invoke("open_project", { path: DEMO_PATH });
}

async function getMap(): Promise<LocationMap> {
  return (await invoke("get_location_map")) as LocationMap;
}

function storedState(): StoredState {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as StoredState;
}

function storedDemo(): StoredProject {
  const project = storedState().projects.find(
    (entry) => entry.name === "The Cartographer's Daughter",
  );
  if (!project) throw new Error("Demo project should be stored.");
  return project;
}

beforeEach(async () => {
  await freshBackend();
  await openDemoProject();
});

describe("location map mock parity", () => {
  it("seeds demo locations, inheritance, profiles, links, and evidence deterministically", async () => {
    const map = await getMap();
    expect(map.locations.map((location) => location.entity.name)).toEqual([
      "Saltmere",
      "The Inland Road",
    ]);

    const saltmere = map.locations.find(
      (location) => location.entity.id === STORY_GRAPH_IDS.harbour,
    )!;
    expect(saltmere.effectiveRegion).toBe("Saltmere");
    expect(saltmere.explicitRegion).toBeNull();
    expect(saltmere.depth).toBe(0);
    expect(saltmere.path.map((entry) => entry.name)).toEqual(["Saltmere"]);
    expect(saltmere.parent).toBeNull();
    expect(saltmere.children.map((entry) => entry.name)).toEqual(["The Inland Road"]);
    expect(saltmere.profile?.id).toBe(LOCATION_MAP_IDS.saltmereProfile);
    expect(saltmere.profile?.evidence).toHaveLength(1);
    expect(saltmere.profile?.evidence[0]?.id).toBe(LOCATION_MAP_IDS.saltmereEvidence);
    expect(saltmere.organizations.map((entry) => entry.name)).toEqual(["The Harbour Office"]);
    expect(saltmere.scenes.map((scene) => scene.title)).toEqual(["The return"]);
    expect(saltmere.events.map((event) => event.title)).toEqual(["The boat returns"]);
    expect(saltmere.transitions).toEqual([]);

    const inland = map.locations.find(
      (location) => location.entity.id === STORY_GRAPH_IDS.inlandRoad,
    )!;
    expect(inland.effectiveRegion).toBe("Saltmere");
    expect(inland.explicitRegion).toBeNull();
    expect(inland.depth).toBe(1);
    expect(inland.path.map((entry) => entry.name)).toEqual(["Saltmere", "The Inland Road"]);
    expect(inland.parent?.name).toBe("Saltmere");
    expect(inland.children).toEqual([]);
    expect(inland.profile?.id).toBe(LOCATION_MAP_IDS.inlandRoadProfile);
    expect(inland.organizations).toEqual([]);
    expect(inland.scenes).toEqual([]);
    expect(inland.events).toEqual([]);

    expect(await getMap()).toEqual(map);
  });

  it("saves overrides, clears back to derivation, and never changes source records", async () => {
    const entitiesBefore = await invoke("list_entities", {
      filter: { query: null, kind: null },
    });
    const profilesBefore = await invoke("get_world_profile", {
      entityId: STORY_GRAPH_IDS.inlandRoad,
    });
    const scenesBefore = await invoke("list_scenes", { documentId: null });
    const eventsBefore = await invoke("list_events");
    const transitionsBefore = await invoke("list_world_transitions", {
      entityId: STORY_GRAPH_IDS.harbour,
    });

    const saved = (await invoke("save_location_map_placement", {
      input: { entityId: STORY_GRAPH_IDS.inlandRoad, regionLabel: "  The   coast  " },
    })) as LocationMapPlacement;
    expect(saved.regionLabel).toBe("The coast");
    expect(saved.entityId).toBe(STORY_GRAPH_IDS.inlandRoad);

    let map = await getMap();
    const inland = map.locations.find(
      (location) => location.entity.id === STORY_GRAPH_IDS.inlandRoad,
    )!;
    expect(inland.explicitRegion).toBe("The coast");
    expect(inland.effectiveRegion).toBe("The coast");

    const updated = (await invoke("save_location_map_placement", {
      input: { entityId: STORY_GRAPH_IDS.inlandRoad, regionLabel: "The inland" },
    })) as LocationMapPlacement;
    expect(updated.createdAt).toBe(saved.createdAt);
    expect(updated.regionLabel).toBe("The inland");

    await invoke("clear_location_map_placement", { entityId: STORY_GRAPH_IDS.inlandRoad });
    map = await getMap();
    const restored = map.locations.find(
      (location) => location.entity.id === STORY_GRAPH_IDS.inlandRoad,
    )!;
    expect(restored.explicitRegion).toBeNull();
    expect(restored.effectiveRegion).toBe("Saltmere");

    await expect(
      invoke("clear_location_map_placement", { entityId: STORY_GRAPH_IDS.inlandRoad }),
    ).rejects.toThrow("This location has no saved region to clear.");

    expect(await invoke("list_entities", { filter: { query: null, kind: null } })).toEqual(
      entitiesBefore,
    );
    expect(await invoke("get_world_profile", { entityId: STORY_GRAPH_IDS.inlandRoad })).toEqual(
      profilesBefore,
    );
    expect(await invoke("list_scenes", { documentId: null })).toEqual(scenesBefore);
    expect(await invoke("list_events")).toEqual(eventsBefore);
    expect(await invoke("list_world_transitions", { entityId: STORY_GRAPH_IDS.harbour })).toEqual(
      transitionsBefore,
    );
  });

  it("validates targets and region labels, and isolates projects", async () => {
    await expect(
      invoke("save_location_map_placement", {
        input: { entityId: STORY_GRAPH_IDS.inlandRoad, regionLabel: "   " },
      }),
    ).rejects.toThrow("Enter a region name before saving.");
    await expect(
      invoke("save_location_map_placement", {
        input: { entityId: STORY_GRAPH_IDS.inlandRoad, regionLabel: "x".repeat(81) },
      }),
    ).rejects.toThrow("Region names must be 80 characters or fewer.");
    await expect(
      invoke("save_location_map_placement", {
        input: { entityId: STORY_GRAPH_IDS.inlandRoad, regionLabel: "bad\u0007label" },
      }),
    ).rejects.toThrow("Region names must not contain control characters.");
    await expect(
      invoke("save_location_map_placement", {
        input: { entityId: STORY_GRAPH_IDS.cartographer, regionLabel: "The coast" },
      }),
    ).rejects.toThrow("Choose an active location from this project.");
    await expect(
      invoke("save_location_map_placement", {
        input: { entityId: "missing-location", regionLabel: "The coast" },
      }),
    ).rejects.toThrow("That location no longer exists in this project.");

    await invoke("archive_entity", { entityId: STORY_GRAPH_IDS.inlandRoad });
    let map = await getMap();
    expect(map.locations.map((location) => location.entity.name)).toEqual(["Saltmere"]);
    await expect(
      invoke("save_location_map_placement", {
        input: { entityId: STORY_GRAPH_IDS.inlandRoad, regionLabel: "The coast" },
      }),
    ).rejects.toThrow("Choose an active location from this project.");

    await invoke("create_project", {
      input: { name: "Clean map project", parentDirectory: "~" },
    });
    map = await getMap();
    expect(map.locations).toEqual([]);
    await expect(
      invoke("save_location_map_placement", {
        input: { entityId: STORY_GRAPH_IDS.harbour, regionLabel: "The coast" },
      }),
    ).rejects.toThrow("That location no longer exists in this project.");

    await openDemoProject();
    expect((await getMap()).locations.map((location) => location.entity.name)).toEqual([
      "Saltmere",
    ]);
  });

  it("migrates schema 20 to schema 23 once, seeds only the demo, and preserves placements", async () => {
    const legacy = storedState();
    const legacyProject = legacy.projects.find(
      (entry) => entry.name === "The Cartographer's Daughter",
    )!;
    legacyProject.databaseSchemaVersion = 20;
    delete legacyProject.locationMapPlacements;
    legacyProject.entities = legacyProject.entities?.filter(
      (entity) => entity.id !== STORY_GRAPH_IDS.inlandRoad,
    );
    legacyProject.worldProfiles = legacyProject.worldProfiles?.filter(
      (profile) =>
        profile.entityId !== STORY_GRAPH_IDS.harbour &&
        profile.entityId !== STORY_GRAPH_IDS.office &&
        profile.entityId !== STORY_GRAPH_IDS.inlandRoad,
    );
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));
    await reloadBackend();
    await openDemoProject();

    const migrated = await getMap();
    expect(migrated.locations.map((location) => location.entity.name)).toEqual([
      "Saltmere",
      "The Inland Road",
    ]);
    expect(storedDemo().databaseSchemaVersion).toBe(24);

    await invoke("save_location_map_placement", {
      input: { entityId: STORY_GRAPH_IDS.inlandRoad, regionLabel: "The coast" },
    });
    await reloadBackend();
    await openDemoProject();
    const reloaded = await getMap();
    expect(
      reloaded.locations.find((location) => location.entity.id === STORY_GRAPH_IDS.inlandRoad)
        ?.explicitRegion,
    ).toBe("The coast");

    await invoke("create_project", {
      input: { name: "Empty old book", parentDirectory: "~" },
    });
    const emptyState = storedState();
    const emptyProject = emptyState.projects.find((entry) => entry.name === "Empty old book")!;
    expect(emptyProject.databaseSchemaVersion).toBe(24);
    expect(emptyProject.locationMapPlacements).toEqual([]);
    expect((await getMap()).locations).toEqual([]);
  });
});

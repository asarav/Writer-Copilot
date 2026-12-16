import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  NarrativeEvent,
  NarrativeStructure,
  Scene,
  VisualBoard,
} from "@writer-copilot/contracts";
import { BOARD_IDS, excerptFrom } from "@/lib/mock/boards";
import { SAMPLE_IDS } from "@/lib/mock/assets";
import { STORY_GRAPH_IDS } from "@/lib/mock/story-graph";

type Invoke = (command: string, args?: unknown) => Promise<unknown>;
type StoredBoard = VisualBoard & { items: Array<Record<string, unknown>> };
type StoredProject = {
  id: string;
  name: string;
  databaseSchemaVersion?: number;
  visualAssets?: Array<{ id: string; title: string }>;
  visualBoards?: StoredBoard[];
  entities?: Array<{ id: string; name: string }>;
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

async function listBoards(): Promise<VisualBoard[]> {
  return (await invoke("list_visual_boards")) as VisualBoard[];
}

async function createBoard(
  title: string,
  boardKind: "canon" | "mood" = "mood",
): Promise<VisualBoard> {
  return (await invoke("create_visual_board", {
    input: { title, description: "Test board", boardKind },
  })) as VisualBoard;
}

async function createEntity(name: string): Promise<string> {
  const entity = (await invoke("create_entity", {
    input: { name, kind: "character", description: `${name} description` },
  })) as { id: string };
  return entity.id;
}

async function addItem(
  boardId: string,
  itemType: VisualBoard["items"][number]["itemType"],
  targetId: string,
  overrides: Partial<{
    size: "standard" | "wide" | "tall";
    groupLabel: string | null;
    note: string;
  }> = {},
): Promise<VisualBoard> {
  return (await invoke("add_visual_board_item", {
    input: {
      boardId,
      itemType,
      targetId,
      size: overrides.size ?? "standard",
      groupLabel: overrides.groupLabel ?? null,
      note: overrides.note ?? "",
    },
  })) as VisualBoard;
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

describe("visual board mock parity", () => {
  it("seeds a canon board and a mood board in stable order", async () => {
    const boards = await listBoards();
    expect(boards.map((board) => board.title)).toEqual([
      "Saltmere mood board",
      "Saltmere visual canon",
    ]);
    const canon = boards.find((board) => board.id === BOARD_IDS.canon)!;
    expect(canon.boardKind).toBe("canon");
    expect(canon.items.map((item) => item.title)).toEqual([
      "Mara at the tideline",
      "Saltmere",
      "The return",
      "The boat returns",
    ]);
    expect(canon.items[0]!.asset).toMatchObject({
      assetType: "character",
      lifecycleStatus: "approved",
      publicationStatus: "approved",
      fileAvailable: true,
    });
    const mood = boards.find((board) => board.id === BOARD_IDS.mood)!;
    expect(mood.boardKind).toBe("mood");
    expect(mood.items.map((item) => item.title)).toEqual([
      "Chart of the missing road",
      "The house that moved",
      "The Harbour Office",
    ]);
    expect(mood.items[0]!.asset?.lifecycleStatus).toBe("reference");
    expect(mood.items[0]!.groupLabel).toBe("Maps");
    expect(storedDemo().databaseSchemaVersion).toBe(23);
  });

  it("creates, updates, lists, and deletes boards without touching targets", async () => {
    const created = await createBoard("  beta board  ");
    expect(created.title).toBe("beta board");
    expect(created.boardKind).toBe("mood");
    await createBoard("Alpha board", "canon");
    const listed = await listBoards();
    expect(listed.map((board) => board.title)).toEqual([
      "Alpha board",
      "beta board",
      "Saltmere mood board",
      "Saltmere visual canon",
    ]);

    const updated = (await invoke("update_visual_board", {
      input: { boardId: created.id, title: "Beta board", description: "Updated notes" },
    })) as VisualBoard;
    expect(updated.title).toBe("Beta board");
    expect(updated.description).toBe("Updated notes");
    expect(updated.boardKind).toBe("mood");

    await expect(
      invoke("create_visual_board", {
        input: { title: "  ", description: "", boardKind: "mood" },
      }),
    ).rejects.toThrow("Enter a board title before saving.");
    await expect(
      invoke("create_visual_board", {
        input: { title: "x".repeat(201), description: "", boardKind: "mood" },
      }),
    ).rejects.toThrow("Board title must be 200 characters or fewer.");
    await expect(
      invoke("update_visual_board", {
        input: { boardId: created.id, title: "Ok", description: "x".repeat(2001) },
      }),
    ).rejects.toThrow("Board description must be 2000 characters or fewer.");

    const assetsBefore = await invoke("list_visual_assets");
    const entitiesBefore = await invoke("list_entities", {
      filter: { query: null, kind: null },
    });
    const scenesBefore = await invoke("list_scenes", { documentId: null });
    const eventsBefore = await invoke("list_events");
    await invoke("delete_visual_board", { boardId: BOARD_IDS.canon });
    expect((await listBoards()).some((board) => board.id === BOARD_IDS.canon)).toBe(false);
    expect(await invoke("list_visual_assets")).toEqual(assetsBefore);
    expect(await invoke("list_entities", { filter: { query: null, kind: null } })).toEqual(
      entitiesBefore,
    );
    expect(await invoke("list_scenes", { documentId: null })).toEqual(scenesBefore);
    expect(await invoke("list_events")).toEqual(eventsBefore);
    await expect(invoke("delete_visual_board", { boardId: BOARD_IDS.canon })).rejects.toThrow(
      "That board no longer exists in this project.",
    );
  });

  it("resolves all five item types and truncates long excerpts", async () => {
    const board = await createBoard("All item types", "canon");
    const structure = (await invoke("get_narrative_structure")) as NarrativeStructure;
    const meaning = (await invoke("save_meaning_record", {
      input: {
        meaningRecordId: null,
        kind: "theme",
        title: "Homecoming",
        statement: "Return changes what home means.",
        labels: [],
        frameId: structure.defaultFrameId,
        timelineId: null,
        validFrom: null,
        validTo: null,
        certainty: "likely",
        targets: [],
      },
    })) as { id: string };
    const scenes = (await invoke("list_scenes", { documentId: null })) as Scene[];
    const events = (await invoke("list_events")) as NarrativeEvent[];
    const longEntity = (await invoke("create_entity", {
      input: { name: "Long note", kind: "concept", description: "word ".repeat(100) },
    })) as { id: string };
    let current = board;
    current = await addItem(current.id, "visualAsset", SAMPLE_IDS.character, {
      size: "wide",
      groupLabel: " People ",
      note: "  Opening look  ",
    });
    current = (await invoke("add_visual_board_item", {
      input: {
        boardId: current.id,
        itemType: "entity",
        targetId: STORY_GRAPH_IDS.harbour,
        size: "tall",
        groupLabel: null,
        note: "",
      },
    })) as VisualBoard;
    current = await addItem(current.id, "scene", scenes[0]!.id);
    current = await addItem(current.id, "event", events[0]!.id);
    current = await addItem(current.id, "meaningRecord", meaning.id);
    current = await addItem(current.id, "entity", longEntity.id);
    expect(current.items.map((item) => item.itemType)).toEqual([
      "visualAsset",
      "entity",
      "scene",
      "event",
      "meaningRecord",
      "entity",
    ]);
    expect(current.items[0]).toMatchObject({
      title: "Mara at the tideline",
      size: "wide",
      groupLabel: "People",
      note: "Opening look",
      archived: false,
      unavailable: false,
    });
    expect(current.items[0]!.asset?.fileAvailable).toBe(true);
    expect(current.items[1]).toMatchObject({
      title: "Saltmere",
      size: "tall",
      excerpt: "The harbour village where every map in the house is wrong in the same place.",
    });
    expect(current.items[2]!.title).toBe("The return");
    expect(current.items[3]!.title).toBe("The boat returns");
    expect(current.items[4]).toMatchObject({
      title: "Homecoming",
      excerpt: "Return changes what home means.",
    });
    const excerpt = current.items[5]!.excerpt;
    expect([...excerpt]).toHaveLength(240);
    expect(excerpt.endsWith("…")).toBe(true);
    expect(excerptFrom("  one   two  ")).toBe("one two");
  });

  it("enforces canon and mood asset rules, superseded assets, duplicates, and validation", async () => {
    const canon = await createBoard("Strict canon", "canon");
    await expect(addItem(canon.id, "visualAsset", SAMPLE_IDS.map)).rejects.toThrow(
      "Only canon-approved visual assets can be added to a visual canon board.",
    );
    await expect(addItem(canon.id, "visualAsset", SAMPLE_IDS.character)).resolves.toMatchObject({
      id: canon.id,
    });
    await expect(addItem(canon.id, "visualAsset", SAMPLE_IDS.character)).rejects.toThrow(
      "That item is already on this board.",
    );
    await expect(
      invoke("add_visual_board_item", {
        input: {
          boardId: canon.id,
          itemType: "visualAsset",
          targetId: SAMPLE_IDS.map,
          size: "enormous",
          groupLabel: null,
          note: "",
        },
      }),
    ).rejects.toThrow("Choose a valid board item size.");
    await expect(
      invoke("add_visual_board_item", {
        input: {
          boardId: canon.id,
          itemType: "entity",
          targetId: "missing",
          size: "standard",
          groupLabel: null,
          note: "",
        },
      }),
    ).rejects.toThrow("Choose a story entity from this project.");
    await expect(
      addItem(canon.id, "entity", STORY_GRAPH_IDS.harbour, { groupLabel: "x".repeat(81) }),
    ).rejects.toThrow("Group label must be 80 characters or fewer.");
    await expect(
      addItem(canon.id, "entity", STORY_GRAPH_IDS.harbour, { note: "x".repeat(1001) }),
    ).rejects.toThrow("Item note must be 1000 characters or fewer.");

    const mood = await createBoard("Loose mood", "mood");
    await expect(addItem(mood.id, "visualAsset", SAMPLE_IDS.map)).resolves.toMatchObject({
      id: mood.id,
    });
    await invoke("set_visual_asset_lifecycle", {
      input: { assetId: SAMPLE_IDS.character, status: "superseded" },
    });
    await expect(addItem(mood.id, "visualAsset", SAMPLE_IDS.character)).rejects.toThrow(
      "Superseded visual assets cannot be added to a board.",
    );
    const listedMood = (await listBoards()).find((entry) => entry.id === mood.id)!;
    expect(listedMood.items[0]!.asset?.lifecycleStatus).toBe("reference");
  });

  it("rejects archived targets on add and labels archived and missing targets on read", async () => {
    const entityId = await createEntity("Archived candidate");
    const board = await createBoard("Archive check");
    await addItem(board.id, "entity", entityId);
    await invoke("archive_entity", { entityId });
    await expect(addItem(board.id, "entity", entityId)).rejects.toThrow(
      "Archived records cannot be added to a board.",
    );
    const archived = (await listBoards()).find((entry) => entry.id === board.id)!;
    expect(archived.items[0]).toMatchObject({ archived: true, unavailable: false });

    const removedId = await createEntity("Removed from project");
    await addItem(board.id, "entity", removedId);
    const state = storedState();
    const project = state.projects.find((entry) => entry.id === state.currentId)!;
    project.entities = project.entities?.filter((entity) => entity.id !== removedId);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    await reloadBackend();
    await openDemoProject();
    const reloaded = (await listBoards()).find((entry) => entry.id === board.id)!;
    expect(reloaded.items[1]).toMatchObject({
      title: "Unavailable record",
      excerpt: "This record is no longer available in the project.",
      unavailable: true,
      archived: false,
    });
  });

  it("updates, reorders within groups, enforces boundaries, and removes items", async () => {
    const board = await createBoard("Ordering");
    const first = await createEntity("First");
    const second = await createEntity("Second");
    const third = await createEntity("Third");
    let current = await addItem(board.id, "entity", first, { groupLabel: "People" });
    current = await addItem(current.id, "entity", second, { groupLabel: "People" });
    current = await addItem(current.id, "entity", third, { groupLabel: "Places" });
    const firstItem = current.items[0]!;
    const secondItem = current.items[1]!;
    const thirdItem = current.items[2]!;

    await expect(
      invoke("move_visual_board_item", {
        input: { itemId: firstItem.id, direction: "earlier" },
      }),
    ).rejects.toThrow("This item is already first in its group.");
    const moved = (await invoke("move_visual_board_item", {
      input: { itemId: firstItem.id, direction: "later" },
    })) as VisualBoard;
    expect(moved.items.map((item) => item.title)).toEqual(["Second", "First", "Third"]);
    expect(moved.items[0]!.id).toBe(secondItem.id);
    expect(moved.items[1]!.id).toBe(firstItem.id);
    await expect(
      invoke("move_visual_board_item", {
        input: { itemId: firstItem.id, direction: "later" },
      }),
    ).rejects.toThrow("This item is already last in its group.");
    await expect(
      invoke("move_visual_board_item", {
        input: { itemId: thirdItem.id, direction: "later" },
      }),
    ).rejects.toThrow("This item is already last in its group.");

    const updated = (await invoke("update_visual_board_item", {
      input: {
        itemId: secondItem.id,
        size: "tall",
        groupLabel: "Places",
        note: "  Moved to places  ",
      },
    })) as VisualBoard;
    expect(updated.items.find((item) => item.id === secondItem.id)).toMatchObject({
      size: "tall",
      groupLabel: "Places",
      note: "Moved to places",
    });
    const removed = (await invoke("remove_visual_board_item", {
      itemId: firstItem.id,
    })) as VisualBoard;
    expect(removed.items.map((item) => item.id)).not.toContain(firstItem.id);
    expect(removed.items).toHaveLength(2);
    await expect(
      invoke("update_visual_board_item", {
        input: { itemId: firstItem.id, size: "standard", groupLabel: null, note: "" },
      }),
    ).rejects.toThrow("That board item no longer exists in this project.");
  });

  it("caps a board at 100 items", async () => {
    const board = await createBoard("Full board");
    const state = storedState();
    const project = state.projects.find((entry) => entry.id === state.currentId)!;
    const stored = project.visualBoards!.find((entry) => entry.id === board.id)!;
    for (let index = 0; index < 100; index += 1) {
      stored.items.push({
        id: `fake-item-${index}`,
        itemType: "entity",
        targetId: `fake-target-${index}`,
        size: "standard",
        groupLabel: null,
        note: "",
        sortOrder: index,
        createdAt: "now",
        updatedAt: "now",
      });
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    await reloadBackend();
    await openDemoProject();
    await expect(addItem(board.id, "entity", STORY_GRAPH_IDS.harbour)).rejects.toThrow(
      "A board can hold up to 100 items.",
    );
  });

  it("isolates boards and targets by project", async () => {
    await invoke("create_project", {
      input: { name: "Other book", parentDirectory: "~" },
    });
    expect(await listBoards()).toEqual([]);
    await expect(
      invoke("add_visual_board_item", {
        input: {
          boardId: BOARD_IDS.canon,
          itemType: "entity",
          targetId: STORY_GRAPH_IDS.harbour,
          size: "standard",
          groupLabel: null,
          note: "",
        },
      }),
    ).rejects.toThrow("That board no longer exists in this project.");
    await openDemoProject();
    expect(await listBoards()).toHaveLength(2);
  });

  it("migrates schema 19 to schema 23 once, seeds only the demo, and preserves existing boards", async () => {
    const legacy = storedState();
    const legacyProject = legacy.projects.find(
      (entry) => entry.name === "The Cartographer's Daughter",
    )!;
    legacyProject.databaseSchemaVersion = 19;
    delete legacyProject.visualBoards;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));
    await reloadBackend();
    await openDemoProject();
    expect((await listBoards()).map((board) => board.id)).toEqual([
      BOARD_IDS.mood,
      BOARD_IDS.canon,
    ]);
    expect(storedDemo().databaseSchemaVersion).toBe(23);

    const cleared = storedState();
    const clearedProject = cleared.projects.find(
      (entry) => entry.name === "The Cartographer's Daughter",
    )!;
    clearedProject.visualBoards = [];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleared));
    await reloadBackend();
    await openDemoProject();
    expect(await listBoards()).toEqual([]);

    await invoke("create_project", {
      input: { name: "Empty old book", parentDirectory: "~" },
    });
    const emptyState = storedState();
    const emptyProject = emptyState.projects.find((entry) => entry.name === "Empty old book")!;
    expect(emptyProject.databaseSchemaVersion).toBe(23);
    expect(emptyProject.visualBoards).toEqual([]);
  });
});

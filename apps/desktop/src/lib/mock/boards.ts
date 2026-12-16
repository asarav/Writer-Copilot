import type {
  AddVisualBoardItemInput,
  CreateVisualBoardInput,
  MoveVisualBoardItemInput,
  UpdateVisualBoardInput,
  UpdateVisualBoardItemInput,
  VisualAssetLifecycleStatus,
  VisualBoard,
  VisualBoardAssetRef,
  VisualBoardItem,
  VisualBoardItemSize,
  VisualBoardItemType,
  VisualBoardKind,
} from "@writer-copilot/contracts";
import { IpcError } from "@/lib/errors";
import { SAMPLE_IDS, type MockVisualAsset, type MockVisualAssetContent } from "@/lib/mock/assets";
import type { MockMeaningRecord } from "@/lib/mock/meaning";
import { newId, now } from "@/lib/mock/records";

export interface MockVisualBoardItem {
  id: string;
  itemType: VisualBoardItemType;
  targetId: string;
  size: VisualBoardItemSize;
  groupLabel: string | null;
  note: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface MockVisualBoard {
  id: string;
  title: string;
  description: string;
  boardKind: VisualBoardKind;
  items: MockVisualBoardItem[];
  createdAt: string;
  updatedAt: string;
}

interface BoardEntity {
  id: string;
  name: string;
  description: string;
  status: "active" | "archived";
}

interface BoardScene {
  id: string;
  title: string;
  summary: string;
  archivedAt: string | null;
}

interface BoardEvent {
  id: string;
  title: string;
  summary: string;
  archivedAt: string | null;
}

export interface VisualBoardProject {
  name: string;
  path?: string;
  createdAt: string;
  updatedAt: string;
  databaseSchemaVersion?: number;
  entities: BoardEntity[];
  scenes: BoardScene[];
  events: BoardEvent[];
  meaningRecords: MockMeaningRecord[];
  visualAssets: MockVisualAsset[];
  visualAssetContents?: Record<string, MockVisualAssetContent>;
  visualBoards?: MockVisualBoard[];
}

const BOARD_KINDS: VisualBoardKind[] = ["canon", "mood"];
const ITEM_TYPES: VisualBoardItemType[] = [
  "visualAsset",
  "entity",
  "scene",
  "event",
  "meaningRecord",
];
const ITEM_SIZES: VisualBoardItemSize[] = ["standard", "wide", "tall"];
const APPROVED_LIFECYCLES: VisualAssetLifecycleStatus[] = [
  "approved",
  "productionReady",
  "published",
];
const MAX_BOARD_ITEMS = 100;
const BOARD_IDS = {
  canon: "13000000-0000-7000-8000-000000000401",
  mood: "13000000-0000-7000-8000-000000000402",
} as const;

function hasDisallowedControl(text: string): boolean {
  return [...text].some((character) => {
    const code = character.codePointAt(0) ?? 0;
    return (code < 32 && code !== 9 && code !== 10 && code !== 13) || (code >= 127 && code <= 159);
  });
}
function boundedText(text: string, label: string, max: number): string {
  if ([...text].length > max) {
    throw new IpcError("validation_error", `${label} must be ${max} characters or fewer.`);
  }
  if (hasDisallowedControl(text)) {
    throw new IpcError("validation_error", `${label} must not contain control characters.`);
  }
  return text;
}

function boardTitle(value: string): string {
  const text = value.trim();
  if (!text) {
    throw new IpcError("validation_error", "Enter a board title before saving.");
  }
  return boundedText(text, "Board title", 200);
}

function boardDescription(value: string): string {
  return boundedText(value.trim(), "Board description", 2_000);
}

function groupLabel(value: string | null | undefined): string | null {
  const text = value?.trim() ?? "";
  if (!text) return null;
  return boundedText(text, "Group label", 80);
}

function itemNote(value: string): string {
  return boundedText(value.trim(), "Item note", 1_000);
}

function assertBoardKind(value: string): asserts value is VisualBoardKind {
  if (!BOARD_KINDS.includes(value as VisualBoardKind)) {
    throw new IpcError("validation_error", "Choose a valid board type.");
  }
}

function assertItemType(value: string): asserts value is VisualBoardItemType {
  if (!ITEM_TYPES.includes(value as VisualBoardItemType)) {
    throw new IpcError("validation_error", "Choose a valid board item type.");
  }
}

function assertItemSize(value: string): asserts value is VisualBoardItemSize {
  if (!ITEM_SIZES.includes(value as VisualBoardItemSize)) {
    throw new IpcError("validation_error", "Choose a valid board item size.");
  }
}

function isApproved(status: VisualAssetLifecycleStatus): boolean {
  return APPROVED_LIFECYCLES.includes(status);
}

export function excerptFrom(value: string): string {
  const normalized = value.trim().split(/\s+/).join(" ");
  const characters = [...normalized];
  if (characters.length <= 240) return normalized;
  return `${characters.slice(0, 239).join("")}…`;
}

function compareItems(left: MockVisualBoardItem, right: MockVisualBoardItem): number {
  return (
    left.sortOrder - right.sortOrder ||
    left.createdAt.localeCompare(right.createdAt) ||
    left.id.localeCompare(right.id)
  );
}

function board(project: VisualBoardProject, boardId: string): MockVisualBoard {
  const found = project.visualBoards?.find((entry) => entry.id === boardId);
  if (!found) {
    throw new IpcError("validation_error", "That board no longer exists in this project.");
  }
  return found;
}

function boardItem(project: VisualBoardProject, itemId: string): MockVisualBoardItem {
  for (const entry of project.visualBoards ?? []) {
    const item = entry.items.find((candidate) => candidate.id === itemId);
    if (item) return item;
  }
  throw new IpcError("validation_error", "That board item no longer exists in this project.");
}

function boardOfItem(project: VisualBoardProject, itemId: string): MockVisualBoard {
  const found = (project.visualBoards ?? []).find((entry) =>
    entry.items.some((item) => item.id === itemId),
  );
  if (!found) {
    throw new IpcError("validation_error", "That board item no longer exists in this project.");
  }
  return found;
}

function validateTarget(
  project: VisualBoardProject,
  boardKind: VisualBoardKind,
  itemType: VisualBoardItemType,
  targetId: string,
): void {
  if (!targetId) {
    throw new IpcError("validation_error", "Choose an item before adding it to the board.");
  }
  switch (itemType) {
    case "visualAsset": {
      const asset = project.visualAssets.find((entry) => entry.id === targetId);
      if (!asset) {
        throw new IpcError("validation_error", "Choose a visual asset from this project.");
      }
      if (asset.lifecycleStatus === "superseded") {
        throw new IpcError(
          "validation_error",
          "Superseded visual assets cannot be added to a board.",
        );
      }
      if (boardKind === "canon" && !isApproved(asset.lifecycleStatus)) {
        throw new IpcError(
          "validation_error",
          "Only canon-approved visual assets can be added to a visual canon board.",
        );
      }
      break;
    }
    case "entity": {
      const entity = project.entities.find((entry) => entry.id === targetId);
      if (!entity) {
        throw new IpcError("validation_error", "Choose a story entity from this project.");
      }
      if (entity.status !== "active") {
        throw new IpcError("validation_error", "Archived records cannot be added to a board.");
      }
      break;
    }
    case "scene": {
      const scene = project.scenes.find((entry) => entry.id === targetId);
      if (!scene) throw new IpcError("validation_error", "Choose a scene from this project.");
      if (scene.archivedAt) {
        throw new IpcError("validation_error", "Archived records cannot be added to a board.");
      }
      break;
    }
    case "event": {
      const event = project.events.find((entry) => entry.id === targetId);
      if (!event) throw new IpcError("validation_error", "Choose an event from this project.");
      if (event.archivedAt) {
        throw new IpcError("validation_error", "Archived records cannot be added to a board.");
      }
      break;
    }
    case "meaningRecord": {
      const record = project.meaningRecords.find((entry) => entry.id === targetId);
      if (!record) {
        throw new IpcError("validation_error", "Choose a meaning record from this project.");
      }
      if (record.archivedAt) {
        throw new IpcError("validation_error", "Archived records cannot be added to a board.");
      }
      break;
    }
  }
}

interface ResolvedTarget {
  title: string;
  excerpt: string;
  archived: boolean;
  unavailable: boolean;
  asset: VisualBoardAssetRef | null;
}

function missingTarget(): ResolvedTarget {
  return {
    title: "Unavailable record",
    excerpt: "This record is no longer available in the project.",
    archived: false,
    unavailable: true,
    asset: null,
  };
}

function resolveTarget(
  project: VisualBoardProject,
  itemType: VisualBoardItemType,
  targetId: string,
): ResolvedTarget {
  switch (itemType) {
    case "visualAsset": {
      const asset = project.visualAssets.find((entry) => entry.id === targetId);
      if (!asset) return missingTarget();
      return {
        title: asset.title,
        excerpt: excerptFrom(asset.description),
        archived: false,
        unavailable: false,
        asset: {
          assetType: asset.assetType,
          lifecycleStatus: asset.lifecycleStatus,
          publicationStatus: asset.publicationStatus,
          fileAvailable: Boolean(project.visualAssetContents?.[asset.id]),
          altText: asset.altText,
        },
      };
    }
    case "entity": {
      const entity = project.entities.find((entry) => entry.id === targetId);
      if (!entity) return missingTarget();
      return {
        title: entity.name,
        excerpt: excerptFrom(entity.description),
        archived: entity.status !== "active",
        unavailable: false,
        asset: null,
      };
    }
    case "scene": {
      const scene = project.scenes.find((entry) => entry.id === targetId);
      if (!scene) return missingTarget();
      return {
        title: scene.title,
        excerpt: excerptFrom(scene.summary),
        archived: Boolean(scene.archivedAt),
        unavailable: false,
        asset: null,
      };
    }
    case "event": {
      const event = project.events.find((entry) => entry.id === targetId);
      if (!event) return missingTarget();
      return {
        title: event.title,
        excerpt: excerptFrom(event.summary),
        archived: Boolean(event.archivedAt),
        unavailable: false,
        asset: null,
      };
    }
    case "meaningRecord": {
      const record = project.meaningRecords.find((entry) => entry.id === targetId);
      if (!record) return missingTarget();
      return {
        title: record.title,
        excerpt: excerptFrom(record.statement),
        archived: Boolean(record.archivedAt),
        unavailable: false,
        asset: null,
      };
    }
  }
}

function mockBoardItem(project: VisualBoardProject, item: MockVisualBoardItem): VisualBoardItem {
  const target = resolveTarget(project, item.itemType, item.targetId);
  return {
    id: item.id,
    itemType: item.itemType,
    targetId: item.targetId,
    title: target.title,
    excerpt: target.excerpt,
    archived: target.archived,
    unavailable: target.unavailable,
    asset: target.asset,
    size: item.size,
    groupLabel: item.groupLabel,
    note: item.note,
    sortOrder: item.sortOrder,
  };
}

function mockBoard(project: VisualBoardProject, entry: MockVisualBoard): VisualBoard {
  return {
    id: entry.id,
    title: entry.title,
    description: entry.description,
    boardKind: entry.boardKind,
    items: [...entry.items].sort(compareItems).map((item) => mockBoardItem(project, item)),
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };
}

export function listMockVisualBoards(project: VisualBoardProject): VisualBoard[] {
  return [...(project.visualBoards ?? [])]
    .sort(
      (left, right) =>
        left.title.localeCompare(right.title, undefined, { sensitivity: "base" }) ||
        left.createdAt.localeCompare(right.createdAt) ||
        left.id.localeCompare(right.id),
    )
    .map((entry) => mockBoard(project, entry));
}

export function createMockVisualBoard(
  project: VisualBoardProject,
  input: CreateVisualBoardInput,
): VisualBoard {
  assertBoardKind(input.boardKind);
  const title = boardTitle(input.title);
  const description = boardDescription(input.description);
  const timestamp = now();
  const entry: MockVisualBoard = {
    id: newId(),
    title,
    description,
    boardKind: input.boardKind,
    items: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  project.visualBoards ??= [];
  project.visualBoards.push(entry);
  project.updatedAt = timestamp;
  return mockBoard(project, entry);
}

export function updateMockVisualBoard(
  project: VisualBoardProject,
  input: UpdateVisualBoardInput,
): VisualBoard {
  const title = boardTitle(input.title);
  const description = boardDescription(input.description);
  const entry = board(project, input.boardId);
  const timestamp = now();
  entry.title = title;
  entry.description = description;
  entry.updatedAt = timestamp;
  project.updatedAt = timestamp;
  return mockBoard(project, entry);
}

export function deleteMockVisualBoard(project: VisualBoardProject, boardId: string): void {
  const entry = board(project, boardId);
  project.visualBoards = (project.visualBoards ?? []).filter((candidate) => candidate !== entry);
  project.updatedAt = now();
}

export function addMockVisualBoardItem(
  project: VisualBoardProject,
  input: AddVisualBoardItemInput,
): VisualBoard {
  assertItemType(input.itemType);
  assertItemSize(input.size);
  const targetId = input.targetId.trim();
  const label = groupLabel(input.groupLabel);
  const note = itemNote(input.note);
  const entry = board(project, input.boardId);
  validateTarget(project, entry.boardKind, input.itemType, targetId);
  if (entry.items.length >= MAX_BOARD_ITEMS) {
    throw new IpcError("validation_error", `A board can hold up to ${MAX_BOARD_ITEMS} items.`);
  }
  if (entry.items.some((item) => item.itemType === input.itemType && item.targetId === targetId)) {
    throw new IpcError("validation_error", "That item is already on this board.");
  }
  const timestamp = now();
  const nextOrder =
    entry.items.reduce((highest, item) => Math.max(highest, item.sortOrder), -1) + 1;
  entry.items.push({
    id: newId(),
    itemType: input.itemType,
    targetId,
    size: input.size,
    groupLabel: label,
    note,
    sortOrder: nextOrder,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  entry.updatedAt = timestamp;
  project.updatedAt = timestamp;
  return mockBoard(project, entry);
}

export function updateMockVisualBoardItem(
  project: VisualBoardProject,
  input: UpdateVisualBoardItemInput,
): VisualBoard {
  assertItemSize(input.size);
  const label = groupLabel(input.groupLabel);
  const note = itemNote(input.note);
  const item = boardItem(project, input.itemId);
  const entry = boardOfItem(project, input.itemId);
  const timestamp = now();
  item.size = input.size;
  item.groupLabel = label;
  item.note = note;
  item.updatedAt = timestamp;
  entry.updatedAt = timestamp;
  project.updatedAt = timestamp;
  return mockBoard(project, entry);
}

export function moveMockVisualBoardItem(
  project: VisualBoardProject,
  input: MoveVisualBoardItemInput,
): VisualBoard {
  const item = boardItem(project, input.itemId);
  const entry = boardOfItem(project, input.itemId);
  const entries = entry.items
    .filter((candidate) => candidate.groupLabel === item.groupLabel)
    .sort(compareItems);
  const index = entries.findIndex((candidate) => candidate.id === item.id);
  if (input.direction === "earlier" && index === 0) {
    throw new IpcError("validation_error", "This item is already first in its group.");
  }
  if (input.direction === "later" && index === entries.length - 1) {
    throw new IpcError("validation_error", "This item is already last in its group.");
  }
  const neighbor = input.direction === "earlier" ? entries[index - 1] : entries[index + 1];
  if (!neighbor) {
    throw new IpcError(
      "validation_error",
      `This item is already ${input.direction === "earlier" ? "first" : "last"} in its group.`,
    );
  }
  const timestamp = now();
  const previousOrder = item.sortOrder;
  item.sortOrder = neighbor.sortOrder;
  neighbor.sortOrder = previousOrder;
  item.updatedAt = timestamp;
  neighbor.updatedAt = timestamp;
  entry.updatedAt = timestamp;
  project.updatedAt = timestamp;
  return mockBoard(project, entry);
}

export function removeMockVisualBoardItem(
  project: VisualBoardProject,
  itemId: string,
): VisualBoard {
  const entry = boardOfItem(project, itemId);
  entry.items = entry.items.filter((item) => item.id !== itemId);
  const timestamp = now();
  entry.updatedAt = timestamp;
  project.updatedAt = timestamp;
  return mockBoard(project, entry);
}

function seedTimestamp(project: VisualBoardProject, offsetMs: number): string {
  const parsed = Date.parse(project.createdAt);
  const base = Number.isFinite(parsed) ? parsed : Date.parse("2026-01-01T00:00:00.000Z");
  return new Date(base + offsetMs).toISOString();
}

function pushSeedItem(
  entry: MockVisualBoard,
  project: VisualBoardProject,
  input: {
    id: string;
    itemType: VisualBoardItemType;
    targetId: string | undefined;
    groupLabel: string;
    note: string;
    size?: VisualBoardItemSize;
    offsetMs: number;
  },
): void {
  if (!input.targetId) return;
  const timestamp = seedTimestamp(project, input.offsetMs);
  entry.items.push({
    id: input.id,
    itemType: input.itemType,
    targetId: input.targetId,
    size: input.size ?? "standard",
    groupLabel: input.groupLabel,
    note: input.note,
    sortOrder: entry.items.length,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
}

export function seedMockVisualBoards(project: VisualBoardProject): void {
  project.visualBoards ??= [];
  if (project.visualBoards.length > 0) return;

  const asset = (sampleId: keyof typeof SAMPLE_IDS) =>
    project.visualAssets.find((entry) => entry.id === SAMPLE_IDS[sampleId])?.id;
  const entity = (name: string) =>
    project.entities.find((entry) => entry.name === name && entry.status === "active")?.id;
  const scene = (title: string) =>
    project.scenes.find((entry) => entry.title === title && !entry.archivedAt)?.id;
  const event = (title: string) =>
    project.events.find((entry) => entry.title === title && !entry.archivedAt)?.id;

  const canon: MockVisualBoard = {
    id: BOARD_IDS.canon,
    title: "Saltmere visual canon",
    description:
      "Approved look for Mara, Saltmere, and the opening return. Only canon-approved visual assets belong here.",
    boardKind: "canon",
    items: [],
    createdAt: seedTimestamp(project, 5_000),
    updatedAt: seedTimestamp(project, 7_000),
  };
  pushSeedItem(canon, project, {
    id: "13000000-0000-7000-8000-000000000411",
    itemType: "visualAsset",
    targetId: asset("character"),
    groupLabel: "People",
    note: "Mara's face and ink silhouette for the opening chapter.",
    offsetMs: 5_100,
  });
  pushSeedItem(canon, project, {
    id: "13000000-0000-7000-8000-000000000412",
    itemType: "entity",
    targetId: entity("Saltmere"),
    groupLabel: "Places",
    note: "Harbour tone: weathered paper, salt, and low tide.",
    size: "wide",
    offsetMs: 5_200,
  });
  pushSeedItem(canon, project, {
    id: "13000000-0000-7000-8000-000000000413",
    itemType: "scene",
    targetId: scene("The return"),
    groupLabel: "Story beats",
    note: "The first quiet beat before the harbour wakes.",
    offsetMs: 5_300,
  });
  pushSeedItem(canon, project, {
    id: "13000000-0000-7000-8000-000000000414",
    itemType: "event",
    targetId: event("The boat returns"),
    groupLabel: "Story beats",
    note: "Keel-up boat resting on the eelgrass flat.",
    offsetMs: 5_400,
  });

  const mood: MockVisualBoard = {
    id: BOARD_IDS.mood,
    title: "Saltmere mood board",
    description:
      "Exploratory images and references for Saltmere's mood. Unapproved assets are marked Not canon approved.",
    boardKind: "mood",
    items: [],
    createdAt: seedTimestamp(project, 6_000),
    updatedAt: seedTimestamp(project, 8_000),
  };
  pushSeedItem(mood, project, {
    id: "13000000-0000-7000-8000-000000000421",
    itemType: "visualAsset",
    targetId: asset("map"),
    groupLabel: "Maps",
    note: "Try the dashed inland road as a recurring mark.",
    offsetMs: 6_100,
  });
  pushSeedItem(mood, project, {
    id: "13000000-0000-7000-8000-000000000422",
    itemType: "visualAsset",
    targetId: asset("environment"),
    groupLabel: "Architecture",
    note: "Lighting and silhouette test for the harbour houses.",
    offsetMs: 6_200,
  });
  pushSeedItem(mood, project, {
    id: "13000000-0000-7000-8000-000000000423",
    itemType: "entity",
    targetId: entity("The Harbour Office"),
    groupLabel: "Places",
    note: "Stiff, salt-stained survey office.",
    offsetMs: 6_300,
  });

  project.visualBoards.push(canon, mood);
}

export function migrateMockVisualBoards(project: VisualBoardProject): void {
  project.visualBoards ??= [];
  const previous = project.databaseSchemaVersion;
  if (previous === undefined || previous < 20) {
    const demo =
      project.name === "The Cartographer's Daughter" ||
      Boolean(project.path?.endsWith("The Cartographer's Daughter"));
    if (project.visualBoards.length === 0 && demo) {
      seedMockVisualBoards(project);
    }
    project.databaseSchemaVersion = 20;
  }
}

export { BOARD_IDS };

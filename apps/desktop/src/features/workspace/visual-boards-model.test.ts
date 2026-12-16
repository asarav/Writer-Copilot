import { describe, expect, it } from "vitest";
import type { VisualAsset, VisualBoard, VisualBoardItem } from "@writer-copilot/contracts";
import {
  assetLifecycleIsApproved,
  boardAssetExploratory,
  boardAssetNeedsApprovalWarning,
  boardGroupLabels,
  boardItemSizeClass,
  canAddAssetToBoard,
  groupBoardItems,
  groupHeading,
} from "@/features/workspace/visual-boards-model";

function item(overrides: Partial<VisualBoardItem> = {}): VisualBoardItem {
  return {
    id: crypto.randomUUID(),
    itemType: "entity",
    targetId: "target",
    title: "Item",
    excerpt: "",
    archived: false,
    unavailable: false,
    asset: null,
    size: "standard",
    groupLabel: null,
    note: "",
    sortOrder: 0,
    ...overrides,
  };
}

function asset(overrides: Partial<VisualAsset> = {}): VisualAsset {
  return {
    id: crypto.randomUUID(),
    title: "Asset",
    assetType: "character",
    origin: "imported",
    lifecycleStatus: "reference",
    publicationStatus: "unreviewed",
    publicationNote: "",
    publicationReviewedAt: null,
    description: "",
    altText: null,
    filePath: "assets/images/asset/asset.png",
    originalFileName: "asset.png",
    contentHash: "a".repeat(64),
    mimeType: "image/png",
    byteSize: 1024,
    fileAvailable: true,
    sourceUrl: null,
    creator: null,
    attribution: null,
    license: null,
    restrictions: null,
    provider: null,
    model: null,
    prompt: null,
    generationSettings: null,
    createdAt: "now",
    updatedAt: "now",
    linkedEntities: [],
    ...overrides,
  };
}

describe("groupBoardItems", () => {
  it("sorts by position then id and orders groups by their first item", () => {
    const groups = groupBoardItems([
      item({ id: "c", targetId: "c", groupLabel: "Places", sortOrder: 2 }),
      item({ id: "b", targetId: "b", groupLabel: "Places", sortOrder: 1 }),
      item({ id: "a", targetId: "a", groupLabel: "People", sortOrder: 0 }),
    ]);
    expect(groups.map((group) => group.label)).toEqual(["People", "Places"]);
    expect(groups[1]?.items.map((entry) => entry.id)).toEqual(["b", "c"]);
    expect(groups[1]?.key).toBe("Places");
  });

  it("keeps ungrouped items together and breaks ties by id", () => {
    const groups = groupBoardItems([
      item({ id: "z", targetId: "z", sortOrder: 1 }),
      item({ id: "a", targetId: "a", sortOrder: 1 }),
      item({ id: "g", targetId: "g", groupLabel: "Group", sortOrder: 0 }),
    ]);
    expect(groups.map((group) => group.label)).toEqual(["Group", null]);
    expect(groups[1]?.key).toBe("");
    expect(groups[1]?.items.map((entry) => entry.id)).toEqual(["a", "z"]);
  });

  it("labels headings only when they help", () => {
    const named = { key: "People", label: "People", items: [] };
    const ungrouped = { key: "", label: null, items: [] };
    expect(groupHeading(named, 2)).toBe("People");
    expect(groupHeading(ungrouped, 2)).toBe("Ungrouped");
    expect(groupHeading(ungrouped, 1)).toBeNull();
  });
});

describe("boardItemSizeClass", () => {
  it("maps size presets to layout classes", () => {
    expect(boardItemSizeClass("standard")).toBe("");
    expect(boardItemSizeClass("wide")).toBe("md:col-span-2");
    expect(boardItemSizeClass("tall")).toBe("md:row-span-2");
  });
});

describe("asset rules and warnings", () => {
  const approvedAssetRef = {
    assetType: "character" as const,
    lifecycleStatus: "approved" as const,
    publicationStatus: "unreviewed" as const,
    fileAvailable: true,
    altText: null,
  };

  it("marks only non-approved mood assets as exploratory", () => {
    const exploratory = item({
      itemType: "visualAsset",
      asset: { ...approvedAssetRef, lifecycleStatus: "reference" },
    });
    expect(boardAssetExploratory("mood", exploratory)).toBe(true);
    expect(boardAssetExploratory("canon", exploratory)).toBe(false);
    expect(
      boardAssetExploratory("mood", item({ itemType: "visualAsset", asset: approvedAssetRef })),
    ).toBe(false);
    expect(boardAssetExploratory("mood", item({ itemType: "entity" }))).toBe(false);
  });

  it("warns when a canon-board asset loses approval", () => {
    const unapproved = item({
      itemType: "visualAsset",
      asset: { ...approvedAssetRef, lifecycleStatus: "candidate" },
    });
    expect(boardAssetNeedsApprovalWarning("canon", unapproved)).toBe(true);
    expect(boardAssetNeedsApprovalWarning("mood", unapproved)).toBe(false);
    expect(
      boardAssetNeedsApprovalWarning(
        "canon",
        item({ itemType: "visualAsset", asset: approvedAssetRef }),
      ),
    ).toBe(false);
    expect(boardAssetNeedsApprovalWarning("canon", item({ itemType: "scene" }))).toBe(false);
  });

  it("offers only approved assets on canon boards and active assets on mood boards", () => {
    expect(canAddAssetToBoard("canon", asset({ lifecycleStatus: "approved" }))).toBe(true);
    expect(canAddAssetToBoard("canon", asset({ lifecycleStatus: "productionReady" }))).toBe(true);
    expect(canAddAssetToBoard("canon", asset({ lifecycleStatus: "published" }))).toBe(true);
    expect(canAddAssetToBoard("canon", asset({ lifecycleStatus: "reference" }))).toBe(false);
    expect(canAddAssetToBoard("canon", asset({ lifecycleStatus: "candidate" }))).toBe(false);
    expect(canAddAssetToBoard("canon", asset({ lifecycleStatus: "superseded" }))).toBe(false);
    expect(canAddAssetToBoard("mood", asset({ lifecycleStatus: "reference" }))).toBe(true);
    expect(canAddAssetToBoard("mood", asset({ lifecycleStatus: "candidate" }))).toBe(true);
    expect(canAddAssetToBoard("mood", asset({ lifecycleStatus: "superseded" }))).toBe(false);
  });

  it("recognizes approved lifecycle statuses", () => {
    expect(assetLifecycleIsApproved("approved")).toBe(true);
    expect(assetLifecycleIsApproved("productionReady")).toBe(true);
    expect(assetLifecycleIsApproved("published")).toBe(true);
    expect(assetLifecycleIsApproved("candidate")).toBe(false);
    expect(assetLifecycleIsApproved("reference")).toBe(false);
    expect(assetLifecycleIsApproved("superseded")).toBe(false);
  });
});

describe("boardGroupLabels", () => {
  it("collects distinct non-empty labels in sorted order", () => {
    const board: VisualBoard = {
      id: "board",
      title: "Board",
      description: "",
      boardKind: "canon",
      items: [
        item({ groupLabel: "Places", sortOrder: 0 }),
        item({ groupLabel: "People", sortOrder: 1 }),
        item({ groupLabel: "Places", sortOrder: 2 }),
        item({ groupLabel: null, sortOrder: 3 }),
      ],
      createdAt: "now",
      updatedAt: "now",
    };
    expect(boardGroupLabels(board)).toEqual(["People", "Places"]);
    expect(boardGroupLabels({ ...board, items: [] })).toEqual([]);
  });
});

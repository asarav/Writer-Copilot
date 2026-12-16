import type {
  VisualAsset,
  VisualAssetLifecycleStatus,
  VisualBoard,
  VisualBoardItem,
  VisualBoardItemSize,
  VisualBoardItemType,
  VisualBoardKind,
} from "@writer-copilot/contracts";
import { isApprovedLifecycle } from "@/features/workspace/visual-asset-model";

export const BOARD_KINDS: VisualBoardKind[] = ["canon", "mood"];
export const BOARD_KIND_LABELS: Record<VisualBoardKind, string> = {
  canon: "Visual canon board",
  mood: "Mood board",
};
export const BOARD_KIND_DESCRIPTIONS: Record<VisualBoardKind, string> = {
  canon:
    "Collect approved references that define the visual canon. Only canon-approved visual assets can be added.",
  mood: "Explore directions before they are canon. Non-approved assets are marked Exploratory · Not canon approved.",
};

export const BOARD_ITEM_TYPES: VisualBoardItemType[] = [
  "visualAsset",
  "entity",
  "scene",
  "event",
  "meaningRecord",
];
export const BOARD_ITEM_TYPE_LABELS: Record<VisualBoardItemType, string> = {
  visualAsset: "Visual asset",
  entity: "Entity",
  scene: "Scene",
  event: "Event",
  meaningRecord: "Meaning record",
};

export const BOARD_ITEM_SIZES: VisualBoardItemSize[] = ["standard", "wide", "tall"];
export const BOARD_ITEM_SIZE_LABELS: Record<VisualBoardItemSize, string> = {
  standard: "Standard",
  wide: "Wide",
  tall: "Tall",
};

export interface BoardItemGroup {
  key: string;
  label: string | null;
  items: VisualBoardItem[];
}

/** Group items into sections ordered by their first item. */
export function groupBoardItems(items: VisualBoardItem[]): BoardItemGroup[] {
  const sorted = [...items].sort(
    (left, right) =>
      left.sortOrder - right.sortOrder ||
      left.id.localeCompare(right.id) ||
      left.targetId.localeCompare(right.targetId),
  );
  const groups = new Map<string, BoardItemGroup>();
  for (const item of sorted) {
    const key = item.groupLabel ?? "";
    const existing = groups.get(key);
    if (existing) {
      existing.items.push(item);
    } else {
      groups.set(key, { key, label: item.groupLabel, items: [item] });
    }
  }
  return [...groups.values()];
}

export function groupHeading(group: BoardItemGroup, groupCount: number): string | null {
  if (group.label) return group.label;
  return groupCount > 1 ? "Ungrouped" : null;
}

export function boardItemSizeClass(size: VisualBoardItemSize): string {
  if (size === "wide") return "md:col-span-2";
  if (size === "tall") return "md:row-span-2";
  return "";
}

export function boardAssetExploratory(boardKind: VisualBoardKind, item: VisualBoardItem): boolean {
  return (
    boardKind === "mood" &&
    item.itemType === "visualAsset" &&
    item.asset !== null &&
    !isApprovedLifecycle(item.asset.lifecycleStatus)
  );
}

export function boardAssetNeedsApprovalWarning(
  boardKind: VisualBoardKind,
  item: VisualBoardItem,
): boolean {
  return (
    boardKind === "canon" &&
    item.itemType === "visualAsset" &&
    item.asset !== null &&
    !isApprovedLifecycle(item.asset.lifecycleStatus)
  );
}

export function canAddAssetToBoard(boardKind: VisualBoardKind, asset: VisualAsset): boolean {
  if (asset.lifecycleStatus === "superseded") return false;
  if (boardKind === "canon") return isApprovedLifecycle(asset.lifecycleStatus);
  return true;
}

export function assetLifecycleIsApproved(status: VisualAssetLifecycleStatus): boolean {
  return isApprovedLifecycle(status);
}

export function countBoardItemsByType(
  board: VisualBoard,
): Partial<Record<VisualBoardItemType, number>> {
  const counts: Partial<Record<VisualBoardItemType, number>> = {};
  for (const item of board.items) {
    counts[item.itemType] = (counts[item.itemType] ?? 0) + 1;
  }
  return counts;
}

export function boardGroupLabels(board: VisualBoard): string[] {
  const labels = new Set<string>();
  for (const item of board.items) {
    if (item.groupLabel) labels.add(item.groupLabel);
  }
  return [...labels].sort((left, right) => left.localeCompare(right));
}

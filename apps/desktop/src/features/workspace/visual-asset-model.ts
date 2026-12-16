import type {
  VisualAsset,
  VisualAssetLifecycleStatus,
  VisualAssetOrigin,
  VisualAssetPublicationStatus,
  VisualAssetType,
} from "@writer-copilot/contracts";
import { formatClock, formatDate } from "@/lib/format";

export const VISUAL_ASSET_TYPES: VisualAssetType[] = [
  "character",
  "location",
  "environment",
  "scene",
  "event",
  "object",
  "map",
  "diagram",
  "moodBoard",
  "storyboard",
  "cover",
  "interiorIllustration",
  "promotional",
  "other",
];

export const VISUAL_ASSET_TYPE_LABELS: Record<VisualAssetType, string> = {
  character: "Character",
  location: "Location",
  environment: "Environment",
  scene: "Scene",
  event: "Event",
  object: "Object",
  map: "Map",
  diagram: "Diagram",
  moodBoard: "Mood board",
  storyboard: "Storyboard",
  cover: "Cover",
  interiorIllustration: "Interior illustration",
  promotional: "Promotional",
  other: "Other",
};

export const VISUAL_ASSET_LIFECYCLES: VisualAssetLifecycleStatus[] = [
  "reference",
  "exploratory",
  "candidate",
  "approved",
  "productionReady",
  "published",
  "superseded",
];

export const VISUAL_ASSET_LIFECYCLE_LABELS: Record<VisualAssetLifecycleStatus, string> = {
  reference: "Reference",
  exploratory: "Exploratory",
  candidate: "Candidate",
  approved: "Approved",
  productionReady: "Production ready",
  published: "Published",
  superseded: "Superseded",
};

export const VISUAL_ASSET_CANON_BADGE_LABELS: Record<VisualAssetLifecycleStatus, string> = {
  reference: "Canon: Reference",
  exploratory: "Canon: Exploratory",
  candidate: "Canon: Candidate",
  approved: "Canon: Approved",
  productionReady: "Canon: Production ready",
  published: "Canon: Published",
  superseded: "Canon: Superseded",
};

export const VISUAL_ASSET_PUBLICATION_BADGE_LABELS: Record<VisualAssetPublicationStatus, string> = {
  unreviewed: "Rights: Unreviewed",
  approved: "Rights: Cleared for publication",
  notApproved: "Rights: Not cleared",
};

export const VISUAL_ASSET_PUBLICATIONS: VisualAssetPublicationStatus[] = [
  "unreviewed",
  "approved",
  "notApproved",
];

export const VISUAL_ASSET_PUBLICATION_LABELS: Record<VisualAssetPublicationStatus, string> = {
  unreviewed: "Unreviewed",
  approved: "Cleared for publication",
  notApproved: "Not cleared",
};

export const VISUAL_ASSET_ORIGIN_LABELS: Record<VisualAssetOrigin, string> = {
  imported: "Imported locally",
  retrieved: "Retrieved",
  generated: "Generated",
  applicationRendered: "Rendered by the app",
};

export const VISUAL_ASSET_ACTION_TARGETS: VisualAssetLifecycleStatus[] = [
  "reference",
  "exploratory",
  "candidate",
  "approved",
  "productionReady",
  "published",
];

export function isApprovedLifecycle(status: VisualAssetLifecycleStatus): boolean {
  return status === "approved" || status === "productionReady" || status === "published";
}

export interface LifecycleActionState {
  allowed: boolean;
  reason: string | null;
}

export function lifecycleActionState(
  asset: VisualAsset,
  target: VisualAssetLifecycleStatus,
): LifecycleActionState {
  const current = asset.lifecycleStatus;
  if (current === "superseded") {
    return { allowed: false, reason: "Superseded visual assets are read-only." };
  }
  if (current === target) {
    return { allowed: false, reason: "That visual asset already has this status." };
  }
  if (target === "superseded") {
    return isApprovedLifecycle(current)
      ? { allowed: true, reason: null }
      : { allowed: false, reason: "Only an approved visual asset can be superseded." };
  }
  if (target === "productionReady") {
    return current === "approved" || current === "productionReady" || current === "published"
      ? { allowed: true, reason: null }
      : {
          allowed: false,
          reason: "Approve the visual asset as canon before marking it production ready.",
        };
  }
  if (target === "published") {
    if (current !== "approved" && current !== "productionReady") {
      return {
        allowed: false,
        reason: "Approve the visual asset as canon before marking it published.",
      };
    }
    if (asset.publicationStatus !== "approved") {
      return {
        allowed: false,
        reason: "Clear publication rights before marking this visual asset published.",
      };
    }
  }
  return { allowed: true, reason: null };
}

export function lifecycleActionLabel(
  current: VisualAssetLifecycleStatus,
  target: VisualAssetLifecycleStatus,
): string {
  switch (target) {
    case "reference":
      return "Move to Reference";
    case "exploratory":
      return "Move to Exploratory";
    case "candidate":
      return "Move to Candidate";
    case "approved":
      return isApprovedLifecycle(current) ? "Move back to Approved" : "Approve as canon";
    case "productionReady":
      return current === "published" ? "Move back to Production ready" : "Mark production ready";
    case "published":
      return "Mark published";
    case "superseded":
      return "Supersede visual asset";
  }
}

export function formatByteSize(byteSize: number): string {
  if (byteSize < 1024) return `${byteSize} B`;
  const kibibytes = byteSize / 1024;
  if (kibibytes < 1024) {
    const rounded = kibibytes >= 10 ? Math.round(kibibytes) : Math.round(kibibytes * 10) / 10;
    return `${rounded} KB`;
  }
  const mebibytes = kibibytes / 1024;
  return `${Math.round(mebibytes * 10) / 10} MB`;
}

export function formatVisualTimestamp(iso: string): string {
  const date = formatDate(iso);
  const clock = formatClock(iso);
  if (!date) return "";
  return clock ? `${date}, ${clock}` : date;
}

export function fileBaseName(path: string): string {
  const cleaned = path.split(/[\\/]/).pop()?.trim() ?? "";
  return cleaned || "image";
}

export function suggestedTitleFromFileName(fileName: string): string {
  const withoutExtension = fileName.replace(/\.[^.]+$/, "");
  const words = withoutExtension.replace(/[-_]+/g, " ").trim();
  if (!words) return "";
  return words.charAt(0).toUpperCase() + words.slice(1);
}

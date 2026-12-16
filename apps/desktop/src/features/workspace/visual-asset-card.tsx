import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  BookOpen,
  Eye,
  Loader2,
  Lock,
  Pencil,
  Shield,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type {
  VisualAsset,
  VisualAssetLifecycleStatus,
  VisualAssetPublicationStatus,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { KIND_LABELS } from "@/features/workspace/entity-model";
import {
  formatByteSize,
  VISUAL_ASSET_CANON_BADGE_LABELS,
  VISUAL_ASSET_LIFECYCLE_LABELS,
  VISUAL_ASSET_PUBLICATION_BADGE_LABELS,
  VISUAL_ASSET_TYPE_LABELS,
} from "@/features/workspace/visual-asset-model";

export function CanonBadge({
  status,
  className,
}: {
  status: VisualAssetLifecycleStatus;
  className?: string;
}) {
  const approved = status === "approved" || status === "productionReady" || status === "published";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 border px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em]",
        approved
          ? "border-vermilion/45 bg-vermilion/[0.06] text-vermilion-deep"
          : "border-rule-strong bg-paper text-ink",
        className,
      )}
    >
      <BookOpen className="h-3 w-3 shrink-0" aria-hidden="true" />
      {VISUAL_ASSET_CANON_BADGE_LABELS[status]}
    </span>
  );
}

export function RightsBadge({
  status,
  className,
}: {
  status: VisualAssetPublicationStatus;
  className?: string;
}) {
  const Icon =
    status === "approved" ? ShieldCheck : status === "notApproved" ? ShieldAlert : Shield;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 border px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em]",
        status === "approved" && "border-moss/45 bg-moss/[0.06] text-moss",
        status === "notApproved" && "border-vermilion/45 bg-vermilion/[0.05] text-vermilion-deep",
        status === "unreviewed" && "border-brass/50 bg-brass/[0.06] text-brass-deep",
        className,
      )}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      {VISUAL_ASSET_PUBLICATION_BADGE_LABELS[status]}
    </span>
  );
}

type PreviewAsset = Pick<VisualAsset, "id" | "title" | "altText" | "fileAvailable">;

export function VisualAssetPreview({
  asset,
  detail = false,
  aspect = "card",
}: {
  asset: PreviewAsset;
  detail?: boolean;
  aspect?: "card" | "wide" | "tall";
}) {
  const content = useQuery({
    queryKey: queryKeys.visualAssetContent(asset.id),
    queryFn: () => command("get_visual_asset_content", { assetId: asset.id }),
    enabled: asset.fileAvailable,
    retry: false,
    staleTime: 0,
  });

  const frameClass = cn(
    "flex w-full items-center justify-center overflow-hidden border border-rule bg-paper p-1.5",
    detail
      ? "aspect-[16/10] max-h-[320px] p-2"
      : aspect === "wide"
        ? "aspect-[16/9]"
        : aspect === "tall"
          ? "aspect-[3/4]"
          : "aspect-[4/3]",
  );

  if (!asset.fileAvailable) {
    return (
      <div className={frameClass}>
        <div
          role="img"
          aria-label={`Image file missing for ${asset.title}`}
          className="flex h-full w-full flex-col items-center justify-center gap-2 border border-dashed border-rule-strong bg-paper-raised/60 px-3 text-center"
        >
          <AlertTriangle className="h-5 w-5 text-vermilion" aria-hidden="true" />
          <span className="text-meta font-medium text-ink">Image file missing</span>
          <span className="text-meta leading-snug text-ink-soft">
            Metadata and links are still available.
          </span>
        </div>
      </div>
    );
  }

  if (content.isPending) {
    return (
      <div className={frameClass}>
        <div
          role="status"
          aria-label={`Loading preview for ${asset.title}`}
          className="flex flex-col items-center justify-center gap-2 text-ink-soft"
        >
          <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
          <span className="text-meta">Loading preview…</span>
        </div>
      </div>
    );
  }

  if (content.isError || !content.data) {
    return (
      <div className={frameClass}>
        <div
          role="alert"
          className="flex h-full w-full flex-col items-center justify-center gap-2 border border-dashed border-vermilion/50 bg-vermilion/[0.04] px-3 text-center"
        >
          <AlertTriangle className="h-5 w-5 text-vermilion" aria-hidden="true" />
          <span className="text-meta font-medium text-ink">Could not load image preview</span>
          <span className="text-meta leading-snug text-ink-soft">
            {content.isError ? errorMessage(content.error) : "The image preview returned no data."}
          </span>
          <Button size="sm" variant="outline" onClick={() => void content.refetch()}>
            Retry preview
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={frameClass}>
      <img
        src={`data:${content.data.mimeType};base64,${content.data.dataBase64}`}
        alt={asset.altText?.trim() || asset.title}
        className={cn("h-full w-full", detail ? "object-contain" : "object-cover")}
      />
    </div>
  );
}

export function VisualAssetCard({
  asset,
  busy = false,
  onView,
  onEdit,
}: {
  asset: VisualAsset;
  busy?: boolean;
  onView: () => void;
  onEdit: () => void;
}) {
  const superseded = asset.lifecycleStatus === "superseded";
  return (
    <li
      aria-label={`Visual asset: ${asset.title}`}
      className="flex min-w-0 flex-col border border-rule bg-paper-raised/55 shadow-[0_1px_2px_rgb(43_33_20/0.05)] transition-shadow hover:shadow-lift"
    >
      <div className="p-3 pb-0">
        <VisualAssetPreview asset={asset} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="border border-rule-strong bg-paper px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em] text-ink-soft">
            {VISUAL_ASSET_TYPE_LABELS[asset.assetType]}
          </span>
          <CanonBadge status={asset.lifecycleStatus} />
          <RightsBadge status={asset.publicationStatus} />
        </div>
        <h3 className="mt-3 break-words font-serif text-[1.25rem] leading-tight text-ink">
          {asset.title}
        </h3>
        {asset.description.trim() ? (
          <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">
            {asset.description}
          </p>
        ) : null}
        <p className="mt-2 text-meta text-ink-faint">
          {formatByteSize(asset.byteSize)} · {VISUAL_ASSET_LIFECYCLE_LABELS[asset.lifecycleStatus]}
        </p>

        {asset.linkedEntities.length > 0 ? (
          <ul className="mt-2 flex flex-wrap gap-1" aria-label="Linked story entities">
            {asset.linkedEntities.map((entity) => (
              <li
                key={entity.entityId}
                className={cn(
                  "max-w-full break-words border px-2 py-0.5 text-meta",
                  entity.archived
                    ? "border-rule bg-paper text-ink-faint"
                    : "border-rule-strong bg-paper text-ink-soft",
                )}
              >
                {KIND_LABELS[entity.kind]} · {entity.name}
                {entity.archived ? " (archived)" : ""}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-meta text-ink-faint">No linked story entities.</p>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-1 border-t border-rule/70 pt-3">
          <Button size="sm" variant="quiet" onClick={onView}>
            <Eye className="h-3 w-3" aria-hidden="true" />
            View details
          </Button>
          {superseded ? (
            <span className="inline-flex min-w-0 items-center gap-1.5 text-meta text-ink-faint">
              <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
              Superseded · read-only
            </span>
          ) : (
            <Button size="sm" variant="quiet" onClick={onEdit} disabled={busy}>
              <Pencil className="h-3 w-3" aria-hidden="true" />
              Edit
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

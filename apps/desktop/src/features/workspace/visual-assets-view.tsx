import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageIcon, Loader2, Plus, RotateCcw, Search } from "lucide-react";
import { toast } from "sonner";
import type {
  VisualAsset,
  VisualAssetLifecycleStatus,
  VisualAssetPublicationStatus,
  VisualAssetType,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber } from "@/lib/format";
import { isEditableTarget } from "@/lib/keyboard";
import { Button } from "@/components/ui/button";
import { VisualAssetCard } from "@/features/workspace/visual-asset-card";
import {
  VisualAssetDetailDialog,
  VisualAssetEditDialog,
  VisualAssetImportDialog,
} from "@/features/workspace/visual-asset-dialogs";
import {
  VISUAL_ASSET_LIFECYCLES,
  VISUAL_ASSET_LIFECYCLE_LABELS,
  VISUAL_ASSET_PUBLICATIONS,
  VISUAL_ASSET_PUBLICATION_LABELS,
  VISUAL_ASSET_TYPE_LABELS,
  VISUAL_ASSET_TYPES,
} from "@/features/workspace/visual-asset-model";

type TypeFilter = "all" | VisualAssetType;
type LifecycleFilter = "all" | VisualAssetLifecycleStatus;
type PublicationFilter = "all" | VisualAssetPublicationStatus;

function searchableText(asset: VisualAsset): string {
  return [
    asset.title,
    asset.description,
    asset.altText ?? "",
    asset.originalFileName,
    asset.creator ?? "",
    asset.attribution ?? "",
    asset.license ?? "",
    asset.restrictions ?? "",
    asset.sourceUrl ?? "",
    ...asset.linkedEntities.map((entity) => entity.name),
  ]
    .join(" ")
    .toLocaleLowerCase();
}

export function VisualAssetsView() {
  const queryClient = useQueryClient();
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [lifecycleFilter, setLifecycleFilter] = useState<LifecycleFilter>("all");
  const [publicationFilter, setPublicationFilter] = useState<PublicationFilter>("all");
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [form, setForm] = useState<{ mode: "import" } | { mode: "edit"; assetId: string } | null>(
    null,
  );

  const assetsQuery = useQuery({
    queryKey: queryKeys.visualAssets,
    queryFn: () => command("list_visual_assets"),
    staleTime: 0,
  });
  const assets = assetsQuery.data ?? [];

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key !== "/" || isEditableTarget(event.target)) return;
      if (document.querySelectorAll('[role="dialog"]').length > 1) return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const applyUpdated = async (updated: VisualAsset) => {
    queryClient.setQueryData<VisualAsset[]>(queryKeys.visualAssets, (current) =>
      current?.map((asset) => (asset.id === updated.id ? updated : asset)),
    );
    await queryClient.invalidateQueries({ queryKey: queryKeys.visualAssets });
  };

  const refreshAfterImport = async (saved: VisualAsset) => {
    setForm(null);
    toast.success("Visual asset added.");
    await applyUpdated(saved);
  };

  const refreshAfterEdit = async (saved: VisualAsset, previous: VisualAsset) => {
    setForm(null);
    if (previous.publicationStatus !== "unreviewed" && saved.publicationStatus === "unreviewed") {
      toast.success("Visual asset saved.", {
        description: "Publication rights reset to Unreviewed because provenance changed.",
      });
    } else {
      toast.success("Visual asset saved.");
    }
    await applyUpdated(saved);
  };

  const typeCount = (value: TypeFilter) =>
    value === "all" ? assets.length : assets.filter((asset) => asset.assetType === value).length;
  const lifecycleCount = (value: LifecycleFilter) =>
    value === "all"
      ? assets.length
      : assets.filter((asset) => asset.lifecycleStatus === value).length;
  const publicationCount = (value: PublicationFilter) =>
    value === "all"
      ? assets.length
      : assets.filter((asset) => asset.publicationStatus === value).length;

  const query = search.trim().toLocaleLowerCase();
  const filtered = assets.filter(
    (asset) =>
      (typeFilter === "all" || asset.assetType === typeFilter) &&
      (lifecycleFilter === "all" || asset.lifecycleStatus === lifecycleFilter) &&
      (publicationFilter === "all" || asset.publicationStatus === publicationFilter) &&
      (!query || searchableText(asset).includes(query)),
  );
  const filtersActive =
    typeFilter !== "all" ||
    lifecycleFilter !== "all" ||
    publicationFilter !== "all" ||
    query.length > 0;

  const resetFilters = () => {
    setSearch("");
    setTypeFilter("all");
    setLifecycleFilter("all");
    setPublicationFilter("all");
  };

  const detailAsset = detailId ? assets.find((asset) => asset.id === detailId) : undefined;
  const editAsset =
    form?.mode === "edit" ? assets.find((asset) => asset.id === form.assetId) : undefined;

  return (
    <div>
      {assetsQuery.isPending ? (
        <div className="mt-5 flex items-center gap-2 text-sm text-ink-soft">
          <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
          Reading visual assets…
        </div>
      ) : assetsQuery.isError ? (
        <div
          role="alert"
          className="mt-5 flex flex-wrap items-center gap-3 border border-vermilion/40 bg-vermilion/5 px-4 py-3 text-sm text-vermilion"
        >
          <span>Could not load visual assets. {errorMessage(assetsQuery.error)}</span>
          <Button size="sm" variant="outline" onClick={() => void assetsQuery.refetch()}>
            Retry
          </Button>
        </div>
      ) : assets.length === 0 ? (
        <div className="mt-5 border border-dashed border-rule px-6 py-10 text-center">
          <ImageIcon className="mx-auto h-7 w-7 text-ink-faint" aria-hidden="true" />
          <p className="mt-3 font-serif text-lg text-ink">No visual assets yet.</p>
          <p className="mx-auto mt-1 max-w-lg text-sm leading-relaxed text-ink-soft">
            Add a local PNG, JPEG, or WebP image to record where it came from, link it to story
            entities, and decide separately whether it is visual canon and cleared for publication.
          </p>
          <Button
            size="sm"
            variant="outline"
            className="mt-4"
            onClick={() => setForm({ mode: "import" })}
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            Add your first visual
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-1 gap-3 border-b border-rule/60 pb-3 sm:grid-cols-3 lg:grid-cols-[minmax(0,1.8fr)_repeat(3,minmax(0,1fr))]">
            <div className="sm:col-span-3 lg:col-span-1">
              <label htmlFor="visual-asset-search" className="eyebrow block text-ink-soft">
                Search
              </label>
              <div className="mt-1 flex items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint"
                    aria-hidden="true"
                  />
                  <input
                    ref={searchRef}
                    id="visual-asset-search"
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search visuals"
                    autoComplete="off"
                    className="h-9 w-full border border-rule bg-paper-raised pl-8 pr-2 text-sm text-ink placeholder:text-ink-faint focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion"
                  />
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-9 shrink-0"
                  onClick={() => setForm({ mode: "import" })}
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  Add visual
                </Button>
              </div>
              <p className="mt-1 text-meta text-ink-faint">Press / to search the visual library.</p>
            </div>
            <div>
              <label htmlFor="visual-filter-type" className="eyebrow block text-ink-soft">
                Type
              </label>
              <select
                id="visual-filter-type"
                value={typeFilter}
                onChange={(event) => setTypeFilter(event.target.value as TypeFilter)}
                className="mt-1 h-9 w-full border border-rule bg-paper-raised px-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion"
              >
                <option value="all">All types · {formatNumber(typeCount("all"))}</option>
                {VISUAL_ASSET_TYPES.filter(
                  (type) => typeCount(type) > 0 || typeFilter === type,
                ).map((type) => (
                  <option key={type} value={type}>
                    {VISUAL_ASSET_TYPE_LABELS[type]} · {formatNumber(typeCount(type))}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="visual-filter-rights" className="eyebrow block text-ink-soft">
                Rights
              </label>
              <select
                id="visual-filter-rights"
                value={publicationFilter}
                onChange={(event) => setPublicationFilter(event.target.value as PublicationFilter)}
                className="mt-1 h-9 w-full border border-rule bg-paper-raised px-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion"
              >
                <option value="all">All rights · {formatNumber(publicationCount("all"))}</option>
                {VISUAL_ASSET_PUBLICATIONS.map((status) => (
                  <option key={status} value={status}>
                    {VISUAL_ASSET_PUBLICATION_LABELS[status]} ·{" "}
                    {formatNumber(publicationCount(status))}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="visual-filter-canon" className="eyebrow block text-ink-soft">
                Canon
              </label>
              <select
                id="visual-filter-canon"
                value={lifecycleFilter}
                onChange={(event) => setLifecycleFilter(event.target.value as LifecycleFilter)}
                className="mt-1 h-9 w-full border border-rule bg-paper-raised px-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion"
              >
                <option value="all">All statuses · {formatNumber(lifecycleCount("all"))}</option>
                {VISUAL_ASSET_LIFECYCLES.map((status) => (
                  <option key={status} value={status}>
                    {VISUAL_ASSET_LIFECYCLE_LABELS[status]} · {formatNumber(lifecycleCount(status))}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-meta text-ink-soft" aria-live="polite">
              Showing {formatNumber(filtered.length)} of {formatNumber(assets.length)} visual{" "}
              {assets.length === 1 ? "asset" : "assets"}
            </p>
            {filtersActive && filtered.length > 0 ? (
              <Button size="sm" variant="quiet" onClick={resetFilters}>
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset filters
              </Button>
            ) : null}
          </div>

          {filtered.length === 0 ? (
            <div className="mt-4 border border-dashed border-rule px-4 py-8 text-center">
              <p className="font-serif text-lg text-ink">No visual assets match these filters.</p>
              <p className="mt-1 text-sm text-ink-soft">
                Clear the search, type, rights, or canon filter to see the rest of the library.
              </p>
              <Button size="sm" variant="outline" className="mt-3" onClick={resetFilters}>
                Reset filters
              </Button>
            </div>
          ) : (
            <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((asset) => (
                <VisualAssetCard
                  key={asset.id}
                  asset={asset}
                  onView={() => setDetailId(asset.id)}
                  onEdit={() => setForm({ mode: "edit", assetId: asset.id })}
                />
              ))}
            </ul>
          )}
        </>
      )}

      {form?.mode === "import" ? (
        <VisualAssetImportDialog
          key="new-visual"
          onClose={() => setForm(null)}
          onSaved={refreshAfterImport}
        />
      ) : null}

      {form?.mode === "edit" && editAsset ? (
        <VisualAssetEditDialog
          key={`edit-${editAsset.id}`}
          asset={editAsset}
          onClose={() => setForm(null)}
          onSaved={refreshAfterEdit}
        />
      ) : null}

      {detailAsset ? (
        <VisualAssetDetailDialog
          key={detailAsset.id}
          asset={detailAsset}
          onClose={() => setDetailId(null)}
          onEdit={() => setForm({ mode: "edit", assetId: detailAsset.id })}
          onAssetUpdated={applyUpdated}
        />
      ) : null}
    </div>
  );
}

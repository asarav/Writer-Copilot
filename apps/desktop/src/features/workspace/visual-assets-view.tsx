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
import { cn } from "@/lib/utils";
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

const chipClass = (active: boolean) =>
  cn(
    "border px-2 py-1 font-mono text-micro uppercase tracking-[0.1em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion",
    active
      ? "border-ink bg-ink text-paper"
      : "border-rule text-ink-soft hover:border-rule-strong hover:text-ink",
  );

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
    <div
      role="tabpanel"
      id="project-panel-visuals"
      aria-labelledby="project-tab-visuals"
      className="p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h2 className="font-serif text-[1.6rem] leading-tight text-ink">Visuals</h2>
          <p className="mt-1 text-sm leading-relaxed text-ink-soft">
            Keep local images, provenance notes, and links to story entities. Mark visual canon
            yourself and clear publication rights separately. Images stay on this computer; nothing
            is fetched or generated automatically.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => setForm({ mode: "import" })}>
          <Plus className="h-3 w-3" aria-hidden="true" />
          Add visual
        </Button>
      </div>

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
          <div className="mt-4">
            <label htmlFor="visual-asset-search" className="eyebrow block text-ink-soft">
              Search
            </label>
            <div className="relative mt-1 max-w-xl">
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
                placeholder="Search titles, descriptions, provenance, or linked entities"
                autoComplete="off"
                className="h-9 w-full border border-rule bg-paper-raised pl-8 pr-2 text-sm text-ink placeholder:text-ink-faint focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion"
              />
            </div>
            <p className="mt-1 text-meta text-ink-faint">Press / to search the visual library.</p>
          </div>

          <div className="-mx-1 mt-4 space-y-2 border-b border-rule/60 px-1 py-2">
            <div className="flex flex-wrap items-start gap-2">
              <span className="w-16 shrink-0 pt-1 font-mono text-micro uppercase tracking-[0.11em] text-ink-soft">
                Type
              </span>
              <div
                className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Filter visual assets by type"
              >
                <button
                  type="button"
                  aria-pressed={typeFilter === "all"}
                  onClick={() => setTypeFilter("all")}
                  className={chipClass(typeFilter === "all")}
                >
                  All types · {formatNumber(typeCount("all"))}
                </button>
                {VISUAL_ASSET_TYPES.filter(
                  (type) => typeCount(type) > 0 || typeFilter === type,
                ).map((type) => (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={typeFilter === type}
                    onClick={() => setTypeFilter(type)}
                    className={chipClass(typeFilter === type)}
                  >
                    {VISUAL_ASSET_TYPE_LABELS[type]} · {formatNumber(typeCount(type))}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <span className="w-16 shrink-0 pt-1 font-mono text-micro uppercase tracking-[0.11em] text-ink-soft">
                Rights
              </span>
              <div
                className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Filter visual assets by publication rights"
              >
                <button
                  type="button"
                  aria-pressed={publicationFilter === "all"}
                  onClick={() => setPublicationFilter("all")}
                  className={chipClass(publicationFilter === "all")}
                >
                  All rights · {formatNumber(publicationCount("all"))}
                </button>
                {VISUAL_ASSET_PUBLICATIONS.map((status) => (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={publicationFilter === status}
                    onClick={() => setPublicationFilter(status)}
                    className={chipClass(publicationFilter === status)}
                  >
                    {VISUAL_ASSET_PUBLICATION_LABELS[status]} ·{" "}
                    {formatNumber(publicationCount(status))}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <span className="w-16 shrink-0 pt-1 font-mono text-micro uppercase tracking-[0.11em] text-ink-soft">
                Canon
              </span>
              <div
                className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Filter visual assets by canon status"
              >
                <button
                  type="button"
                  aria-pressed={lifecycleFilter === "all"}
                  onClick={() => setLifecycleFilter("all")}
                  className={chipClass(lifecycleFilter === "all")}
                >
                  All statuses · {formatNumber(lifecycleCount("all"))}
                </button>
                {VISUAL_ASSET_LIFECYCLES.map((status) => (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={lifecycleFilter === status}
                    onClick={() => setLifecycleFilter(status)}
                    className={chipClass(lifecycleFilter === status)}
                  >
                    {VISUAL_ASSET_LIFECYCLE_LABELS[status]} · {formatNumber(lifecycleCount(status))}
                  </button>
                ))}
              </div>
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

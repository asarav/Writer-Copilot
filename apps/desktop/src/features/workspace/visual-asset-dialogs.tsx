import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Check,
  ExternalLink,
  FileImage,
  ImageOff,
  Loader2,
  Lock,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type {
  EntitySummary,
  VisualAsset,
  VisualAssetEntityLink,
  VisualAssetLifecycleStatus,
  VisualAssetPublicationStatus,
  VisualAssetType,
} from "@writer-copilot/contracts";
import { command, isDesktop, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { modShortcut } from "@/lib/shortcuts";
import { chooseVisualImageFile } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { VISUAL_SAMPLE_IMAGES, type VisualSampleImage } from "@/lib/visual-sample-images";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { KIND_LABELS } from "@/features/workspace/entity-model";
import { ConfirmDialog } from "@/features/workspace/scene-event-shared";
import {
  CanonBadge,
  RightsBadge,
  VisualAssetPreview,
} from "@/features/workspace/visual-asset-card";
import {
  fileBaseName,
  formatByteSize,
  formatVisualTimestamp,
  isApprovedLifecycle,
  lifecycleActionLabel,
  lifecycleActionState,
  suggestedTitleFromFileName,
  VISUAL_ASSET_ACTION_TARGETS,
  VISUAL_ASSET_LIFECYCLE_LABELS,
  VISUAL_ASSET_ORIGIN_LABELS,
  VISUAL_ASSET_TYPE_LABELS,
  VISUAL_ASSET_TYPES,
} from "@/features/workspace/visual-asset-model";

const fieldClass =
  "mt-1 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink disabled:cursor-not-allowed disabled:opacity-60";
const textAreaClass =
  "mt-1 min-h-24 w-full resize-y border border-rule bg-paper-raised px-2 py-2 text-sm text-ink disabled:cursor-not-allowed disabled:opacity-60";

function modEnter(event: KeyboardEvent<HTMLFormElement>) {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    event.currentTarget.requestSubmit();
  }
}

function DetailMeta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="font-mono text-micro uppercase tracking-[0.11em] text-ink-soft">{label}</dt>
      <dd className="mt-0.5 break-words text-sm leading-snug text-ink">{children}</dd>
    </div>
  );
}

function EntityLinkPicker({
  selectedIds,
  archivedLinks,
  onChange,
}: {
  selectedIds: string[];
  archivedLinks: VisualAssetEntityLink[];
  onChange: (next: string[]) => void;
}) {
  const [filter, setFilter] = useState("");
  const entitiesQuery = useQuery({
    queryKey: queryKeys.entities("", null),
    queryFn: () => command("list_entities", { filter: { query: null, kind: null } }),
    staleTime: 0,
  });
  const allEntities = entitiesQuery.data ?? [];
  const activeEntities = allEntities.filter((entity) => entity.status === "active");
  const query = filter.trim().toLowerCase();
  const filtered = activeEntities.filter(
    (entity) =>
      !query ||
      entity.name.toLowerCase().includes(query) ||
      KIND_LABELS[entity.kind].toLowerCase().includes(query),
  );
  const selectedSet = new Set(selectedIds);

  const entityForId = (entityId: string): EntitySummary | undefined =>
    allEntities.find((entity) => entity.id === entityId);
  const archivedForId = (entityId: string): VisualAssetEntityLink | undefined =>
    archivedLinks.find((link) => link.entityId === entityId);

  const toggle = (entityId: string) => {
    onChange(
      selectedSet.has(entityId)
        ? selectedIds.filter((id) => id !== entityId)
        : [...selectedIds, entityId],
    );
  };
  const remove = (entityId: string) => {
    onChange(selectedIds.filter((id) => id !== entityId));
  };

  return (
    <div>
      <p className="eyebrow text-ink-soft">Linked story entities</p>
      <p className="mt-1 text-meta leading-relaxed text-ink-soft">
        Link active entities only. Archived links stay visible on records until you edit them.
      </p>
      <label htmlFor="visual-entity-filter" className="mt-3 block text-meta text-ink-soft">
        Filter story entities
      </label>
      <input
        id="visual-entity-filter"
        type="text"
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
        className={fieldClass}
        placeholder="Search entities by name or kind"
        autoComplete="off"
      />

      {selectedIds.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-1" aria-label="Selected linked entities">
          {selectedIds.map((entityId) => {
            const entity = entityForId(entityId);
            const archived = archivedForId(entityId);
            const name = entity?.name ?? archived?.name ?? "Selected entity";
            const kind = entity
              ? KIND_LABELS[entity.kind]
              : archived
                ? KIND_LABELS[archived.kind]
                : "";
            return (
              <li
                key={entityId}
                className="flex items-center gap-1 border border-rule-strong bg-paper px-2 py-1 text-meta text-ink"
              >
                <span>
                  {kind ? `${kind} · ` : ""}
                  {name}
                </span>
                <button
                  type="button"
                  aria-label={`Remove link ${name}`}
                  onClick={() => remove(entityId)}
                  className="text-ink-faint hover:text-vermilion focus-visible:outline-2 focus-visible:outline-vermilion"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {archivedLinks.length > 0 ? (
        <div className="mt-3 border border-rule bg-paper/60 px-3 py-2">
          <p className="text-meta text-ink-soft">
            Archived links are removed when you save this asset:
          </p>
          <ul className="mt-1 flex flex-wrap gap-1" aria-label="Archived linked entities">
            {archivedLinks.map((link) => (
              <li
                key={link.entityId}
                className="border border-rule px-2 py-0.5 text-meta text-ink-faint"
              >
                {KIND_LABELS[link.kind]} · {link.name} (archived)
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {entitiesQuery.isPending ? (
        <p className="mt-3 text-meta text-ink-soft">Loading story entities…</p>
      ) : entitiesQuery.isError ? (
        <p role="alert" className="mt-3 text-meta text-vermilion">
          Could not load story entities. Close this dialog and try again.
        </p>
      ) : activeEntities.length === 0 ? (
        <p className="mt-3 border border-dashed border-rule px-3 py-2 text-meta text-ink-soft">
          No active entities yet. Create an entity under Entities to link it.
        </p>
      ) : filtered.length === 0 ? (
        <p className="mt-3 text-meta text-ink-soft">No active entities match this filter.</p>
      ) : (
        <div
          role="group"
          aria-label="Story entities"
          className="mt-3 flex max-h-40 flex-wrap gap-1 overflow-y-auto scroll-thin pr-1"
        >
          {filtered.map((entity) => {
            const selected = selectedSet.has(entity.id);
            return (
              <button
                key={entity.id}
                type="button"
                aria-pressed={selected}
                aria-label={entity.name}
                onClick={() => toggle(entity.id)}
                className={cn(
                  "flex max-w-full items-center gap-1.5 border px-2 py-1 text-left text-meta transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion",
                  selected
                    ? "border-ink bg-ink text-paper"
                    : "border-rule text-ink-soft hover:border-rule-strong hover:text-ink",
                )}
              >
                <span className="break-words">{entity.name}</span>
                <span
                  className={cn(
                    "shrink-0 font-mono text-micro uppercase tracking-[0.08em]",
                    selected ? "text-paper/75" : "text-ink-faint",
                  )}
                >
                  {KIND_LABELS[entity.kind]}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface VisualAssetFormProps {
  asset?: VisualAsset;
  onClose: () => void;
  onSaved: (saved: VisualAsset, previous?: VisualAsset) => Promise<void> | void;
}

function VisualAssetFormDialog({ asset, onClose, onSaved }: VisualAssetFormProps) {
  const editing = Boolean(asset);
  const locked = asset?.lifecycleStatus === "superseded";
  const provenanceLocked = asset?.lifecycleStatus === "published";
  const titleRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState(asset?.title ?? "");
  const [assetType, setAssetType] = useState<VisualAssetType>(asset?.assetType ?? "character");
  const [altText, setAltText] = useState(asset?.altText ?? "");
  const [description, setDescription] = useState(asset?.description ?? "");
  const [creator, setCreator] = useState(asset?.creator ?? "");
  const [sourceUrl, setSourceUrl] = useState(asset?.sourceUrl ?? "");
  const [attribution, setAttribution] = useState(asset?.attribution ?? "");
  const [license, setLicense] = useState(asset?.license ?? "");
  const [restrictions, setRestrictions] = useState(asset?.restrictions ?? "");
  const [entityIds, setEntityIds] = useState<string[]>(() =>
    (asset?.linkedEntities ?? []).filter((link) => !link.archived).map((link) => link.entityId),
  );
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string | null>(asset?.originalFileName ?? null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [choosingImage, setChoosingImage] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const archivedLinks = (asset?.linkedEntities ?? []).filter((link) => link.archived);

  const save = useMutation({
    mutationFn: () => {
      const shared = {
        title,
        assetType,
        description,
        altText: altText.trim() ? altText : null,
        sourceUrl: sourceUrl.trim() ? sourceUrl : null,
        creator: creator.trim() ? creator : null,
        attribution: attribution.trim() ? attribution : null,
        license: license.trim() ? license : null,
        restrictions: restrictions.trim() ? restrictions : null,
        entityIds,
      };
      if (asset) {
        return command("update_visual_asset", {
          input: { assetId: asset.id, ...shared },
        });
      }
      return command("import_visual_asset", {
        input: { path: imagePath ?? "", ...shared },
      });
    },
    onSuccess: async (saved) => {
      await onSaved(saved, asset);
    },
    onError: (mutationError) => {
      const message = errorMessage(mutationError);
      setError(message);
      toast.error(
        editing ? "Could not save the visual asset." : "Could not add the visual asset.",
        {
          description: message,
        },
      );
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (save.isPending || locked) return;
    if (!asset && !imagePath) {
      setError("Choose an image file before adding a visual asset.");
      return;
    }
    if (!title.trim()) {
      setError("Enter a visual title before saving.");
      return;
    }
    setError(null);
    save.mutate();
  };

  const canSave =
    !locked && !save.isPending && (Boolean(asset) || Boolean(imagePath)) && title.trim().length > 0;

  const chooseImage = async () => {
    setError(null);
    if (!isDesktop) {
      fileInputRef.current?.click();
      return;
    }
    setChoosingImage(true);
    try {
      const path = await chooseVisualImageFile();
      if (path) {
        setImagePath(path);
        setImageName(fileBaseName(path));
        setImageDataUrl(null);
        if (!title.trim()) setTitle(suggestedTitleFromFileName(fileBaseName(path)));
      }
    } catch (chooseError) {
      setError(errorMessage(chooseError));
    } finally {
      setChoosingImage(false);
    }
  };

  const handleBrowserFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    if (file.size === 0) {
      setError("The chosen image file is empty.");
      event.target.value = "";
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError("Choose an image file of 12 MiB or less.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const supported =
        dataUrl.startsWith("data:image/png;") ||
        dataUrl.startsWith("data:image/jpeg;") ||
        dataUrl.startsWith("data:image/webp;");
      if (!supported) {
        setError("Choose a PNG, JPEG, or WebP image.");
        event.target.value = "";
        return;
      }
      setImagePath(dataUrl);
      setImageName(file.name);
      setImageDataUrl(dataUrl);
      if (!title.trim()) setTitle(suggestedTitleFromFileName(file.name));
    };
    reader.onerror = () => setError("Could not read the chosen image file.");
    reader.readAsDataURL(file);
  };

  const selectSample = (sample: VisualSampleImage) => {
    setError(null);
    setImagePath(sample.dataUrl);
    setImageName(sample.name);
    setImageDataUrl(sample.dataUrl);
    if (!title.trim()) setTitle(suggestedTitleFromFileName(sample.name));
  };

  return (
    <Dialog open onOpenChange={(next) => !save.isPending && !next && onClose()}>
      <DialogContent
        aria-describedby="visual-form-description"
        className="max-h-[calc(100dvh-2rem)] max-w-2xl overflow-y-auto scroll-thin"
        onOpenAutoFocus={(focusEvent) => {
          focusEvent.preventDefault();
          titleRef.current?.focus();
        }}
      >
        <DialogHeader>
          <p className="eyebrow text-vermilion">Visual library</p>
          <DialogTitle>{editing ? "Edit visual asset." : "Add a visual asset."}</DialogTitle>
          <DialogDescription id="visual-form-description">
            {editing
              ? "Update the title, metadata, links, and provenance. Changing provenance resets publication rights review to Unreviewed."
              : "Import a PNG, JPEG, or WebP image from this computer. It stays local to the project; nothing is uploaded or generated."}
          </DialogDescription>
        </DialogHeader>

        {locked ? (
          <div className="mt-5 space-y-4">
            <p role="alert" className="border border-rule bg-paper/60 px-3 py-2 text-sm text-ink">
              Superseded visual assets are read-only.
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={submit} onKeyDown={modEnter} className="mt-5 space-y-4">
            {error ? (
              <p
                role="alert"
                className="border border-vermilion/40 bg-vermilion/5 px-3 py-2 text-sm text-vermilion"
              >
                {error}
              </p>
            ) : null}

            <div>
              <p className="eyebrow text-ink-soft">Image</p>
              {editing && asset ? (
                <div className="mt-2 space-y-2">
                  <VisualAssetPreview asset={asset} detail />
                  <p className="text-meta text-ink-soft">
                    Original file · {asset.originalFileName} · {formatByteSize(asset.byteSize)} ·
                    images cannot be replaced after import.
                  </p>
                </div>
              ) : (
                <div className="mt-2 space-y-3">
                  {imageDataUrl ? (
                    <div className="flex items-center justify-center border border-rule bg-paper p-2">
                      <img
                        src={imageDataUrl}
                        alt="Selected image preview"
                        className="max-h-40 w-auto max-w-full object-contain"
                      />
                    </div>
                  ) : imageName ? (
                    <div className="flex items-center gap-2 border border-rule bg-paper px-3 py-2 text-sm text-ink">
                      <FileImage className="h-4 w-4 shrink-0 text-ink-soft" aria-hidden="true" />
                      <span className="min-w-0 break-words">Selected file: {imageName}</span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-2 border border-dashed border-rule px-3 py-4 text-sm text-ink-soft">
                      <ImageOff className="h-4 w-4" aria-hidden="true" />
                      No image selected yet.
                    </div>
                  )}
                  {imageName && !imageDataUrl ? (
                    <p className="text-meta text-ink-soft">
                      The image will be copied into the project when you add it.
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void chooseImage()}
                      disabled={choosingImage || save.isPending}
                    >
                      {choosingImage ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      ) : (
                        <Upload className="h-3 w-3" aria-hidden="true" />
                      )}
                      Choose image
                    </Button>
                    {imageName ? (
                      <span className="break-words text-meta text-ink-soft">{imageName}</span>
                    ) : (
                      <span className="text-meta text-ink-soft">
                        PNG, JPEG, or WebP · 12 MiB max
                      </span>
                    )}
                  </div>
                  {!isDesktop ? (
                    <>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        aria-label="Choose image file"
                        className="sr-only"
                        onChange={handleBrowserFile}
                      />
                      <div role="group" aria-label="Sample images">
                        <p className="text-meta text-ink-soft">
                          Or use a sample file in this browser preview:
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {VISUAL_SAMPLE_IMAGES.map((sample) => {
                            const selected = imagePath === sample.dataUrl;
                            return (
                              <button
                                key={sample.id}
                                type="button"
                                aria-pressed={selected}
                                aria-label={`Use sample image ${sample.name}`}
                                onClick={() => selectSample(sample)}
                                className={cn(
                                  "border px-2 py-1 text-left text-meta transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion",
                                  selected
                                    ? "border-ink bg-ink text-paper"
                                    : "border-rule text-ink-soft hover:border-rule-strong hover:text-ink",
                                )}
                              >
                                {sample.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  ) : null}
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor="visual-title" className="eyebrow block text-ink-faint">
                    Title
                  </label>
                  <span id="visual-title-hint" className="text-meta text-vermilion">
                    Required
                  </span>
                </div>
                <input
                  ref={titleRef}
                  id="visual-title"
                  type="text"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className={fieldClass}
                  maxLength={200}
                  autoComplete="off"
                  aria-required="true"
                  aria-describedby="visual-title-hint"
                />
              </div>
              <div>
                <label htmlFor="visual-type" className="eyebrow block text-ink-faint">
                  Type
                </label>
                <select
                  id="visual-type"
                  value={assetType}
                  onChange={(event) => setAssetType(event.target.value as VisualAssetType)}
                  className={fieldClass}
                >
                  {VISUAL_ASSET_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {VISUAL_ASSET_TYPE_LABELS[type]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="visual-alt-text" className="eyebrow block text-ink-faint">
                Alt text
              </label>
              <textarea
                id="visual-alt-text"
                value={altText}
                onChange={(event) => setAltText(event.target.value)}
                className={`${textAreaClass} min-h-20`}
                maxLength={500}
                placeholder="Describe the image for readers who cannot see it."
              />
              <p className="mt-1 text-meta text-ink-soft">
                Used as the accessible image description. If left empty, the title is used instead.
              </p>
            </div>

            <div>
              <label htmlFor="visual-description" className="eyebrow block text-ink-faint">
                Description
              </label>
              <textarea
                id="visual-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className={textAreaClass}
                maxLength={4000}
              />
            </div>

            <EntityLinkPicker
              selectedIds={entityIds}
              archivedLinks={archivedLinks}
              onChange={setEntityIds}
            />

            <div className="border-t border-rule/70 pt-4">
              <p className="eyebrow text-ink-soft">Provenance and rights</p>
              <p className="mt-1 text-meta leading-relaxed text-ink-soft">
                Rights are separate from story canon. Editing provenance resets publication review
                to Unreviewed.
              </p>
              {provenanceLocked ? (
                <p className="mt-2 border border-brass/50 bg-brass/[0.06] px-3 py-2 text-meta text-brass-deep">
                  This asset is published. Move its lifecycle out of Published before editing
                  provenance.
                </p>
              ) : null}
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="visual-creator" className="eyebrow block text-ink-faint">
                    Creator
                  </label>
                  <input
                    id="visual-creator"
                    type="text"
                    value={creator}
                    onChange={(event) => setCreator(event.target.value)}
                    className={fieldClass}
                    maxLength={200}
                    disabled={provenanceLocked}
                  />
                </div>
                <div>
                  <label htmlFor="visual-source-url" className="eyebrow block text-ink-faint">
                    Source URL
                  </label>
                  <input
                    id="visual-source-url"
                    type="url"
                    value={sourceUrl}
                    onChange={(event) => setSourceUrl(event.target.value)}
                    className={fieldClass}
                    maxLength={2000}
                    placeholder="https://"
                    disabled={provenanceLocked}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="visual-attribution" className="eyebrow block text-ink-faint">
                    Attribution
                  </label>
                  <input
                    id="visual-attribution"
                    type="text"
                    value={attribution}
                    onChange={(event) => setAttribution(event.target.value)}
                    className={fieldClass}
                    maxLength={1000}
                    disabled={provenanceLocked}
                  />
                </div>
                <div>
                  <label htmlFor="visual-license" className="eyebrow block text-ink-faint">
                    License
                  </label>
                  <input
                    id="visual-license"
                    type="text"
                    value={license}
                    onChange={(event) => setLicense(event.target.value)}
                    className={fieldClass}
                    maxLength={500}
                    disabled={provenanceLocked}
                  />
                </div>
                <div>
                  <label htmlFor="visual-restrictions" className="eyebrow block text-ink-faint">
                    Restrictions
                  </label>
                  <input
                    id="visual-restrictions"
                    type="text"
                    value={restrictions}
                    onChange={(event) => setRestrictions(event.target.value)}
                    className={fieldClass}
                    maxLength={2000}
                    disabled={provenanceLocked}
                  />
                </div>
              </div>
            </div>

            <DialogFooter>
              <span className="mr-auto hidden self-center text-meta text-ink-faint sm:block">
                {modShortcut("Enter")} to save
              </span>
              <Button type="button" variant="ghost" onClick={onClose} disabled={save.isPending}>
                Cancel
              </Button>
              <Button type="submit" variant="outline" disabled={!canSave}>
                {save.isPending
                  ? editing
                    ? "Saving…"
                    : "Adding…"
                  : editing
                    ? "Save changes"
                    : "Add visual"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function VisualAssetImportDialog({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (saved: VisualAsset) => Promise<void> | void;
}) {
  return <VisualAssetFormDialog onClose={onClose} onSaved={(saved) => onSaved(saved)} />;
}

export function VisualAssetEditDialog({
  asset,
  onClose,
  onSaved,
}: {
  asset: VisualAsset;
  onClose: () => void;
  onSaved: (saved: VisualAsset, previous: VisualAsset) => Promise<void> | void;
}) {
  return (
    <VisualAssetFormDialog
      asset={asset}
      onClose={onClose}
      onSaved={(saved) => onSaved(saved, asset)}
    />
  );
}

export function VisualAssetDetailDialog({
  asset,
  onClose,
  onEdit,
  onAssetUpdated,
}: {
  asset: VisualAsset;
  onClose: () => void;
  onEdit: () => void;
  onAssetUpdated: (updated: VisualAsset) => Promise<void> | void;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [noteState, setNoteState] = useState({
    assetId: asset.id,
    baseNote: asset.publicationNote,
    value: asset.publicationNote,
  });
  const note =
    noteState.assetId === asset.id && noteState.baseNote === asset.publicationNote
      ? noteState.value
      : asset.publicationNote;
  const setNote = (value: string) => {
    setNoteFeedback(null);
    setNoteState({ assetId: asset.id, baseNote: asset.publicationNote, value });
  };
  const noteDirty = note.trim() !== asset.publicationNote.trim();
  const [error, setError] = useState<string | null>(null);
  const [noteFeedback, setNoteFeedback] = useState<string | null>(null);
  const [confirmSupersede, setConfirmSupersede] = useState(false);

  useEffect(() => {
    if (asset.lifecycleStatus === "superseded") titleRef.current?.focus();
  }, [asset.lifecycleStatus]);

  const locked = asset.lifecycleStatus === "superseded";
  const published = asset.lifecycleStatus === "published";

  const lifecycle = useMutation({
    mutationFn: (status: VisualAssetLifecycleStatus) =>
      command("set_visual_asset_lifecycle", { input: { assetId: asset.id, status } }),
    onSuccess: async (updated, status) => {
      setError(null);
      toast.success(
        status === "superseded"
          ? "Visual asset superseded."
          : `Canon status set to ${VISUAL_ASSET_LIFECYCLE_LABELS[status]}.`,
      );
      await onAssetUpdated(updated);
    },
    onError: (mutationError) => {
      const message = errorMessage(mutationError);
      setError(message);
      setConfirmSupersede(false);
      toast.error("Could not change the visual asset lifecycle.", { description: message });
    },
  });

  const publication = useMutation({
    mutationFn: (input: { status: VisualAssetPublicationStatus; note: string | null }) =>
      command("review_visual_asset_publication", {
        input: { assetId: asset.id, status: input.status, note: input.note },
      }),
    onSuccess: async (updated) => {
      setError(null);
      setNoteFeedback(null);
      toast.success("Publication rights updated.");
      await onAssetUpdated(updated);
    },
    onError: (mutationError) => {
      const message = errorMessage(mutationError);
      setError(message);
      toast.error("Could not update publication rights.", { description: message });
    },
  });

  const saveNote = useMutation({
    mutationFn: () =>
      command("review_visual_asset_publication", {
        input: {
          assetId: asset.id,
          status: asset.publicationStatus,
          note: note.trim() || null,
        },
      }),
    onSuccess: async (updated) => {
      setError(null);
      setNoteFeedback("Publication note saved.");
      toast.success("Publication note saved.");
      await onAssetUpdated(updated);
    },
    onError: (mutationError) => {
      const message = errorMessage(mutationError);
      setError(message);
      toast.error("Could not save the publication note.", { description: message });
    },
  });

  const mutationBusy = lifecycle.isPending || publication.isPending || saveNote.isPending;

  return (
    <>
      <Dialog open onOpenChange={(next) => !mutationBusy && !next && onClose()}>
        <DialogContent
          aria-describedby="visual-detail-description"
          className="max-h-[calc(100dvh-2rem)] max-w-3xl overflow-y-auto scroll-thin"
          onOpenAutoFocus={(focusEvent) => {
            focusEvent.preventDefault();
            titleRef.current?.focus();
          }}
        >
          <DialogHeader>
            <p className="eyebrow text-vermilion">Visual asset</p>
            <DialogTitle ref={titleRef} tabIndex={-1}>
              {asset.title}
            </DialogTitle>
            <DialogDescription id="visual-detail-description">
              Review the image, provenance, story canon status, and publication rights. Story canon
              and publication rights are approved separately.
            </DialogDescription>
          </DialogHeader>

          {locked ? (
            <p
              role="alert"
              className="mt-4 border border-rule bg-paper/70 px-3 py-2 text-sm text-ink"
            >
              Superseded visual assets are read-only. Metadata and linked entities stay available
              for reference.
            </p>
          ) : null}
          {error ? (
            <p
              role="alert"
              className="mt-4 border border-vermilion/40 bg-vermilion/5 px-3 py-2 text-sm text-vermilion"
            >
              {error}
            </p>
          ) : null}

          <div className="mt-5 space-y-5">
            <VisualAssetPreview asset={asset} detail />
            {!asset.fileAvailable ? (
              <p
                role="alert"
                className="border border-vermilion/40 bg-vermilion/5 px-3 py-2 text-sm text-vermilion"
              >
                The image file is missing from this project. Metadata is still available.
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-1.5">
              <CanonBadge status={asset.lifecycleStatus} />
              <RightsBadge status={asset.publicationStatus} />
              <span className="border border-rule-strong bg-paper px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em] text-ink-soft">
                {VISUAL_ASSET_TYPE_LABELS[asset.assetType]}
              </span>
              <span className="border border-rule px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em] text-ink-soft">
                {VISUAL_ASSET_ORIGIN_LABELS[asset.origin]}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="eyebrow text-ink-soft">Description</p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                  {asset.description.trim() || "No description recorded."}
                </p>
              </div>
              <div>
                <p className="eyebrow text-ink-soft">Alt text</p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                  {asset.altText?.trim() ||
                    "No alt text recorded. The title is used as the image alternative."}
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-1 gap-x-4 gap-y-3 border-t border-rule/70 pt-4 sm:grid-cols-2">
              <DetailMeta label="Original file">{asset.originalFileName}</DetailMeta>
              <DetailMeta label="MIME type">{asset.mimeType}</DetailMeta>
              <DetailMeta label="File size">{formatByteSize(asset.byteSize)}</DetailMeta>
              <DetailMeta label="Created">{formatVisualTimestamp(asset.createdAt)}</DetailMeta>
              <DetailMeta label="Updated">{formatVisualTimestamp(asset.updatedAt)}</DetailMeta>
              <DetailMeta label="Creator">{asset.creator || "Not recorded"}</DetailMeta>
              <DetailMeta label="Attribution">{asset.attribution || "Not recorded"}</DetailMeta>
              <DetailMeta label="License">{asset.license || "Not recorded"}</DetailMeta>
              <DetailMeta label="Restrictions">{asset.restrictions || "None recorded"}</DetailMeta>
              <div className="min-w-0 sm:col-span-2">
                <dt className="font-mono text-micro uppercase tracking-[0.11em] text-ink-soft">
                  Source URL
                </dt>
                <dd className="mt-0.5 break-words text-sm leading-snug text-ink">
                  {asset.sourceUrl ? (
                    <a
                      href={asset.sourceUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 break-all text-vermilion underline decoration-vermilion/40 underline-offset-2 hover:decoration-vermilion"
                    >
                      {asset.sourceUrl}
                      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </a>
                  ) : (
                    "Not recorded"
                  )}
                </dd>
              </div>
              <div className="min-w-0 sm:col-span-2">
                <dt className="font-mono text-micro uppercase tracking-[0.11em] text-ink-soft">
                  SHA-256 content hash
                </dt>
                <dd className="mt-0.5 break-all font-mono text-meta leading-snug text-ink">
                  {asset.contentHash}
                </dd>
              </div>
              <div className="min-w-0 sm:col-span-2">
                <dt className="font-mono text-micro uppercase tracking-[0.11em] text-ink-soft">
                  Project-relative path
                </dt>
                <dd className="mt-0.5 break-all font-mono text-meta leading-snug text-ink">
                  {asset.filePath}
                </dd>
              </div>
              {asset.provider || asset.model || asset.prompt || asset.generationSettings ? (
                <>
                  {asset.provider ? (
                    <DetailMeta label="Provider">{asset.provider}</DetailMeta>
                  ) : null}
                  {asset.model ? <DetailMeta label="Model">{asset.model}</DetailMeta> : null}
                  {asset.prompt ? (
                    <div className="min-w-0 sm:col-span-2">
                      <dt className="font-mono text-micro uppercase tracking-[0.11em] text-ink-soft">
                        Prompt
                      </dt>
                      <dd className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-snug text-ink">
                        {asset.prompt}
                      </dd>
                    </div>
                  ) : null}
                  {asset.generationSettings ? (
                    <div className="min-w-0 sm:col-span-2">
                      <dt className="font-mono text-micro uppercase tracking-[0.11em] text-ink-soft">
                        Generation settings
                      </dt>
                      <dd className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-snug text-ink">
                        {asset.generationSettings}
                      </dd>
                    </div>
                  ) : null}
                </>
              ) : null}
            </dl>

            <div className="border-t border-rule/70 pt-4">
              <p className="eyebrow text-ink-soft">Linked story entities</p>
              {asset.linkedEntities.length === 0 ? (
                <p className="mt-1 text-sm text-ink-soft">No linked story entities.</p>
              ) : (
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
              )}
            </div>

            <section
              aria-labelledby="visual-canon-heading"
              className="border-t border-rule/70 pt-4"
            >
              <h4 id="visual-canon-heading" className="eyebrow text-ink">
                Story canon
              </h4>
              <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                Marks whether this image is approved as visual canon for the story. It does not
                grant publication rights.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <CanonBadge status={asset.lifecycleStatus} />
                <span className="text-meta text-ink-faint">
                  {VISUAL_ASSET_LIFECYCLE_LABELS[asset.lifecycleStatus]}
                </span>
              </div>
              {!locked ? (
                <>
                  <div
                    role="group"
                    aria-label="Story canon status actions"
                    className="mt-3 flex flex-wrap items-center gap-1.5"
                  >
                    {VISUAL_ASSET_ACTION_TARGETS.filter(
                      (target) => target !== asset.lifecycleStatus,
                    ).map((target) => {
                      const state = lifecycleActionState(asset, target);
                      return (
                        <Button
                          key={target}
                          size="sm"
                          variant={state.allowed ? "outline" : "quiet"}
                          onClick={() => lifecycle.mutate(target)}
                          disabled={!state.allowed || mutationBusy}
                          title={state.reason ?? undefined}
                        >
                          {target === "approved" ? (
                            <Check className="h-3 w-3" aria-hidden="true" />
                          ) : null}
                          {lifecycleActionLabel(asset.lifecycleStatus, target)}
                        </Button>
                      );
                    })}
                    {isApprovedLifecycle(asset.lifecycleStatus) ? (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => setConfirmSupersede(true)}
                        disabled={mutationBusy}
                      >
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        Supersede visual asset
                      </Button>
                    ) : null}
                  </div>
                  {!isApprovedLifecycle(asset.lifecycleStatus) ? (
                    <p className="mt-2 text-meta text-ink-soft">
                      Approve the visual asset as canon to unlock Production ready and Published.
                    </p>
                  ) : asset.lifecycleStatus !== "published" &&
                    asset.publicationStatus !== "approved" ? (
                    <p className="mt-2 text-meta text-ink-soft">
                      Clear publication rights to unlock Published.
                    </p>
                  ) : null}
                  {published ? (
                    <p className="mt-2 text-meta text-ink-soft">
                      Move the asset out of Published before changing publication rights or
                      provenance.
                    </p>
                  ) : null}
                </>
              ) : null}
            </section>

            <section
              aria-labelledby="visual-rights-heading"
              className="border-t border-rule/70 pt-4"
            >
              <h4 id="visual-rights-heading" className="eyebrow text-ink">
                Publication rights
              </h4>
              <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                Separate from story canon. Confirm that you have the rights to publish this image
                before clearing it.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <RightsBadge status={asset.publicationStatus} />
                {asset.publicationReviewedAt ? (
                  <span className="text-meta text-ink-faint">
                    Last reviewed {formatVisualTimestamp(asset.publicationReviewedAt)}
                  </span>
                ) : (
                  <span className="text-meta text-ink-faint">Not reviewed yet</span>
                )}
              </div>
              {locked ? (
                asset.publicationNote ? (
                  <p className="mt-2 text-meta leading-relaxed text-ink-soft">
                    Rights note · {asset.publicationNote}
                  </p>
                ) : null
              ) : (
                <>
                  <label
                    htmlFor="visual-publication-note"
                    className="mt-3 block text-meta text-ink-soft"
                  >
                    Publication rights note (optional)
                  </label>
                  <textarea
                    id="visual-publication-note"
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    className={`${textAreaClass} min-h-20`}
                    maxLength={1000}
                    disabled={publication.isPending}
                    placeholder="For example: signed licence on file, or rights check pending."
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => saveNote.mutate()}
                      disabled={!noteDirty || mutationBusy}
                    >
                      {saveNote.isPending ? "Saving note…" : "Save note"}
                    </Button>
                    {noteFeedback ? (
                      <span role="status" className="text-meta text-moss">
                        {noteFeedback}
                      </span>
                    ) : (
                      <span className="text-meta text-ink-faint">
                        Saves the note without changing the rights decision.
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        publication.mutate({
                          status: "approved",
                          note: note.trim() || null,
                        })
                      }
                      disabled={mutationBusy}
                    >
                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      Clear for publication
                    </Button>
                    <Button
                      size="sm"
                      variant="quiet"
                      onClick={() =>
                        publication.mutate({
                          status: "notApproved",
                          note: note.trim() || null,
                        })
                      }
                      disabled={mutationBusy || published}
                    >
                      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                      Not cleared
                    </Button>
                    <Button
                      size="sm"
                      variant="quiet"
                      onClick={() => {
                        setNote("");
                        publication.mutate({ status: "unreviewed", note: null });
                      }}
                      disabled={mutationBusy || published}
                    >
                      Reset to Unreviewed
                    </Button>
                  </div>
                  {published ? (
                    <p className="mt-2 text-meta text-ink-soft">
                      Move the lifecycle out of Published before changing publication rights.
                    </p>
                  ) : null}
                </>
              )}
            </section>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={onClose} disabled={mutationBusy}>
              Close
            </Button>
            {!locked ? (
              <Button variant="outline" onClick={onEdit} disabled={mutationBusy}>
                <Pencil className="h-3 w-3" aria-hidden="true" />
                Edit
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmSupersede}
        onOpenChange={(next) => {
          if (!lifecycle.isPending) setConfirmSupersede(next);
        }}
        title="Supersede visual asset?"
        description="Superseded is permanent. This visual asset stays in the library as read-only history and can no longer be edited, linked, or reviewed."
        actionLabel="Supersede"
        busy={lifecycle.isPending}
        onConfirm={() => {
          setConfirmSupersede(false);
          lifecycle.mutate("superseded");
        }}
      />
    </>
  );
}

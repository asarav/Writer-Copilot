import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2, Search } from "lucide-react";
import type {
  MeaningRecord,
  NarrativeEvent,
  Scene,
  VisualAsset,
  VisualBoard,
  VisualBoardItem,
  VisualBoardItemSize,
  VisualBoardItemType,
  VisualBoardKind,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { submitOnModEnter } from "@/lib/keyboard";
import { cn } from "@/lib/utils";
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
import { CanonBadge, RightsBadge } from "@/features/workspace/visual-asset-card";
import { VISUAL_ASSET_LIFECYCLE_LABELS } from "@/features/workspace/visual-asset-model";
import {
  BOARD_ITEM_SIZES,
  BOARD_ITEM_SIZE_LABELS,
  BOARD_ITEM_TYPES,
  BOARD_ITEM_TYPE_LABELS,
  BOARD_KIND_DESCRIPTIONS,
  BOARD_KIND_LABELS,
  BOARD_KINDS,
  canAddAssetToBoard,
} from "@/features/workspace/visual-boards-model";

const fieldClass =
  "mt-1 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink disabled:cursor-not-allowed disabled:opacity-60";
const textAreaClass =
  "mt-1 min-h-24 w-full resize-y border border-rule bg-paper-raised px-2 py-2 text-sm text-ink disabled:cursor-not-allowed disabled:opacity-60";

export function BoardFormDialog({
  board,
  onClose,
  onSaved,
}: {
  board?: VisualBoard;
  onClose: () => void;
  onSaved: (saved: VisualBoard, message: string) => void;
}) {
  const editing = Boolean(board);
  const [title, setTitle] = useState(board?.title ?? "");
  const [description, setDescription] = useState(board?.description ?? "");
  const [boardKind, setBoardKind] = useState<VisualBoardKind>(board?.boardKind ?? "canon");
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const save = useMutation({
    mutationFn: () =>
      board
        ? command("update_visual_board", {
            input: { boardId: board.id, title, description },
          })
        : command("create_visual_board", {
            input: { title, description, boardKind },
          }),
    onSuccess: (saved) => {
      onSaved(
        saved,
        board
          ? "Board updated."
          : boardKind === "canon"
            ? "Visual canon board created."
            : "Mood board created.",
      );
    },
    onError: (mutationError) => {
      busyRef.current = false;
      setError(errorMessage(mutationError));
    },
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (save.isPending || busyRef.current) return;
    busyRef.current = true;
    setError(null);
    save.mutate();
  };

  const close = () => {
    if (!save.isPending) onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : close())}>
      <DialogContent
        className="flex max-h-[calc(100vh-2rem)] max-w-xl flex-col overflow-hidden"
        aria-describedby="board-form-description"
      >
        <DialogHeader>
          <p className="eyebrow text-vermilion">Boards</p>
          <DialogTitle>{editing ? "Edit board" : "New board"}</DialogTitle>
          <DialogDescription id="board-form-description">
            {editing
              ? "Update the board title or description. Items and their order stay unchanged."
              : "Name a board for references you choose by hand. Nothing is added automatically."}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={submit}
          onKeyDown={submitOnModEnter}
          className="mt-5 min-h-0 space-y-4 overflow-y-auto pr-1"
        >
          {error ? (
            <p
              role="alert"
              className="border border-vermilion/40 bg-vermilion/5 px-3 py-2 text-sm text-vermilion"
            >
              {error}
            </p>
          ) : null}
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="board-title" className="eyebrow block text-ink-faint">
                Title
              </label>
              <span id="board-title-hint" className="text-meta text-vermilion">
                Required
              </span>
            </div>
            <input
              ref={titleRef}
              id="board-title"
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className={fieldClass}
              maxLength={200}
              autoComplete="off"
              aria-required="true"
              aria-describedby="board-title-hint"
              disabled={save.isPending}
            />
          </div>
          <div>
            <label htmlFor="board-description" className="eyebrow block text-ink-faint">
              Description (optional)
            </label>
            <textarea
              id="board-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className={textAreaClass}
              maxLength={2000}
              placeholder="What this board is for or what it should hold."
              disabled={save.isPending}
            />
          </div>
          {editing && board ? (
            <div>
              <p className="eyebrow text-ink-faint">Board type</p>
              <p className="mt-1 text-sm text-ink">
                {BOARD_KIND_LABELS[board.boardKind]}. Board type cannot be changed after creation.
              </p>
            </div>
          ) : (
            <fieldset>
              <legend className="eyebrow text-ink-faint">Board type</legend>
              <div className="mt-2 space-y-2">
                {BOARD_KINDS.map((kind) => (
                  <label
                    key={kind}
                    className={cn(
                      "flex cursor-pointer items-start gap-2 border px-3 py-2 text-sm",
                      boardKind === kind
                        ? "border-vermilion bg-vermilion/[0.04]"
                        : "border-rule bg-paper-raised/50 hover:border-rule-strong",
                    )}
                  >
                    <input
                      type="radio"
                      name="board-kind"
                      value={kind}
                      checked={boardKind === kind}
                      onChange={() => setBoardKind(kind)}
                      className="mt-1"
                      disabled={save.isPending}
                    />
                    <span>
                      <span className="block font-medium text-ink">{BOARD_KIND_LABELS[kind]}</span>
                      <span className="mt-0.5 block text-meta leading-relaxed text-ink-soft">
                        {BOARD_KIND_DESCRIPTIONS[kind]}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <DialogFooter>
            <span className="mr-auto hidden self-center text-meta text-ink-faint sm:block">
              Ctrl/Cmd+Enter to save
            </span>
            <Button type="button" variant="ghost" onClick={close} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" variant="outline" disabled={save.isPending}>
              {save.isPending
                ? editing
                  ? "Saving…"
                  : "Creating…"
                : editing
                  ? "Save board"
                  : "Create board"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface TargetCandidate {
  id: string;
  title: string;
  detail: string;
  asset?: VisualAsset;
  alreadyOnBoard: boolean;
}

export function BoardItemFormDialog({
  mode,
  board,
  item,
  onClose,
  onSaved,
}: {
  mode: "add" | "edit";
  board: VisualBoard;
  item?: VisualBoardItem;
  onClose: () => void;
  onSaved: (saved: VisualBoard, message: string) => void;
}) {
  const adding = mode === "add";
  const [itemType, setItemType] = useState<VisualBoardItemType>(item?.itemType ?? "visualAsset");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [size, setSize] = useState<VisualBoardItemSize>(item?.size ?? "standard");
  const [groupLabel, setGroupLabel] = useState(item?.groupLabel ?? "");
  const [note, setNote] = useState(item?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const sizeRef = useRef<HTMLSelectElement>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    if (adding) searchRef.current?.focus();
    else sizeRef.current?.focus();
  }, [adding]);

  const enabled = adding;
  const assetsQuery = useQuery({
    queryKey: queryKeys.visualAssets,
    queryFn: () => command("list_visual_assets"),
    enabled,
    staleTime: 0,
  });
  const entitiesQuery = useQuery({
    queryKey: queryKeys.entities("", null),
    queryFn: () => command("list_entities", { filter: { query: null, kind: null } }),
    enabled: enabled && itemType === "entity",
    staleTime: 0,
  });
  const scenesQuery = useQuery({
    queryKey: queryKeys.scenes(null),
    queryFn: () => command("list_scenes", { documentId: null }),
    enabled: enabled && itemType === "scene",
    staleTime: 0,
  });
  const eventsQuery = useQuery({
    queryKey: queryKeys.events,
    queryFn: () => command("list_events"),
    enabled: enabled && itemType === "event",
    staleTime: 0,
  });
  const meaningsQuery = useQuery({
    queryKey: queryKeys.meaningRecords,
    queryFn: () => command("list_meaning_records"),
    enabled: enabled && itemType === "meaningRecord",
    staleTime: 0,
  });

  const assetList = useMemo<VisualAsset[]>(() => assetsQuery.data ?? [], [assetsQuery.data]);
  const candidateQuery = {
    visualAsset: assetsQuery,
    entity: entitiesQuery,
    scene: scenesQuery,
    event: eventsQuery,
    meaningRecord: meaningsQuery,
  }[itemType];

  const candidates = useMemo<TargetCandidate[]>(() => {
    if (!adding) return [];
    const existing = new Set(
      board.items
        .map((entry) => `${entry.itemType}:${entry.targetId}`)
        .filter((key) => key !== `${item?.itemType}:${item?.targetId}`),
    );
    switch (itemType) {
      case "visualAsset":
        return assetList
          .filter((asset) => canAddAssetToBoard(board.boardKind, asset))
          .map((asset) => ({
            id: asset.id,
            title: asset.title,
            detail: asset.description,
            asset,
            alreadyOnBoard: existing.has(`visualAsset:${asset.id}`),
          }));
      case "entity":
        return (
          (entitiesQuery.data ?? []) as Array<{
            id: string;
            name: string;
            kind: keyof typeof KIND_LABELS;
            description: string;
            status: string;
          }>
        )
          .filter((entity) => entity.status === "active")
          .map((entity) => ({
            id: entity.id,
            title: entity.name,
            detail: `${KIND_LABELS[entity.kind]}${entity.description ? ` · ${entity.description}` : ""}`,
            alreadyOnBoard: existing.has(`entity:${entity.id}`),
          }));
      case "scene":
        return ((scenesQuery.data ?? []) as Scene[])
          .filter((scene) => !scene.archivedAt)
          .map((scene) => ({
            id: scene.id,
            title: scene.title,
            detail: scene.summary,
            alreadyOnBoard: existing.has(`scene:${scene.id}`),
          }));
      case "event":
        return ((eventsQuery.data ?? []) as NarrativeEvent[])
          .filter((event) => !event.archivedAt)
          .map((event) => ({
            id: event.id,
            title: event.title,
            detail: event.summary,
            alreadyOnBoard: existing.has(`event:${event.id}`),
          }));
      case "meaningRecord":
        return ((meaningsQuery.data ?? []) as MeaningRecord[])
          .filter((record) => !record.archivedAt)
          .map((record) => ({
            id: record.id,
            title: record.title,
            detail: record.statement,
            alreadyOnBoard: existing.has(`meaningRecord:${record.id}`),
          }));
    }
  }, [
    adding,
    board.boardKind,
    board.items,
    entitiesQuery.data,
    eventsQuery.data,
    item?.itemType,
    item?.targetId,
    itemType,
    meaningsQuery.data,
    scenesQuery.data,
    assetList,
  ]);

  const query = search.trim().toLocaleLowerCase();
  const filtered = candidates.filter(
    (candidate) =>
      !query ||
      candidate.title.toLocaleLowerCase().includes(query) ||
      candidate.detail.toLocaleLowerCase().includes(query),
  );
  const existingGroups = [
    ...new Set(board.items.map((entry) => entry.groupLabel).filter(Boolean)),
  ] as string[];

  const save = useMutation({
    mutationFn: () => {
      if (adding) {
        if (!selectedId) throw new Error("Choose an item before adding it to the board.");
        return command("add_visual_board_item", {
          input: {
            boardId: board.id,
            itemType,
            targetId: selectedId,
            size,
            groupLabel: groupLabel.trim() || null,
            note,
          },
        });
      }
      if (!item) throw new Error("That board item no longer exists.");
      return command("update_visual_board_item", {
        input: {
          itemId: item.id,
          size,
          groupLabel: groupLabel.trim() || null,
          note,
        },
      });
    },
    onSuccess: (saved) => {
      onSaved(saved, adding ? "Item added to board." : "Board item saved.");
    },
    onError: (mutationError) => {
      busyRef.current = false;
      setError(errorMessage(mutationError));
    },
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (save.isPending || busyRef.current) return;
    busyRef.current = true;
    setError(null);
    save.mutate();
  };
  const close = () => {
    if (!save.isPending) onClose();
  };
  const selected = candidates.find((candidate) => candidate.id === selectedId);

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : close())}>
      <DialogContent
        className="flex max-h-[calc(100vh-2rem)] max-w-2xl flex-col overflow-hidden"
        aria-describedby="board-item-form-description"
      >
        <DialogHeader>
          <p className="eyebrow text-vermilion">Boards</p>
          <DialogTitle>
            {adding ? "Add item to board" : `Edit item: ${item?.title ?? ""}`}
          </DialogTitle>
          <DialogDescription id="board-item-form-description">
            {adding
              ? `${BOARD_KIND_LABELS[board.boardKind]} · ${board.title}. Choose one record, then set its size, optional group, and note.`
              : "Change how this item appears on the board. The source record stays unchanged."}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={submit}
          onKeyDown={submitOnModEnter}
          className="mt-4 flex min-h-0 flex-1 flex-col gap-3 overflow-hidden"
        >
          {error ? (
            <p
              role="alert"
              className="border border-vermilion/40 bg-vermilion/5 px-3 py-2 text-sm text-vermilion"
            >
              {error}
            </p>
          ) : null}
          {adding ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="board-item-type" className="eyebrow block text-ink-faint">
                    Item type
                  </label>
                  <select
                    id="board-item-type"
                    value={itemType}
                    onChange={(event) => {
                      setItemType(event.target.value as VisualBoardItemType);
                      setSelectedId(null);
                      setSearch("");
                    }}
                    className={fieldClass}
                    disabled={save.isPending}
                  >
                    {BOARD_ITEM_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {BOARD_ITEM_TYPE_LABELS[type]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="board-item-search" className="eyebrow block text-ink-faint">
                    Search
                  </label>
                  <div className="relative mt-1">
                    <Search
                      className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint"
                      aria-hidden="true"
                    />
                    <input
                      ref={searchRef}
                      id="board-item-search"
                      type="search"
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setSelectedId(null);
                      }}
                      placeholder={`Search ${BOARD_ITEM_TYPE_LABELS[itemType].toLocaleLowerCase()}s`}
                      autoComplete="off"
                      className="h-10 w-full border border-rule bg-paper-raised pl-8 pr-2 text-sm text-ink placeholder:text-ink-faint focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion"
                      disabled={save.isPending}
                    />
                  </div>
                </div>
              </div>
              <p className="text-meta leading-relaxed text-ink-soft" id="board-item-rule-note">
                {board.boardKind === "canon"
                  ? "Only canon-approved visual assets are offered for a visual canon board. Entities, scenes, events, and meaning records are added as reference cards."
                  : "Mood boards may include exploratory assets. Assets that are not canon approved are marked Exploratory · Not canon approved."}
              </p>
              {candidateQuery.isPending ? (
                <div className="flex items-center gap-2 border border-rule px-3 py-6 text-sm text-ink-soft">
                  <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
                  Reading {BOARD_ITEM_TYPE_LABELS[itemType].toLocaleLowerCase()}s…
                </div>
              ) : candidateQuery.isError ? (
                <div
                  role="alert"
                  className="flex flex-wrap items-center gap-3 border border-vermilion/40 bg-vermilion/5 px-3 py-2 text-sm text-vermilion"
                >
                  <span>
                    Could not load {BOARD_ITEM_TYPE_LABELS[itemType].toLocaleLowerCase()}s.{" "}
                    {errorMessage(candidateQuery.error)}
                  </span>
                  <Button size="sm" variant="outline" onClick={() => void candidateQuery.refetch()}>
                    Retry
                  </Button>
                </div>
              ) : filtered.length === 0 ? (
                <div className="border border-dashed border-rule px-4 py-6 text-center">
                  <p className="font-serif text-base text-ink">
                    {candidates.length === 0
                      ? board.boardKind === "canon" && itemType === "visualAsset"
                        ? "No canon-approved visual assets yet."
                        : `No ${BOARD_ITEM_TYPE_LABELS[itemType].toLocaleLowerCase()}s available.`
                      : "No items match this search."}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                    {board.boardKind === "canon" && itemType === "visualAsset"
                      ? "Approve a visual asset as canon in Library before adding it to a visual canon board."
                      : "Change the search or item type to see other choices."}
                  </p>
                </div>
              ) : (
                <fieldset className="scroll-thin min-h-0 flex-1 overflow-y-auto border border-rule bg-paper-raised/35 p-2">
                  <legend className="sr-only">Choose an item</legend>
                  <ul className="space-y-1.5">
                    {filtered.map((candidate) => (
                      <li key={candidate.id}>
                        <label
                          className={cn(
                            "flex items-start gap-2 border px-2.5 py-2",
                            candidate.alreadyOnBoard
                              ? "cursor-not-allowed border-rule bg-paper/40 opacity-70"
                              : selectedId === candidate.id
                                ? "cursor-pointer border-vermilion bg-vermilion/[0.04]"
                                : "cursor-pointer border-transparent hover:border-rule-strong hover:bg-paper",
                          )}
                        >
                          <input
                            type="radio"
                            name="board-target"
                            value={candidate.id}
                            checked={selectedId === candidate.id}
                            onChange={() => setSelectedId(candidate.id)}
                            disabled={candidate.alreadyOnBoard || save.isPending}
                            className="mt-1"
                            aria-label={`Select ${candidate.title}`}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className="break-words text-sm font-medium text-ink">
                                {candidate.title}
                              </span>
                              {candidate.asset ? (
                                <>
                                  <CanonBadge status={candidate.asset.lifecycleStatus} />
                                  <RightsBadge status={candidate.asset.publicationStatus} />
                                  {board.boardKind === "mood" &&
                                  candidate.asset.lifecycleStatus !== "approved" &&
                                  candidate.asset.lifecycleStatus !== "productionReady" &&
                                  candidate.asset.lifecycleStatus !== "published" ? (
                                    <span className="inline-flex items-center border border-brass/50 bg-brass/[0.08] px-2 py-0.5 font-mono text-micro uppercase tracking-[0.08em] text-brass-deep">
                                      Exploratory · Not canon approved
                                    </span>
                                  ) : null}
                                </>
                              ) : null}
                              {candidate.alreadyOnBoard ? (
                                <span className="font-mono text-micro uppercase tracking-[0.08em] text-ink-faint">
                                  Already on board
                                </span>
                              ) : null}
                            </span>
                            {candidate.detail ? (
                              <span className="mt-0.5 line-clamp-2 block text-meta leading-relaxed text-ink-soft">
                                {candidate.detail}
                              </span>
                            ) : null}
                            {candidate.asset ? (
                              <span className="mt-0.5 block text-meta text-ink-faint">
                                {VISUAL_ASSET_LIFECYCLE_LABELS[candidate.asset.lifecycleStatus]} ·{" "}
                                {candidate.asset.lifecycleStatus === "superseded"
                                  ? "Superseded"
                                  : "Local asset"}
                              </span>
                            ) : null}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </fieldset>
              )}
            </>
          ) : (
            <p className="border border-rule bg-paper-raised/50 px-3 py-2 text-sm text-ink-soft">
              {BOARD_ITEM_TYPE_LABELS[item?.itemType ?? "visualAsset"]} · {item?.title}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="board-item-size" className="eyebrow block text-ink-faint">
                Size
              </label>
              <select
                ref={sizeRef}
                id="board-item-size"
                value={size}
                onChange={(event) => setSize(event.target.value as VisualBoardItemSize)}
                className={fieldClass}
                disabled={save.isPending}
              >
                {BOARD_ITEM_SIZES.map((value) => (
                  <option key={value} value={value}>
                    {BOARD_ITEM_SIZE_LABELS[value]}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-meta text-ink-faint">
                Wide spans two columns. Tall gives the item more height.
              </p>
            </div>
            <div>
              <label htmlFor="board-item-group" className="eyebrow block text-ink-faint">
                Group label (optional)
              </label>
              <input
                id="board-item-group"
                type="text"
                list="board-group-options"
                value={groupLabel}
                onChange={(event) => setGroupLabel(event.target.value)}
                className={fieldClass}
                maxLength={80}
                placeholder="For example: People"
                autoComplete="off"
                disabled={save.isPending}
              />
              <datalist id="board-group-options">
                {existingGroups.map((label) => (
                  <option key={label} value={label} />
                ))}
              </datalist>
              <p className="mt-1 text-meta text-ink-faint">
                Use the same label to place items in one section.
              </p>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="board-item-note" className="eyebrow block text-ink-faint">
                Note (optional)
              </label>
              <textarea
                id="board-item-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className={cn(textAreaClass, "min-h-16")}
                maxLength={1000}
                placeholder="Why this item belongs on the board."
                disabled={save.isPending}
              />
            </div>
          </div>
          <DialogFooter>
            <span className="mr-auto hidden self-center text-meta text-ink-faint sm:block">
              Ctrl/Cmd+Enter to save
            </span>
            <Button type="button" variant="ghost" onClick={close} disabled={save.isPending}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="outline"
              disabled={
                save.isPending || (adding && (!selectedId || Boolean(selected?.alreadyOnBoard)))
              }
            >
              {save.isPending
                ? adding
                  ? "Adding…"
                  : "Saving…"
                : adding
                  ? "Add to board"
                  : "Save item"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

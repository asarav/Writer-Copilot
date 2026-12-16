import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Eye, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { VisualAsset, VisualBoard, VisualBoardItem } from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  VisualAssetPreview,
  CanonBadge,
  RightsBadge,
} from "@/features/workspace/visual-asset-card";
import {
  VisualAssetDetailDialog,
  VisualAssetEditDialog,
} from "@/features/workspace/visual-asset-dialogs";
import { ConfirmDialog } from "@/features/workspace/scene-event-shared";
import { BoardFormDialog, BoardItemFormDialog } from "@/features/workspace/visual-board-dialogs";
import {
  BOARD_ITEM_TYPE_LABELS,
  BOARD_KIND_DESCRIPTIONS,
  BOARD_KIND_LABELS,
  boardAssetExploratory,
  boardAssetNeedsApprovalWarning,
  boardItemSizeClass,
  groupBoardItems,
  groupHeading,
} from "@/features/workspace/visual-boards-model";

type FocusTarget =
  | { kind: "move"; itemId: string; direction: "earlier" | "later" }
  | { kind: "add-item" }
  | { kind: "board-heading" };

type BoardDialog =
  | { mode: "create" }
  | { mode: "edit"; board: VisualBoard }
  | { mode: "add-item"; board: VisualBoard }
  | { mode: "edit-item"; board: VisualBoard; item: VisualBoardItem };

const itemButtonClass =
  "border border-transparent px-2 py-1 text-meta text-ink-soft hover:border-rule-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion disabled:cursor-not-allowed disabled:opacity-40";

const SELECTED_BOARD_KEY = "writer-copilot.visuals-selected-board";

function readSelectedBoardId(): string | null {
  try {
    return window.sessionStorage.getItem(SELECTED_BOARD_KEY);
  } catch {
    return null;
  }
}

export function VisualBoardsView() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedIdState] = useState<string | null>(readSelectedBoardId);
  const setSelectedId = (next: string | null) => {
    setSelectedIdState(next);
    try {
      if (next) window.sessionStorage.setItem(SELECTED_BOARD_KEY, next);
      else window.sessionStorage.removeItem(SELECTED_BOARD_KEY);
    } catch {
      // Session storage is optional; the view still selects the first board.
    }
  };
  const [dialog, setDialog] = useState<BoardDialog | null>(null);
  const [deleteBoard, setDeleteBoard] = useState<VisualBoard | null>(null);
  const [detailAssetId, setDetailAssetId] = useState<string | null>(null);
  const [editAssetId, setEditAssetId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [pendingFocus, setPendingFocus] = useState<FocusTarget | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const addItemRef = useRef<HTMLButtonElement>(null);

  const boardsQuery = useQuery({
    queryKey: queryKeys.visualBoards,
    queryFn: () => command("list_visual_boards"),
    staleTime: 0,
  });
  const assetsQuery = useQuery({
    queryKey: queryKeys.visualAssets,
    queryFn: () => command("list_visual_assets"),
    staleTime: 0,
    retry: false,
  });
  const boards = useMemo(() => boardsQuery.data ?? [], [boardsQuery.data]);
  const assets = useMemo(() => assetsQuery.data ?? [], [assetsQuery.data]);
  const assetsById = useMemo(() => new Map(assets.map((asset) => [asset.id, asset])), [assets]);
  const selectedBoard = boards.find((board) => board.id === selectedId) ?? boards[0] ?? null;

  const groups = useMemo(
    () => (selectedBoard ? groupBoardItems(selectedBoard.items) : []),
    [selectedBoard],
  );

  const applyBoard = (updated: VisualBoard) => {
    queryClient.setQueryData<VisualBoard[]>(queryKeys.visualBoards, (current) =>
      current ? current.map((board) => (board.id === updated.id ? updated : board)) : [updated],
    );
    void queryClient.invalidateQueries({ queryKey: queryKeys.visualBoards });
  };

  const boardMutation = useMutation({
    mutationFn: (input: {
      run: () => Promise<VisualBoard>;
      success: string;
      focus?: FocusTarget;
    }) => input.run(),
    onSuccess: (updated, input) => {
      applyBoard(updated);
      setStatusMessage(input.success);
      toast.success(input.success);
      if (input.focus) setPendingFocus(input.focus);
    },
    onError: (error) => {
      toast.error("Could not update the board.", { description: errorMessage(error) });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (boardId: string) => command("delete_visual_board", { boardId }),
    onSuccess: async (_result, boardId) => {
      const deleted = boards.find((board) => board.id === boardId);
      queryClient.setQueryData<VisualBoard[]>(queryKeys.visualBoards, (current) =>
        current ? current.filter((board) => board.id !== boardId) : [],
      );
      const remaining = boards.filter((board) => board.id !== boardId);
      setSelectedId(remaining[0]?.id ?? null);
      setDeleteBoard(null);
      const message = deleted ? `Board “${deleted.title}” deleted.` : "Board deleted.";
      setStatusMessage(message);
      toast.success(message);
      setPendingFocus({ kind: "board-heading" });
      await queryClient.invalidateQueries({ queryKey: queryKeys.visualBoards });
    },
    onError: (error) => {
      toast.error("Could not delete the board.", { description: errorMessage(error) });
    },
  });

  useEffect(() => {
    if (!pendingFocus || !selectedBoard) return;
    const timer = window.setTimeout(() => {
      if (pendingFocus.kind === "add-item") {
        addItemRef.current?.focus();
      } else if (pendingFocus.kind === "board-heading") {
        headingRef.current?.focus();
      } else {
        const card = document.querySelector<HTMLElement>(
          `[data-board-item-id="${pendingFocus.itemId}"]`,
        );
        const button = card?.querySelector<HTMLElement>(
          `[data-move="${pendingFocus.direction}"]:not(:disabled)`,
        );
        const fallback = card?.querySelector<HTMLElement>("[data-move]:not(:disabled)");
        if (button) button.focus();
        else if (fallback) fallback.focus();
        else card?.focus();
      }
      setPendingFocus(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [pendingFocus, selectedBoard]);

  const closeDialog = () => setDialog(null);

  const handleBoardSaved = (saved: VisualBoard, message: string) => {
    queryClient.setQueryData<VisualBoard[]>(queryKeys.visualBoards, (current) => {
      if (!current) return [saved];
      const exists = current.some((board) => board.id === saved.id);
      return exists
        ? current.map((board) => (board.id === saved.id ? saved : board))
        : [...current, saved];
    });
    setSelectedId(saved.id);
    setDialog(null);
    setStatusMessage(message);
    toast.success(message);
    setPendingFocus({ kind: "board-heading" });
    void queryClient.invalidateQueries({ queryKey: queryKeys.visualBoards });
  };

  const applyAssetUpdated = async (updated: VisualAsset) => {
    queryClient.setQueryData<VisualAsset[]>(queryKeys.visualAssets, (current) =>
      current?.map((asset) => (asset.id === updated.id ? updated : asset)),
    );
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.visualAssets }),
      queryClient.invalidateQueries({ queryKey: queryKeys.visualBoards }),
    ]);
  };

  const detailAsset = detailAssetId ? assetsById.get(detailAssetId) : undefined;
  const editAsset = editAssetId ? assetsById.get(editAssetId) : undefined;
  const movingItemId =
    boardMutation.isPending && boardMutation.variables?.focus?.kind === "move"
      ? boardMutation.variables.focus.itemId
      : null;

  return (
    <div className="mt-4">
      <p role="status" aria-live="polite" className="sr-only">
        {statusMessage}
      </p>
      {boardsQuery.isPending ? (
        <div className="flex items-center gap-2 text-sm text-ink-soft">
          <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
          Reading boards…
        </div>
      ) : boardsQuery.isError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 border border-vermilion/40 bg-vermilion/5 px-4 py-3 text-sm text-vermilion"
        >
          <span>Could not load boards. {errorMessage(boardsQuery.error)}</span>
          <Button size="sm" variant="outline" onClick={() => void boardsQuery.refetch()}>
            Retry
          </Button>
        </div>
      ) : boards.length === 0 ? (
        <div className="border border-dashed border-rule px-6 py-10 text-center">
          <p className="font-serif text-lg text-ink">No boards yet.</p>
          <p className="mx-auto mt-1 max-w-lg text-sm leading-relaxed text-ink-soft">
            Boards collect visual assets and story records you choose by hand. Nothing is added
            automatically, and board changes never edit the records you reference.
          </p>
          <Button
            size="sm"
            variant="outline"
            className="mt-4"
            onClick={() => setDialog({ mode: "create" })}
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            Create your first board
          </Button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Boards"
              className="flex min-w-0 flex-wrap items-center gap-1.5"
            >
              {boards.map((board) => {
                const active = selectedBoard?.id === board.id;
                return (
                  <button
                    key={board.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedId(board.id)}
                    className={cn(
                      "max-w-full truncate border px-2.5 py-1.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion",
                      active
                        ? "border-ink bg-ink text-paper"
                        : "border-rule bg-paper-raised text-ink-soft hover:border-rule-strong hover:text-ink",
                    )}
                  >
                    {board.title}
                    <span
                      className={cn(
                        "ml-2 font-mono text-micro uppercase tracking-[0.08em]",
                        active ? "text-paper/70" : "text-ink-faint",
                      )}
                    >
                      {board.boardKind === "canon" ? "Canon" : "Mood"} · {board.items.length}
                    </span>
                  </button>
                );
              })}
            </div>
            <Button size="sm" variant="outline" onClick={() => setDialog({ mode: "create" })}>
              <Plus className="h-3 w-3" aria-hidden="true" />
              New board
            </Button>
          </div>

          {selectedBoard ? (
            <div className="mt-4">
              <section
                aria-labelledby="selected-board-title"
                className="border border-rule bg-paper-raised/45 p-3"
              >
                <div className="flex flex-wrap items-baseline gap-2">
                  <p className="eyebrow text-vermilion">
                    {BOARD_KIND_LABELS[selectedBoard.boardKind]}
                  </p>
                  <h3
                    ref={headingRef}
                    id="selected-board-title"
                    tabIndex={-1}
                    className="break-words font-serif text-xl leading-tight text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion"
                  >
                    {selectedBoard.title}
                  </h3>
                </div>
                {selectedBoard.description ? (
                  <p className="mt-1 max-w-3xl whitespace-pre-wrap text-sm leading-snug text-ink-soft">
                    {selectedBoard.description}
                  </p>
                ) : null}
                {!selectedBoard.description ? (
                  <p className="mt-1 max-w-3xl text-meta leading-snug text-ink-soft">
                    {BOARD_KIND_DESCRIPTIONS[selectedBoard.boardKind]}
                  </p>
                ) : null}
                <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-rule/70 pt-2">
                  <p className="mr-auto text-meta text-ink-soft" aria-live="polite">
                    {selectedBoard.items.length === 0
                      ? "No items on this board yet."
                      : `${selectedBoard.items.length} ${selectedBoard.items.length === 1 ? "item" : "items"} on this board`}
                  </p>
                  <Button
                    ref={addItemRef}
                    size="sm"
                    variant="outline"
                    onClick={() => setDialog({ mode: "add-item", board: selectedBoard })}
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    Add item
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setDialog({ mode: "edit", board: selectedBoard })}
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    Edit board
                  </Button>
                  <Button size="sm" variant="quiet" onClick={() => setDeleteBoard(selectedBoard)}>
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    Delete board
                  </Button>
                </div>
              </section>

              {selectedBoard.items.length === 0 ? (
                <div className="mt-4 border border-dashed border-rule px-6 py-8 text-center">
                  <p className="font-serif text-lg text-ink">This board has no items yet.</p>
                  <p className="mx-auto mt-1 max-w-lg text-sm leading-relaxed text-ink-soft">
                    {selectedBoard.boardKind === "canon"
                      ? "Add canon-approved visual assets or reference cards for entities, scenes, events, and meaning records."
                      : "Add exploratory visual assets or reference cards for entities, scenes, events, and meaning records."}
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-5">
                  {groups.map((group) => {
                    const heading = groupHeading(group, groups.length);
                    const groupName = heading ?? "the board";
                    return (
                      <section key={group.key || "ungrouped"} aria-label={`${groupName} items`}>
                        {heading ? (
                          <h4 className="mb-2 border-b border-rule/70 pb-1 font-mono text-micro uppercase tracking-[0.12em] text-ink-soft">
                            {heading}
                          </h4>
                        ) : null}
                        <ul className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
                          {group.items.map((item, index) => {
                            const exploratory = boardAssetExploratory(
                              selectedBoard.boardKind,
                              item,
                            );
                            const approvalWarning = boardAssetNeedsApprovalWarning(
                              selectedBoard.boardKind,
                              item,
                            );
                            const busy = movingItemId === item.id || boardMutation.isPending;
                            const first = index === 0;
                            const last = index === group.items.length - 1;
                            const assetRef = item.asset
                              ? {
                                  id: item.targetId,
                                  title: item.title,
                                  altText: item.asset.altText,
                                  fileAvailable: item.asset.fileAvailable,
                                }
                              : null;
                            return (
                              <li
                                key={item.id}
                                data-board-item-id={item.id}
                                tabIndex={-1}
                                aria-label={`Board item: ${item.title}`}
                                className={cn(
                                  "flex min-w-0 flex-col border border-rule bg-paper-raised/55 p-3 shadow-[0_1px_2px_rgb(43_33_20/0.05)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion",
                                  boardItemSizeClass(item.size),
                                  item.size === "tall" && "min-h-[18rem]",
                                )}
                              >
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="border border-rule-strong bg-paper px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em] text-ink-soft">
                                    {BOARD_ITEM_TYPE_LABELS[item.itemType]}
                                  </span>
                                  {exploratory ? (
                                    <span className="inline-flex items-center gap-1 border border-brass/50 bg-brass/[0.08] px-2 py-0.5 font-mono text-micro uppercase tracking-[0.08em] text-brass-deep">
                                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                      Exploratory · Not canon approved
                                    </span>
                                  ) : null}
                                  {approvalWarning ? (
                                    <span className="inline-flex items-center gap-1 border border-vermilion/45 bg-vermilion/[0.05] px-2 py-0.5 font-mono text-micro uppercase tracking-[0.08em] text-vermilion-deep">
                                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                      Not canon approved
                                    </span>
                                  ) : null}
                                  {item.archived ? (
                                    <span className="border border-rule bg-paper px-2 py-0.5 font-mono text-micro uppercase tracking-[0.08em] text-ink-faint">
                                      Archived
                                    </span>
                                  ) : null}
                                  {item.unavailable ? (
                                    <span className="border border-vermilion/45 bg-vermilion/[0.05] px-2 py-0.5 font-mono text-micro uppercase tracking-[0.08em] text-vermilion-deep">
                                      Unavailable
                                    </span>
                                  ) : null}
                                </div>
                                {assetRef ? (
                                  <div className="mt-2.5">
                                    <VisualAssetPreview
                                      asset={assetRef}
                                      aspect={
                                        item.size === "tall"
                                          ? "tall"
                                          : item.size === "wide"
                                            ? "wide"
                                            : "card"
                                      }
                                    />
                                  </div>
                                ) : null}
                                <div className="mt-2.5 flex min-w-0 flex-1 flex-col">
                                  <h5 className="break-words font-serif text-[1.15rem] leading-tight text-ink">
                                    {item.title}
                                  </h5>
                                  {item.asset ? (
                                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                      <CanonBadge status={item.asset.lifecycleStatus} />
                                      <RightsBadge status={item.asset.publicationStatus} />
                                    </div>
                                  ) : null}
                                  {item.excerpt ? (
                                    <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">
                                      {item.excerpt}
                                    </p>
                                  ) : null}
                                  {item.note ? (
                                    <p className="mt-2 border-l-2 border-vermilion/50 pl-2 text-meta leading-relaxed text-ink-soft">
                                      <span className="font-mono uppercase tracking-[0.08em] text-ink-faint">
                                        Note:{" "}
                                      </span>
                                      {item.note}
                                    </p>
                                  ) : null}
                                </div>
                                <div className="mt-3 flex flex-wrap items-center gap-0.5 border-t border-rule/70 pt-2">
                                  {item.asset && assetsById.has(item.targetId) ? (
                                    <Button
                                      size="sm"
                                      variant="quiet"
                                      onClick={() => setDetailAssetId(item.targetId)}
                                    >
                                      <Eye className="h-3 w-3" aria-hidden="true" />
                                      View asset
                                    </Button>
                                  ) : null}
                                  <button
                                    type="button"
                                    data-move="earlier"
                                    className={itemButtonClass}
                                    disabled={busy || first}
                                    aria-label={`Move ${item.title} earlier in ${groupName}`}
                                    onClick={() =>
                                      boardMutation.mutate({
                                        run: () =>
                                          command("move_visual_board_item", {
                                            input: { itemId: item.id, direction: "earlier" },
                                          }),
                                        success: `${item.title} moved earlier in ${groupName}.`,
                                        focus: {
                                          kind: "move",
                                          itemId: item.id,
                                          direction: "earlier",
                                        },
                                      })
                                    }
                                  >
                                    Move earlier
                                  </button>
                                  <button
                                    type="button"
                                    data-move="later"
                                    className={itemButtonClass}
                                    disabled={busy || last}
                                    aria-label={`Move ${item.title} later in ${groupName}`}
                                    onClick={() =>
                                      boardMutation.mutate({
                                        run: () =>
                                          command("move_visual_board_item", {
                                            input: { itemId: item.id, direction: "later" },
                                          }),
                                        success: `${item.title} moved later in ${groupName}.`,
                                        focus: {
                                          kind: "move",
                                          itemId: item.id,
                                          direction: "later",
                                        },
                                      })
                                    }
                                  >
                                    Move later
                                  </button>
                                  <button
                                    type="button"
                                    className={itemButtonClass}
                                    disabled={busy}
                                    aria-label={`Edit item: ${item.title}`}
                                    onClick={() =>
                                      setDialog({ mode: "edit-item", board: selectedBoard, item })
                                    }
                                  >
                                    Edit item
                                  </button>
                                  <button
                                    type="button"
                                    className={itemButtonClass}
                                    disabled={busy}
                                    aria-label={`Remove ${item.title} from board`}
                                    onClick={() =>
                                      boardMutation.mutate({
                                        run: () =>
                                          command("remove_visual_board_item", {
                                            itemId: item.id,
                                          }),
                                        success: `${item.title} removed from the board.`,
                                        focus: { kind: "add-item" },
                                      })
                                    }
                                  >
                                    Remove
                                  </button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </>
      )}

      {dialog?.mode === "create" ? (
        <BoardFormDialog key="create-board" onClose={closeDialog} onSaved={handleBoardSaved} />
      ) : null}
      {dialog?.mode === "edit" ? (
        <BoardFormDialog
          key={`edit-board-${dialog.board.id}`}
          board={dialog.board}
          onClose={closeDialog}
          onSaved={handleBoardSaved}
        />
      ) : null}
      {dialog?.mode === "add-item" ? (
        <BoardItemFormDialog
          key={`add-item-${dialog.board.id}`}
          mode="add"
          board={dialog.board}
          onClose={closeDialog}
          onSaved={handleBoardSaved}
        />
      ) : null}
      {dialog?.mode === "edit-item" ? (
        <BoardItemFormDialog
          key={`edit-item-${dialog.item.id}`}
          mode="edit"
          board={dialog.board}
          item={dialog.item}
          onClose={closeDialog}
          onSaved={handleBoardSaved}
        />
      ) : null}

      <ConfirmDialog
        open={deleteBoard !== null}
        onOpenChange={(open) => (open ? undefined : setDeleteBoard(null))}
        title={deleteBoard ? `Delete “${deleteBoard.title}”?` : "Delete board?"}
        description="This removes the board and its item layout. The visual assets and story records on it stay unchanged."
        actionLabel="Delete board"
        busy={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteBoard) deleteMutation.mutate(deleteBoard.id);
        }}
      />

      {detailAsset ? (
        <VisualAssetDetailDialog
          key={detailAsset.id}
          asset={detailAsset}
          onClose={() => setDetailAssetId(null)}
          onEdit={() => setEditAssetId(detailAsset.id)}
          onAssetUpdated={applyAssetUpdated}
        />
      ) : null}
      {editAsset ? (
        <VisualAssetEditDialog
          key={`edit-asset-${editAsset.id}`}
          asset={editAsset}
          onClose={() => setEditAssetId(null)}
          onSaved={async (saved) => {
            setEditAssetId(null);
            toast.success("Visual asset saved.");
            await applyAssetUpdated(saved);
          }}
        />
      ) : null}
    </div>
  );
}

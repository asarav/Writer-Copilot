import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CharacterCount } from "@tiptap/extension-character-count";
import { Placeholder } from "@tiptap/extension-placeholder";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Redo2,
  Save as SaveIcon,
  TriangleAlert,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import type { DocumentContent } from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import {
  countWordsInDocument,
  parseEditorDocument,
  type EditorDocument,
} from "@/lib/editor-content";
import { errorMessage, toIpcError } from "@/lib/errors";
import { formatClock, formatNumber } from "@/lib/format";
import { modShortcut } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { SaveIndicator, type SaveTone } from "@/components/save-indicator";
import { Button } from "@/components/ui/button";
import { FindReplaceBar } from "@/features/workspace/find-replace-bar";

export type CommitReason = "manual" | "switch" | "close";

export interface EditorActions {
  commit: (reason: CommitReason, options?: { silent?: boolean }) => Promise<void>;
  getContent: () => string;
}

export interface EditorSelectionRequest {
  documentId: string;
  revisionId: string;
  blockIndex: number;
  charStart: number;
  charEnd: number;
  surface: string;
  token: number;
}

type EditorInstance = NonNullable<ReturnType<typeof useEditor>>;

interface EditorPaneProps {
  document: DocumentContent;
  bookTitle: string;
  actionsRef: MutableRefObject<EditorActions | null>;
  onRequestReload: () => Promise<void>;
  findRequest?: { query: string; token: number; blockId?: string } | null;
  onFindConsumed?: () => void;
  selectionRequest?: EditorSelectionRequest | null;
  onSelectionConsumed?: () => void;
}

interface SaveState {
  tone: SaveTone;
  label: string;
  detail?: string;
}

export function EditorPane({
  document,
  bookTitle,
  actionsRef,
  onRequestReload,
  findRequest = null,
  onFindConsumed,
  selectionRequest = null,
  onSelectionConsumed,
}: EditorPaneProps) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(document.title);
  const [words, setWords] = useState(document.wordCount);
  const [revisionNumber, setRevisionNumber] = useState(document.revisionNumber);
  const [recovered, setRecovered] = useState(document.recovered);
  const recoveredAt = document.recoveredAt;
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [toolbarTick, setToolbarTick] = useState(0);
  const [findOpen, setFindOpen] = useState(Boolean(findRequest));
  const [findTick, setFindTick] = useState(0);
  const [save, setSave] = useState<SaveState>(() => initialSaveState(document));
  const [hasUncommittedChanges, setHasUncommittedChanges] = useState(document.recovered);

  const contentRef = useRef(document.contentJson);
  const dirtyRef = useRef(document.recovered);
  const baseRevisionRef = useRef(document.revisionId);
  const sequenceRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const saveDraft = useCallback(async () => {
    if (!dirtyRef.current) return;
    const sequence = sequenceRef.current;
    setSave({ tone: "saving", label: "Saving draft…", detail: "Local recovery copy" });
    try {
      const result = await command("save_draft", {
        input: {
          documentId: document.documentId,
          contentJson: contentRef.current,
          baseRevisionId: baseRevisionRef.current,
        },
      });
      if (sequence !== sequenceRef.current) return;
      setSave({
        tone: "saved",
        label: `Draft saved ${formatClock(result.savedAt)}`,
        detail: "Not yet committed",
      });
    } catch (error) {
      if (sequence !== sequenceRef.current) return;
      setSave({
        tone: "error",
        label: "Autosave failed",
        detail: `${modShortcut("S")} to retry`,
      });
      toast.error("Could not save the recovery draft.", {
        description: errorMessage(error),
      });
    }
  }, [document.documentId]);

  const scheduleDraft = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void saveDraft();
    }, 900);
  }, [saveDraft]);

  const bumpToolbar = useCallback(() => {
    setToolbarTick((value) => value + 1);
  }, []);

  const refreshCounts = useCallback((editor: EditorInstance) => {
    setWords(countWordsInDocument(editor.getJSON() as EditorDocument));
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Placeholder.configure({
        placeholder: "Begin where the story finds you…",
      }),
      CharacterCount,
    ],
    content: parseEditorDocument(document.contentJson),
    editorProps: {
      attributes: {
        class: "tiptap",
        "aria-label": `Manuscript editor for ${document.title}`,
        spellcheck: "true",
      },
    },
    onCreate: ({ editor: instance }) => refreshCounts(instance),
    onUpdate: ({ editor: instance }) => {
      contentRef.current = JSON.stringify(instance.getJSON());
      dirtyRef.current = true;
      setHasUncommittedChanges(true);
      sequenceRef.current += 1;
      setFindTick((value) => value + 1);
      refreshCounts(instance);
      setSave({
        tone: "dirty",
        label: "Unsaved changes",
        detail: "Autosaving in a moment",
      });
      scheduleDraft();
    },
    onSelectionUpdate: bumpToolbar,
    onBlur: () => {
      if (dirtyRef.current) void saveDraft();
    },
  });

  const commit = useCallback(
    async (reason: CommitReason, options?: { silent?: boolean }) => {
      if (!dirtyRef.current) return;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const sequence = (sequenceRef.current += 1);
      setSave({ tone: "saving", label: "Committing revision…", detail: "Writing history" });
      try {
        const revision = await command("commit_revision", {
          input: {
            documentId: document.documentId,
            contentJson: contentRef.current,
            baseRevisionId: baseRevisionRef.current,
            reason,
          },
        });
        baseRevisionRef.current = revision.id;
        setRevisionNumber(revision.revisionNumber);
        if (sequence === sequenceRef.current) {
          dirtyRef.current = false;
          setHasUncommittedChanges(false);
          setSave({
            tone: "saved",
            label: `Revision ${revision.revisionNumber} committed`,
            detail: formatClock(revision.createdAt),
          });
        }
        queryClient.setQueryData<DocumentContent>(
          queryKeys.document(document.documentId),
          (current) =>
            current
              ? {
                  ...current,
                  revisionId: revision.id,
                  revisionNumber: revision.revisionNumber,
                  wordCount: revision.wordCount,
                  contentJson: contentRef.current,
                  recovered: false,
                  recoveredAt: null,
                }
              : current,
        );
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.workspace }),
          queryClient.invalidateQueries({
            queryKey: queryKeys.revisions(document.documentId),
          }),
          queryClient.invalidateQueries({ queryKey: ["search"] }),
        ]);
      } catch (error) {
        setSave({ tone: "error", label: "Commit failed", detail: "Your draft is safe" });
        const normalized = toIpcError(error);
        if (!options?.silent) {
          toast.error(
            normalized.code === "revision_conflict"
              ? "This document changed since it was opened."
              : "Could not commit this revision.",
            { description: normalized.message },
          );
        }
        throw normalized;
      }
    },
    [document.documentId, queryClient],
  );

  useEffect(() => {
    actionsRef.current = {
      commit,
      getContent: () => contentRef.current,
    };
    return () => {
      actionsRef.current = null;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [actionsRef, commit]);

  const closeFind = useCallback(() => {
    setFindOpen(false);
    onFindConsumed?.();
  }, [onFindConsumed]);

  useEffect(() => {
    if (!selectionRequest || !editor) return;
    if (selectionRequest.revisionId !== document.revisionId) return;
    const block = editor.state.doc.child(selectionRequest.blockIndex);
    if (!block) {
      toast.error("The source block no longer exists.", {
        description: "Scan the project again before opening this mention.",
      });
      onSelectionConsumed?.();
      return;
    }
    const text = block.textContent;
    const scalarStart = Math.min(Math.max(0, selectionRequest.charStart), [...text].length);
    const utf16Start = [...text].slice(0, scalarStart).join("").length;
    let offset = text.indexOf(selectionRequest.surface, utf16Start);
    if (offset < 0) offset = text.indexOf(selectionRequest.surface);
    if (offset < 0) {
      toast.error("The source text no longer matches this mention.", {
        description: "Scan the project again to refresh the mention.",
      });
      onSelectionConsumed?.();
      return;
    }
    let blockPosition = 0;
    for (let index = 0; index < selectionRequest.blockIndex; index += 1) {
      blockPosition += editor.state.doc.child(index).nodeSize;
    }
    const from = blockPosition + 1 + offset;
    editor
      .chain()
      .focus()
      .setTextSelection({ from, to: from + selectionRequest.surface.length })
      .scrollIntoView()
      .run();
    onSelectionConsumed?.();
  }, [editor, document.revisionId, selectionRequest, onSelectionConsumed]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.shiftKey || event.altKey) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        commit("manual").catch(() => undefined);
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f") {
        event.preventDefault();
        setFindOpen(true);
      }
      if (event.key === "Escape" && findOpen) {
        closeFind();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [commit, findOpen, closeFind]);

  const renameDocument = async () => {
    const trimmed = title.trim();
    if (!trimmed) {
      setTitle(document.title);
      return;
    }
    if (trimmed === document.title) return;
    try {
      await command("rename_document", {
        input: { documentId: document.documentId, title: trimmed },
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.workspace });
    } catch (error) {
      setTitle(document.title);
      toast.error("Could not rename this chapter.", { description: errorMessage(error) });
    }
  };

  const keepRecovery = async () => {
    setRecoveryBusy(true);
    try {
      await commit("manual");
      setRecovered(false);
    } catch {
      // The commit already surfaced a specific error; leave the banner in place.
    } finally {
      setRecoveryBusy(false);
    }
  };

  const discardRecovery = async () => {
    setRecoveryBusy(true);
    try {
      await command("discard_draft", { documentId: document.documentId });
      setRecovered(false);
      toast("Recovery draft discarded.", {
        description: "The last committed revision has been restored.",
      });
      await onRequestReload();
    } catch (error) {
      toast.error("Could not discard the recovery draft.", {
        description: errorMessage(error),
      });
    } finally {
      setRecoveryBusy(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {recovered ? (
        <div className="border-b border-brass/25 bg-brass/[0.08] px-4 py-3">
          <div className="mx-auto flex max-w-4xl flex-col gap-3 sm:flex-row sm:items-center">
            <TriangleAlert className="h-4 w-4 shrink-0 text-brass" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-[0.8rem] font-medium text-ink">
                Recovered text from an unfinished session
              </p>
              <p className="mt-0.5 text-[0.74rem] leading-relaxed text-ink-soft">
                Saved {recoveredAt ? formatClock(recoveredAt) : "locally"} as a recovery draft. It
                has not been committed to history.
              </p>
            </div>
            {confirmDiscard ? (
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-[0.72rem] text-vermilion">Discard these words?</span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setConfirmDiscard(false)}
                  disabled={recoveryBusy}
                >
                  Keep
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={discardRecovery}
                  disabled={recoveryBusy}
                >
                  Discard
                </Button>
              </div>
            ) : (
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setConfirmDiscard(true)}
                  disabled={recoveryBusy}
                >
                  Discard
                </Button>
                <Button size="sm" variant="accent" onClick={keepRecovery} disabled={recoveryBusy}>
                  {recoveryBusy ? "Committing…" : "Keep & commit"}
                </Button>
              </div>
            )}
          </div>
        </div>
      ) : null}

      <EditorToolbar editor={editor} tick={toolbarTick} />

      {(findOpen || findRequest) && editor ? (
        <FindReplaceBar
          key={findRequest?.token ?? "local"}
          editor={editor}
          revision={findTick}
          initialQuery={findRequest?.query ?? ""}
          initialBlockIndex={
            findRequest?.blockId ? blockIndexFromId(findRequest.blockId) : undefined
          }
          onClose={closeFind}
        />
      ) : null}

      <main
        className="scroll-thin relative min-h-0 flex-1 overflow-y-auto bg-[#ece4d5]"
        aria-label="Manuscript"
      >
        <article className="mx-auto my-4 w-[calc(100%-1.5rem)] max-w-[56rem] border border-rule/70 bg-paper-raised px-5 py-10 shadow-sheet sm:my-8 sm:px-12 sm:py-16 lg:px-16">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="eyebrow text-vermilion">
              {bookTitle} <span className="mx-2 text-rule-strong">/</span> Chapter
            </p>
            <p className="font-mono text-meta uppercase tracking-[0.12em] text-ink-faint">
              Rev {revisionNumber}
            </p>
          </div>

          <label htmlFor="document-title" className="sr-only">
            Chapter title
          </label>
          <input
            id="document-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={() => void renameDocument()}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                event.currentTarget.blur();
              }
              if (event.key === "Escape") {
                setTitle(document.title);
                event.currentTarget.blur();
              }
            }}
            className="mt-4 w-full border-0 bg-transparent font-serif text-[2.3rem] leading-[1.12] tracking-[-0.02em] text-ink outline-none placeholder:text-ink-faint focus:ring-0 sm:text-[2.85rem]"
            maxLength={200}
            spellCheck={false}
            aria-label="Chapter title"
          />

          <p className="mt-4 text-[0.78rem] text-ink-faint">
            {formatNumber(words)} {words === 1 ? "word" : "words"} · edits save as a local recovery
            draft
          </p>

          <div className="hairline mt-8" aria-hidden="true" />

          <div className="editor-prose mt-9">
            <EditorContent editor={editor} />
          </div>
        </article>
      </main>

      <footer className="flex min-h-11 shrink-0 items-center justify-between gap-3 border-t border-rule bg-paper-raised px-4 py-1.5 sm:px-6">
        <SaveIndicator tone={save.tone} label={save.label} detail={save.detail} />
        <div className="flex items-center gap-3 text-meta text-ink-faint sm:gap-5">
          {hasUncommittedChanges ? (
            <Button
              type="button"
              size="sm"
              onClick={() => void commit("manual").catch(() => undefined)}
              disabled={save.label === "Committing revision…"}
              title={`Save this draft as a revision in history (${modShortcut("S")})`}
              aria-keyshortcuts="Control+S Meta+S"
            >
              <SaveIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {save.label === "Committing revision…" ? "Saving…" : "Save revision"}
            </Button>
          ) : null}
          <span className="hidden font-mono uppercase tracking-[0.12em] md:inline">
            {formatNumber(words)} words
          </span>
          <span className="hidden font-mono uppercase tracking-[0.12em] lg:inline">
            {modShortcut("S")} save revision · {modShortcut("F")} find
          </span>
        </div>
      </footer>
    </div>
  );
}

function blockIndexFromId(blockId: string): number | undefined {
  const match = /^block-(\d+)$/.exec(blockId);
  if (!match?.[1]) return undefined;
  const index = Number(match[1]);
  return Number.isInteger(index) ? index : undefined;
}

function initialSaveState(document: DocumentContent): SaveState {
  if (document.recovered) {
    return {
      tone: "dirty",
      label: "Recovered draft",
      detail: document.recoveredAt ? formatClock(document.recoveredAt) : "Uncommitted",
    };
  }
  if (document.revisionNumber > 0) {
    return {
      tone: "saved",
      label: `Revision ${document.revisionNumber}`,
      detail: formatClock(document.updatedAt),
    };
  }
  return {
    tone: "saved",
    label: "New page",
    detail: "Not yet committed",
  };
}

function EditorToolbar({ editor, tick }: { editor: EditorInstance | null; tick: number }) {
  void tick;
  if (!editor) return null;

  return (
    <div className="shrink-0 border-b border-rule bg-paper/90 px-2 py-1.5 backdrop-blur">
      <div className="mx-auto flex max-w-[56rem] flex-wrap items-center gap-0.5">
        <ToolbarButton
          label="Undo"
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
        >
          <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          label="Redo"
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
        >
          <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
        </ToolbarButton>
        <ToolbarDivider />
        <ToolbarButton
          label="Bold"
          active={editor.isActive("bold")}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold className="h-3.5 w-3.5" aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          label="Italic"
          active={editor.isActive("italic")}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic className="h-3.5 w-3.5" aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          label="Underline"
          active={editor.isActive("underline")}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <UnderlineIcon className="h-3.5 w-3.5" aria-hidden="true" />
        </ToolbarButton>
        <ToolbarDivider />
        <ToolbarButton
          label="Body text"
          active={editor.isActive("paragraph")}
          onClick={() => editor.chain().focus().setParagraph().run()}
        >
          <Pilcrow className="h-3.5 w-3.5" aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          label="Heading one"
          active={editor.isActive("heading", { level: 1 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          <Heading1 className="h-3.5 w-3.5" aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          label="Heading two"
          active={editor.isActive("heading", { level: 2 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 className="h-3.5 w-3.5" aria-hidden="true" />
        </ToolbarButton>
        <ToolbarDivider />
        <ToolbarButton
          label="Block quote"
          active={editor.isActive("blockquote")}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          <Quote className="h-3.5 w-3.5" aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          label="Bulleted list"
          active={editor.isActive("bulletList")}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List className="h-3.5 w-3.5" aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          label="Numbered list"
          active={editor.isActive("orderedList")}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="h-3.5 w-3.5" aria-hidden="true" />
        </ToolbarButton>
        <ToolbarDivider />
        <ToolbarButton
          label="Insert scene break"
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
        >
          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
        </ToolbarButton>
      </div>
    </div>
  );
}

function ToolbarButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-8 w-8 items-center justify-center text-ink-soft transition-colors hover:bg-ink/[0.06] hover:text-ink disabled:opacity-30",
        active && "bg-ink/[0.08] text-ink shadow-[inset_0_-2px_0_var(--color-vermilion)]",
      )}
    >
      {children}
    </button>
  );
}

function ToolbarDivider() {
  return <span className="mx-1 h-4 w-px bg-rule" aria-hidden="true" />;
}

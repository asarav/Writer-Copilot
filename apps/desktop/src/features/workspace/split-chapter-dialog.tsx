import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { DocumentSummary } from "@writer-copilot/contracts";
import { command } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { nodeText, parseEditorDocument } from "@/lib/editor-content";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function SplitChapterDialog({
  open,
  onOpenChange,
  documents,
  initialDocumentId,
  onBeforeSplit,
  onSplit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documents: DocumentSummary[];
  initialDocumentId?: string | null;
  onBeforeSplit?: () => Promise<void>;
  onSplit?: (result: { sourceDocumentId: string; newDocumentId: string }) => Promise<void> | void;
}) {
  const queryClient = useQueryClient();
  const chapters = documents.filter((document) => document.kind === "chapter");
  const [documentId, setDocumentId] = useState(initialDocumentId ?? "");
  const [blockIndex, setBlockIndex] = useState(1);
  const [newTitle, setNewTitle] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  const selectedDocumentId =
    documentId && chapters.some((chapter) => chapter.id === documentId)
      ? documentId
      : (chapters[0]?.id ?? "");
  const selectedChapter = chapters.find((chapter) => chapter.id === selectedDocumentId);
  const effectiveTitle = newTitle ?? (selectedChapter ? `${selectedChapter.title} continued` : "");

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setBusy(false);
      setError(null);
      setResult(null);
      setNewTitle(null);
      setBlockIndex(1);
      setDocumentId("");
    }
    onOpenChange(next);
  };

  const content = useQuery({
    queryKey: ["split-document", selectedDocumentId],
    queryFn: () => command("load_document", { documentId: selectedDocumentId }),
    enabled: open && selectedDocumentId !== "",
  });

  const document = parseEditorDocument(
    content.data?.contentJson ?? JSON.stringify({ type: "doc", content: [] }),
  );
  const nodes = document.content ?? [];
  const blocks = nodes.map((node, index) => ({ index, text: nodeText(node).trim() }));
  const safeBoundary = Math.min(Math.max(blockIndex, 1), Math.max(nodes.length - 1, 1));
  const beforeBlocks = blocks.slice(0, safeBoundary).filter((block) => block.text);
  const afterBlocks = blocks.slice(safeBoundary).filter((block) => block.text);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await onBeforeSplit?.();
      const split = await command("split_chapter", {
        input: {
          documentId: selectedDocumentId,
          blockIndex: safeBoundary,
          newTitle: effectiveTitle,
        },
      });
      setResult(
        `Created “${split.newDocument.title}” after “${split.sourceDocument.title}”. Old revisions are preserved.`,
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["workspace"] }),
        queryClient.invalidateQueries({ queryKey: ["split-document"] }),
        queryClient.invalidateQueries({ queryKey: ["project-health"] }),
        queryClient.invalidateQueries({ queryKey: ["document"] }),
      ]);
      await onSplit?.({
        sourceDocumentId: split.sourceDocument.id,
        newDocumentId: split.newDocument.id,
      });
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Split chapter</DialogTitle>
          <DialogDescription>
            Split the saved version of this chapter at a block boundary. The new chapter goes after
            it, old versions stay in history, and both parts need text.
          </DialogDescription>
        </DialogHeader>
        {result ? (
          <div className="mt-4 space-y-3">
            <p role="status" className="text-sm text-ink">
              {result}
            </p>
            <div className="flex justify-end">
              <Button type="button" onClick={() => handleOpenChange(false)}>
                Close
              </Button>
            </div>
          </div>
        ) : chapters.length === 0 ? (
          <p className="mt-4 text-sm text-ink-soft">No chapters are available to split.</p>
        ) : (
          <>
            <div className="mt-4 space-y-3">
              <label className="block text-[0.72rem] text-ink-soft">
                Chapter
                <select
                  value={selectedDocumentId}
                  onChange={(event) => {
                    setDocumentId(event.target.value);
                    setBlockIndex(1);
                    setNewTitle(null);
                  }}
                  className="mt-1 h-9 w-full border border-rule bg-paper px-2 text-sm text-ink"
                >
                  {chapters.map((chapter) => (
                    <option key={chapter.id} value={chapter.id}>
                      {chapter.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-[0.72rem] text-ink-soft">
                Split before block
                <select
                  value={safeBoundary}
                  onChange={(event) => setBlockIndex(Number(event.target.value))}
                  className="mt-1 h-9 w-full border border-rule bg-paper px-2 text-sm text-ink"
                >
                  {blocks.slice(1).map((block) => (
                    <option key={block.index} value={block.index}>
                      Block {block.index + 1}: {block.text.slice(0, 60) || "(empty)"}
                    </option>
                  ))}
                </select>
              </label>
              <div>
                <label htmlFor="split-new-title" className="block text-[0.72rem] text-ink-soft">
                  New chapter title
                </label>
                <input
                  id="split-new-title"
                  value={effectiveTitle}
                  onChange={(event) => setNewTitle(event.target.value)}
                  aria-describedby={!effectiveTitle.trim() ? "split-new-title-hint" : undefined}
                  className="mt-1 h-9 w-full border border-rule bg-paper px-2 text-sm text-ink"
                />
                {!effectiveTitle.trim() ? (
                  <p id="split-new-title-hint" className="mt-1 text-meta text-ink-faint">
                    Enter a title for the new chapter.
                  </p>
                ) : null}
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="border border-rule bg-paper-raised p-3">
                <p className="eyebrow text-ink-faint">Before · stays in source</p>
                <p className="mt-1 text-[0.72rem] text-ink-soft">
                  {beforeBlocks.length} block{beforeBlocks.length === 1 ? "" : "s"}
                </p>
                <p className="mt-2 max-h-32 overflow-y-auto text-[0.72rem] leading-relaxed text-ink">
                  {beforeBlocks
                    .map((block) => block.text)
                    .join("\n")
                    .slice(0, 320) || "(empty)"}
                </p>
              </div>
              <div className="border border-rule bg-paper-raised p-3">
                <p className="eyebrow text-ink-faint">After · new chapter</p>
                <p className="mt-1 text-[0.72rem] text-ink-soft">
                  {afterBlocks.length} block{afterBlocks.length === 1 ? "" : "s"}
                </p>
                <p className="mt-2 max-h-32 overflow-y-auto text-[0.72rem] leading-relaxed text-ink">
                  {afterBlocks
                    .map((block) => block.text)
                    .join("\n")
                    .slice(0, 320) || "(empty)"}
                </p>
              </div>
            </div>
            {content.isError ? (
              <p role="alert" className="mt-3 text-[0.72rem] text-red-700">
                {errorMessage(content.error)}
              </p>
            ) : null}
            {error ? (
              <p role="alert" className="mt-3 text-[0.72rem] text-red-700">
                {error}
              </p>
            ) : null}
            <div className="mt-4 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => void run()}
                disabled={
                  busy ||
                  !content.data ||
                  !effectiveTitle.trim() ||
                  beforeBlocks.length === 0 ||
                  afterBlocks.length === 0
                }
              >
                {busy ? "Splitting…" : "Split chapter"}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

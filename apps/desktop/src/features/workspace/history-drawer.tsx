import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import type { DocumentContent, RevisionSummary, SnapshotSummary } from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { diffParagraphs, parseEditorDocument, textBlocks } from "@/lib/editor-content";
import { errorMessage } from "@/lib/errors";
import { formatRelative, formatNumber, pluralize } from "@/lib/format";
import { modShortcut } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

interface HistoryDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentId: string;
  documentTitle: string;
  getCurrentContent: () => string;
  onBeforeMutation: () => Promise<void>;
  onRestored: (content: DocumentContent) => void;
}

interface Comparison {
  revision: RevisionSummary;
  contentJson: string;
}

export function HistoryDrawer({
  open,
  onOpenChange,
  documentId,
  documentTitle,
  getCurrentContent,
  onBeforeMutation,
  onRestored,
}: HistoryDrawerProps) {
  const queryClient = useQueryClient();
  const [snapshotName, setSnapshotName] = useState("");
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [pendingRestore, setPendingRestore] = useState<SnapshotSummary | null>(null);

  const revisions = useQuery({
    queryKey: queryKeys.revisions(documentId),
    queryFn: () => command("list_revisions", { documentId }),
    enabled: open,
  });

  const snapshots = useQuery({
    queryKey: queryKeys.snapshots(documentId),
    queryFn: () => command("list_snapshots", { documentId }),
    enabled: open,
  });

  const createSnapshot = useMutation({
    mutationFn: async (name: string) => {
      await onBeforeMutation();
      return command("create_snapshot", {
        input: { documentId, name, revisionId: null },
      });
    },
    onSuccess: async (snapshot) => {
      setSnapshotName("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.snapshots(documentId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.revisions(documentId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.workspace }),
      ]);
      toast.success(`Snapshot “${snapshot.name}” saved.`);
    },
    onError: (error) => {
      toast.error("Could not save the snapshot.", { description: errorMessage(error) });
    },
  });

  const compareRevision = useMutation({
    mutationFn: (revision: RevisionSummary) =>
      command("get_revision_content", { revisionId: revision.id }),
    onSuccess: (content, revision) => {
      if (comparison?.revision.id === revision.id) {
        setComparison(null);
      } else {
        setComparison({ revision, contentJson: content.contentJson });
      }
    },
    onError: (error) => {
      toast.error("Could not load that revision.", { description: errorMessage(error) });
    },
  });

  const restoreSnapshot = useMutation({
    mutationFn: async (snapshot: SnapshotSummary) => {
      await onBeforeMutation();
      return command("restore_snapshot", { snapshotId: snapshot.id });
    },
    onSuccess: async (content) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.document(documentId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.revisions(documentId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.snapshots(documentId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.workspace }),
      ]);
      setPendingRestore(null);
      setComparison(null);
      onRestored(content);
      onOpenChange(false);
      toast.success("Snapshot restored as a new revision.", {
        description: "Earlier history is still intact.",
      });
    },
    onError: (error) => {
      toast.error("Could not restore the snapshot.", { description: errorMessage(error) });
    },
  });

  const diff = useMemo(() => {
    if (!comparison) return null;
    const before = textBlocks(parseEditorDocument(comparison.contentJson)).map(
      (block) => block.text,
    );
    const after = textBlocks(parseEditorDocument(getCurrentContent())).map((block) => block.text);
    return diffParagraphs(before, after);
  }, [comparison, getCurrentContent]);

  const handleSnapshot = (event: FormEvent) => {
    event.preventDefault();
    if (!snapshotName.trim() || createSnapshot.isPending) return;
    createSnapshot.mutate(snapshotName.trim());
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!restoreSnapshot.isPending) onOpenChange(next);
      }}
    >
      <DialogContent
        className="left-auto right-0 top-0 flex h-full w-full max-w-[31rem] translate-x-0 translate-y-0 flex-col border-y-0 border-r-0 border-l border-rule p-0 data-[state=open]:animate-[drawer-in_260ms_var(--ease-soft)]"
        aria-describedby="history-description"
      >
        <DialogHeader className="shrink-0 border-b border-rule px-6 py-6">
          <p className="eyebrow text-vermilion">Document history</p>
          <DialogTitle className="mt-1 text-[1.9rem]">{documentTitle}</DialogTitle>
          <DialogDescription id="history-description">
            Committed revisions and named moments. Restoring never erases what came before.
          </DialogDescription>
        </DialogHeader>

        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
          <section className="border-b border-rule px-6 py-5" aria-labelledby="pin-heading">
            <h2 id="pin-heading" className="eyebrow text-ink-faint">
              Pin a moment
            </h2>
            <form onSubmit={handleSnapshot} className="mt-3 flex items-end gap-2">
              <label htmlFor="snapshot-name" className="sr-only">
                Snapshot name
              </label>
              <Input
                id="snapshot-name"
                value={snapshotName}
                onChange={(event) => setSnapshotName(event.target.value)}
                placeholder="e.g. End of chapter one"
                maxLength={120}
                className="h-9 text-sm"
              />
              <Button
                type="submit"
                size="sm"
                variant="outline"
                className="h-9 shrink-0"
                disabled={!snapshotName.trim() || createSnapshot.isPending}
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                {createSnapshot.isPending ? "Saving…" : "Snapshot"}
              </Button>
            </form>
          </section>

          <section className="px-6 py-5" aria-labelledby="snapshots-heading">
            <div className="flex items-center justify-between">
              <h2 id="snapshots-heading" className="eyebrow text-ink-faint">
                Named snapshots
              </h2>
              <span className="font-mono text-meta text-ink-faint">
                {String(snapshots.data?.length ?? 0).padStart(2, "0")}
              </span>
            </div>
            {snapshots.data?.length ? (
              <ul className="mt-3 space-y-2">
                {snapshots.data.map((snapshot) => (
                  <li key={snapshot.id} className="border border-rule/80 bg-paper/60 px-3.5 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-serif text-[1.02rem] text-ink">
                          {snapshot.name}
                        </p>
                        <p className="mt-1 font-mono text-meta uppercase tracking-[0.1em] text-ink-faint">
                          Rev {snapshot.revisionNumber} · {formatNumber(snapshot.wordCount)} words ·{" "}
                          {formatRelative(snapshot.createdAt)}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="shrink-0 px-2"
                        onClick={() => setPendingRestore(snapshot)}
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        Restore
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[0.78rem] leading-relaxed text-ink-soft">
                Snapshots are named moments you want to find again. Commit a revision, then pin it
                here.
              </p>
            )}
          </section>

          <div className="hairline mx-6" aria-hidden="true" />

          <section className="px-6 py-5" aria-labelledby="revisions-heading">
            <div className="flex items-center justify-between">
              <h2 id="revisions-heading" className="eyebrow text-ink-faint">
                Revisions
              </h2>
              <span className="font-mono text-meta text-ink-faint">
                {String(revisions.data?.length ?? 0).padStart(2, "0")}
              </span>
            </div>

            {revisions.isPending ? (
              <div className="mt-3 space-y-2">
                {[0, 1, 2].map((item) => (
                  <div key={item} className="h-12 animate-pulse bg-paper-deep/40" />
                ))}
              </div>
            ) : revisions.data?.length ? (
              <ul className="mt-3 divide-y divide-rule/70 border-y border-rule/70">
                {revisions.data.map((revision) => {
                  const active = comparison?.revision.id === revision.id;
                  return (
                    <li key={revision.id}>
                      <div className="flex items-center gap-3 py-3">
                        <span className="w-11 shrink-0 font-mono text-meta uppercase tracking-wide text-ink-faint">
                          Rev {revision.revisionNumber}
                        </span>
                        <button
                          type="button"
                          onClick={() => compareRevision.mutate(revision)}
                          className={cn(
                            "min-w-0 flex-1 text-left transition-colors hover:text-vermilion",
                            active && "text-vermilion",
                          )}
                          aria-expanded={active}
                          aria-label={`Rev ${revision.revisionNumber}: ${reasonLabel(
                            revision.reason,
                          )}${revision.isCurrent ? ", current" : ""}, ${formatRelative(
                            revision.createdAt,
                          )}, ${pluralize(revision.wordCount, "word")}`}
                        >
                          <span className="flex items-center gap-2">
                            <span className="text-[0.78rem] text-ink">
                              {reasonLabel(revision.reason)}
                            </span>
                            {revision.isCurrent ? (
                              <span className="border border-vermilion/30 px-1.5 py-0.5 font-mono text-micro uppercase tracking-wider text-vermilion">
                                Current
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 block font-mono text-micro text-ink-faint">
                            {formatRelative(revision.createdAt)} ·{" "}
                            {pluralize(revision.wordCount, "word")}
                          </span>
                        </button>
                        <span className="shrink-0 text-meta uppercase tracking-wider text-ink-faint">
                          {active ? "Hide" : "Compare"}
                        </span>
                      </div>
                      {active && diff ? (
                        <div className="mb-3 border-l-2 border-vermilion/30 pl-3">
                          <p className="text-meta text-ink-soft">
                            Against the open editor:{" "}
                            <span className="text-moss">+{diff.added}</span> /{" "}
                            <span className="text-vermilion">−{diff.removed}</span> paragraphs
                          </p>
                          <div className="scroll-thin mt-2 max-h-64 overflow-y-auto border border-rule/60 bg-paper/50 p-3">
                            {diff.lines.map((line, index) => (
                              <p
                                key={`${line.kind}-${index}`}
                                className={cn(
                                  "font-serif text-[0.79rem] leading-relaxed",
                                  line.kind === "same" && "text-ink-soft",
                                  line.kind === "added" &&
                                    "bg-moss/[0.07] text-moss before:mr-1 before:content-['+']",
                                  line.kind === "removed" &&
                                    "bg-vermilion/[0.06] text-vermilion line-through before:mr-1 before:content-['−']",
                                )}
                              >
                                {line.text}
                              </p>
                            ))}
                            {diff.lines.length === 0 ? (
                              <p className="text-[0.75rem] italic text-ink-faint">
                                No paragraph differences.
                              </p>
                            ) : null}
                          </div>
                          {diff.truncated ? (
                            <p className="mt-1.5 text-meta text-ink-faint">
                              Large document: comparison truncated.
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-[0.78rem] leading-relaxed text-ink-soft">
                No revisions yet. Autosave keeps a recovery draft; press {modShortcut("S")} to
                commit a revision to history.
              </p>
            )}
          </section>
        </div>

        {pendingRestore ? (
          <div className="shrink-0 border-t border-vermilion/20 bg-vermilion/[0.055] px-6 py-4">
            <p className="text-[0.78rem] text-ink">Restore “{pendingRestore.name}”?</p>
            <p className="mt-1 text-meta leading-relaxed text-ink-soft">
              This creates a new revision from Rev {pendingRestore.revisionNumber}. Nothing is
              deleted.
            </p>
            <div className="mt-3 flex justify-end gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setPendingRestore(null)}
                disabled={restoreSnapshot.isPending}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                variant="accent"
                onClick={() => restoreSnapshot.mutate(pendingRestore)}
                disabled={restoreSnapshot.isPending}
              >
                {restoreSnapshot.isPending ? "Restoring…" : "Restore snapshot"}
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function reasonLabel(reason: string): string {
  switch (reason) {
    case "manual":
      return "Committed by hand";
    case "autosave":
      return "Autosave";
    case "switch":
      return "Committed on switch";
    case "close":
      return "Committed on close";
    case "restore":
      return "Restored snapshot";
    default:
      return reason;
  }
}

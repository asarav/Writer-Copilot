import { Archive } from "lucide-react";
import type { DocumentSummary } from "@writer-copilot/contracts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ArchiveDocumentDialogProps {
  document: DocumentSummary | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ArchiveDocumentDialog({
  document,
  busy,
  onCancel,
  onConfirm,
}: ArchiveDocumentDialogProps) {
  return (
    <Dialog open={Boolean(document)} onOpenChange={(next) => !next && !busy && onCancel()}>
      <DialogContent aria-describedby="archive-description">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Archive</p>
          <DialogTitle>Set “{document?.title}” aside?</DialogTitle>
          <DialogDescription id="archive-description">
            The chapter leaves the manuscript tree, but its revisions stay on disk. Restore it from
            the archived list at any time.
          </DialogDescription>
        </DialogHeader>

        <p className="mt-5 flex items-start gap-2 border border-rule bg-paper/55 px-3 py-2.5 text-[0.74rem] leading-relaxed text-ink-soft">
          <Archive className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden="true" />
          Nothing is deleted. Scenes inside this chapter are archived with it.
        </p>

        <DialogFooter>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            Keep chapter
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={busy}>
            {busy ? "Archiving…" : "Archive chapter"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import type { ContinuityFinding } from "@writer-copilot/contracts";
import { command } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ContinuitySideBlock } from "@/features/workspace/continuity-finding-card";
import { RULE_LABELS, STATUS_LABELS, isOpenStatus } from "@/features/workspace/continuity-model";
import type { SourceOpenHandler } from "@/features/workspace/source-target";

export function ContinuityReviewDialog({
  finding,
  onClose,
  onResolved,
  onOpenSource,
}: {
  finding: ContinuityFinding;
  onClose: () => void;
  onResolved: () => void | Promise<void>;
  onOpenSource: SourceOpenHandler;
}) {
  const [note, setNote] = useState(finding.reviewNote);
  const [confirmingDismiss, setConfirmingDismiss] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = isOpenStatus(finding.status);

  const resolve = useMutation({
    mutationFn: (action: "confirm" | "dismiss") =>
      command("resolve_continuity_finding", {
        input: {
          findingId: finding.id,
          action,
          note: note.trim() || null,
        },
      }),
    onSuccess: async () => {
      setError(null);
      await onResolved();
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const pending = resolve.isPending;

  return (
    <Dialog open onOpenChange={(next) => !next && !pending && onClose()}>
      <DialogContent
        className="flex max-h-[calc(100vh-2rem)] max-w-2xl flex-col overflow-hidden"
        aria-describedby="continuity-review-description"
      >
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto pr-1">
          <DialogHeader>
            <p className="eyebrow text-vermilion">{RULE_LABELS[finding.rule]}</p>
            <DialogTitle>Review this finding</DialogTitle>
            <DialogDescription id="continuity-review-description">
              {finding.explanation}
            </DialogDescription>
          </DialogHeader>

          <p className="mt-3 font-serif text-lg leading-snug text-ink">{finding.title}</p>
          {finding.isStale ? (
            <p
              role="alert"
              className="mt-3 flex items-start gap-2 border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-meta leading-relaxed text-vermilion-deep"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />A cited
              record is no longer confirmed and active. The finding stays visible with its history.
            </p>
          ) : null}

          <div className="mt-4 grid gap-2 md:grid-cols-2">
            <ContinuitySideBlock
              side={finding.sideA}
              onOpenSource={onOpenSource}
              collapseAfterTwo={false}
            />
            <ContinuitySideBlock
              side={finding.sideB}
              onOpenSource={onOpenSource}
              collapseAfterTwo={false}
            />
          </div>

          {open ? (
            <div className="mt-4">
              <label htmlFor="continuity-review-note" className="eyebrow block text-ink-faint">
                Review note <span className="normal-case">(optional)</span>
              </label>
              <textarea
                id="continuity-review-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={1000}
                rows={3}
                disabled={pending}
                className="mt-2 w-full resize-y border border-rule bg-paper-raised px-3 py-2 text-sm leading-relaxed text-ink focus-visible:outline-vermilion disabled:opacity-60"
                placeholder="Why this finding is confirmed or dismissed"
              />
            </div>
          ) : (
            <div className="mt-4 border border-rule bg-paper px-3 py-2 text-meta leading-relaxed text-ink-soft">
              <p className="font-medium text-ink">
                {STATUS_LABELS[finding.status]}. Decisions are final and survive future scans.
              </p>
              {finding.reviewNote ? <p className="mt-1">Note: {finding.reviewNote}</p> : null}
            </div>
          )}

          {confirmingDismiss ? (
            <p
              role="alert"
              className="mt-4 flex items-start gap-2 border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-meta leading-relaxed text-vermilion-deep"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Dismissal is final and survives rescans. This finding stays dismissed even if the
              records change or disappear.
            </p>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="mt-4 flex items-start gap-2 border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm leading-relaxed text-vermilion-deep"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter className="mt-4 shrink-0 border-t border-rule pt-4">
          {!open ? (
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
          ) : confirmingDismiss ? (
            <>
              <Button
                variant="ghost"
                onClick={() => setConfirmingDismiss(false)}
                disabled={pending}
              >
                Keep finding
              </Button>
              <Button variant="danger" onClick={() => resolve.mutate("dismiss")} disabled={pending}>
                {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                Dismiss permanently
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={onClose} disabled={pending}>
                Cancel
              </Button>
              <Button
                variant="outline"
                onClick={() => setConfirmingDismiss(true)}
                disabled={pending}
              >
                Dismiss finding
              </Button>
              <Button onClick={() => resolve.mutate("confirm")} disabled={pending}>
                {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                Confirm finding
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

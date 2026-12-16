import { useState } from "react";
import type { BatchReviewResult } from "@writer-copilot/contracts";
import { errorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function BatchReviewDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  skippedHelp,
  labels,
  onRun,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  skippedHelp: string;
  labels?: Record<string, string>;
  onRun: (note: string) => Promise<BatchReviewResult>;
  onDone?: () => void | Promise<void>;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BatchReviewResult | null>(null);
  const [resultLabels, setResultLabels] = useState<Record<string, string>>({});

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setNote("");
      setBusy(false);
      setError(null);
      setResult(null);
      setResultLabels({});
    }
    onOpenChange(next);
  };

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await onRun(note.trim());
      setResultLabels(labels ?? {});
      setResult(next);
      await onDone?.();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{result ? "Batch results" : title}</DialogTitle>
          <DialogDescription>
            {result ? "Each item was decided separately." : description}
          </DialogDescription>
        </DialogHeader>
        {result ? (
          <div className="mt-4 space-y-3">
            <p role="status" className="text-sm text-ink">
              {result.updated} updated · {result.skipped} skipped · {result.failed} failed
            </p>
            <ul className="scroll-thin max-h-72 space-y-1.5 overflow-y-auto">
              {result.outcomes.map((outcome, index) => (
                <li
                  key={`${outcome.kind}:${outcome.id}:${index}`}
                  className="border border-rule bg-paper-raised px-2 py-1.5 text-[0.72rem]"
                >
                  <span className="font-medium capitalize text-ink">{outcome.status}</span>
                  <span
                    className={
                      resultLabels[`${outcome.kind}:${outcome.id}`]
                        ? "ml-2 text-micro text-ink-soft"
                        : "ml-2 font-mono text-micro text-ink-soft"
                    }
                  >
                    {resultLabels[`${outcome.kind}:${outcome.id}`] ??
                      `${outcome.kind.replace(/_/g, " ")} · ${outcome.id}`}
                  </span>
                  {outcome.reason ? (
                    <span className="mt-0.5 block text-ink-soft">{outcome.reason}</span>
                  ) : null}
                </li>
              ))}
            </ul>
            <div className="flex justify-end">
              <Button type="button" onClick={() => handleOpenChange(false)}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <>
            <p className="mt-3 text-[0.72rem] leading-relaxed text-ink-soft">{skippedHelp}</p>
            <label className="mt-3 block text-[0.72rem] text-ink-soft">
              Optional note for all updated items
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={3}
                className="mt-1 w-full border border-rule bg-paper p-2 text-sm text-ink"
              />
            </label>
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
              <Button type="button" onClick={() => void run()} disabled={busy}>
                {busy ? "Working…" : confirmLabel}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

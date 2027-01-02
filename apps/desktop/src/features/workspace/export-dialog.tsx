import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Download, Loader2 } from "lucide-react";
import type { ExportResult } from "@coauthor/contracts";
import { command } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ExportDialog({ open, onOpenChange }: ExportDialogProps) {
  const [format, setFormat] = useState<"markdown" | "text" | "docx" | "pdf" | "epub">("markdown");
  const [result, setResult] = useState<ExportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const exportProject = useMutation({
    mutationFn: () => command("export_project", { input: { format } }),
    onSuccess: (data) => {
      setResult(data);
      setError(null);
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !exportProject.isPending && onOpenChange(next)}>
      <DialogContent aria-describedby="export-description">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Take it with you</p>
          <DialogTitle>Export the committed manuscript.</DialogTitle>
          <DialogDescription id="export-description">
            The export is built from committed revisions in reading order and written to the
            project&apos;s exports folder. Open drafts are not included. PDF and EPUB use the title,
            author, and page setup from Publication studio.
          </DialogDescription>
        </DialogHeader>

        <fieldset className="mt-7">
          <legend className="eyebrow text-ink-faint">Format</legend>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                {
                  value: "markdown" as const,
                  title: "Markdown",
                  detail: "Headings, emphasis, and scene breaks.",
                },
                {
                  value: "text" as const,
                  title: "Plain text",
                  detail: "Clean prose without formatting.",
                },
                {
                  value: "docx" as const,
                  title: "DOCX",
                  detail: "Word document with headings, emphasis, lists, and quotes.",
                },
                {
                  value: "pdf" as const,
                  title: "PDF",
                  detail: "Title and chapter pages using publication studio setup.",
                },
                {
                  value: "epub" as const,
                  title: "EPUB 3",
                  detail: "Reflowable ebook with contents and metadata.",
                },
              ] as const
            ).map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-start gap-2 border border-rule px-3 py-2.5 has-[:checked]:border-vermilion/60 has-[:checked]:bg-vermilion/[0.04]"
              >
                <input
                  type="radio"
                  name="export-format"
                  value={option.value}
                  checked={format === option.value}
                  onChange={() => setFormat(option.value)}
                  className="mt-0.5 h-3.5 w-3.5 accent-vermilion"
                />
                <span>
                  <span className="block text-[0.8rem] text-ink">{option.title}</span>
                  <span className="mt-0.5 block text-[0.7rem] leading-relaxed text-ink-soft">
                    {option.detail}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {result ? (
          <div className="mt-5 border border-rule bg-paper/55 p-4">
            <p className="eyebrow text-ink-faint">Export ready</p>
            <p className="mt-1.5 break-all font-mono text-meta text-ink-soft">{result.path}</p>
            <p className="mt-2 text-[0.72rem] text-ink-faint">
              {formatNumber(result.documentCount)} chapter(s) · {formatNumber(result.wordCount)}{" "}
              words
            </p>
            {result.warnings.length > 0 ? (
              <ul className="mt-3 space-y-1 text-[0.7rem] leading-relaxed text-ink-soft">
                {result.warnings.map((warning) => (
                  <li key={warning}>• {warning}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <p
            className="mt-4 border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep"
            role="alert"
          >
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={exportProject.isPending}
          >
            Close
          </Button>
          <Button
            variant="accent"
            onClick={() => exportProject.mutate()}
            disabled={exportProject.isPending}
          >
            {exportProject.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-4 w-4" aria-hidden="true" />
            )}
            {exportProject.isPending ? "Exporting…" : "Export project"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

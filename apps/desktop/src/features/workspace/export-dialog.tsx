import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Download, Loader2 } from "lucide-react";
import type { ExportResult } from "@coauthor/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { pluralize } from "@/lib/format";
import { trimLabel } from "@/lib/publication";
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
  onOpenPublicationStudio?: () => void;
}

export function ExportDialog({ open, onOpenChange, onOpenPublicationStudio }: ExportDialogProps) {
  const [format, setFormat] = useState<"markdown" | "text" | "docx" | "pdf" | "epub">("markdown");
  const [result, setResult] = useState<ExportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isPublicationFormat = format === "pdf" || format === "epub";

  const settingsQuery = useQuery({
    queryKey: queryKeys.publicationSettings,
    queryFn: () => command("get_publication_settings"),
    enabled: open && isPublicationFormat,
    staleTime: 0,
    refetchOnWindowFocus: false,
  });

  const exportProject = useMutation({
    mutationFn: () => command("export_project", { input: { format } }),
    onSuccess: (data) => {
      setResult(data);
      setError(null);
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const selectFormat = (next: typeof format) => {
    if (next === format) return;
    setFormat(next);
    setResult(null);
    setError(null);
  };

  const settings = settingsQuery.data;

  return (
    <Dialog open={open} onOpenChange={(next) => !exportProject.isPending && onOpenChange(next)}>
      <DialogContent aria-describedby="export-description" className="max-w-2xl">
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
                className="flex cursor-pointer items-start gap-2.5 border border-rule px-3.5 py-3 has-[:checked]:border-vermilion/60 has-[:checked]:bg-vermilion/[0.04]"
              >
                <input
                  type="radio"
                  name="export-format"
                  value={option.value}
                  checked={format === option.value}
                  onChange={() => selectFormat(option.value)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-vermilion"
                />
                <span className="min-w-0">
                  <span className="block text-sm text-ink">{option.title}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-ink-soft">
                    {option.detail}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {isPublicationFormat ? (
          <section
            className="mt-5 border border-rule bg-paper/55 p-4"
            aria-labelledby="export-publication-heading"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p id="export-publication-heading" className="eyebrow text-ink-faint">
                  Publication setup
                </p>
                {settingsQuery.isPending ? (
                  <p className="mt-1.5 text-meta text-ink-soft">Loading publication settings…</p>
                ) : settingsQuery.isError ? (
                  <div className="mt-1.5">
                    <p className="text-sm text-vermilion-deep" role="alert">
                      {errorMessage(settingsQuery.error)}
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-2"
                      disabled={settingsQuery.isFetching}
                      onClick={() => void settingsQuery.refetch()}
                    >
                      {settingsQuery.isFetching ? "Trying…" : "Try again"}
                    </Button>
                  </div>
                ) : settings ? (
                  <>
                    <p className="mt-1.5 break-words font-serif text-base text-ink">
                      {settings.title}
                    </p>
                    <p className="mt-1 text-meta leading-relaxed text-ink-soft">
                      {settings.author.trim() ? settings.author : "No author set"} ·{" "}
                      {trimLabel(settings.trimSize)} · {settings.bodyFontSize} pt body ·{" "}
                      {settings.lineHeight}% line spacing
                    </p>
                    {!settings.author.trim() ? (
                      <p className="mt-2 border-l-2 border-brass bg-brass/[0.07] px-2.5 py-1.5 text-meta leading-relaxed text-ink-soft">
                        Add an author name in Publication studio for the PDF title page and EPUB
                        metadata.
                      </p>
                    ) : null}
                  </>
                ) : null}
              </div>
              {onOpenPublicationStudio ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  disabled={exportProject.isPending}
                  onClick={onOpenPublicationStudio}
                >
                  Publication studio…
                </Button>
              ) : null}
            </div>
          </section>
        ) : null}

        {result ? (
          <div className="mt-5 border border-rule bg-paper/55 p-4">
            <p className="eyebrow text-ink-faint">Export ready</p>
            <p className="mt-1.5 break-all font-mono text-meta text-ink-soft">{result.path}</p>
            <p className="mt-2 text-[0.72rem] text-ink-faint">
              {pluralize(result.documentCount, "chapter")} · {pluralize(result.wordCount, "word")}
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

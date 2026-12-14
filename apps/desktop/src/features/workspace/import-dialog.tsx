import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileText, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import type { ImportPreview } from "@writer-copilot/contracts";
import { command, isDesktop, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber } from "@/lib/format";
import { chooseManuscriptFile } from "@/lib/platform";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: (documentId: string) => void;
}

export function ImportDialog({ open, onOpenChange, onImported }: ImportDialogProps) {
  const queryClient = useQueryClient();
  const [path, setPath] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [importedId, setImportedId] = useState<string | null>(null);

  const previewFile = useMutation({
    mutationFn: (filePath: string) => command("preview_import", { path: filePath }),
    onSuccess: (data) => {
      setPreview(data);
      setTitle(data.title);
      setError(null);
    },
    onError: (mutationError) => {
      setPreview(null);
      setError(errorMessage(mutationError));
    },
  });

  const importFile = useMutation({
    mutationFn: () =>
      command("import_manuscript", {
        input: {
          path,
          bookId: null,
          title: title.trim() ? title.trim() : null,
        },
      }),
    onSuccess: async (result) => {
      setImportedId(result.document.id);
      await queryClient.invalidateQueries({ queryKey: queryKeys.workspace });
      toast.success(`Imported “${result.document.title}”.`, {
        description: `${formatNumber(result.wordCount)} words · original kept in the project.`,
      });
      onImported(result.document.id);
      onOpenChange(false);
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const chooseFile = async () => {
    setError(null);
    try {
      const selected = isDesktop ? await chooseManuscriptFile() : "sample-manuscript.md";
      if (!selected) return;
      setPath(selected);
      previewFile.mutate(selected);
    } catch (chooseError) {
      setError(errorMessage(chooseError));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !importFile.isPending && onOpenChange(next)}>
      <DialogContent aria-describedby="import-description">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Bring in a draft</p>
          <DialogTitle>Import a manuscript file.</DialogTitle>
          <DialogDescription id="import-description">
            TXT, Markdown, and DOCX are read on this machine. The original file is copied into the
            project before conversion, and unsupported formatting is reported.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-7">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" onClick={chooseFile} disabled={previewFile.isPending}>
              {previewFile.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="h-4 w-4" aria-hidden="true" />
              )}
              {isDesktop ? "Choose file" : "Use sample file"}
            </Button>
            <span className="min-w-0 flex-1 truncate font-mono text-[0.68rem] text-ink-faint">
              {path || "No file chosen"}
            </span>
          </div>
          {!isDesktop ? (
            <p className="mt-2 text-[0.68rem] leading-relaxed text-ink-faint">
              Browser preview uses a sample Markdown file. The desktop app reads the file you
              choose.
            </p>
          ) : null}
        </div>

        {preview ? (
          <div className="mt-6 border border-rule bg-paper/55 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="eyebrow text-ink-faint">Preview</p>
              <p className="font-mono text-[0.6rem] uppercase tracking-[0.12em] text-ink-faint">
                {preview.format} · {formatNumber(preview.wordCount)} words
              </p>
            </div>
            <label htmlFor="import-title" className="eyebrow mt-4 block text-ink-faint">
              Chapter title
            </label>
            <Input
              id="import-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={200}
              className="mt-2 font-serif text-xl"
            />
            {preview.headings.length > 0 ? (
              <div className="mt-4">
                <p className="eyebrow text-ink-faint">Detected headings</p>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {preview.headings.slice(0, 8).map((heading) => (
                    <li
                      key={heading}
                      className="border border-rule bg-paper-raised px-2 py-1 text-[0.7rem] text-ink-soft"
                    >
                      {heading}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {preview.warnings.length > 0 ? (
              <div className="mt-4">
                <p className="eyebrow text-brass">Conversion notes</p>
                <ul className="mt-2 space-y-1 text-[0.72rem] leading-relaxed text-ink-soft">
                  {preview.warnings.map((warning) => (
                    <li key={warning}>• {warning}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="mt-4 flex items-center gap-2 text-[0.72rem] text-moss">
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                No conversion warnings for this file.
              </p>
            )}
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
            disabled={importFile.isPending}
          >
            Cancel
          </Button>
          <Button
            variant="accent"
            onClick={() => importFile.mutate()}
            disabled={!preview || importFile.isPending || !title.trim() || Boolean(importedId)}
          >
            {importFile.isPending ? "Importing…" : "Import chapter"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

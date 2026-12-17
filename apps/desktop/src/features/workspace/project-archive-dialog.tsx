import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Download, FolderOpen, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import type { ProjectArchiveImportResult, ProjectArchivePreview } from "@coauthor/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { chooseArchiveFile, chooseParentFolder, isDesktop } from "@/lib/platform";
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
import { Input } from "@/components/ui/input";

export function ProjectArchiveImportDialog({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported?: (result: ProjectArchiveImportResult) => void;
}) {
  const queryClient = useQueryClient();
  const [archivePath, setArchivePath] = useState("");
  const [destinationParent, setDestinationParent] = useState<string | null>(null);
  const [preview, setPreview] = useState<ProjectArchivePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);

  const defaultParent = useQuery({
    queryKey: ["default-project-parent"],
    queryFn: () => command("default_project_parent"),
    enabled: open,
    staleTime: Infinity,
  });
  const destination = destinationParent ?? defaultParent.data ?? "";

  const inspect = useMutation({
    mutationFn: (path: string) => command("inspect_project_archive", { path }),
    onSuccess: (data) => {
      setPreview(data);
      setError(null);
    },
    onError: (mutationError) => {
      setPreview(null);
      setError(errorMessage(mutationError));
    },
  });

  const importArchive = useMutation({
    mutationFn: async () => {
      const current = await command("current_project");
      if (current) {
        await command("close_project");
      }
      try {
        return await command("import_project_archive", {
          input: { archivePath: archivePath.trim(), destinationParent: destination.trim() },
        });
      } catch (cause) {
        if (current) {
          await command("open_project", { path: current.path }).catch(async () => {
            await queryClient.invalidateQueries({ queryKey: queryKeys.currentProject });
          });
        }
        throw cause;
      }
    },
    onSuccess: async (result) => {
      setError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.currentProject }),
        queryClient.invalidateQueries({ queryKey: queryKeys.recentProjects }),
        queryClient.invalidateQueries({ queryKey: queryKeys.workspace }),
      ]);
      toast.success(`Restored “${result.project.name}”.`, {
        description: result.warnings[0] ?? result.project.path,
      });
      onImported?.(result);
      onOpenChange(false);
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const reset = () => {
    setArchivePath("");
    setPreview(null);
    setError(null);
  };

  const pickArchive = async () => {
    setError(null);
    if (isDesktop) {
      setPicking(true);
      try {
        const selected = await chooseArchiveFile();
        if (!selected) return;
        setArchivePath(selected);
        setPreview(null);
        inspect.mutate(selected);
      } catch (pickError) {
        setError(errorMessage(pickError));
      } finally {
        setPicking(false);
      }
      return;
    }
    const sample = "exports/sample-project.coauthorarchive";
    setArchivePath(sample);
    setPreview(null);
    inspect.mutate(sample);
  };

  const pickDestination = async () => {
    try {
      const selected = await chooseParentFolder();
      if (selected) {
        setDestinationParent(selected);
        setError(null);
      }
    } catch (pickError) {
      setError(errorMessage(pickError));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (importArchive.isPending || inspect.isPending) return;
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent aria-describedby="archive-import-description" className="max-w-2xl">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Restore from a file</p>
          <DialogTitle>Import a project archive</DialogTitle>
          <DialogDescription id="archive-import-description">
            A .coauthorarchive contains the project database, revision files, preserved imports, and
            visual assets. Import validates every checksum, upgrades older schemas with a backup,
            and never overwrites an existing folder. If another project is open, it closes first.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-5 space-y-4">
          <div>
            <label htmlFor="archive-import-path" className="eyebrow block text-ink-faint">
              Archive file
            </label>
            <div className="mt-1.5 flex items-end gap-2">
              <Input
                id="archive-import-path"
                value={archivePath}
                onChange={(event) => {
                  setArchivePath(event.target.value);
                  setPreview(null);
                  setError(null);
                }}
                placeholder="exports/my-novel.coauthorarchive"
                className="min-w-0 flex-1 font-mono text-sm"
              />
              <Button
                type="button"
                variant="outline"
                className="shrink-0"
                onClick={() => void pickArchive()}
                disabled={inspect.isPending || importArchive.isPending || picking}
              >
                {picking ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <FolderOpen className="h-4 w-4" aria-hidden="true" />
                )}
                {picking ? "Choosing…" : isDesktop ? "Choose archive" : "Use sample archive"}
              </Button>
            </div>
            {!isDesktop ? (
              <p className="mt-1.5 text-meta leading-relaxed text-ink-faint">
                Browser preview uses a sample archive. The desktop app reads the archive you choose.
              </p>
            ) : null}
          </div>
          <div>
            <label htmlFor="archive-import-parent" className="eyebrow block text-ink-faint">
              Destination folder
            </label>
            <div className="mt-1.5 flex items-end gap-2">
              <Input
                id="archive-import-parent"
                value={destination}
                onChange={(event) => {
                  setDestinationParent(event.target.value);
                  setError(null);
                }}
                placeholder="Choose a folder that already exists"
                className="min-w-0 flex-1 font-mono text-sm"
              />
              {isDesktop ? (
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0"
                  onClick={() => void pickDestination()}
                  disabled={inspect.isPending || importArchive.isPending}
                >
                  <FolderOpen className="h-4 w-4" aria-hidden="true" />
                  Browse
                </Button>
              ) : null}
            </div>
            <p className="mt-1.5 text-meta leading-relaxed text-ink-faint">
              The project is restored into a new folder named after the project.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => inspect.mutate(archivePath.trim())}
            disabled={!archivePath.trim() || inspect.isPending || importArchive.isPending}
          >
            {inspect.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Archive className="h-4 w-4" aria-hidden="true" />
            )}
            {inspect.isPending ? "Checking archive…" : "Check archive"}
          </Button>
        </div>

        {preview ? (
          <div className="mt-5 border border-rule bg-paper/55 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="eyebrow text-ink-faint">Archive preview</p>
              <p className="font-mono text-micro uppercase tracking-[0.12em] text-ink-faint">
                schema {preview.databaseSchemaVersion} · {formatNumber(preview.entryCount)} files
              </p>
            </div>
            <p className="mt-2 font-serif text-xl text-ink">{preview.name}</p>
            <p className="mt-1 text-sm text-ink-soft">
              {formatNumber(preview.documentCount)} documents · {formatNumber(preview.entityCount)}{" "}
              entities · {formatNumber(preview.assetCount)} visual assets
            </p>
            {!preview.compatible ? (
              <p className="mt-3 border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep">
                This archive needs a newer version of Coauthor.
              </p>
            ) : null}
            {preview.missingRequiredFiles.length > 0 ? (
              <div className="mt-3 border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep">
                Missing required files: {preview.missingRequiredFiles.join(", ")}
              </div>
            ) : null}
            {preview.warnings.length > 0 ? (
              <ul className="mt-3 space-y-1 text-[0.72rem] leading-relaxed text-ink-soft">
                {preview.warnings.map((warning) => (
                  <li key={warning}>• {warning}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="mt-4 border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep"
          >
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={importArchive.isPending}
          >
            Cancel
          </Button>
          <Button
            variant="accent"
            onClick={() => importArchive.mutate()}
            disabled={
              !preview ||
              !preview.compatible ||
              preview.missingRequiredFiles.length > 0 ||
              !destination.trim() ||
              importArchive.isPending
            }
          >
            {importArchive.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="h-4 w-4" aria-hidden="true" />
            )}
            {importArchive.isPending ? "Restoring…" : "Import archive"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ProjectArchiveActions() {
  const [importOpen, setImportOpen] = useState(false);
  const [exportResult, setExportResult] = useState<{ path: string; entryCount: number } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  const exportArchive = useMutation({
    mutationFn: () => command("export_project_archive"),
    onSuccess: (result) => {
      setExportResult(result);
      setError(null);
      void navigator.clipboard?.writeText?.(result.path).catch(() => undefined);
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  return (
    <section className="mt-8 border-t border-rule pt-6" aria-labelledby="project-archive-heading">
      <p className="eyebrow text-ink-faint">Data safety</p>
      <h3 id="project-archive-heading" className="mt-1 font-serif text-xl text-ink">
        Project archive
      </h3>
      <p className="mt-1.5 max-w-xl text-[0.8rem] leading-relaxed text-ink-soft">
        Export a portable .coauthorarchive with the database, revisions, imports, and visual assets.
        Import it into an empty folder later. Checksums and missing-file checks run locally.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={() => exportArchive.mutate()}
          disabled={exportArchive.isPending}
        >
          {exportArchive.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="h-4 w-4" aria-hidden="true" />
          )}
          {exportArchive.isPending ? "Exporting…" : "Export project archive"}
        </Button>
        <Button variant="outline" onClick={() => setImportOpen(true)}>
          <Upload className="h-4 w-4" aria-hidden="true" />
          Import project archive
        </Button>
      </div>
      {exportResult ? (
        <p className="mt-3 break-all border border-rule bg-paper/55 px-3 py-2 font-mono text-meta text-ink-soft">
          Archive ready: {exportResult.path} · {exportResult.entryCount} files
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="mt-3 border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep"
        >
          {error}
        </p>
      ) : null}
      <ProjectArchiveImportDialog open={importOpen} onOpenChange={setImportOpen} />
    </section>
  );
}

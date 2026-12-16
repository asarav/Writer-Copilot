import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Archive, Copy, FolderInput, FolderOpen, Pencil } from "lucide-react";
import type { ProjectSummary } from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { submitOnModEnter } from "@/lib/keyboard";
import { chooseParentFolder, isDesktop } from "@/lib/platform";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type Mode = "rename" | "duplicate" | "relocate" | "archive" | null;

export function ProjectLifecycleActions({ project }: { project: ProjectSummary }) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<Mode>(null);
  const [name, setName] = useState(project.name);
  const [parent, setParent] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const close = () => {
    setMode(null);
    setError(null);
    setBusy(false);
  };

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.workspace }),
      queryClient.invalidateQueries({ queryKey: queryKeys.recentProjects }),
      queryClient.invalidateQueries({ queryKey: queryKeys.archivedProjects }),
      queryClient.invalidateQueries({ queryKey: queryKeys.projectHealth }),
    ]);
  };

  const trimmedName = name.trim();
  const trimmedParent = parent.trim();
  const canRun =
    mode === "archive"
      ? true
      : mode === "rename"
        ? trimmedName.length > 0
        : mode === "duplicate"
          ? trimmedName.length > 0 && trimmedParent.length > 0
          : mode === "relocate"
            ? trimmedParent.length > 0
            : false;

  const run = async () => {
    if (!canRun) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === "rename") {
        await command("rename_project", { input: { name: trimmedName } });
        setNotice("Project renamed. The folder location did not change.");
      } else if (mode === "duplicate") {
        const copy = await command("duplicate_project", {
          input: { name: trimmedName, parentDirectory: trimmedParent },
        });
        setNotice(`Created a copy at ${copy.path}.`);
      } else if (mode === "relocate") {
        const moved = await command("relocate_project", {
          input: { parentDirectory: trimmedParent },
        });
        setNotice(`Project moved to ${moved.path}.`);
      } else if (mode === "archive") {
        await command("archive_project", { path: project.path });
        setNotice(
          "Project archived. Files are untouched and can be restored from the home screen.",
        );
      }
      await refresh();
      close();
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  };

  const browseParent = async () => {
    try {
      const selected = await chooseParentFolder();
      if (selected) {
        setParent(selected);
        setError(null);
      }
    } catch (pickError) {
      setError(errorMessage(pickError));
    }
  };

  const parentDefault = (() => {
    const index = project.path.lastIndexOf(project.path.includes("\\") ? "\\" : "/");
    return index > 0 ? project.path.slice(0, index) : "";
  })();

  return (
    <section aria-labelledby="lifecycle-heading" className="mt-6 border-t border-rule/60 pt-4">
      <h3 id="lifecycle-heading" className="font-serif text-lg text-ink">
        Project lifecycle
      </h3>
      <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-soft">
        Rename changes the display name only. Duplicate creates a new project ID and keeps record
        links. Relocate moves the folder after releasing the project lock. Archive hides the project
        from active recents without deleting files.
      </p>
      {notice ? (
        <p role="status" className="mt-2 text-[0.72rem] text-ink-soft">
          {notice}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setName(project.name);
            setMode("rename");
          }}
        >
          <Pencil className="size-3.5" aria-hidden="true" /> Rename
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setName(`${project.name} copy`);
            setParent(parentDefault);
            setMode("duplicate");
          }}
        >
          <Copy className="size-3.5" aria-hidden="true" /> Duplicate
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setParent(parentDefault);
            setMode("relocate");
          }}
        >
          <FolderInput className="size-3.5" aria-hidden="true" /> Relocate
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setMode("archive")}>
          <Archive className="size-3.5" aria-hidden="true" /> Archive
        </Button>
      </div>
      <Dialog open={mode !== null} onOpenChange={(open) => (!open ? close() : undefined)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {mode === "rename"
                ? "Rename project"
                : mode === "duplicate"
                  ? "Duplicate project"
                  : mode === "relocate"
                    ? "Relocate project"
                    : "Archive project"}
            </DialogTitle>
            <DialogDescription>
              {mode === "archive"
                ? "The project is removed from active recents. Its folder and files are not changed."
                : mode === "rename"
                  ? "Change the project display name. The folder keeps its current name."
                  : mode === "duplicate"
                    ? "Copy the project to a new folder with a new project ID. Internal record IDs and links are preserved."
                    : "Move the project folder with the lock released. A recovery marker is written during the move."}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void run();
            }}
            onKeyDown={submitOnModEnter}
          >
            {mode === "rename" || mode === "duplicate" ? (
              <div className="mt-4">
                <label htmlFor="lifecycle-name" className="eyebrow block text-ink-faint">
                  {mode === "rename" ? "Project name" : "New project name"}
                </label>
                <Input
                  id="lifecycle-name"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setError(null);
                  }}
                  maxLength={120}
                  autoComplete="off"
                  className="mt-1.5 text-sm"
                  autoFocus
                />
              </div>
            ) : null}
            {mode === "duplicate" || mode === "relocate" ? (
              <div className="mt-4">
                <label htmlFor="lifecycle-parent" className="eyebrow block text-ink-faint">
                  Destination folder
                </label>
                <div className="mt-1.5 flex items-end gap-2">
                  <Input
                    id="lifecycle-parent"
                    value={parent}
                    onChange={(event) => {
                      setParent(event.target.value);
                      setError(null);
                    }}
                    spellCheck={false}
                    className="min-w-0 flex-1 font-mono text-xs"
                  />
                  {isDesktop ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="shrink-0"
                      onClick={() => void browseParent()}
                    >
                      <FolderOpen className="h-4 w-4" aria-hidden="true" />
                      Browse
                    </Button>
                  ) : null}
                </div>
                {!trimmedParent ? (
                  <p className="mt-1 text-meta text-ink-faint">Enter a destination folder.</p>
                ) : null}
              </div>
            ) : null}
            {error ? (
              <p role="alert" className="mt-3 text-[0.72rem] text-red-700">
                {error}
              </p>
            ) : null}
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={close} disabled={busy}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy || !canRun}>
                {busy
                  ? "Working…"
                  : mode === "rename"
                    ? "Rename project"
                    : mode === "duplicate"
                      ? "Create copy"
                      : mode === "relocate"
                        ? "Move project"
                        : "Archive project"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

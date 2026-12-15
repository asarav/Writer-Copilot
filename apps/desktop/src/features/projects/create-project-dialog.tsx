import { useState, type FormEvent, type RefObject } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FolderOpen } from "lucide-react";
import { toast } from "sonner";
import { command, isDesktop, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { chooseParentFolder } from "@/lib/platform";
import { submitOnModEnter } from "@/lib/keyboard";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

interface CreateProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocusRef?: RefObject<HTMLButtonElement | null>;
}

export function CreateProjectDialog({
  open,
  onOpenChange,
  returnFocusRef,
}: CreateProjectDialogProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [locationOverride, setLocationOverride] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const defaultParent = useQuery({
    queryKey: ["default-project-parent"],
    queryFn: () => command("default_project_parent"),
    enabled: open,
    staleTime: Infinity,
  });

  const location = locationOverride ?? defaultParent.data ?? "";

  const resetAndClose = (next: boolean) => {
    if (!next) {
      setName("");
      setLocationOverride(null);
      setError(null);
    }
    onOpenChange(next);
  };

  const createProject = useMutation({
    mutationFn: () =>
      command("create_project", {
        input: {
          parentDirectory: location.trim(),
          name: name.trim(),
        },
      }),
    onSuccess: async (project) => {
      toast.success(`“${project.name}” is ready.`, {
        description: "A quiet room, just for this book.",
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.currentProject }),
        queryClient.invalidateQueries({ queryKey: queryKeys.recentProjects }),
      ]);
      resetAndClose(false);
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Give the project a name first.");
      return;
    }
    if (!location.trim()) {
      setError("Choose a folder for the project.");
      return;
    }
    createProject.mutate();
  };

  const handleBrowse = async () => {
    const selected = await chooseParentFolder();
    if (selected) setLocationOverride(selected);
  };

  const previewSlug = name.trim().replace(/\s+/g, " ") || "Untitled";

  return (
    <Dialog open={open} onOpenChange={(next) => !createProject.isPending && resetAndClose(next)}>
      <DialogContent
        aria-describedby="create-project-description"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocusRef?.current?.focus();
        }}
      >
        <DialogHeader>
          <p className="eyebrow text-vermilion">New project</p>
          <DialogTitle>Give the work a name.</DialogTitle>
          <DialogDescription id="create-project-description">
            Writer Copilot creates a folder for this project. Everything stays inside it, on your
            machine.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} onKeyDown={submitOnModEnter} className="mt-8 space-y-7">
          <div>
            <label htmlFor="project-name" className="eyebrow text-ink-faint">
              Project name
            </label>
            <Input
              id="project-name"
              autoFocus
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
              placeholder="The Cartographer's Daughter"
              className="mt-2 font-serif text-2xl"
              maxLength={120}
              autoComplete="off"
              aria-invalid={Boolean(error)}
            />
          </div>

          <div>
            <span className="eyebrow text-ink-faint">Location</span>
            <div className="mt-2 flex items-end gap-3">
              <div className="min-w-0 flex-1">
                <Input
                  aria-label="Project location"
                  value={location}
                  onChange={(event) => setLocationOverride(event.target.value)}
                  className="font-mono text-xs text-ink-soft"
                  placeholder="Choose a folder"
                  spellCheck={false}
                />
              </div>
              {isDesktop ? (
                <Button variant="outline" size="md" onClick={handleBrowse} className="shrink-0">
                  <FolderOpen className="h-4 w-4" aria-hidden="true" />
                  Browse
                </Button>
              ) : null}
            </div>
            <p className="mt-2 truncate font-mono text-[0.7rem] text-ink-faint">
              {location ? `${location.replace(/[\\/]+$/, "")}/${previewSlug}` : "No folder chosen"}
            </p>
          </div>

          <FieldError>{error}</FieldError>

          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={createProject.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" variant="accent" disabled={createProject.isPending}>
              {createProject.isPending ? "Preparing the room…" : "Create project"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

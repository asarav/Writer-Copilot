import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, HardDrive, XCircle } from "lucide-react";
import type { HealthStatus, ProjectSummary } from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber, formatRelative, truncateMiddle } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: ProjectSummary;
  onCloseProject: () => void;
  closing: boolean;
}

export function ProjectDialog({
  open,
  onOpenChange,
  project,
  onCloseProject,
  closing,
}: ProjectDialogProps) {
  const health = useQuery({
    queryKey: queryKeys.projectHealth,
    queryFn: () => command("check_project_health"),
    enabled: open,
    staleTime: 0,
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !closing && onOpenChange(next)}>
      <DialogContent aria-describedby="project-dialog-description">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Project desk</p>
          <DialogTitle>{project.name}</DialogTitle>
          <DialogDescription id="project-dialog-description">
            A local folder, checked for missing pieces before you keep writing.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-6 border border-rule bg-paper/55 p-4">
          <p className="eyebrow text-ink-faint">Location</p>
          <p className="mt-1.5 break-all font-mono text-[0.68rem] leading-relaxed text-ink-soft">
            {truncateMiddle(project.path, 96)}
          </p>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[0.6rem] uppercase tracking-[0.12em] text-ink-faint">
            <span>Schema {project.schemaVersion}</span>
            <span>{formatNumber(project.documentCount)} documents</span>
            <span>{formatNumber(project.wordCount)} words</span>
            <span>Updated {formatRelative(project.updatedAt)}</span>
          </div>
        </div>

        <div className="mt-6">
          <p className="eyebrow text-ink-faint">Health check</p>
          {health.isPending ? (
            <div className="mt-3 space-y-2">
              {[0, 1, 2, 3].map((item) => (
                <div key={item} className="h-9 animate-pulse bg-paper-deep/40" />
              ))}
            </div>
          ) : health.isError ? (
            <p className="mt-3 border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep">
              {errorMessage(health.error)}
            </p>
          ) : health.data ? (
            <ul className="mt-3 divide-y divide-rule/60 border-y border-rule/60">
              {health.data.checks.map((check) => (
                <li key={check.id} className="flex items-start gap-3 py-2.5">
                  <StatusIcon status={check.status} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.8rem] text-ink">{check.label}</p>
                    {check.detail ? (
                      <p className="mt-0.5 break-words font-mono text-[0.58rem] leading-relaxed text-ink-faint">
                        {check.detail}
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <p className="mt-6 flex items-start gap-2 text-[0.72rem] leading-relaxed text-ink-soft">
          <HardDrive className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Closing commits the open chapter first. Recovery drafts remain available if the app is
          interrupted.
        </p>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={closing}>
            Keep writing
          </Button>
          <Button variant="outline" onClick={onCloseProject} disabled={closing}>
            {closing ? "Closing…" : "Close project"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StatusIcon({ status }: { status: HealthStatus }) {
  if (status === "ok") {
    return <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-moss" aria-hidden="true" />;
  }
  if (status === "warning") {
    return <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-brass" aria-hidden="true" />;
  }
  return <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-vermilion" aria-hidden="true" />;
}

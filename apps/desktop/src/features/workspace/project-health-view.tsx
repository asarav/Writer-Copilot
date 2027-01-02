import type { UseQueryResult } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, XCircle } from "lucide-react";
import type { HealthStatus, ProjectHealth, ProjectSummary } from "@coauthor/contracts";
import { errorMessage } from "@/lib/errors";
import { formatNumber, formatRelative, truncateMiddle } from "@/lib/format";
import { EditorialBriefSection } from "@/features/workspace/editorial-brief-section";
import { ProjectArchiveActions } from "@/features/workspace/project-archive-dialog";
import { ProjectLifecycleActions } from "@/features/workspace/project-lifecycle-dialog";
import { StartHereCard } from "@/features/workspace/start-here-card";
import type { ReviewSection } from "@/features/workspace/workspace-navigation";
import { Button } from "@/components/ui/button";

export function ProjectHealthView({
  project,
  health,
  onOpenChapter,
  onOpenLocalAssistantSettings,
  onOpenPublicationStudio,
  onOpenSplitChapter,
  onOpenReviewSection,
  onOpenContinuity,
}: {
  project: ProjectSummary;
  health: UseQueryResult<ProjectHealth>;
  onOpenLocalAssistantSettings: () => void;
  onOpenPublicationStudio: () => void;
  onOpenChapter: (documentId: string) => void;
  onOpenSplitChapter: () => void;
  onOpenReviewSection: (section: ReviewSection) => void;
  onOpenContinuity: () => void;
}) {
  return (
    <div role="tabpanel" id="project-panel-project" aria-labelledby="project-tab-project">
      <StartHereCard projectId={project.id} documentCount={project.documentCount} />
      <EditorialBriefSection
        projectId={project.id}
        onOpenChapter={onOpenChapter}
        onOpenReviewSection={onOpenReviewSection}
        onOpenContinuity={onOpenContinuity}
      />
      <div className="mt-6 border border-rule bg-paper/55 p-4">
        <p className="eyebrow text-ink-faint">Location</p>
        <p className="mt-1.5 break-all font-mono text-meta leading-relaxed text-ink-soft">
          {truncateMiddle(project.path, 96)}
        </p>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-mono text-meta uppercase tracking-[0.12em] text-ink-faint">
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
                    <p className="mt-0.5 break-words font-mono text-micro leading-relaxed text-ink-faint">
                      {check.detail}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <section className="mt-6 border-t border-rule/60 pt-4">
        <h3 className="font-serif text-lg text-ink">Publication studio</h3>
        <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-soft">
          Set book metadata and page setup, run preflight, and export a PDF or EPUB 3 edition from
          committed chapters.
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-3"
          onClick={onOpenPublicationStudio}
        >
          Open Publication studio…
        </Button>
      </section>

      <section className="mt-6 border-t border-rule/60 pt-4">
        <h3 className="font-serif text-lg text-ink">Local assistant</h3>
        <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-soft">
          Off by default. Local drafts use a local network address on this computer and stay
          advisory. Open settings to choose an endpoint, model, limits, and whether this project
          allows runs.
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-3"
          onClick={onOpenLocalAssistantSettings}
        >
          Local assistant settings…
        </Button>
      </section>

      <ProjectArchiveActions />
      <ProjectLifecycleActions project={project} />
      <section className="mt-6 border-t border-rule/60 pt-4">
        <h3 className="font-serif text-lg text-ink">Chapter split</h3>
        <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-soft">
          Split a chapter at a top-level block boundary. The old revisions stay available and the
          new chapter is inserted after the source.
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-3"
          onClick={onOpenSplitChapter}
        >
          Split chapter…
        </Button>
      </section>
    </div>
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

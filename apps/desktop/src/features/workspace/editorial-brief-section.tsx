import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Loader2 } from "lucide-react";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  editorialBriefActions,
  type EditorialBriefAction,
} from "@/features/workspace/editorial-brief-model";
import type { ReviewSection } from "@/features/workspace/workspace-navigation";

interface EditorialBriefSectionProps {
  projectId: string;
  onOpenChapter: (documentId: string) => void;
  onOpenReviewSection: (section: ReviewSection) => void;
  onOpenContinuity: () => void;
}

export function EditorialBriefSection({
  projectId,
  onOpenChapter,
  onOpenReviewSection,
  onOpenContinuity,
}: EditorialBriefSectionProps) {
  const brief = useQuery({
    queryKey: queryKeys.editorialBrief(projectId),
    queryFn: () => command("get_editorial_brief"),
    staleTime: 0,
  });

  const runAction = (action: EditorialBriefAction) => {
    if (action.target.kind === "continuity") {
      onOpenContinuity();
    } else {
      onOpenReviewSection(action.target.section);
    }
  };

  return (
    <section
      aria-labelledby="editorial-brief-heading"
      className="mt-6 border border-rule bg-paper/55 p-4"
    >
      <div className="max-w-2xl">
        <p className="eyebrow text-vermilion">At a glance</p>
        <h3 id="editorial-brief-heading" className="mt-1 font-serif text-lg text-ink">
          Editorial brief
        </h3>
        <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-soft">
          Computed locally from committed revisions and saved records. No AI is used, and nothing is
          rewritten.
        </p>
      </div>

      {brief.isPending ? (
        <p role="status" className="mt-4 flex items-center gap-2 text-[0.72rem] text-ink-soft">
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          Loading editorial brief…
        </p>
      ) : brief.isError ? (
        <p role="alert" className="mt-4 text-[0.72rem] text-red-700">
          {errorMessage(brief.error)}{" "}
          <button type="button" className="underline" onClick={() => void brief.refetch()}>
            Retry
          </button>
        </p>
      ) : brief.data ? (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-3 border-y border-rule/60 py-3 sm:grid-cols-4">
            <BriefMetric label="Words" value={formatNumber(brief.data.totalWordCount)} />
            <BriefMetric label="Reading time" value={`${brief.data.totalReadingMinutes} min`} />
            <BriefMetric label="Scenes" value={formatNumber(brief.data.totalSceneCount)} />
            <BriefMetric label="Events" value={formatNumber(brief.data.totalEventCount)} />
          </dl>

          <div className="mt-4">
            <p className="eyebrow text-ink-faint">Next steps</p>
            {editorialBriefActions(brief.data).length === 0 ? (
              <p className="mt-2 text-[0.72rem] leading-relaxed text-ink-soft">
                No open review work. Scan committed text in Review to refresh editorial signals.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-rule/60 border-y border-rule/60">
                {editorialBriefActions(brief.data).map((action) => (
                  <li
                    key={action.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-[0.78rem] font-medium text-ink">{action.title}</p>
                      <p className="mt-0.5 text-[0.7rem] leading-relaxed text-ink-soft">
                        {action.detail}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => runAction(action)}
                    >
                      {action.buttonLabel}
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="eyebrow text-ink-faint">Chapters</p>
              <p className="text-[0.7rem] text-ink-soft">
                {brief.data.chapterCount} chapter{brief.data.chapterCount === 1 ? "" : "s"}
                {brief.data.emptyChapterCount > 0
                  ? ` · ${brief.data.emptyChapterCount} with no committed text`
                  : ""}
                {brief.data.unscenedChapterCount > 0
                  ? ` · ${brief.data.unscenedChapterCount} without scenes`
                  : ""}
              </p>
            </div>
            {brief.data.chapters.length === 0 ? (
              <p className="mt-2 text-[0.72rem] leading-relaxed text-ink-soft">
                No chapters yet. Create a chapter in the manuscript sidebar to begin.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-rule/60 border-y border-rule/60">
                {brief.data.chapters.map((chapter) => (
                  <li key={chapter.documentId} className="py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[0.8rem] font-medium text-ink">{chapter.title}</p>
                        <p className="mt-0.5 text-[0.7rem] text-ink-faint">{chapter.bookTitle}</p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-label={`Open chapter ${chapter.title}`}
                        onClick={() => onOpenChapter(chapter.documentId)}
                      >
                        Open chapter
                      </Button>
                    </div>
                    {chapter.wordCount === 0 ? (
                      <p className="mt-1.5 text-[0.7rem] text-ink-soft">No committed text yet.</p>
                    ) : (
                      <p className="mt-1.5 font-mono text-[0.7rem] leading-relaxed tabular-nums text-ink-soft">
                        {formatNumber(chapter.wordCount)} words · {chapter.estimatedReadingMinutes}{" "}
                        min read · avg sentence {chapter.averageSentenceLength.toFixed(1)} words ·
                        dialogue {chapter.dialogueSharePercent}% · {chapter.sceneCount} scene
                        {chapter.sceneCount === 1 ? "" : "s"} · {chapter.eventCount} event
                        {chapter.eventCount === 1 ? "" : "s"}
                      </p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {chapter.wordCount > 0 && chapter.sceneCount === 0 ? (
                        <span className="rounded-sm border border-rule px-1.5 py-0.5 text-micro uppercase tracking-wide text-ink-faint">
                          No scenes yet
                        </span>
                      ) : null}
                      {chapter.openSignalCount > 0 ? (
                        <span className="rounded-sm border border-amber-500/60 px-1.5 py-0.5 text-micro uppercase tracking-wide text-amber-800">
                          {chapter.openSignalCount} open signal
                          {chapter.openSignalCount === 1 ? "" : "s"}
                        </span>
                      ) : null}
                      {chapter.openReviewCount > 0 ? (
                        <span className="rounded-sm border border-amber-500/60 px-1.5 py-0.5 text-micro uppercase tracking-wide text-amber-800">
                          {chapter.openReviewCount} review item
                          {chapter.openReviewCount === 1 ? "" : "s"}
                        </span>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <p className="mt-3 text-[0.68rem] leading-relaxed text-ink-faint">
            Reading time uses 200 words per minute. Metrics come from committed revisions; open
            counts use current revisions only.
          </p>
        </>
      ) : null}
    </section>
  );
}

function BriefMetric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-mono text-micro uppercase tracking-[0.12em] text-ink-faint">{label}</dt>
      <dd className="mt-0.5 font-serif text-xl tabular-nums text-ink">{value}</dd>
    </div>
  );
}

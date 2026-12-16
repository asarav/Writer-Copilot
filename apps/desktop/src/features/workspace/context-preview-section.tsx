import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, ShieldCheck } from "lucide-react";
import type { ContextPackageEntry, DocumentSummary } from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { LocalDraftPanel } from "@/features/workspace/local-draft-panel";
import {
  buildContextPackageInput,
  CONTEXT_RECORD_FLAGS,
  defaultContextChapterId,
  defaultContextFlags,
  plural,
  type ContextFlagState,
} from "@/features/workspace/context-preview-model";

interface ContextPreviewSectionProps {
  projectId: string;
  documents: DocumentSummary[];
  activeDocumentId?: string | null;
  onOpenAdvisoryNotes?: () => void;
}

function provenance(entry: ContextPackageEntry): string {
  const parts: string[] = [];
  const source = entry.source;
  if (source.documentTitle) {
    parts.push(
      source.revisionNumber != null
        ? `${source.documentTitle} · revision ${source.revisionNumber}`
        : source.documentTitle,
    );
  }
  if (source.blockIndex != null) {
    parts.push(`block ${source.blockIndex + 1}`);
  } else if (source.blockStart != null && source.blockEnd != null) {
    parts.push(`blocks ${source.blockStart + 1}–${source.blockEnd + 1}`);
  }
  if (source.recordKind && source.recordKind !== "manuscript_block") {
    parts.push(source.recordKind.replaceAll("_", " "));
  }
  return parts.join(" · ") || "Project-level record";
}

export function ContextPreviewSection({
  projectId,
  documents,
  activeDocumentId,
  onOpenAdvisoryNotes,
}: ContextPreviewSectionProps) {
  const [selectedChapterIds, setSelectedChapterIds] = useState<string[] | null>(null);
  const defaultChapterId = defaultContextChapterId(documents, activeDocumentId);
  const chapterIds = selectedChapterIds ?? (defaultChapterId ? [defaultChapterId] : []);
  const [frameId, setFrameId] = useState("");
  const [timelineId, setTimelineId] = useState("");
  const [revealLimit, setRevealLimit] = useState("");
  const [flags, setFlags] = useState<ContextFlagState>(defaultContextFlags);

  const structure = useQuery({
    queryKey: queryKeys.narrativeStructure,
    queryFn: () => command("get_narrative_structure"),
    staleTime: 0,
  });

  const input = buildContextPackageInput({
    chapterIds,
    frameId,
    timelineId,
    revealLimit,
    flags,
  });
  const preview = useQuery({
    queryKey: queryKeys.contextPackage(projectId, input),
    queryFn: () => command("get_context_package", { input }),
    enabled: chapterIds.length > 0,
    staleTime: 0,
  });

  const toggleChapter = (documentId: string, checked: boolean) => {
    setSelectedChapterIds((previous) => {
      const current = previous ?? (defaultChapterId ? [defaultChapterId] : []);
      if (checked) {
        return current.includes(documentId) ? current : [...current, documentId];
      }
      return current.filter((id) => id !== documentId);
    });
  };

  const toggleFlag = (key: keyof ContextFlagState, checked: boolean) => {
    setFlags((previous) => ({ ...previous, [key]: checked }));
  };

  const selectedDocumentTitles = new Map(
    documents.map((document) => [document.id, document.title]),
  );

  return (
    <section aria-labelledby="context-preview-heading" className="mt-0">
      <div className="max-w-2xl">
        <h3 id="context-preview-heading" className="font-serif text-xl text-ink">
          Context preview
        </h3>
        <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-soft">
          Choose what you would consider sharing with a writing assistant. This read-only preview
          shows every passage and record that would be included, every exclusion, and a fixed local
          size estimate.
        </p>
      </div>

      <div
        role="note"
        className="mt-3 flex items-start gap-2 border border-moss/40 bg-moss/[0.06] px-3 py-2.5"
      >
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-moss" aria-hidden="true" />
        <div>
          <p className="text-[0.8rem] font-medium text-ink">No content leaves this device.</p>
          <p className="mt-0.5 text-[0.7rem] leading-relaxed text-ink-soft">
            This preview runs locally from saved revisions and saved records. It makes no network
            request, does not call an AI model, and does not change the manuscript or canon. The
            optional Local draft panel below sends nothing until you run it, and then only to a
            loopback address on this computer.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <fieldset className="min-w-0 border border-rule bg-paper-raised/60 p-3">
          <legend className="px-1 text-[0.72rem] font-medium text-ink">Chapters in scope</legend>
          {documents.length === 0 ? (
            <p className="text-[0.72rem] leading-relaxed text-ink-soft">
              No active chapters yet. Create a chapter and commit a revision to preview it.
            </p>
          ) : (
            <div className="grid gap-1.5 sm:grid-cols-2">
              {documents.map((document) => (
                <label
                  key={document.id}
                  className="flex min-w-0 items-start gap-2 text-[0.74rem] leading-snug text-ink"
                >
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 shrink-0 accent-vermilion"
                    checked={chapterIds.includes(document.id)}
                    onChange={(event) => toggleChapter(document.id, event.target.checked)}
                  />
                  <span className="min-w-0 break-words">
                    {document.title}
                    <span className="block text-[0.7rem] text-ink-faint">
                      {plural(document.wordCount, "word")} committed
                    </span>
                  </span>
                </label>
              ))}
            </div>
          )}
        </fieldset>

        <div className="min-w-0 border border-rule bg-paper-raised/60 p-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="min-w-0 text-[0.7rem] text-ink-soft">
              Narrative frame
              <select
                aria-label="Narrative frame"
                className="mt-1 h-9 w-full min-w-0 rounded-sm border border-rule bg-paper px-2 text-[0.74rem] text-ink"
                value={frameId}
                onChange={(event) => setFrameId(event.target.value)}
                disabled={!structure.data}
              >
                <option value="">Default frame</option>
                {(structure.data?.frames ?? []).map((frame) => (
                  <option key={frame.id} value={frame.id}>
                    {frame.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="min-w-0 text-[0.7rem] text-ink-soft">
              Timeline
              <select
                aria-label="Timeline"
                className="mt-1 h-9 w-full min-w-0 rounded-sm border border-rule bg-paper px-2 text-[0.74rem] text-ink"
                value={timelineId}
                onChange={(event) => setTimelineId(event.target.value)}
                disabled={!structure.data}
              >
                <option value="">All timelines</option>
                {(structure.data?.timelines ?? []).map((timeline) => (
                  <option key={timeline.id} value={timeline.id}>
                    {timeline.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="min-w-0 text-[0.7rem] text-ink-soft">
              Reveal limit
              <select
                aria-label="Reveal limit"
                className="mt-1 h-9 w-full min-w-0 rounded-sm border border-rule bg-paper px-2 text-[0.74rem] text-ink"
                value={revealLimit}
                onChange={(event) => setRevealLimit(event.target.value)}
              >
                <option value="">No limit</option>
                <option value="1">Up to 1</option>
                <option value="5">Up to 5</option>
                <option value="10">Up to 10</option>
                <option value="20">Up to 20</option>
              </select>
            </label>
          </div>
          <p className="mt-2 text-[0.7rem] leading-relaxed text-ink-faint">
            Only committed revisions are included. Frame and timeline filters apply to scenes,
            events, character states, knowledge, and meaning records. When a reveal limit is set,
            records without a reveal order are excluded.
          </p>
        </div>
      </div>

      <fieldset className="mt-4 min-w-0 border border-rule bg-paper-raised/60 p-3">
        <legend className="px-1 text-[0.72rem] font-medium text-ink">
          Records to consider including
        </legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {CONTEXT_RECORD_FLAGS.map((flag) => (
            <label
              key={flag.key}
              className="flex min-w-0 items-start gap-2 text-[0.74rem] leading-snug text-ink"
            >
              <input
                type="checkbox"
                className="mt-0.5 size-4 shrink-0 accent-vermilion"
                checked={flags[flag.key]}
                onChange={(event) => toggleFlag(flag.key, event.target.checked)}
              />
              <span className="min-w-0 break-words">
                {flag.label}
                <span className="block text-[0.7rem] text-ink-faint">{flag.help}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {chapterIds.length === 0 ? (
        <p className="mt-4 border border-dashed border-rule bg-paper px-4 py-6 text-center text-[0.74rem] leading-relaxed text-ink-soft">
          Choose at least one chapter to build a context preview.
        </p>
      ) : preview.isPending ? (
        <p role="status" className="mt-4 flex items-center gap-2 text-[0.74rem] text-ink-soft">
          <Loader2 className="size-3.5 animate-spin text-vermilion" aria-hidden="true" />
          Building local context preview…
        </p>
      ) : preview.isError ? (
        <div
          role="alert"
          className="mt-4 border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-[0.74rem] leading-relaxed text-vermilion-deep"
        >
          <p>{errorMessage(preview.error)}</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-2"
            onClick={() => void preview.refetch()}
          >
            Try again
          </Button>
        </div>
      ) : preview.data ? (
        <div className="mt-5 min-w-0">
          {preview.data.warnings.length > 0 ? (
            <div
              role="alert"
              className="mb-4 border border-amber-500/60 bg-amber-500/[0.08] px-3 py-2 text-[0.74rem] leading-relaxed text-amber-900"
            >
              {preview.data.warnings.map((warning) => (
                <p key={warning}>{warning}</p>
              ))}
            </div>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-2">
            <section
              aria-labelledby="context-budget-heading"
              className="min-w-0 border border-rule bg-paper-raised/60 p-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 id="context-budget-heading" className="font-serif text-base text-ink">
                  Size and budget
                </h4>
                <span
                  className={cn(
                    "border px-2 py-0.5 text-[0.7rem] uppercase tracking-wide",
                    preview.data.budgetStatus === "warning"
                      ? "border-amber-500/60 text-amber-900"
                      : "border-moss/40 text-moss",
                  )}
                >
                  {preview.data.budgetStatus === "warning" ? "Large preview" : "Within budget"}
                </span>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-[0.7rem] uppercase tracking-wide text-ink-faint">
                    Estimated size
                  </dt>
                  <dd className="mt-0.5 font-serif text-xl tabular-nums text-ink">
                    ~{formatNumber(preview.data.estimatedTokens)} tokens
                  </dd>
                </div>
                <div>
                  <dt className="text-[0.7rem] uppercase tracking-wide text-ink-faint">
                    Characters
                  </dt>
                  <dd className="mt-0.5 font-serif text-xl tabular-nums text-ink">
                    {formatNumber(preview.data.characterCount)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[0.7rem] uppercase tracking-wide text-ink-faint">
                    Preview limit
                  </dt>
                  <dd className="mt-0.5 font-mono text-[0.78rem] tabular-nums text-ink">
                    {formatNumber(preview.data.maxTokens)} tokens
                  </dd>
                </div>
                <div>
                  <dt className="text-[0.7rem] uppercase tracking-wide text-ink-faint">
                    Warning at
                  </dt>
                  <dd className="mt-0.5 font-mono text-[0.78rem] tabular-nums text-ink">
                    {formatNumber(preview.data.warningThresholdTokens)} tokens
                  </dd>
                </div>
              </dl>
              <p className="mt-2 text-[0.7rem] leading-relaxed text-ink-faint">
                Estimate: {preview.data.tokenCharacterRatio} characters per token, rounded up per
                entry. This is a fixed local estimate, not a model tokenizer. Scopes above the
                preview limit are rejected, never truncated.
              </p>
            </section>

            <section
              aria-labelledby="context-scope-heading"
              className="min-w-0 border border-rule bg-paper-raised/60 p-3"
            >
              <h4 id="context-scope-heading" className="font-serif text-base text-ink">
                Selected scope
              </h4>
              <ul className="mt-2 space-y-1.5 text-[0.74rem] leading-relaxed text-ink">
                {preview.data.scope.documents.map((document) => (
                  <li key={document.documentId} className="break-words">
                    <span className="font-medium">{document.title}</span>
                    <span className="text-ink-soft">
                      {" "}
                      · revision {document.revisionNumber}
                      {document.blockStart != null && document.blockEnd != null
                        ? ` · blocks ${document.blockStart + 1}–${document.blockEnd + 1}`
                        : " · all committed blocks"}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[0.72rem] leading-relaxed text-ink-soft">
                Frame: {preview.data.scope.frameLabel} · Timeline:{" "}
                {preview.data.scope.timelineLabel ?? "All timelines"} · Reveal limit:{" "}
                {preview.data.scope.revealLimit ?? "None"} · Revisions: committed only
              </p>
              <p className="mt-2 break-all font-mono text-[0.7rem] leading-relaxed text-ink-faint">
                Digest: {preview.data.digest}
              </p>
              <p className="mt-1 text-[0.7rem] leading-relaxed text-ink-faint">
                {plural(preview.data.entryCount, "included entry", "included entries")} across{" "}
                {plural(preview.data.sections.length, "section")}. The digest changes when the scope
                or included content changes.
              </p>
            </section>
          </div>

          <section aria-labelledby="context-included-heading" className="mt-5 min-w-0">
            <h4 id="context-included-heading" className="font-serif text-base text-ink">
              Included sources
            </h4>
            <p className="mt-0.5 text-[0.72rem] leading-relaxed text-ink-soft">
              Expand a section to inspect each included passage or record and its provenance.
            </p>
            <div className="mt-2 space-y-2">
              {preview.data.sections.map((section) => (
                <details
                  key={section.kind}
                  className="min-w-0 border border-rule bg-paper-raised/60"
                  open={section.kind === "manuscript"}
                >
                  <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-3 py-2 text-[0.8rem] font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion">
                    <span>{section.title}</span>
                    <span className="font-mono text-[0.7rem] font-normal text-ink-soft">
                      {plural(section.entries.length, "item")} · ~
                      {formatNumber(section.estimatedTokens)} tokens
                    </span>
                  </summary>
                  <div className="border-t border-rule/60 px-3 py-2">
                    {section.entries.length === 0 ? (
                      <p className="text-[0.72rem] leading-relaxed text-ink-soft">
                        No records in this section for this scope.
                      </p>
                    ) : (
                      <ul className="divide-y divide-rule/60">
                        {section.entries.map((entry) => (
                          <li key={entry.id} className="min-w-0 py-2.5 first:pt-0 last:pb-0">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                              <p className="min-w-0 break-words text-[0.78rem] font-medium text-ink">
                                {entry.title}
                              </p>
                              <p className="font-mono text-[0.7rem] tabular-nums text-ink-faint">
                                {plural(entry.characterCount, "char")} · ~
                                {formatNumber(entry.estimatedTokens)} tokens
                              </p>
                            </div>
                            <p className="mt-0.5 break-words text-[0.7rem] leading-relaxed text-ink-faint">
                              {provenance(entry)}
                            </p>
                            <p className="mt-1 whitespace-pre-wrap break-words font-serif text-[0.78rem] leading-relaxed text-ink [overflow-wrap:anywhere]">
                              {entry.content}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </details>
              ))}
            </div>
          </section>

          <section aria-labelledby="context-excluded-heading" className="mt-5 min-w-0">
            <h4 id="context-excluded-heading" className="font-serif text-base text-ink">
              Excluded sources
            </h4>
            {preview.data.exclusions.length === 0 ? (
              <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-soft">
                Nothing was excluded in this scope.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-rule/60 border-y border-rule/60">
                {preview.data.exclusions.map((exclusion) => (
                  <li
                    key={`${exclusion.category}:${exclusion.label}:${exclusion.reason}`}
                    className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2"
                  >
                    <div className="min-w-0">
                      <p className="break-words text-[0.76rem] font-medium text-ink">
                        {exclusion.label}
                      </p>
                      <p className="text-[0.7rem] leading-relaxed text-ink-soft">
                        {exclusion.reason}
                      </p>
                    </div>
                    <span className="font-mono text-[0.7rem] tabular-nums text-ink-faint">
                      {exclusion.count > 0 ? plural(exclusion.count, "item") : "None saved"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <p className="mt-4 text-[0.7rem] leading-relaxed text-ink-faint">
            Scope: {chapterIds.map((id) => selectedDocumentTitles.get(id) ?? id).join(", ")}.
            Nothing is sent or saved by this preview.
          </p>

          <LocalDraftPanel
            projectId={projectId}
            packageInput={input}
            contextPackage={preview.data}
            onOpenAdvisoryNotes={onOpenAdvisoryNotes}
          />
        </div>
      ) : null}
    </section>
  );
}

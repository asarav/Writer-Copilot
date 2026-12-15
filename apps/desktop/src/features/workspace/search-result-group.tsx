import { useId } from "react";
import { ArrowUpRight, Loader2 } from "lucide-react";
import type { SearchGroup, SearchResultItem } from "@writer-copilot/contracts";
import { cn } from "@/lib/utils";
import {
  LINKED_RECORD_LABELS,
  highlightSegments,
  resultAriaLabel,
  revisionLabel,
} from "@/features/workspace/search-model";

export function HighlightedExcerpt({
  item,
  className,
  markClassName,
}: {
  item: Pick<SearchResultItem, "excerpt" | "highlights" | "truncatedBefore" | "truncatedAfter">;
  className?: string;
  markClassName?: string;
}) {
  const segments = highlightSegments(item.excerpt, item.highlights);
  return (
    <span className={className}>
      {item.truncatedBefore ? <span aria-hidden="true">…</span> : null}
      {segments.map((segment, index) =>
        segment.highlighted ? (
          <mark key={index} className={cn("bg-brass/35 px-0.5 text-ink", markClassName)}>
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
      {item.truncatedAfter ? <span aria-hidden="true">…</span> : null}
    </span>
  );
}

export function SearchResultGroup({
  group,
  onSelect,
  busyItemId,
  disabled = false,
}: {
  group: SearchGroup;
  onSelect: (group: SearchGroup, item: SearchResultItem) => void;
  busyItemId?: string | null;
  disabled?: boolean;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="border-b border-rule/70 last:border-b-0">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 bg-paper-deep/35 px-6 py-2.5">
        <h3
          id={headingId}
          className="min-w-0 break-words font-serif text-[1.02rem] leading-snug text-ink"
        >
          {group.documentTitle}
        </h3>
        <span className="min-w-0 break-words font-mono text-micro uppercase tracking-[0.1em] text-ink-faint">
          {group.bookTitle}
        </span>
        <span
          className={cn(
            "ml-auto shrink-0 whitespace-nowrap border px-2 py-0.5 font-mono text-meta",
            group.isCurrentRevision
              ? "border-rule-strong text-ink-soft"
              : "border-vermilion/40 bg-vermilion/[0.05] text-vermilion-deep",
          )}
        >
          {revisionLabel(group)}
        </span>
      </div>
      <ul className="divide-y divide-rule/50">
        {group.items.map((item) => {
          const busy = busyItemId === item.id;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onSelect(group, item)}
                disabled={disabled}
                aria-label={resultAriaLabel(group, item)}
                className="group flex w-full items-start gap-3 px-6 py-4 text-left transition-colors hover:bg-paper-deep/40 focus-visible:outline-vermilion disabled:cursor-wait disabled:opacity-55 disabled:hover:bg-transparent"
              >
                <span className="min-w-0 flex-1">
                  <HighlightedExcerpt
                    item={item}
                    className="block whitespace-pre-wrap break-words font-serif text-[1.02rem] leading-[1.75] text-ink"
                  />
                  {item.blockIndex !== null || item.linkedRecords.length > 0 || item.recordLabel ? (
                    <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-micro text-ink-faint">
                      {item.recordLabel ? (
                        <span className="border border-rule px-1.5 py-0.5 text-ink-soft">
                          {item.recordLabel}
                        </span>
                      ) : null}
                      {item.blockIndex !== null ? <span>Block {item.blockIndex + 1}</span> : null}
                      {item.linkedRecords.map((record) => (
                        <span
                          key={record}
                          className="border border-rule px-1.5 py-0.5 text-ink-soft"
                        >
                          {LINKED_RECORD_LABELS[record]}
                        </span>
                      ))}
                    </span>
                  ) : null}
                </span>
                {busy ? (
                  <Loader2
                    className="mt-1 h-4 w-4 shrink-0 animate-spin text-vermilion"
                    aria-hidden="true"
                  />
                ) : (
                  <ArrowUpRight
                    className="mt-1 h-4 w-4 shrink-0 text-ink-faint transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

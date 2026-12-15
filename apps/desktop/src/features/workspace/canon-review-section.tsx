import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ExternalLink, Loader2 } from "lucide-react";
import type {
  CanonReviewCategory,
  CanonReviewCounts,
  CanonReviewIssue,
  CanonReviewNavigation,
  CanonReviewSummary,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { SourceOpenHandler } from "@/features/workspace/source-target";

const PAGE = 50;

const ISSUE_LABELS: Record<CanonReviewIssue, string> = {
  unreviewed: "Unreviewed",
  deferred: "Deferred",
  stale_evidence: "Stale evidence",
  open_continuity: "Open continuity",
  knowledge_conflict: "Knowledge conflict",
};

const CATEGORY_LABELS: Record<CanonReviewCategory, string> = {
  facts: "Facts",
  relationships: "Relationships",
  scenes: "Scenes",
  events: "Events",
  world_profiles: "World profiles",
  character_states: "Character states",
  character_knowledge: "Character knowledge",
  world_transitions: "World transitions",
  world_rules: "World rules",
  social_responses: "Social responses",
  meaning_records: "Meaning records",
  continuity: "Continuity",
};

const CATEGORY_ORDER: CanonReviewCategory[] = [
  "facts",
  "relationships",
  "scenes",
  "events",
  "world_profiles",
  "character_states",
  "character_knowledge",
  "world_transitions",
  "world_rules",
  "social_responses",
  "meaning_records",
  "continuity",
];

const SURFACE_LABELS: Record<CanonReviewNavigation["surface"], string> = {
  entities: "Entities",
  scenes_events: "Scenes & events",
  project_rules: "World rules",
  project_meaning: "Themes & tone",
  project_review: "Review",
  project_continuity: "Continuity",
};

const ISSUE_ORDER: CanonReviewIssue[] = [
  "unreviewed",
  "deferred",
  "stale_evidence",
  "open_continuity",
  "knowledge_conflict",
];

function issueCount(
  counts: CanonReviewCounts | undefined,
  issue: CanonReviewIssue | "all",
): number {
  if (!counts) return 0;
  if (issue === "all") return counts.total;
  if (issue === "stale_evidence") return counts.staleEvidence;
  if (issue === "open_continuity") return counts.openContinuity;
  if (issue === "knowledge_conflict") return counts.knowledgeConflict;
  if (issue === "unreviewed") return counts.unreviewed;
  return counts.deferred;
}

function categoryCount(
  summary: CanonReviewSummary | undefined,
  category: CanonReviewCategory,
): number {
  return summary?.categories.find((entry) => entry.category === category)?.counts.total ?? 0;
}

const chipClass = (active: boolean) =>
  cn(
    "border px-2 py-1 font-mono text-micro uppercase tracking-[0.1em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion",
    active
      ? "border-ink bg-ink text-paper"
      : "border-rule text-ink-soft hover:border-rule-strong hover:text-ink",
  );

export function CanonReviewSection({
  onOpenRecord,
  onOpenSource,
}: {
  onOpenRecord: (navigation: CanonReviewNavigation) => void;
  onOpenSource: SourceOpenHandler;
}) {
  const [issueFilter, setIssueFilter] = useState<CanonReviewIssue | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<CanonReviewCategory | "all">("all");
  const [limit, setLimit] = useState(PAGE);

  const summary = useQuery({
    queryKey: queryKeys.canonReviewSummary,
    queryFn: () => command("get_canon_review_summary"),
    staleTime: 0,
  });
  const itemsQuery = useQuery({
    queryKey: queryKeys.canonReviewItems(
      issueFilter === "all" ? null : issueFilter,
      categoryFilter === "all" ? null : categoryFilter,
      limit,
      0,
    ),
    queryFn: () =>
      command("list_canon_review_items", {
        input: {
          filter: issueFilter === "all" ? null : issueFilter,
          category: categoryFilter === "all" ? null : categoryFilter,
          limit,
          offset: 0,
        },
      }),
    staleTime: 0,
  });

  const items = useMemo(() => itemsQuery.data?.items ?? [], [itemsQuery.data]);
  const total = itemsQuery.data?.total ?? 0;
  const hasMore = itemsQuery.data?.hasMore ?? false;
  const filtersActive = issueFilter !== "all" || categoryFilter !== "all";
  const grouped = useMemo(
    () =>
      CATEGORY_ORDER.map((category) => ({
        category,
        items: items.filter((item) => item.category === category),
      })).filter((group) => group.items.length > 0),
    [items],
  );

  const resetFilters = () => {
    setIssueFilter("all");
    setCategoryFilter("all");
    setLimit(PAGE);
  };

  return (
    <section aria-labelledby="canon-overview-heading" className="pb-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h3 id="canon-overview-heading" className="font-serif text-xl text-ink">
            Canon overview
          </h3>
          <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-soft">
            Read-only view over existing records: unreviewed and deferred items, stale evidence,
            open continuity findings, and unresolved knowledge conflicts. Open an item on its own
            surface to change it.
          </p>
        </div>
      </div>

      {summary.isPending || itemsQuery.isPending ? (
        <div
          className="mt-4 flex items-center gap-2 text-sm text-ink-soft"
          role="status"
          aria-live="polite"
        >
          <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
          Reading canon overview…
        </div>
      ) : summary.isError || itemsQuery.isError ? (
        <p
          role="alert"
          className="mt-4 border border-vermilion/40 px-3 py-2 text-sm text-vermilion"
        >
          {errorMessage(summary.error ?? itemsQuery.error)}
        </p>
      ) : (
        <>
          <div className="mt-4 space-y-2 border-y border-rule/60 py-3">
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filter canon items by issue"
            >
              <button
                type="button"
                aria-pressed={issueFilter === "all"}
                onClick={() => {
                  setIssueFilter("all");
                  setLimit(PAGE);
                }}
                className={chipClass(issueFilter === "all")}
              >
                All issues · {formatNumber(issueCount(summary.data?.counts, "all"))}
              </button>
              {ISSUE_ORDER.map((issue) => (
                <button
                  key={issue}
                  type="button"
                  aria-pressed={issueFilter === issue}
                  onClick={() => {
                    setIssueFilter(issue);
                    setLimit(PAGE);
                  }}
                  className={chipClass(issueFilter === issue)}
                >
                  {ISSUE_LABELS[issue]} · {formatNumber(issueCount(summary.data?.counts, issue))}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="canon-category-filter" className="eyebrow text-ink-faint">
                Category
              </label>
              <select
                id="canon-category-filter"
                value={categoryFilter}
                onChange={(event) => {
                  setCategoryFilter(event.target.value as CanonReviewCategory | "all");
                  setLimit(PAGE);
                }}
                className="h-8 border border-rule bg-paper-raised px-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion"
              >
                <option value="all">
                  All categories · {formatNumber(summary.data?.counts.total ?? 0)}
                </option>
                {CATEGORY_ORDER.map((category) => (
                  <option key={category} value={category}>
                    {CATEGORY_LABELS[category]} ·{" "}
                    {formatNumber(categoryCount(summary.data, category))}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="mt-4 border border-dashed border-rule px-4 py-6 text-center">
              <p className="text-sm text-ink-soft">
                {filtersActive
                  ? "No canon items match these filters."
                  : "No canon items need attention. Everything recorded is reviewed and current."}
              </p>
              {filtersActive ? (
                <Button size="sm" variant="outline" className="mt-3" onClick={resetFilters}>
                  Reset filters
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="mt-4 space-y-5">
              {grouped.map((group) => (
                <div key={group.category} role="group" aria-label={CATEGORY_LABELS[group.category]}>
                  <h4 className="eyebrow text-ink-faint">
                    {CATEGORY_LABELS[group.category]} · {formatNumber(group.items.length)}
                  </h4>
                  <ul className="mt-2 space-y-3">
                    {group.items.map((item) => (
                      <li
                        key={item.id}
                        aria-label={`Canon item: ${item.title}`}
                        className="border border-rule bg-paper-raised/40 p-3"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="border border-rule-strong px-2 py-0.5 font-sans text-meta text-ink">
                            {ISSUE_LABELS[item.issue]}
                          </span>
                          <span className="border border-rule px-2 py-0.5 font-sans text-meta text-ink-soft">
                            {item.recordKind.replace(/_/g, " ")}
                          </span>
                        </div>
                        <h5 className="mt-2 font-serif text-lg leading-tight text-ink">
                          {item.title}
                        </h5>
                        <p className="mt-1 text-sm leading-relaxed text-ink-soft">{item.reason}</p>
                        <p className="mt-1 text-meta text-ink-faint">{item.provenance}</p>
                        {item.sources.length > 0 ? (
                          <ul className="mt-2 space-y-2" aria-label="Canon sources">
                            {item.sources.map((source, index) => (
                              <li
                                key={`${item.id}:${source.documentId}:${source.blockIndex}:${source.revisionId}:${index}`}
                                className="border border-rule/70 px-3 py-2"
                              >
                                <p className="text-meta text-ink-faint">
                                  {source.label} · block {source.blockIndex + 1}
                                  {source.stale ? " · Stale" : ""}
                                </p>
                                <p className="mt-1 text-sm text-ink-soft">{source.excerpt}</p>
                                <Button
                                  size="sm"
                                  variant="quiet"
                                  className="mt-1"
                                  disabled={source.stale}
                                  onClick={() =>
                                    onOpenSource({
                                      documentId: source.documentId,
                                      blockIndex: source.blockIndex,
                                      excerpt: source.excerpt,
                                      revisionId: source.revisionId,
                                      charStart: source.charStart,
                                      charEnd: source.charEnd,
                                    })
                                  }
                                >
                                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                  {source.stale ? "Source stale" : "Open source"}
                                </Button>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => onOpenRecord(item.navigation)}
                          >
                            Open {SURFACE_LABELS[item.navigation.surface]}
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {hasMore ? (
            <div className="flex justify-center py-3">
              <Button size="sm" variant="outline" onClick={() => setLimit((value) => value + PAGE)}>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                Load more canon items ({formatNumber(items.length)} of {formatNumber(total)})
              </Button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

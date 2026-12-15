import { useDeferredValue, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, RefreshCw, Search, TriangleAlert } from "lucide-react";
import type { SearchGroup, SearchResultItem } from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SearchResultGroup } from "@/features/workspace/search-result-group";
import {
  LINKED_RECORD_OPTIONS,
  REVISION_SCOPE_OPTIONS,
  buildSearchInput,
  defaultSearchState,
  hasSearchOptions,
  resetSearchOptions,
  scalarLength,
  toggleLinkedRecord,
  type SearchSelectOutcome,
  type SearchState,
} from "@/features/workspace/search-model";

interface SearchPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (group: SearchGroup, item: SearchResultItem) => Promise<SearchSelectOutcome>;
}

export function SearchPanel({ open, onOpenChange, onSelect }: SearchPanelProps) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<SearchState>(defaultSearchState);
  const [openingItemId, setOpeningItemId] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const [rebuildNotice, setRebuildNotice] = useState<{
    tone: "ok" | "error";
    message: string;
  } | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const trimmedQuery = state.query.trim();
  const deferredQuery = useDeferredValue(trimmedQuery);
  const waitingForDeferred = deferredQuery !== trimmedQuery;
  const hasEnoughCharacters = scalarLength(trimmedQuery) >= 2;
  const deferredReady = !waitingForDeferred && scalarLength(deferredQuery) >= 2;
  const searchable = open && deferredReady;
  const input = useMemo(() => buildSearchInput(state, deferredQuery), [state, deferredQuery]);

  const results = useQuery({
    queryKey: queryKeys.search(input),
    queryFn: () => command("search_project", { input }),
    enabled: searchable,
    staleTime: 0,
    refetchOnMount: "always",
    retry: false,
  });

  const rebuild = useMutation({
    mutationFn: () => command("rebuild_search_index"),
    onMutate: () => setRebuildNotice(null),
    onSuccess: async (status) => {
      await queryClient.invalidateQueries({ queryKey: ["search"] });
      setRebuildNotice({
        tone: "ok",
        message: `Index rebuilt: ${status.indexedDocuments} document(s), ${status.indexedRevisions} revision(s), ${status.indexedBlocks} block(s).`,
      });
    },
    onError: (error) => {
      setRebuildNotice({ tone: "error", message: errorMessage(error) });
    },
  });

  const updateState = (patch: Partial<SearchState>) => {
    setOpenError(null);
    setState((current) => ({ ...current, ...patch }));
  };

  const clearOptions = () => {
    setOpenError(null);
    setState((current) => resetSearchOptions(current));
  };

  const handleOpenChange = (next: boolean) => {
    if (!next && openingItemId) return;
    if (!next) setOpenError(null);
    onOpenChange(next);
  };

  const handleSelect = async (group: SearchGroup, item: SearchResultItem) => {
    if (openingItemId) return;
    setOpenError(null);
    setOpeningItemId(item.id);
    try {
      const outcome = await onSelect(group, item);
      if (outcome.type === "close") {
        onOpenChange(false);
        outcome.onClosed?.();
      } else if (outcome.error) {
        setOpenError(outcome.error);
      }
    } catch (error) {
      setOpenError(errorMessage(error));
    } finally {
      setOpeningItemId(null);
    }
  };

  const returnedCount =
    results.data?.groups.reduce((total, group) => total + group.items.length, 0) ?? 0;
  const total = results.data?.total ?? 0;
  const isSearching = hasEnoughCharacters && (waitingForDeferred || results.isPending);
  const countLabel = !hasEnoughCharacters
    ? "Type at least two characters"
    : isSearching
      ? "Searching…"
      : results.isError
        ? "Search failed"
        : results.data
          ? `${total === 0 ? "No results" : `${total} result${total === 1 ? "" : "s"}`}${results.isFetching ? " · refreshing…" : ""}`
          : "Searching…";

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="flex max-h-[min(88vh,52rem)] max-w-3xl flex-col gap-0 overflow-hidden p-0"
        aria-describedby="search-description"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          searchInputRef.current?.focus();
        }}
      >
        <DialogHeader className="shrink-0 border-b border-rule px-6 py-5">
          <p className="eyebrow text-vermilion">Find a passage</p>
          <DialogTitle className="text-[1.9rem]">Search the manuscript</DialogTitle>
          <DialogDescription id="search-description">
            Committed revisions of active chapters, searched on this machine. Drafts and recovery
            copies stay out of results.
          </DialogDescription>
        </DialogHeader>

        <div className="shrink-0 space-y-3 border-b border-rule px-6 py-4">
          <div>
            <label htmlFor="manuscript-search" className="sr-only">
              Search manuscript
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint"
                aria-hidden="true"
              />
              <Input
                ref={searchInputRef}
                id="manuscript-search"
                value={state.query}
                onChange={(event) => updateState({ query: event.target.value })}
                placeholder="Search a phrase or a name"
                className="h-10 pl-9 text-sm"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-micro uppercase tracking-[0.1em] text-ink-faint">
              Matching
            </span>
            <ToggleChip
              active={state.phrase}
              onClick={() => updateState({ phrase: !state.phrase })}
              title="Match the whole query as one exact phrase"
            >
              Exact phrase
            </ToggleChip>
            <ToggleChip
              active={state.wholeWord}
              onClick={() => updateState({ wholeWord: !state.wholeWord })}
              title="Match only on whole-word boundaries"
            >
              Whole word
            </ToggleChip>
            <ToggleChip
              active={state.caseSensitive}
              onClick={() => updateState({ caseSensitive: !state.caseSensitive })}
              title="Match letter case exactly"
            >
              Match case
            </ToggleChip>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
            <fieldset className="min-w-0">
              <legend className="font-mono text-micro uppercase tracking-[0.1em] text-ink-faint">
                Linked records
                <span className="ml-1.5 normal-case tracking-normal text-ink-faint">
                  all selected links must match
                </span>
              </legend>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {LINKED_RECORD_OPTIONS.map((option) => (
                  <ToggleChip
                    key={option.value}
                    active={state.linkedTo.includes(option.value)}
                    onClick={() =>
                      updateState({
                        linkedTo: toggleLinkedRecord(state.linkedTo, option.value),
                      })
                    }
                  >
                    {option.label}
                  </ToggleChip>
                ))}
              </div>
            </fieldset>
            <div className="flex shrink-0 flex-col gap-1">
              <label
                htmlFor="search-revision-scope"
                className="font-mono text-micro uppercase tracking-[0.1em] text-ink-faint"
              >
                Revision scope
              </label>
              <select
                id="search-revision-scope"
                aria-label="Revision scope"
                value={state.revisionScope}
                onChange={(event) =>
                  updateState({
                    revisionScope: event.target.value as SearchState["revisionScope"],
                  })
                }
                className="h-8 border border-rule bg-paper-raised px-2 font-sans text-xs text-ink focus-visible:outline-vermilion"
              >
                {REVISION_SCOPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="status" aria-live="polite" className="font-mono text-meta text-ink-soft">
              {countLabel}
            </p>
            {hasSearchOptions(state) ? (
              <button
                type="button"
                onClick={clearOptions}
                className="font-mono text-meta text-ink-faint underline decoration-rule underline-offset-2 transition-colors hover:text-ink focus-visible:outline-vermilion"
              >
                Reset options
              </button>
            ) : null}
          </div>

          {openError ? (
            <div
              role="alert"
              className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-xs leading-relaxed text-ink"
            >
              {openError}
            </div>
          ) : null}
          {rebuildNotice ? (
            <p
              role="status"
              className={cn(
                "border-l-2 px-3 py-2 text-xs leading-relaxed",
                rebuildNotice.tone === "error"
                  ? "border-vermilion bg-vermilion/[0.05] text-ink"
                  : "border-moss bg-moss/[0.06] text-ink",
              )}
            >
              {rebuildNotice.message}
            </p>
          ) : null}
        </div>

        <div className="scroll-thin min-h-[10rem] min-w-0 flex-1 overflow-y-auto">
          {!hasEnoughCharacters ? (
            <div className="px-6 py-10 text-center">
              <p className="font-serif text-lg text-ink">
                Search for a name, a place, or a line you remember.
              </p>
              <p className="mt-1 text-sm text-ink-soft">
                Type at least two characters. Searches run over committed revisions only.
              </p>
            </div>
          ) : isSearching ? (
            <div
              role="status"
              className="flex items-center justify-center gap-2 px-6 py-10 text-ink-soft"
            >
              <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
              <span className="text-sm">Searching committed revisions…</span>
            </div>
          ) : results.isError ? (
            <div className="px-6 py-8 text-sm text-ink" role="alert">
              <p className="flex items-start gap-2 font-medium text-vermilion-deep">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {errorMessage(results.error)}
              </p>
              <Button
                size="sm"
                variant="outline"
                className="mt-3"
                onClick={() => void results.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : results.data && results.data.total > 0 ? (
            <>
              <div>
                {results.data.groups.map((group) => (
                  <SearchResultGroup
                    key={`${group.documentId}:${group.revisionId}`}
                    group={group}
                    onSelect={(selectedGroup, item) => void handleSelect(selectedGroup, item)}
                    busyItemId={openingItemId}
                    disabled={openingItemId !== null}
                  />
                ))}
              </div>
              {total > returnedCount ? (
                <p className="border-t border-rule/70 bg-paper-deep/20 px-6 py-3 text-meta leading-relaxed text-ink-soft">
                  Showing the first {returnedCount} of {total} results. Narrow the query or filters
                  to see the rest.
                </p>
              ) : null}
            </>
          ) : (
            <div className="px-6 py-10 text-center">
              <p className="font-serif text-lg text-ink">Nothing in the committed pages.</p>
              <p className="mt-1 text-sm text-ink-soft">
                {hasSearchOptions(state)
                  ? "Try a shorter phrase, a different revision scope, or clear a linked filter."
                  : "Try a shorter phrase or check the spelling."}
              </p>
              {hasSearchOptions(state) ? (
                <Button size="sm" variant="ghost" className="mt-2" onClick={clearOptions}>
                  Reset options
                </Button>
              ) : null}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-rule px-6 py-3">
          <p className="text-meta text-ink-faint">
            Offline literal search. No text leaves the app.
          </p>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => rebuild.mutate()}
            disabled={rebuild.isPending}
          >
            <RefreshCw
              className={cn("h-3 w-3", rebuild.isPending && "animate-spin")}
              aria-hidden="true"
            />
            {rebuild.isPending ? "Rebuilding…" : "Rebuild index"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ToggleChip({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  title?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      title={title}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 border px-2.5 font-sans text-xs transition-colors focus-visible:outline-vermilion",
        active
          ? "border-ink bg-ink text-cream hover:bg-ink-2"
          : "border-rule text-ink-soft hover:border-ink hover:text-ink",
      )}
    >
      {active ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

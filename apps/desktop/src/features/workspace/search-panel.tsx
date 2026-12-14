import { useDeferredValue, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, RefreshCw, Search, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import type { SearchResult } from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

interface SearchPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (documentId: string, query: string, blockId: string) => void;
}

export function SearchPanel({ open, onOpenChange, onSelect }: SearchPanelProps) {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const deferred = useDeferredValue(query.trim());
  const enabled = open && deferred.length >= 2;

  const results = useQuery({
    queryKey: queryKeys.search(deferred, null),
    queryFn: () =>
      command("search_project", {
        input: { query: deferred, bookId: null, documentId: null, limit: 40 },
      }),
    enabled,
    staleTime: 15_000,
  });

  const rebuild = useMutation({
    mutationFn: () => command("rebuild_search_index"),
    onSuccess: async (status) => {
      await queryClient.invalidateQueries({ queryKey: ["search"] });
      toast.success("Search index rebuilt.", {
        description: `${status.indexedDocuments} document(s), ${status.indexedBlocks} block(s).`,
      });
    },
    onError: (error) => {
      toast.error("Could not rebuild the search index.", { description: errorMessage(error) });
    },
  });

  const handleSelect = (result: SearchResult) => {
    onSelect(result.documentId, deferred, result.blockId);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-2xl gap-0 p-0"
        aria-describedby="search-description"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          searchInputRef.current?.focus();
        }}
      >
        <DialogHeader className="border-b border-rule px-6 py-5">
          <p className="eyebrow text-vermilion">Find a passage</p>
          <DialogTitle className="text-[1.9rem]">Search the manuscript</DialogTitle>
          <DialogDescription id="search-description">
            Committed text only, searched on this machine. Recovery drafts stay out of results.
          </DialogDescription>
        </DialogHeader>

        <div className="border-b border-rule px-6 py-4">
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
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search a phrase or a name"
              className="h-10 pl-9 text-sm"
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <p className="mt-2 font-mono text-[0.6rem] uppercase tracking-[0.12em] text-ink-faint">
            {enabled ? `${results.data?.length ?? 0} result(s)` : "Type at least two characters"}
          </p>
        </div>

        <div className="scroll-thin max-h-[55vh] min-h-[10rem] overflow-y-auto">
          {!enabled ? (
            <p className="px-6 py-10 text-center font-serif text-lg text-ink-soft">
              Search for a name, a place, or a line you remember.
            </p>
          ) : results.isPending ? (
            <div className="flex items-center justify-center gap-2 px-6 py-10 text-ink-soft">
              <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
              <span className="text-sm">Searching…</span>
            </div>
          ) : results.isError ? (
            <div className="px-6 py-8 text-sm text-vermilion" role="alert">
              <TriangleAlert className="mb-2 h-4 w-4" aria-hidden="true" />
              {errorMessage(results.error)}
            </div>
          ) : results.data && results.data.length > 0 ? (
            <ul className="divide-y divide-rule/70">
              {results.data.map((result) => (
                <li key={`${result.documentId}-${result.blockId}`}>
                  <button
                    type="button"
                    onClick={() => handleSelect(result)}
                    className="w-full px-6 py-4 text-left transition-colors hover:bg-paper-deep/40 focus-visible:outline-vermilion"
                    aria-label={`Open ${result.documentTitle} in ${result.bookTitle}`}
                  >
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-serif text-[1.05rem] text-ink">
                        {result.documentTitle}
                      </span>
                      <span className="font-mono text-[0.58rem] uppercase tracking-[0.1em] text-ink-faint">
                        {result.bookTitle}
                      </span>
                    </span>
                    <span className="mt-1 block text-[0.8rem] leading-relaxed text-ink-soft">
                      <Snippet text={result.snippet} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-6 py-10 text-center">
              <p className="font-serif text-lg text-ink">Nothing in the committed pages.</p>
              <p className="mt-1 text-sm text-ink-soft">
                Try a shorter phrase, or rebuild the index if you expected a result.
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-rule px-6 py-3">
          <p className="text-[0.68rem] text-ink-faint">
            Offline lexical search. No text leaves the app.
          </p>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => rebuild.mutate()}
            disabled={rebuild.isPending}
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            {rebuild.isPending ? "Rebuilding…" : "Rebuild index"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Snippet({ text }: { text: string }) {
  const parts = text.split(/[‹›]/);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <mark key={`${index}-${part}`} className="bg-brass/25 px-0.5 text-ink">
            {part}
          </mark>
        ) : (
          <span key={`${index}-${part}`}>{part}</span>
        ),
      )}
    </>
  );
}

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CornerDownLeft, Loader2, Search } from "lucide-react";
import type { RecordSearchResult, SearchRecordsResult } from "@coauthor/contracts";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface GoToDestination {
  id: string;
  group: string;
  label: string;
  hint?: string;
  keywords?: string[];
  run: () => void;
}

export type RecordSearchHandler = (query: string) => Promise<SearchRecordsResult>;

export function GoToPalette({
  open,
  onOpenChange,
  destinations,
  recordSearch,
  onRecordSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  destinations: GoToDestination[];
  recordSearch?: RecordSearchHandler;
  onRecordSelect?: (record: RecordSearchResult) => void;
}) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [records, setRecords] = useState<RecordSearchResult[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    if (!needle) return destinations;
    return destinations.filter((destination) =>
      [
        destination.label,
        destination.group,
        destination.hint ?? "",
        ...(destination.keywords ?? []),
      ]
        .join(" ")
        .toLocaleLowerCase()
        .includes(needle),
    );
  }, [destinations, query]);

  const needle = query.trim();

  useEffect(() => {
    if (!open || !recordSearch || !needle) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void recordSearch(needle)
        .then((result) => {
          if (cancelled) return;
          setRecords(result.items);
          setRecordError(null);
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          setRecords([]);
          setRecordError(error instanceof Error ? error.message : "Record search failed.");
        })
        .finally(() => {
          if (!cancelled) setLoadingRecords(false);
        });
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, needle, recordSearch]);

  const visibleRecords = useMemo(
    () => (open && recordSearch && needle ? records : []),
    [open, needle, recordSearch, records],
  );

  const entries = useMemo<GoToDestination[]>(() => {
    const recordEntries: GoToDestination[] = visibleRecords.map((record) => ({
      id: `record-${record.kind}-${record.id}`,
      group: `Record · ${record.kindLabel}`,
      label: record.title,
      hint: record.summary || undefined,
      run: () => onRecordSelect?.(record),
    }));
    return [...filtered, ...recordEntries];
  }, [filtered, onRecordSelect, visibleRecords]);

  const orderedEntries = useMemo(() => {
    const groupOrder: string[] = [];
    const byGroup = new Map<string, GoToDestination[]>();
    entries.forEach((destination) => {
      const bucket = byGroup.get(destination.group);
      if (bucket) {
        bucket.push(destination);
      } else {
        byGroup.set(destination.group, [destination]);
        groupOrder.push(destination.group);
      }
    });
    return groupOrder.flatMap((group) => byGroup.get(group) ?? []);
  }, [entries]);

  const groupedEntries = useMemo(() => {
    const groups: Array<{
      group: string;
      items: Array<{ destination: GoToDestination; index: number }>;
    }> = [];
    orderedEntries.forEach((destination, index) => {
      const last = groups[groups.length - 1];
      if (last && last.group === destination.group) {
        last.items.push({ destination, index });
      } else {
        groups.push({ group: destination.group, items: [{ destination, index }] });
      }
    });
    return groups;
  }, [orderedEntries]);

  const safeActiveIndex =
    orderedEntries.length === 0 ? 0 : Math.min(activeIndex, orderedEntries.length - 1);

  useEffect(() => {
    if (!open) return;
    const option = listRef.current?.querySelector<HTMLElement>(
      `[data-go-to-index="${safeActiveIndex}"]`,
    );
    if (option && typeof option.scrollIntoView === "function") {
      option.scrollIntoView({ block: "nearest" });
    }
  }, [safeActiveIndex, open]);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setQuery("");
      setActiveIndex(0);
      setRecords([]);
      setRecordError(null);
      setLoadingRecords(false);
    }
    onOpenChange(next);
  };

  const choose = (destination: GoToDestination) => {
    handleOpenChange(false);
    window.setTimeout(() => destination.run(), 0);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (orderedEntries.length === 0) return;
    let next: number;
    if (event.key === "ArrowDown") next = (safeActiveIndex + 1) % orderedEntries.length;
    else if (event.key === "ArrowUp")
      next = (safeActiveIndex - 1 + orderedEntries.length) % orderedEntries.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = orderedEntries.length - 1;
    else if (event.key === "Enter") {
      event.preventDefault();
      const destination = orderedEntries[safeActiveIndex];
      if (destination) choose(destination);
      return;
    } else {
      return;
    }
    event.preventDefault();
    setActiveIndex(next);
  };

  const activeId =
    orderedEntries.length > 0
      ? `go-to-option-${orderedEntries[safeActiveIndex]?.id ?? safeActiveIndex}`
      : undefined;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-w-xl p-0"
        aria-describedby="go-to-description"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          inputRef.current?.focus();
        }}
      >
        <DialogHeader className="border-b border-rule px-6 pb-4 pt-6">
          <p className="eyebrow text-vermilion">Navigate</p>
          <DialogTitle>Go to</DialogTitle>
          <DialogDescription id="go-to-description">
            Jump to a chapter, tool, or Project desk view, or search stored records by title and
            summary. Manuscript text search is separate.
          </DialogDescription>
        </DialogHeader>
        <div className="px-6 pt-4">
          <label htmlFor="go-to-search" className="eyebrow block text-ink-soft">
            Find a destination
          </label>
          <div className="relative mt-1.5">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              id="go-to-search"
              type="text"
              role="combobox"
              aria-expanded="true"
              aria-controls="go-to-list"
              aria-autocomplete="list"
              aria-activedescendant={activeId}
              value={query}
              onChange={(event) => {
                const next = event.target.value;
                setQuery(next);
                setActiveIndex(0);
                setRecordError(null);
                if (!next.trim() || !recordSearch) {
                  setRecords([]);
                  setLoadingRecords(false);
                } else {
                  setLoadingRecords(true);
                }
              }}
              onKeyDown={handleKeyDown}
              placeholder="Type a chapter, tool, view, or record…"
              autoComplete="off"
              spellCheck={false}
              className="h-10 w-full border border-rule bg-paper pl-8 pr-3 text-sm text-ink placeholder:text-ink-faint focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion"
            />
          </div>
        </div>
        <div
          className="scroll-thin mt-3 max-h-[52vh] overflow-y-auto px-3 pb-3"
          tabIndex={0}
          aria-label="Destination list"
        >
          {loadingRecords ? (
            <p role="status" className="flex items-center gap-2 px-3 pb-2 text-meta text-ink-soft">
              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
              Searching records…
            </p>
          ) : null}
          {recordError ? (
            <p role="alert" className="px-3 pb-2 text-meta text-red-700">
              Record search failed: {recordError}
            </p>
          ) : null}
          {entries.length === 0 ? (
            <p role="status" className="px-3 py-8 text-center text-sm text-ink-soft">
              {recordSearch && query.trim()
                ? loadingRecords
                  ? "Searching records…"
                  : "No records or destinations match."
                : "No destinations match."}
            </p>
          ) : (
            <div ref={listRef} id="go-to-list" role="listbox" aria-label="Destinations">
              {groupedEntries.map((entryGroup) => (
                <div
                  key={entryGroup.group}
                  role="group"
                  aria-label={entryGroup.group}
                  className="pb-1.5 last:pb-0"
                >
                  <p
                    className="px-3 pb-1 pt-2 font-mono text-micro uppercase tracking-[0.12em] text-ink-faint"
                    aria-hidden="true"
                  >
                    {entryGroup.group}
                  </p>
                  {entryGroup.items.map(({ destination, index }) => {
                    const active = index === safeActiveIndex;
                    return (
                      <div
                        key={destination.id}
                        id={`go-to-option-${destination.id}`}
                        data-go-to-index={index}
                        role="option"
                        aria-selected={active}
                        onMouseEnter={() => setActiveIndex(index)}
                        onMouseDown={(event) => {
                          event.preventDefault();
                          choose(destination);
                        }}
                        className={`flex cursor-pointer items-center justify-between gap-3 border-l-2 px-3 py-2 ${
                          active
                            ? "border-vermilion bg-vermilion/[0.06]"
                            : "border-transparent hover:bg-paper-deep/30"
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm text-ink">
                            {destination.label}
                          </span>
                          {destination.hint ? (
                            <span className="mt-0.5 block truncate text-meta text-ink-soft">
                              {destination.hint}
                            </span>
                          ) : null}
                        </span>
                        {active ? (
                          <CornerDownLeft
                            className="h-3.5 w-3.5 shrink-0 text-vermilion"
                            aria-hidden="true"
                          />
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule px-6 py-3 text-meta text-ink-faint">
          <span>Arrow keys move · Enter opens</span>
          <span>Esc closes</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}

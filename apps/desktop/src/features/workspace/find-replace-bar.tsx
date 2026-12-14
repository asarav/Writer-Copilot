import { useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { ChevronDown, ChevronUp, Search, X } from "lucide-react";
import { findTextMatches, sortMatchesDescending } from "@/lib/find-replace";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface FindReplaceBarProps {
  editor: Editor;
  revision: number;
  initialQuery?: string;
  initialBlockIndex?: number;
  onClose: () => void;
}

function blockStart(document: Editor["state"]["doc"], blockIndex: number): number {
  let start = 0;
  for (let index = 0; index < blockIndex && index < document.childCount; index += 1) {
    start += document.child(index).nodeSize;
  }
  return start + 1;
}

export function FindReplaceBar({
  editor,
  revision,
  initialQuery = "",
  initialBlockIndex,
  onClose,
}: FindReplaceBarProps) {
  const [query, setQuery] = useState(initialQuery);
  const [replacement, setReplacement] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [index, setIndex] = useState(() => {
    if (initialBlockIndex === undefined) return 0;
    const matches = findTextMatches(editor.state.doc, initialQuery, false);
    const start = blockStart(editor.state.doc, initialBlockIndex);
    const found = matches.findIndex((match) => match.from >= start);
    return found === -1 ? 0 : found;
  });
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(
    () => findTextMatches(editor.state.doc, query, caseSensitive),
    // `revision` changes when the document changes; the editor node itself is mutable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [query, caseSensitive, editor, revision],
  );
  const current = matches.length === 0 ? null : matches[Math.min(index, matches.length - 1)];

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  useEffect(() => {
    if (!current) return;
    const selection = TextSelection.create(editor.state.doc, current.from, current.to);
    editor.view.dispatch(editor.state.tr.setSelection(selection).scrollIntoView());
  }, [current, editor]);

  const step = (direction: 1 | -1) => {
    if (matches.length === 0) return;
    setIndex((value) => (value + direction + matches.length) % matches.length);
  };

  const replaceCurrent = () => {
    if (!current) return;
    editor.view.dispatch(editor.state.tr.insertText(replacement, current.from, current.to));
    if (index >= matches.length - 1) setIndex(Math.max(0, matches.length - 2));
  };

  const replaceAll = () => {
    if (matches.length === 0) return;
    let transaction = editor.state.tr;
    for (const match of sortMatchesDescending(matches)) {
      transaction = transaction.insertText(replacement, match.from, match.to);
    }
    editor.view.dispatch(transaction);
    setIndex(0);
  };

  return (
    <div
      role="search"
      aria-label="Find and replace"
      className="shrink-0 border-b border-rule bg-paper-raised px-3 py-2"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <div className="mx-auto flex max-w-[56rem] flex-wrap items-center gap-2">
        <Search className="h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden="true" />
        <label htmlFor="find-query" className="sr-only">
          Find in manuscript
        </label>
        <Input
          ref={inputRef}
          id="find-query"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setIndex(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              step(event.shiftKey ? -1 : 1);
            }
          }}
          placeholder="Find"
          className="h-8 w-40 text-xs sm:w-52"
          autoComplete="off"
          spellCheck={false}
        />

        <span
          className="min-w-[4.5rem] font-mono text-[0.62rem] uppercase tracking-wide text-ink-faint"
          aria-live="polite"
        >
          {matches.length === 0 ? "No matches" : `${index + 1} of ${matches.length}`}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => step(-1)}
          disabled={matches.length === 0}
          aria-label="Previous match"
        >
          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => step(1)}
          disabled={matches.length === 0}
          aria-label="Next match"
        >
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>

        <label className="flex items-center gap-1.5 text-[0.68rem] text-ink-soft">
          <input
            type="checkbox"
            checked={caseSensitive}
            onChange={(event) => {
              setCaseSensitive(event.target.checked);
              setIndex(0);
            }}
            className="h-3 w-3 accent-vermilion"
          />
          Match case
        </label>

        <span className="mx-1 hidden h-4 w-px bg-rule sm:block" aria-hidden="true" />

        <label htmlFor="replace-query" className="sr-only">
          Replace with
        </label>
        <Input
          id="replace-query"
          value={replacement}
          onChange={(event) => setReplacement(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              replaceCurrent();
            }
          }}
          placeholder="Replace with"
          className="h-8 w-36 text-xs sm:w-44"
          autoComplete="off"
          spellCheck={false}
        />
        <Button
          size="sm"
          variant="outline"
          className="h-8"
          onClick={replaceCurrent}
          disabled={!current}
        >
          Replace
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-8"
          onClick={replaceAll}
          disabled={matches.length === 0}
        >
          Replace all
        </Button>

        <Button
          variant="ghost"
          size="icon-sm"
          className={cn("ml-auto")}
          onClick={onClose}
          aria-label="Close find and replace"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

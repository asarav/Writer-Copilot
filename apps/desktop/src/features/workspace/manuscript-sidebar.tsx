import { useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  Compass,
  CornerDownRight,
  HardDrive,
  History,
  Keyboard,
  Plus,
  Search,
} from "lucide-react";
import type { ArchivedDocumentSummary, BookSummary, DocumentSummary } from "@coauthor/contracts";
import { formatNumber } from "@/lib/format";
import { modShortcut } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";

interface ManuscriptSidebarProps {
  projectName: string;
  books: BookSummary[];
  documents: DocumentSummary[];
  archivedDocuments: ArchivedDocumentSummary[];
  selectedId: string | null;
  onSelect: (documentId: string) => void;
  onCreateChapter: () => void;
  creatingChapter: boolean;
  onOpenGoTo: () => void;
  onOpenHistory: () => void;
  onOpenSearch: () => void;
  onOpenShortcuts: () => void;
  onArchive: (document: DocumentSummary) => void;
  onRestore: (documentId: string) => void;
  restoringId: string | null;
  onMove: (documentId: string, direction: "up" | "down") => void;
  movingId: string | null;
}

export function ManuscriptSidebar({
  projectName,
  books,
  documents,
  archivedDocuments,
  selectedId,
  onSelect,
  onCreateChapter,
  creatingChapter,
  onOpenGoTo,
  onOpenHistory,
  onOpenSearch,
  onOpenShortcuts,
  onArchive,
  onRestore,
  restoringId,
  onMove,
  movingId,
}: ManuscriptSidebarProps) {
  const [archivedOpen, setArchivedOpen] = useState(false);

  return (
    <aside className="flex w-[16.5rem] shrink-0 flex-col bg-ink text-cream lg:w-[18rem]">
      <div className="border-b border-white/10 px-5 py-5">
        <BrandMark compact tone="cream" />
      </div>

      <div className="border-b border-white/[0.07] px-5 py-5">
        <p className="eyebrow text-micro text-cream/60">Project</p>
        <h1
          className="mt-2 line-clamp-2 break-words font-serif text-[1.35rem] leading-tight text-cream"
          title={projectName}
        >
          {projectName}
        </h1>
      </div>

      <div className="flex items-center justify-between px-5 pb-2 pt-5">
        <p className="eyebrow text-micro text-cream/60">Manuscript</p>
        <button
          type="button"
          onClick={onCreateChapter}
          disabled={creatingChapter}
          className="flex h-6 w-6 items-center justify-center text-cream/60 transition-colors hover:text-cream disabled:opacity-40"
          aria-label="Add a chapter"
          title="Add a chapter"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <nav className="scroll-thin min-h-0 flex-1 overflow-y-auto px-3 pb-6" aria-label="Manuscript">
        {books.length === 0 ? (
          <div className="mx-2 mt-4 border border-dashed border-white/15 px-4 py-6 text-center">
            <BookOpen className="mx-auto h-5 w-5 text-cream/30" aria-hidden="true" />
            <p className="mt-3 font-serif text-[1.02rem] text-cream/80">
              A manuscript begins here.
            </p>
            <button
              type="button"
              onClick={onCreateChapter}
              disabled={creatingChapter}
              className="mt-4 w-full border border-white/15 px-3 py-2 text-[0.72rem] text-cream/80 transition-colors hover:border-vermilion-soft hover:text-cream disabled:opacity-50"
            >
              {creatingChapter ? "Preparing…" : "Write Chapter One"}
            </button>
          </div>
        ) : (
          books.map((book) => {
            const bookDocuments = documents.filter((document) => document.bookId === book.id);
            const roots = bookDocuments.filter((document) => !document.parentId);
            return (
              <div key={book.id} className="mb-5">
                <div className="flex items-center gap-2 px-3 py-2">
                  <BookOpen className="h-3 w-3 text-cream/30" aria-hidden="true" />
                  <span className="truncate text-meta font-medium uppercase tracking-[0.16em] text-cream/60">
                    {book.title}
                  </span>
                </div>
                {roots.length === 0 ? (
                  <button
                    type="button"
                    onClick={onCreateChapter}
                    disabled={creatingChapter}
                    className="ml-3 w-[calc(100%-0.75rem)] border border-dashed border-white/10 px-3 py-3 text-left text-[0.75rem] text-cream/60 transition-colors hover:border-white/20 hover:text-cream/70"
                  >
                    + First chapter
                  </button>
                ) : (
                  <ul>
                    {roots.map((document, index) => (
                      <li key={document.id}>
                        <SidebarDocument
                          document={document}
                          selected={document.id === selectedId}
                          onSelect={onSelect}
                          onArchive={onArchive}
                          onMove={onMove}
                          moving={movingId === document.id}
                          canMoveUp={index > 0}
                          canMoveDown={index < roots.length - 1}
                        />
                        {bookDocuments
                          .filter((child) => child.parentId === document.id)
                          .map((child, childIndex, scenes) => (
                            <SidebarDocument
                              key={child.id}
                              document={child}
                              selected={child.id === selectedId}
                              onSelect={onSelect}
                              onArchive={onArchive}
                              onMove={onMove}
                              moving={movingId === child.id}
                              canMoveUp={childIndex > 0}
                              canMoveDown={childIndex < scenes.length - 1}
                              nested
                            />
                          ))}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })
        )}

        {archivedDocuments.length > 0 ? (
          <div className="mt-2 border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={() => setArchivedOpen((value) => !value)}
              aria-expanded={archivedOpen}
              className="flex w-full items-center justify-between px-3 py-2 text-left text-meta font-medium uppercase tracking-[0.16em] text-cream/60 transition-colors hover:text-cream/85"
            >
              <span className="flex items-center gap-2">
                <Archive className="h-3 w-3" aria-hidden="true" />
                Archived ({archivedDocuments.length})
              </span>
              <ChevronDown
                className={cn("h-3 w-3 transition-transform", archivedOpen && "rotate-180")}
                aria-hidden="true"
              />
            </button>
            {archivedOpen ? (
              <ul className="mt-1 space-y-1">
                {archivedDocuments.map((entry) => (
                  <li key={entry.document.id} className="border border-white/10 px-3 py-2">
                    <p className="truncate text-[0.78rem] text-cream/80">{entry.document.title}</p>
                    <p className="mt-0.5 truncate font-mono text-micro uppercase tracking-[0.1em] text-cream/50">
                      {entry.bookTitle}
                    </p>
                    <button
                      type="button"
                      onClick={() => onRestore(entry.document.id)}
                      disabled={restoringId === entry.document.id}
                      className="mt-2 flex items-center gap-1.5 text-meta uppercase tracking-[0.1em] text-vermilion-soft transition-colors hover:text-cream disabled:opacity-50"
                      aria-label={`Restore ${entry.document.title}`}
                    >
                      <ArchiveRestore className="h-3 w-3" aria-hidden="true" />
                      {restoringId === entry.document.id ? "Restoring…" : "Restore"}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </nav>

      <div className="space-y-2 border-t border-white/10 p-4">
        <Button
          variant="sidebar"
          size="sm"
          className="w-full justify-start border border-white/10 px-3"
          onClick={onOpenGoTo}
          aria-keyshortcuts="Control+K Meta+K"
          title={`Go to a chapter, tool, or view (${modShortcut("K")})`}
        >
          <Compass className="h-3.5 w-3.5" aria-hidden="true" />
          Go to…
        </Button>
        <Button
          variant="sidebar"
          size="sm"
          className="w-full justify-start border border-white/10 px-3"
          onClick={onOpenSearch}
          aria-keyshortcuts="Control+Shift+F Meta+Shift+F"
          title={`Search manuscript (${modShortcut("Shift+F")})`}
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          Search manuscript
        </Button>
        <Button
          variant="sidebar"
          size="sm"
          className="w-full justify-start border border-white/10 px-3"
          onClick={onOpenHistory}
        >
          <History className="h-3.5 w-3.5" aria-hidden="true" />
          History & snapshots
        </Button>
        <Button
          variant="sidebar"
          size="sm"
          className="w-full justify-start border border-white/10 px-3"
          onClick={onOpenShortcuts}
          aria-keyshortcuts="?"
          title="Keyboard shortcuts (?)"
        >
          <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
          Keyboard shortcuts
        </Button>
        <p className="flex items-center gap-2 px-1 pt-1 text-meta uppercase tracking-[0.16em] text-cream/60">
          <HardDrive className="h-3 w-3" aria-hidden="true" />
          Local project
        </p>
      </div>
    </aside>
  );
}

function SidebarDocument({
  document,
  selected,
  onSelect,
  onArchive,
  onMove,
  moving,
  canMoveUp,
  canMoveDown,
  nested = false,
}: {
  document: DocumentSummary;
  selected: boolean;
  onSelect: (documentId: string) => void;
  onArchive: (document: DocumentSummary) => void;
  onMove: (documentId: string, direction: "up" | "down") => void;
  moving: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  nested?: boolean;
}) {
  return (
    <div
      className={cn(
        "group flex items-center gap-0.5",
        selected ? "bg-white/[0.055]" : "hover:bg-white/[0.03]",
      )}
    >
      <button
        type="button"
        data-active={selected}
        aria-current={selected ? "page" : undefined}
        onClick={() => onSelect(document.id)}
        className={cn(
          "sidebar-doc flex min-w-0 flex-1 items-center gap-2 py-[0.45rem] pr-1 text-left text-[0.82rem]",
          nested ? "pl-10" : "pl-6",
          selected ? "text-cream" : "text-cream/55 hover:text-cream/85",
        )}
      >
        {nested ? (
          <CornerDownRight className="h-3 w-3 shrink-0 text-cream/60" aria-hidden="true" />
        ) : null}
        <span className="min-w-0 flex-1 truncate">{document.title}</span>
        {document.wordCount > 0 ? (
          <span className="shrink-0 font-mono text-micro text-cream/60">
            {formatNumber(document.wordCount)}
          </span>
        ) : null}
      </button>
      <div className="flex shrink-0 items-center opacity-55 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        <button
          type="button"
          onClick={() => onMove(document.id, "up")}
          disabled={!canMoveUp || moving}
          aria-label={`Move ${document.title} up`}
          className="flex h-6 w-5 items-center justify-center text-cream/45 hover:text-cream disabled:opacity-25"
        >
          <ArrowUp className="h-3 w-3" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onMove(document.id, "down")}
          disabled={!canMoveDown || moving}
          aria-label={`Move ${document.title} down`}
          className="flex h-6 w-5 items-center justify-center text-cream/45 hover:text-cream disabled:opacity-25"
        >
          <ArrowDown className="h-3 w-3" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onArchive(document)}
          aria-label={`Archive ${document.title}`}
          className="flex h-6 w-5 items-center justify-center text-cream/45 hover:text-vermilion-soft"
        >
          <Archive className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

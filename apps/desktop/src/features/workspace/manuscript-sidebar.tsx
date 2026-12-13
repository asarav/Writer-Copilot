import { BookOpen, CornerDownRight, HardDrive, History, Plus } from "lucide-react";
import type { BookSummary, DocumentSummary } from "@writer-copilot/contracts";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";

interface ManuscriptSidebarProps {
  projectName: string;
  books: BookSummary[];
  documents: DocumentSummary[];
  selectedId: string | null;
  onSelect: (documentId: string) => void;
  onCreateChapter: () => void;
  creatingChapter: boolean;
  onOpenHistory: () => void;
}

export function ManuscriptSidebar({
  projectName,
  books,
  documents,
  selectedId,
  onSelect,
  onCreateChapter,
  creatingChapter,
  onOpenHistory,
}: ManuscriptSidebarProps) {
  return (
    <aside className="flex w-[16.5rem] shrink-0 flex-col bg-ink text-cream lg:w-[18rem]">
      <div className="border-b border-white/10 px-5 py-5">
        <BrandMark compact tone="cream" />
      </div>

      <div className="border-b border-white/[0.07] px-5 py-5">
        <p className="eyebrow text-[0.55rem] text-cream/60">Project</p>
        <h1 className="mt-2 truncate font-serif text-[1.35rem] leading-tight text-cream">
          {projectName}
        </h1>
      </div>

      <div className="flex items-center justify-between px-5 pb-2 pt-5">
        <p className="eyebrow text-[0.55rem] text-cream/60">Manuscript</p>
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
                  <span className="truncate text-[0.62rem] font-medium uppercase tracking-[0.16em] text-cream/60">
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
                    {roots.map((document) => (
                      <li key={document.id}>
                        <SidebarDocument
                          document={document}
                          selected={document.id === selectedId}
                          onSelect={onSelect}
                        />
                        {bookDocuments
                          .filter((child) => child.parentId === document.id)
                          .map((child) => (
                            <SidebarDocument
                              key={child.id}
                              document={child}
                              selected={child.id === selectedId}
                              onSelect={onSelect}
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
      </nav>

      <div className="border-t border-white/10 p-4">
        <Button
          variant="sidebar"
          size="sm"
          className="w-full justify-start border border-white/10 px-3"
          onClick={onOpenHistory}
        >
          <History className="h-3.5 w-3.5" aria-hidden="true" />
          History & snapshots
        </Button>
        <p className="mt-3 flex items-center gap-2 px-1 text-[0.6rem] uppercase tracking-[0.16em] text-cream/60">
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
  nested = false,
}: {
  document: DocumentSummary;
  selected: boolean;
  onSelect: (documentId: string) => void;
  nested?: boolean;
}) {
  return (
    <button
      type="button"
      data-active={selected}
      aria-current={selected ? "page" : undefined}
      onClick={() => onSelect(document.id)}
      className={cn(
        "sidebar-doc flex w-full items-center gap-2 py-[0.45rem] pr-3 text-left text-[0.82rem]",
        nested ? "pl-10" : "pl-6",
        selected
          ? "bg-white/[0.055] text-cream"
          : "text-cream/55 hover:bg-white/[0.03] hover:text-cream/85",
      )}
    >
      {nested ? (
        <CornerDownRight className="h-3 w-3 shrink-0 text-cream/60" aria-hidden="true" />
      ) : null}
      <span className="min-w-0 flex-1 truncate">{document.title}</span>
      {document.wordCount > 0 ? (
        <span className="shrink-0 font-mono text-[0.55rem] text-cream/60">
          {formatNumber(document.wordCount)}
        </span>
      ) : null}
    </button>
  );
}

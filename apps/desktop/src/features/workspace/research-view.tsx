import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Copy, Loader2, Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import type {
  DocumentSummary,
  ResearchNote,
  ResearchSource,
  ResearchSourceType,
  WorldRuleCertainty,
} from "@coauthor/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDate, formatNumber } from "@/lib/format";
import { useSlashShortcut } from "@/lib/keyboard";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/features/workspace/scene-event-shared";
import { ResearchNoteDialog } from "@/features/workspace/research-note-dialog";
import { ResearchSourceDialog } from "@/features/workspace/research-source-dialog";
import {
  formatCitation,
  formatResearchNoteText,
  RESEARCH_SOURCE_TYPES,
  RESEARCH_SOURCE_TYPE_LABELS,
  RESEARCH_TARGET_KIND_LABELS,
} from "@/features/workspace/research-model";
import { TermsDialog } from "@/features/workspace/start-here-card";
import {
  WORLD_RULE_CERTAINTIES,
  WORLD_RULE_CERTAINTY_LABELS,
} from "@/features/workspace/world-rules-model";
import { RESEARCH_SECTIONS, type ResearchSection } from "@/features/workspace/workspace-navigation";

const selectClass =
  "h-9 border border-rule bg-paper-raised px-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion";

export function ResearchView({
  documents,
  section: controlledSection,
  onSectionChange,
  onOpenChapter,
  onOpenEntity,
  onOpenScene,
  onOpenEvent,
}: {
  documents: DocumentSummary[];
  section?: ResearchSection;
  onSectionChange?: (section: ResearchSection) => void;
  onOpenChapter: (documentId: string) => void;
  onOpenEntity: (entityId: string | null) => void;
  onOpenScene: (sceneId: string | null, documentId: string | null) => void;
  onOpenEvent: (eventId: string | null) => void;
}) {
  const queryClient = useQueryClient();
  const [internalSection, setInternalSection] = useState<ResearchSection>("notes");
  const section = controlledSection ?? internalSection;
  const setSection = onSectionChange ?? setInternalSection;
  const [search, setSearch] = useState("");
  const [certaintyFilter, setCertaintyFilter] = useState<"all" | WorldRuleCertainty>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | ResearchSourceType>("all");
  const [noteDialog, setNoteDialog] = useState<{ note?: ResearchNote } | null>(null);
  const [sourceDialog, setSourceDialog] = useState<{ source?: ResearchSource } | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<{
    kind: "note" | "source";
    id: string;
    title: string;
  } | null>(null);
  const [notice, setNotice] = useState("");
  const [termsOpen, setTermsOpen] = useState(false);
  const sourceJumpIdRef = useRef<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  useSlashShortcut(true, () => searchRef.current);

  const notesQuery = useQuery({
    queryKey: queryKeys.researchNotes,
    queryFn: () => command("list_research_notes"),
    staleTime: 0,
  });
  const sourcesQuery = useQuery({
    queryKey: queryKeys.researchSources,
    queryFn: () => command("list_research_sources"),
    staleTime: 0,
  });
  const notes = useMemo(() => notesQuery.data ?? [], [notesQuery.data]);
  const sources = useMemo(() => sourcesQuery.data ?? [], [sourcesQuery.data]);

  useEffect(() => {
    if (section !== "sources") return;
    const sourceId = sourceJumpIdRef.current;
    if (!sourceId) return;
    if (!sources.some((source) => source.id === sourceId)) return;
    const target = document.getElementById(`research-source-${sourceId}`);
    if (!target) return;
    if (typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ block: "nearest" });
    }
    target.focus();
    sourceJumpIdRef.current = null;
  }, [section, sources]);

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.researchNotes }),
      queryClient.invalidateQueries({ queryKey: queryKeys.researchSources }),
    ]);
  };

  const archiveNote = useMutation({
    mutationFn: (noteId: string) => command("archive_research_note", { noteId }),
    onSuccess: async () => {
      setArchiveTarget(null);
      await refresh();
      setNotice("Research note archived.");
    },
    onError: (error) =>
      toast.error("Could not archive the research note.", { description: errorMessage(error) }),
  });
  const archiveSource = useMutation({
    mutationFn: (sourceId: string) => command("archive_research_source", { sourceId }),
    onSuccess: async () => {
      setArchiveTarget(null);
      await refresh();
      setNotice("Research source archived.");
    },
    onError: (error) =>
      toast.error("Could not archive the research source.", { description: errorMessage(error) }),
  });

  const query = search.trim().toLowerCase();
  const filteredNotes = notes.filter((note) => {
    if (certaintyFilter !== "all" && note.certainty !== certaintyFilter) return false;
    if (!query) return true;
    return [
      note.title,
      note.question,
      note.finding,
      note.intendedUse,
      note.uncertainty,
      ...note.sources.map((source) => `${source.title} ${source.author} ${source.locator}`),
      ...note.links.map((link) => link.title),
    ]
      .join(" ")
      .toLowerCase()
      .includes(query);
  });
  const filteredSources = sources.filter((source) => {
    if (certaintyFilter !== "all" && source.certainty !== certaintyFilter) return false;
    if (typeFilter !== "all" && source.sourceType !== typeFilter) return false;
    if (!query) return true;
    return [
      source.title,
      source.author,
      source.publisher,
      source.url,
      source.locator,
      source.summary,
      source.qualityNote,
    ]
      .join(" ")
      .toLowerCase()
      .includes(query);
  });
  const clearFilters = () => {
    setSearch("");
    setCertaintyFilter("all");
    setTypeFilter("all");
  };
  const openLinkedSource = (sourceId: string) => {
    setSection("sources");
    setSearch("");
    setCertaintyFilter("all");
    setTypeFilter("all");
    setNotice("");
    sourceJumpIdRef.current = sourceId;
  };

  const copy = async (text: string, success: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(success);
    } catch (error) {
      toast.error("Could not copy to the clipboard.", { description: errorMessage(error) });
    }
  };

  const loading = section === "notes" ? notesQuery.isPending : sourcesQuery.isPending;
  const loadError = section === "notes" ? notesQuery.isError : sourcesQuery.isError;
  const visibleCount = section === "notes" ? filteredNotes.length : filteredSources.length;
  const totalCount = section === "notes" ? notes.length : sources.length;

  return (
    <div
      role="tabpanel"
      id="project-panel-research"
      aria-labelledby="project-tab-research"
      className="p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h2 className="font-serif text-[1.6rem] leading-tight text-ink">Research</h2>
          <p className="mt-1 text-sm leading-relaxed text-ink-soft">
            Keep author-entered research notes and sources with provenance. Everything stays on this
            computer; URLs are citation text only and are never fetched or opened.
          </p>
        </div>
        <div
          role="group"
          aria-label="Research sections"
          className="inline-flex shrink-0 border border-rule bg-paper-raised/60 p-0.5"
        >
          {RESEARCH_SECTIONS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={section === value}
              onClick={() => setSection(value)}
              className={cn(
                "border px-3 py-1.5 font-mono text-micro uppercase tracking-[0.1em] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion",
                section === value
                  ? "border-ink bg-ink text-paper"
                  : "border-transparent text-ink-soft hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-2">
        <label className="min-w-[12rem] flex-1 text-meta text-ink-soft">
          Search {section === "notes" ? "research notes" : "sources"}
          <span className="relative mt-1 block">
            <Search
              className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint"
              aria-hidden="true"
            />
            <input
              ref={searchRef}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={
                section === "notes"
                  ? "Title, finding, source, or linked record"
                  : "Title, author, publisher, or summary"
              }
              className="h-9 w-full border border-rule bg-paper-raised pl-7 pr-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion"
            />
          </span>
        </label>
        <label className="text-meta text-ink-soft">
          Certainty
          <select
            aria-label="Filter by certainty"
            value={certaintyFilter}
            onChange={(event) =>
              setCertaintyFilter(event.target.value as "all" | WorldRuleCertainty)
            }
            className={`mt-1 block ${selectClass}`}
          >
            <option value="all">All certainties</option>
            {WORLD_RULE_CERTAINTIES.map((value) => (
              <option key={value} value={value}>
                {WORLD_RULE_CERTAINTY_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
        {section === "sources" ? (
          <label className="text-meta text-ink-soft">
            Type
            <select
              aria-label="Filter by source type"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value as "all" | ResearchSourceType)}
              className={`mt-1 block ${selectClass}`}
            >
              <option value="all">All types</option>
              {RESEARCH_SOURCE_TYPES.map((value) => (
                <option key={value} value={value}>
                  {RESEARCH_SOURCE_TYPE_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => (section === "notes" ? setNoteDialog({}) : setSourceDialog({}))}
        >
          <Plus className="h-3 w-3" aria-hidden="true" />
          {section === "notes" ? "Add research note" : "Add source"}
        </Button>
      </div>

      <p role="status" aria-live="polite" className="mt-2 min-h-5 text-meta text-ink-soft">
        {notice}
      </p>

      {loading ? (
        <div className="mt-3 flex items-center gap-2 text-sm text-ink-soft">
          <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
          Reading {section === "notes" ? "research notes" : "sources"}…
        </div>
      ) : loadError ? (
        <p className="mt-3 border border-vermilion/40 bg-vermilion/5 p-3 text-sm text-ink">
          Could not read {section === "notes" ? "research notes" : "sources"}.{" "}
          {errorMessage(section === "notes" ? notesQuery.error : sourcesQuery.error)}
        </p>
      ) : totalCount === 0 ? (
        <div className="mt-4 border border-dashed border-rule p-6 text-center">
          <p className="font-serif text-lg text-ink">
            {section === "notes" ? "No research notes yet." : "No sources yet."}
          </p>
          <p className="mx-auto mt-1 max-w-xl text-sm leading-relaxed text-ink-soft">
            {section === "notes"
              ? "Capture a question, finding, and the sources behind it. Notes stay offline and never edit the manuscript or canon."
              : "Record a book, article, archive, or interview yourself. A URL is stored as citation text only; the app never fetches or opens it."}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => (section === "notes" ? setNoteDialog({}) : setSourceDialog({}))}
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              {section === "notes" ? "Add research note" : "Add source"}
            </Button>
            <Button type="button" size="sm" variant="quiet" onClick={() => setTermsOpen(true)}>
              Terms
            </Button>
          </div>
        </div>
      ) : visibleCount === 0 ? (
        <div className="mt-4 border border-dashed border-rule p-6 text-center">
          <p className="text-sm text-ink">
            No {section === "notes" ? "research notes" : "sources"} match these filters.
          </p>
          <Button type="button" size="sm" variant="outline" className="mt-3" onClick={clearFilters}>
            Clear filters
          </Button>
        </div>
      ) : section === "notes" ? (
        <ul className="mt-4 space-y-3" aria-label="Research notes">
          {filteredNotes.map((note) => (
            <li
              key={note.id}
              aria-label={`Research note: ${note.title}`}
              className="border border-rule bg-paper-raised/40 p-4"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="border border-rule px-2 py-0.5 font-sans text-meta text-ink-soft">
                  Certainty: {WORLD_RULE_CERTAINTY_LABELS[note.certainty]}
                </span>
                <span className="border border-rule px-2 py-0.5 font-sans text-meta text-ink-soft">
                  {formatNumber(note.sources.length)} source
                  {note.sources.length === 1 ? "" : "s"}
                </span>
                <span className="text-meta text-ink-faint">
                  Updated {formatDate(note.updatedAt)}
                </span>
              </div>
              <h3 className="mt-2 font-serif text-[1.25rem] leading-tight text-ink">
                {note.title}
              </h3>
              {note.question ? (
                <p className="mt-1 text-sm text-ink-soft">
                  <span className="font-medium text-ink">Question:</span> {note.question}
                </p>
              ) : null}
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                {note.finding}
              </p>
              {note.intendedUse ? (
                <p className="mt-1 text-meta text-ink-soft">
                  <span className="font-medium text-ink">Intended use:</span> {note.intendedUse}
                </p>
              ) : null}
              {note.uncertainty ? (
                <p className="mt-1 text-meta text-ink-soft">
                  <span className="font-medium text-ink">Uncertainty:</span> {note.uncertainty}
                </p>
              ) : null}

              {note.sources.length > 0 ? (
                <ul className="mt-3 space-y-1" aria-label="Linked sources">
                  {note.sources.map((source) => (
                    <li
                      key={source.sourceId}
                      className="flex flex-wrap items-center gap-1 text-meta text-ink-soft"
                    >
                      {source.archived ? (
                        <span className="font-medium text-ink">{source.title} (archived)</span>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="quiet"
                          onClick={() => openLinkedSource(source.sourceId)}
                        >
                          Show source: {source.title}
                        </Button>
                      )}
                      <span>
                        · locator {source.linkLocator || "—"}
                        {source.excerpt ? ` · “${source.excerpt}”` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}

              {note.links.length > 0 ? (
                <ul className="mt-2 flex flex-wrap items-center gap-1" aria-label="Linked records">
                  {note.links.map((link) => (
                    <li key={`${link.kind}:${link.id}`}>
                      {link.archived ? (
                        <span className="inline-block border border-rule px-2 py-0.5 text-meta text-ink-faint">
                          {RESEARCH_TARGET_KIND_LABELS[link.kind]} · {link.title} (archived)
                        </span>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="quiet"
                          onClick={() => {
                            if (link.kind === "document") onOpenChapter(link.id);
                            else if (link.kind === "entity") onOpenEntity(link.id);
                            else if (link.kind === "scene") onOpenScene(link.id, null);
                            else onOpenEvent(link.id);
                          }}
                        >
                          Open {RESEARCH_TARGET_KIND_LABELS[link.kind].toLowerCase()}: {link.title}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : null}

              <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-rule/70 pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="quiet"
                  onClick={() => setNoteDialog({ note })}
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  Edit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="quiet"
                  onClick={() => setArchiveTarget({ kind: "note", id: note.id, title: note.title })}
                >
                  <Archive className="h-3 w-3" aria-hidden="true" />
                  Archive
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="quiet"
                  onClick={() => void copy(formatResearchNoteText(note), "Research note copied.")}
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  Copy note
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="mt-4 space-y-3" aria-label="Research sources">
          {filteredSources.map((source) => (
            <li
              key={source.id}
              id={`research-source-${source.id}`}
              tabIndex={-1}
              aria-label={`Research source: ${source.title}`}
              className="border border-rule bg-paper-raised/40 p-4 focus:outline-2 focus:outline-offset-2 focus:outline-vermilion"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="border border-rule-strong px-2 py-0.5 font-sans text-meta text-ink">
                  {RESEARCH_SOURCE_TYPE_LABELS[source.sourceType]}
                </span>
                <span className="border border-rule px-2 py-0.5 font-sans text-meta text-ink-soft">
                  {WORLD_RULE_CERTAINTY_LABELS[source.certainty]}
                </span>
                <span className="border border-rule px-2 py-0.5 font-sans text-meta text-ink-soft">
                  {formatNumber(source.linkedNoteCount)} linked note
                  {source.linkedNoteCount === 1 ? "" : "s"}
                </span>
                <span className="text-meta text-ink-faint">
                  Updated {formatDate(source.updatedAt)}
                </span>
              </div>
              <h3 className="mt-2 font-serif text-[1.25rem] leading-tight text-ink">
                {source.title}
              </h3>
              <p className="mt-1 text-meta text-ink-soft">
                {[source.author, source.publisher].filter(Boolean).join(" · ") ||
                  "No author or publisher recorded"}
              </p>
              {source.summary ? (
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">
                  {source.summary}
                </p>
              ) : null}
              <dl className="mt-2 grid gap-x-4 gap-y-1 text-meta text-ink-soft sm:grid-cols-2">
                {source.publishedLabel ? (
                  <div>
                    <dt className="inline font-medium text-ink">Published: </dt>
                    <dd className="inline">{source.publishedLabel}</dd>
                  </div>
                ) : null}
                {source.accessedLabel ? (
                  <div>
                    <dt className="inline font-medium text-ink">Accessed: </dt>
                    <dd className="inline">{source.accessedLabel}</dd>
                  </div>
                ) : null}
                {source.locator ? (
                  <div>
                    <dt className="inline font-medium text-ink">Locator: </dt>
                    <dd className="inline">{source.locator}</dd>
                  </div>
                ) : null}
                {source.url ? (
                  <div className="sm:col-span-2">
                    <dt className="inline font-medium text-ink">URL (citation text only): </dt>
                    <dd className="inline break-all">{source.url}</dd>
                  </div>
                ) : null}
                {source.qualityNote ? (
                  <div className="sm:col-span-2">
                    <dt className="inline font-medium text-ink">Quality note: </dt>
                    <dd className="inline">{source.qualityNote}</dd>
                  </div>
                ) : null}
              </dl>
              <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-rule/70 pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="quiet"
                  onClick={() => setSourceDialog({ source })}
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  Edit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="quiet"
                  onClick={() =>
                    setArchiveTarget({ kind: "source", id: source.id, title: source.title })
                  }
                >
                  <Archive className="h-3 w-3" aria-hidden="true" />
                  Archive
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="quiet"
                  onClick={() => void copy(formatCitation(source), "Source citation copied.")}
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  Copy citation
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {noteDialog ? (
        <ResearchNoteDialog
          documents={documents}
          sources={sources}
          note={noteDialog.note}
          onClose={() => setNoteDialog(null)}
          onSaved={refresh}
        />
      ) : null}
      {sourceDialog ? (
        <ResearchSourceDialog
          source={sourceDialog.source}
          onClose={() => setSourceDialog(null)}
          onSaved={refresh}
        />
      ) : null}
      <ConfirmDialog
        open={archiveTarget !== null}
        onOpenChange={(open) => !open && setArchiveTarget(null)}
        title={archiveTarget?.kind === "source" ? "Archive this source?" : "Archive this note?"}
        description={
          archiveTarget
            ? `“${archiveTarget.title}” will leave the Research workspace. Existing links keep their history; nothing is permanently deleted.`
            : ""
        }
        actionLabel="Archive"
        busy={archiveNote.isPending || archiveSource.isPending}
        onConfirm={() => {
          if (!archiveTarget) return;
          if (archiveTarget.kind === "note") archiveNote.mutate(archiveTarget.id);
          else archiveSource.mutate(archiveTarget.id);
        }}
      />
      <TermsDialog open={termsOpen} onOpenChange={setTermsOpen} />
    </div>
  );
}

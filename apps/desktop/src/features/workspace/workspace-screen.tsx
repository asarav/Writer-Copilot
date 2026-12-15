import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  Clapperboard,
  Download,
  History,
  Loader2,
  Search,
  ShieldCheck,
  TriangleAlert,
  Upload,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import type {
  DocumentContent,
  DocumentSummary,
  EntityMention,
  SearchGroup,
  SearchResultItem,
  WorkspaceSnapshot,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber } from "@/lib/format";
import { Button } from "@/components/ui/button";
import type { EditorActions, EditorSelectionRequest } from "@/features/workspace/editor-pane";
import type { View as ProjectView } from "@/features/workspace/project-dialog";
import type { View as ScenesView } from "@/features/workspace/scenes-and-events-drawer";
import { ManuscriptSidebar } from "@/features/workspace/manuscript-sidebar";
import { SearchPanel } from "@/features/workspace/search-panel";
import {
  SearchHistoricalDialog,
  type HistoricalSourceRequest,
} from "@/features/workspace/search-historical-dialog";
import type { SearchSelectOutcome } from "@/features/workspace/search-model";
import { ImportDialog } from "@/features/workspace/import-dialog";
import { ExportDialog } from "@/features/workspace/export-dialog";
import { ArchiveDocumentDialog } from "@/features/workspace/archive-document-dialog";

const EditorPane = lazy(() =>
  import("@/features/workspace/editor-pane").then((module) => ({ default: module.EditorPane })),
);
const HistoryDrawer = lazy(() =>
  import("@/features/workspace/history-drawer").then((module) => ({
    default: module.HistoryDrawer,
  })),
);
const ScenesAndEventsDrawer = lazy(() =>
  import("@/features/workspace/scenes-and-events-drawer").then((module) => ({
    default: module.ScenesAndEventsDrawer,
  })),
);
const ProjectDialog = lazy(() =>
  import("@/features/workspace/project-dialog").then((module) => ({
    default: module.ProjectDialog,
  })),
);
const EntitiesDrawer = lazy(() =>
  import("@/features/workspace/entities-drawer").then((module) => ({
    default: module.EntitiesDrawer,
  })),
);

const CHAPTER_NUMBERS = [
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
];

const EMPTY_DOCUMENTS: WorkspaceSnapshot["documents"] = [];
const EMPTY_ARCHIVED: WorkspaceSnapshot["archivedDocuments"] = [];

interface FindRequest {
  query: string;
  token: number;
  blockId?: string;
}

export function WorkspaceScreen() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [projectOpen, setProjectOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [historicalSource, setHistoricalSource] = useState<HistoricalSourceRequest | null>(null);
  const [entitiesOpen, setEntitiesOpen] = useState(false);
  const [scenesOpen, setScenesOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<DocumentSummary | null>(null);
  const [findRequest, setFindRequest] = useState<FindRequest | null>(null);
  const [selectionRequest, setSelectionRequest] = useState<EditorSelectionRequest | null>(null);
  const [projectView, setProjectView] = useState<ProjectView>("project");
  const [scenesView, setScenesView] = useState<ScenesView>("scenes");
  const [switching, setSwitching] = useState(false);
  const editorActions = useRef<EditorActions | null>(null);

  const workspace = useQuery({
    queryKey: queryKeys.workspace,
    queryFn: () => command("get_workspace"),
  });

  const workspaceData = workspace.data;
  const documents = workspaceData?.documents ?? EMPTY_DOCUMENTS;
  const archivedDocuments = workspaceData?.archivedDocuments ?? EMPTY_ARCHIVED;
  const storageKey = workspaceData
    ? `writer-copilot:last-document:${workspaceData.project.id}`
    : null;
  const storedId = storageKey ? localStorage.getItem(storageKey) : null;
  const rememberedId =
    storedId && documents.some((document) => document.id === storedId)
      ? storedId
      : (documents[0]?.id ?? null);
  const activeId =
    selectedId && documents.some((document) => document.id === selectedId)
      ? selectedId
      : rememberedId;

  useEffect(() => {
    if (!storageKey || !activeId) return;
    localStorage.setItem(storageKey, activeId);
  }, [storageKey, activeId]);

  const documentQuery = useQuery({
    queryKey: queryKeys.document(activeId ?? "none"),
    queryFn: () => command("load_document", { documentId: activeId ?? "" }),
    enabled: Boolean(activeId),
    staleTime: Infinity,
    gcTime: 30 * 60_000,
  });

  const activeDocument = documentQuery.data;
  const selectedSummary = documents.find((document) => document.id === activeId);
  const bookTitle =
    workspaceData?.books.find((book) => book.id === selectedSummary?.bookId)?.title ?? "Manuscript";

  const reloadDocument = useCallback(async () => {
    if (!activeId) return;
    await queryClient.fetchQuery({
      queryKey: queryKeys.document(activeId),
      queryFn: () => command("load_document", { documentId: activeId }),
      staleTime: 0,
    });
    setReloadToken((value) => value + 1);
  }, [queryClient, activeId]);

  const createChapter = useMutation({
    mutationFn: async (): Promise<{ id: string; title: string }> => {
      await editorActions.current?.commit("switch");
      const snapshot: WorkspaceSnapshot | undefined = workspaceData;
      if (!snapshot) throw new Error("The project is still loading.");
      let bookId = snapshot.books[0]?.id;
      if (!bookId) {
        const book = await command("create_book", {
          input: { title: "Book One" },
        });
        bookId = book.id;
      }
      const chapterCount = snapshot.documents.filter(
        (document) => document.kind === "chapter",
      ).length;
      const ordinal = CHAPTER_NUMBERS[chapterCount] ?? String(chapterCount + 1);
      return command("create_document", {
        input: {
          bookId,
          parentId: null,
          kind: "chapter",
          title: `Chapter ${ordinal}`,
        },
      });
    },
    onSuccess: async (chapter) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.workspace });
      setSelectedId(chapter.id);
      toast.success(`${chapter.title} added.`);
    },
    onError: (error) => {
      toast.error("Could not add a chapter.", { description: errorMessage(error) });
    },
  });

  const archive = useMutation({
    mutationFn: async (document: DocumentSummary) => {
      if (document.id === activeId) {
        await editorActions.current?.commit("switch");
      }
      await command("archive_document", { documentId: document.id });
      return document;
    },
    onSuccess: async (document) => {
      setArchiveTarget(null);
      if (document.id === activeId) setSelectedId(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.workspace });
      toast.success(`“${document.title}” archived.`, {
        description: "Its revisions stay on disk. Restore it from the sidebar.",
      });
    },
    onError: (error) => {
      toast.error("Could not archive this chapter.", { description: errorMessage(error) });
    },
  });

  const restore = useMutation({
    mutationFn: (documentId: string) => command("restore_document", { documentId }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.workspace });
      toast.success("Chapter restored.");
    },
    onError: (error) => {
      toast.error("Could not restore this chapter.", { description: errorMessage(error) });
    },
  });

  const reorder = useMutation({
    mutationFn: (input: { documentId: string; direction: "up" | "down" }) =>
      command("reorder_document", { input }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.workspace });
    },
    onError: (error) => {
      toast.error("Could not move this chapter.", { description: errorMessage(error) });
    },
  });

  const closeProject = useMutation({
    mutationFn: async () => {
      await editorActions.current?.commit("close");
      await command("close_project");
    },
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: queryKeys.workspace });
      queryClient.removeQueries({ queryKey: ["document"] });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.currentProject }),
        queryClient.invalidateQueries({ queryKey: queryKeys.recentProjects }),
      ]);
      toast("Project closed.", { description: "Everything is saved in its folder." });
    },
    onError: (error) => {
      toast.error("Could not close the project.", { description: errorMessage(error) });
    },
  });

  const handleSelect = async (documentId: string) => {
    if (documentId === activeId || switching) return;
    setSwitching(true);
    try {
      await editorActions.current?.commit("switch");
      setFindRequest(null);
      setSelectionRequest(null);
      setSelectedId(documentId);
    } catch {
      // commit() already surfaced the failure; stay in the current chapter.
    } finally {
      setSwitching(false);
    }
  };

  const clearFindRequest = useCallback(() => setFindRequest(null), []);

  const handleSearchSelect = async (
    group: SearchGroup,
    item: SearchResultItem,
  ): Promise<SearchSelectOutcome> => {
    if (
      item.kind !== "manuscript" ||
      item.blockIndex === null ||
      item.charStart === null ||
      item.charEnd === null ||
      !item.surface
    ) {
      return { type: "stay", error: "This result does not point to a manuscript passage yet." };
    }
    if (!documents.some((document) => document.id === group.documentId)) {
      return {
        type: "stay",
        error: "That chapter is no longer active. Run the search again.",
      };
    }
    const sourceBase = {
      documentId: group.documentId,
      documentTitle: group.documentTitle,
      bookTitle: group.bookTitle,
      revisionId: group.revisionId,
      revisionNumber: group.revisionNumber,
      item,
    };
    if (!group.isCurrentRevision) {
      return {
        type: "close",
        onClosed: () =>
          setHistoricalSource({
            ...sourceBase,
            currentRevisionNumber: group.currentRevisionNumber,
            staleNotice: false,
          }),
      };
    }

    try {
      await editorActions.current?.commit("switch", { silent: true });
    } catch (error) {
      return { type: "stay", error: errorMessage(error) };
    }

    let content: DocumentContent;
    try {
      content = await command("load_document", { documentId: group.documentId });
    } catch (error) {
      return { type: "stay", error: `Could not open that chapter: ${errorMessage(error)}` };
    }
    queryClient.setQueryData(queryKeys.document(content.documentId), content);
    setSelectedId(content.documentId);
    setFindRequest(null);
    setSelectionRequest(null);

    if (content.revisionId !== group.revisionId) {
      return {
        type: "close",
        onClosed: () =>
          setHistoricalSource({
            ...sourceBase,
            currentRevisionNumber: content.revisionNumber,
            staleNotice: true,
          }),
      };
    }

    const blockIndex = item.blockIndex;
    setSelectionRequest({
      documentId: group.documentId,
      revisionId: group.revisionId,
      blockIndex,
      charStart: item.charStart,
      charEnd: item.charEnd,
      surface: item.surface,
      token: Date.now(),
    });
    const title = group.documentTitle;
    return {
      type: "close",
      onClosed: () => {
        toast("Source opened.", {
          description: `${title}, block ${blockIndex + 1}.`,
          action: {
            label: "Back to search",
            onClick: () => setSearchOpen(true),
          },
        });
      },
    };
  };

  const handleEntitySource = (documentId: string, blockIndex: number, excerpt: string) => {
    void (async () => {
      try {
        if (documentId !== activeId) {
          await editorActions.current?.commit("switch");
        }
        setSelectedId(documentId);
        const query = excerpt.split("\n")[0]?.slice(0, 60) || excerpt.slice(0, 60);
        setFindRequest({ query, token: Date.now(), blockId: `block-${blockIndex}` });
        setEntitiesOpen(false);
      } catch {
        // commit() has already shown the failure.
      }
    })();
  };

  const handleScenesSource = (
    documentId: string,
    blockIndex: number,
    excerpt: string,
    revisionId?: string,
    charStart?: number | null,
    charEnd?: number | null,
    surface?: string | null,
  ) => {
    const returnView = scenesView;
    void (async () => {
      try {
        if (documentId !== activeId) {
          await editorActions.current?.commit("switch");
        }
        if (revisionId && charStart != null && charEnd != null && surface) {
          const content = await command("load_document", { documentId });
          if (content.revisionId !== revisionId) {
            toast.error("The chapter changed since this source was found.", {
              description: "Scan the project again to refresh its records.",
            });
            return;
          }
          queryClient.setQueryData(queryKeys.document(content.documentId), content);
          setSelectedId(content.documentId);
          setFindRequest(null);
          setSelectionRequest({
            documentId,
            revisionId: content.revisionId,
            blockIndex,
            charStart,
            charEnd,
            surface,
            token: Date.now(),
          });
        } else {
          setSelectedId(documentId);
          const query = excerpt.split("\n")[0]?.slice(0, 60) || excerpt.slice(0, 60);
          setFindRequest({ query, token: Date.now(), blockId: `block-${blockIndex}` });
        }
        setScenesOpen(false);
        const title = documents.find((document) => document.id === documentId)?.title;
        toast("Source opened.", {
          description: title ? `${title}, block ${blockIndex}.` : undefined,
          action: {
            label:
              returnView === "proposals"
                ? "Back to proposals"
                : returnView === "events"
                  ? "Back to events"
                  : returnView === "dialogue"
                    ? "Back to dialogue"
                    : "Back to scenes",
            onClick: () => {
              setScenesOpen(true);
              setScenesView(returnView);
            },
          },
        });
      } catch (error) {
        toast.error("Could not open the source.", { description: errorMessage(error) });
      }
    })();
  };

  const handleReviewSource = (
    documentId: string,
    blockIndex: number,
    excerpt: string,
    revisionId?: string,
    charStart?: number | null,
    charEnd?: number | null,
    surface?: string | null,
  ) => {
    void (async () => {
      try {
        if (documentId !== activeId) {
          await editorActions.current?.commit("switch");
        }
        if (revisionId && charStart != null && charEnd != null && surface) {
          const content = await command("load_document", { documentId });
          if (content.revisionId !== revisionId) {
            toast.error("The chapter changed since this record was found.", {
              description: "Scan the project again to refresh its records.",
            });
            return;
          }
          queryClient.setQueryData(queryKeys.document(content.documentId), content);
          setSelectedId(content.documentId);
          setFindRequest(null);
          setProjectOpen(false);
          setSelectionRequest({
            documentId,
            revisionId: content.revisionId,
            blockIndex,
            charStart,
            charEnd,
            surface,
            token: Date.now(),
          });
        } else {
          setSelectedId(documentId);
          const query = excerpt.split("\n")[0]?.slice(0, 60) || excerpt.slice(0, 60);
          setFindRequest({ query, token: Date.now(), blockId: `block-${blockIndex}` });
          setProjectOpen(false);
        }
        const title = documents.find((document) => document.id === documentId)?.title;
        toast("Source opened.", {
          description: title ? `${title}, block ${blockIndex}.` : undefined,
          action: {
            label: "Back to review",
            onClick: () => {
              setProjectOpen(true);
              setProjectView("review");
            },
          },
        });
      } catch (error) {
        toast.error("Could not open the source.", { description: errorMessage(error) });
      }
    })();
  };

  const handleMentionSource = (mention: EntityMention) => {
    void (async () => {
      try {
        await editorActions.current?.commit("switch");
        const content = await command("load_document", { documentId: mention.documentId });
        if (content.revisionId !== mention.revisionId) {
          toast.error("The chapter changed since this mention was found.", {
            description: "Scan the project again to refresh its mentions.",
          });
          return;
        }
        queryClient.setQueryData(queryKeys.document(content.documentId), content);
        setSelectedId(content.documentId);
        setFindRequest(null);
        setProjectOpen(false);
        setSelectionRequest({
          documentId: mention.documentId,
          revisionId: mention.revisionId,
          blockIndex: mention.blockIndex,
          charStart: mention.charStart,
          charEnd: mention.charEnd,
          surface: mention.surface,
          token: Date.now(),
        });
        toast("Source opened.", {
          description: `${mention.documentTitle}, block ${mention.blockIndex + 1}.`,
          action: {
            label: "Back to mentions",
            onClick: () => {
              setProjectOpen(true);
              setProjectView("mentions");
            },
          },
        });
      } catch (error) {
        toast.error("Could not open the mention source.", {
          description: errorMessage(error),
        });
      }
    })();
  };

  const handleRestored = (content: DocumentContent) => {
    queryClient.setQueryData(queryKeys.document(content.documentId), content);
    setReloadToken((value) => value + 1);
  };

  if (workspace.isPending) {
    return (
      <div className="flex h-screen items-center justify-center bg-paper">
        <div className="flex items-center gap-3 text-ink-soft">
          <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
          <span className="font-serif text-lg">Opening the project…</span>
        </div>
      </div>
    );
  }

  if (workspace.isError || !workspace.data) {
    return (
      <div className="flex h-screen items-center justify-center bg-paper px-6">
        <div className="max-w-md border border-rule bg-paper-raised p-8 shadow-sheet">
          <TriangleAlert className="h-5 w-5 text-vermilion" aria-hidden="true" />
          <h1 className="mt-4 font-serif text-2xl">The project could not be opened.</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            {errorMessage(workspace.error)}
          </p>
          <div className="mt-6 flex gap-2">
            <Button onClick={() => void workspace.refetch()}>Try again</Button>
            <Button variant="ghost" onClick={() => closeProject.mutate()}>
              Close project
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const hasDocuments = documents.length > 0;

  return (
    <div className="flex h-screen overflow-hidden bg-paper text-ink">
      <ManuscriptSidebar
        projectName={workspace.data.project.name}
        books={workspace.data.books}
        documents={documents}
        archivedDocuments={archivedDocuments}
        selectedId={activeId}
        onSelect={(documentId) => void handleSelect(documentId)}
        onCreateChapter={() => createChapter.mutate()}
        creatingChapter={createChapter.isPending}
        onOpenHistory={() => setHistoryOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
        onArchive={setArchiveTarget}
        onRestore={(documentId) => restore.mutate(documentId)}
        restoringId={restore.isPending ? (restore.variables ?? null) : null}
        onMove={(documentId, direction) => reorder.mutate({ documentId, direction })}
        movingId={reorder.isPending ? (reorder.variables?.documentId ?? null) : null}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-13 shrink-0 items-center justify-between gap-4 border-b border-rule bg-paper-raised/80 px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="hidden max-w-[12rem] truncate whitespace-nowrap font-mono text-meta uppercase tracking-[0.16em] text-ink-faint lg:inline"
              title={workspace.data.project.name}
            >
              {workspace.data.project.name}
            </span>
            <span className="hidden h-3 w-px bg-rule sm:block" aria-hidden="true" />
            <span className="truncate font-serif text-[1.05rem] text-ink">
              {selectedSummary?.title ?? "No chapter open"}
            </span>
            {switching ? (
              <span className="flex items-center gap-1.5 text-meta uppercase tracking-wider text-ink-faint">
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                Committing
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSearchOpen(true)}
              aria-label="Search manuscript"
              title="Search manuscript"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden lg:inline">Search</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setScenesOpen(true)}
              aria-label="Open scenes and events"
              title="Open scenes and events"
            >
              <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Scenes</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setEntitiesOpen(true)}
              aria-label="Open story entities"
              title="Open story entities"
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden lg:inline">Entities</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setImportOpen(true)}
              aria-label="Import manuscript file"
              title="Import manuscript file"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden lg:inline">Import</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setExportOpen(true)}
              aria-label="Export project"
              title="Export project"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden lg:inline">Export</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setHistoryOpen(true)}
              disabled={!activeId}
              aria-label="Open history and snapshots"
              title="Open history and snapshots"
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">History</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setProjectOpen(true)}
              aria-label="Project health and settings"
              title="Project health and settings"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Project</span>
            </Button>
          </div>
        </header>

        {activeId ? (
          documentQuery.isPending ? (
            <div className="flex flex-1 items-center justify-center">
              <div className="flex items-center gap-3 text-ink-soft">
                <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
                <span className="font-serif text-lg">Turning to the page…</span>
              </div>
            </div>
          ) : documentQuery.isError || !activeDocument ? (
            <div className="flex flex-1 items-center justify-center px-6">
              <div className="max-w-md border border-rule bg-paper-raised p-8 shadow-sheet">
                <TriangleAlert className="h-5 w-5 text-vermilion" aria-hidden="true" />
                <h2 className="mt-4 font-serif text-2xl">This page could not be loaded.</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                  {errorMessage(documentQuery.error)}
                </p>
                <Button className="mt-5" onClick={() => void documentQuery.refetch()}>
                  Try again
                </Button>
              </div>
            </div>
          ) : (
            <Suspense fallback={<EditorFallback label="Preparing the editor…" />}>
              <EditorPane
                key={`${activeDocument.documentId}:${reloadToken}`}
                document={activeDocument}
                bookTitle={bookTitle}
                actionsRef={editorActions}
                onRequestReload={reloadDocument}
                findRequest={findRequest}
                onFindConsumed={clearFindRequest}
                selectionRequest={selectionRequest}
                onSelectionConsumed={() => setSelectionRequest(null)}
              />
            </Suspense>
          )
        ) : (
          <WorkspaceEmptyState
            onCreateChapter={() => createChapter.mutate()}
            creating={createChapter.isPending}
            hasDocuments={hasDocuments}
          />
        )}
      </div>

      {activeId ? (
        <Suspense fallback={null}>
          <HistoryDrawer
            open={historyOpen}
            onOpenChange={setHistoryOpen}
            documentId={activeId}
            documentTitle={activeDocument?.title ?? selectedSummary?.title ?? "Untitled chapter"}
            getCurrentContent={() =>
              editorActions.current?.getContent() ??
              activeDocument?.contentJson ??
              '{"type":"doc","content":[]}'
            }
            onBeforeMutation={async () => {
              await editorActions.current?.commit("manual");
            }}
            onRestored={handleRestored}
          />
        </Suspense>
      ) : null}

      <SearchPanel open={searchOpen} onOpenChange={setSearchOpen} onSelect={handleSearchSelect} />
      <SearchHistoricalDialog
        request={historicalSource}
        onClose={() => setHistoricalSource(null)}
        onBackToSearch={() => {
          setHistoricalSource(null);
          setSearchOpen(true);
        }}
      />
      <Suspense fallback={null}>
        <EntitiesDrawer
          open={entitiesOpen}
          onOpenChange={setEntitiesOpen}
          documents={documents}
          onOpenSource={handleEntitySource}
        />
      </Suspense>
      <Suspense fallback={null}>
        <ScenesAndEventsDrawer
          open={scenesOpen}
          onOpenChange={setScenesOpen}
          documents={documents}
          view={scenesView}
          onViewChange={setScenesView}
          onOpenSource={handleScenesSource}
        />
      </Suspense>
      <ImportDialog
        key={importOpen ? "import-open" : "import-closed"}
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={(documentId) => {
          setFindRequest(null);
          setSelectedId(documentId);
        }}
      />
      <ExportDialog
        key={exportOpen ? "export-open" : "export-closed"}
        open={exportOpen}
        onOpenChange={setExportOpen}
      />
      <ArchiveDocumentDialog
        document={archiveTarget}
        busy={archive.isPending}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => {
          if (archiveTarget) archive.mutate(archiveTarget);
        }}
      />

      <Suspense fallback={null}>
        <ProjectDialog
          open={projectOpen}
          onOpenChange={setProjectOpen}
          project={workspace.data.project}
          onCloseProject={() => closeProject.mutate()}
          closing={closeProject.isPending}
          documents={documents}
          onMentionSource={handleMentionSource}
          onReviewSource={handleReviewSource}
          view={projectView}
          onViewChange={setProjectView}
        />
      </Suspense>
    </div>
  );
}

function EditorFallback({ label }: { label: string }) {
  return (
    <div className="flex flex-1 items-center justify-center">
      <div className="flex items-center gap-3 text-ink-soft">
        <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
        <span className="font-serif text-lg">{label}</span>
      </div>
    </div>
  );
}

function WorkspaceEmptyState({
  onCreateChapter,
  creating,
  hasDocuments,
}: {
  onCreateChapter: () => void;
  creating: boolean;
  hasDocuments: boolean;
}) {
  return (
    <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-y-auto bg-[#ece4d5] px-6 py-12">
      <div className="w-full max-w-xl border border-rule/70 bg-paper-raised px-8 py-14 text-center shadow-sheet sm:px-14 sm:py-16">
        <svg viewBox="0 0 48 48" className="mx-auto h-10 w-10" role="img" aria-label="A blank page">
          <rect
            x="9"
            y="5"
            width="30"
            height="38"
            fill="none"
            stroke="var(--color-rule-strong)"
            strokeWidth="1"
          />
          <path d="M15 15h18M15 21h18M15 27h12" stroke="var(--color-rule)" strokeWidth="1" />
          <path
            d="M24 32.5 25.4 35l2.6.9-2.6.9L24 39l-1.4-2.2-2.6-.9 2.6-.9Z"
            fill="var(--color-vermilion)"
          />
        </svg>
        <p className="mt-6 eyebrow text-vermilion">
          {hasDocuments ? "No chapter selected" : "The first page"}
        </p>
        <h2 className="mt-3 font-serif text-[2.2rem] leading-tight tracking-[-0.015em] sm:text-[2.6rem]">
          A manuscript begins with a room and a sentence.
        </h2>
        <p className="mx-auto mt-4 max-w-sm text-sm leading-relaxed text-ink-soft">
          {hasDocuments
            ? "Choose a chapter from the manuscript, or begin a new one."
            : "This project is empty. Start a chapter — the desk will keep every version of it."}
        </p>
        <Button
          size="lg"
          variant="accent"
          className="mt-7"
          onClick={onCreateChapter}
          disabled={creating}
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          {creating ? "Preparing the page…" : "Begin Chapter One"}
        </Button>
        <p className="mt-6 font-mono text-meta uppercase tracking-[0.16em] text-ink-faint">
          {formatNumber(0)} words · local recovery on
        </p>
      </div>
    </div>
  );
}

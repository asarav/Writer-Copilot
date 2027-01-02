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
  CanonReviewNavigation,
  DocumentContent,
  DocumentSummary,
  EntityMention,
  SearchGroup,
  SearchResultItem,
  WorkspaceSnapshot,
} from "@coauthor/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber } from "@/lib/format";
import { isEditableTarget } from "@/lib/keyboard";
import { modShortcut } from "@/lib/shortcuts";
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
import { PublicationStudioDialog } from "@/features/workspace/publication-studio-dialog";
import { ArchiveDocumentDialog } from "@/features/workspace/archive-document-dialog";
import { KeyboardShortcutsDialog } from "@/features/workspace/keyboard-shortcuts-dialog";
import { GoToPalette, type GoToDestination } from "@/features/workspace/go-to-palette";
import { SplitChapterDialog } from "@/features/workspace/split-chapter-dialog";
import type { StoryMapSection } from "@/features/workspace/story-map-model";
import {
  NARRATIVE_SECTIONS,
  PROJECT_TABS,
  RESEARCH_SECTIONS,
  REVIEW_SECTIONS,
  VISUALS_SECTIONS,
  type ResearchSection,
  type ReviewSection,
  type VisualsSection,
} from "@/features/workspace/workspace-navigation";
import {
  findQueryForExcerpt,
  resolveSourceRevision,
  type SourceOpenHandler,
  type SourceTarget,
} from "@/features/workspace/source-target";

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

let requestToken = 0;
function nextRequestToken(): number {
  requestToken += 1;
  return requestToken;
}

interface FindRequest {
  query: string;
  token: number;
  blockId?: string;
}

interface OpenSourceOptions {
  target: SourceTarget;
  close: () => void;
  backLabel: string;
  onBack: () => void;
  description?: string;
  staleMessage: string;
  staleHelp?: string;
  errorTitle?: string;
  commitAlways?: boolean;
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
  const [entityFocusId, setEntityFocusId] = useState<string | null>(null);
  const [sceneFocusId, setSceneFocusId] = useState<string | null>(null);
  const [sceneFocusDocumentId, setSceneFocusDocumentId] = useState<string | null>(null);
  const [eventFocusId, setEventFocusId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [goToOpen, setGoToOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitSession, setSplitSession] = useState(0);
  const [archiveTarget, setArchiveTarget] = useState<DocumentSummary | null>(null);
  const [findRequest, setFindRequest] = useState<FindRequest | null>(null);
  const [selectionRequest, setSelectionRequest] = useState<EditorSelectionRequest | null>(null);
  const [projectView, setProjectView] = useState<ProjectView>("project");
  const [publicationStudioOpen, setPublicationStudioOpen] = useState(false);
  const [narrativeSection, setNarrativeSection] = useState<StoryMapSection>("graph");
  const [reviewSection, setReviewSection] = useState<ReviewSection>("queue");
  const [visualsSection, setVisualsSection] = useState<VisualsSection>("library");
  const [researchSection, setResearchSection] = useState<ResearchSection>("notes");
  const [scenesView, setScenesView] = useState<ScenesView>("scenes");
  const [switching, setSwitching] = useState(false);
  const editorActions = useRef<EditorActions | null>(null);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      const key = event.key.toLowerCase();
      if (event.shiftKey) {
        if (key === "f") {
          event.preventDefault();
          setSearchOpen(true);
        } else if (key === "e") {
          event.preventDefault();
          setEntitiesOpen(true);
        }
        return;
      }
      if (key === "k") {
        event.preventDefault();
        setGoToOpen(true);
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  useEffect(() => {
    const handleShortcutHelp = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key !== "?" || isEditableTarget(event.target)) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      event.preventDefault();
      setShortcutsOpen(true);
    };
    window.addEventListener("keydown", handleShortcutHelp);
    return () => window.removeEventListener("keydown", handleShortcutHelp);
  }, []);

  const workspace = useQuery({
    queryKey: queryKeys.workspace,
    queryFn: () => command("get_workspace"),
  });

  const workspaceData = workspace.data;
  const documents = workspaceData?.documents ?? EMPTY_DOCUMENTS;
  const archivedDocuments = workspaceData?.archivedDocuments ?? EMPTY_ARCHIVED;
  const storageKey = workspaceData ? `coauthor:last-document:${workspaceData.project.id}` : null;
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

  const handleBriefChapter = (documentId: string) => {
    setProjectOpen(false);
    void handleSelect(documentId);
  };

  const openSplitChapter = async () => {
    try {
      await editorActions.current?.commit("manual");
      setSplitSession((session) => session + 1);
      setSplitOpen(true);
    } catch {
      // commit() already showed the failure; keep the author in the editor.
    }
  };

  const handleChapterSplit = async (result: {
    sourceDocumentId: string;
    newDocumentId: string;
  }) => {
    if (result.sourceDocumentId === activeId) {
      await reloadDocument();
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
      token: nextRequestToken(),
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

  const handleEntitySource: SourceOpenHandler = (target) => {
    void openSource({
      target,
      close: () => setEntitiesOpen(false),
      backLabel: "Back to entities",
      onBack: () => setEntitiesOpen(true),
      description: sourceDescription(target),
      staleMessage: "The chapter changed since this evidence was saved.",
      staleHelp: "Edit the record to choose a current committed source.",
    });
  };

  const openSource = async ({
    target,
    close,
    backLabel,
    onBack,
    description,
    staleMessage,
    staleHelp = "Scan the project again to refresh its records.",
    errorTitle = "Could not open the source.",
    commitAlways = false,
  }: OpenSourceOptions) => {
    try {
      if (commitAlways || target.documentId !== activeId) {
        await editorActions.current?.commit("switch");
      }
      const { documentId, blockIndex, excerpt, charStart, charEnd, surface } = target;
      const wholeChapter = target.noSearch === true;
      const resolved = await resolveSourceRevision(target, () =>
        command("load_document", { documentId }),
      );
      if (resolved.stale) {
        toast.error(staleMessage, { description: staleHelp });
        return;
      }
      if (resolved.content) {
        const content = resolved.content;
        queryClient.setQueryData(queryKeys.document(content.documentId), content);
        setSelectedId(content.documentId);
        if (wholeChapter) {
          setFindRequest(null);
          setSelectionRequest(null);
        } else if (charStart != null && charEnd != null && surface) {
          setFindRequest(null);
          setSelectionRequest({
            documentId,
            revisionId: content.revisionId ?? "",
            blockIndex,
            charStart,
            charEnd,
            surface,
            token: nextRequestToken(),
          });
        } else {
          setSelectionRequest(null);
          setFindRequest({
            query: findQueryForExcerpt(excerpt),
            token: nextRequestToken(),
            blockId: `block-${blockIndex}`,
          });
        }
      } else {
        setSelectedId(documentId);
        setSelectionRequest(null);
        if (wholeChapter) {
          setFindRequest(null);
        } else {
          setFindRequest({
            query: findQueryForExcerpt(excerpt),
            token: nextRequestToken(),
            blockId: `block-${blockIndex}`,
          });
        }
      }
      close();
      toast("Source opened.", {
        description: wholeChapter ? sourceDescription(target) : description,
        action: { label: backLabel, onClick: onBack },
      });
    } catch (error) {
      toast.error(errorTitle, { description: errorMessage(error) });
    }
  };

  const sourceDescription = (target: SourceTarget) => {
    const title = documents.find((document) => document.id === target.documentId)?.title;
    if (!title) return undefined;
    return target.noSearch ? `${title}.` : `${title}, block ${target.blockIndex + 1}.`;
  };

  const handleScenesSource: SourceOpenHandler = (target) => {
    const returnView = scenesView;
    void openSource({
      target,
      close: () => setScenesOpen(false),
      backLabel:
        returnView === "proposals"
          ? "Back to proposals"
          : returnView === "events"
            ? "Back to events"
            : returnView === "dialogue"
              ? "Back to dialogue"
              : "Back to scenes",
      onBack: () => {
        setScenesOpen(true);
        setScenesView(returnView);
      },
      description: sourceDescription(target),
      staleMessage: "The chapter changed since this source was found.",
    });
  };

  const openProjectAt = (view: ProjectView, section?: StoryMapSection) => {
    setProjectOpen(true);
    setProjectView(view);
    if (section) setNarrativeSection(section);
  };

  const handleReviewSource: SourceOpenHandler = (target) => {
    void openSource({
      target,
      close: () => setProjectOpen(false),
      backLabel: "Back to review",
      onBack: () => openProjectAt("review"),
      description: sourceDescription(target),
      staleMessage: "The chapter changed since this record was found.",
    });
  };

  const handleRulesSource: SourceOpenHandler = (target) => {
    void openSource({
      target,
      close: () => setProjectOpen(false),
      backLabel: "Back to world rules",
      onBack: () => openProjectAt("rules"),
      description: sourceDescription(target),
      staleMessage: "The chapter changed since this evidence was saved.",
      staleHelp: "Edit the world rule to choose a current committed source.",
    });
  };

  const handleMeaningSource: SourceOpenHandler = (target) => {
    void openSource({
      target,
      close: () => setProjectOpen(false),
      backLabel: "Back to themes & tone",
      onBack: () => openProjectAt("meaning"),
      description: sourceDescription(target),
      staleMessage: "The chapter changed since this evidence was saved.",
      staleHelp: "Edit the meaning record to choose a current committed source.",
    });
  };

  const handleCanonSource: SourceOpenHandler = (target) => {
    void openSource({
      target,
      close: () => setProjectOpen(false),
      backLabel: "Back to canon",
      onBack: () => openProjectAt("review"),
      description: sourceDescription(target),
      staleMessage: "The chapter changed since this source was saved.",
      staleHelp: "Stale source jumps are disabled. Review the item again.",
    });
  };

  const handleRecordSelect = (record: import("@coauthor/contracts").RecordSearchResult) => {
    if (record.surface === "entities") {
      setProjectOpen(false);
      setSceneFocusId(null);
      setSceneFocusDocumentId(null);
      setEventFocusId(null);
      setEntityFocusId(record.kind === "entity" ? record.id : null);
      setEntitiesOpen(true);
      return;
    }
    if (record.surface === "scenes_events") {
      if (record.kind === "scene") handleStoryScene(record.id, null);
      else handleStoryEvent(record.id);
      return;
    }
    if (record.surface === "visuals") {
      setProjectOpen(true);
      setProjectView("visuals");
      setVisualsSection("library");
      return;
    }
    if (record.surface === "rules") {
      openProjectAt("rules");
      return;
    }
    if (record.surface === "meaning") {
      openProjectAt("meaning");
      return;
    }
    if (record.surface === "reveals") {
      openProjectAt("reveals");
      return;
    }
    if (record.surface === "map") {
      openProjectAt("narrative", "map");
      return;
    }
    openProjectAt("narrative", record.surface === "transitions" ? "structure" : "graph");
  };

  const handleCanonNavigate = (navigation: CanonReviewNavigation) => {
    if (navigation.surface === "entities") {
      setProjectOpen(false);
      setSceneFocusId(null);
      setSceneFocusDocumentId(null);
      setEventFocusId(null);
      setEntityFocusId(navigation.entityId ?? null);
      setEntitiesOpen(true);
      return;
    }
    if (navigation.surface === "scenes_events") {
      setProjectOpen(false);
      setEntityFocusId(null);
      if (navigation.eventId) {
        setScenesView("events");
        setEventFocusId(navigation.eventId);
        setSceneFocusId(null);
        setSceneFocusDocumentId(null);
      } else {
        setScenesView("scenes");
        setSceneFocusId(navigation.sceneId ?? null);
        setSceneFocusDocumentId(navigation.documentId ?? null);
        setEventFocusId(null);
      }
      setScenesOpen(true);
      return;
    }
    setProjectOpen(true);
    if (navigation.surface === "project_rules") setProjectView("rules");
    else if (navigation.surface === "project_meaning") setProjectView("meaning");
    else if (navigation.surface === "project_continuity") setProjectView("continuity");
    else setProjectView("review");
  };

  const handleStoryEntity = (entityId: string | null) => {
    setProjectOpen(false);
    setSceneFocusId(null);
    setSceneFocusDocumentId(null);
    setEventFocusId(null);
    setEntityFocusId(entityId);
    setEntitiesOpen(true);
  };

  const handleStoryScene = (sceneId: string | null, documentId: string | null) => {
    setProjectOpen(false);
    setEntityFocusId(null);
    if (sceneId) {
      setScenesView("scenes");
      setSceneFocusId(sceneId);
      setSceneFocusDocumentId(documentId);
      setEventFocusId(null);
    } else {
      setSceneFocusId(null);
      setSceneFocusDocumentId(null);
      setEventFocusId(null);
    }
    setScenesOpen(true);
  };

  const handleStoryEvent = (eventId: string | null) => {
    setProjectOpen(false);
    setEntityFocusId(null);
    setSceneFocusId(null);
    setSceneFocusDocumentId(null);
    if (eventId) {
      setScenesView("events");
      setEventFocusId(eventId);
    } else {
      setEventFocusId(null);
    }
    setScenesOpen(true);
  };

  const handleStoryMapSource: SourceOpenHandler = (target) => {
    const returnSection = narrativeSection;
    const sectionLabel =
      returnSection === "timeline"
        ? "timeline"
        : returnSection === "structure"
          ? "frames & timelines"
          : returnSection === "map"
            ? "map"
            : "story graph";
    void openSource({
      target,
      close: () => setProjectOpen(false),
      backLabel: `Back to ${sectionLabel}`,
      onBack: () => openProjectAt("narrative", returnSection),
      description: sourceDescription(target),
      staleMessage: "The chapter changed since this evidence was saved.",
      staleHelp: "Review the record and choose a current committed source.",
    });
  };

  const handleContinuitySource: SourceOpenHandler = (target) => {
    void openSource({
      target,
      close: () => setProjectOpen(false),
      backLabel: "Back to continuity",
      onBack: () => openProjectAt("continuity"),
      description: sourceDescription(target),
      staleMessage: "The chapter changed since this passage was found.",
      staleHelp: "Scan continuity again to refresh its findings.",
    });
  };

  const handleRevealSource: SourceOpenHandler = (target) => {
    void openSource({
      target,
      close: () => setProjectOpen(false),
      backLabel: "Back to reveals",
      onBack: () => openProjectAt("reveals"),
      description: sourceDescription(target),
      staleMessage: "The chapter changed since this reveal was saved.",
      staleHelp: "Edit the reveal to choose a current committed block.",
    });
  };

  const handleMentionSource = (mention: EntityMention) => {
    void openSource({
      target: {
        documentId: mention.documentId,
        blockIndex: mention.blockIndex,
        excerpt: mention.excerpt,
        revisionId: mention.revisionId,
        charStart: mention.charStart,
        charEnd: mention.charEnd,
        surface: mention.surface,
      },
      close: () => setProjectOpen(false),
      backLabel: "Back to mentions",
      onBack: () => openProjectAt("mentions"),
      description: `${mention.documentTitle}, block ${mention.blockIndex + 1}.`,
      staleMessage: "The chapter changed since this mention was found.",
      staleHelp: "Scan the project again to refresh its mentions.",
      errorTitle: "Could not open the mention source.",
      commitAlways: true,
    });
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

  const goToDestinations: GoToDestination[] = [
    ...documents.map((document) => ({
      id: `chapter-${document.id}`,
      group: "Chapters",
      label: document.title,
      hint: "Open chapter",
      keywords: ["chapter", "manuscript"],
      run: () => void handleSelect(document.id),
    })),
    {
      id: "action-new-chapter",
      group: "Actions",
      label: "New chapter",
      hint: "Create a chapter",
      keywords: ["add", "create", "chapter", "manuscript"],
      run: () => createChapter.mutate(),
    },
    ...(activeId
      ? [
          {
            id: "action-split-chapter",
            group: "Actions",
            label: "Split current chapter",
            hint: "Split at a block boundary",
            keywords: ["split", "chapter", "divide"],
            run: () => void openSplitChapter(),
          },
        ]
      : []),
    {
      id: "tool-search",
      group: "Tools",
      label: "Search manuscript",
      hint: modShortcut("Shift+F"),
      keywords: ["find", "search"],
      run: () => setSearchOpen(true),
    },
    {
      id: "tool-entities",
      group: "Tools",
      label: "Entities",
      hint: modShortcut("Shift+E"),
      keywords: ["characters", "places", "things", "story knowledge"],
      run: () => setEntitiesOpen(true),
    },
    {
      id: "tool-scenes",
      group: "Tools",
      label: "Scenes & events",
      hint: "Narrative record",
      keywords: ["scenes", "events", "dialogue", "proposals"],
      run: () => setScenesOpen(true),
    },
    {
      id: "tool-history",
      group: "Tools",
      label: "History & snapshots",
      keywords: ["revisions", "restore"],
      run: () => setHistoryOpen(true),
    },
    {
      id: "tool-import",
      group: "Tools",
      label: "Import manuscript",
      keywords: ["docx", "markdown", "text"],
      run: () => setImportOpen(true),
    },
    {
      id: "tool-export",
      group: "Tools",
      label: "Export project",
      keywords: ["docx", "markdown", "text", "manuscript"],
      run: () => setExportOpen(true),
    },
    {
      id: "tool-shortcuts",
      group: "Tools",
      label: "Keyboard shortcuts",
      hint: "?",
      keywords: ["keys", "help"],
      run: () => setShortcutsOpen(true),
    },
    ...PROJECT_TABS.map((tab) => ({
      id: `project-${tab.view}`,
      group: "Project desk",
      label: tab.label,
      hint: "Project desk view",
      keywords: ["project", "desk", tab.view],
      run: () => {
        setProjectOpen(true);
        setProjectView(tab.view);
      },
    })),
    ...REVIEW_SECTIONS.map((section) => ({
      id: `review-${section.value}`,
      group: "Review",
      label: section.label,
      hint: "Review section",
      keywords: ["review", "signals", "canon", section.value],
      run: () => {
        setProjectOpen(true);
        setProjectView("review");
        setReviewSection(section.value);
      },
    })),
    ...NARRATIVE_SECTIONS.map((section) => ({
      id: `narrative-${section.value}`,
      group: "Narrative structure",
      label: section.label,
      hint: "Narrative structure section",
      keywords: ["narrative", "story", "structure", section.value],
      run: () => openProjectAt("narrative", section.value),
    })),
    ...RESEARCH_SECTIONS.map((section) => ({
      id: `research-${section.value}`,
      group: "Research",
      label: section.label,
      hint: "Research section",
      keywords: ["research", "sources", "notes", section.value],
      run: () => {
        setProjectOpen(true);
        setProjectView("research");
        setResearchSection(section.value);
      },
    })),
    ...VISUALS_SECTIONS.map((section) => ({
      id: `visuals-${section.value}`,
      group: "Visuals",
      label: section.label,
      hint: "Visuals section",
      keywords: ["visuals", "images", "boards", section.value],
      run: () => {
        setProjectOpen(true);
        setProjectView("visuals");
        setVisualsSection(section.value);
      },
    })),
  ];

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
        onOpenGoTo={() => setGoToOpen(true)}
        onOpenHistory={() => setHistoryOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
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
              className="hidden max-w-[12rem] truncate whitespace-nowrap font-mono text-meta uppercase tracking-[0.16em] text-ink-faint min-[1800px]:inline"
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
              className="icon-tooltip"
              data-tooltip={`Search (${modShortcut("Shift+F")})`}
              onClick={() => setSearchOpen(true)}
              aria-label="Search manuscript"
              aria-keyshortcuts="Control+Shift+F Meta+Shift+F"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden min-[1500px]:inline">Search</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="icon-tooltip"
              data-tooltip="Scenes & events"
              onClick={() => setScenesOpen(true)}
              aria-label="Open Scenes & events"
            >
              <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden min-[1700px]:inline">Scenes &amp; events</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="icon-tooltip"
              data-tooltip={`Entities (${modShortcut("Shift+E")})`}
              onClick={() => setEntitiesOpen(true)}
              aria-label="Open Entities"
              aria-keyshortcuts="Control+Shift+E Meta+Shift+E"
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden min-[1500px]:inline">Entities</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="icon-tooltip"
              data-tooltip="Import manuscript"
              onClick={() => setImportOpen(true)}
              aria-label="Import manuscript file"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden min-[1500px]:inline">Import</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="icon-tooltip"
              data-tooltip="Export project"
              onClick={() => setExportOpen(true)}
              aria-label="Export project"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden min-[1500px]:inline">Export</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="icon-tooltip"
              data-tooltip="History & snapshots"
              data-label-from="md"
              onClick={() => setHistoryOpen(true)}
              disabled={!activeId}
              aria-label="Open history and snapshots"
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">History</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="icon-tooltip"
              data-tooltip="Project desk"
              data-label-from="md"
              onClick={() => setProjectOpen(true)}
              aria-label="Project desk"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Project desk</span>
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
          key={entityFocusId ? `entity-focus-${entityFocusId}` : "entities"}
          open={entitiesOpen}
          onOpenChange={(next) => {
            setEntitiesOpen(next);
            if (!next) setEntityFocusId(null);
          }}
          documents={documents}
          focusEntityId={entityFocusId}
          onOpenSource={handleEntitySource}
        />
      </Suspense>
      <Suspense fallback={null}>
        <ScenesAndEventsDrawer
          key={
            sceneFocusId || eventFocusId
              ? `scenes-focus-${sceneFocusId ?? eventFocusId}`
              : "scenes-events"
          }
          open={scenesOpen}
          onOpenChange={(next) => {
            setScenesOpen(next);
            if (!next) {
              setSceneFocusId(null);
              setSceneFocusDocumentId(null);
              setEventFocusId(null);
            }
          }}
          documents={documents}
          view={scenesView}
          onViewChange={setScenesView}
          focusSceneId={sceneFocusId}
          focusSceneDocumentId={sceneFocusDocumentId}
          focusEventId={eventFocusId}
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
        onOpenPublicationStudio={() => {
          setExportOpen(false);
          setPublicationStudioOpen(true);
        }}
      />
      <PublicationStudioDialog
        open={publicationStudioOpen}
        onOpenChange={setPublicationStudioOpen}
      />
      <KeyboardShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <GoToPalette
        open={goToOpen}
        onOpenChange={setGoToOpen}
        destinations={goToDestinations}
        recordSearch={(query) => command("search_records", { input: { query, limit: 20 } })}
        onRecordSelect={handleRecordSelect}
      />
      <ArchiveDocumentDialog
        document={archiveTarget}
        busy={archive.isPending}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => {
          if (archiveTarget) archive.mutate(archiveTarget);
        }}
      />
      <SplitChapterDialog
        key={splitSession}
        open={splitOpen}
        onOpenChange={setSplitOpen}
        documents={documents}
        initialDocumentId={activeId}
        onBeforeSplit={async () => {
          await editorActions.current?.commit("manual");
        }}
        onSplit={handleChapterSplit}
      />

      <Suspense fallback={null}>
        <ProjectDialog
          open={projectOpen}
          onOpenChange={setProjectOpen}
          onOpenPublicationStudio={() => setPublicationStudioOpen(true)}
          project={workspace.data.project}
          onCloseProject={() => closeProject.mutate()}
          closing={closeProject.isPending}
          documents={documents}
          activeDocumentId={activeId}
          onOpenChapter={handleBriefChapter}
          onOpenSplitChapter={() => void openSplitChapter()}
          onMentionSource={handleMentionSource}
          onReviewSource={handleReviewSource}
          onRulesSource={handleRulesSource}
          onMeaningSource={handleMeaningSource}
          onCanonSource={handleCanonSource}
          onCanonNavigate={handleCanonNavigate}
          onContinuitySource={handleContinuitySource}
          onRevealSource={handleRevealSource}
          onOpenStoryEntity={handleStoryEntity}
          onOpenStoryScene={handleStoryScene}
          onOpenStoryEvent={handleStoryEvent}
          onStoryMapSource={handleStoryMapSource}
          view={projectView}
          onViewChange={setProjectView}
          narrativeSection={narrativeSection}
          onNarrativeSectionChange={setNarrativeSection}
          reviewSection={reviewSection}
          onReviewSectionChange={setReviewSection}
          visualsSection={visualsSection}
          onVisualsSectionChange={setVisualsSection}
          researchSection={researchSection}
          onResearchSectionChange={setResearchSection}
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

import { invoke } from "@tauri-apps/api/core";
import type {
  AppInfo,
  BookSummary,
  CommitRevisionInput,
  CreateBookInput,
  CreateDocumentInput,
  CreateProjectInput,
  CreateSnapshotInput,
  DocumentContent,
  DocumentSummary,
  ExportProjectInput,
  ExportResult,
  ImportManuscriptInput,
  ImportPreview,
  ImportResult,
  ProjectHealth,
  ProjectSummary,
  RecentProject,
  RenameDocumentInput,
  ReorderDocumentInput,
  RevisionContent,
  RevisionSummary,
  SaveDraftInput,
  SaveDraftResult,
  SearchIndexStatus,
  SearchInput,
  SearchResult,
  SnapshotSummary,
  WorkspaceSnapshot,
} from "@writer-copilot/contracts";
import { toIpcError } from "@/lib/errors";
import { mockInvoke } from "@/lib/mock/mock-backend";

export const isDesktop = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

interface CommandMap {
  app_info: { args: undefined; result: AppInfo };
  default_project_parent: { args: undefined; result: string };
  list_recent_projects: { args: undefined; result: RecentProject[] };
  remove_recent_project: { args: { path: string }; result: null };
  create_project: { args: { input: CreateProjectInput }; result: ProjectSummary };
  open_project: { args: { path: string }; result: ProjectSummary };
  close_project: { args: undefined; result: null };
  current_project: { args: undefined; result: ProjectSummary | null };
  check_project_health: { args: undefined; result: ProjectHealth };
  get_workspace: { args: undefined; result: WorkspaceSnapshot };
  create_book: { args: { input: CreateBookInput }; result: BookSummary };
  create_document: { args: { input: CreateDocumentInput }; result: DocumentSummary };
  rename_document: { args: { input: RenameDocumentInput }; result: DocumentSummary };
  archive_document: { args: { documentId: string }; result: null };
  restore_document: { args: { documentId: string }; result: null };
  reorder_document: { args: { input: ReorderDocumentInput }; result: null };
  search_project: { args: { input: SearchInput }; result: SearchResult[] };
  rebuild_search_index: { args: undefined; result: SearchIndexStatus };
  preview_import: { args: { path: string }; result: ImportPreview };
  import_manuscript: { args: { input: ImportManuscriptInput }; result: ImportResult };
  export_project: { args: { input: ExportProjectInput }; result: ExportResult };
  load_document: { args: { documentId: string }; result: DocumentContent };
  save_draft: { args: { input: SaveDraftInput }; result: SaveDraftResult };
  discard_draft: { args: { documentId: string }; result: null };
  commit_revision: { args: { input: CommitRevisionInput }; result: RevisionSummary };
  list_revisions: { args: { documentId: string }; result: RevisionSummary[] };
  get_revision_content: { args: { revisionId: string }; result: RevisionContent };
  create_snapshot: { args: { input: CreateSnapshotInput }; result: SnapshotSummary };
  list_snapshots: { args: { documentId: string }; result: SnapshotSummary[] };
  restore_snapshot: { args: { snapshotId: string }; result: DocumentContent };
}

export async function command<K extends keyof CommandMap>(
  name: K,
  args?: CommandMap[K]["args"],
): Promise<CommandMap[K]["result"]> {
  try {
    if (isDesktop) {
      return await invoke<CommandMap[K]["result"]>(name, args);
    }
    return (await mockInvoke(name, args)) as CommandMap[K]["result"];
  } catch (error) {
    throw toIpcError(error);
  }
}

export const queryKeys = {
  currentProject: ["current-project"] as const,
  recentProjects: ["recent-projects"] as const,
  appInfo: ["app-info"] as const,
  workspace: ["workspace"] as const,
  document: (documentId: string) => ["document", documentId] as const,
  revisions: (documentId: string) => ["revisions", documentId] as const,
  snapshots: (documentId: string) => ["snapshots", documentId] as const,
  projectHealth: ["project-health"] as const,
  search: (query: string, bookId: string | null) => ["search", query, bookId] as const,
};

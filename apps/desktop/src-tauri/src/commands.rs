use std::sync::Arc;

use tauri::Manager;
use tauri::State;
use writer_core::application::ProjectService;
use writer_core::domain::error::CoreResult;
use writer_core::dto::{
    AppInfo, BookSummary, CommandError, CommandResult, CommitRevisionInput, CreateBookInput,
    CreateDocumentInput, CreateProjectInput, CreateSnapshotInput, DocumentContent, DocumentSummary,
    ExportProjectInput, ExportResult, ImportManuscriptInput, ImportPreview, ImportResult,
    ProjectHealth, ProjectSummary, RecentProject, RenameDocumentInput, ReorderDocumentInput,
    RevisionContent, RevisionSummary, SaveDraftInput, SaveDraftResult, SearchIndexStatus,
    SearchInput, SearchResult, SnapshotSummary, WorkspaceSnapshot,
};

async fn run<T, F>(service: State<'_, Arc<ProjectService>>, operation: F) -> CommandResult<T>
where
    T: Send + 'static,
    F: FnOnce(&ProjectService) -> CoreResult<T> + Send + 'static,
{
    let service = Arc::clone(service.inner());
    tauri::async_runtime::spawn_blocking(move || operation(&service).map_err(CommandError::from))
        .await
        .map_err(|error| {
            CommandError::new(
                "internal_error",
                format!("The background project task failed: {error}"),
            )
        })?
}

#[tauri::command]
pub fn app_info() -> AppInfo {
    AppInfo::current()
}

#[tauri::command]
pub fn default_project_parent(app: tauri::AppHandle) -> CommandResult<String> {
    let documents = app
        .path()
        .document_dir()
        .map_err(|error| CommandError::new("path_error", error.to_string()))?;
    Ok(documents.join("Writer Copilot").display().to_string())
}

#[tauri::command]
pub async fn list_recent_projects(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<Vec<RecentProject>> {
    run(service, |service| service.recent_projects()).await
}

#[tauri::command]
pub async fn remove_recent_project(
    service: State<'_, Arc<ProjectService>>,
    path: String,
) -> CommandResult<()> {
    run(service, move |service| service.remove_recent_project(&path)).await
}

#[tauri::command]
pub async fn create_project(
    service: State<'_, Arc<ProjectService>>,
    input: CreateProjectInput,
) -> CommandResult<ProjectSummary> {
    run(service, move |service| service.create_project(input)).await
}

#[tauri::command]
pub async fn open_project(
    service: State<'_, Arc<ProjectService>>,
    path: String,
) -> CommandResult<ProjectSummary> {
    run(service, move |service| service.open_project(&path)).await
}

#[tauri::command]
pub async fn close_project(service: State<'_, Arc<ProjectService>>) -> CommandResult<()> {
    run(service, |service| service.close_project()).await
}

#[tauri::command]
pub async fn current_project(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<Option<ProjectSummary>> {
    run(service, |service| service.current_project()).await
}

#[tauri::command]
pub async fn check_project_health(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<ProjectHealth> {
    run(service, |service| service.project_health()).await
}

#[tauri::command]
pub async fn get_workspace(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<WorkspaceSnapshot> {
    run(service, |service| {
        service.with_session(|session| session.workspace())
    })
    .await
}

#[tauri::command]
pub async fn create_book(
    service: State<'_, Arc<ProjectService>>,
    input: CreateBookInput,
) -> CommandResult<BookSummary> {
    run(service, move |service| {
        service.with_session(|session| session.create_book(input))
    })
    .await
}

#[tauri::command]
pub async fn create_document(
    service: State<'_, Arc<ProjectService>>,
    input: CreateDocumentInput,
) -> CommandResult<DocumentSummary> {
    run(service, move |service| {
        service.with_session(|session| session.create_document(input))
    })
    .await
}

#[tauri::command]
pub async fn rename_document(
    service: State<'_, Arc<ProjectService>>,
    input: RenameDocumentInput,
) -> CommandResult<DocumentSummary> {
    run(service, move |service| {
        service.with_session(|session| session.rename_document(input))
    })
    .await
}

#[tauri::command]
pub async fn archive_document(
    service: State<'_, Arc<ProjectService>>,
    document_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.archive_document(&document_id))
    })
    .await
}

#[tauri::command]
pub async fn restore_document(
    service: State<'_, Arc<ProjectService>>,
    document_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.restore_document(&document_id))
    })
    .await
}

#[tauri::command]
pub async fn reorder_document(
    service: State<'_, Arc<ProjectService>>,
    input: ReorderDocumentInput,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.reorder_document(input))
    })
    .await
}

#[tauri::command]
pub async fn search_project(
    service: State<'_, Arc<ProjectService>>,
    input: SearchInput,
) -> CommandResult<Vec<SearchResult>> {
    run(service, move |service| {
        service.with_session(|session| session.search(input))
    })
    .await
}

#[tauri::command]
pub async fn rebuild_search_index(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<SearchIndexStatus> {
    run(service, |service| {
        service.with_session(|session| session.rebuild_search_index())
    })
    .await
}

#[tauri::command]
pub async fn preview_import(
    service: State<'_, Arc<ProjectService>>,
    path: String,
) -> CommandResult<ImportPreview> {
    run(service, move |service| {
        service.with_session(|session| session.preview_import(&path))
    })
    .await
}

#[tauri::command]
pub async fn import_manuscript(
    service: State<'_, Arc<ProjectService>>,
    input: ImportManuscriptInput,
) -> CommandResult<ImportResult> {
    run(service, move |service| {
        service.with_session(|session| session.import_manuscript(input))
    })
    .await
}

#[tauri::command]
pub async fn export_project(
    service: State<'_, Arc<ProjectService>>,
    input: ExportProjectInput,
) -> CommandResult<ExportResult> {
    run(service, move |service| {
        service.with_session(|session| session.export_project(input))
    })
    .await
}

#[tauri::command]
pub async fn load_document(
    service: State<'_, Arc<ProjectService>>,
    document_id: String,
) -> CommandResult<DocumentContent> {
    run(service, move |service| {
        service.with_session(|session| session.load_document(&document_id))
    })
    .await
}

#[tauri::command]
pub async fn save_draft(
    service: State<'_, Arc<ProjectService>>,
    input: SaveDraftInput,
) -> CommandResult<SaveDraftResult> {
    run(service, move |service| {
        service.with_session(|session| session.save_draft(input))
    })
    .await
}

#[tauri::command]
pub async fn discard_draft(
    service: State<'_, Arc<ProjectService>>,
    document_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.discard_draft(&document_id))
    })
    .await
}

#[tauri::command]
pub async fn commit_revision(
    service: State<'_, Arc<ProjectService>>,
    input: CommitRevisionInput,
) -> CommandResult<RevisionSummary> {
    run(service, move |service| {
        service.with_session(|session| session.commit_revision(input))
    })
    .await
}

#[tauri::command]
pub async fn list_revisions(
    service: State<'_, Arc<ProjectService>>,
    document_id: String,
) -> CommandResult<Vec<RevisionSummary>> {
    run(service, move |service| {
        service.with_session(|session| session.list_revisions(&document_id))
    })
    .await
}

#[tauri::command]
pub async fn get_revision_content(
    service: State<'_, Arc<ProjectService>>,
    revision_id: String,
) -> CommandResult<RevisionContent> {
    run(service, move |service| {
        service.with_session(|session| session.get_revision_content(&revision_id))
    })
    .await
}

#[tauri::command]
pub async fn create_snapshot(
    service: State<'_, Arc<ProjectService>>,
    input: CreateSnapshotInput,
) -> CommandResult<SnapshotSummary> {
    run(service, move |service| {
        service.with_session(|session| session.create_snapshot(input))
    })
    .await
}

#[tauri::command]
pub async fn list_snapshots(
    service: State<'_, Arc<ProjectService>>,
    document_id: String,
) -> CommandResult<Vec<SnapshotSummary>> {
    run(service, move |service| {
        service.with_session(|session| session.list_snapshots(&document_id))
    })
    .await
}

#[tauri::command]
pub async fn restore_snapshot(
    service: State<'_, Arc<ProjectService>>,
    snapshot_id: String,
) -> CommandResult<DocumentContent> {
    run(service, move |service| {
        service.with_session(|session| session.restore_snapshot(&snapshot_id))
    })
    .await
}

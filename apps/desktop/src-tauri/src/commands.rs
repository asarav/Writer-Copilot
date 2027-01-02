use std::sync::Arc;
use std::sync::atomic::AtomicBool;

use crate::local_runs::LocalRunManager;
use coauthor_core::application::LocalRunFinish;
use coauthor_core::application::ProjectService;
use coauthor_core::domain::error::CoreResult;
use coauthor_core::dto::{
    AddEntityAliasInput, AddVisualBoardItemInput, AdvisoryNote, AdvisoryNoteList, AppInfo,
    BatchResolveContinuityFindingsInput, BatchResolveReviewItemsInput, BatchReviewResult,
    BookSummary, CanonReviewItemList, CanonReviewSummary, CharacterKnowledge, CharacterProfile,
    CharacterState, CommandError, CommandResult, CommitRevisionInput, CommittedBlocks,
    ContextPackage, ContextPackageInput, ContinuityFinding, ContinuityFindingList, CreateBookInput,
    CreateDocumentInput, CreateEntityInput, CreateEventInput, CreateFactInput,
    CreateNarrativeFrameInput, CreateNarrativeTimelineInput, CreateProjectInput,
    CreateRelationshipInput, CreateSceneInput, CreateSnapshotInput, CreateVisualBoardInput,
    CreateWorldProfileInput, DialogueAttribution, DialogueAttributionList, DocumentContent,
    DocumentSummary, DuplicateProjectInput, EditorialBrief, EditorialSignal, EditorialSignalList,
    EntityDetail, EntityFact, EntityFilter, EntityMention, EntityMentionList, EntityRelationship,
    EntityRelationships, EntitySummary, ExportProjectInput, ExportResult, ImportManuscriptInput,
    ImportPreview, ImportProjectArchiveInput, ImportResult, ImportVisualAssetInput,
    LinkCharacterKnowledgeEvidenceInput, LinkCharacterProfileEvidenceInput,
    LinkCharacterStateEvidenceInput, LinkEventEvidenceInput, LinkEventParticipantInput,
    LinkEventSceneInput, LinkEvidenceInput, LinkMeaningRecordEvidenceInput,
    LinkRelationshipEvidenceInput, LinkSceneParticipantInput, LinkSocialResponseEvidenceInput,
    LinkWorldProfileEvidenceInput, LinkWorldRuleEvidenceInput, LinkWorldTransitionEvidenceInput,
    ListCanonReviewItemsInput, ListContinuityFindingsInput, ListDialogueAttributionsInput,
    ListEditorialSignalsInput, ListEntityMentionsInput, ListSceneEventProposalsInput,
    LocalAssistantChunkEvent, LocalAssistantRunEvent, LocalAssistantRunList,
    LocalAssistantRunStatus, LocalAssistantSettings, LocalAssistantStarted,
    LocalAssistantSuggestion, LocalAssistantSuggestionList, LocalAssistantTemplateList,
    LocationMap, LocationMapPlacement, MeaningRecord, MoveVisualBoardItemInput, NarrativeEvent,
    NarrativeFrame, NarrativeStructure, NarrativeTimeline, ProjectArchiveExportResult,
    ProjectArchiveImportResult, ProjectArchivePreview, ProjectHealth,
    ProjectLocalAssistantPermission, ProjectStyleProfile, ProjectSummary, PublicationPreflight,
    PublicationSettings, ReaderReveal, RecentProject, RelocateProjectInput, RenameDocumentInput,
    RenameProjectInput, ReorderDocumentInput, ResearchNote, ResearchSource,
    ResolveContinuityFindingInput, ResolveDialogueAttributionInput, ResolveEditorialSignalInput,
    ResolveEntityMentionInput, ResolveEventProposalInput, ResolveSceneProposalInput,
    ReviewCharacterKnowledgeInput, ReviewEventInput, ReviewFactInput, ReviewMeaningRecordInput,
    ReviewQueueInput, ReviewQueueResponse, ReviewRelationshipInput, ReviewSceneInput,
    ReviewSocialResponseInput, ReviewVisualAssetPublicationInput, ReviewWorldProfileInput,
    ReviewWorldRuleInput, ReviewWorldTransitionInput, RevisionContent, RevisionSummary,
    SaveCharacterKnowledgeInput, SaveCharacterProfileInput, SaveCharacterStateInput,
    SaveDraftInput, SaveDraftResult, SaveLocationMapPlacementInput, SaveMeaningRecordInput,
    SavePublicationSettingsInput, SaveReaderRevealInput, SaveResearchNoteInput,
    SaveResearchSourceInput, SaveSocialResponseInput, SaveWorldRuleExceptionInput,
    SaveWorldRuleInput, SaveWorldRuleInterpretationInput, SaveWorldTransitionInput,
    ScanContinuityResult, ScanDialogueAttributionsResult, ScanEditorialSignalsResult,
    ScanEntityMentionsResult, ScanSceneEventProposalsResult, Scene, SceneEventProposal,
    SceneEventProposalList, SearchIndexStatus, SearchInput, SearchRecordsInput,
    SearchRecordsResult, SearchResponse, SetAdvisoryNoteStatusInput, SetVisualAssetLifecycleInput,
    SnapshotSummary, SocialResponse, SplitChapterInput, SplitChapterResult,
    StartLocalAssistantRunInput, StoryMap, UpdateEntityInput, UpdateEventInput, UpdateFactInput,
    UpdateNarrativeFrameInput, UpdateNarrativeTimelineInput, UpdateProjectStyleProfileInput,
    UpdateRelationshipInput, UpdateSceneInput, UpdateVisualAssetInput, UpdateVisualBoardInput,
    UpdateVisualBoardItemInput, UpdateWorldProfileInput, VisualAsset, VisualAssetContent,
    VisualBoard, WorkspaceSnapshot, WorldProfile, WorldRule, WorldRuleSuggestion, WorldTransition,
};
use coauthor_core::infrastructure::local_runtime::{LocalStreamOutcome, stream_local_draft};
use tauri::{Emitter, Manager, State};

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
    Ok(documents.join("Coauthor").display().to_string())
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
) -> CommandResult<SearchResponse> {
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
pub async fn export_project_archive(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<ProjectArchiveExportResult> {
    run(service, |service| {
        service.with_session(|session| session.export_project_archive())
    })
    .await
}

#[tauri::command]
pub async fn inspect_project_archive(
    service: State<'_, Arc<ProjectService>>,
    path: String,
) -> CommandResult<ProjectArchivePreview> {
    run(service, move |service| {
        service.inspect_project_archive(&path)
    })
    .await
}

#[tauri::command]
pub async fn import_project_archive(
    service: State<'_, Arc<ProjectService>>,
    input: ImportProjectArchiveInput,
) -> CommandResult<ProjectArchiveImportResult> {
    run(service, move |service| {
        service.import_project_archive(input)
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

#[tauri::command]
pub async fn list_entities(
    service: State<'_, Arc<ProjectService>>,
    filter: EntityFilter,
) -> CommandResult<Vec<EntitySummary>> {
    run(service, move |service| {
        service.with_session(|session| session.list_entities(filter))
    })
    .await
}

#[tauri::command]
pub async fn get_entity(
    service: State<'_, Arc<ProjectService>>,
    entity_id: String,
) -> CommandResult<EntityDetail> {
    run(service, move |service| {
        service.with_session(|session| session.get_entity(&entity_id))
    })
    .await
}

#[tauri::command]
pub async fn create_entity(
    service: State<'_, Arc<ProjectService>>,
    input: CreateEntityInput,
) -> CommandResult<EntitySummary> {
    run(service, move |service| {
        service.with_session(|session| session.create_entity(input))
    })
    .await
}

#[tauri::command]
pub async fn update_entity(
    service: State<'_, Arc<ProjectService>>,
    input: UpdateEntityInput,
) -> CommandResult<EntitySummary> {
    run(service, move |service| {
        service.with_session(|session| session.update_entity(input))
    })
    .await
}

#[tauri::command]
pub async fn archive_entity(
    service: State<'_, Arc<ProjectService>>,
    entity_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.archive_entity(&entity_id))
    })
    .await
}

#[tauri::command]
pub async fn add_entity_alias(
    service: State<'_, Arc<ProjectService>>,
    input: AddEntityAliasInput,
) -> CommandResult<coauthor_core::dto::EntityAlias> {
    run(service, move |service| {
        service.with_session(|session| session.add_entity_alias(input))
    })
    .await
}

#[tauri::command]
pub async fn remove_entity_alias(
    service: State<'_, Arc<ProjectService>>,
    alias_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.remove_entity_alias(&alias_id))
    })
    .await
}

#[tauri::command]
pub async fn create_fact(
    service: State<'_, Arc<ProjectService>>,
    input: CreateFactInput,
) -> CommandResult<EntityFact> {
    run(service, move |service| {
        service.with_session(|session| session.create_fact(input))
    })
    .await
}

#[tauri::command]
pub async fn update_fact(
    service: State<'_, Arc<ProjectService>>,
    input: UpdateFactInput,
) -> CommandResult<EntityFact> {
    run(service, move |service| {
        service.with_session(|session| session.update_fact(input))
    })
    .await
}

#[tauri::command]
pub async fn review_fact(
    service: State<'_, Arc<ProjectService>>,
    input: ReviewFactInput,
) -> CommandResult<EntityFact> {
    run(service, move |service| {
        service.with_session(|session| session.review_fact(input))
    })
    .await
}

#[tauri::command]
pub async fn link_fact_evidence(
    service: State<'_, Arc<ProjectService>>,
    input: LinkEvidenceInput,
) -> CommandResult<EntityFact> {
    run(service, move |service| {
        service.with_session(|session| session.link_evidence(input))
    })
    .await
}

#[tauri::command]
pub async fn unlink_fact_evidence(
    service: State<'_, Arc<ProjectService>>,
    fact_id: String,
    evidence_id: String,
) -> CommandResult<EntityFact> {
    run(service, move |service| {
        service.with_session(|session| session.unlink_evidence(&fact_id, &evidence_id))
    })
    .await
}

#[tauri::command]
pub async fn list_committed_blocks(
    service: State<'_, Arc<ProjectService>>,
    document_id: String,
    revision_id: Option<String>,
) -> CommandResult<CommittedBlocks> {
    run(service, move |service| {
        service
            .with_session(|session| session.committed_blocks(&document_id, revision_id.as_deref()))
    })
    .await
}

#[tauri::command]
pub async fn get_narrative_structure(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<NarrativeStructure> {
    run(service, |service| {
        service.with_session(|session| session.get_narrative_structure())
    })
    .await
}

#[tauri::command]
pub async fn get_story_map(service: State<'_, Arc<ProjectService>>) -> CommandResult<StoryMap> {
    run(service, |service| {
        service.with_session(|session| session.get_story_map())
    })
    .await
}

#[tauri::command]
pub async fn get_location_map(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<LocationMap> {
    run(service, |service| {
        service.with_session(|session| session.get_location_map())
    })
    .await
}

#[tauri::command]
pub async fn save_location_map_placement(
    service: State<'_, Arc<ProjectService>>,
    input: SaveLocationMapPlacementInput,
) -> CommandResult<LocationMapPlacement> {
    run(service, move |service| {
        service.with_session(|session| session.save_location_map_placement(input))
    })
    .await
}

#[tauri::command]
pub async fn clear_location_map_placement(
    service: State<'_, Arc<ProjectService>>,
    entity_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.clear_location_map_placement(&entity_id))
    })
    .await
}

#[tauri::command]
pub async fn create_narrative_frame(
    service: State<'_, Arc<ProjectService>>,
    input: CreateNarrativeFrameInput,
) -> CommandResult<NarrativeFrame> {
    run(service, move |service| {
        service.with_session(|session| session.create_narrative_frame(input))
    })
    .await
}

#[tauri::command]
pub async fn update_narrative_frame(
    service: State<'_, Arc<ProjectService>>,
    input: UpdateNarrativeFrameInput,
) -> CommandResult<NarrativeFrame> {
    run(service, move |service| {
        service.with_session(|session| session.update_narrative_frame(input))
    })
    .await
}

#[tauri::command]
pub async fn set_default_narrative_frame(
    service: State<'_, Arc<ProjectService>>,
    frame_id: String,
) -> CommandResult<NarrativeFrame> {
    run(service, move |service| {
        service.with_session(|session| session.set_default_narrative_frame(&frame_id))
    })
    .await
}

#[tauri::command]
pub async fn archive_narrative_frame(
    service: State<'_, Arc<ProjectService>>,
    frame_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.archive_narrative_frame(&frame_id))
    })
    .await
}

#[tauri::command]
pub async fn create_narrative_timeline(
    service: State<'_, Arc<ProjectService>>,
    input: CreateNarrativeTimelineInput,
) -> CommandResult<NarrativeTimeline> {
    run(service, move |service| {
        service.with_session(|session| session.create_narrative_timeline(input))
    })
    .await
}

#[tauri::command]
pub async fn update_narrative_timeline(
    service: State<'_, Arc<ProjectService>>,
    input: UpdateNarrativeTimelineInput,
) -> CommandResult<NarrativeTimeline> {
    run(service, move |service| {
        service.with_session(|session| session.update_narrative_timeline(input))
    })
    .await
}

#[tauri::command]
pub async fn archive_narrative_timeline(
    service: State<'_, Arc<ProjectService>>,
    timeline_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.archive_narrative_timeline(&timeline_id))
    })
    .await
}

#[tauri::command]
pub async fn list_entity_relationships(
    service: State<'_, Arc<ProjectService>>,
    entity_id: String,
) -> CommandResult<EntityRelationships> {
    run(service, move |service| {
        service.with_session(|session| session.list_entity_relationships(&entity_id))
    })
    .await
}

#[tauri::command]
pub async fn create_relationship(
    service: State<'_, Arc<ProjectService>>,
    input: CreateRelationshipInput,
) -> CommandResult<EntityRelationship> {
    run(service, move |service| {
        service.with_session(|session| session.create_relationship(input))
    })
    .await
}

#[tauri::command]
pub async fn update_relationship(
    service: State<'_, Arc<ProjectService>>,
    input: UpdateRelationshipInput,
) -> CommandResult<EntityRelationship> {
    run(service, move |service| {
        service.with_session(|session| session.update_relationship(input))
    })
    .await
}

#[tauri::command]
pub async fn review_relationship(
    service: State<'_, Arc<ProjectService>>,
    input: ReviewRelationshipInput,
) -> CommandResult<EntityRelationship> {
    run(service, move |service| {
        service.with_session(|session| session.review_relationship(input))
    })
    .await
}

#[tauri::command]
pub async fn archive_relationship(
    service: State<'_, Arc<ProjectService>>,
    relationship_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.archive_relationship(&relationship_id))
    })
    .await
}

#[tauri::command]
pub async fn link_relationship_evidence(
    service: State<'_, Arc<ProjectService>>,
    input: LinkRelationshipEvidenceInput,
) -> CommandResult<EntityRelationship> {
    run(service, move |service| {
        service.with_session(|session| session.link_relationship_evidence(input))
    })
    .await
}

#[tauri::command]
pub async fn unlink_relationship_evidence(
    service: State<'_, Arc<ProjectService>>,
    relationship_id: String,
    evidence_id: String,
) -> CommandResult<EntityRelationship> {
    run(service, move |service| {
        service.with_session(|session| {
            session.unlink_relationship_evidence(&relationship_id, &evidence_id)
        })
    })
    .await
}

#[tauri::command]
pub async fn list_archived_projects(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<Vec<RecentProject>> {
    run(service, |service| service.archived_projects()).await
}

#[tauri::command]
pub async fn archive_project(
    service: State<'_, Arc<ProjectService>>,
    path: String,
) -> CommandResult<()> {
    run(service, move |service| service.archive_project(&path)).await
}

#[tauri::command]
pub async fn restore_project(
    service: State<'_, Arc<ProjectService>>,
    path: String,
) -> CommandResult<()> {
    run(service, move |service| service.restore_project(&path)).await
}

#[tauri::command]
pub async fn rename_project(
    service: State<'_, Arc<ProjectService>>,
    input: RenameProjectInput,
) -> CommandResult<ProjectSummary> {
    run(service, move |service| service.rename_project(input)).await
}

#[tauri::command]
pub async fn duplicate_project(
    service: State<'_, Arc<ProjectService>>,
    input: DuplicateProjectInput,
) -> CommandResult<ProjectSummary> {
    run(service, move |service| service.duplicate_project(input)).await
}

#[tauri::command]
pub async fn relocate_project(
    service: State<'_, Arc<ProjectService>>,
    input: RelocateProjectInput,
) -> CommandResult<ProjectSummary> {
    run(service, move |service| service.relocate_project(input)).await
}

#[tauri::command]
pub async fn split_chapter(
    service: State<'_, Arc<ProjectService>>,
    input: SplitChapterInput,
) -> CommandResult<SplitChapterResult> {
    run(service, move |service| {
        service.with_session(|session| session.split_chapter(input))
    })
    .await
}

#[tauri::command]
pub async fn batch_resolve_review_items(
    service: State<'_, Arc<ProjectService>>,
    input: BatchResolveReviewItemsInput,
) -> CommandResult<BatchReviewResult> {
    run(service, move |service| {
        service.with_session(|session| session.batch_resolve_review_items(input))
    })
    .await
}

#[tauri::command]
pub async fn batch_resolve_continuity_findings(
    service: State<'_, Arc<ProjectService>>,
    input: BatchResolveContinuityFindingsInput,
) -> CommandResult<BatchReviewResult> {
    run(service, move |service| {
        service.with_session(|session| session.batch_resolve_continuity_findings(input))
    })
    .await
}

#[tauri::command]
pub async fn search_records(
    service: State<'_, Arc<ProjectService>>,
    input: SearchRecordsInput,
) -> CommandResult<SearchRecordsResult> {
    run(service, move |service| {
        service.with_session(|session| session.search_records(input))
    })
    .await
}

#[tauri::command]
pub async fn get_editorial_brief(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<EditorialBrief> {
    run(service, |service| {
        service.with_session(|session| session.get_editorial_brief())
    })
    .await
}

#[tauri::command]
pub async fn get_context_package(
    service: State<'_, Arc<ProjectService>>,
    input: ContextPackageInput,
) -> CommandResult<ContextPackage> {
    run(service, move |service| {
        service.with_session(|session| session.get_context_package(input))
    })
    .await
}

#[tauri::command]
pub async fn scan_editorial_signals(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<ScanEditorialSignalsResult> {
    run(service, |service| {
        service.with_session(|session| session.scan_editorial_signals())
    })
    .await
}

#[tauri::command]
pub async fn list_editorial_signals(
    service: State<'_, Arc<ProjectService>>,
    input: ListEditorialSignalsInput,
) -> CommandResult<EditorialSignalList> {
    run(service, move |service| {
        service.with_session(|session| session.list_editorial_signals(input))
    })
    .await
}

#[tauri::command]
pub async fn resolve_editorial_signal(
    service: State<'_, Arc<ProjectService>>,
    input: ResolveEditorialSignalInput,
) -> CommandResult<EditorialSignal> {
    run(service, move |service| {
        service.with_session(|session| session.resolve_editorial_signal(input))
    })
    .await
}

#[tauri::command]
pub async fn get_project_style_profile(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<Option<ProjectStyleProfile>> {
    run(service, |service| {
        service.with_session(|session| session.get_project_style_profile())
    })
    .await
}

#[tauri::command]
pub async fn update_project_style_profile(
    service: State<'_, Arc<ProjectService>>,
    input: UpdateProjectStyleProfileInput,
) -> CommandResult<ProjectStyleProfile> {
    run(service, move |service| {
        service.with_session(|session| session.update_project_style_profile(input))
    })
    .await
}

#[tauri::command]
pub async fn scan_entity_mentions(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<ScanEntityMentionsResult> {
    run(service, |service| {
        service.with_session(|session| session.scan_entity_mentions())
    })
    .await
}

#[tauri::command]
pub async fn list_entity_mentions(
    service: State<'_, Arc<ProjectService>>,
    input: ListEntityMentionsInput,
) -> CommandResult<EntityMentionList> {
    run(service, move |service| {
        service.with_session(|session| session.list_entity_mentions(input))
    })
    .await
}

#[tauri::command]
pub async fn resolve_entity_mention(
    service: State<'_, Arc<ProjectService>>,
    input: ResolveEntityMentionInput,
) -> CommandResult<EntityMention> {
    run(service, move |service| {
        service.with_session(|session| session.resolve_entity_mention(input))
    })
    .await
}

#[tauri::command]
pub async fn scan_scene_event_proposals(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<ScanSceneEventProposalsResult> {
    run(service, |service| {
        service.with_session(|session| session.scan_scene_event_proposals())
    })
    .await
}

#[tauri::command]
pub async fn list_scene_event_proposals(
    service: State<'_, Arc<ProjectService>>,
    input: ListSceneEventProposalsInput,
) -> CommandResult<SceneEventProposalList> {
    run(service, move |service| {
        service.with_session(|session| session.list_scene_event_proposals(input))
    })
    .await
}

#[tauri::command]
pub async fn resolve_scene_proposal(
    service: State<'_, Arc<ProjectService>>,
    input: ResolveSceneProposalInput,
) -> CommandResult<SceneEventProposal> {
    run(service, move |service| {
        service.with_session(|session| session.resolve_scene_proposal(input))
    })
    .await
}

#[tauri::command]
pub async fn resolve_event_proposal(
    service: State<'_, Arc<ProjectService>>,
    input: ResolveEventProposalInput,
) -> CommandResult<SceneEventProposal> {
    run(service, move |service| {
        service.with_session(|session| session.resolve_event_proposal(input))
    })
    .await
}

#[tauri::command]
pub async fn scan_dialogue_attributions(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<ScanDialogueAttributionsResult> {
    run(service, |service| {
        service.with_session(|session| session.scan_dialogue_attributions())
    })
    .await
}

#[tauri::command]
pub async fn list_dialogue_attributions(
    service: State<'_, Arc<ProjectService>>,
    input: ListDialogueAttributionsInput,
) -> CommandResult<DialogueAttributionList> {
    run(service, move |service| {
        service.with_session(|session| session.list_dialogue_attributions(input))
    })
    .await
}

#[tauri::command]
pub async fn scan_continuity(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<ScanContinuityResult> {
    run(service, |service| {
        service.with_session(|session| session.scan_continuity())
    })
    .await
}

#[tauri::command]
pub async fn list_continuity_findings(
    service: State<'_, Arc<ProjectService>>,
    input: ListContinuityFindingsInput,
) -> CommandResult<ContinuityFindingList> {
    run(service, move |service| {
        service.with_session(|session| session.list_continuity_findings(input))
    })
    .await
}

#[tauri::command]
pub async fn resolve_continuity_finding(
    service: State<'_, Arc<ProjectService>>,
    input: ResolveContinuityFindingInput,
) -> CommandResult<ContinuityFinding> {
    run(service, move |service| {
        service.with_session(|session| session.resolve_continuity_finding(input))
    })
    .await
}

#[tauri::command]
pub async fn list_review_queue(
    service: State<'_, Arc<ProjectService>>,
    input: ReviewQueueInput,
) -> CommandResult<ReviewQueueResponse> {
    run(service, move |service| {
        service.with_session(|session| session.list_review_queue(input))
    })
    .await
}

#[tauri::command]
pub async fn resolve_dialogue_attribution(
    service: State<'_, Arc<ProjectService>>,
    input: ResolveDialogueAttributionInput,
) -> CommandResult<DialogueAttribution> {
    run(service, move |service| {
        service.with_session(|session| session.resolve_dialogue_attribution(input))
    })
    .await
}

#[tauri::command]
pub async fn get_world_profile(
    service: State<'_, Arc<ProjectService>>,
    entity_id: String,
) -> CommandResult<Option<WorldProfile>> {
    run(service, move |service| {
        service.with_session(|session| session.get_world_profile(&entity_id))
    })
    .await
}

#[tauri::command]
pub async fn create_world_profile(
    service: State<'_, Arc<ProjectService>>,
    input: CreateWorldProfileInput,
) -> CommandResult<WorldProfile> {
    run(service, move |service| {
        service.with_session(|session| session.create_world_profile(input))
    })
    .await
}

#[tauri::command]
pub async fn update_world_profile(
    service: State<'_, Arc<ProjectService>>,
    input: UpdateWorldProfileInput,
) -> CommandResult<WorldProfile> {
    run(service, move |service| {
        service.with_session(|session| session.update_world_profile(input))
    })
    .await
}

#[tauri::command]
pub async fn review_world_profile(
    service: State<'_, Arc<ProjectService>>,
    input: ReviewWorldProfileInput,
) -> CommandResult<WorldProfile> {
    run(service, move |service| {
        service.with_session(|session| session.review_world_profile(input))
    })
    .await
}

#[tauri::command]
pub async fn archive_world_profile(
    service: State<'_, Arc<ProjectService>>,
    profile_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.archive_world_profile(&profile_id))
    })
    .await
}

#[tauri::command]
pub async fn link_world_profile_evidence(
    service: State<'_, Arc<ProjectService>>,
    input: LinkWorldProfileEvidenceInput,
) -> CommandResult<WorldProfile> {
    run(service, move |service| {
        service.with_session(|session| session.link_world_profile_evidence(input))
    })
    .await
}

#[tauri::command]
pub async fn unlink_world_profile_evidence(
    service: State<'_, Arc<ProjectService>>,
    profile_id: String,
    evidence_id: String,
) -> CommandResult<WorldProfile> {
    run(service, move |service| {
        service.with_session(|session| {
            session.unlink_world_profile_evidence(&profile_id, &evidence_id)
        })
    })
    .await
}

#[tauri::command]
pub async fn get_character_profile(
    service: State<'_, Arc<ProjectService>>,
    entity_id: String,
) -> CommandResult<Option<CharacterProfile>> {
    run(service, move |service| {
        service.with_session(|session| session.get_character_profile(&entity_id))
    })
    .await
}

#[tauri::command]
pub async fn save_character_profile(
    service: State<'_, Arc<ProjectService>>,
    input: SaveCharacterProfileInput,
) -> CommandResult<CharacterProfile> {
    run(service, move |service| {
        service.with_session(|session| session.save_character_profile(input))
    })
    .await
}

#[tauri::command]
pub async fn link_character_profile_evidence(
    service: State<'_, Arc<ProjectService>>,
    input: LinkCharacterProfileEvidenceInput,
) -> CommandResult<CharacterProfile> {
    run(service, move |service| {
        service.with_session(|session| session.link_character_profile_evidence(input))
    })
    .await
}

#[tauri::command]
pub async fn unlink_character_profile_evidence(
    service: State<'_, Arc<ProjectService>>,
    profile_id: String,
    evidence_id: String,
) -> CommandResult<CharacterProfile> {
    run(service, move |service| {
        service.with_session(|session| {
            session.unlink_character_profile_evidence(&profile_id, &evidence_id)
        })
    })
    .await
}

#[tauri::command]
pub async fn list_character_states(
    service: State<'_, Arc<ProjectService>>,
    entity_id: String,
) -> CommandResult<Vec<CharacterState>> {
    run(service, move |service| {
        service.with_session(|session| session.list_character_states(&entity_id))
    })
    .await
}

#[tauri::command]
pub async fn save_character_state(
    service: State<'_, Arc<ProjectService>>,
    input: SaveCharacterStateInput,
) -> CommandResult<CharacterState> {
    run(service, move |service| {
        service.with_session(|session| session.save_character_state(input))
    })
    .await
}

#[tauri::command]
pub async fn archive_character_state(
    service: State<'_, Arc<ProjectService>>,
    state_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.archive_character_state(&state_id))
    })
    .await
}

#[tauri::command]
pub async fn link_character_state_evidence(
    service: State<'_, Arc<ProjectService>>,
    input: LinkCharacterStateEvidenceInput,
) -> CommandResult<CharacterState> {
    run(service, move |service| {
        service.with_session(|session| session.link_character_state_evidence(input))
    })
    .await
}

#[tauri::command]
pub async fn unlink_character_state_evidence(
    service: State<'_, Arc<ProjectService>>,
    state_id: String,
    evidence_id: String,
) -> CommandResult<CharacterState> {
    run(service, move |service| {
        service.with_session(|session| {
            session.unlink_character_state_evidence(&state_id, &evidence_id)
        })
    })
    .await
}

#[tauri::command]
pub async fn list_character_knowledge(
    service: State<'_, Arc<ProjectService>>,
    entity_id: String,
) -> CommandResult<Vec<CharacterKnowledge>> {
    run(service, move |service| {
        service.with_session(|session| session.list_character_knowledge(&entity_id))
    })
    .await
}

#[tauri::command]
pub async fn save_character_knowledge(
    service: State<'_, Arc<ProjectService>>,
    input: SaveCharacterKnowledgeInput,
) -> CommandResult<CharacterKnowledge> {
    run(service, move |service| {
        service.with_session(|session| session.save_character_knowledge(input))
    })
    .await
}

#[tauri::command]
pub async fn review_character_knowledge(
    service: State<'_, Arc<ProjectService>>,
    input: ReviewCharacterKnowledgeInput,
) -> CommandResult<CharacterKnowledge> {
    run(service, move |service| {
        service.with_session(|session| session.review_character_knowledge(input))
    })
    .await
}

#[tauri::command]
pub async fn archive_character_knowledge(
    service: State<'_, Arc<ProjectService>>,
    knowledge_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.archive_character_knowledge(&knowledge_id))
    })
    .await
}

#[tauri::command]
pub async fn link_character_knowledge_evidence(
    service: State<'_, Arc<ProjectService>>,
    input: LinkCharacterKnowledgeEvidenceInput,
) -> CommandResult<CharacterKnowledge> {
    run(service, move |service| {
        service.with_session(|session| session.link_character_knowledge_evidence(input))
    })
    .await
}

#[tauri::command]
pub async fn unlink_character_knowledge_evidence(
    service: State<'_, Arc<ProjectService>>,
    knowledge_id: String,
    evidence_id: String,
) -> CommandResult<CharacterKnowledge> {
    run(service, move |service| {
        service.with_session(|session| {
            session.unlink_character_knowledge_evidence(&knowledge_id, &evidence_id)
        })
    })
    .await
}

#[tauri::command]
pub async fn list_world_transitions(
    service: State<'_, Arc<ProjectService>>,
    entity_id: Option<String>,
    event_id: Option<String>,
) -> CommandResult<Vec<WorldTransition>> {
    run(service, move |service| {
        service.with_session(|session| {
            session.list_world_transitions(entity_id.as_deref(), event_id.as_deref())
        })
    })
    .await
}

#[tauri::command]
pub async fn save_world_transition(
    service: State<'_, Arc<ProjectService>>,
    input: SaveWorldTransitionInput,
) -> CommandResult<WorldTransition> {
    run(service, move |service| {
        service.with_session(|session| session.save_world_transition(input))
    })
    .await
}

#[tauri::command]
pub async fn review_world_transition(
    service: State<'_, Arc<ProjectService>>,
    input: ReviewWorldTransitionInput,
) -> CommandResult<WorldTransition> {
    run(service, move |service| {
        service.with_session(|session| session.review_world_transition(input))
    })
    .await
}

#[tauri::command]
pub async fn archive_world_transition(
    service: State<'_, Arc<ProjectService>>,
    transition_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.archive_world_transition(&transition_id))
    })
    .await
}

#[tauri::command]
pub async fn link_world_transition_evidence(
    service: State<'_, Arc<ProjectService>>,
    input: LinkWorldTransitionEvidenceInput,
) -> CommandResult<WorldTransition> {
    run(service, move |service| {
        service.with_session(|session| session.link_world_transition_evidence(input))
    })
    .await
}

#[tauri::command]
pub async fn unlink_world_transition_evidence(
    service: State<'_, Arc<ProjectService>>,
    transition_id: String,
    evidence_id: String,
) -> CommandResult<WorldTransition> {
    run(service, move |service| {
        service.with_session(|session| {
            session.unlink_world_transition_evidence(&transition_id, &evidence_id)
        })
    })
    .await
}

#[tauri::command]
pub async fn list_world_rules(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<Vec<WorldRule>> {
    run(service, move |service| {
        service.with_session(|session| session.list_world_rules())
    })
    .await
}

#[tauri::command]
pub async fn save_world_rule(
    service: State<'_, Arc<ProjectService>>,
    input: SaveWorldRuleInput,
) -> CommandResult<WorldRule> {
    run(service, move |service| {
        service.with_session(|session| session.save_world_rule(input))
    })
    .await
}

#[tauri::command]
pub async fn review_world_rule(
    service: State<'_, Arc<ProjectService>>,
    input: ReviewWorldRuleInput,
) -> CommandResult<WorldRule> {
    run(service, move |service| {
        service.with_session(|session| session.review_world_rule(input))
    })
    .await
}

#[tauri::command]
pub async fn archive_world_rule(
    service: State<'_, Arc<ProjectService>>,
    rule_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.archive_world_rule(&rule_id))
    })
    .await
}

#[tauri::command]
pub async fn save_world_rule_exception(
    service: State<'_, Arc<ProjectService>>,
    input: SaveWorldRuleExceptionInput,
) -> CommandResult<WorldRule> {
    run(service, move |service| {
        service.with_session(|session| session.save_world_rule_exception(input))
    })
    .await
}

#[tauri::command]
pub async fn archive_world_rule_exception(
    service: State<'_, Arc<ProjectService>>,
    exception_id: String,
) -> CommandResult<WorldRule> {
    run(service, move |service| {
        service.with_session(|session| session.archive_world_rule_exception(&exception_id))
    })
    .await
}

#[tauri::command]
pub async fn save_world_rule_interpretation(
    service: State<'_, Arc<ProjectService>>,
    input: SaveWorldRuleInterpretationInput,
) -> CommandResult<WorldRule> {
    run(service, move |service| {
        service.with_session(|session| session.save_world_rule_interpretation(input))
    })
    .await
}

#[tauri::command]
pub async fn archive_world_rule_interpretation(
    service: State<'_, Arc<ProjectService>>,
    interpretation_id: String,
) -> CommandResult<WorldRule> {
    run(service, move |service| {
        service
            .with_session(|session| session.archive_world_rule_interpretation(&interpretation_id))
    })
    .await
}

#[tauri::command]
pub async fn link_world_rule_evidence(
    service: State<'_, Arc<ProjectService>>,
    input: LinkWorldRuleEvidenceInput,
) -> CommandResult<WorldRule> {
    run(service, move |service| {
        service.with_session(|session| session.link_world_rule_evidence(input))
    })
    .await
}

#[tauri::command]
pub async fn unlink_world_rule_evidence(
    service: State<'_, Arc<ProjectService>>,
    rule_id: String,
    evidence_id: String,
) -> CommandResult<WorldRule> {
    run(service, move |service| {
        service.with_session(|session| session.unlink_world_rule_evidence(&rule_id, &evidence_id))
    })
    .await
}

#[tauri::command]
pub async fn list_world_rule_suggestions(
    service: State<'_, Arc<ProjectService>>,
    entity_id: Option<String>,
    event_id: Option<String>,
) -> CommandResult<Vec<WorldRuleSuggestion>> {
    run(service, move |service| {
        service.with_session(|session| {
            session.list_world_rule_suggestions(entity_id.as_deref(), event_id.as_deref())
        })
    })
    .await
}

#[tauri::command]
pub async fn list_social_responses(
    service: State<'_, Arc<ProjectService>>,
    event_id: Option<String>,
    entity_id: Option<String>,
) -> CommandResult<Vec<SocialResponse>> {
    run(service, move |service| {
        service.with_session(|session| {
            session.list_social_responses(event_id.as_deref(), entity_id.as_deref())
        })
    })
    .await
}

#[tauri::command]
pub async fn save_social_response(
    service: State<'_, Arc<ProjectService>>,
    input: SaveSocialResponseInput,
) -> CommandResult<SocialResponse> {
    run(service, move |service| {
        service.with_session(|session| session.save_social_response(input))
    })
    .await
}

#[tauri::command]
pub async fn review_social_response(
    service: State<'_, Arc<ProjectService>>,
    input: ReviewSocialResponseInput,
) -> CommandResult<SocialResponse> {
    run(service, move |service| {
        service.with_session(|session| session.review_social_response(input))
    })
    .await
}

#[tauri::command]
pub async fn archive_social_response(
    service: State<'_, Arc<ProjectService>>,
    response_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.archive_social_response(&response_id))
    })
    .await
}

#[tauri::command]
pub async fn link_social_response_evidence(
    service: State<'_, Arc<ProjectService>>,
    input: LinkSocialResponseEvidenceInput,
) -> CommandResult<SocialResponse> {
    run(service, move |service| {
        service.with_session(|session| session.link_social_response_evidence(input))
    })
    .await
}

#[tauri::command]
pub async fn unlink_social_response_evidence(
    service: State<'_, Arc<ProjectService>>,
    response_id: String,
    evidence_id: String,
) -> CommandResult<SocialResponse> {
    run(service, move |service| {
        service.with_session(|session| {
            session.unlink_social_response_evidence(&response_id, &evidence_id)
        })
    })
    .await
}

#[tauri::command]
pub async fn list_reader_reveals(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<Vec<ReaderReveal>> {
    run(service, move |service| {
        service.with_session(|session| session.list_reader_reveals())
    })
    .await
}

#[tauri::command]
pub async fn save_reader_reveal(
    service: State<'_, Arc<ProjectService>>,
    input: SaveReaderRevealInput,
) -> CommandResult<ReaderReveal> {
    run(service, move |service| {
        service.with_session(|session| session.save_reader_reveal(input))
    })
    .await
}

#[tauri::command]
pub async fn archive_reader_reveal(
    service: State<'_, Arc<ProjectService>>,
    reveal_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.archive_reader_reveal(&reveal_id))
    })
    .await
}

#[tauri::command]
pub async fn list_scenes(
    service: State<'_, Arc<ProjectService>>,
    document_id: Option<String>,
) -> CommandResult<Vec<Scene>> {
    run(service, move |service| {
        service.with_session(|session| session.list_scenes(document_id.as_deref()))
    })
    .await
}

#[tauri::command]
pub async fn create_scene(
    service: State<'_, Arc<ProjectService>>,
    input: CreateSceneInput,
) -> CommandResult<Scene> {
    run(service, move |service| {
        service.with_session(|session| session.create_scene(input))
    })
    .await
}

#[tauri::command]
pub async fn update_scene(
    service: State<'_, Arc<ProjectService>>,
    input: UpdateSceneInput,
) -> CommandResult<Scene> {
    run(service, move |service| {
        service.with_session(|session| session.update_scene(input))
    })
    .await
}

#[tauri::command]
pub async fn review_scene(
    service: State<'_, Arc<ProjectService>>,
    input: ReviewSceneInput,
) -> CommandResult<Scene> {
    run(service, move |service| {
        service.with_session(|session| session.review_scene(input))
    })
    .await
}

#[tauri::command]
pub async fn archive_scene(
    service: State<'_, Arc<ProjectService>>,
    scene_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.archive_scene(&scene_id))
    })
    .await
}

#[tauri::command]
pub async fn link_scene_participant(
    service: State<'_, Arc<ProjectService>>,
    input: LinkSceneParticipantInput,
) -> CommandResult<Scene> {
    run(service, move |service| {
        service.with_session(|session| session.link_scene_participant(input))
    })
    .await
}

#[tauri::command]
pub async fn unlink_scene_participant(
    service: State<'_, Arc<ProjectService>>,
    scene_id: String,
    entity_id: String,
) -> CommandResult<Scene> {
    run(service, move |service| {
        service.with_session(|session| session.unlink_scene_participant(&scene_id, &entity_id))
    })
    .await
}

#[tauri::command]
pub async fn list_events(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<Vec<NarrativeEvent>> {
    run(service, |service| {
        service.with_session(|session| session.list_events())
    })
    .await
}

#[tauri::command]
pub async fn create_event(
    service: State<'_, Arc<ProjectService>>,
    input: CreateEventInput,
) -> CommandResult<NarrativeEvent> {
    run(service, move |service| {
        service.with_session(|session| session.create_event(input))
    })
    .await
}

#[tauri::command]
pub async fn update_event(
    service: State<'_, Arc<ProjectService>>,
    input: UpdateEventInput,
) -> CommandResult<NarrativeEvent> {
    run(service, move |service| {
        service.with_session(|session| session.update_event(input))
    })
    .await
}

#[tauri::command]
pub async fn review_event(
    service: State<'_, Arc<ProjectService>>,
    input: ReviewEventInput,
) -> CommandResult<NarrativeEvent> {
    run(service, move |service| {
        service.with_session(|session| session.review_event(input))
    })
    .await
}

#[tauri::command]
pub async fn archive_event(
    service: State<'_, Arc<ProjectService>>,
    event_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.archive_event(&event_id))
    })
    .await
}

#[tauri::command]
pub async fn link_event_scene(
    service: State<'_, Arc<ProjectService>>,
    input: LinkEventSceneInput,
) -> CommandResult<NarrativeEvent> {
    run(service, move |service| {
        service.with_session(|session| session.link_event_scene(input))
    })
    .await
}

#[tauri::command]
pub async fn unlink_event_scene(
    service: State<'_, Arc<ProjectService>>,
    event_id: String,
    scene_id: String,
) -> CommandResult<NarrativeEvent> {
    run(service, move |service| {
        service.with_session(|session| session.unlink_event_scene(&event_id, &scene_id))
    })
    .await
}

#[tauri::command]
pub async fn link_event_participant(
    service: State<'_, Arc<ProjectService>>,
    input: LinkEventParticipantInput,
) -> CommandResult<NarrativeEvent> {
    run(service, move |service| {
        service.with_session(|session| session.link_event_participant(input))
    })
    .await
}

#[tauri::command]
pub async fn unlink_event_participant(
    service: State<'_, Arc<ProjectService>>,
    event_id: String,
    entity_id: String,
) -> CommandResult<NarrativeEvent> {
    run(service, move |service| {
        service.with_session(|session| session.unlink_event_participant(&event_id, &entity_id))
    })
    .await
}

#[tauri::command]
pub async fn link_event_evidence(
    service: State<'_, Arc<ProjectService>>,
    input: LinkEventEvidenceInput,
) -> CommandResult<NarrativeEvent> {
    run(service, move |service| {
        service.with_session(|session| session.link_event_evidence(input))
    })
    .await
}

#[tauri::command]
pub async fn unlink_event_evidence(
    service: State<'_, Arc<ProjectService>>,
    event_id: String,
    evidence_id: String,
) -> CommandResult<NarrativeEvent> {
    run(service, move |service| {
        service.with_session(|session| session.unlink_event_evidence(&event_id, &evidence_id))
    })
    .await
}

#[tauri::command]
pub async fn list_meaning_records(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<Vec<MeaningRecord>> {
    run(service, |service| {
        service.with_session(|session| session.list_meaning_records())
    })
    .await
}

#[tauri::command]
pub async fn save_meaning_record(
    service: State<'_, Arc<ProjectService>>,
    input: SaveMeaningRecordInput,
) -> CommandResult<MeaningRecord> {
    run(service, move |service| {
        service.with_session(|session| session.save_meaning_record(input))
    })
    .await
}

#[tauri::command]
pub async fn review_meaning_record(
    service: State<'_, Arc<ProjectService>>,
    input: ReviewMeaningRecordInput,
) -> CommandResult<MeaningRecord> {
    run(service, move |service| {
        service.with_session(|session| session.review_meaning_record(input))
    })
    .await
}

#[tauri::command]
pub async fn archive_meaning_record(
    service: State<'_, Arc<ProjectService>>,
    meaning_record_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.archive_meaning_record(&meaning_record_id))
    })
    .await
}

#[tauri::command]
pub async fn list_research_notes(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<Vec<ResearchNote>> {
    run(service, |service| {
        service.with_session(|session| session.list_research_notes())
    })
    .await
}

#[tauri::command]
pub async fn save_research_note(
    service: State<'_, Arc<ProjectService>>,
    input: SaveResearchNoteInput,
) -> CommandResult<ResearchNote> {
    run(service, move |service| {
        service.with_session(|session| session.save_research_note(input))
    })
    .await
}

#[tauri::command]
pub async fn archive_research_note(
    service: State<'_, Arc<ProjectService>>,
    note_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.archive_research_note(&note_id))
    })
    .await
}

#[tauri::command]
pub async fn list_research_sources(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<Vec<ResearchSource>> {
    run(service, |service| {
        service.with_session(|session| session.list_research_sources())
    })
    .await
}

#[tauri::command]
pub async fn save_research_source(
    service: State<'_, Arc<ProjectService>>,
    input: SaveResearchSourceInput,
) -> CommandResult<ResearchSource> {
    run(service, move |service| {
        service.with_session(|session| session.save_research_source(input))
    })
    .await
}

#[tauri::command]
pub async fn archive_research_source(
    service: State<'_, Arc<ProjectService>>,
    source_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.archive_research_source(&source_id))
    })
    .await
}

#[tauri::command]
pub async fn get_publication_settings(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<PublicationSettings> {
    run(service, |service| {
        service.with_session(|session| session.get_publication_settings())
    })
    .await
}

#[tauri::command]
pub async fn save_publication_settings(
    service: State<'_, Arc<ProjectService>>,
    input: SavePublicationSettingsInput,
) -> CommandResult<PublicationSettings> {
    run(service, move |service| {
        service.with_session(|session| session.save_publication_settings(input))
    })
    .await
}

#[tauri::command]
pub async fn get_publication_preflight(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<PublicationPreflight> {
    run(service, |service| {
        service.with_session(|session| session.get_publication_preflight())
    })
    .await
}

#[tauri::command]
pub async fn link_meaning_record_evidence(
    service: State<'_, Arc<ProjectService>>,
    input: LinkMeaningRecordEvidenceInput,
) -> CommandResult<MeaningRecord> {
    run(service, move |service| {
        service.with_session(|session| session.link_meaning_record_evidence(input))
    })
    .await
}

#[tauri::command]
pub async fn unlink_meaning_record_evidence(
    service: State<'_, Arc<ProjectService>>,
    meaning_record_id: String,
    evidence_id: String,
) -> CommandResult<MeaningRecord> {
    run(service, move |service| {
        service.with_session(|session| {
            session.unlink_meaning_record_evidence(&meaning_record_id, &evidence_id)
        })
    })
    .await
}

#[tauri::command]
pub async fn get_canon_review_summary(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<CanonReviewSummary> {
    run(service, |service| {
        service.with_session(|session| session.get_canon_review_summary())
    })
    .await
}

#[tauri::command]
pub async fn list_canon_review_items(
    service: State<'_, Arc<ProjectService>>,
    input: ListCanonReviewItemsInput,
) -> CommandResult<CanonReviewItemList> {
    run(service, move |service| {
        service.with_session(|session| session.list_canon_review_items(input))
    })
    .await
}

#[tauri::command]
pub async fn list_visual_assets(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<Vec<VisualAsset>> {
    run(service, |service| {
        service.with_session(|session| session.list_visual_assets())
    })
    .await
}

#[tauri::command]
pub async fn import_visual_asset(
    service: State<'_, Arc<ProjectService>>,
    input: ImportVisualAssetInput,
) -> CommandResult<VisualAsset> {
    run(service, move |service| {
        service.with_session(|session| session.import_visual_asset(input))
    })
    .await
}

#[tauri::command]
pub async fn update_visual_asset(
    service: State<'_, Arc<ProjectService>>,
    input: UpdateVisualAssetInput,
) -> CommandResult<VisualAsset> {
    run(service, move |service| {
        service.with_session(|session| session.update_visual_asset(input))
    })
    .await
}

#[tauri::command]
pub async fn set_visual_asset_lifecycle(
    service: State<'_, Arc<ProjectService>>,
    input: SetVisualAssetLifecycleInput,
) -> CommandResult<VisualAsset> {
    run(service, move |service| {
        service.with_session(|session| session.set_visual_asset_lifecycle(input))
    })
    .await
}

#[tauri::command]
pub async fn review_visual_asset_publication(
    service: State<'_, Arc<ProjectService>>,
    input: ReviewVisualAssetPublicationInput,
) -> CommandResult<VisualAsset> {
    run(service, move |service| {
        service.with_session(|session| session.review_visual_asset_publication(input))
    })
    .await
}

#[tauri::command]
pub async fn get_visual_asset_content(
    service: State<'_, Arc<ProjectService>>,
    asset_id: String,
) -> CommandResult<VisualAssetContent> {
    run(service, move |service| {
        service.with_session(|session| session.get_visual_asset_content(&asset_id))
    })
    .await
}

#[tauri::command]
pub async fn list_visual_boards(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<Vec<VisualBoard>> {
    run(service, |service| {
        service.with_session(|session| session.list_visual_boards())
    })
    .await
}

#[tauri::command]
pub async fn create_visual_board(
    service: State<'_, Arc<ProjectService>>,
    input: CreateVisualBoardInput,
) -> CommandResult<VisualBoard> {
    run(service, move |service| {
        service.with_session(|session| session.create_visual_board(input))
    })
    .await
}

#[tauri::command]
pub async fn update_visual_board(
    service: State<'_, Arc<ProjectService>>,
    input: UpdateVisualBoardInput,
) -> CommandResult<VisualBoard> {
    run(service, move |service| {
        service.with_session(|session| session.update_visual_board(input))
    })
    .await
}

#[tauri::command]
pub async fn delete_visual_board(
    service: State<'_, Arc<ProjectService>>,
    board_id: String,
) -> CommandResult<()> {
    run(service, move |service| {
        service.with_session(|session| session.delete_visual_board(&board_id))
    })
    .await
}

#[tauri::command]
pub async fn add_visual_board_item(
    service: State<'_, Arc<ProjectService>>,
    input: AddVisualBoardItemInput,
) -> CommandResult<VisualBoard> {
    run(service, move |service| {
        service.with_session(|session| session.add_visual_board_item(input))
    })
    .await
}

#[tauri::command]
pub async fn update_visual_board_item(
    service: State<'_, Arc<ProjectService>>,
    input: UpdateVisualBoardItemInput,
) -> CommandResult<VisualBoard> {
    run(service, move |service| {
        service.with_session(|session| session.update_visual_board_item(input))
    })
    .await
}

#[tauri::command]
pub async fn move_visual_board_item(
    service: State<'_, Arc<ProjectService>>,
    input: MoveVisualBoardItemInput,
) -> CommandResult<VisualBoard> {
    run(service, move |service| {
        service.with_session(|session| session.move_visual_board_item(input))
    })
    .await
}

#[tauri::command]
pub async fn remove_visual_board_item(
    service: State<'_, Arc<ProjectService>>,
    item_id: String,
) -> CommandResult<VisualBoard> {
    run(service, move |service| {
        service.with_session(|session| session.remove_visual_board_item(&item_id))
    })
    .await
}

#[tauri::command]
pub async fn get_local_assistant_settings(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<LocalAssistantSettings> {
    run(service, |service| service.get_local_assistant_settings()).await
}

#[tauri::command]
pub async fn save_local_assistant_settings(
    service: State<'_, Arc<ProjectService>>,
    settings: LocalAssistantSettings,
) -> CommandResult<LocalAssistantSettings> {
    run(service, move |service| {
        service.save_local_assistant_settings(settings)
    })
    .await
}

#[tauri::command]
pub async fn get_project_local_assistant_permission(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<ProjectLocalAssistantPermission> {
    run(service, |service| {
        service.with_session(|session| session.project_local_assistant_permission())
    })
    .await
}

#[tauri::command]
pub async fn set_project_local_assistant_permission(
    service: State<'_, Arc<ProjectService>>,
    allowed: bool,
) -> CommandResult<ProjectLocalAssistantPermission> {
    run(service, move |service| {
        service.with_session(|session| session.set_project_local_assistant_permission(allowed))
    })
    .await
}

#[tauri::command]
pub async fn list_local_assistant_templates(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<LocalAssistantTemplateList> {
    run(service, |service| service.list_local_assistant_templates()).await
}

#[tauri::command]
pub async fn start_local_assistant_run(
    app: tauri::AppHandle,
    service: State<'_, Arc<ProjectService>>,
    runs: State<'_, Arc<LocalRunManager>>,
    input: StartLocalAssistantRunInput,
) -> CommandResult<LocalAssistantStarted> {
    let service_arc = Arc::clone(service.inner());
    let prepared = run(service, move |service| {
        service.start_local_assistant_run(input)
    })
    .await?;
    let cancel = Arc::new(AtomicBool::new(false));
    let run_id = prepared.started.run_id.clone();
    runs.register(run_id.clone(), Arc::clone(&cancel));
    let manager = Arc::clone(runs.inner());
    let app_handle = app.clone();
    let started = prepared.started.clone();
    // Detach the streaming task; it reports progress through Tauri events.
    let _stream_task = tauri::async_runtime::spawn_blocking(move || {
        let event_run_id = run_id.clone();
        let mut on_delta = |delta: &str| {
            let _ = app_handle.emit(
                "local-assistant-chunk",
                LocalAssistantChunkEvent {
                    run_id: event_run_id.clone(),
                    delta: delta.to_string(),
                },
            );
        };
        let finish = match stream_local_draft(&prepared.chat_request, &cancel, &mut on_delta) {
            Ok(LocalStreamOutcome::Completed(content)) => LocalRunFinish::Completed(content),
            Ok(LocalStreamOutcome::Cancelled) => LocalRunFinish::Cancelled,
            Err(error) => LocalRunFinish::Failed {
                code: error.code.to_string(),
                message: error.message,
            },
        };
        let event = match service_arc.with_session(|session| {
            session.finish_local_assistant_run_with_catalog(
                &prepared.started.run_id,
                finish,
                Some(&prepared.citation_catalog),
            )
        }) {
            Ok(event) => event,
            Err(error) => LocalAssistantRunEvent {
                run_id: prepared.started.run_id.clone(),
                status: LocalAssistantRunStatus::Failed,
                suggestion: None,
                error_code: Some(error.code().to_string()),
                error_message: Some(error.to_string()),
            },
        };
        let _ = app_handle.emit("local-assistant-complete", event);
        manager.remove(&prepared.started.run_id);
    });
    Ok(started)
}

#[tauri::command]
pub fn cancel_local_assistant_run(
    runs: State<'_, Arc<LocalRunManager>>,
    run_id: String,
) -> CommandResult<()> {
    if runs.cancel(&run_id) {
        Ok(())
    } else {
        Err(CommandError::new(
            "validation_error",
            "That local draft is no longer running.",
        ))
    }
}

#[tauri::command]
pub async fn list_local_assistant_runs(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<LocalAssistantRunList> {
    run(service, |service| {
        service.with_session(|session| session.list_local_assistant_runs())
    })
    .await
}

#[tauri::command]
pub async fn list_local_assistant_suggestions(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<LocalAssistantSuggestionList> {
    run(service, |service| {
        service.with_session(|session| session.list_local_assistant_suggestions())
    })
    .await
}

#[tauri::command]
pub async fn dismiss_local_assistant_suggestion(
    service: State<'_, Arc<ProjectService>>,
    suggestion_id: String,
) -> CommandResult<LocalAssistantSuggestion> {
    run(service, move |service| {
        service.with_session(|session| session.dismiss_local_assistant_suggestion(&suggestion_id))
    })
    .await
}

#[tauri::command]
pub async fn list_advisory_notes(
    service: State<'_, Arc<ProjectService>>,
) -> CommandResult<AdvisoryNoteList> {
    run(service, |service| {
        service.with_session(|session| session.list_advisory_notes())
    })
    .await
}

#[tauri::command]
pub async fn set_advisory_note_status(
    service: State<'_, Arc<ProjectService>>,
    input: SetAdvisoryNoteStatusInput,
) -> CommandResult<AdvisoryNote> {
    run(service, move |service| {
        service
            .with_session(|session| session.set_advisory_note_status(&input.note_id, input.status))
    })
    .await
}

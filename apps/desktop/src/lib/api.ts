import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type {
  AddEntityAliasInput,
  AdvisoryNote,
  AdvisoryNoteList,
  BatchResolveContinuityFindingsInput,
  BatchResolveReviewItemsInput,
  BatchReviewResult,
  DuplicateProjectInput,
  RelocateProjectInput,
  RenameProjectInput,
  SplitChapterInput,
  SplitChapterResult,
  SearchRecordsInput,
  SearchRecordsResult,
  SetAdvisoryNoteStatusInput,
  AddVisualBoardItemInput,
  AppInfo,
  BookSummary,
  CanonReviewItemList,
  CanonReviewSummary,
  CharacterKnowledge,
  CharacterProfile,
  CharacterState,
  CommitRevisionInput,
  CommittedBlocks,
  ContextPackage,
  ContextPackageInput,
  LocalAssistantChunkEvent,
  LocalAssistantRunEvent,
  LocalAssistantRunList,
  LocalAssistantSettings,
  LocalAssistantStarted,
  LocalAssistantSuggestion,
  LocalAssistantSuggestionList,
  LocalAssistantTemplateList,
  ProjectLocalAssistantPermission,
  StartLocalAssistantRunInput,
  ContinuityFinding,
  ContinuityFindingList,
  CreateEntityInput,
  CreateEventInput,
  CreateFactInput,
  CreateNarrativeFrameInput,
  CreateNarrativeTimelineInput,
  CreateRelationshipInput,
  CreateSceneInput,
  CreateBookInput,
  CreateDocumentInput,
  CreateProjectInput,
  CreateSnapshotInput,
  CreateVisualBoardInput,
  CreateWorldProfileInput,
  DialogueAttribution,
  DialogueAttributionList,
  DocumentContent,
  DocumentSummary,
  EditorialBrief,
  EditorialSignal,
  EditorialSignalList,
  ListEditorialSignalsInput,
  ResolveEditorialSignalInput,
  ScanEditorialSignalsResult,
  EntityAlias,
  EntityDetail,
  EntityFact,
  EntityFilter,
  EntityMention,
  EntityMentionList,
  EntityRelationship,
  EntityRelationships,
  EntitySummary,
  ExportProjectInput,
  ExportResult,
  ImportManuscriptInput,
  ImportPreview,
  ImportProjectArchiveInput,
  ImportResult,
  ProjectArchiveExportResult,
  ProjectArchiveImportResult,
  ProjectArchivePreview,
  ImportVisualAssetInput,
  LinkCharacterKnowledgeEvidenceInput,
  LinkCharacterProfileEvidenceInput,
  LinkCharacterStateEvidenceInput,
  LinkEventEvidenceInput,
  LinkEventParticipantInput,
  LinkEventSceneInput,
  LinkEvidenceInput,
  LinkMeaningRecordEvidenceInput,
  LinkRelationshipEvidenceInput,
  LinkSceneParticipantInput,
  LinkWorldProfileEvidenceInput,
  LinkSocialResponseEvidenceInput,
  LinkWorldRuleEvidenceInput,
  LinkWorldTransitionEvidenceInput,
  ListContinuityFindingsInput,
  ListCanonReviewItemsInput,
  ListDialogueAttributionsInput,
  ListEntityMentionsInput,
  ListSceneEventProposalsInput,
  LocationMap,
  LocationMapPlacement,
  MeaningRecord,
  MoveVisualBoardItemInput,
  PublicationPreflight,
  PublicationSettings,
  ResearchNote,
  ResearchSource,
  NarrativeEvent,
  NarrativeFrame,
  NarrativeStructure,
  NarrativeTimeline,
  StoryMap,
  ProjectHealth,
  ProjectStyleProfile,
  ProjectSummary,
  RecentProject,
  RenameDocumentInput,
  ReaderReveal,
  ReviewCharacterKnowledgeInput,
  ReviewEventInput,
  ReviewFactInput,
  ReviewMeaningRecordInput,
  ReviewQueueInput,
  ReviewQueueResponse,
  ReviewRelationshipInput,
  ReviewSceneInput,
  ResolveContinuityFindingInput,
  ResolveDialogueAttributionInput,
  ResolveEntityMentionInput,
  ResolveEventProposalInput,
  ResolveSceneProposalInput,
  ReviewVisualAssetPublicationInput,
  ReviewWorldProfileInput,
  ReviewSocialResponseInput,
  ReviewWorldRuleInput,
  ReviewWorldTransitionInput,
  ReorderDocumentInput,
  SaveCharacterKnowledgeInput,
  SaveCharacterProfileInput,
  SaveCharacterStateInput,
  SaveLocationMapPlacementInput,
  SaveMeaningRecordInput,
  SavePublicationSettingsInput,
  SaveResearchNoteInput,
  SaveResearchSourceInput,
  SaveReaderRevealInput,
  SaveSocialResponseInput,
  SaveWorldRuleExceptionInput,
  SaveWorldRuleInput,
  SaveWorldRuleInterpretationInput,
  SaveWorldTransitionInput,
  SetVisualAssetLifecycleInput,
  RevisionContent,
  RevisionSummary,
  SaveDraftInput,
  SaveDraftResult,
  ScanContinuityResult,
  ScanDialogueAttributionsResult,
  ScanEntityMentionsResult,
  ScanSceneEventProposalsResult,
  Scene,
  SceneEventProposal,
  SceneEventProposalList,
  SearchIndexStatus,
  SearchInput,
  SearchResponse,
  SnapshotSummary,
  UpdateEntityInput,
  UpdateEventInput,
  UpdateFactInput,
  UpdateNarrativeFrameInput,
  UpdateNarrativeTimelineInput,
  UpdateProjectStyleProfileInput,
  UpdateRelationshipInput,
  UpdateSceneInput,
  UpdateVisualAssetInput,
  UpdateVisualBoardInput,
  UpdateVisualBoardItemInput,
  UpdateWorldProfileInput,
  VisualAsset,
  VisualBoard,
  VisualAssetContent,
  WorkspaceSnapshot,
  WorldProfile,
  SocialResponse,
  WorldRule,
  WorldRuleSuggestion,
  WorldTransition,
} from "@coauthor/contracts";
import { toIpcError } from "@/lib/errors";

export const isDesktop = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

interface CommandMap {
  app_info: { args: undefined; result: AppInfo };
  default_project_parent: { args: undefined; result: string };
  list_recent_projects: { args: undefined; result: RecentProject[] };
  list_archived_projects: { args: undefined; result: RecentProject[] };
  archive_project: { args: { path: string }; result: null };
  restore_project: { args: { path: string }; result: null };
  rename_project: { args: { input: RenameProjectInput }; result: ProjectSummary };
  duplicate_project: { args: { input: DuplicateProjectInput }; result: ProjectSummary };
  relocate_project: { args: { input: RelocateProjectInput }; result: ProjectSummary };
  split_chapter: { args: { input: SplitChapterInput }; result: SplitChapterResult };
  remove_recent_project: { args: { path: string }; result: null };
  create_project: { args: { input: CreateProjectInput }; result: ProjectSummary };
  open_project: { args: { path: string }; result: ProjectSummary };
  close_project: { args: undefined; result: null };
  current_project: { args: undefined; result: ProjectSummary | null };
  check_project_health: { args: undefined; result: ProjectHealth };
  scan_entity_mentions: { args: undefined; result: ScanEntityMentionsResult };
  list_entity_mentions: {
    args: { input: ListEntityMentionsInput };
    result: EntityMentionList;
  };
  resolve_entity_mention: {
    args: { input: ResolveEntityMentionInput };
    result: EntityMention;
  };
  scan_scene_event_proposals: {
    args: undefined;
    result: ScanSceneEventProposalsResult;
  };
  list_scene_event_proposals: {
    args: { input: ListSceneEventProposalsInput };
    result: SceneEventProposalList;
  };
  resolve_scene_proposal: {
    args: { input: ResolveSceneProposalInput };
    result: SceneEventProposal;
  };
  resolve_event_proposal: {
    args: { input: ResolveEventProposalInput };
    result: SceneEventProposal;
  };
  scan_dialogue_attributions: {
    args: undefined;
    result: ScanDialogueAttributionsResult;
  };
  list_dialogue_attributions: {
    args: { input: ListDialogueAttributionsInput };
    result: DialogueAttributionList;
  };
  list_review_queue: {
    args: { input: ReviewQueueInput };
    result: ReviewQueueResponse;
  };
  scan_continuity: { args: undefined; result: ScanContinuityResult };
  list_continuity_findings: {
    args: { input: ListContinuityFindingsInput };
    result: ContinuityFindingList;
  };
  resolve_continuity_finding: {
    args: { input: ResolveContinuityFindingInput };
    result: ContinuityFinding;
  };
  resolve_dialogue_attribution: {
    args: { input: ResolveDialogueAttributionInput };
    result: DialogueAttribution;
  };
  get_project_style_profile: { args: undefined; result: ProjectStyleProfile | null };
  update_project_style_profile: {
    args: { input: UpdateProjectStyleProfileInput };
    result: ProjectStyleProfile;
  };
  get_workspace: { args: undefined; result: WorkspaceSnapshot };
  create_book: { args: { input: CreateBookInput }; result: BookSummary };
  create_document: { args: { input: CreateDocumentInput }; result: DocumentSummary };
  rename_document: { args: { input: RenameDocumentInput }; result: DocumentSummary };
  archive_document: { args: { documentId: string }; result: null };
  restore_document: { args: { documentId: string }; result: null };
  reorder_document: { args: { input: ReorderDocumentInput }; result: null };
  search_project: { args: { input: SearchInput }; result: SearchResponse };
  rebuild_search_index: { args: undefined; result: SearchIndexStatus };
  preview_import: { args: { path: string }; result: ImportPreview };
  import_manuscript: { args: { input: ImportManuscriptInput }; result: ImportResult };
  export_project: { args: { input: ExportProjectInput }; result: ExportResult };
  search_records: { args: { input: SearchRecordsInput }; result: SearchRecordsResult };
  batch_resolve_review_items: {
    args: { input: BatchResolveReviewItemsInput };
    result: BatchReviewResult;
  };
  batch_resolve_continuity_findings: {
    args: { input: BatchResolveContinuityFindingsInput };
    result: BatchReviewResult;
  };
  get_editorial_brief: { args: undefined; result: EditorialBrief };
  get_context_package: { args: { input: ContextPackageInput }; result: ContextPackage };
  get_local_assistant_settings: { args: undefined; result: LocalAssistantSettings };
  save_local_assistant_settings: {
    args: { settings: LocalAssistantSettings };
    result: LocalAssistantSettings;
  };
  get_project_local_assistant_permission: {
    args: undefined;
    result: ProjectLocalAssistantPermission;
  };
  set_project_local_assistant_permission: {
    args: { allowed: boolean };
    result: ProjectLocalAssistantPermission;
  };
  list_local_assistant_templates: { args: undefined; result: LocalAssistantTemplateList };
  start_local_assistant_run: {
    args: { input: StartLocalAssistantRunInput };
    result: LocalAssistantStarted;
  };
  cancel_local_assistant_run: { args: { runId: string }; result: null };
  list_local_assistant_runs: { args: undefined; result: LocalAssistantRunList };
  list_local_assistant_suggestions: { args: undefined; result: LocalAssistantSuggestionList };
  dismiss_local_assistant_suggestion: {
    args: { suggestionId: string };
    result: LocalAssistantSuggestion;
  };
  list_advisory_notes: { args: undefined; result: AdvisoryNoteList };
  set_advisory_note_status: { args: { input: SetAdvisoryNoteStatusInput }; result: AdvisoryNote };
  scan_editorial_signals: { args: undefined; result: ScanEditorialSignalsResult };
  list_editorial_signals: {
    args: { input: ListEditorialSignalsInput };
    result: EditorialSignalList;
  };
  resolve_editorial_signal: {
    args: { input: ResolveEditorialSignalInput };
    result: EditorialSignal;
  };
  export_project_archive: { args: undefined; result: ProjectArchiveExportResult };
  inspect_project_archive: { args: { path: string }; result: ProjectArchivePreview };
  import_project_archive: {
    args: { input: ImportProjectArchiveInput };
    result: ProjectArchiveImportResult;
  };
  load_document: { args: { documentId: string }; result: DocumentContent };
  save_draft: { args: { input: SaveDraftInput }; result: SaveDraftResult };
  discard_draft: { args: { documentId: string }; result: null };
  commit_revision: { args: { input: CommitRevisionInput }; result: RevisionSummary };
  list_revisions: { args: { documentId: string }; result: RevisionSummary[] };
  get_revision_content: { args: { revisionId: string }; result: RevisionContent };
  create_snapshot: { args: { input: CreateSnapshotInput }; result: SnapshotSummary };
  list_snapshots: { args: { documentId: string }; result: SnapshotSummary[] };
  restore_snapshot: { args: { snapshotId: string }; result: DocumentContent };
  list_entities: { args: { filter: EntityFilter }; result: EntitySummary[] };
  get_entity: { args: { entityId: string }; result: EntityDetail };
  create_entity: { args: { input: CreateEntityInput }; result: EntitySummary };
  update_entity: { args: { input: UpdateEntityInput }; result: EntitySummary };
  archive_entity: { args: { entityId: string }; result: null };
  add_entity_alias: { args: { input: AddEntityAliasInput }; result: EntityAlias };
  remove_entity_alias: { args: { aliasId: string }; result: null };
  create_fact: { args: { input: CreateFactInput }; result: EntityFact };
  update_fact: { args: { input: UpdateFactInput }; result: EntityFact };
  review_fact: { args: { input: ReviewFactInput }; result: EntityFact };
  link_fact_evidence: { args: { input: LinkEvidenceInput }; result: EntityFact };
  unlink_fact_evidence: { args: { factId: string; evidenceId: string }; result: EntityFact };
  list_committed_blocks: {
    args: { documentId: string; revisionId: string | null };
    result: CommittedBlocks;
  };
  list_entity_relationships: { args: { entityId: string }; result: EntityRelationships };
  create_relationship: { args: { input: CreateRelationshipInput }; result: EntityRelationship };
  update_relationship: { args: { input: UpdateRelationshipInput }; result: EntityRelationship };
  review_relationship: { args: { input: ReviewRelationshipInput }; result: EntityRelationship };
  archive_relationship: { args: { relationshipId: string }; result: null };
  link_relationship_evidence: {
    args: { input: LinkRelationshipEvidenceInput };
    result: EntityRelationship;
  };
  unlink_relationship_evidence: {
    args: { relationshipId: string; evidenceId: string };
    result: EntityRelationship;
  };
  get_narrative_structure: { args: undefined; result: NarrativeStructure };
  get_story_map: { args: undefined; result: StoryMap };
  get_location_map: { args: undefined; result: LocationMap };
  save_location_map_placement: {
    args: { input: SaveLocationMapPlacementInput };
    result: LocationMapPlacement;
  };
  clear_location_map_placement: { args: { entityId: string }; result: null };
  create_narrative_frame: {
    args: { input: CreateNarrativeFrameInput };
    result: NarrativeFrame;
  };
  update_narrative_frame: {
    args: { input: UpdateNarrativeFrameInput };
    result: NarrativeFrame;
  };
  set_default_narrative_frame: { args: { frameId: string }; result: NarrativeFrame };
  archive_narrative_frame: { args: { frameId: string }; result: null };
  create_narrative_timeline: {
    args: { input: CreateNarrativeTimelineInput };
    result: NarrativeTimeline;
  };
  update_narrative_timeline: {
    args: { input: UpdateNarrativeTimelineInput };
    result: NarrativeTimeline;
  };
  archive_narrative_timeline: { args: { timelineId: string }; result: null };
  get_world_profile: { args: { entityId: string }; result: WorldProfile | null };
  create_world_profile: { args: { input: CreateWorldProfileInput }; result: WorldProfile };
  update_world_profile: { args: { input: UpdateWorldProfileInput }; result: WorldProfile };
  review_world_profile: { args: { input: ReviewWorldProfileInput }; result: WorldProfile };
  archive_world_profile: { args: { profileId: string }; result: null };
  link_world_profile_evidence: {
    args: { input: LinkWorldProfileEvidenceInput };
    result: WorldProfile;
  };
  unlink_world_profile_evidence: {
    args: { profileId: string; evidenceId: string };
    result: WorldProfile;
  };
  get_character_profile: { args: { entityId: string }; result: CharacterProfile | null };
  save_character_profile: {
    args: { input: SaveCharacterProfileInput };
    result: CharacterProfile;
  };
  link_character_profile_evidence: {
    args: { input: LinkCharacterProfileEvidenceInput };
    result: CharacterProfile;
  };
  unlink_character_profile_evidence: {
    args: { profileId: string; evidenceId: string };
    result: CharacterProfile;
  };
  list_character_states: { args: { entityId: string }; result: CharacterState[] };
  list_character_knowledge: { args: { entityId: string }; result: CharacterKnowledge[] };
  save_character_knowledge: {
    args: { input: SaveCharacterKnowledgeInput };
    result: CharacterKnowledge;
  };
  review_character_knowledge: {
    args: { input: ReviewCharacterKnowledgeInput };
    result: CharacterKnowledge;
  };
  archive_character_knowledge: { args: { knowledgeId: string }; result: null };
  link_character_knowledge_evidence: {
    args: { input: LinkCharacterKnowledgeEvidenceInput };
    result: CharacterKnowledge;
  };
  unlink_character_knowledge_evidence: {
    args: { knowledgeId: string; evidenceId: string };
    result: CharacterKnowledge;
  };
  list_world_transitions: {
    args: { entityId?: string | null; eventId?: string | null };
    result: WorldTransition[];
  };
  save_world_transition: {
    args: { input: SaveWorldTransitionInput };
    result: WorldTransition;
  };
  review_world_transition: {
    args: { input: ReviewWorldTransitionInput };
    result: WorldTransition;
  };
  archive_world_transition: {
    args: { transitionId: string };
    result: null;
  };
  link_world_transition_evidence: {
    args: { input: LinkWorldTransitionEvidenceInput };
    result: WorldTransition;
  };
  unlink_world_transition_evidence: {
    args: { transitionId: string; evidenceId: string };
    result: WorldTransition;
  };
  list_world_rules: { args: undefined; result: WorldRule[] };
  save_world_rule: { args: { input: SaveWorldRuleInput }; result: WorldRule };
  review_world_rule: { args: { input: ReviewWorldRuleInput }; result: WorldRule };
  archive_world_rule: { args: { ruleId: string }; result: null };
  save_world_rule_exception: {
    args: { input: SaveWorldRuleExceptionInput };
    result: WorldRule;
  };
  archive_world_rule_exception: {
    args: { exceptionId: string };
    result: WorldRule;
  };
  save_world_rule_interpretation: {
    args: { input: SaveWorldRuleInterpretationInput };
    result: WorldRule;
  };
  archive_world_rule_interpretation: {
    args: { interpretationId: string };
    result: WorldRule;
  };
  link_world_rule_evidence: {
    args: { input: LinkWorldRuleEvidenceInput };
    result: WorldRule;
  };
  unlink_world_rule_evidence: {
    args: { ruleId: string; evidenceId: string };
    result: WorldRule;
  };
  list_world_rule_suggestions: {
    args: { entityId: string | null; eventId: string | null };
    result: WorldRuleSuggestion[];
  };
  list_social_responses: {
    args: { eventId: string | null; entityId: string | null };
    result: SocialResponse[];
  };
  save_social_response: {
    args: { input: SaveSocialResponseInput };
    result: SocialResponse;
  };
  review_social_response: {
    args: { input: ReviewSocialResponseInput };
    result: SocialResponse;
  };
  archive_social_response: { args: { responseId: string }; result: null };
  link_social_response_evidence: {
    args: { input: LinkSocialResponseEvidenceInput };
    result: SocialResponse;
  };
  unlink_social_response_evidence: {
    args: { responseId: string; evidenceId: string };
    result: SocialResponse;
  };
  list_visual_assets: { args: undefined; result: VisualAsset[] };
  import_visual_asset: { args: { input: ImportVisualAssetInput }; result: VisualAsset };
  update_visual_asset: { args: { input: UpdateVisualAssetInput }; result: VisualAsset };
  set_visual_asset_lifecycle: {
    args: { input: SetVisualAssetLifecycleInput };
    result: VisualAsset;
  };
  review_visual_asset_publication: {
    args: { input: ReviewVisualAssetPublicationInput };
    result: VisualAsset;
  };
  get_visual_asset_content: { args: { assetId: string }; result: VisualAssetContent };
  list_visual_boards: { args: undefined; result: VisualBoard[] };
  create_visual_board: { args: { input: CreateVisualBoardInput }; result: VisualBoard };
  update_visual_board: { args: { input: UpdateVisualBoardInput }; result: VisualBoard };
  delete_visual_board: { args: { boardId: string }; result: null };
  add_visual_board_item: { args: { input: AddVisualBoardItemInput }; result: VisualBoard };
  update_visual_board_item: {
    args: { input: UpdateVisualBoardItemInput };
    result: VisualBoard;
  };
  move_visual_board_item: {
    args: { input: MoveVisualBoardItemInput };
    result: VisualBoard;
  };
  remove_visual_board_item: { args: { itemId: string }; result: VisualBoard };
  list_meaning_records: { args: undefined; result: MeaningRecord[] };
  save_meaning_record: { args: { input: SaveMeaningRecordInput }; result: MeaningRecord };
  review_meaning_record: { args: { input: ReviewMeaningRecordInput }; result: MeaningRecord };
  archive_meaning_record: { args: { meaningRecordId: string }; result: null };
  link_meaning_record_evidence: {
    args: { input: LinkMeaningRecordEvidenceInput };
    result: MeaningRecord;
  };
  unlink_meaning_record_evidence: {
    args: { meaningRecordId: string; evidenceId: string };
    result: MeaningRecord;
  };
  list_research_notes: { args: undefined; result: ResearchNote[] };
  save_research_note: { args: { input: SaveResearchNoteInput }; result: ResearchNote };
  archive_research_note: { args: { noteId: string }; result: null };
  list_research_sources: { args: undefined; result: ResearchSource[] };
  save_research_source: { args: { input: SaveResearchSourceInput }; result: ResearchSource };
  archive_research_source: { args: { sourceId: string }; result: null };
  get_publication_settings: { args: undefined; result: PublicationSettings };
  save_publication_settings: {
    args: { input: SavePublicationSettingsInput };
    result: PublicationSettings;
  };
  get_publication_preflight: { args: undefined; result: PublicationPreflight };
  get_canon_review_summary: { args: undefined; result: CanonReviewSummary };
  list_canon_review_items: {
    args: { input: ListCanonReviewItemsInput };
    result: CanonReviewItemList;
  };
  list_reader_reveals: { args: undefined; result: ReaderReveal[] };
  save_reader_reveal: { args: { input: SaveReaderRevealInput }; result: ReaderReveal };
  archive_reader_reveal: { args: { revealId: string }; result: null };
  save_character_state: {
    args: { input: SaveCharacterStateInput };
    result: CharacterState;
  };
  archive_character_state: { args: { stateId: string }; result: null };
  link_character_state_evidence: {
    args: { input: LinkCharacterStateEvidenceInput };
    result: CharacterState;
  };
  unlink_character_state_evidence: {
    args: { stateId: string; evidenceId: string };
    result: CharacterState;
  };
  list_scenes: { args: { documentId: string | null }; result: Scene[] };
  create_scene: { args: { input: CreateSceneInput }; result: Scene };
  update_scene: { args: { input: UpdateSceneInput }; result: Scene };
  review_scene: { args: { input: ReviewSceneInput }; result: Scene };
  archive_scene: { args: { sceneId: string }; result: null };
  link_scene_participant: { args: { input: LinkSceneParticipantInput }; result: Scene };
  unlink_scene_participant: {
    args: { sceneId: string; entityId: string };
    result: Scene;
  };
  list_events: { args: undefined; result: NarrativeEvent[] };
  create_event: { args: { input: CreateEventInput }; result: NarrativeEvent };
  update_event: { args: { input: UpdateEventInput }; result: NarrativeEvent };
  review_event: { args: { input: ReviewEventInput }; result: NarrativeEvent };
  archive_event: { args: { eventId: string }; result: null };
  link_event_scene: { args: { input: LinkEventSceneInput }; result: NarrativeEvent };
  unlink_event_scene: { args: { eventId: string; sceneId: string }; result: NarrativeEvent };
  link_event_participant: {
    args: { input: LinkEventParticipantInput };
    result: NarrativeEvent;
  };
  unlink_event_participant: {
    args: { eventId: string; entityId: string };
    result: NarrativeEvent;
  };
  link_event_evidence: { args: { input: LinkEventEvidenceInput }; result: NarrativeEvent };
  unlink_event_evidence: {
    args: { eventId: string; evidenceId: string };
    result: NarrativeEvent;
  };
}

export async function command<K extends keyof CommandMap>(
  name: K,
  args?: CommandMap[K]["args"],
): Promise<CommandMap[K]["result"]> {
  try {
    if (isDesktop) {
      return await invoke<CommandMap[K]["result"]>(name, args);
    }
    const { mockInvoke } = await import("@/lib/mock/mock-backend");
    return (await mockInvoke(name, args)) as CommandMap[K]["result"];
  } catch (error) {
    throw toIpcError(error);
  }
}

export type LocalAssistantStreamEvent =
  | { type: "chunk"; payload: LocalAssistantChunkEvent }
  | { type: "complete"; payload: LocalAssistantRunEvent };

export function subscribeLocalAssistantEvents(
  handler: (event: LocalAssistantStreamEvent) => void,
): () => void {
  let disposed = false;
  let unsubscribe: (() => void) | undefined;
  if (isDesktop) {
    void (async () => {
      const unlistenChunk = await listen<LocalAssistantChunkEvent>(
        "local-assistant-chunk",
        (event) => handler({ type: "chunk", payload: event.payload }),
      );
      const unlistenComplete = await listen<LocalAssistantRunEvent>(
        "local-assistant-complete",
        (event) => handler({ type: "complete", payload: event.payload }),
      );
      if (disposed) {
        unlistenChunk();
        unlistenComplete();
        return;
      }
      unsubscribe = () => {
        unlistenChunk();
        unlistenComplete();
      };
    })();
  } else {
    void import("@/lib/mock/local-assistant").then((module) => {
      if (disposed) return;
      unsubscribe = module.subscribeMockLocalAssistantEvents(handler);
    });
  }
  return () => {
    disposed = true;
    unsubscribe?.();
    unsubscribe = undefined;
  };
}

export const queryKeys = {
  currentProject: ["current-project"] as const,
  recentProjects: ["recent-projects"] as const,
  archivedProjects: ["archived-projects"] as const,
  appInfo: ["app-info"] as const,
  workspace: ["workspace"] as const,
  document: (documentId: string) => ["document", documentId] as const,
  revisions: (documentId: string) => ["revisions", documentId] as const,
  revisionContent: (revisionId: string) => ["revision-content", revisionId] as const,
  snapshots: (documentId: string) => ["snapshots", documentId] as const,
  projectHealth: ["project-health"] as const,
  projectStyleProfile: ["project-style-profile"] as const,
  entityMentions: (status: string | null, documentId: string | null) =>
    ["entity-mentions", status, documentId] as const,
  sceneEventProposals: (kind: string | null, status: string | null, documentId: string | null) =>
    ["scene-event-proposals", kind, status, documentId] as const,
  dialogueAttributions: (status: string | null, documentId: string | null) =>
    ["dialogue-attributions", status, documentId] as const,
  reviewQueue: (input: ReviewQueueInput) => ["review-queue", input] as const,
  continuityFindings: (input: ListContinuityFindingsInput) =>
    ["continuity-findings", input] as const,
  search: (input: SearchInput) => ["search", input] as const,
  entities: (query: string, kind: string | null) => ["entities", query, kind] as const,
  entity: (entityId: string) => ["entity", entityId] as const,
  relationships: (entityId: string) => ["relationships", entityId] as const,
  narrativeStructure: ["narrativeStructure"] as const,
  storyMap: ["story-map"] as const,
  locationMap: ["location-map"] as const,
  editorialBrief: (projectId: string) => ["editorial-brief", projectId] as const,
  contextPackage: (projectId: string, input: ContextPackageInput) =>
    ["context-package", projectId, input] as const,
  localAssistantSettings: ["local-assistant-settings"] as const,
  localAssistantTemplates: ["local-assistant-templates"] as const,
  localAssistantPermission: (projectId: string) =>
    ["local-assistant-permission", projectId] as const,
  localAssistantRuns: (projectId: string) => ["local-assistant-runs", projectId] as const,
  localAssistantSuggestions: (projectId: string) =>
    ["local-assistant-suggestions", projectId] as const,
  advisoryNotes: (projectId: string) => ["advisory-notes", projectId] as const,
  editorialSignals: (input: ListEditorialSignalsInput) => ["editorial-signals", input] as const,
  projectArchivePreview: (path: string) => ["project-archive-preview", path] as const,
  worldProfile: (entityId: string) => ["world-profile", entityId] as const,
  characterProfile: (entityId: string) => ["character-profile", entityId] as const,
  characterStates: (entityId: string) => ["character-states", entityId] as const,
  characterKnowledge: (entityId: string) => ["character-knowledge", entityId] as const,
  readerReveals: ["reader-reveals"] as const,
  worldTransitions: (entityId: string | null, eventId: string | null) =>
    ["world-transitions", entityId, eventId] as const,
  worldRules: ["world-rules"] as const,
  meaningRecords: ["meaning-records"] as const,
  researchNotes: ["research-notes"] as const,
  researchSources: ["research-sources"] as const,
  publicationSettings: ["publication-settings"] as const,
  publicationPreflight: ["publication-preflight"] as const,
  visualAssets: ["visual-assets"] as const,
  visualBoards: ["visual-boards"] as const,
  visualAssetContent: (assetId: string) => ["visual-asset-content", assetId] as const,
  canonReviewSummary: ["canon-review-summary"] as const,
  canonReviewItems: (
    filter: string | null,
    category: string | null,
    limit: number,
    offset: number,
  ) => ["canon-review-items", filter, category, limit, offset] as const,
  worldRuleSuggestions: (entityId: string | null, eventId: string | null) =>
    ["world-rule-suggestions", entityId, eventId] as const,
  socialResponses: (eventId: string | null, entityId: string | null) =>
    ["social-responses", eventId, entityId] as const,
  scenes: (documentId: string | null) => ["scenes", documentId] as const,
  events: ["events"] as const,
  committedBlocks: (documentId: string, revisionId: string) =>
    ["committed-blocks", documentId, revisionId] as const,
};

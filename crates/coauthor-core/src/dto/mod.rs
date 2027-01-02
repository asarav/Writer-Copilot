use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::error::CoreError;
use crate::domain::narrative::{
    AnchorStatus, EntityKind, FactFrame, FactOrigin, FactReviewStatus, FactValueType,
    RelationshipDirection, RelationshipReviewStatus,
};
use crate::domain::narrative_structure::TimelineKind;
use crate::domain::project::CURRENT_SCHEMA_VERSION;
use crate::domain::style_profile::{NarrativeDistance, NarrativeTense, PointOfView};
use crate::domain::world_profiles::WorldProfileKind;

mod archive;
pub use archive::*;

mod character;
pub use character::*;

mod canon_review;
pub use canon_review::*;

mod continuity;
pub use continuity::*;

mod dialogue_attribution;
pub use dialogue_attribution::*;

mod context_package;
pub use context_package::*;

mod editorial_brief;
pub use editorial_brief::*;

mod editorial_signals;
pub use editorial_signals::*;

mod record_search;
pub use record_search::*;

mod batch_review;
pub use batch_review::*;

mod project_lifecycle;

mod publication;
pub use project_lifecycle::*;
pub use publication::*;

mod entity_mentions;
pub use entity_mentions::*;

mod knowledge;
pub use knowledge::*;

mod local_assistant;
pub use local_assistant::*;

mod advisory_notes;
pub use advisory_notes::*;

mod location_maps;
pub use location_maps::*;

mod meaning;
pub use meaning::*;

mod research;
pub use research::*;

mod social_responses;
pub use social_responses::*;
mod world_rules;
pub use world_rules::*;
mod world_transitions;
pub use world_transitions::*;

mod visual_assets;
pub use visual_assets::*;

mod visual_boards;
pub use visual_boards::*;

mod scene_extraction;
pub use scene_extraction::*;

mod review_queue;
pub use review_queue::*;

mod search;
pub use search::*;

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub schema_version: u32,
    pub platform: String,
}

impl AppInfo {
    pub fn current() -> Self {
        Self {
            name: "Coauthor".to_string(),
            version: env!("CARGO_PKG_VERSION").to_string(),
            schema_version: CURRENT_SCHEMA_VERSION,
            platform: std::env::consts::OS.to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CreateProjectInput {
    pub parent_directory: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ProjectSummary {
    pub id: String,
    pub name: String,
    pub path: String,
    pub schema_version: u32,
    pub created_at: String,
    pub updated_at: String,
    pub book_count: u32,
    pub document_count: u32,
    pub word_count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct RecentProject {
    pub id: String,
    pub name: String,
    pub path: String,
    pub last_opened_at: String,
    pub available: bool,
    pub archived: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum HealthStatus {
    Ok,
    Warning,
    Error,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ProjectHealthCheck {
    pub id: String,
    pub label: String,
    pub status: HealthStatus,
    pub detail: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ProjectHealth {
    pub status: HealthStatus,
    pub checked_at: String,
    pub checks: Vec<ProjectHealthCheck>,
}

// --- Manuscript contracts ---------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct BookSummary {
    pub id: String,
    pub title: String,
    pub position: u32,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct DocumentSummary {
    pub id: String,
    pub book_id: String,
    pub parent_id: Option<String>,
    pub kind: String,
    pub title: String,
    pub position: u32,
    pub word_count: u32,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct WorkspaceSnapshot {
    pub project: ProjectSummary,
    pub books: Vec<BookSummary>,
    pub documents: Vec<DocumentSummary>,
    pub archived_documents: Vec<ArchivedDocumentSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ArchivedDocumentSummary {
    pub document: DocumentSummary,
    pub book_title: String,
    pub archived_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct DocumentContent {
    pub document_id: String,
    pub book_id: String,
    pub kind: String,
    pub title: String,
    pub content_json: String,
    pub revision_id: Option<String>,
    pub revision_number: u32,
    pub word_count: u32,
    pub recovered: bool,
    pub recovered_at: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SaveDraftInput {
    pub document_id: String,
    pub content_json: String,
    pub base_revision_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SaveDraftResult {
    pub saved_at: String,
    pub word_count: u32,
    pub content_hash: String,
    pub pending_recovery: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CommitRevisionInput {
    pub document_id: String,
    pub content_json: String,
    pub base_revision_id: Option<String>,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct RevisionSummary {
    pub id: String,
    pub document_id: String,
    pub revision_number: u32,
    pub word_count: u32,
    pub reason: String,
    pub content_hash: String,
    pub created_at: String,
    pub is_current: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct RevisionContent {
    pub id: String,
    pub document_id: String,
    pub revision_number: u32,
    pub word_count: u32,
    pub reason: String,
    pub created_at: String,
    pub content_json: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SnapshotSummary {
    pub id: String,
    pub document_id: String,
    pub name: String,
    pub revision_id: String,
    pub revision_number: u32,
    pub word_count: u32,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CreateBookInput {
    pub title: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CreateDocumentInput {
    pub book_id: String,
    pub parent_id: Option<String>,
    pub kind: String,
    pub title: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct RenameDocumentInput {
    pub document_id: String,
    pub title: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReorderDocumentInput {
    pub document_id: String,
    /// One of `up` or `down`.
    pub direction: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CreateSnapshotInput {
    pub document_id: String,
    pub name: String,
    pub revision_id: Option<String>,
}

// --- Import and export contracts -------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ImportPreview {
    pub path: String,
    pub format: String,
    pub title: String,
    pub headings: Vec<String>,
    pub word_count: u32,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ImportManuscriptInput {
    pub path: String,
    pub book_id: Option<String>,
    pub title: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ImportResult {
    pub document: DocumentSummary,
    pub revision: RevisionSummary,
    pub source_copy_path: String,
    pub format: String,
    pub word_count: u32,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ExportProjectInput {
    /// One of `markdown`, `text`, `docx`, `pdf`, or `epub`.
    pub format: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ExportResult {
    pub path: String,
    pub format: String,
    pub document_count: u32,
    pub word_count: u32,
    pub warnings: Vec<String>,
}

// --- Narrative entity and evidence contracts -------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct EntityFilter {
    pub query: Option<String>,
    pub kind: Option<EntityKind>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct EntitySummary {
    pub id: String,
    pub kind: EntityKind,
    pub name: String,
    pub description: String,
    pub status: String,
    pub alias_count: u32,
    pub fact_count: u32,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct EntityReference {
    pub id: String,
    pub name: String,
    pub kind: EntityKind,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct EntityAlias {
    pub id: String,
    pub entity_id: String,
    pub name: String,
    pub is_primary: bool,
    pub other_entities: Vec<EntityReference>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct EntityEvidence {
    pub id: String,
    pub document_id: String,
    pub document_title: String,
    pub revision_id: String,
    pub revision_number: u32,
    pub block_index: u32,
    pub block_id: String,
    pub excerpt: String,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
    pub status: AnchorStatus,
    pub stale_reason: Option<String>,
    pub is_current_revision: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct EntityFact {
    pub id: String,
    pub subject_entity_id: String,
    pub predicate: String,
    pub object_entity_id: Option<String>,
    pub object_entity_name: Option<String>,
    pub object_value: Option<String>,
    pub value_type: FactValueType,
    pub frame: FactFrame,
    pub timeline: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
    pub temporal_note: Option<String>,
    pub origin: FactOrigin,
    pub review_status: FactReviewStatus,
    pub review_note: String,
    pub confidence: Option<f64>,
    pub created_at: String,
    pub updated_at: String,
    pub reviewed_at: Option<String>,
    pub evidence: Vec<EntityEvidence>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct EntityDetail {
    pub entity: EntitySummary,
    pub aliases: Vec<EntityAlias>,
    pub facts: Vec<EntityFact>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct RelationshipEntityRef {
    pub id: String,
    pub name: String,
    pub kind: EntityKind,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct WorldProfile {
    pub id: String,
    pub entity: EntityReference,
    pub kind: WorldProfileKind,
    pub parent: Option<EntityReference>,
    pub seat: Option<EntityReference>,
    pub summary: String,
    pub details: String,
    pub founded_label: Option<String>,
    pub dissolved_label: Option<String>,
    pub review_status: FactReviewStatus,
    pub review_note: String,
    pub created_at: String,
    pub updated_at: String,
    pub reviewed_at: Option<String>,
    pub archived_at: Option<String>,
    pub evidence: Vec<EntityEvidence>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CreateWorldProfileInput {
    pub entity_id: String,
    pub parent_entity_id: Option<String>,
    pub seat_entity_id: Option<String>,
    pub summary: Option<String>,
    pub details: Option<String>,
    pub founded_label: Option<String>,
    pub dissolved_label: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct UpdateWorldProfileInput {
    pub profile_id: String,
    pub parent_entity_id: Option<String>,
    pub seat_entity_id: Option<String>,
    pub summary: Option<String>,
    pub details: Option<String>,
    pub founded_label: Option<String>,
    pub dissolved_label: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReviewWorldProfileInput {
    pub profile_id: String,
    pub status: FactReviewStatus,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LinkWorldProfileEvidenceInput {
    pub profile_id: String,
    pub document_id: String,
    pub revision_id: String,
    pub block_index: u32,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ProjectStyleProfile {
    pub project_id: String,
    pub audience: String,
    pub genres: Vec<String>,
    pub point_of_view: PointOfView,
    pub tense: NarrativeTense,
    pub narrative_distance: NarrativeDistance,
    pub voice_notes: String,
    pub style_preferences: String,
    pub avoid_list: String,
    pub content_boundaries: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct UpdateProjectStyleProfileInput {
    pub audience: String,
    pub genres: Vec<String>,
    pub point_of_view: PointOfView,
    pub tense: NarrativeTense,
    pub narrative_distance: NarrativeDistance,
    pub voice_notes: String,
    pub style_preferences: String,
    pub avoid_list: String,
    pub content_boundaries: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct EntityRelationship {
    pub id: String,
    pub source: RelationshipEntityRef,
    pub target: RelationshipEntityRef,
    pub relation_kind: String,
    pub label: String,
    pub inverse_label: Option<String>,
    pub direction: RelationshipDirection,
    pub frame: FactFrame,
    pub timeline: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
    pub confidence: Option<f64>,
    pub origin: FactOrigin,
    pub review_status: RelationshipReviewStatus,
    pub review_note: String,
    pub created_at: String,
    pub updated_at: String,
    pub reviewed_at: Option<String>,
    pub archived_at: Option<String>,
    pub evidence: Vec<EntityEvidence>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct EntityRelationships {
    pub outgoing: Vec<EntityRelationship>,
    pub incoming: Vec<EntityRelationship>,
    pub symmetric: Vec<EntityRelationship>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CreateEntityInput {
    pub name: String,
    pub kind: EntityKind,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct UpdateEntityInput {
    pub entity_id: String,
    pub name: String,
    pub kind: EntityKind,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct AddEntityAliasInput {
    pub entity_id: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CreateFactInput {
    pub subject_entity_id: String,
    pub predicate: String,
    pub object_entity_id: Option<String>,
    pub object_value: Option<String>,
    pub value_type: FactValueType,
    pub frame: FactFrame,
    pub timeline: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
    pub temporal_note: Option<String>,
    pub confidence: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct UpdateFactInput {
    pub fact_id: String,
    pub predicate: String,
    pub object_entity_id: Option<String>,
    pub object_value: Option<String>,
    pub value_type: FactValueType,
    pub frame: FactFrame,
    pub timeline: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
    pub temporal_note: Option<String>,
    pub confidence: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReviewFactInput {
    pub fact_id: String,
    pub status: FactReviewStatus,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LinkEvidenceInput {
    pub fact_id: String,
    pub document_id: String,
    pub revision_id: String,
    pub block_index: u32,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CreateRelationshipInput {
    pub source_entity_id: String,
    pub target_entity_id: String,
    pub relation_kind: String,
    pub label: String,
    pub inverse_label: Option<String>,
    pub direction: RelationshipDirection,
    pub frame: FactFrame,
    pub timeline: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
    pub confidence: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct UpdateRelationshipInput {
    pub relationship_id: String,
    pub target_entity_id: String,
    pub relation_kind: String,
    pub label: String,
    pub inverse_label: Option<String>,
    pub direction: RelationshipDirection,
    pub frame: FactFrame,
    pub timeline: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
    pub confidence: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReviewRelationshipInput {
    pub relationship_id: String,
    pub status: RelationshipReviewStatus,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LinkRelationshipEvidenceInput {
    pub relationship_id: String,
    pub document_id: String,
    pub revision_id: String,
    pub block_index: u32,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct NarrativeFrame {
    pub id: String,
    pub parent_id: Option<String>,
    pub label: String,
    pub kind: FactFrame,
    pub description: String,
    pub sort_order: u32,
    pub is_default: bool,
    pub created_at: String,
    pub updated_at: String,
    pub archived_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct NarrativeTimeline {
    pub id: String,
    pub parent_id: Option<String>,
    pub label: String,
    pub kind: TimelineKind,
    pub description: String,
    pub sort_order: u32,
    pub created_at: String,
    pub updated_at: String,
    pub archived_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct NarrativeStructure {
    pub frames: Vec<NarrativeFrame>,
    pub timelines: Vec<NarrativeTimeline>,
    pub default_frame_id: String,
}

/// Read-only snapshot derived from active story records. It stores no layout,
/// coordinates, or inferred edges.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct StoryMap {
    pub frames: Vec<NarrativeFrame>,
    pub timelines: Vec<NarrativeTimeline>,
    pub default_frame_id: String,
    pub entities: Vec<EntitySummary>,
    pub relationships: Vec<EntityRelationship>,
    pub scenes: Vec<Scene>,
    pub events: Vec<NarrativeEvent>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CreateNarrativeFrameInput {
    pub parent_id: Option<String>,
    pub label: String,
    pub kind: FactFrame,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct UpdateNarrativeFrameInput {
    pub frame_id: String,
    pub parent_id: Option<String>,
    pub label: String,
    pub kind: FactFrame,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CreateNarrativeTimelineInput {
    pub parent_id: Option<String>,
    pub label: String,
    pub kind: TimelineKind,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct UpdateNarrativeTimelineInput {
    pub timeline_id: String,
    pub parent_id: Option<String>,
    pub label: String,
    pub kind: TimelineKind,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct NarrativeOrder {
    pub story_order: Option<u32>,
    pub reveal_order: Option<u32>,
    pub manuscript_order: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct EventReference {
    pub id: String,
    pub title: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SceneReference {
    pub id: String,
    pub title: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct Scene {
    pub id: String,
    pub document_id: String,
    pub document_title: String,
    pub revision_id: String,
    pub revision_number: u32,
    pub start_block: u32,
    pub end_block: u32,
    pub title: String,
    pub summary: String,
    pub frame_id: String,
    pub timeline_id: Option<String>,
    pub location: Option<EntityReference>,
    pub participants: Vec<EntityReference>,
    pub events: Vec<EventReference>,
    pub order: NarrativeOrder,
    pub review_status: FactReviewStatus,
    pub review_note: String,
    pub anchor_status: AnchorStatus,
    pub stale_reason: Option<String>,
    pub is_current_revision: bool,
    pub created_at: String,
    pub updated_at: String,
    pub reviewed_at: Option<String>,
    pub archived_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct NarrativeEvent {
    pub id: String,
    pub title: String,
    pub summary: String,
    pub frame_id: String,
    pub timeline_id: Option<String>,
    pub location: Option<EntityReference>,
    pub time_label: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
    pub participants: Vec<EntityReference>,
    pub scenes: Vec<SceneReference>,
    pub evidence: Vec<EntityEvidence>,
    pub order: NarrativeOrder,
    pub review_status: FactReviewStatus,
    pub review_note: String,
    pub created_at: String,
    pub updated_at: String,
    pub reviewed_at: Option<String>,
    pub archived_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CreateSceneInput {
    pub document_id: String,
    pub revision_id: String,
    pub start_block: u32,
    pub end_block: u32,
    pub title: String,
    pub summary: Option<String>,
    pub frame_id: String,
    pub timeline_id: Option<String>,
    pub location_entity_id: Option<String>,
    pub order: NarrativeOrder,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct UpdateSceneInput {
    pub scene_id: String,
    pub document_id: String,
    pub revision_id: String,
    pub start_block: u32,
    pub end_block: u32,
    pub title: String,
    pub summary: Option<String>,
    pub frame_id: String,
    pub timeline_id: Option<String>,
    pub location_entity_id: Option<String>,
    pub order: NarrativeOrder,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReviewSceneInput {
    pub scene_id: String,
    pub status: FactReviewStatus,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LinkSceneParticipantInput {
    pub scene_id: String,
    pub entity_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CreateEventInput {
    pub title: String,
    pub summary: Option<String>,
    pub frame_id: String,
    pub timeline_id: Option<String>,
    pub location_entity_id: Option<String>,
    pub time_label: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
    pub order: NarrativeOrder,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct UpdateEventInput {
    pub event_id: String,
    pub title: String,
    pub summary: Option<String>,
    pub frame_id: String,
    pub timeline_id: Option<String>,
    pub location_entity_id: Option<String>,
    pub time_label: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
    pub order: NarrativeOrder,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReviewEventInput {
    pub event_id: String,
    pub status: FactReviewStatus,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LinkEventSceneInput {
    pub event_id: String,
    pub scene_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LinkEventParticipantInput {
    pub event_id: String,
    pub entity_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LinkEventEvidenceInput {
    pub event_id: String,
    pub document_id: String,
    pub revision_id: String,
    pub block_index: u32,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct DocumentBlock {
    pub block_id: String,
    pub block_index: u32,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CommittedBlocks {
    pub document_id: String,
    pub revision_id: String,
    pub revision_number: u32,
    pub blocks: Vec<DocumentBlock>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CommandError {
    pub code: String,
    pub message: String,
    pub details: Option<String>,
}

impl CommandError {
    pub fn new(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            code: code.into(),
            message: message.into(),
            details: None,
        }
    }
}

impl From<CoreError> for CommandError {
    fn from(error: CoreError) -> Self {
        Self {
            code: error.code().to_string(),
            message: error.to_string(),
            details: error.details(),
        }
    }
}

impl std::fmt::Display for CommandError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(formatter, "{}: {}", self.code, self.message)
    }
}

impl std::error::Error for CommandError {}

pub type CommandResult<T> = Result<T, CommandError>;

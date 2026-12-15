use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::entity_mentions::{MentionMatchKind, MentionStatus};
use crate::domain::narrative::EntityKind;

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct MentionCandidate {
    pub entity_id: String,
    pub entity_name: String,
    pub entity_kind: EntityKind,
    pub entity_description: String,
    pub match_kind: MentionMatchKind,
    pub entity_archived: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct EntityMention {
    pub id: String,
    pub document_id: String,
    pub document_title: String,
    pub revision_id: String,
    pub revision_number: u32,
    pub block_index: u32,
    pub block_id: String,
    pub char_start: u32,
    pub char_end: u32,
    pub surface: String,
    pub excerpt: String,
    pub excerpt_start: u32,
    pub status: MentionStatus,
    pub confirmed_entity_id: Option<String>,
    pub review_note: String,
    pub created_at: String,
    pub reviewed_at: Option<String>,
    pub candidates: Vec<MentionCandidate>,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct MentionCounts {
    pub unresolved: u32,
    pub candidate: u32,
    pub ambiguous: u32,
    pub confirmed: u32,
    pub rejected: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct EntityMentionList {
    pub items: Vec<EntityMention>,
    pub total: u32,
    pub limit: u32,
    pub offset: u32,
    pub counts: MentionCounts,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ListEntityMentionsInput {
    pub status: Option<MentionStatus>,
    pub document_id: Option<String>,
    pub limit: Option<u32>,
    pub offset: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ScanEntityMentionsResult {
    pub documents_scanned: u32,
    pub blocks_scanned: u32,
    pub mentions_created: u32,
    pub mentions_updated: u32,
    pub mentions_removed: u32,
    pub mentions_unresolved: u32,
    pub skipped_archived_documents: u32,
    pub scan_time_ms: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum MentionResolutionAction {
    Confirm,
    Reject,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ResolveEntityMentionInput {
    pub mention_id: String,
    pub action: MentionResolutionAction,
    pub entity_id: Option<String>,
    pub note: Option<String>,
}

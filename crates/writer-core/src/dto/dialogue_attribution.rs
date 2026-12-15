use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::dialogue_attribution::{DialogueBasis, DialogueStatus, DialogueTagPosition};
use crate::domain::entity_mentions::MentionMatchKind;
use crate::domain::narrative::EntityKind;

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct DialogueSpeakerCandidate {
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
pub struct DialogueAttribution {
    pub id: String,
    pub document_id: String,
    pub document_title: String,
    pub revision_id: String,
    pub revision_number: u32,
    pub block_index: u32,
    pub block_id: String,
    pub quote_char_start: u32,
    pub quote_char_end: u32,
    pub quote_text: String,
    pub excerpt: String,
    pub excerpt_start: u32,
    pub status: DialogueStatus,
    pub speaker_entity_id: Option<String>,
    pub speaker_name: Option<String>,
    pub addressee_entity_id: Option<String>,
    pub addressee_name: Option<String>,
    pub tag_verb: String,
    pub tag_position: DialogueTagPosition,
    pub basis: DialogueBasis,
    pub explanation: String,
    pub review_note: String,
    pub created_at: String,
    pub reviewed_at: Option<String>,
    pub candidates: Vec<DialogueSpeakerCandidate>,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct DialogueAttributionCounts {
    pub unattributed: u32,
    pub candidate: u32,
    pub ambiguous: u32,
    pub confirmed: u32,
    pub rejected: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct DialogueAttributionList {
    pub items: Vec<DialogueAttribution>,
    pub total: u32,
    pub limit: u32,
    pub offset: u32,
    pub counts: DialogueAttributionCounts,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ListDialogueAttributionsInput {
    pub status: Option<DialogueStatus>,
    pub document_id: Option<String>,
    pub limit: Option<u32>,
    pub offset: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ScanDialogueAttributionsResult {
    pub documents_scanned: u32,
    pub blocks_scanned: u32,
    pub attributions_created: u32,
    pub attributions_updated: u32,
    pub attributions_removed: u32,
    pub unattributed: u32,
    pub ambiguous: u32,
    pub skipped_archived_documents: u32,
    pub unclosed_quotes_skipped: u32,
    pub long_quotes_skipped: u32,
    pub scan_time_ms: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum DialogueResolutionAction {
    Confirm,
    Reject,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ResolveDialogueAttributionInput {
    pub attribution_id: String,
    pub action: DialogueResolutionAction,
    pub speaker_entity_id: Option<String>,
    pub addressee_entity_id: Option<String>,
    pub note: Option<String>,
}

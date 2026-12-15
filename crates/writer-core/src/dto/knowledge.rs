use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::knowledge::{CharacterKnowledgeAccuracy, CharacterKnowledgeStance};
use crate::domain::narrative::{AnchorStatus, FactReviewStatus};
use crate::dto::EntityEvidence;

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReaderRevealReference {
    pub id: String,
    pub claim: String,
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
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CharacterKnowledge {
    pub id: String,
    pub character_entity_id: String,
    pub character_name: String,
    pub claim: String,
    pub normalized_claim: String,
    pub stance: CharacterKnowledgeStance,
    pub accuracy: CharacterKnowledgeAccuracy,
    pub frame_id: String,
    pub frame_label: String,
    pub timeline_id: Option<String>,
    pub timeline_label: Option<String>,
    pub event_id: Option<String>,
    pub event_title: Option<String>,
    pub time_label: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
    pub review_status: FactReviewStatus,
    pub review_note: String,
    pub reviewed_at: Option<String>,
    pub archived_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub evidence: Vec<EntityEvidence>,
    pub conflict_ids: Vec<String>,
    pub matching_reveals: Vec<ReaderRevealReference>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReaderRevealKnowledgeRef {
    pub id: String,
    pub character_entity_id: String,
    pub character_name: String,
    pub stance: CharacterKnowledgeStance,
    pub accuracy: CharacterKnowledgeAccuracy,
    pub review_status: FactReviewStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReaderReveal {
    pub id: String,
    pub claim: String,
    pub normalized_claim: String,
    pub document_id: String,
    pub document_title: String,
    pub revision_id: String,
    pub revision_number: u32,
    pub block_index: u32,
    pub block_id: String,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
    pub excerpt: String,
    pub status: AnchorStatus,
    pub stale_reason: Option<String>,
    pub is_current_revision: bool,
    pub created_at: String,
    pub updated_at: String,
    pub archived_at: Option<String>,
    pub matching_knowledge: Vec<ReaderRevealKnowledgeRef>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SaveCharacterKnowledgeInput {
    pub knowledge_id: Option<String>,
    pub entity_id: String,
    pub claim: String,
    pub stance: CharacterKnowledgeStance,
    pub accuracy: CharacterKnowledgeAccuracy,
    pub frame_id: String,
    pub timeline_id: Option<String>,
    pub event_id: Option<String>,
    pub time_label: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReviewCharacterKnowledgeInput {
    pub knowledge_id: String,
    pub status: FactReviewStatus,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LinkCharacterKnowledgeEvidenceInput {
    pub knowledge_id: String,
    pub document_id: String,
    pub revision_id: String,
    pub block_index: u32,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SaveReaderRevealInput {
    pub reveal_id: Option<String>,
    pub claim: String,
    pub document_id: String,
    pub revision_id: String,
    pub block_index: u32,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
}

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::character_profiles::CharacterStateKind;
use crate::dto::{EntityEvidence, EntityReference};

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CharacterProfile {
    pub id: String,
    pub entity: EntityReference,
    pub summary: String,
    pub temperament: String,
    pub values_notes: String,
    pub motivations: String,
    pub fears: String,
    pub strengths: String,
    pub weaknesses: String,
    pub behavior_patterns: String,
    pub speech_profile: String,
    pub physical_expression: String,
    pub social_behavior: String,
    pub created_at: String,
    pub updated_at: String,
    pub evidence: Vec<EntityEvidence>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SaveCharacterProfileInput {
    pub entity_id: String,
    pub summary: Option<String>,
    pub temperament: Option<String>,
    pub values_notes: Option<String>,
    pub motivations: Option<String>,
    pub fears: Option<String>,
    pub strengths: Option<String>,
    pub weaknesses: Option<String>,
    pub behavior_patterns: Option<String>,
    pub speech_profile: Option<String>,
    pub physical_expression: Option<String>,
    pub social_behavior: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CharacterState {
    pub id: String,
    pub character_entity_id: String,
    pub kind: CharacterStateKind,
    pub label: String,
    pub details: String,
    pub frame_id: String,
    pub frame_label: String,
    pub timeline_id: Option<String>,
    pub timeline_label: Option<String>,
    pub event_id: Option<String>,
    pub event_title: Option<String>,
    pub time_label: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub archived_at: Option<String>,
    pub evidence: Vec<EntityEvidence>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SaveCharacterStateInput {
    pub state_id: Option<String>,
    pub entity_id: String,
    pub kind: CharacterStateKind,
    pub label: String,
    pub details: Option<String>,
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
pub struct LinkCharacterProfileEvidenceInput {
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
pub struct LinkCharacterStateEvidenceInput {
    pub state_id: String,
    pub document_id: String,
    pub revision_id: String,
    pub block_index: u32,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
}

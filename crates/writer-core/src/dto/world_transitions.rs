use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::narrative::{EntityKind, FactReviewStatus};
use crate::domain::world_transitions::{
    WorldTransitionBasis, WorldTransitionCategory, WorldTransitionCertainty,
    WorldTransitionDirectness, WorldTransitionTiming,
};
use crate::dto::EntityEvidence;

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct WorldTransition {
    pub id: String,
    pub affected_entity_id: String,
    pub affected_entity_name: String,
    pub affected_entity_kind: EntityKind,
    pub event_id: String,
    pub event_title: String,
    pub frame_id: String,
    pub frame_label: String,
    pub timeline_id: Option<String>,
    pub timeline_label: Option<String>,
    pub prior_state: String,
    pub new_state: String,
    pub timing: WorldTransitionTiming,
    pub consequence_category: WorldTransitionCategory,
    pub directness: WorldTransitionDirectness,
    pub basis: WorldTransitionBasis,
    pub certainty: WorldTransitionCertainty,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
    pub review_status: FactReviewStatus,
    pub review_note: String,
    pub reviewed_at: Option<String>,
    pub archived_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub evidence: Vec<EntityEvidence>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SaveWorldTransitionInput {
    pub transition_id: Option<String>,
    pub affected_entity_id: String,
    pub event_id: String,
    pub frame_id: String,
    pub timeline_id: Option<String>,
    pub prior_state: String,
    pub new_state: String,
    pub timing: WorldTransitionTiming,
    pub consequence_category: WorldTransitionCategory,
    pub directness: WorldTransitionDirectness,
    pub basis: WorldTransitionBasis,
    pub certainty: WorldTransitionCertainty,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReviewWorldTransitionInput {
    pub transition_id: String,
    pub status: FactReviewStatus,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LinkWorldTransitionEvidenceInput {
    pub transition_id: String,
    pub document_id: String,
    pub revision_id: String,
    pub block_index: u32,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
}

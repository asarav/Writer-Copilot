use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::narrative::FactReviewStatus;
use crate::domain::social_responses::SocialResponseStance;
use crate::domain::world_rules::WorldRuleCertainty;
use crate::dto::EntityEvidence;

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SocialResponse {
    pub id: String,
    pub event_id: String,
    pub event_title: String,
    pub frame_id: String,
    pub frame_label: String,
    pub timeline_id: Option<String>,
    pub timeline_label: Option<String>,
    pub responder_entity_id: Option<String>,
    pub responder_entity_name: Option<String>,
    pub responder_label: String,
    pub parent_entity_id: Option<String>,
    pub parent_entity_name: Option<String>,
    pub stance: SocialResponseStance,
    pub summary: String,
    pub affected_population: Option<String>,
    pub incentives: Option<String>,
    pub information_access: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
    pub certainty: WorldRuleCertainty,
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
pub struct SaveSocialResponseInput {
    pub response_id: Option<String>,
    pub event_id: String,
    pub frame_id: String,
    pub timeline_id: Option<String>,
    pub responder_entity_id: Option<String>,
    pub responder_label: String,
    pub parent_entity_id: Option<String>,
    pub stance: SocialResponseStance,
    pub summary: String,
    pub affected_population: Option<String>,
    pub incentives: Option<String>,
    pub information_access: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
    pub certainty: WorldRuleCertainty,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReviewSocialResponseInput {
    pub response_id: String,
    pub status: FactReviewStatus,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LinkSocialResponseEvidenceInput {
    pub response_id: String,
    pub document_id: String,
    pub revision_id: String,
    pub block_index: u32,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
}

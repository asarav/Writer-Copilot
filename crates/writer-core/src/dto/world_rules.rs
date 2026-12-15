use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::narrative::FactReviewStatus;
use crate::domain::world_rules::{
    WorldRuleCertainty, WorldRuleKind, WorldRuleScope, WorldRuleSuggestionKind,
};
use crate::dto::EntityEvidence;

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct WorldRule {
    pub id: String,
    pub title: String,
    pub statement: String,
    pub kind: WorldRuleKind,
    pub scope: WorldRuleScope,
    pub scope_entity_id: Option<String>,
    pub scope_entity_name: Option<String>,
    pub scope_custom_text: Option<String>,
    pub frame_id: String,
    pub frame_label: String,
    pub timeline_id: Option<String>,
    pub timeline_label: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
    pub certainty: WorldRuleCertainty,
    pub review_status: FactReviewStatus,
    pub review_note: String,
    pub reviewed_at: Option<String>,
    pub archived_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub exceptions: Vec<WorldRuleException>,
    pub interpretations: Vec<WorldRuleInterpretation>,
    pub evidence: Vec<EntityEvidence>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct WorldRuleException {
    pub id: String,
    pub rule_id: String,
    pub description: String,
    pub scope_entity_id: Option<String>,
    pub scope_entity_name: Option<String>,
    pub event_id: Option<String>,
    pub event_title: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
    pub archived_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct WorldRuleInterpretation {
    pub id: String,
    pub rule_id: String,
    pub label: String,
    pub interpretation: String,
    pub source_entity_id: Option<String>,
    pub source_entity_name: Option<String>,
    pub certainty: WorldRuleCertainty,
    pub archived_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SaveWorldRuleInput {
    pub rule_id: Option<String>,
    pub title: String,
    pub statement: String,
    pub kind: WorldRuleKind,
    pub scope: WorldRuleScope,
    pub scope_entity_id: Option<String>,
    pub scope_custom_text: Option<String>,
    pub frame_id: String,
    pub timeline_id: Option<String>,
    pub certainty: WorldRuleCertainty,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReviewWorldRuleInput {
    pub rule_id: String,
    pub status: FactReviewStatus,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SaveWorldRuleExceptionInput {
    pub exception_id: Option<String>,
    pub rule_id: String,
    pub description: String,
    pub scope_entity_id: Option<String>,
    pub event_id: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SaveWorldRuleInterpretationInput {
    pub interpretation_id: Option<String>,
    pub rule_id: String,
    pub label: String,
    pub interpretation: String,
    pub source_entity_id: Option<String>,
    pub certainty: WorldRuleCertainty,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LinkWorldRuleEvidenceInput {
    pub rule_id: String,
    pub document_id: String,
    pub revision_id: String,
    pub block_index: u32,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct WorldRuleSuggestion {
    pub transition_id: String,
    pub kind: WorldRuleSuggestionKind,
    pub message: String,
    pub rule_id: Option<String>,
    pub rule_title: Option<String>,
}

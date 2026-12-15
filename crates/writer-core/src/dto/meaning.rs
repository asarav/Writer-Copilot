use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::meaning::{MeaningRecordKind, MeaningTargetKind};
use crate::domain::narrative::FactReviewStatus;
use crate::domain::world_rules::WorldRuleCertainty;
use crate::dto::EntityEvidence;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct MeaningTarget {
    pub kind: MeaningTargetKind,
    pub id: String,
    pub title: String,
    pub archived: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct MeaningRecord {
    pub id: String,
    pub kind: MeaningRecordKind,
    pub title: String,
    pub statement: String,
    pub labels: Vec<String>,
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
    pub targets: Vec<MeaningTarget>,
    pub evidence: Vec<EntityEvidence>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SaveMeaningTargetInput {
    pub kind: MeaningTargetKind,
    pub id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SaveMeaningRecordInput {
    pub meaning_record_id: Option<String>,
    pub kind: MeaningRecordKind,
    pub title: String,
    pub statement: String,
    pub labels: Vec<String>,
    pub frame_id: String,
    pub timeline_id: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
    pub certainty: WorldRuleCertainty,
    pub targets: Vec<SaveMeaningTargetInput>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReviewMeaningRecordInput {
    pub meaning_record_id: String,
    pub status: FactReviewStatus,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LinkMeaningRecordEvidenceInput {
    pub meaning_record_id: String,
    pub document_id: String,
    pub revision_id: String,
    pub block_index: u32,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
}

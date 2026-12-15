use serde::{Deserialize, Serialize};
use ts_rs::TS;

pub use crate::domain::continuity::{
    ContinuityRecordKind, ContinuityResolutionAction, ContinuityRule, ContinuityStatus,
    ContinuityStatusFilter,
};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ContinuityPassage {
    pub document_id: String,
    pub document_title: String,
    pub revision_id: String,
    pub revision_number: u32,
    pub block_index: u32,
    pub end_block: Option<u32>,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
    pub excerpt: String,
    pub is_current_revision: bool,
    pub is_stale: bool,
    pub stale_reason: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ContinuitySide {
    pub kind: ContinuityRecordKind,
    pub id: String,
    pub title: String,
    pub summary: String,
    pub frame_label: String,
    pub timeline_label: String,
    pub is_stale: bool,
    pub passages: Vec<ContinuityPassage>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ContinuityFinding {
    pub id: String,
    pub rule: ContinuityRule,
    pub status: ContinuityStatus,
    pub title: String,
    pub explanation: String,
    pub record_a_kind: ContinuityRecordKind,
    pub record_a_id: String,
    pub record_b_kind: ContinuityRecordKind,
    pub record_b_id: String,
    pub side_a: ContinuitySide,
    pub side_b: ContinuitySide,
    pub review_note: String,
    pub created_at: String,
    pub updated_at: String,
    pub reviewed_at: Option<String>,
    pub is_stale: bool,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ContinuityFindingCounts {
    pub open: u32,
    pub possible: u32,
    pub likely: u32,
    pub confirmed: u32,
    pub dismissed: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ContinuityFindingList {
    pub items: Vec<ContinuityFinding>,
    pub total: u32,
    pub limit: u32,
    pub offset: u32,
    pub counts: ContinuityFindingCounts,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ListContinuityFindingsInput {
    pub rule: Option<ContinuityRule>,
    pub status: Option<ContinuityStatusFilter>,
    pub limit: Option<u32>,
    pub offset: Option<u32>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ScanContinuityResult {
    pub created: u32,
    pub updated: u32,
    pub removed: u32,
    pub unchanged: u32,
    pub open: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ResolveContinuityFindingInput {
    pub finding_id: String,
    pub action: ContinuityResolutionAction,
    pub note: Option<String>,
}

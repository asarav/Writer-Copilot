use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::scene_extraction::{
    ProposalTitleBasis, SceneEventProposalKind, SceneEventProposalStatus,
};

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SceneEventProposal {
    pub id: String,
    pub kind: SceneEventProposalKind,
    pub document_id: String,
    pub document_title: String,
    pub revision_id: String,
    pub revision_number: u32,
    pub start_block: u32,
    pub end_block: u32,
    pub block_id: String,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
    pub title: String,
    pub summary: String,
    pub title_basis: ProposalTitleBasis,
    pub explanation: String,
    pub excerpt: String,
    pub excerpt_start: u32,
    pub status: SceneEventProposalStatus,
    pub confirmed_scene_id: Option<String>,
    pub confirmed_event_id: Option<String>,
    pub review_note: String,
    pub reviewed_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SceneEventProposalCounts {
    pub unreviewed: u32,
    pub confirmed: u32,
    pub rejected: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SceneEventProposalList {
    pub items: Vec<SceneEventProposal>,
    pub total: u32,
    pub limit: u32,
    pub offset: u32,
    pub counts: SceneEventProposalCounts,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ListSceneEventProposalsInput {
    pub kind: Option<SceneEventProposalKind>,
    pub status: Option<SceneEventProposalStatus>,
    pub document_id: Option<String>,
    pub limit: Option<u32>,
    pub offset: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ScanSceneEventProposalsResult {
    pub documents_scanned: u32,
    pub blocks_scanned: u32,
    pub scene_proposals_created: u32,
    pub scene_proposals_updated: u32,
    pub event_proposals_created: u32,
    pub event_proposals_updated: u32,
    pub proposals_removed: u32,
    pub skipped_archived_documents: u32,
    pub scan_time_ms: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum SceneEventProposalAction {
    Confirm,
    Reject,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ResolveSceneProposalInput {
    pub proposal_id: String,
    pub action: SceneEventProposalAction,
    pub title: Option<String>,
    pub summary: Option<String>,
    pub frame_id: Option<String>,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ResolveEventProposalInput {
    pub proposal_id: String,
    pub action: SceneEventProposalAction,
    pub title: Option<String>,
    pub summary: Option<String>,
    pub frame_id: Option<String>,
    pub note: Option<String>,
}

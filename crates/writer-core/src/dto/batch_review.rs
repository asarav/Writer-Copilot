use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::continuity::ContinuityResolutionAction;
use crate::dto::{ReviewQueueKind, SceneEventProposalAction};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum BatchReviewOutcomeStatus {
    Updated,
    Skipped,
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct BatchReviewItemInput {
    pub kind: ReviewQueueKind,
    pub id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct BatchResolveReviewItemsInput {
    pub items: Vec<BatchReviewItemInput>,
    pub action: SceneEventProposalAction,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct BatchReviewOutcome {
    pub kind: String,
    pub id: String,
    pub status: BatchReviewOutcomeStatus,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct BatchReviewResult {
    pub outcomes: Vec<BatchReviewOutcome>,
    pub updated: u32,
    pub skipped: u32,
    pub failed: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct BatchResolveContinuityFindingsInput {
    pub finding_ids: Vec<String>,
    pub action: ContinuityResolutionAction,
    pub note: Option<String>,
}

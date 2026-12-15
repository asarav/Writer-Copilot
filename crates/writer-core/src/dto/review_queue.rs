use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::dto::{DialogueAttribution, EntityMention, SceneEventProposal};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum ReviewQueueKind {
    Mention,
    Scene,
    Event,
    Dialogue,
}

impl ReviewQueueKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Mention => "mention",
            Self::Scene => "scene",
            Self::Event => "event",
            Self::Dialogue => "dialogue",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum ReviewQueueStatus {
    NeedsReview,
    Ambiguous,
    Confirmed,
    Rejected,
}

impl ReviewQueueStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::NeedsReview => "needs_review",
            Self::Ambiguous => "ambiguous",
            Self::Confirmed => "confirmed",
            Self::Rejected => "rejected",
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReviewQueueInput {
    pub kinds: Vec<ReviewQueueKind>,
    pub status: Option<ReviewQueueStatus>,
    pub document_id: Option<String>,
    pub older_than_days: Option<u32>,
    pub limit: Option<u32>,
    pub offset: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReviewQueueItem {
    pub kind: ReviewQueueKind,
    pub status: ReviewQueueStatus,
    pub id: String,
    pub document_id: String,
    pub document_title: String,
    pub revision_id: String,
    pub revision_number: u32,
    pub block_index: u32,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
    pub surface: String,
    pub excerpt: String,
    pub review_note: String,
    pub created_at: String,
    pub reviewed_at: Option<String>,
    pub mention: Option<EntityMention>,
    pub proposal: Option<SceneEventProposal>,
    pub dialogue: Option<DialogueAttribution>,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReviewQueueCounts {
    pub needs_review: u32,
    pub ambiguous: u32,
    pub confirmed: u32,
    pub rejected: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReviewQueueResponse {
    pub items: Vec<ReviewQueueItem>,
    pub total: u32,
    pub limit: u32,
    pub offset: u32,
    pub counts: ReviewQueueCounts,
}

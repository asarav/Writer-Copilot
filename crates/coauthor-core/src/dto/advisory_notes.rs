use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::local_assistant::LocalAssistantTemplateId;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum AdvisoryNoteStatus {
    Open,
    Intentional,
    Dismissed,
}

impl AdvisoryNoteStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Open => "open",
            Self::Intentional => "intentional",
            Self::Dismissed => "dismissed",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "open" => Some(Self::Open),
            "intentional" => Some(Self::Intentional),
            "dismissed" => Some(Self::Dismissed),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum AdvisoryAnchorKind {
    Manuscript,
    Record,
}

impl AdvisoryAnchorKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Manuscript => "manuscript",
            Self::Record => "record",
        }
    }

    pub fn parse(value: &str) -> Self {
        match value {
            "record" => Self::Record,
            _ => Self::Manuscript,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum AdvisoryAnchorState {
    Current,
    Stale,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct AdvisoryNoteAnchor {
    pub id: String,
    pub kind: AdvisoryAnchorKind,
    pub ordinal: u32,
    pub document_id: Option<String>,
    pub document_title: Option<String>,
    pub revision_id: Option<String>,
    pub revision_number: Option<u32>,
    pub block_index: Option<u32>,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
    pub record_id: Option<String>,
    pub record_kind: Option<String>,
    pub record_label: Option<String>,
    pub excerpt: String,
    pub excerpt_hash: Option<String>,
    pub state: AdvisoryAnchorState,
    pub stale_reason: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct AdvisoryNote {
    pub id: String,
    pub project_id: String,
    pub run_id: String,
    pub suggestion_id: String,
    pub template_id: LocalAssistantTemplateId,
    pub template_version: u32,
    pub title: String,
    pub observation: String,
    pub suggestion: String,
    pub dimension: Option<String>,
    pub alternatives: Option<String>,
    pub uncertainty: Option<String>,
    pub status: AdvisoryNoteStatus,
    pub created_at: String,
    pub updated_at: String,
    pub decided_at: Option<String>,
    pub anchors: Vec<AdvisoryNoteAnchor>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct AdvisoryNoteList {
    pub notes: Vec<AdvisoryNote>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SetAdvisoryNoteStatusInput {
    pub note_id: String,
    pub status: AdvisoryNoteStatus,
}

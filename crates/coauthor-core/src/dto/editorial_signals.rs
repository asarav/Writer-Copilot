use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum EditorialSignalRule {
    LongParagraph,
    LongSentence,
    RepeatedOpening,
    FillerPhrase,
    ClichePhrase,
    RepeatedPhrase,
    ChapterMetrics,
}

impl EditorialSignalRule {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::LongParagraph => "long_paragraph",
            Self::LongSentence => "long_sentence",
            Self::RepeatedOpening => "repeated_opening",
            Self::FillerPhrase => "filler_phrase",
            Self::ClichePhrase => "cliche_phrase",
            Self::RepeatedPhrase => "repeated_phrase",
            Self::ChapterMetrics => "chapter_metrics",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        Some(match value {
            "long_paragraph" => Self::LongParagraph,
            "long_sentence" => Self::LongSentence,
            "repeated_opening" => Self::RepeatedOpening,
            "filler_phrase" => Self::FillerPhrase,
            "cliche_phrase" => Self::ClichePhrase,
            "repeated_phrase" => Self::RepeatedPhrase,
            "chapter_metrics" => Self::ChapterMetrics,
            _ => return None,
        })
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum EditorialSignalStatus {
    Open,
    Intentional,
    Dismissed,
}

impl EditorialSignalStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Open => "open",
            Self::Intentional => "intentional",
            Self::Dismissed => "dismissed",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        Some(match value {
            "open" => Self::Open,
            "intentional" => Self::Intentional,
            "dismissed" => Self::Dismissed,
            _ => return None,
        })
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum EditorialResolutionAction {
    Intentional,
    Dismissed,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct EditorialSignal {
    pub id: String,
    pub document_id: String,
    pub document_title: String,
    pub revision_id: String,
    pub revision_number: u32,
    pub block_id: String,
    pub block_index: u32,
    pub char_start: u32,
    pub char_end: u32,
    pub rule: EditorialSignalRule,
    pub detail: String,
    pub excerpt: String,
    pub status: EditorialSignalStatus,
    pub is_current_revision: bool,
    pub is_stale: bool,
    pub stale_reason: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub reviewed_at: Option<String>,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct EditorialSignalCounts {
    pub open: u32,
    pub intentional: u32,
    pub dismissed: u32,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ListEditorialSignalsInput {
    pub rule: Option<EditorialSignalRule>,
    pub status: Option<EditorialSignalStatus>,
    pub document_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct EditorialSignalList {
    pub items: Vec<EditorialSignal>,
    pub total: u32,
    pub counts: EditorialSignalCounts,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ScanEditorialSignalsResult {
    pub open: u32,
    pub created: u32,
    pub updated: u32,
    pub removed: u32,
    pub skipped_documents: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ResolveEditorialSignalInput {
    pub signal_id: String,
    pub action: EditorialResolutionAction,
}

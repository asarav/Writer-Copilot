use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::search::{SearchLinkedRecord, SearchRevisionScope};

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SearchInput {
    pub query: String,
    pub book_id: Option<String>,
    pub document_id: Option<String>,
    pub limit: Option<u32>,
    #[serde(default)]
    pub case_sensitive: bool,
    #[serde(default)]
    pub whole_word: bool,
    #[serde(default)]
    pub phrase: bool,
    #[serde(default)]
    pub revision_scope: SearchRevisionScope,
    #[serde(default)]
    pub linked_to: Vec<SearchLinkedRecord>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum SearchResultKind {
    Manuscript,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SearchHighlight {
    pub start: u32,
    pub end: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SearchResultItem {
    pub kind: SearchResultKind,
    pub id: String,
    /// Reserved for later derived record kinds that reuse this result shape.
    pub record_label: Option<String>,
    pub block_index: Option<u32>,
    pub block_id: Option<String>,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
    pub surface: String,
    pub excerpt: String,
    pub excerpt_start: Option<u32>,
    pub highlights: Vec<SearchHighlight>,
    pub truncated_before: bool,
    pub truncated_after: bool,
    pub linked_records: Vec<SearchLinkedRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SearchGroup {
    pub document_id: String,
    pub document_title: String,
    pub book_id: String,
    pub book_title: String,
    pub document_position: u32,
    pub revision_id: String,
    pub revision_number: u32,
    pub is_current_revision: bool,
    pub current_revision_number: Option<u32>,
    pub items: Vec<SearchResultItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SearchResponse {
    pub query: String,
    pub revision_scope: SearchRevisionScope,
    pub total: u32,
    pub limit: u32,
    pub groups: Vec<SearchGroup>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SearchIndexStatus {
    pub indexed_documents: u32,
    pub indexed_revisions: u32,
    pub indexed_blocks: u32,
    pub rebuilt_at: String,
}

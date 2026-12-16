use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// Read-only, deterministic overview derived from committed revisions and saved records.
#[derive(Debug, Clone, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct EditorialBrief {
    pub chapter_count: u32,
    pub total_word_count: u32,
    pub total_reading_minutes: u32,
    pub total_scene_count: u32,
    pub total_event_count: u32,
    pub open_signal_count: u32,
    pub open_review_count: u32,
    pub open_continuity_count: u32,
    pub unreviewed_canon_count: u32,
    pub deferred_canon_count: u32,
    pub stale_evidence_count: u32,
    pub knowledge_conflict_count: u32,
    pub empty_chapter_count: u32,
    pub unscened_chapter_count: u32,
    pub chapters: Vec<EditorialChapterBrief>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct EditorialChapterBrief {
    pub document_id: String,
    pub title: String,
    pub book_title: String,
    pub word_count: u32,
    pub paragraph_count: u32,
    pub sentence_count: u32,
    pub average_sentence_length: f64,
    pub dialogue_share_percent: u32,
    pub estimated_reading_minutes: u32,
    pub scene_count: u32,
    pub event_count: u32,
    pub open_signal_count: u32,
    pub open_review_count: u32,
    pub latest_revision_number: u32,
    pub updated_at: String,
}

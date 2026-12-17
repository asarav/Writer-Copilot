use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::research::{ResearchSourceType, ResearchTargetKind};
use crate::domain::world_rules::WorldRuleCertainty;

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ResearchSource {
    pub id: String,
    pub title: String,
    pub source_type: ResearchSourceType,
    pub author: String,
    pub publisher: String,
    pub url: String,
    pub published_label: String,
    pub accessed_label: String,
    pub locator: String,
    pub summary: String,
    pub certainty: WorldRuleCertainty,
    pub quality_note: String,
    pub archived_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub linked_note_count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SaveResearchSourceInput {
    pub source_id: Option<String>,
    pub title: String,
    pub source_type: ResearchSourceType,
    pub author: String,
    pub publisher: String,
    pub url: String,
    pub published_label: String,
    pub accessed_label: String,
    pub locator: String,
    pub summary: String,
    pub certainty: WorldRuleCertainty,
    pub quality_note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ResearchNoteSource {
    pub source_id: String,
    pub title: String,
    pub source_type: ResearchSourceType,
    pub author: String,
    pub publisher: String,
    pub url: String,
    pub published_label: String,
    pub accessed_label: String,
    pub locator: String,
    pub summary: String,
    pub certainty: WorldRuleCertainty,
    pub quality_note: String,
    pub archived: bool,
    pub link_locator: String,
    pub excerpt: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ResearchNoteLink {
    pub kind: ResearchTargetKind,
    pub id: String,
    pub title: String,
    pub archived: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ResearchNote {
    pub id: String,
    pub title: String,
    pub question: String,
    pub finding: String,
    pub intended_use: String,
    pub certainty: WorldRuleCertainty,
    pub uncertainty: String,
    pub archived_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub sources: Vec<ResearchNoteSource>,
    pub links: Vec<ResearchNoteLink>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SaveResearchNoteSourceInput {
    pub source_id: String,
    pub locator: String,
    pub excerpt: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SaveResearchNoteLinkInput {
    pub kind: ResearchTargetKind,
    pub id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SaveResearchNoteInput {
    pub note_id: Option<String>,
    pub title: String,
    pub question: String,
    pub finding: String,
    pub intended_use: String,
    pub certainty: WorldRuleCertainty,
    pub uncertainty: String,
    pub sources: Vec<SaveResearchNoteSourceInput>,
    pub links: Vec<SaveResearchNoteLinkInput>,
}

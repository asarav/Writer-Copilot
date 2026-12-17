use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// Explicit scope for a deterministic, read-only context preview.
#[derive(Debug, Clone, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ContextPackageInput {
    #[serde(default)]
    pub document_ids: Vec<String>,
    #[serde(default)]
    pub selection: Option<ContextSelectionInput>,
    #[serde(default)]
    pub frame_id: Option<String>,
    #[serde(default)]
    pub timeline_id: Option<String>,
    #[serde(default)]
    pub reveal_limit: Option<u32>,
    #[serde(default)]
    pub include_style_profile: bool,
    #[serde(default)]
    pub include_brief_metrics: bool,
    #[serde(default)]
    pub include_entities: bool,
    #[serde(default)]
    pub include_facts: bool,
    #[serde(default)]
    pub include_relationships: bool,
    #[serde(default)]
    pub include_scenes: bool,
    #[serde(default)]
    pub include_events: bool,
    #[serde(default)]
    pub include_character_states: bool,
    #[serde(default)]
    pub include_knowledge_boundaries: bool,
    #[serde(default)]
    pub include_continuity: bool,
    #[serde(default)]
    pub include_meaning_records: bool,
    #[serde(default)]
    pub include_signals: bool,
}

/// Inclusive zero-based top-level block range inside one active chapter.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ContextSelectionInput {
    pub document_id: String,
    pub start_block: u32,
    pub end_block: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum ContextSectionKind {
    Manuscript,
    StyleProfile,
    BriefMetrics,
    Entities,
    Facts,
    Relationships,
    Scenes,
    Events,
    CharacterStates,
    KnowledgeBoundaries,
    Continuity,
    MeaningRecords,
    EditorialSignals,
}

impl ContextSectionKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Manuscript => "manuscript",
            Self::StyleProfile => "style_profile",
            Self::BriefMetrics => "brief_metrics",
            Self::Entities => "entities",
            Self::Facts => "facts",
            Self::Relationships => "relationships",
            Self::Scenes => "scenes",
            Self::Events => "events",
            Self::CharacterStates => "character_states",
            Self::KnowledgeBoundaries => "knowledge_boundaries",
            Self::Continuity => "continuity",
            Self::MeaningRecords => "meaning_records",
            Self::EditorialSignals => "editorial_signals",
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ContextPackageSource {
    pub document_id: Option<String>,
    pub document_title: Option<String>,
    pub revision_id: Option<String>,
    pub revision_number: Option<u32>,
    pub block_index: Option<u32>,
    pub block_start: Option<u32>,
    pub block_end: Option<u32>,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
    pub record_id: Option<String>,
    pub record_kind: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ContextPackageEntry {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub content: String,
    pub source: ContextPackageSource,
    pub character_count: u32,
    pub estimated_tokens: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ContextPackageSection {
    pub kind: ContextSectionKind,
    pub title: String,
    pub entries: Vec<ContextPackageEntry>,
    pub character_count: u32,
    pub estimated_tokens: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ContextPackageExclusion {
    pub category: String,
    pub label: String,
    pub count: u32,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ContextScopeDocument {
    pub document_id: String,
    pub title: String,
    pub revision_id: String,
    pub revision_number: u32,
    pub block_start: Option<u32>,
    pub block_end: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ContextPackageScope {
    pub documents: Vec<ContextScopeDocument>,
    pub frame_id: String,
    pub frame_label: String,
    pub timeline_id: Option<String>,
    pub timeline_label: Option<String>,
    pub reveal_limit: Option<u32>,
    pub revision_policy: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum ContextBudgetStatus {
    Ok,
    Warning,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ContextPackage {
    pub project_id: String,
    pub digest: String,
    pub scope: ContextPackageScope,
    pub sections: Vec<ContextPackageSection>,
    pub exclusions: Vec<ContextPackageExclusion>,
    pub warnings: Vec<String>,
    pub entry_count: u32,
    pub character_count: u32,
    pub estimated_tokens: u32,
    pub token_character_ratio: u32,
    pub warning_threshold_tokens: u32,
    pub max_tokens: u32,
    pub budget_status: ContextBudgetStatus,
}

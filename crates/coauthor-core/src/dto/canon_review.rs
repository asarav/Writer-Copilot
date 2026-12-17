use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::narrative::FactReviewStatus;
use crate::dto::EntityEvidence;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum CanonReviewIssue {
    Unreviewed,
    Deferred,
    StaleEvidence,
    OpenContinuity,
    KnowledgeConflict,
}

impl CanonReviewIssue {
    pub const ALL: [Self; 5] = [
        Self::Unreviewed,
        Self::Deferred,
        Self::StaleEvidence,
        Self::OpenContinuity,
        Self::KnowledgeConflict,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Unreviewed => "unreviewed",
            Self::Deferred => "deferred",
            Self::StaleEvidence => "stale_evidence",
            Self::OpenContinuity => "open_continuity",
            Self::KnowledgeConflict => "knowledge_conflict",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|issue| issue.as_str() == value)
    }

    pub fn priority(self) -> u8 {
        match self {
            Self::Unreviewed => 0,
            Self::Deferred => 1,
            Self::StaleEvidence => 2,
            Self::OpenContinuity => 3,
            Self::KnowledgeConflict => 4,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum CanonReviewCategory {
    Facts,
    Relationships,
    Scenes,
    Events,
    WorldProfiles,
    CharacterStates,
    CharacterKnowledge,
    WorldTransitions,
    WorldRules,
    SocialResponses,
    MeaningRecords,
    Continuity,
}

impl CanonReviewCategory {
    pub const ALL: [Self; 12] = [
        Self::Facts,
        Self::Relationships,
        Self::Scenes,
        Self::Events,
        Self::WorldProfiles,
        Self::CharacterStates,
        Self::CharacterKnowledge,
        Self::WorldTransitions,
        Self::WorldRules,
        Self::SocialResponses,
        Self::MeaningRecords,
        Self::Continuity,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Facts => "facts",
            Self::Relationships => "relationships",
            Self::Scenes => "scenes",
            Self::Events => "events",
            Self::WorldProfiles => "world_profiles",
            Self::CharacterStates => "character_states",
            Self::CharacterKnowledge => "character_knowledge",
            Self::WorldTransitions => "world_transitions",
            Self::WorldRules => "world_rules",
            Self::SocialResponses => "social_responses",
            Self::MeaningRecords => "meaning_records",
            Self::Continuity => "continuity",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        Self::ALL
            .into_iter()
            .find(|category| category.as_str() == value)
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum CanonReviewSurface {
    Entities,
    ScenesEvents,
    ProjectRules,
    ProjectMeaning,
    #[default]
    ProjectReview,
    ProjectContinuity,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CanonReviewCounts {
    pub unreviewed: u32,
    pub deferred: u32,
    pub stale_evidence: u32,
    pub open_continuity: u32,
    pub knowledge_conflict: u32,
    pub total: u32,
}

impl CanonReviewCounts {
    pub fn add_issue(&mut self, issue: CanonReviewIssue) {
        self.bump(issue.as_str());
        self.total += 1;
    }

    fn bump(&mut self, issue: &str) {
        match issue {
            "unreviewed" => self.unreviewed += 1,
            "deferred" => self.deferred += 1,
            "stale_evidence" => self.stale_evidence += 1,
            "open_continuity" => self.open_continuity += 1,
            "knowledge_conflict" => self.knowledge_conflict += 1,
            _ => {}
        }
    }

    pub fn merge(&mut self, other: Self) {
        self.unreviewed += other.unreviewed;
        self.deferred += other.deferred;
        self.stale_evidence += other.stale_evidence;
        self.open_continuity += other.open_continuity;
        self.knowledge_conflict += other.knowledge_conflict;
        self.total += other.total;
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CanonReviewCategoryCount {
    pub category: CanonReviewCategory,
    pub counts: CanonReviewCounts,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CanonReviewSummary {
    pub counts: CanonReviewCounts,
    pub categories: Vec<CanonReviewCategoryCount>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CanonReviewSource {
    pub label: String,
    pub document_id: String,
    pub document_title: String,
    pub revision_id: String,
    pub revision_number: u32,
    pub block_index: u32,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
    pub excerpt: String,
    pub stale: bool,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CanonReviewNavigation {
    pub surface: CanonReviewSurface,
    pub entity_id: Option<String>,
    pub event_id: Option<String>,
    pub scene_id: Option<String>,
    pub document_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CanonReviewItem {
    pub id: String,
    pub record_id: String,
    pub record_kind: String,
    pub category: CanonReviewCategory,
    pub issue: CanonReviewIssue,
    pub title: String,
    pub review_status: Option<FactReviewStatus>,
    pub reason: String,
    pub provenance: String,
    pub evidence: Vec<EntityEvidence>,
    pub sources: Vec<CanonReviewSource>,
    pub navigation: CanonReviewNavigation,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ListCanonReviewItemsInput {
    pub filter: Option<CanonReviewIssue>,
    pub category: Option<CanonReviewCategory>,
    pub limit: Option<u32>,
    pub offset: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CanonReviewItemList {
    pub items: Vec<CanonReviewItem>,
    pub total: u32,
    pub limit: u32,
    pub offset: u32,
    pub has_more: bool,
}

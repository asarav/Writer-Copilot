use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum RecordSearchKind {
    Entity,
    WorldProfile,
    Fact,
    Relationship,
    Scene,
    Event,
    Frame,
    Timeline,
    CharacterProfile,
    CharacterKnowledge,
    ReaderReveal,
    WorldTransition,
    WorldRule,
    MeaningRecord,
    VisualAsset,
    VisualBoard,
    MapLocation,
}

impl RecordSearchKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Entity => "entity",
            Self::WorldProfile => "world_profile",
            Self::Fact => "fact",
            Self::Relationship => "relationship",
            Self::Scene => "scene",
            Self::Event => "event",
            Self::Frame => "frame",
            Self::Timeline => "timeline",
            Self::CharacterProfile => "character_profile",
            Self::CharacterKnowledge => "character_knowledge",
            Self::ReaderReveal => "reader_reveal",
            Self::WorldTransition => "world_transition",
            Self::WorldRule => "world_rule",
            Self::MeaningRecord => "meaning_record",
            Self::VisualAsset => "visual_asset",
            Self::VisualBoard => "visual_board",
            Self::MapLocation => "map_location",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Entity => "Entity",
            Self::WorldProfile => "World profile",
            Self::Fact => "Fact",
            Self::Relationship => "Relationship",
            Self::Scene => "Scene",
            Self::Event => "Event",
            Self::Frame => "Frame",
            Self::Timeline => "Timeline",
            Self::CharacterProfile => "Character profile",
            Self::CharacterKnowledge => "Character knowledge",
            Self::ReaderReveal => "Reader reveal",
            Self::WorldTransition => "World transition",
            Self::WorldRule => "World rule",
            Self::MeaningRecord => "Meaning record",
            Self::VisualAsset => "Visual asset",
            Self::VisualBoard => "Visual board",
            Self::MapLocation => "Map location",
        }
    }

    pub fn surface(self) -> &'static str {
        match self {
            Self::Entity | Self::WorldProfile => "entities",
            Self::Fact | Self::Relationship => "narrative",
            Self::Scene | Self::Event => "scenes_events",
            Self::Frame | Self::Timeline => "narrative",
            Self::CharacterProfile => "characters",
            Self::CharacterKnowledge => "knowledge",
            Self::ReaderReveal => "reveals",
            Self::WorldTransition => "transitions",
            Self::WorldRule => "rules",
            Self::MeaningRecord => "meaning",
            Self::VisualAsset | Self::VisualBoard => "visuals",
            Self::MapLocation => "map",
        }
    }

    pub fn order(self) -> u8 {
        match self {
            Self::Entity => 0,
            Self::Scene => 1,
            Self::Event => 2,
            Self::Frame => 3,
            Self::Timeline => 4,
            Self::WorldProfile => 5,
            Self::Fact => 6,
            Self::Relationship => 7,
            Self::CharacterProfile => 8,
            Self::CharacterKnowledge => 9,
            Self::ReaderReveal => 10,
            Self::WorldTransition => 11,
            Self::WorldRule => 12,
            Self::MeaningRecord => 13,
            Self::VisualAsset => 14,
            Self::VisualBoard => 15,
            Self::MapLocation => 16,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct RecordSearchResult {
    pub id: String,
    pub kind: RecordSearchKind,
    pub kind_label: String,
    pub title: String,
    pub summary: String,
    pub surface: String,
    pub matched_field: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SearchRecordsInput {
    pub query: String,
    pub limit: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SearchRecordsResult {
    pub items: Vec<RecordSearchResult>,
    pub total: u32,
    pub limit: u32,
}

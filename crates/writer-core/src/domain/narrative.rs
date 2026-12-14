//! Narrative entity identity, facts, and source evidence.
//!
//! Phase 2.1 is author-entered. These types validate names and anchors and
//! choose the stored string values. They do not extract or merge anything.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

use crate::domain::document_formats::node_text;
use crate::domain::error::{CoreError, CoreResult};
use crate::infrastructure::filesystem::sha256_hex;

const MAX_NAME_CHARS: usize = 200;
const MAX_DESCRIPTION_CHARS: usize = 4_000;
const MAX_PREDICATE_CHARS: usize = 160;
const MAX_VALUE_CHARS: usize = 2_000;
const MAX_TEMPORAL_CHARS: usize = 200;
const MAX_NOTE_CHARS: usize = 1_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum EntityKind {
    Character,
    Location,
    Organization,
    Object,
    Creature,
    Concept,
    Event,
    Group,
    Institution,
    Other,
}

impl EntityKind {
    pub const ALL: [Self; 10] = [
        Self::Character,
        Self::Location,
        Self::Organization,
        Self::Object,
        Self::Creature,
        Self::Concept,
        Self::Event,
        Self::Group,
        Self::Institution,
        Self::Other,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Character => "character",
            Self::Location => "location",
            Self::Organization => "organization",
            Self::Object => "object",
            Self::Creature => "creature",
            Self::Concept => "concept",
            Self::Event => "event",
            Self::Group => "group",
            Self::Institution => "institution",
            Self::Other => "other",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|kind| kind.as_str() == value)
            .ok_or_else(|| CoreError::Validation("Choose a valid entity kind.".to_string()))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum FactValueType {
    Entity,
    Text,
    Number,
    Boolean,
    Date,
}

impl FactValueType {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Entity => "entity",
            Self::Text => "text",
            Self::Number => "number",
            Self::Boolean => "boolean",
            Self::Date => "date",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "entity" => Ok(Self::Entity),
            "text" => Ok(Self::Text),
            "number" => Ok(Self::Number),
            "boolean" => Ok(Self::Boolean),
            "date" => Ok(Self::Date),
            _ => Err(CoreError::Validation(
                "Choose a valid fact value type.".to_string(),
            )),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum FactFrame {
    Objective,
    Narrator,
    Character,
    Legend,
    Dream,
    Vision,
    Hypothetical,
    Forged,
    Embedded,
    ReaderInference,
    Unresolved,
}

impl FactFrame {
    pub const ALL: [Self; 11] = [
        Self::Objective,
        Self::Narrator,
        Self::Character,
        Self::Legend,
        Self::Dream,
        Self::Vision,
        Self::Hypothetical,
        Self::Forged,
        Self::Embedded,
        Self::ReaderInference,
        Self::Unresolved,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Objective => "objective",
            Self::Narrator => "narrator",
            Self::Character => "character",
            Self::Legend => "legend",
            Self::Dream => "dream",
            Self::Vision => "vision",
            Self::Hypothetical => "hypothetical",
            Self::Forged => "forged",
            Self::Embedded => "embedded",
            Self::ReaderInference => "reader_inference",
            Self::Unresolved => "unresolved",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|frame| frame.as_str() == value)
            .ok_or_else(|| CoreError::Validation("Choose a valid narrative frame.".to_string()))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum FactOrigin {
    Author,
    Imported,
    Inferred,
    AiHypothesis,
}

impl FactOrigin {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Author => "author",
            Self::Imported => "imported",
            Self::Inferred => "inferred",
            Self::AiHypothesis => "ai_hypothesis",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "author" => Ok(Self::Author),
            "imported" => Ok(Self::Imported),
            "inferred" => Ok(Self::Inferred),
            "ai_hypothesis" => Ok(Self::AiHypothesis),
            _ => Err(CoreError::Validation(
                "Choose a valid fact origin.".to_string(),
            )),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum FactReviewStatus {
    Unreviewed,
    Confirmed,
    Rejected,
    Deferred,
    Superseded,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum RelationshipDirection {
    Directed,
    Symmetric,
}

impl RelationshipDirection {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Directed => "directed",
            Self::Symmetric => "symmetric",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "directed" => Ok(Self::Directed),
            "symmetric" => Ok(Self::Symmetric),
            _ => Err(CoreError::Validation(
                "Choose a valid relationship direction.".to_string(),
            )),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum RelationshipReviewStatus {
    Unreviewed,
    Confirmed,
    Rejected,
    Deferred,
    Superseded,
}

impl RelationshipReviewStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Unreviewed => "unreviewed",
            Self::Confirmed => "confirmed",
            Self::Rejected => "rejected",
            Self::Deferred => "deferred",
            Self::Superseded => "superseded",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "unreviewed" => Ok(Self::Unreviewed),
            "confirmed" => Ok(Self::Confirmed),
            "rejected" => Ok(Self::Rejected),
            "deferred" => Ok(Self::Deferred),
            "superseded" => Ok(Self::Superseded),
            _ => Err(CoreError::Validation(
                "Choose a valid review state.".to_string(),
            )),
        }
    }

    pub fn is_reviewed(self) -> bool {
        !matches!(self, Self::Unreviewed)
    }
}

impl FactReviewStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Unreviewed => "unreviewed",
            Self::Confirmed => "confirmed",
            Self::Rejected => "rejected",
            Self::Deferred => "deferred",
            Self::Superseded => "superseded",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "unreviewed" => Ok(Self::Unreviewed),
            "confirmed" => Ok(Self::Confirmed),
            "rejected" => Ok(Self::Rejected),
            "deferred" => Ok(Self::Deferred),
            "superseded" => Ok(Self::Superseded),
            _ => Err(CoreError::Validation(
                "Choose a valid review state.".to_string(),
            )),
        }
    }

    pub fn is_reviewed(self) -> bool {
        !matches!(self, Self::Unreviewed)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum AnchorStatus {
    Current,
    Stale,
}

/// A top-level editor node. `index` is the node's position in the document, so
/// it stays aligned with the editor and with `block-<index>` jump requests.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CommittedBlock {
    pub index: usize,
    pub text: String,
}

pub fn block_text_at(document: &Value, index: usize) -> Option<String> {
    document
        .get("content")
        .and_then(Value::as_array)
        .and_then(|children| children.get(index))
        .map(|node| node_text(node).trim().to_string())
}

pub fn committed_blocks(document: &Value) -> Vec<CommittedBlock> {
    document
        .get("content")
        .and_then(Value::as_array)
        .map(|children| {
            children
                .iter()
                .enumerate()
                .filter_map(|(index, node)| {
                    let text = node_text(node).trim().to_string();
                    (!text.is_empty()).then_some(CommittedBlock { index, text })
                })
                .collect()
        })
        .unwrap_or_default()
}

pub fn validate_entity_name(value: &str) -> CoreResult<String> {
    validate_text(value, MAX_NAME_CHARS, "Give this entity a name.")
}

pub fn validate_alias_name(value: &str) -> CoreResult<String> {
    validate_text(value, MAX_NAME_CHARS, "Give this alias a name.")
}

pub fn validate_description(value: Option<&str>) -> CoreResult<String> {
    let value = value.unwrap_or_default().trim();
    if value.chars().count() > MAX_DESCRIPTION_CHARS {
        return Err(CoreError::Validation(format!(
            "Descriptions must be {MAX_DESCRIPTION_CHARS} characters or fewer."
        )));
    }
    if value
        .chars()
        .any(|character| character.is_control() && character != '\n' && character != '\t')
    {
        return Err(CoreError::Validation(
            "The description contains unsupported control characters.".to_string(),
        ));
    }
    Ok(value.to_string())
}

pub fn validate_predicate(value: &str) -> CoreResult<String> {
    validate_text(value, MAX_PREDICATE_CHARS, "Give this fact a predicate.")
}

pub fn validate_relation_kind(value: &str) -> CoreResult<String> {
    let value = value
        .trim()
        .to_lowercase()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join("_");
    if value.is_empty() {
        return Err(CoreError::Validation(
            "Give this relationship a kind.".to_string(),
        ));
    }
    if value.chars().count() > 64 {
        return Err(CoreError::Validation(
            "Relationship kinds must be 64 characters or fewer.".to_string(),
        ));
    }
    if !value
        .chars()
        .all(|character| character.is_ascii_alphanumeric() || character == '_' || character == '-')
    {
        return Err(CoreError::Validation(
            "Use letters, numbers, hyphens, or underscores for the relationship kind.".to_string(),
        ));
    }
    Ok(value)
}

pub fn validate_relationship_label(value: &str) -> CoreResult<String> {
    let value = value.split_whitespace().collect::<Vec<_>>().join(" ");
    if value.is_empty() {
        return Err(CoreError::Validation(
            "Give this relationship a label.".to_string(),
        ));
    }
    if value.chars().count() > 160 {
        return Err(CoreError::Validation(
            "Relationship labels must be 160 characters or fewer.".to_string(),
        ));
    }
    if value.chars().any(char::is_control) {
        return Err(CoreError::Validation(
            "Relationship labels must not contain control characters.".to_string(),
        ));
    }
    Ok(value)
}

pub fn validate_optional_relationship_label(value: Option<&str>) -> CoreResult<Option<String>> {
    let Some(value) = value else {
        return Ok(None);
    };
    let value = value.split_whitespace().collect::<Vec<_>>().join(" ");
    if value.is_empty() {
        return Ok(None);
    }
    if value.chars().count() > 160 {
        return Err(CoreError::Validation(
            "Inverse relationship labels must be 160 characters or fewer.".to_string(),
        ));
    }
    if value.chars().any(char::is_control) {
        return Err(CoreError::Validation(
            "Inverse relationship labels must not contain control characters.".to_string(),
        ));
    }
    Ok(Some(value))
}

pub fn validate_fact_value(value: Option<&str>) -> CoreResult<Option<String>> {
    let Some(value) = value else {
        return Ok(None);
    };
    let value = value.trim();
    if value.is_empty() {
        return Ok(None);
    }
    if value.chars().count() > MAX_VALUE_CHARS {
        return Err(CoreError::Validation(format!(
            "Fact values must be {MAX_VALUE_CHARS} characters or fewer."
        )));
    }
    if value.chars().any(char::is_control) {
        return Err(CoreError::Validation(
            "The fact value contains unsupported control characters.".to_string(),
        ));
    }
    Ok(Some(value.to_string()))
}

pub fn validate_optional_line(value: Option<&str>, label: &str) -> CoreResult<Option<String>> {
    let Some(value) = value else {
        return Ok(None);
    };
    let value = value.trim();
    if value.is_empty() {
        return Ok(None);
    }
    if value.chars().count() > MAX_TEMPORAL_CHARS {
        return Err(CoreError::Validation(format!(
            "{label} must be {MAX_TEMPORAL_CHARS} characters or fewer."
        )));
    }
    if value.chars().any(char::is_control) {
        return Err(CoreError::Validation(format!(
            "{label} contains unsupported control characters."
        )));
    }
    Ok(Some(value.to_string()))
}

pub fn validate_review_note(value: Option<&str>) -> CoreResult<String> {
    let value = value.unwrap_or_default().trim();
    if value.chars().count() > MAX_NOTE_CHARS {
        return Err(CoreError::Validation(format!(
            "Review notes must be {MAX_NOTE_CHARS} characters or fewer."
        )));
    }
    if value
        .chars()
        .any(|character| character.is_control() && character != '\n' && character != '\t')
    {
        return Err(CoreError::Validation(
            "The review note contains unsupported control characters.".to_string(),
        ));
    }
    Ok(value.to_string())
}

pub fn validate_confidence(value: Option<f64>) -> CoreResult<Option<f64>> {
    match value {
        Some(value) if !(0.0..=1.0).contains(&value) || !value.is_finite() => Err(
            CoreError::Validation("Confidence must be between 0 and 1.".to_string()),
        ),
        other => Ok(other),
    }
}

pub fn normalize_name(value: &str) -> String {
    value
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

/// Extract the excerpt for an anchor. Offsets are character offsets, not bytes.
pub fn excerpt_for_range(
    block: &str,
    char_start: Option<u32>,
    char_end: Option<u32>,
) -> CoreResult<String> {
    let chars: Vec<char> = block.chars().collect();
    let start = char_start.unwrap_or(0) as usize;
    let end = char_end.unwrap_or(chars.len() as u32) as usize;
    if start > end || end > chars.len() {
        return Err(CoreError::Validation(
            "The evidence range is outside the selected block.".to_string(),
        ));
    }
    let excerpt: String = chars[start..end].iter().collect();
    if excerpt.trim().is_empty() {
        return Err(CoreError::Validation(
            "The evidence range is empty.".to_string(),
        ));
    }
    Ok(excerpt)
}

pub fn excerpt_hash(excerpt: &str) -> String {
    sha256_hex(excerpt.as_bytes())
}

pub fn block_label(index: usize) -> String {
    format!("block-{index}")
}

fn validate_text(value: &str, max_chars: usize, empty_message: &str) -> CoreResult<String> {
    let value = value.split_whitespace().collect::<Vec<_>>().join(" ");
    let value = value.as_str();
    if value.is_empty() {
        return Err(CoreError::Validation(empty_message.to_string()));
    }
    if value.chars().count() > max_chars {
        return Err(CoreError::Validation(format!(
            "This name must be {max_chars} characters or fewer."
        )));
    }
    if value.chars().any(char::is_control) {
        return Err(CoreError::Validation(
            "Names must not contain control characters.".to_string(),
        ));
    }
    Ok(value.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_are_trimmed_and_normalized_without_changing_the_display_name() {
        assert_eq!(validate_entity_name("  Anna   Bell ").unwrap(), "Anna Bell");
        assert_eq!(normalize_name("  Anna   Bell "), "anna bell");
    }

    #[test]
    fn excerpt_ranges_use_characters_not_bytes() {
        let excerpt = excerpt_for_range("café noir", Some(2), Some(6)).unwrap();
        assert_eq!(excerpt, "fé n");
        assert!(excerpt_for_range("short", Some(0), Some(99)).is_err());
    }
}

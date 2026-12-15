//! Domain rules for author-entered meaning records and their manuscript targets.

use std::collections::HashSet;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::error::{CoreError, CoreResult};

pub const MAX_MEANING_TITLE_CHARS: usize = 200;
pub const MAX_MEANING_STATEMENT_CHARS: usize = 4_000;
pub const MAX_MEANING_LABEL_CHARS: usize = 200;
pub const MAX_MEANING_LABELS: usize = 20;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum MeaningRecordKind {
    Theme,
    Motif,
    ThematicStatement,
    TonalIntent,
    EmotionalBeat,
}

impl MeaningRecordKind {
    pub const ALL: [Self; 5] = [
        Self::Theme,
        Self::Motif,
        Self::ThematicStatement,
        Self::TonalIntent,
        Self::EmotionalBeat,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Theme => "theme",
            Self::Motif => "motif",
            Self::ThematicStatement => "thematic_statement",
            Self::TonalIntent => "tonal_intent",
            Self::EmotionalBeat => "emotional_beat",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|kind| kind.as_str() == value)
            .ok_or_else(|| CoreError::Validation("Choose a valid meaning kind.".to_string()))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum MeaningTargetKind {
    Document,
    Scene,
    Event,
}

impl MeaningTargetKind {
    pub const ALL: [Self; 3] = [Self::Document, Self::Scene, Self::Event];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Document => "document",
            Self::Scene => "scene",
            Self::Event => "event",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|kind| kind.as_str() == value)
            .ok_or_else(|| CoreError::Validation("Choose a valid target kind.".to_string()))
    }
}

pub fn validate_meaning_text(value: &str, label: &str, max_chars: usize) -> CoreResult<String> {
    let text = value.trim();
    if text.is_empty() {
        return Err(CoreError::Validation(format!(
            "Enter a {label} before saving."
        )));
    }
    let chars: Vec<char> = text.chars().collect();
    if chars.len() > max_chars {
        return Err(CoreError::Validation(format!(
            "{label} must be {max_chars} characters or fewer."
        )));
    }
    if chars.iter().any(|character| {
        character.is_control() && *character != '\n' && *character != '\r' && *character != '\t'
    }) {
        return Err(CoreError::Validation(format!(
            "{label} must not contain control characters."
        )));
    }
    Ok(text.to_string())
}

pub fn validate_optional_meaning_label(
    value: Option<&str>,
    label: &str,
) -> CoreResult<Option<String>> {
    let Some(raw) = value else {
        return Ok(None);
    };
    let text = raw.trim();
    if text.is_empty() {
        return Ok(None);
    }
    let chars: Vec<char> = text.chars().collect();
    if chars.len() > MAX_MEANING_LABEL_CHARS {
        return Err(CoreError::Validation(format!(
            "{label} must be {MAX_MEANING_LABEL_CHARS} characters or fewer."
        )));
    }
    if chars.iter().any(|character| character.is_control()) {
        return Err(CoreError::Validation(format!(
            "{label} must not contain control characters."
        )));
    }
    Ok(Some(text.to_string()))
}

pub fn validate_meaning_labels(labels: &[String]) -> CoreResult<Vec<String>> {
    if labels.len() > MAX_MEANING_LABELS {
        return Err(CoreError::Validation(format!(
            "Use {MAX_MEANING_LABELS} labels or fewer."
        )));
    }
    let mut normalized = Vec::with_capacity(labels.len());
    let mut seen = HashSet::new();
    for raw in labels {
        let label = validate_meaning_text(raw, "label", MAX_MEANING_LABEL_CHARS)?;
        if !seen.insert(label.to_lowercase()) {
            return Err(CoreError::Validation(
                "Each label must be unique.".to_string(),
            ));
        }
        normalized.push(label);
    }
    Ok(normalized)
}

pub fn encode_meaning_labels(labels: &[String]) -> CoreResult<String> {
    serde_json::to_string(labels)
        .map_err(|_| CoreError::Internal("Could not encode meaning labels.".to_string()))
}

pub fn decode_meaning_labels(raw: &str) -> CoreResult<Vec<String>> {
    serde_json::from_str::<Vec<String>>(raw)
        .map_err(|_| CoreError::Internal("Stored meaning labels are invalid.".to_string()))
}

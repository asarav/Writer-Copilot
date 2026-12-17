//! Character profile and state rules.
//!
//! Profiles and states are author-entered. They do not infer character
//! behavior, simulate change from events, or generate prose.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::error::{CoreError, CoreResult};

const MAX_SUMMARY_CHARS: usize = 4_000;
const MAX_TEXT_CHARS: usize = 20_000;
const MAX_LABEL_CHARS: usize = 200;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum CharacterStateKind {
    Emotional,
    Physical,
    Social,
    Goal,
    Belief,
    Other,
}

impl CharacterStateKind {
    pub const ALL: [Self; 6] = [
        Self::Emotional,
        Self::Physical,
        Self::Social,
        Self::Goal,
        Self::Belief,
        Self::Other,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Emotional => "emotional",
            Self::Physical => "physical",
            Self::Social => "social",
            Self::Goal => "goal",
            Self::Belief => "belief",
            Self::Other => "other",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "emotional" => Ok(Self::Emotional),
            "physical" => Ok(Self::Physical),
            "social" => Ok(Self::Social),
            "goal" => Ok(Self::Goal),
            "belief" => Ok(Self::Belief),
            "other" => Ok(Self::Other),
            _ => Err(CoreError::Validation(
                "Choose a valid character state kind.".to_string(),
            )),
        }
    }
}

/// A single-line profile summary or label. Leading/trailing space is trimmed and
/// control characters are rejected.
pub fn validate_character_line(value: Option<&str>, label: &str) -> CoreResult<String> {
    let value = value.unwrap_or_default().trim();
    if value.chars().count() > MAX_SUMMARY_CHARS {
        return Err(CoreError::Validation(format!(
            "{label} must be {MAX_SUMMARY_CHARS} characters or fewer."
        )));
    }
    if value.chars().any(char::is_control) {
        return Err(CoreError::Validation(format!(
            "{label} must not contain control characters."
        )));
    }
    Ok(value.to_string())
}

/// A multiline profile or state field. Newlines and tabs are allowed; other
/// control characters are rejected.
pub fn validate_character_text(value: Option<&str>, label: &str) -> CoreResult<String> {
    let value = value.unwrap_or_default().trim();
    if value.chars().count() > MAX_TEXT_CHARS {
        return Err(CoreError::Validation(format!(
            "{label} must be {MAX_TEXT_CHARS} characters or fewer."
        )));
    }
    if value
        .chars()
        .any(|character| character.is_control() && character != '\n' && character != '\t')
    {
        return Err(CoreError::Validation(format!(
            "{label} must not contain control characters."
        )));
    }
    Ok(value.to_string())
}

pub fn validate_character_state_label(value: &str) -> CoreResult<String> {
    let label = value.trim();
    if label.is_empty() {
        return Err(CoreError::Validation(
            "Give the character state a label.".to_string(),
        ));
    }
    if label.chars().count() > MAX_LABEL_CHARS {
        return Err(CoreError::Validation(format!(
            "Character state labels must be {MAX_LABEL_CHARS} characters or fewer."
        )));
    }
    if label.chars().any(char::is_control) {
        return Err(CoreError::Validation(
            "The character state label must not contain control characters.".to_string(),
        ));
    }
    Ok(label.to_string())
}

/// An optional short label such as a time label or valid-time bound. Blank
/// values become `None`.
pub fn validate_optional_character_label(
    value: Option<&str>,
    label: &str,
) -> CoreResult<Option<String>> {
    let value = value.unwrap_or_default().trim();
    if value.is_empty() {
        return Ok(None);
    }
    if value.chars().count() > MAX_LABEL_CHARS {
        return Err(CoreError::Validation(format!(
            "{label} must be {MAX_LABEL_CHARS} characters or fewer."
        )));
    }
    if value.chars().any(char::is_control) {
        return Err(CoreError::Validation(format!(
            "{label} must not contain control characters."
        )));
    }
    Ok(Some(value.to_string()))
}

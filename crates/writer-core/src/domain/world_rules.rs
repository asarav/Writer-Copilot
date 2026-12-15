//! Domain rules for authored scoped world rules, exceptions, and interpretations.
//!
//! Rules are local deterministic text records. They never evaluate, simulate,
//! or change other records.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::error::{CoreError, CoreResult};

pub const MAX_RULE_TITLE_CHARS: usize = 200;
pub const MAX_RULE_TEXT_CHARS: usize = 4_000;
pub const MAX_RULE_LABEL_CHARS: usize = 200;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum WorldRuleKind {
    Physical,
    Magical,
    Supernatural,
    Technological,
    Legal,
    Social,
    Cultural,
    Economic,
    Religious,
    Other,
}

impl WorldRuleKind {
    pub const ALL: [Self; 10] = [
        Self::Physical,
        Self::Magical,
        Self::Supernatural,
        Self::Technological,
        Self::Legal,
        Self::Social,
        Self::Cultural,
        Self::Economic,
        Self::Religious,
        Self::Other,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Physical => "physical",
            Self::Magical => "magical",
            Self::Supernatural => "supernatural",
            Self::Technological => "technological",
            Self::Legal => "legal",
            Self::Social => "social",
            Self::Cultural => "cultural",
            Self::Economic => "economic",
            Self::Religious => "religious",
            Self::Other => "other",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|kind| kind.as_str() == value)
            .ok_or_else(|| CoreError::Validation("Choose a valid world rule kind.".to_string()))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum WorldRuleScope {
    Global,
    Entity,
    Custom,
}

impl WorldRuleScope {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Global => "global",
            Self::Entity => "entity",
            Self::Custom => "custom",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "global" => Ok(Self::Global),
            "entity" => Ok(Self::Entity),
            "custom" => Ok(Self::Custom),
            _ => Err(CoreError::Validation(
                "Choose a valid world rule scope.".to_string(),
            )),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum WorldRuleCertainty {
    Certain,
    Likely,
    Possible,
    Speculative,
    Disputed,
}

impl WorldRuleCertainty {
    pub const ALL: [Self; 5] = [
        Self::Certain,
        Self::Likely,
        Self::Possible,
        Self::Speculative,
        Self::Disputed,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Certain => "certain",
            Self::Likely => "likely",
            Self::Possible => "possible",
            Self::Speculative => "speculative",
            Self::Disputed => "disputed",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|certainty| certainty.as_str() == value)
            .ok_or_else(|| CoreError::Validation("Choose a valid certainty.".to_string()))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum WorldRuleSuggestionKind {
    NoMatchingRule,
    PossibleException,
}

impl WorldRuleSuggestionKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::NoMatchingRule => "no_matching_rule",
            Self::PossibleException => "possible_exception",
        }
    }
}

pub fn validate_rule_text(value: &str, label: &str, max_chars: usize) -> CoreResult<String> {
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

pub fn validate_optional_rule_label(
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
    if chars.len() > MAX_RULE_LABEL_CHARS {
        return Err(CoreError::Validation(format!(
            "{label} must be {MAX_RULE_LABEL_CHARS} characters or fewer."
        )));
    }
    if chars.iter().any(|character| character.is_control()) {
        return Err(CoreError::Validation(format!(
            "{label} must not contain control characters."
        )));
    }
    Ok(Some(text.to_string()))
}

//! Domain rules for authored social responses to story events.
//!
//! Responses are local deterministic records. They never simulate factions,
//! evaluate incentives, or modify other records.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::error::{CoreError, CoreResult};
use crate::domain::world_rules::validate_rule_text;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum SocialResponseStance {
    Supportive,
    Opposed,
    Cautious,
    Divided,
    Opportunistic,
    Neutral,
}

impl SocialResponseStance {
    pub const ALL: [Self; 6] = [
        Self::Supportive,
        Self::Opposed,
        Self::Cautious,
        Self::Divided,
        Self::Opportunistic,
        Self::Neutral,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Supportive => "supportive",
            Self::Opposed => "opposed",
            Self::Cautious => "cautious",
            Self::Divided => "divided",
            Self::Opportunistic => "opportunistic",
            Self::Neutral => "neutral",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|stance| stance.as_str() == value)
            .ok_or_else(|| {
                CoreError::Validation("Choose a valid social response stance.".to_string())
            })
    }
}

pub fn validate_response_summary(value: &str) -> CoreResult<String> {
    validate_rule_text(value, "social response summary", 4_000)
}

pub fn validate_response_label(value: &str) -> CoreResult<String> {
    validate_rule_text(value, "responder label", 200)
}

pub fn validate_optional_response_text(
    value: Option<&str>,
    label: &str,
    max_chars: usize,
) -> CoreResult<Option<String>> {
    let Some(raw) = value else {
        return Ok(None);
    };
    let text = raw.trim();
    if text.is_empty() {
        return Ok(None);
    }
    let chars: Vec<char> = text.chars().collect();
    if chars.len() > max_chars {
        return Err(CoreError::Validation(format!(
            "{label} must be {max_chars} characters or fewer."
        )));
    }
    if chars
        .iter()
        .any(|character| character.is_control() && *character != '\n' && *character != '\t')
    {
        return Err(CoreError::Validation(format!(
            "{label} must not contain control characters."
        )));
    }
    Ok(Some(text.to_string()))
}

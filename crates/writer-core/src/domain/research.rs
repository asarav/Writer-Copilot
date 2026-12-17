//! Domain rules for the offline research workspace.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::error::{CoreError, CoreResult};

pub const MAX_RESEARCH_TITLE_CHARS: usize = 200;
pub const MAX_RESEARCH_QUESTION_CHARS: usize = 2_000;
pub const MAX_RESEARCH_FINDING_CHARS: usize = 8_000;
pub const MAX_RESEARCH_INTENDED_USE_CHARS: usize = 1_000;
pub const MAX_RESEARCH_UNCERTAINTY_CHARS: usize = 2_000;
pub const MAX_RESEARCH_AUTHOR_CHARS: usize = 200;
pub const MAX_RESEARCH_PUBLISHER_CHARS: usize = 200;
pub const MAX_RESEARCH_URL_CHARS: usize = 2_000;
pub const MAX_RESEARCH_DATE_LABEL_CHARS: usize = 100;
pub const MAX_RESEARCH_LOCATOR_CHARS: usize = 1_000;
pub const MAX_RESEARCH_SUMMARY_CHARS: usize = 4_000;
pub const MAX_RESEARCH_QUALITY_NOTE_CHARS: usize = 1_000;
pub const MAX_RESEARCH_LINK_LOCATOR_CHARS: usize = 500;
pub const MAX_RESEARCH_LINK_EXCERPT_CHARS: usize = 2_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum ResearchSourceType {
    Book,
    Article,
    Website,
    Interview,
    Archive,
    Other,
}

impl ResearchSourceType {
    pub const ALL: [Self; 6] = [
        Self::Book,
        Self::Article,
        Self::Website,
        Self::Interview,
        Self::Archive,
        Self::Other,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Book => "book",
            Self::Article => "article",
            Self::Website => "website",
            Self::Interview => "interview",
            Self::Archive => "archive",
            Self::Other => "other",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|kind| kind.as_str() == value)
            .ok_or_else(|| CoreError::Validation("Choose a valid source type.".to_string()))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum ResearchTargetKind {
    Document,
    Scene,
    Event,
    Entity,
}

impl ResearchTargetKind {
    pub const ALL: [Self; 4] = [Self::Document, Self::Scene, Self::Event, Self::Entity];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Document => "document",
            Self::Scene => "scene",
            Self::Event => "event",
            Self::Entity => "entity",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|kind| kind.as_str() == value)
            .ok_or_else(|| {
                CoreError::Validation("Choose a valid research link target.".to_string())
            })
    }
}

fn validate_text(value: &str, label: &str, max_chars: usize, required: bool) -> CoreResult<String> {
    let text = value.trim();
    if required && text.is_empty() {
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

pub fn validate_research_text(value: &str, label: &str, max_chars: usize) -> CoreResult<String> {
    validate_text(value, label, max_chars, true)
}

pub fn validate_research_optional(
    value: &str,
    label: &str,
    max_chars: usize,
) -> CoreResult<String> {
    validate_text(value, label, max_chars, false)
}

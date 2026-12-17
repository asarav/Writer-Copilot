//! Project style profile rules.
//!
//! The profile records author intent. It is local data and does not analyze
//! prose, produce a score, or call a model.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::error::{CoreError, CoreResult};

pub const MAX_AUDIENCE_CHARS: usize = 120;
pub const MAX_GENRES: usize = 12;
pub const MAX_GENRE_CHARS: usize = 60;
pub const MAX_FREE_TEXT_CHARS: usize = 4_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum PointOfView {
    First,
    Second,
    ThirdLimited,
    ThirdOmniscient,
    Multiple,
    Other,
}

impl PointOfView {
    pub const ALL: [Self; 6] = [
        Self::First,
        Self::Second,
        Self::ThirdLimited,
        Self::ThirdOmniscient,
        Self::Multiple,
        Self::Other,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::First => "first",
            Self::Second => "second",
            Self::ThirdLimited => "third_limited",
            Self::ThirdOmniscient => "third_omniscient",
            Self::Multiple => "multiple",
            Self::Other => "other",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "first" => Ok(Self::First),
            "second" => Ok(Self::Second),
            "third_limited" => Ok(Self::ThirdLimited),
            "third_omniscient" => Ok(Self::ThirdOmniscient),
            "multiple" => Ok(Self::Multiple),
            "other" => Ok(Self::Other),
            _ => Err(CoreError::Validation(
                "Choose a valid point of view.".to_string(),
            )),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum NarrativeTense {
    Past,
    Present,
    Future,
    Mixed,
}

impl NarrativeTense {
    pub const ALL: [Self; 4] = [Self::Past, Self::Present, Self::Future, Self::Mixed];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Past => "past",
            Self::Present => "present",
            Self::Future => "future",
            Self::Mixed => "mixed",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "past" => Ok(Self::Past),
            "present" => Ok(Self::Present),
            "future" => Ok(Self::Future),
            "mixed" => Ok(Self::Mixed),
            _ => Err(CoreError::Validation(
                "Choose a valid narrative tense.".to_string(),
            )),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum NarrativeDistance {
    Intimate,
    Close,
    Balanced,
    Distant,
    Varied,
}

impl NarrativeDistance {
    pub const ALL: [Self; 5] = [
        Self::Intimate,
        Self::Close,
        Self::Balanced,
        Self::Distant,
        Self::Varied,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Intimate => "intimate",
            Self::Close => "close",
            Self::Balanced => "balanced",
            Self::Distant => "distant",
            Self::Varied => "varied",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "intimate" => Ok(Self::Intimate),
            "close" => Ok(Self::Close),
            "balanced" => Ok(Self::Balanced),
            "distant" => Ok(Self::Distant),
            "varied" => Ok(Self::Varied),
            _ => Err(CoreError::Validation(
                "Choose a valid narrative distance.".to_string(),
            )),
        }
    }
}

pub fn validate_audience(value: &str) -> CoreResult<String> {
    validate_required_line(value, "Audience", MAX_AUDIENCE_CHARS)
}

pub fn validate_genres(values: &[String]) -> CoreResult<Vec<String>> {
    let mut genres = Vec::new();
    for value in values {
        let label = value.trim();
        if label.is_empty() {
            continue;
        }
        if label.chars().count() > MAX_GENRE_CHARS {
            return Err(CoreError::Validation(format!(
                "Each genre must be {MAX_GENRE_CHARS} characters or fewer."
            )));
        }
        if label.chars().any(char::is_control) {
            return Err(CoreError::Validation(
                "A genre contains unsupported control characters.".to_string(),
            ));
        }
        if !genres
            .iter()
            .any(|existing: &String| existing.eq_ignore_ascii_case(label))
        {
            genres.push(label.to_string());
        }
    }
    if genres.len() > MAX_GENRES {
        return Err(CoreError::Validation(format!(
            "Use at most {MAX_GENRES} genres."
        )));
    }
    Ok(genres)
}

pub fn validate_free_text(value: &str, field: &str) -> CoreResult<String> {
    let value = value.trim();
    if value.chars().count() > MAX_FREE_TEXT_CHARS {
        return Err(CoreError::Validation(format!(
            "{field} must be {MAX_FREE_TEXT_CHARS} characters or fewer."
        )));
    }
    if value
        .chars()
        .any(|character| character.is_control() && character != '\n' && character != '\t')
    {
        return Err(CoreError::Validation(format!(
            "{field} contains unsupported control characters."
        )));
    }
    Ok(value.to_string())
}

fn validate_required_line(value: &str, field: &str, max_chars: usize) -> CoreResult<String> {
    let value = value.trim();
    if value.is_empty() {
        return Err(CoreError::Validation(format!("{field} is required.")));
    }
    if value.chars().count() > max_chars {
        return Err(CoreError::Validation(format!(
            "{field} must be {max_chars} characters or fewer."
        )));
    }
    if value.chars().any(char::is_control) {
        return Err(CoreError::Validation(format!(
            "{field} contains unsupported control characters."
        )));
    }
    Ok(value.to_string())
}

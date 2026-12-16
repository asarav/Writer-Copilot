//! Domain rules for author-curated visual canon boards and mood boards.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::error::{CoreError, CoreResult};

pub const MAX_BOARD_TITLE_CHARS: usize = 200;
pub const MAX_BOARD_DESCRIPTION_CHARS: usize = 2_000;
pub const MAX_BOARD_GROUP_LABEL_CHARS: usize = 80;
pub const MAX_BOARD_ITEM_NOTE_CHARS: usize = 1_000;
pub const MAX_BOARD_ITEMS: usize = 100;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum VisualBoardKind {
    Canon,
    Mood,
}

impl VisualBoardKind {
    pub const ALL: [Self; 2] = [Self::Canon, Self::Mood];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Canon => "canon",
            Self::Mood => "mood",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|kind| kind.as_str() == value)
            .ok_or_else(|| CoreError::Validation("Choose a valid board type.".to_string()))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum VisualBoardItemType {
    VisualAsset,
    Entity,
    Scene,
    Event,
    MeaningRecord,
}

impl VisualBoardItemType {
    pub const ALL: [Self; 5] = [
        Self::VisualAsset,
        Self::Entity,
        Self::Scene,
        Self::Event,
        Self::MeaningRecord,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::VisualAsset => "visual_asset",
            Self::Entity => "entity",
            Self::Scene => "scene",
            Self::Event => "event",
            Self::MeaningRecord => "meaning_record",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|item_type| item_type.as_str() == value)
            .ok_or_else(|| CoreError::Validation("Choose a valid board item type.".to_string()))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum VisualBoardItemSize {
    Standard,
    Wide,
    Tall,
}

impl VisualBoardItemSize {
    pub const ALL: [Self; 3] = [Self::Standard, Self::Wide, Self::Tall];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Standard => "standard",
            Self::Wide => "wide",
            Self::Tall => "tall",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|size| size.as_str() == value)
            .ok_or_else(|| CoreError::Validation("Choose a valid board item size.".to_string()))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum VisualBoardMoveDirection {
    Earlier,
    Later,
}

impl VisualBoardMoveDirection {
    pub const ALL: [Self; 2] = [Self::Earlier, Self::Later];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Earlier => "earlier",
            Self::Later => "later",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|direction| direction.as_str() == value)
            .ok_or_else(|| CoreError::Validation("Choose a valid move direction.".to_string()))
    }
}

fn has_disallowed_control(text: &str) -> bool {
    text.chars()
        .any(|character| character.is_control() && !matches!(character, '\n' | '\r' | '\t'))
}

pub fn validate_board_title(value: &str) -> CoreResult<String> {
    let text = value.trim();
    if text.is_empty() {
        return Err(CoreError::Validation(
            "Enter a board title before saving.".to_string(),
        ));
    }
    validate_board_text(text, "Board title", MAX_BOARD_TITLE_CHARS)?;
    Ok(text.to_string())
}

pub fn validate_board_description(value: &str) -> CoreResult<String> {
    let text = value.trim();
    validate_board_text(text, "Board description", MAX_BOARD_DESCRIPTION_CHARS)?;
    Ok(text.to_string())
}

pub fn validate_board_group_label(value: Option<&str>) -> CoreResult<Option<String>> {
    let Some(raw) = value else {
        return Ok(None);
    };
    let text = raw.trim();
    if text.is_empty() {
        return Ok(None);
    }
    validate_board_text(text, "Group label", MAX_BOARD_GROUP_LABEL_CHARS)?;
    Ok(Some(text.to_string()))
}

pub fn validate_board_item_note(value: &str) -> CoreResult<String> {
    let text = value.trim();
    validate_board_text(text, "Item note", MAX_BOARD_ITEM_NOTE_CHARS)?;
    Ok(text.to_string())
}

fn validate_board_text(text: &str, label: &str, max_chars: usize) -> CoreResult<()> {
    if text.chars().count() > max_chars {
        return Err(CoreError::Validation(format!(
            "{label} must be {max_chars} characters or fewer."
        )));
    }
    if has_disallowed_control(text) {
        return Err(CoreError::Validation(format!(
            "{label} must not contain control characters."
        )));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_enums_and_validates_board_text() {
        for value in VisualBoardKind::ALL {
            assert_eq!(VisualBoardKind::parse(value.as_str()).unwrap(), value);
        }
        for value in VisualBoardItemType::ALL {
            assert_eq!(VisualBoardItemType::parse(value.as_str()).unwrap(), value);
        }
        for value in VisualBoardItemSize::ALL {
            assert_eq!(VisualBoardItemSize::parse(value.as_str()).unwrap(), value);
        }
        for value in VisualBoardMoveDirection::ALL {
            assert_eq!(
                VisualBoardMoveDirection::parse(value.as_str()).unwrap(),
                value
            );
        }
        assert_eq!(
            validate_board_title("  Saltmere boards  ").unwrap(),
            "Saltmere boards"
        );
        assert!(validate_board_title("   ").is_err());
        assert!(validate_board_title(&"x".repeat(201)).is_err());
        assert!(validate_board_description("Plain text").is_ok());
        assert!(validate_board_description(&"x".repeat(2001)).is_err());
        assert_eq!(validate_board_group_label(Some("  ")).unwrap(), None);
        assert_eq!(
            validate_board_group_label(Some(" People ")).unwrap(),
            Some("People".to_string())
        );
        assert!(validate_board_group_label(Some(&"x".repeat(81))).is_err());
        assert!(validate_board_item_note(&"x".repeat(1001)).is_err());
    }
}

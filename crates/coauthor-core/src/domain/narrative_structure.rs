//! Narrative frame and timeline structure.
//!
//! Phase 2.3 is author-entered. These rules keep the trees project-scoped,
//! acyclic, and explicit about their default outer frame.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::error::{CoreError, CoreResult};

const MAX_LABEL_CHARS: usize = 200;
const MAX_DESCRIPTION_CHARS: usize = 4_000;
const MAX_ORDER_POSITION: u32 = 1_000_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum TimelineKind {
    Story,
    Branch,
}

impl TimelineKind {
    pub const ALL: [Self; 2] = [Self::Story, Self::Branch];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Story => "story",
            Self::Branch => "branch",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "story" => Ok(Self::Story),
            "branch" => Ok(Self::Branch),
            _ => Err(CoreError::Validation(
                "Choose a valid timeline kind.".to_string(),
            )),
        }
    }
}

pub fn validate_narrative_label(value: &str, field: &str) -> CoreResult<String> {
    let value = value.split_whitespace().collect::<Vec<_>>().join(" ");
    if value.is_empty() {
        return Err(CoreError::Validation(format!("Give this {field} a label.")));
    }
    if value.chars().count() > MAX_LABEL_CHARS {
        return Err(CoreError::Validation(format!(
            "{field} labels must be {MAX_LABEL_CHARS} characters or fewer."
        )));
    }
    if value.chars().any(char::is_control) {
        return Err(CoreError::Validation(format!(
            "{field} labels must not contain control characters."
        )));
    }
    Ok(value)
}

pub fn validate_narrative_description(value: Option<&str>) -> CoreResult<String> {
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

pub fn validate_narrative_order_positions(
    story_order: Option<u32>,
    reveal_order: Option<u32>,
    manuscript_order: Option<u32>,
) -> CoreResult<()> {
    for (label, value) in [
        ("Story order", story_order),
        ("Reveal order", reveal_order),
        ("Manuscript order", manuscript_order),
    ] {
        if value.is_some_and(|value| value > MAX_ORDER_POSITION) {
            return Err(CoreError::Validation(format!(
                "{label} must be {MAX_ORDER_POSITION} or lower."
            )));
        }
    }
    Ok(())
}

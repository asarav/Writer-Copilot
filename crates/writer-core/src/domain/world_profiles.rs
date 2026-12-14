//! Static world profile rules for locations and organizations.
//!
//! A profile is author-entered. It does not change event outcomes, simulate a
//! world, or derive facts from prose.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::error::{CoreError, CoreResult};
use crate::domain::narrative::EntityKind;

const MAX_DETAILS_CHARS: usize = 20_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum WorldProfileKind {
    Location,
    Organization,
}

impl WorldProfileKind {
    pub const ALL: [Self; 2] = [Self::Location, Self::Organization];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Location => "location",
            Self::Organization => "organization",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "location" => Ok(Self::Location),
            "organization" => Ok(Self::Organization),
            _ => Err(CoreError::Validation(
                "Choose a valid world profile kind.".to_string(),
            )),
        }
    }
}

pub fn profile_kind_for_entity(kind: EntityKind) -> CoreResult<WorldProfileKind> {
    match kind {
        EntityKind::Location => Ok(WorldProfileKind::Location),
        EntityKind::Organization => Ok(WorldProfileKind::Organization),
        _ => Err(CoreError::Validation(
            "World profiles belong only to locations and organizations.".to_string(),
        )),
    }
}

pub fn validate_world_details(value: Option<&str>) -> CoreResult<String> {
    let value = value.unwrap_or_default().trim();
    if value.chars().count() > MAX_DETAILS_CHARS {
        return Err(CoreError::Validation(format!(
            "World profile details must be {MAX_DETAILS_CHARS} characters or fewer."
        )));
    }
    if value
        .chars()
        .any(|character| character.is_control() && character != '\n' && character != '\t')
    {
        return Err(CoreError::Validation(
            "The world profile details contain unsupported control characters.".to_string(),
        ));
    }
    Ok(value.to_string())
}

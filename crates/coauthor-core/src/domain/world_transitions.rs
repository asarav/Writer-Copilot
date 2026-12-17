//! Domain rules for authored world state transitions and event consequences.
//!
//! Transitions are author-entered history records. They never simulate a world,
//! modify static world profiles, or cascade into other records.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::error::{CoreError, CoreResult};

pub const MAX_STATE_CHARS: usize = 4_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum WorldTransitionTiming {
    Immediate,
    Delayed,
}

impl WorldTransitionTiming {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Immediate => "immediate",
            Self::Delayed => "delayed",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "immediate" => Ok(Self::Immediate),
            "delayed" => Ok(Self::Delayed),
            _ => Err(CoreError::Validation(
                "Choose a valid transition timing.".to_string(),
            )),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum WorldTransitionCategory {
    Physical,
    Environmental,
    Demographic,
    Social,
    Cultural,
    Political,
    Military,
    Economic,
    Institutional,
    SymbolicThematic,
}

impl WorldTransitionCategory {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Physical => "physical",
            Self::Environmental => "environmental",
            Self::Demographic => "demographic",
            Self::Social => "social",
            Self::Cultural => "cultural",
            Self::Political => "political",
            Self::Military => "military",
            Self::Economic => "economic",
            Self::Institutional => "institutional",
            Self::SymbolicThematic => "symbolic_thematic",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "physical" => Ok(Self::Physical),
            "environmental" => Ok(Self::Environmental),
            "demographic" => Ok(Self::Demographic),
            "social" => Ok(Self::Social),
            "cultural" => Ok(Self::Cultural),
            "political" => Ok(Self::Political),
            "military" => Ok(Self::Military),
            "economic" => Ok(Self::Economic),
            "institutional" => Ok(Self::Institutional),
            "symbolic_thematic" => Ok(Self::SymbolicThematic),
            _ => Err(CoreError::Validation(
                "Choose a valid consequence category.".to_string(),
            )),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum WorldTransitionDirectness {
    Direct,
    Indirect,
}

impl WorldTransitionDirectness {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Direct => "direct",
            Self::Indirect => "indirect",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "direct" => Ok(Self::Direct),
            "indirect" => Ok(Self::Indirect),
            _ => Err(CoreError::Validation(
                "Choose whether the consequence is direct or indirect.".to_string(),
            )),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum WorldTransitionBasis {
    Explicit,
    Deterministic,
    Hypothesis,
}

impl WorldTransitionBasis {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Explicit => "explicit",
            Self::Deterministic => "deterministic",
            Self::Hypothesis => "hypothesis",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "explicit" => Ok(Self::Explicit),
            "deterministic" => Ok(Self::Deterministic),
            "hypothesis" => Ok(Self::Hypothesis),
            _ => Err(CoreError::Validation(
                "Choose a valid consequence basis.".to_string(),
            )),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum WorldTransitionCertainty {
    Certain,
    Likely,
    Possible,
    Speculative,
}

impl WorldTransitionCertainty {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Certain => "certain",
            Self::Likely => "likely",
            Self::Possible => "possible",
            Self::Speculative => "speculative",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "certain" => Ok(Self::Certain),
            "likely" => Ok(Self::Likely),
            "possible" => Ok(Self::Possible),
            "speculative" => Ok(Self::Speculative),
            _ => Err(CoreError::Validation(
                "Choose a valid consequence certainty.".to_string(),
            )),
        }
    }
}

/// Validate and trim an author-entered prior or new state.
pub fn validate_world_state(value: &str, label: &str) -> CoreResult<String> {
    let state = value.trim();
    if state.is_empty() {
        return Err(CoreError::Validation(format!(
            "Enter the {label} before saving."
        )));
    }
    if state.chars().count() > MAX_STATE_CHARS {
        return Err(CoreError::Validation(format!(
            "The {label} must be {MAX_STATE_CHARS} characters or fewer."
        )));
    }
    if state
        .chars()
        .any(|character| character.is_control() && !matches!(character, '\n' | '\r' | '\t'))
    {
        return Err(CoreError::Validation(format!(
            "The {label} must not contain control characters."
        )));
    }
    Ok(state.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_world_states() {
        assert_eq!(
            validate_world_state("  The harbour is closed.  ", "prior state").unwrap(),
            "The harbour is closed."
        );
        assert!(validate_world_state("   ", "new state").is_err());
        assert!(validate_world_state(&"x".repeat(4_001), "new state").is_err());
        assert!(validate_world_state("bad\u{0007}state", "prior state").is_err());
        assert!(validate_world_state("line one\nline two", "prior state").is_ok());
    }

    #[test]
    fn parses_every_transition_enum() {
        for timing in [
            WorldTransitionTiming::Immediate,
            WorldTransitionTiming::Delayed,
        ] {
            assert_eq!(
                WorldTransitionTiming::parse(timing.as_str()).unwrap(),
                timing
            );
        }
        for category in [
            WorldTransitionCategory::Physical,
            WorldTransitionCategory::Environmental,
            WorldTransitionCategory::Demographic,
            WorldTransitionCategory::Social,
            WorldTransitionCategory::Cultural,
            WorldTransitionCategory::Political,
            WorldTransitionCategory::Military,
            WorldTransitionCategory::Economic,
            WorldTransitionCategory::Institutional,
            WorldTransitionCategory::SymbolicThematic,
        ] {
            assert_eq!(
                WorldTransitionCategory::parse(category.as_str()).unwrap(),
                category
            );
        }
        assert_eq!(
            WorldTransitionCategory::SymbolicThematic.as_str(),
            "symbolic_thematic"
        );
        for directness in [
            WorldTransitionDirectness::Direct,
            WorldTransitionDirectness::Indirect,
        ] {
            assert_eq!(
                WorldTransitionDirectness::parse(directness.as_str()).unwrap(),
                directness
            );
        }
        for basis in [
            WorldTransitionBasis::Explicit,
            WorldTransitionBasis::Deterministic,
            WorldTransitionBasis::Hypothesis,
        ] {
            assert_eq!(WorldTransitionBasis::parse(basis.as_str()).unwrap(), basis);
        }
        for certainty in [
            WorldTransitionCertainty::Certain,
            WorldTransitionCertainty::Likely,
            WorldTransitionCertainty::Possible,
            WorldTransitionCertainty::Speculative,
        ] {
            assert_eq!(
                WorldTransitionCertainty::parse(certainty.as_str()).unwrap(),
                certainty
            );
        }
        assert!(WorldTransitionTiming::parse("later").is_err());
        assert!(WorldTransitionCategory::parse("other").is_err());
        assert!(WorldTransitionDirectness::parse("other").is_err());
        assert!(WorldTransitionBasis::parse("other").is_err());
        assert!(WorldTransitionCertainty::parse("other").is_err());
    }
}

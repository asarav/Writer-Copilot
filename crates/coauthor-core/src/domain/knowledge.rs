//! Domain rules for character knowledge, conflicts, and reader reveal claims.
//!
//! Claims are author-entered. Normalization is only for exact matching and
//! conflict grouping; the original claim text is always preserved for display.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::error::{CoreError, CoreResult};

pub const MAX_CLAIM_CHARS: usize = 4_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum CharacterKnowledgeStance {
    Knows,
    Believes,
    Suspects,
    Misunderstands,
    Conceals,
}

impl CharacterKnowledgeStance {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Knows => "knows",
            Self::Believes => "believes",
            Self::Suspects => "suspects",
            Self::Misunderstands => "misunderstands",
            Self::Conceals => "conceals",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "knows" => Ok(Self::Knows),
            "believes" => Ok(Self::Believes),
            "suspects" => Ok(Self::Suspects),
            "misunderstands" => Ok(Self::Misunderstands),
            "conceals" => Ok(Self::Conceals),
            _ => Err(CoreError::Validation(
                "Choose a valid knowledge stance.".to_string(),
            )),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum CharacterKnowledgeAccuracy {
    Accurate,
    Inaccurate,
    Unknown,
}

impl CharacterKnowledgeAccuracy {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Accurate => "accurate",
            Self::Inaccurate => "inaccurate",
            Self::Unknown => "unknown",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "accurate" => Ok(Self::Accurate),
            "inaccurate" => Ok(Self::Inaccurate),
            "unknown" => Ok(Self::Unknown),
            _ => Err(CoreError::Validation(
                "Choose a valid knowledge accuracy.".to_string(),
            )),
        }
    }
}

/// Validate and trim an author-entered knowledge or reveal claim.
pub fn validate_claim(value: &str) -> CoreResult<String> {
    let claim = value.trim();
    if claim.is_empty() {
        return Err(CoreError::Validation(
            "Enter a claim before saving.".to_string(),
        ));
    }
    if claim.chars().count() > MAX_CLAIM_CHARS {
        return Err(CoreError::Validation(
            "The claim must be 4000 characters or fewer.".to_string(),
        ));
    }
    if claim
        .chars()
        .any(|character| character.is_control() && !matches!(character, '\n' | '\r' | '\t'))
    {
        return Err(CoreError::Validation(
            "The claim must not contain control characters.".to_string(),
        ));
    }
    Ok(claim.to_string())
}

/// Lowercase Unicode and collapse whitespace. Punctuation is preserved, so
/// claims only match when their wording agrees apart from case and spacing.
pub fn normalize_claim(value: &str) -> String {
    value
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

/// Two active knowledge records conflict when their known accuracy values
/// disagree (ignoring unknown), or when one knows and the other misunderstands.
pub fn knowledge_conflicts(
    left_stance: CharacterKnowledgeStance,
    left_accuracy: CharacterKnowledgeAccuracy,
    right_stance: CharacterKnowledgeStance,
    right_accuracy: CharacterKnowledgeAccuracy,
) -> bool {
    let accuracy_disagrees = left_accuracy != CharacterKnowledgeAccuracy::Unknown
        && right_accuracy != CharacterKnowledgeAccuracy::Unknown
        && left_accuracy != right_accuracy;
    let stance_disagrees = matches!(
        (left_stance, right_stance),
        (
            CharacterKnowledgeStance::Knows,
            CharacterKnowledgeStance::Misunderstands
        ) | (
            CharacterKnowledgeStance::Misunderstands,
            CharacterKnowledgeStance::Knows
        )
    );
    accuracy_disagrees || stance_disagrees
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_and_normalizes_claims() {
        assert_eq!(
            validate_claim("  Mara knows the gate.  ").unwrap(),
            "Mara knows the gate."
        );
        assert!(validate_claim("   ").is_err());
        assert!(validate_claim(&"x".repeat(4_001)).is_err());
        assert!(validate_claim("bad\u{0007}claim").is_err());
        assert_eq!(
            normalize_claim("  Mara   KNOWS\tThe Gate!  "),
            "mara knows the gate!"
        );
        assert_ne!(
            normalize_claim("Mara knows the gate."),
            normalize_claim("Mara knows the gate")
        );
    }

    #[test]
    fn parses_stances_and_accuracy() {
        for stance in [
            CharacterKnowledgeStance::Knows,
            CharacterKnowledgeStance::Believes,
            CharacterKnowledgeStance::Suspects,
            CharacterKnowledgeStance::Misunderstands,
            CharacterKnowledgeStance::Conceals,
        ] {
            assert_eq!(
                CharacterKnowledgeStance::parse(stance.as_str()).unwrap(),
                stance
            );
        }
        for accuracy in [
            CharacterKnowledgeAccuracy::Accurate,
            CharacterKnowledgeAccuracy::Inaccurate,
            CharacterKnowledgeAccuracy::Unknown,
        ] {
            assert_eq!(
                CharacterKnowledgeAccuracy::parse(accuracy.as_str()).unwrap(),
                accuracy
            );
        }
        assert!(CharacterKnowledgeStance::parse("other").is_err());
        assert!(CharacterKnowledgeAccuracy::parse("other").is_err());
    }

    #[test]
    fn conflict_matrix_is_deterministic() {
        use CharacterKnowledgeAccuracy::{Accurate, Inaccurate, Unknown};
        use CharacterKnowledgeStance::{Believes, Conceals, Knows, Misunderstands, Suspects};

        assert!(knowledge_conflicts(
            Knows,
            Accurate,
            Misunderstands,
            Accurate
        ));
        assert!(knowledge_conflicts(Misunderstands, Unknown, Knows, Unknown));
        assert!(knowledge_conflicts(
            Believes, Accurate, Believes, Inaccurate
        ));
        assert!(!knowledge_conflicts(Believes, Accurate, Believes, Unknown));
        assert!(!knowledge_conflicts(Suspects, Unknown, Conceals, Unknown));
        assert!(!knowledge_conflicts(Knows, Inaccurate, Knows, Inaccurate));
        assert!(!knowledge_conflicts(Conceals, Accurate, Believes, Accurate));
    }
}

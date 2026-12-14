//! Author-entered scenes and events.
//!
//! Phase 2.4 does not extract or infer these records. These rules keep titles,
//! summaries, block ranges, and review text explicit and bounded.

use crate::domain::error::{CoreError, CoreResult};

const MAX_TITLE_CHARS: usize = 200;
const MAX_SUMMARY_CHARS: usize = 4_000;

pub fn validate_narrative_title(value: &str, field: &str) -> CoreResult<String> {
    let value = value.split_whitespace().collect::<Vec<_>>().join(" ");
    if value.is_empty() {
        return Err(CoreError::Validation(format!("Give this {field} a title.")));
    }
    if value.chars().count() > MAX_TITLE_CHARS {
        return Err(CoreError::Validation(format!(
            "{field} titles must be {MAX_TITLE_CHARS} characters or fewer."
        )));
    }
    if value.chars().any(char::is_control) {
        return Err(CoreError::Validation(format!(
            "{field} titles must not contain control characters."
        )));
    }
    Ok(value)
}

pub fn validate_narrative_summary(value: Option<&str>, field: &str) -> CoreResult<String> {
    let value = value.unwrap_or_default().trim();
    if value.chars().count() > MAX_SUMMARY_CHARS {
        return Err(CoreError::Validation(format!(
            "{field} summaries must be {MAX_SUMMARY_CHARS} characters or fewer."
        )));
    }
    if value
        .chars()
        .any(|character| character.is_control() && character != '\n' && character != '\t')
    {
        return Err(CoreError::Validation(format!(
            "The {field} summary contains unsupported control characters."
        )));
    }
    Ok(value.to_string())
}

pub fn validate_block_range(start_block: u32, end_block: u32) -> CoreResult<()> {
    if start_block > end_block {
        return Err(CoreError::Validation(
            "The end block must be the same as or after the start block.".to_string(),
        ));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_titles_summaries_and_block_ranges() {
        assert_eq!(
            validate_narrative_title("  The   salt road ", "scene").expect("title"),
            "The salt road"
        );
        assert!(validate_narrative_title(" ", "scene").is_err());
        assert!(validate_narrative_summary(Some(&"x".repeat(4_001)), "scene").is_err());
        assert!(validate_block_range(2, 1).is_err());
        assert!(validate_block_range(1, 2).is_ok());
    }
}

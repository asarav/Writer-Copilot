//! Region placement rules for structured-data location maps.
//!
//! A placement is optional author metadata. It never changes entities, world
//! profiles, scenes, events, transitions, or manuscript text.

use crate::domain::error::{CoreError, CoreResult};

pub const MAX_REGION_LABEL_CHARS: usize = 80;

/// Normalize and validate an author-entered region label.
pub fn validate_region_label(value: &str) -> CoreResult<String> {
    let label = value.split_whitespace().collect::<Vec<_>>().join(" ");
    if label.is_empty() {
        return Err(CoreError::Validation(
            "Enter a region name before saving.".to_string(),
        ));
    }
    if label.chars().count() > MAX_REGION_LABEL_CHARS {
        return Err(CoreError::Validation(format!(
            "Region names must be {MAX_REGION_LABEL_CHARS} characters or fewer."
        )));
    }
    if label.chars().any(char::is_control) {
        return Err(CoreError::Validation(
            "Region names must not contain control characters.".to_string(),
        ));
    }
    Ok(label)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_and_validates_region_labels() {
        assert_eq!(
            validate_region_label("  The   North Coast  ").expect("valid"),
            "The North Coast"
        );
        assert_eq!(
            validate_region_label("   ").expect_err("empty").code(),
            "validation_error"
        );
        assert_eq!(
            validate_region_label(&"x".repeat(81))
                .expect_err("too long")
                .code(),
            "validation_error"
        );
        assert_eq!(
            validate_region_label("bad\u{0}label")
                .expect_err("control")
                .code(),
            "validation_error"
        );
    }
}

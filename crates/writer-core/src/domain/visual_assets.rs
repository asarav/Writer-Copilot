//! Domain rules for local visual assets, provenance, and approval lifecycle.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::error::{CoreError, CoreResult};

pub const MAX_VISUAL_TITLE_CHARS: usize = 200;
pub const MAX_VISUAL_DESCRIPTION_CHARS: usize = 4_000;
pub const MAX_VISUAL_ALT_TEXT_CHARS: usize = 500;
pub const MAX_VISUAL_SOURCE_URL_CHARS: usize = 2_000;
pub const MAX_VISUAL_CREATOR_CHARS: usize = 200;
pub const MAX_VISUAL_ATTRIBUTION_CHARS: usize = 1_000;
pub const MAX_VISUAL_LICENSE_CHARS: usize = 500;
pub const MAX_VISUAL_RESTRICTIONS_CHARS: usize = 2_000;
pub const MAX_VISUAL_PUBLICATION_NOTE_CHARS: usize = 1_000;
pub const MAX_VISUAL_ORIGINAL_FILE_NAME_CHARS: usize = 500;
pub const MAX_VISUAL_BYTES: usize = 12 * 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum VisualAssetType {
    Character,
    Location,
    Environment,
    Scene,
    Event,
    Object,
    Map,
    Diagram,
    MoodBoard,
    Storyboard,
    Cover,
    InteriorIllustration,
    Promotional,
    Other,
}

impl VisualAssetType {
    pub const ALL: [Self; 14] = [
        Self::Character,
        Self::Location,
        Self::Environment,
        Self::Scene,
        Self::Event,
        Self::Object,
        Self::Map,
        Self::Diagram,
        Self::MoodBoard,
        Self::Storyboard,
        Self::Cover,
        Self::InteriorIllustration,
        Self::Promotional,
        Self::Other,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Character => "character",
            Self::Location => "location",
            Self::Environment => "environment",
            Self::Scene => "scene",
            Self::Event => "event",
            Self::Object => "object",
            Self::Map => "map",
            Self::Diagram => "diagram",
            Self::MoodBoard => "mood_board",
            Self::Storyboard => "storyboard",
            Self::Cover => "cover",
            Self::InteriorIllustration => "interior_illustration",
            Self::Promotional => "promotional",
            Self::Other => "other",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|kind| kind.as_str() == value)
            .ok_or_else(|| CoreError::Validation("Choose a valid visual asset type.".to_string()))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum VisualAssetOrigin {
    Imported,
    Retrieved,
    Generated,
    ApplicationRendered,
}

impl VisualAssetOrigin {
    pub const ALL: [Self; 4] = [
        Self::Imported,
        Self::Retrieved,
        Self::Generated,
        Self::ApplicationRendered,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Imported => "imported",
            Self::Retrieved => "retrieved",
            Self::Generated => "generated",
            Self::ApplicationRendered => "application_rendered",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|origin| origin.as_str() == value)
            .ok_or_else(|| CoreError::Validation("Choose a valid visual asset origin.".to_string()))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum VisualAssetLifecycleStatus {
    Reference,
    Exploratory,
    Candidate,
    Approved,
    ProductionReady,
    Published,
    Superseded,
}

impl VisualAssetLifecycleStatus {
    pub const ALL: [Self; 7] = [
        Self::Reference,
        Self::Exploratory,
        Self::Candidate,
        Self::Approved,
        Self::ProductionReady,
        Self::Published,
        Self::Superseded,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Reference => "reference",
            Self::Exploratory => "exploratory",
            Self::Candidate => "candidate",
            Self::Approved => "approved",
            Self::ProductionReady => "production_ready",
            Self::Published => "published",
            Self::Superseded => "superseded",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|status| status.as_str() == value)
            .ok_or_else(|| {
                CoreError::Validation("Choose a valid visual asset lifecycle status.".to_string())
            })
    }

    pub fn is_approved(self) -> bool {
        matches!(
            self,
            Self::Approved | Self::ProductionReady | Self::Published
        )
    }

    pub fn is_superseded(self) -> bool {
        self == Self::Superseded
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum VisualAssetPublicationStatus {
    Unreviewed,
    Approved,
    NotApproved,
}

impl VisualAssetPublicationStatus {
    pub const ALL: [Self; 3] = [Self::Unreviewed, Self::Approved, Self::NotApproved];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Unreviewed => "unreviewed",
            Self::Approved => "approved",
            Self::NotApproved => "not_approved",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|status| status.as_str() == value)
            .ok_or_else(|| {
                CoreError::Validation("Choose a valid publication rights status.".to_string())
            })
    }
}

fn has_disallowed_control(text: &str) -> bool {
    text.chars()
        .any(|character| character.is_control() && !matches!(character, '\n' | '\r' | '\t'))
}

pub fn validate_visual_text(value: &str, label: &str, max_chars: usize) -> CoreResult<String> {
    let text = value.trim();
    if text.is_empty() {
        return Err(CoreError::Validation(format!(
            "Enter a {label} before saving."
        )));
    }
    validate_bounded_text(text, label, max_chars)?;
    Ok(text.to_string())
}

pub fn validate_visual_description(value: &str) -> CoreResult<String> {
    let text = value.trim();
    validate_bounded_text(text, "description", MAX_VISUAL_DESCRIPTION_CHARS)?;
    Ok(text.to_string())
}

pub fn validate_optional_visual_text(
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
    validate_bounded_text(text, label, max_chars)?;
    Ok(Some(text.to_string()))
}

fn validate_bounded_text(text: &str, label: &str, max_chars: usize) -> CoreResult<()> {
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

pub fn validate_visual_source_url(value: Option<&str>) -> CoreResult<Option<String>> {
    let Some(url) =
        validate_optional_visual_text(value, "source URL", MAX_VISUAL_SOURCE_URL_CHARS)?
    else {
        return Ok(None);
    };
    let lower = url.to_ascii_lowercase();
    let has_scheme = lower.starts_with("http://") || lower.starts_with("https://");
    let remainder = if lower.starts_with("https://") {
        &url[8..]
    } else if lower.starts_with("http://") {
        &url[7..]
    } else {
        ""
    };
    if !has_scheme || remainder.trim().is_empty() || url.chars().any(char::is_whitespace) {
        return Err(CoreError::Validation(
            "Source URL must start with http:// or https://.".to_string(),
        ));
    }
    Ok(Some(url))
}

pub fn validate_publication_note(value: Option<&str>) -> CoreResult<String> {
    Ok(
        validate_optional_visual_text(
            value,
            "publication note",
            MAX_VISUAL_PUBLICATION_NOTE_CHARS,
        )?
        .unwrap_or_default(),
    )
}

pub fn validate_original_file_name(value: &str) -> CoreResult<String> {
    let name = value.trim();
    if name.is_empty() {
        return Err(CoreError::Validation(
            "The chosen image file has no usable name.".to_string(),
        ));
    }
    if name.chars().count() > MAX_VISUAL_ORIGINAL_FILE_NAME_CHARS {
        return Err(CoreError::Validation(
            "The image file name must be 500 characters or fewer.".to_string(),
        ));
    }
    if name.contains('/') || name.contains('\\') || has_disallowed_control(name) {
        return Err(CoreError::Validation(
            "The image file name is not valid.".to_string(),
        ));
    }
    Ok(name.to_string())
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ImageFileFormat {
    pub mime_type: &'static str,
    pub extension: &'static str,
}

pub fn validate_image_bytes(bytes: &[u8]) -> CoreResult<ImageFileFormat> {
    if bytes.is_empty() {
        return Err(CoreError::Validation(
            "The chosen image file is empty.".to_string(),
        ));
    }
    if bytes.len() > MAX_VISUAL_BYTES {
        return Err(CoreError::Validation(
            "Choose an image file of 12 MiB or less.".to_string(),
        ));
    }
    if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]) {
        return Ok(ImageFileFormat {
            mime_type: "image/png",
            extension: "png",
        });
    }
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Ok(ImageFileFormat {
            mime_type: "image/jpeg",
            extension: "jpg",
        });
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Ok(ImageFileFormat {
            mime_type: "image/webp",
            extension: "webp",
        });
    }
    Err(CoreError::Validation(
        "Choose a PNG, JPEG, or WebP image.".to_string(),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_enums_and_validates_image_signatures() {
        for value in VisualAssetType::ALL {
            assert_eq!(VisualAssetType::parse(value.as_str()).unwrap(), value);
        }
        for value in VisualAssetOrigin::ALL {
            assert_eq!(VisualAssetOrigin::parse(value.as_str()).unwrap(), value);
        }
        for value in VisualAssetLifecycleStatus::ALL {
            assert_eq!(
                VisualAssetLifecycleStatus::parse(value.as_str()).unwrap(),
                value
            );
        }
        for value in VisualAssetPublicationStatus::ALL {
            assert_eq!(
                VisualAssetPublicationStatus::parse(value.as_str()).unwrap(),
                value
            );
        }
        assert_eq!(
            validate_image_bytes(&[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])
                .unwrap()
                .mime_type,
            "image/png"
        );
        assert_eq!(
            validate_image_bytes(&[0xFF, 0xD8, 0xFF, 0xE0])
                .unwrap()
                .mime_type,
            "image/jpeg"
        );
        assert_eq!(
            validate_image_bytes(b"RIFFxxxxWEBP").unwrap().mime_type,
            "image/webp"
        );
        assert!(validate_image_bytes(b"").is_err());
        assert!(validate_image_bytes(b"<svg></svg>").is_err());
        assert!(validate_image_bytes(b"GIF89a").is_err());
    }

    #[test]
    fn validates_bounded_text_and_source_urls() {
        assert_eq!(
            validate_visual_text("  Homecoming  ", "title", 200).unwrap(),
            "Homecoming"
        );
        assert!(validate_visual_text("   ", "title", 200).is_err());
        assert!(validate_visual_text("bad\u{0007}text", "title", 200).is_err());
        assert_eq!(
            validate_visual_source_url(Some("https://example.com/art")).unwrap(),
            Some("https://example.com/art".to_string())
        );
        assert_eq!(validate_visual_source_url(Some("  ")).unwrap(), None);
        assert!(validate_visual_source_url(Some("javascript:alert(1)")).is_err());
        assert!(validate_visual_source_url(Some("https://")).is_err());
        assert!(validate_visual_source_url(Some("https://example.com/a b")).is_err());
        assert!(validate_original_file_name("../escape.png").is_err());
    }
}

//! Publication metadata, layout profile, and format-support rules.
//!
//! The rules here are deterministic and local. PDF and EPUB exports read only
//! committed revisions; this module never touches SQLite, the network, or
//! manuscript files.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::document_formats::push_warning;
use crate::domain::error::{CoreError, CoreResult};

pub const MAX_PUBLICATION_TITLE_CHARS: usize = 200;
pub const MAX_PUBLICATION_AUTHOR_CHARS: usize = 200;
pub const MAX_PUBLICATION_PUBLISHER_CHARS: usize = 200;
pub const MAX_PUBLICATION_LANGUAGE_CHARS: usize = 35;
pub const MAX_PUBLICATION_RIGHTS_CHARS: usize = 500;
pub const MAX_PUBLICATION_DEDICATION_CHARS: usize = 1000;
pub const MAX_PUBLICATION_ACKNOWLEDGMENTS_CHARS: usize = 4000;
pub const MAX_PUBLICATION_ABOUT_AUTHOR_CHARS: usize = 2000;
pub const MIN_BODY_FONT_SIZE: u32 = 9;
pub const MAX_BODY_FONT_SIZE: u32 = 14;
pub const MIN_LINE_HEIGHT: u32 = 120;
pub const MAX_LINE_HEIGHT: u32 = 180;

pub const LINK_PLAIN_TEXT_WARNING: &str = "Links were kept as plain text.";
pub const UNDERLINE_PLAIN_TEXT_WARNING: &str = "Underlined text was kept as plain text.";
pub const STRIKE_PLAIN_TEXT_WARNING: &str = "Strike-through was kept as plain text.";
pub const INLINE_CODE_PLAIN_TEXT_WARNING: &str = "Inline code was kept as plain text.";
pub const CODE_BLOCK_PLAIN_TEXT_WARNING: &str = "Code blocks were exported as plain text.";
pub const PDF_CHARACTERS_WARNING: &str = "Some characters could not be represented in the built-in PDF fonts and were replaced with '?'.";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum TrimSize {
    A5,
    Trade,
    Letter,
    A4,
}

impl TrimSize {
    pub const ALL: [Self; 4] = [Self::A5, Self::Trade, Self::Letter, Self::A4];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::A5 => "a5",
            Self::Trade => "trade",
            Self::Letter => "letter",
            Self::A4 => "a4",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|trim| trim.as_str() == value)
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::A5 => "A5 (148 × 210 mm)",
            Self::Trade => "Trade (6 × 9 in)",
            Self::Letter => "Letter (8.5 × 11 in)",
            Self::A4 => "A4 (210 × 297 mm)",
        }
    }

    /// Page width and height in PDF points (1/72 inch).
    pub fn points(self) -> (f32, f32) {
        match self {
            Self::A5 => (419.53, 595.28),
            Self::Trade => (432.0, 648.0),
            Self::Letter => (612.0, 792.0),
            Self::A4 => (595.28, 841.89),
        }
    }
}

/// Shared page geometry used by the PDF writer and preflight estimates.
pub const PAGE_MARGIN_X_RATIO: f32 = 0.11;
pub const PAGE_MARGIN_X_MIN: f32 = 36.0;
pub const PAGE_MARGIN_TOP_RATIO: f32 = 0.095;
pub const PAGE_MARGIN_TOP_MIN: f32 = 42.0;
pub const PAGE_MARGIN_BOTTOM_RATIO: f32 = 0.11;
pub const PAGE_MARGIN_BOTTOM_MIN: f32 = 46.0;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct PageMetrics {
    pub width: f32,
    pub height: f32,
    pub margin_x: f32,
    pub top: f32,
    pub bottom: f32,
    pub content_width: f32,
    pub content_height: f32,
}

pub fn page_metrics(trim: TrimSize) -> PageMetrics {
    let (width, height) = trim.points();
    let margin_x = (width * PAGE_MARGIN_X_RATIO).max(PAGE_MARGIN_X_MIN);
    let top = (height * PAGE_MARGIN_TOP_RATIO).max(PAGE_MARGIN_TOP_MIN);
    let bottom = (height * PAGE_MARGIN_BOTTOM_RATIO).max(PAGE_MARGIN_BOTTOM_MIN);
    PageMetrics {
        width,
        height,
        margin_x,
        top,
        bottom,
        content_width: width - 2.0 * margin_x,
        content_height: height - top - bottom,
    }
}

fn validate_publication_text(
    value: &str,
    label: &str,
    max_chars: usize,
    required: bool,
) -> CoreResult<String> {
    let text = value.trim();
    if required && text.is_empty() {
        return Err(CoreError::Validation(format!("{label} is required.")));
    }
    if text.chars().count() > max_chars {
        return Err(CoreError::Validation(format!(
            "{label} must be {max_chars} characters or fewer."
        )));
    }
    if text.chars().any(char::is_control) {
        return Err(CoreError::Validation(format!(
            "{label} must not contain control characters."
        )));
    }
    Ok(text.to_string())
}

pub fn validate_publication_title(value: &str) -> CoreResult<String> {
    validate_publication_text(
        value,
        "Publication title",
        MAX_PUBLICATION_TITLE_CHARS,
        true,
    )
}

pub fn validate_publication_author(value: &str) -> CoreResult<String> {
    validate_publication_text(value, "Author", MAX_PUBLICATION_AUTHOR_CHARS, false)
}

pub fn validate_publication_publisher(value: &str) -> CoreResult<String> {
    validate_publication_text(value, "Publisher", MAX_PUBLICATION_PUBLISHER_CHARS, false)
}

pub fn validate_publication_rights(value: &str) -> CoreResult<String> {
    validate_publication_text(value, "Rights notice", MAX_PUBLICATION_RIGHTS_CHARS, false)
}

fn validate_publication_matter(value: &str, label: &str, max_chars: usize) -> CoreResult<String> {
    let normalized = value.replace("\r\n", "\n").replace('\r', "\n");
    let text = normalized.trim();
    if text.chars().count() > max_chars {
        return Err(CoreError::Validation(format!(
            "{label} must be {max_chars} characters or fewer."
        )));
    }
    if text
        .chars()
        .any(|character| character.is_control() && !matches!(character, '\n' | '\t'))
    {
        return Err(CoreError::Validation(format!(
            "{label} must not contain control characters."
        )));
    }
    Ok(text.to_string())
}

pub fn validate_publication_dedication(value: &str) -> CoreResult<String> {
    validate_publication_matter(value, "Dedication", MAX_PUBLICATION_DEDICATION_CHARS)
}

pub fn validate_publication_acknowledgments(value: &str) -> CoreResult<String> {
    validate_publication_matter(
        value,
        "Acknowledgments",
        MAX_PUBLICATION_ACKNOWLEDGMENTS_CHARS,
    )
}

pub fn validate_publication_about_author(value: &str) -> CoreResult<String> {
    validate_publication_matter(
        value,
        "About the author",
        MAX_PUBLICATION_ABOUT_AUTHOR_CHARS,
    )
}

pub fn validate_publication_language(value: &str) -> CoreResult<String> {
    let language = value.trim();
    if language.is_empty() || language.chars().count() > MAX_PUBLICATION_LANGUAGE_CHARS {
        return Err(CoreError::Validation(
            "Use a language code such as en or en-GB.".to_string(),
        ));
    }
    let mut parts = language.split('-');
    let primary = parts.next().unwrap_or_default();
    let primary_ok = (2..=3).contains(&primary.chars().count())
        && primary
            .chars()
            .all(|character| character.is_ascii_alphabetic());
    let subtags_ok = parts.all(|part| {
        (2..=8).contains(&part.chars().count())
            && part
                .chars()
                .all(|character| character.is_ascii_alphanumeric())
    });
    if !primary_ok || !subtags_ok {
        return Err(CoreError::Validation(
            "Use a language code such as en or en-GB.".to_string(),
        ));
    }
    Ok(language.to_string())
}

pub fn validate_body_font_size(value: u32) -> CoreResult<u32> {
    if !(MIN_BODY_FONT_SIZE..=MAX_BODY_FONT_SIZE).contains(&value) {
        return Err(CoreError::Validation(format!(
            "Body font size must be between {MIN_BODY_FONT_SIZE} and {MAX_BODY_FONT_SIZE} points."
        )));
    }
    Ok(value)
}

pub fn validate_line_height(value: u32) -> CoreResult<u32> {
    if !(MIN_LINE_HEIGHT..=MAX_LINE_HEIGHT).contains(&value) {
        return Err(CoreError::Validation(format!(
            "Line spacing must be between {MIN_LINE_HEIGHT}% and {MAX_LINE_HEIGHT}%."
        )));
    }
    Ok(value)
}

/// Map a character to the WinAnsi byte used by the built-in PDF fonts.
pub fn win_ansi_byte(character: char) -> Option<u8> {
    match character {
        '\u{00A0}' => Some(b' '),
        '\u{2018}' => Some(0x91),
        '\u{2019}' => Some(0x92),
        '\u{201C}' => Some(0x93),
        '\u{201D}' => Some(0x94),
        '\u{2022}' => Some(0x95),
        '\u{2013}' => Some(0x96),
        '\u{2014}' => Some(0x97),
        '\u{2026}' => Some(0x85),
        c if (' '..='~').contains(&c) => Some(c as u8),
        c if ('\u{00A1}'..='\u{00FF}').contains(&c) => Some(c as u8),
        _ => None,
    }
}

fn mark_types(node: &serde_json::Value) -> impl Iterator<Item = &str> {
    node.get("marks")
        .and_then(serde_json::Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|mark| mark.get("type").and_then(serde_json::Value::as_str))
}

fn scan_inline(
    node: &serde_json::Value,
    pdf: bool,
    warnings: &mut Vec<String>,
    pdf_chars: &mut bool,
) {
    if let Some(text) = node.get("text").and_then(serde_json::Value::as_str) {
        for mark in mark_types(node) {
            match mark {
                "link" => push_warning(warnings, LINK_PLAIN_TEXT_WARNING),
                "underline" => push_warning(warnings, UNDERLINE_PLAIN_TEXT_WARNING),
                "strike" => push_warning(warnings, STRIKE_PLAIN_TEXT_WARNING),
                "code" => push_warning(warnings, INLINE_CODE_PLAIN_TEXT_WARNING),
                _ => {}
            }
        }
        if pdf {
            for character in text.chars() {
                if !character.is_control() && win_ansi_byte(character).is_none() {
                    *pdf_chars = true;
                }
            }
        }
    }
    if let Some(children) = node.get("content").and_then(serde_json::Value::as_array) {
        for child in children {
            scan_inline(child, pdf, warnings, pdf_chars);
        }
    }
}

fn scan_block(
    node: &serde_json::Value,
    pdf: bool,
    warnings: &mut Vec<String>,
    pdf_chars: &mut bool,
) {
    let node_type = node
        .get("type")
        .and_then(serde_json::Value::as_str)
        .unwrap_or_default();
    match node_type {
        "paragraph" | "heading" => scan_inline(node, pdf, warnings, pdf_chars),
        "blockquote" | "bulletList" | "orderedList" | "listItem" => {
            if let Some(children) = node.get("content").and_then(serde_json::Value::as_array) {
                for child in children {
                    scan_block(child, pdf, warnings, pdf_chars);
                }
            }
        }
        "codeBlock" => {
            push_warning(warnings, CODE_BLOCK_PLAIN_TEXT_WARNING);
            if pdf {
                let text = crate::domain::document_formats::node_text(node);
                if text
                    .chars()
                    .any(|character| !character.is_control() && win_ansi_byte(character).is_none())
                {
                    *pdf_chars = true;
                }
            }
        }
        "horizontalRule" | "hardBreak" => {}
        other => {
            let text = crate::domain::document_formats::node_text(node);
            if !text.trim().is_empty() {
                push_warning(
                    warnings,
                    format!("Unsupported block '{other}' was exported as plain text."),
                );
                if pdf
                    && text.chars().any(|character| {
                        !character.is_control() && win_ansi_byte(character).is_none()
                    })
                {
                    *pdf_chars = true;
                }
            }
        }
    }
}

/// Collect conversion warnings for a committed chapter document. The PDF
/// writer passes `pdf = true` so it also reports characters the built-in fonts
/// cannot represent; the EPUB writer passes `pdf = false`.
pub fn collect_publication_warnings(
    content: &serde_json::Value,
    pdf: bool,
    warnings: &mut Vec<String>,
) {
    let mut pdf_chars = false;
    if let Some(children) = content.get("content").and_then(serde_json::Value::as_array) {
        for child in children {
            scan_block(child, pdf, warnings, &mut pdf_chars);
        }
    }
    if pdf_chars {
        push_warning(warnings, PDF_CHARACTERS_WARNING);
    }
}

/// True when a committed chapter document has no visible text.
pub fn document_is_empty(content: &serde_json::Value) -> bool {
    crate::domain::document_formats::node_text(content)
        .trim()
        .is_empty()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_language_codes() {
        assert_eq!(validate_publication_language(" en ").expect("en"), "en");
        assert_eq!(
            validate_publication_language("en-GB").expect("en-GB"),
            "en-GB"
        );
        for invalid in ["", "e", "english", "en_GB", "e1", "en-", "en-123456789"] {
            assert!(
                validate_publication_language(invalid).is_err(),
                "{invalid} should be rejected"
            );
        }
    }

    #[test]
    fn rejects_control_characters_and_oversized_values() {
        assert!(validate_publication_title("").is_err());
        assert!(validate_publication_title("A\nB").is_err());
        assert!(validate_publication_title(&"x".repeat(201)).is_err());
        assert!(validate_body_font_size(8).is_err());
        assert!(validate_body_font_size(15).is_err());
        assert!(validate_line_height(119).is_err());
        assert!(validate_line_height(181).is_err());
        assert_eq!(validate_body_font_size(12).expect("12"), 12);
        assert_eq!(validate_line_height(150).expect("150"), 150);
    }

    #[test]
    fn validates_multiline_matter_with_bounds_and_allowed_controls() {
        assert_eq!(
            validate_publication_dedication("  For the map makers.\r\n\tAlways.  ")
                .expect("dedication"),
            "For the map makers.\n\tAlways."
        );
        assert_eq!(validate_publication_dedication("   ").expect("empty"), "");
        assert!(validate_publication_dedication(&"x".repeat(1001)).is_err());
        assert!(validate_publication_acknowledgments(&"x".repeat(4001)).is_err());
        assert!(validate_publication_about_author(&"x".repeat(2001)).is_err());
        assert!(validate_publication_dedication("A\u{0007}B").is_err());
        assert!(validate_publication_acknowledgments("A\u{0000}B").is_err());
        assert!(validate_publication_about_author("A\u{007f}B").is_err());
    }

    #[test]
    fn maps_win_ansi_characters_and_reports_unmappable_text() {
        assert_eq!(win_ansi_byte('A'), Some(b'A'));
        assert_eq!(win_ansi_byte('é'), Some(0xE9));
        assert_eq!(win_ansi_byte('“'), Some(0x93));
        assert_eq!(win_ansi_byte('—'), Some(0x97));
        assert_eq!(win_ansi_byte('漢'), None);

        let content = serde_json::json!({
            "type": "doc",
            "content": [{
                "type": "paragraph",
                "content": [
                    { "type": "text", "text": "Plain " },
                    { "type": "text", "text": "link", "marks": [{ "type": "link" }] },
                    { "type": "text", "text": " 漢", "marks": [{ "type": "bold" }] }
                ]
            }]
        });
        let mut epub_warnings = Vec::new();
        collect_publication_warnings(&content, false, &mut epub_warnings);
        assert_eq!(epub_warnings, vec![LINK_PLAIN_TEXT_WARNING.to_string()]);
        let mut pdf_warnings = Vec::new();
        collect_publication_warnings(&content, true, &mut pdf_warnings);
        assert!(pdf_warnings.contains(&LINK_PLAIN_TEXT_WARNING.to_string()));
        assert!(pdf_warnings.contains(&PDF_CHARACTERS_WARNING.to_string()));
    }
}

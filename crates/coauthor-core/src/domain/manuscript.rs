use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::domain::error::{CoreError, CoreResult};
use crate::infrastructure::filesystem::sha256_hex;

pub const REVISION_FORMAT: &str = "coauthor-revision";
pub const LEGACY_REVISION_FORMAT: &str = "writer-copilot-revision";
pub const DRAFT_FORMAT: &str = "coauthor-recovery-draft";
pub const LEGACY_DRAFT_FORMAT: &str = "writer-copilot-recovery-draft";
pub const EDITOR_SCHEMA_VERSION: u32 = 1;
pub const MAX_CONTENT_BYTES: usize = 32 * 1024 * 1024;
pub const DOCUMENT_KINDS: &[&str] = &["chapter", "scene", "note"];
pub const COMMIT_REASONS: &[&str] = &["manual", "autosave", "switch", "close", "restore", "import"];

/// The canonical representation stored in revision files is ProseMirror JSON
/// with a `doc` root. We keep the transport as a JSON string so React never
/// writes files and so the Rust side can validate exactly what is persisted.
#[derive(Debug, Clone)]
pub struct NormalizedContent {
    pub json: String,
    pub value: Value,
    pub hash: String,
    pub word_count: u32,
}

pub fn normalize_content_json(input: &str) -> CoreResult<NormalizedContent> {
    if input.len() > MAX_CONTENT_BYTES {
        return Err(CoreError::Validation(
            "This document is larger than the 32 MB editor limit.".to_string(),
        ));
    }
    let value: Value = serde_json::from_str(input).map_err(|error| {
        CoreError::Validation(format!("The editor document is not valid JSON: {error}"))
    })?;
    validate_editor_document(&value)?;
    let json = serde_json::to_string(&value)?;
    let hash = sha256_hex(json.as_bytes());
    let word_count = count_words(&value);
    Ok(NormalizedContent {
        json,
        value,
        hash,
        word_count,
    })
}

fn validate_editor_document(value: &Value) -> CoreResult<()> {
    let object = value.as_object().ok_or_else(|| {
        CoreError::Validation("The editor document must be a JSON object.".to_string())
    })?;
    if object.get("type").and_then(Value::as_str) != Some("doc") {
        return Err(CoreError::Validation(
            "The editor document root must have type \"doc\".".to_string(),
        ));
    }
    validate_node(value, 0)
}

fn validate_node(value: &Value, depth: usize) -> CoreResult<()> {
    if depth > 512 {
        return Err(CoreError::Validation(
            "The editor document is nested too deeply.".to_string(),
        ));
    }
    let object = value.as_object().ok_or_else(|| {
        CoreError::Validation("Every editor node must be a JSON object.".to_string())
    })?;
    if object.get("type").and_then(Value::as_str).is_none() {
        return Err(CoreError::Validation(
            "Every editor node must have a string type.".to_string(),
        ));
    }
    if let Some(content) = object.get("content") {
        let children = content.as_array().ok_or_else(|| {
            CoreError::Validation("Editor node content must be an array.".to_string())
        })?;
        for child in children {
            validate_node(child, depth + 1)?;
        }
    }
    if let Some(text) = object.get("text")
        && !text.is_string()
        && !text.is_null()
    {
        return Err(CoreError::Validation(
            "Editor text nodes must contain strings.".to_string(),
        ));
    }
    Ok(())
}

pub fn count_words(value: &Value) -> u32 {
    fn visit(value: &Value, total: &mut u64) {
        match value {
            Value::Object(map) => {
                if map.get("type").and_then(Value::as_str) == Some("text")
                    && let Some(text) = map.get("text").and_then(Value::as_str)
                {
                    *total += text
                        .split_whitespace()
                        .filter(|word| word.chars().any(char::is_alphanumeric))
                        .count() as u64;
                }
                for child in map.values() {
                    visit(child, total);
                }
            }
            Value::Array(items) => {
                for child in items {
                    visit(child, total);
                }
            }
            _ => {}
        }
    }

    let mut total = 0;
    visit(value, &mut total);
    u32::try_from(total).unwrap_or(u32::MAX)
}

pub fn empty_document() -> Value {
    serde_json::json!({
        "type": "doc",
        "content": [{ "type": "paragraph" }]
    })
}

pub fn validate_document_title(title: &str) -> CoreResult<String> {
    let trimmed = title.trim();
    if trimmed.is_empty() {
        return Err(CoreError::Validation(
            "Give this document a title before continuing.".to_string(),
        ));
    }
    if trimmed.chars().count() > 200 {
        return Err(CoreError::Validation(
            "Document titles must be 200 characters or fewer.".to_string(),
        ));
    }
    if trimmed.chars().any(char::is_control) {
        return Err(CoreError::Validation(
            "Document titles cannot contain control characters.".to_string(),
        ));
    }
    Ok(trimmed.to_string())
}

pub fn validate_document_kind(kind: &str) -> CoreResult<&'static str> {
    DOCUMENT_KINDS
        .iter()
        .copied()
        .find(|candidate| *candidate == kind)
        .ok_or_else(|| CoreError::Validation(format!("Unknown document kind '{kind}'.")))
}

pub fn validate_commit_reason(reason: &str) -> CoreResult<&'static str> {
    COMMIT_REASONS
        .iter()
        .copied()
        .find(|candidate| *candidate == reason)
        .ok_or_else(|| CoreError::Validation(format!("Unknown revision reason '{reason}'.")))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RevisionEnvelope {
    pub format: String,
    pub schema_version: u32,
    pub project_id: String,
    pub document_id: String,
    pub revision_id: String,
    pub revision_number: u32,
    pub base_revision_id: Option<String>,
    pub content_hash: String,
    pub word_count: u32,
    pub reason: String,
    pub created_at: String,
    pub content: Value,
}

impl RevisionEnvelope {
    pub fn verify(&self, expected_document_id: &str) -> CoreResult<()> {
        if self.format != REVISION_FORMAT && self.format != LEGACY_REVISION_FORMAT {
            return Err(CoreError::InvalidProject(format!(
                "revision file has an unrecognized format '{}'",
                self.format
            )));
        }
        if self.document_id != expected_document_id {
            return Err(CoreError::InvalidProject(
                "revision file belongs to a different document".to_string(),
            ));
        }
        if self.schema_version != EDITOR_SCHEMA_VERSION {
            return Err(CoreError::InvalidProject(format!(
                "revision uses editor schema {} but this build supports {}",
                self.schema_version, EDITOR_SCHEMA_VERSION
            )));
        }
        let json = serde_json::to_string(&self.content)?;
        if sha256_hex(json.as_bytes()) != self.content_hash {
            return Err(CoreError::InvalidProject(format!(
                "revision {} failed its integrity check",
                self.revision_id
            )));
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DraftEnvelope {
    pub format: String,
    pub schema_version: u32,
    pub project_id: String,
    pub document_id: String,
    pub base_revision_id: Option<String>,
    pub content_hash: String,
    pub word_count: u32,
    pub saved_at: String,
    pub content: Value,
}

impl DraftEnvelope {
    pub fn verify(&self, expected_document_id: &str) -> CoreResult<()> {
        if self.format != DRAFT_FORMAT && self.format != LEGACY_DRAFT_FORMAT {
            return Err(CoreError::InvalidProject(
                "recovery draft has an unrecognized format".to_string(),
            ));
        }
        if self.document_id != expected_document_id {
            return Err(CoreError::InvalidProject(
                "recovery draft belongs to a different document".to_string(),
            ));
        }
        let json = serde_json::to_string(&self.content)?;
        if sha256_hex(json.as_bytes()) != self.content_hash {
            return Err(CoreError::InvalidProject(
                "recovery draft failed its integrity check".to_string(),
            ));
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_words_in_structure_and_ignores_attributes() {
        let doc = serde_json::json!({
            "type": "doc",
            "content": [
                { "type": "paragraph", "attrs": { "text": "ignored" }, "content": [
                    { "type": "text", "text": "The sea was" },
                    { "type": "text", "text": " very cold." }
                ]},
                { "type": "paragraph", "content": [ { "type": "text", "text": "Still cold." } ] }
            ]
        });
        assert_eq!(count_words(&doc), 7);
    }

    #[test]
    fn rejects_non_documents() {
        assert!(normalize_content_json(r#"{"type":"paragraph"}"#).is_err());
        assert!(normalize_content_json("not-json").is_err());
        let empty = serde_json::json!({ "type": "doc" });
        assert!(normalize_content_json(&empty.to_string()).is_ok());
    }

    #[test]
    fn accepts_legacy_revision_and_draft_formats() {
        let content = serde_json::json!({"type": "doc", "content": []});
        let json = serde_json::to_string(&content).expect("serialize content");
        let hash = sha256_hex(json.as_bytes());
        let revision = RevisionEnvelope {
            format: LEGACY_REVISION_FORMAT.to_string(),
            schema_version: EDITOR_SCHEMA_VERSION,
            project_id: "project-1".to_string(),
            document_id: "document-1".to_string(),
            revision_id: "revision-1".to_string(),
            revision_number: 1,
            base_revision_id: None,
            content_hash: hash.clone(),
            word_count: 0,
            reason: "manual".to_string(),
            created_at: "2026-01-01T00:00:00Z".to_string(),
            content: content.clone(),
        };
        revision
            .verify("document-1")
            .expect("legacy revision format");

        let draft = DraftEnvelope {
            format: LEGACY_DRAFT_FORMAT.to_string(),
            schema_version: EDITOR_SCHEMA_VERSION,
            project_id: "project-1".to_string(),
            document_id: "document-1".to_string(),
            base_revision_id: None,
            content_hash: hash,
            word_count: 0,
            saved_at: "2026-01-01T00:00:00Z".to_string(),
            content,
        };
        draft
            .verify("document-1")
            .expect("legacy recovery draft format");
    }

    #[test]
    fn normalizes_and_hashes_stably() {
        let doc = serde_json::json!({ "type": "doc", "content": [] });
        let first = normalize_content_json(&doc.to_string()).expect("normalize");
        let second = normalize_content_json(&first.json).expect("normalize again");
        assert_eq!(first.hash, second.hash);
        assert_eq!(first.word_count, 0);
    }
}

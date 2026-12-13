use std::fs;
use std::path::{Path, PathBuf};

use serde_json::Value;

use crate::domain::error::{CoreError, CoreResult};
use crate::domain::manuscript::{
    DRAFT_FORMAT, DraftEnvelope, EDITOR_SCHEMA_VERSION, RevisionEnvelope,
};
use crate::domain::project::{ProjectPaths, now_rfc3339};
use crate::infrastructure::filesystem::atomic_write_json;

pub fn draft_path(paths: &ProjectPaths, document_id: &str) -> PathBuf {
    paths.recovery.join(format!("{document_id}.json"))
}

pub fn write_draft(
    paths: &ProjectPaths,
    project_id: &str,
    document_id: &str,
    base_revision_id: Option<String>,
    content: Value,
    content_hash: String,
    word_count: u32,
) -> CoreResult<DraftEnvelope> {
    let draft = DraftEnvelope {
        format: DRAFT_FORMAT.to_string(),
        schema_version: EDITOR_SCHEMA_VERSION,
        project_id: project_id.to_string(),
        document_id: document_id.to_string(),
        base_revision_id,
        content_hash,
        word_count,
        saved_at: now_rfc3339(),
        content,
    };
    atomic_write_json(&draft_path(paths, document_id), &draft)?;
    Ok(draft)
}

pub fn read_draft(paths: &ProjectPaths, document_id: &str) -> Option<DraftEnvelope> {
    let path = draft_path(paths, document_id);
    let bytes = match fs::read(&path) {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return None,
        Err(error) => {
            tracing::warn!(?error, path = %path.display(), "could not read recovery draft");
            return None;
        }
    };

    match serde_json::from_slice::<DraftEnvelope>(&bytes) {
        Ok(draft) => match draft.verify(document_id) {
            Ok(()) => Some(draft),
            Err(error) => {
                tracing::warn!(
                    ?error,
                    "recovery draft failed verification; leaving it on disk"
                );
                quarantine(&path);
                None
            }
        },
        Err(error) => {
            tracing::warn!(?error, "recovery draft is not readable; leaving it on disk");
            quarantine(&path);
            None
        }
    }
}

pub fn clear_draft(paths: &ProjectPaths, document_id: &str) -> CoreResult<()> {
    let path = draft_path(paths, document_id);
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(CoreError::Io(error)),
    }
}

fn quarantine(path: &Path) {
    let timestamp = time::OffsetDateTime::now_utc().unix_timestamp();
    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("draft.json");
    let quarantined = path.with_file_name(format!("{file_name}.corrupt-{timestamp}"));
    if let Err(error) = fs::rename(path, &quarantined) {
        tracing::warn!(?error, "could not quarantine unreadable recovery draft");
    }
}

pub fn revision_relative_path(
    document_id: &str,
    revision_number: u32,
    revision_id: &str,
) -> String {
    format!("documents/{document_id}/revisions/{revision_number:06}-{revision_id}.json")
}

pub fn write_revision(paths: &ProjectPaths, envelope: &RevisionEnvelope) -> CoreResult<String> {
    let relative = revision_relative_path(
        &envelope.document_id,
        envelope.revision_number,
        &envelope.revision_id,
    );
    let path = paths.root.join(&relative);
    atomic_write_json(&path, envelope)?;
    Ok(relative)
}

pub fn read_revision(
    paths: &ProjectPaths,
    storage_path: &str,
    expected_document_id: &str,
) -> CoreResult<RevisionEnvelope> {
    let path = safe_join(&paths.root, storage_path)?;
    let bytes = fs::read(&path)?;
    let envelope: RevisionEnvelope = serde_json::from_slice(&bytes)?;
    envelope.verify(expected_document_id)?;
    Ok(envelope)
}

fn safe_join(root: &Path, relative: &str) -> CoreResult<PathBuf> {
    let relative_path = Path::new(relative);
    if relative_path.is_absolute()
        || relative_path
            .components()
            .any(|component| matches!(component, std::path::Component::ParentDir))
    {
        return Err(CoreError::InvalidProject(
            "revision storage path escapes the project directory".to_string(),
        ));
    }
    let path = root.join(relative_path);
    if !path.starts_with(root) {
        return Err(CoreError::InvalidProject(
            "revision storage path escapes the project directory".to_string(),
        ));
    }
    Ok(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_escaping_paths() {
        let dir = tempfile::tempdir().expect("temp dir");
        let paths = ProjectPaths::from_root(dir.path());
        assert!(read_revision(&paths, "../outside.json", "doc").is_err());
        assert!(read_revision(&paths, "C:/outside.json", "doc").is_err());
    }
}

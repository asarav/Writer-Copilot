//! Project archive format and safe path rules.
//!
//! An archive is a ZIP container with `archive.json`, the project manifest,
//! a SQLite backup, and referenced document/import/asset files. The rules here
//! are shared by export, inspection, and import.

use crate::domain::error::{CoreError, CoreResult};

pub const ARCHIVE_FORMAT: &str = "coauthor-archive";
pub const LEGACY_ARCHIVE_FORMAT: &str = "writer-copilot-archive";
pub const ARCHIVE_VERSION: u32 = 1;
pub const ARCHIVE_EXTENSION: &str = "coauthorarchive";
pub const LEGACY_ARCHIVE_EXTENSION: &str = "wcparchive";
pub const ARCHIVE_MANIFEST_FILE: &str = "archive.json";
pub const MAX_ARCHIVE_ENTRIES: usize = 10_000;
pub const MAX_ARCHIVE_ENTRY_BYTES: u64 = 256 * 1024 * 1024;
pub const MAX_ARCHIVE_TOTAL_BYTES: u64 = 4 * 1024 * 1024 * 1024;

/// One payload file listed in `archive.json`.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProjectArchiveEntry {
    pub path: String,
    pub sha256: String,
    pub bytes: u64,
}

/// Root archive manifest.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProjectArchiveManifest {
    pub format: String,
    pub version: u32,
    pub exported_at: String,
    pub app_version: String,
    pub project_id: String,
    pub project_name: String,
    pub database_schema_version: u32,
    pub entries: Vec<ProjectArchiveEntry>,
}

impl ProjectArchiveManifest {
    pub fn validate(&self) -> CoreResult<()> {
        if self.format != ARCHIVE_FORMAT && self.format != LEGACY_ARCHIVE_FORMAT {
            return Err(CoreError::Validation(
                "That file is not a Coauthor project archive.".to_string(),
            ));
        }
        if self.version != ARCHIVE_VERSION {
            return Err(CoreError::Validation(format!(
                "This archive version ({}) is not supported. This build supports version {ARCHIVE_VERSION}.",
                self.version
            )));
        }
        if self.project_id.trim().is_empty() || self.project_name.trim().is_empty() {
            return Err(CoreError::Validation(
                "The archive manifest is missing project identity.".to_string(),
            ));
        }
        if self.entries.len() > MAX_ARCHIVE_ENTRIES {
            return Err(CoreError::Validation(
                "The archive lists too many files.".to_string(),
            ));
        }
        for entry in &self.entries {
            validate_archive_path(&entry.path)?;
            if entry.sha256.len() != 64 || !entry.sha256.chars().all(|c| c.is_ascii_hexdigit()) {
                return Err(CoreError::Validation(format!(
                    "The archive checksum for '{}' is not valid.",
                    entry.path
                )));
            }
            if entry.bytes > MAX_ARCHIVE_ENTRY_BYTES {
                return Err(CoreError::Validation(format!(
                    "Archive entry '{}' exceeds the per-file size limit.",
                    entry.path
                )));
            }
        }
        Ok(())
    }
}

/// Reject paths that could escape a project directory or point at excluded data.
pub fn validate_archive_path(path: &str) -> CoreResult<()> {
    if path.is_empty() || path.len() > 1024 {
        return Err(CoreError::Validation(
            "The archive contains an invalid path.".to_string(),
        ));
    }
    if path.starts_with('/')
        || path.starts_with('\\')
        || path.contains('\\')
        || path.contains('\0')
        || path
            .split('/')
            .any(|part| part == "." || part == ".." || part.is_empty())
    {
        return Err(CoreError::Validation(format!(
            "The archive contains an unsafe path: {path}"
        )));
    }
    let allowed_root = matches!(
        path,
        "project.json" | "database.sqlite" | "documents" | "imports" | "assets"
    ) || path.starts_with("documents/")
        || path.starts_with("imports/")
        || path.starts_with("assets/");
    if !allowed_root || path == ARCHIVE_MANIFEST_FILE {
        return Err(CoreError::Validation(format!(
            "The archive contains an unexpected path: {path}"
        )));
    }
    if path.starts_with("documents/.recovery/")
        || path.contains("/.recovery/")
        || path.contains("/backups/")
        || path.contains("/exports/")
    {
        return Err(CoreError::Validation(format!(
            "The archive contains a path that must not be packaged: {path}"
        )));
    }
    Ok(())
}

/// Best-effort safe file name from a project name.
pub fn archive_file_slug(name: &str) -> String {
    let mut slug = String::new();
    for character in name.chars() {
        if character.is_ascii_alphanumeric() {
            slug.push(character.to_ascii_lowercase());
        } else if (character.is_whitespace() || character == '-') && !slug.ends_with('-') {
            slug.push('-');
        }
    }
    let slug = slug.trim_matches('-').to_string();
    if slug.is_empty() {
        "project".to_string()
    } else {
        slug
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_legacy_archive_format() {
        let manifest = ProjectArchiveManifest {
            format: LEGACY_ARCHIVE_FORMAT.to_string(),
            version: ARCHIVE_VERSION,
            exported_at: "2026-01-01T00:00:00Z".to_string(),
            app_version: "0.1.0".to_string(),
            project_id: "project-1".to_string(),
            project_name: "Legacy Book".to_string(),
            database_schema_version: 1,
            entries: Vec::new(),
        };
        manifest.validate().expect("legacy archive format");
    }

    #[test]
    fn rejects_unsafe_archive_paths() {
        for path in [
            "../evil",
            "/absolute",
            "documents/../x",
            "C:/x",
            "backups/a.sqlite",
            "exports/a.md",
            "secrets.txt",
        ] {
            assert!(
                validate_archive_path(path).is_err(),
                "expected {path} to fail"
            );
        }
        assert!(validate_archive_path("documents/doc/revisions/000001-rev.json").is_ok());
        assert!(validate_archive_path("assets/images/asset/asset.png").is_ok());
    }
}

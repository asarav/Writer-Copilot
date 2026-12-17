use std::fs::{self, File, OpenOptions, TryLockError};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::ProjectId;

pub const PROJECT_FORMAT: &str = "coauthor-project";
pub const LEGACY_PROJECT_FORMAT: &str = "writer-copilot-project";
pub const CURRENT_SCHEMA_VERSION: u32 = 1;
pub const MANIFEST_FILE: &str = "project.json";
pub const DATABASE_FILE: &str = "database.sqlite";
pub const LOCK_FILE: &str = ".coauthor.lock";

pub fn now_rfc3339() -> String {
    OffsetDateTime::now_utc()
        .format(&Rfc3339)
        .unwrap_or_else(|_| "1970-01-01T00:00:00Z".to_string())
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProjectManifestPaths {
    pub database: String,
    pub documents: String,
    pub assets: String,
    pub exports: String,
    pub backups: String,
    pub imports: String,
}

impl Default for ProjectManifestPaths {
    fn default() -> Self {
        Self {
            database: DATABASE_FILE.to_string(),
            documents: "documents".to_string(),
            assets: "assets".to_string(),
            exports: "exports".to_string(),
            backups: "backups".to_string(),
            imports: "imports".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectManifest {
    pub format: String,
    pub schema_version: u32,
    pub project_id: ProjectId,
    pub name: String,
    pub created_at: String,
    pub updated_at: String,
    pub app_version: String,
    pub paths: ProjectManifestPaths,
    pub required_features: Vec<String>,
}

impl ProjectManifest {
    pub fn new(name: impl Into<String>, app_version: impl Into<String>) -> Self {
        let now = now_rfc3339();
        Self {
            format: PROJECT_FORMAT.to_string(),
            schema_version: CURRENT_SCHEMA_VERSION,
            project_id: ProjectId::new(),
            name: name.into(),
            created_at: now.clone(),
            updated_at: now,
            app_version: app_version.into(),
            paths: ProjectManifestPaths::default(),
            required_features: Vec::new(),
        }
    }

    pub fn load(path: &Path) -> CoreResult<Self> {
        let content = fs::read_to_string(path).map_err(|error| {
            if error.kind() == std::io::ErrorKind::NotFound {
                CoreError::InvalidProject(format!("missing project manifest at {}", path.display()))
            } else {
                CoreError::Io(error)
            }
        })?;
        let mut manifest: Self = serde_json::from_str(&content).map_err(|error| {
            CoreError::InvalidProject(format!(
                "could not parse {}: {error}",
                path.file_name()
                    .and_then(|name| name.to_str())
                    .unwrap_or(MANIFEST_FILE)
            ))
        })?;
        manifest.validate()?;
        if manifest.format == LEGACY_PROJECT_FORMAT {
            manifest.format = PROJECT_FORMAT.to_string();
        }
        Ok(manifest)
    }

    pub fn validate(&self) -> CoreResult<()> {
        if self.format != PROJECT_FORMAT && self.format != LEGACY_PROJECT_FORMAT {
            return Err(CoreError::InvalidProject(format!(
                "unrecognized project format '{}'",
                self.format
            )));
        }
        if self.name.trim().is_empty() {
            return Err(CoreError::InvalidProject(
                "project name must not be empty".to_string(),
            ));
        }
        if self.schema_version > CURRENT_SCHEMA_VERSION {
            return Err(CoreError::UnsupportedSchema {
                found: self.schema_version,
                supported: CURRENT_SCHEMA_VERSION,
            });
        }
        if self.schema_version < CURRENT_SCHEMA_VERSION {
            return Err(CoreError::MigrationRequired {
                found: self.schema_version,
                current: CURRENT_SCHEMA_VERSION,
            });
        }
        Ok(())
    }

    pub fn touch(&mut self) {
        self.updated_at = now_rfc3339();
    }
}

#[derive(Debug, Clone)]
pub struct ProjectPaths {
    pub root: PathBuf,
    pub manifest: PathBuf,
    pub database: PathBuf,
    pub documents: PathBuf,
    pub recovery: PathBuf,
    pub assets: PathBuf,
    pub exports: PathBuf,
    pub backups: PathBuf,
    pub imports: PathBuf,
    pub lock: PathBuf,
}

impl ProjectPaths {
    pub fn from_root(root: impl Into<PathBuf>) -> Self {
        let root = root.into();
        Self {
            manifest: root.join(MANIFEST_FILE),
            database: root.join(DATABASE_FILE),
            documents: root.join("documents"),
            recovery: root.join("documents").join(".recovery"),
            assets: root.join("assets"),
            exports: root.join("exports"),
            backups: root.join("backups"),
            imports: root.join("imports"),
            lock: root.join(LOCK_FILE),
            root,
        }
    }

    pub fn ensure_layout(&self) -> CoreResult<()> {
        let directories = [
            &self.documents,
            &self.recovery,
            &self.assets,
            &self.assets.join("images"),
            &self.assets.join("maps"),
            &self.assets.join("diagrams"),
            &self.assets.join("research"),
            &self.exports,
            &self.backups,
            &self.imports,
        ];
        for directory in directories {
            fs::create_dir_all(directory)?;
        }
        Ok(())
    }
}

#[derive(Debug)]
pub struct ProjectLock {
    file: File,
    path: PathBuf,
}

impl ProjectLock {
    pub fn acquire(path: &Path) -> CoreResult<Self> {
        let mut file = OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .open(path)?;

        match file.try_lock() {
            Ok(()) => {}
            Err(TryLockError::WouldBlock) => {
                let owner = read_lock_owner(path);
                return Err(CoreError::ProjectLocked {
                    path: path.display().to_string(),
                    owner,
                });
            }
            Err(TryLockError::Error(error)) => return Err(CoreError::Io(error)),
        }

        let owner = serde_json::json!({
            "pid": std::process::id(),
            "acquiredAt": now_rfc3339(),
        });
        file.set_len(0)?;
        file.seek(SeekFrom::Start(0))?;
        file.write_all(serde_json::to_string_pretty(&owner)?.as_bytes())?;
        file.sync_all()?;

        Ok(Self {
            file,
            path: path.to_path_buf(),
        })
    }

    pub fn path(&self) -> &Path {
        &self.path
    }
}

impl Drop for ProjectLock {
    fn drop(&mut self) {
        let _ = self.file.unlock();
    }
}

fn read_lock_owner(path: &Path) -> Option<String> {
    let mut content = String::new();
    File::open(path).ok()?.read_to_string(&mut content).ok()?;
    let trimmed = content.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_string())
    }
}

pub fn validate_project_name(name: &str) -> CoreResult<String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err(CoreError::Validation(
            "Enter a project name before continuing.".to_string(),
        ));
    }
    if trimmed.chars().count() > 120 {
        return Err(CoreError::Validation(
            "Project names must be 120 characters or fewer.".to_string(),
        ));
    }
    if trimmed == "." || trimmed == ".." {
        return Err(CoreError::Validation(
            "That project name is reserved.".to_string(),
        ));
    }
    const INVALID_CHARS: &[char] = &['<', '>', ':', '"', '/', '\\', '|', '?', '*'];
    if trimmed
        .chars()
        .any(|character| INVALID_CHARS.contains(&character) || character.is_control())
    {
        return Err(CoreError::Validation(
            "Project names cannot contain < > : \" / \\ | ? * or control characters.".to_string(),
        ));
    }
    if trimmed.ends_with('.') || trimmed.ends_with(' ') {
        return Err(CoreError::Validation(
            "Project names cannot end with a period or space.".to_string(),
        ));
    }

    const RESERVED: &[&str] = &[
        "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
        "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    ];
    let stem = trimmed.split('.').next().unwrap_or(trimmed);
    if RESERVED
        .iter()
        .any(|reserved| stem.eq_ignore_ascii_case(reserved))
    {
        return Err(CoreError::Validation(
            "That project name is reserved by Windows. Choose another name.".to_string(),
        ));
    }

    Ok(trimmed.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn manifest_round_trips() {
        let manifest = ProjectManifest::new("The Cartographer's Daughter", "0.1.0");
        let json = serde_json::to_string_pretty(&manifest).expect("serialize manifest");
        let parsed: ProjectManifest = serde_json::from_str(&json).expect("parse manifest");
        assert_eq!(parsed.project_id, manifest.project_id);
        assert_eq!(parsed.name, manifest.name);
        assert_eq!(parsed.schema_version, CURRENT_SCHEMA_VERSION);
    }

    #[test]
    fn accepts_legacy_project_format_and_normalizes_on_load() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join(MANIFEST_FILE);
        let mut manifest = ProjectManifest::new("Legacy Book", "0.1.0");
        manifest.format = LEGACY_PROJECT_FORMAT.to_string();
        fs::write(&path, serde_json::to_string(&manifest).expect("serialize"))
            .expect("write manifest");

        let loaded = ProjectManifest::load(&path).expect("load legacy manifest");
        assert_eq!(loaded.format, PROJECT_FORMAT);
        assert_eq!(loaded.name, "Legacy Book");
    }

    #[test]
    fn rejects_unsafe_project_names() {
        for name in ["", "   ", "a/b", "CON", "name.", "name?"] {
            assert!(
                validate_project_name(name).is_err(),
                "expected {name:?} to be rejected"
            );
        }
        assert_eq!(
            validate_project_name("  The Long Winter  ").expect("valid name"),
            "The Long Winter"
        );
    }

    #[test]
    fn lock_is_exclusive() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join(LOCK_FILE);
        let first = ProjectLock::acquire(&path).expect("first lock");
        assert!(ProjectLock::acquire(&path).is_err());
        drop(first);
        ProjectLock::acquire(&path).expect("lock after release");
    }
}

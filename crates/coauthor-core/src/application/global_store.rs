use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use time::OffsetDateTime;

use crate::domain::error::{CoreError, CoreResult};
use crate::domain::project::now_rfc3339;
use crate::dto::LocalAssistantSettings;
use crate::infrastructure::filesystem::atomic_write_json;

const GLOBAL_STATE_VERSION: u32 = 1;
const MAX_RECENT_PROJECTS: usize = 12;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RecentProjectRecord {
    pub id: String,
    pub name: String,
    pub path: String,
    pub last_opened_at: String,
    #[serde(default)]
    pub archived: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GlobalStateFile {
    version: u32,
    recent_projects: Vec<RecentProjectRecord>,
    #[serde(default)]
    local_assistant: LocalAssistantSettings,
}

impl Default for GlobalStateFile {
    fn default() -> Self {
        Self {
            version: GLOBAL_STATE_VERSION,
            recent_projects: Vec::new(),
            local_assistant: LocalAssistantSettings::default(),
        }
    }
}

pub struct GlobalStore {
    path: PathBuf,
    state: Mutex<GlobalStateFile>,
}

impl std::fmt::Debug for GlobalStore {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("GlobalStore")
            .field("path", &self.path)
            .finish_non_exhaustive()
    }
}

impl GlobalStore {
    pub fn load(path: PathBuf) -> CoreResult<Self> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }

        let state = match fs::read(&path) {
            Ok(bytes) => match serde_json::from_slice::<GlobalStateFile>(&bytes) {
                Ok(state) => state,
                Err(error) => {
                    tracing::warn!(?error, path = %path.display(), "global state file is unreadable; starting with empty state");
                    quarantine_corrupt_state(&path);
                    GlobalStateFile::default()
                }
            },
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                GlobalStateFile::default()
            }
            Err(error) => return Err(CoreError::Io(error)),
        };

        Ok(Self {
            path,
            state: Mutex::new(state),
        })
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    pub fn recent_projects(&self) -> CoreResult<Vec<RecentProjectRecord>> {
        let state = self
            .state
            .lock()
            .map_err(|_| CoreError::Internal("global state lock was poisoned".to_string()))?;
        Ok(state
            .recent_projects
            .iter()
            .filter(|entry| !entry.archived)
            .cloned()
            .collect())
    }

    pub fn archived_projects(&self) -> CoreResult<Vec<RecentProjectRecord>> {
        let state = self
            .state
            .lock()
            .map_err(|_| CoreError::Internal("global state lock was poisoned".to_string()))?;
        Ok(state
            .recent_projects
            .iter()
            .filter(|entry| entry.archived)
            .cloned()
            .collect())
    }

    pub fn assistant_settings(&self) -> CoreResult<LocalAssistantSettings> {
        let state = self
            .state
            .lock()
            .map_err(|_| CoreError::Internal("global state lock was poisoned".to_string()))?;
        Ok(state.local_assistant.clone())
    }

    pub fn save_assistant_settings(
        &self,
        settings: LocalAssistantSettings,
    ) -> CoreResult<LocalAssistantSettings> {
        let mut state = self
            .state
            .lock()
            .map_err(|_| CoreError::Internal("global state lock was poisoned".to_string()))?;
        state.local_assistant = settings.clone();
        state.version = GLOBAL_STATE_VERSION;
        atomic_write_json(&self.path, &*state)?;
        Ok(settings)
    }

    pub fn record_opened(&self, record: RecentProjectRecord) -> CoreResult<()> {
        let mut state = self
            .state
            .lock()
            .map_err(|_| CoreError::Internal("global state lock was poisoned".to_string()))?;

        let mut record = record;
        record.archived = false;
        state
            .recent_projects
            .retain(|entry| entry.path != record.path && entry.id != record.id);
        state.recent_projects.insert(0, record);
        state.recent_projects.truncate(MAX_RECENT_PROJECTS);
        state.version = GLOBAL_STATE_VERSION;

        atomic_write_json(&self.path, &*state)
    }

    pub fn set_archived(&self, path: &str, archived: bool) -> CoreResult<()> {
        let mut state = self
            .state
            .lock()
            .map_err(|_| CoreError::Internal("global state lock was poisoned".to_string()))?;
        let Some(entry) = state
            .recent_projects
            .iter_mut()
            .find(|entry| entry.path == path)
        else {
            return Err(CoreError::Validation(
                "That project is not in the recent project list.".to_string(),
            ));
        };
        entry.archived = archived;
        atomic_write_json(&self.path, &*state)
    }

    pub fn update_project(
        &self,
        old_path: &str,
        new_name: Option<&str>,
        new_path: Option<&str>,
    ) -> CoreResult<()> {
        let mut state = self
            .state
            .lock()
            .map_err(|_| CoreError::Internal("global state lock was poisoned".to_string()))?;
        let Some(entry) = state
            .recent_projects
            .iter_mut()
            .find(|entry| entry.path == old_path)
        else {
            return Ok(());
        };
        if let Some(name) = new_name {
            entry.name = name.to_string();
        }
        if let Some(path) = new_path {
            entry.path = path.to_string();
        }
        atomic_write_json(&self.path, &*state)
    }

    pub fn remove(&self, path: &str) -> CoreResult<()> {
        let mut state = self
            .state
            .lock()
            .map_err(|_| CoreError::Internal("global state lock was poisoned".to_string()))?;
        state.recent_projects.retain(|entry| entry.path != path);
        atomic_write_json(&self.path, &*state)
    }

    pub fn mark_opened_now(&self, path: &str) -> CoreResult<Option<RecentProjectRecord>> {
        let mut state = self
            .state
            .lock()
            .map_err(|_| CoreError::Internal("global state lock was poisoned".to_string()))?;
        if let Some(entry) = state
            .recent_projects
            .iter_mut()
            .find(|entry| entry.path == path)
        {
            entry.last_opened_at = now_rfc3339();
            let record = entry.clone();
            state
                .recent_projects
                .retain(|entry| entry.path != record.path && entry.id != record.id);
            state.recent_projects.insert(0, record.clone());
            atomic_write_json(&self.path, &*state)?;
            Ok(Some(record))
        } else {
            Ok(None)
        }
    }
}

/// Copy legacy app data into the new app-data directory when the new directory has no state yet.
/// The legacy directory is left in place so an older build can still read it.
pub fn migrate_legacy_app_data_directory(new_dir: &Path, legacy_dir: &Path) -> CoreResult<bool> {
    if new_dir.join("state.json").is_file() || !legacy_dir.is_dir() {
        return Ok(false);
    }
    copy_directory_contents(legacy_dir, new_dir)?;
    Ok(true)
}

fn copy_directory_contents(source: &Path, destination: &Path) -> CoreResult<()> {
    fs::create_dir_all(destination)?;
    for entry in fs::read_dir(source)? {
        let entry = entry?;
        let target = destination.join(entry.file_name());
        let file_type = entry.file_type()?;
        if file_type.is_dir() {
            copy_directory_contents(&entry.path(), &target)?;
        } else if file_type.is_file() && !target.exists() {
            fs::copy(entry.path(), &target)?;
        }
    }
    Ok(())
}

fn quarantine_corrupt_state(path: &Path) {
    let timestamp = OffsetDateTime::now_utc().unix_timestamp();
    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("state.json");
    let quarantined = path.with_file_name(format!("{file_name}.corrupt-{timestamp}"));
    if let Err(error) = fs::rename(path, &quarantined) {
        tracing::warn!(?error, "failed to quarantine corrupt global state");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn record(path: &str) -> RecentProjectRecord {
        RecentProjectRecord {
            id: format!("id-{path}"),
            name: "Test".to_string(),
            path: path.to_string(),
            last_opened_at: now_rfc3339(),
            archived: false,
        }
    }

    #[test]
    fn recent_projects_deduplicate_and_persist() {
        let dir = tempfile::tempdir().expect("temp dir");
        let store = GlobalStore::load(dir.path().join("state.json")).expect("load store");
        store.record_opened(record("a")).expect("record a");
        store.record_opened(record("b")).expect("record b");
        store.record_opened(record("a")).expect("record a again");

        let recent = store.recent_projects().expect("recent");
        assert_eq!(recent.len(), 2);
        assert_eq!(recent[0].path, "a");

        let reloaded = GlobalStore::load(dir.path().join("state.json")).expect("reload");
        assert_eq!(reloaded.recent_projects().expect("recent").len(), 2);
    }

    #[test]
    fn local_assistant_settings_default_off_and_persist() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("state.json");
        let store = GlobalStore::load(path.clone()).expect("load store");
        let defaults = store.assistant_settings().expect("defaults");
        assert!(!defaults.enabled);
        assert_eq!(defaults.context_limit_tokens, 8000);
        assert_eq!(defaults.timeout_seconds, 60);
        assert_eq!(defaults.max_output_tokens, 1_200);

        let updated = LocalAssistantSettings {
            enabled: true,
            endpoint: "http://127.0.0.1:11434/v1/chat/completions".to_string(),
            model: "qwen2.5:7b".to_string(),
            ..LocalAssistantSettings::default()
        };
        store
            .save_assistant_settings(updated.clone())
            .expect("save settings");

        let reloaded = GlobalStore::load(path).expect("reload");
        assert_eq!(reloaded.assistant_settings().expect("settings"), updated);
    }

    #[test]
    fn migrates_legacy_app_data_without_overwriting_new_state() {
        let dir = tempfile::tempdir().expect("temp dir");
        let legacy = dir.path().join("com.writercopilot.desktop");
        let current = dir.path().join("com.coauthor.desktop");
        fs::create_dir_all(&legacy).expect("legacy dir");
        fs::write(
            legacy.join("state.json"),
            r#"{"version":1,"recentProjects":[{"id":"p1","name":"Book","path":"/tmp/book","lastOpenedAt":"2026-01-01T00:00:00Z"}]}"#,
        )
        .expect("legacy state");

        assert!(
            migrate_legacy_app_data_directory(&current, &legacy).expect("migrate legacy app data")
        );
        assert!(current.join("state.json").is_file());
        assert!(!migrate_legacy_app_data_directory(&current, &legacy).expect("second migration"));

        fs::write(
            current.join("state.json"),
            r#"{"version":1,"recentProjects":[]}"#,
        )
        .expect("current state");
        assert!(
            !migrate_legacy_app_data_directory(&current, &legacy).expect("existing state wins")
        );
        let loaded = GlobalStore::load(current.join("state.json")).expect("load current");
        assert!(loaded.recent_projects().expect("recent").is_empty());
    }

    #[test]
    fn existing_state_without_assistant_fields_loads_with_defaults() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("state.json");
        fs::write(
            &path,
            r#"{"version":1,"recentProjects":[{"id":"p1","name":"Book","path":"/tmp/book","lastOpenedAt":"2026-01-01T00:00:00Z"}]}"#,
        )
        .expect("write legacy state");
        let store = GlobalStore::load(path).expect("load store");
        assert_eq!(store.recent_projects().expect("recent").len(), 1);
        let settings = store.assistant_settings().expect("settings");
        assert!(!settings.enabled);
        assert_eq!(settings.endpoint, "");
        assert_eq!(settings.context_limit_tokens, 8000);
    }
}

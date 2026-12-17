use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use rusqlite::{OptionalExtension, params};

use crate::application::global_store::{GlobalStore, RecentProjectRecord};
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::{EventId, ProjectId};
use crate::domain::project::{
    CURRENT_SCHEMA_VERSION, MANIFEST_FILE, ProjectLock, ProjectManifest, ProjectPaths, now_rfc3339,
    validate_project_name,
};
use crate::dto::{
    AppInfo, CreateProjectInput, HealthStatus, ProjectHealth, ProjectHealthCheck, ProjectSummary,
    RecentProject,
};
use crate::infrastructure::database::Database;
use crate::infrastructure::filesystem::atomic_write_json;

pub struct ProjectSession {
    pub manifest: ProjectManifest,
    pub paths: ProjectPaths,
    pub database: Database,
    _lock: ProjectLock,
}

impl std::fmt::Debug for ProjectSession {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("ProjectSession")
            .field("manifest", &self.manifest)
            .field("paths", &self.paths)
            .finish_non_exhaustive()
    }
}

impl ProjectSession {
    pub fn open(root: PathBuf) -> CoreResult<Self> {
        let root = dunce::canonicalize(&root).map_err(|_| CoreError::ProjectNotFound(root))?;
        let paths = ProjectPaths::from_root(&root);

        if !paths.manifest.is_file() {
            return Err(CoreError::ProjectNotFound(root));
        }
        if !paths.database.is_file() {
            return Err(CoreError::InvalidProject(format!(
                "project database is missing at {}",
                paths.database.display()
            )));
        }

        let manifest = ProjectManifest::load(&paths.manifest)?;
        let lock = ProjectLock::acquire(&paths.lock)?;

        let installed_schema =
            crate::infrastructure::database::read_schema_version(&paths.database)?;
        if installed_schema > 0
            && installed_schema < crate::infrastructure::database::LATEST_SCHEMA_VERSION
        {
            fs::create_dir_all(&paths.backups)?;
            let timestamp = time::OffsetDateTime::now_utc().unix_timestamp();
            let backup = paths.backups.join(format!(
                "pre-migration-v{installed_schema}-{timestamp}.sqlite"
            ));
            crate::infrastructure::database::backup_database(&paths.database, &backup)?;
            tracing::info!(path = %backup.display(), "created pre-migration database backup");
        }

        let database = Database::open(&paths.database)?;
        verify_project_meta(&database, &manifest)?;
        let session = Self {
            manifest,
            paths,
            database,
            _lock: lock,
        };
        session.ensure_narrative_defaults()?;
        session.recover_interrupted_local_runs()?;
        if let Err(error) = session.ensure_search_index() {
            tracing::warn!(?error, "could not prepare the search index");
        }
        Ok(session)
    }

    pub fn summary(&self) -> CoreResult<ProjectSummary> {
        let (book_count, document_count, word_count) = read_counts(&self.database)?;
        Ok(ProjectSummary {
            id: self.manifest.project_id.to_string(),
            name: self.manifest.name.clone(),
            path: self.paths.root.display().to_string(),
            schema_version: self.manifest.schema_version,
            created_at: self.manifest.created_at.clone(),
            updated_at: self.manifest.updated_at.clone(),
            book_count,
            document_count,
            word_count,
        })
    }

    pub fn health(&self) -> CoreResult<ProjectHealth> {
        let mut checks = Vec::new();

        checks.push(ProjectHealthCheck {
            id: "manifest".to_string(),
            label: "Project manifest".to_string(),
            status: if self.paths.manifest.is_file() {
                HealthStatus::Ok
            } else {
                HealthStatus::Error
            },
            detail: Some(self.paths.manifest.display().to_string()),
        });

        checks.push(ProjectHealthCheck {
            id: "schema".to_string(),
            label: "Project schema".to_string(),
            status: if self.manifest.schema_version == CURRENT_SCHEMA_VERSION {
                HealthStatus::Ok
            } else {
                HealthStatus::Error
            },
            detail: Some(format!(
                "version {} (supported: {})",
                self.manifest.schema_version, CURRENT_SCHEMA_VERSION
            )),
        });

        checks.push(ProjectHealthCheck {
            id: "database-file".to_string(),
            label: "Project database".to_string(),
            status: if self.paths.database.is_file() {
                HealthStatus::Ok
            } else {
                HealthStatus::Error
            },
            detail: Some(self.paths.database.display().to_string()),
        });

        let integrity = self.database.quick_check();
        checks.push(ProjectHealthCheck {
            id: "database-integrity".to_string(),
            label: "Database integrity".to_string(),
            status: match &integrity {
                Ok(result) if result == "ok" => HealthStatus::Ok,
                Ok(_) => HealthStatus::Error,
                Err(_) => HealthStatus::Error,
            },
            detail: match integrity {
                Ok(result) => Some(result),
                Err(error) => Some(error.to_string()),
            },
        });

        for (id, label, path) in [
            ("documents", "Documents directory", &self.paths.documents),
            ("assets", "Assets directory", &self.paths.assets),
            ("backups", "Backups directory", &self.paths.backups),
        ] {
            checks.push(ProjectHealthCheck {
                id: id.to_string(),
                label: label.to_string(),
                status: if path.is_dir() {
                    HealthStatus::Ok
                } else {
                    HealthStatus::Warning
                },
                detail: Some(path.display().to_string()),
            });
        }

        let pending = self
            .database
            .with_reader(|connection| {
                let count: i64 =
                    connection
                        .query_row("SELECT COUNT(*) FROM pending_writes;", [], |row| row.get(0))?;
                Ok(count)
            })
            .unwrap_or(0);
        let recovery_drafts = self.recovery_draft_count().unwrap_or(0);
        checks.push(ProjectHealthCheck {
            id: "recovery".to_string(),
            label: "Unsaved recovery drafts".to_string(),
            status: if pending == 0 && recovery_drafts == 0 {
                HealthStatus::Ok
            } else {
                HealthStatus::Warning
            },
            detail: Some(format!(
                "{recovery_drafts} recovery draft(s), {pending} pending write marker(s)"
            )),
        });

        let missing_assets = self
            .database
            .with_reader(|connection| {
                let mut statement = connection.prepare(
                    "SELECT file_path FROM visual_assets
                     WHERE project_id = ?1 ORDER BY file_path ASC;",
                )?;
                let rows = statement
                    .query_map(params![self.manifest.project_id.to_string()], |row| {
                        row.get::<_, String>(0)
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                Ok(rows
                    .into_iter()
                    .filter(|path| !self.paths.root.join(path).is_file())
                    .collect::<Vec<_>>())
            })
            .unwrap_or_default();
        checks.push(ProjectHealthCheck {
            id: "asset-files".to_string(),
            label: "Visual asset files".to_string(),
            status: if missing_assets.is_empty() {
                HealthStatus::Ok
            } else {
                HealthStatus::Warning
            },
            detail: if missing_assets.is_empty() {
                Some("All referenced visual asset files are present".to_string())
            } else {
                Some(format!(
                    "{} missing: {}",
                    missing_assets.len(),
                    missing_assets
                        .iter()
                        .take(3)
                        .cloned()
                        .collect::<Vec<_>>()
                        .join(", ")
                ))
            },
        });

        let index = self.search_index_status();
        let lag = self.search_index_lag().unwrap_or(0);
        checks.push(ProjectHealthCheck {
            id: "search-index".to_string(),
            label: "Search index".to_string(),
            status: if lag == 0 {
                HealthStatus::Ok
            } else {
                HealthStatus::Warning
            },
            detail: match index {
                Ok(index) => Some(format!(
                    "{} document(s), {} revision(s), {} block(s), {} stale",
                    index.indexed_documents, index.indexed_revisions, index.indexed_blocks, lag
                )),
                Err(error) => Some(error.to_string()),
            },
        });

        let status = overall_status(&checks);
        Ok(ProjectHealth {
            status,
            checked_at: now_rfc3339(),
            checks,
        })
    }

    pub fn record_audit(
        &self,
        event_type: &str,
        entity_type: Option<&str>,
        entity_id: Option<&str>,
        payload: serde_json::Value,
    ) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_writer(|connection| {
            insert_audit_event(
                connection,
                &project_id,
                event_type,
                entity_type,
                entity_id,
                payload,
            )
        })
    }

    pub fn close(self) -> CoreResult<()> {
        if let Err(error) = self.record_audit(
            "project.closed",
            Some("project"),
            Some(&self.manifest.project_id.to_string()),
            serde_json::json!({}),
        ) {
            tracing::warn!(?error, "could not record project close event");
        }
        self.database.checkpoint()?;
        Ok(())
    }
}

pub struct ProjectService {
    pub(crate) global: GlobalStore,
    session: Mutex<Option<ProjectSession>>,
    app_version: String,
}

impl std::fmt::Debug for ProjectService {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("ProjectService")
            .field("global", &self.global)
            .field("app_version", &self.app_version)
            .finish_non_exhaustive()
    }
}

impl ProjectService {
    pub fn new(
        app_data_directory: impl Into<PathBuf>,
        app_version: impl Into<String>,
    ) -> CoreResult<Self> {
        let app_data_directory = app_data_directory.into();
        fs::create_dir_all(&app_data_directory)?;
        let global = GlobalStore::load(app_data_directory.join("state.json"))?;
        Ok(Self {
            global,
            session: Mutex::new(None),
            app_version: app_version.into(),
        })
    }

    pub fn app_info(&self) -> AppInfo {
        AppInfo::current()
    }

    pub fn recent_projects(&self) -> CoreResult<Vec<RecentProject>> {
        let recent = self.global.recent_projects()?;
        Ok(recent
            .into_iter()
            .map(|record| {
                let available = Path::new(&record.path).join(MANIFEST_FILE).is_file();
                RecentProject {
                    id: record.id,
                    name: record.name,
                    path: record.path,
                    last_opened_at: record.last_opened_at,
                    available,
                    archived: record.archived,
                }
            })
            .collect())
    }

    pub fn remove_recent_project(&self, path: &str) -> CoreResult<()> {
        self.global.remove(path)
    }

    pub fn current_project(&self) -> CoreResult<Option<ProjectSummary>> {
        let session = self.lock_session()?;
        session.as_ref().map(ProjectSession::summary).transpose()
    }

    pub fn create_project(&self, input: CreateProjectInput) -> CoreResult<ProjectSummary> {
        let mut session_guard = self.lock_session()?;
        if session_guard.is_some() {
            return Err(CoreError::ProjectAlreadyOpen);
        }

        let name = validate_project_name(&input.name)?;
        let parent = PathBuf::from(input.parent_directory);
        fs::create_dir_all(&parent).map_err(|_| {
            CoreError::Validation(
                "That project location is not available. Choose another folder.".to_string(),
            )
        })?;
        let parent = dunce::canonicalize(&parent).map_err(|_| {
            CoreError::Validation("Choose an existing folder for the new project.".to_string())
        })?;
        if !parent.is_dir() {
            return Err(CoreError::Validation(
                "The selected project location is not a folder.".to_string(),
            ));
        }
        cleanup_stale_staging(&parent);

        let target = parent.join(&name);
        if target.exists() {
            return Err(CoreError::Validation(format!(
                "A file or folder named '{}' already exists in that location.",
                name
            )));
        }

        let staging = parent.join(format!(".coauthor-create-{}", ProjectId::new()));
        let result = (|| -> CoreResult<ProjectSummary> {
            fs::create_dir_all(&staging)?;
            let staging_paths = ProjectPaths::from_root(&staging);
            staging_paths.ensure_layout()?;

            let manifest = ProjectManifest::new(name.clone(), self.app_version.clone());
            atomic_write_json(&staging_paths.manifest, &manifest)?;

            let database = Database::open(&staging_paths.database)?;
            initialize_project_meta(&database, &manifest)?;
            database.checkpoint()?;
            drop(database);

            fs::rename(&staging, &target)?;

            let session = ProjectSession::open(target.clone())?;
            let summary = session.summary()?;
            let _ = session.record_audit(
                "project.opened",
                Some("project"),
                Some(&session.manifest.project_id.to_string()),
                serde_json::json!({ "reason": "created" }),
            );
            self.record_recent(&session);
            *session_guard = Some(session);
            Ok(summary)
        })();

        if result.is_err() {
            let _ = fs::remove_dir_all(&staging);
        }
        result
    }

    pub fn open_project(&self, path: &str) -> CoreResult<ProjectSummary> {
        let mut session_guard = self.lock_session()?;
        if session_guard.is_some() {
            return Err(CoreError::ProjectAlreadyOpen);
        }

        let candidate = PathBuf::from(path);
        let root = if candidate.is_file() {
            if candidate
                .file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| name == MANIFEST_FILE)
            {
                candidate
                    .parent()
                    .map(Path::to_path_buf)
                    .ok_or_else(|| CoreError::ProjectNotFound(candidate.clone()))?
            } else {
                return Err(CoreError::InvalidProject(
                    "Select a Coauthor project folder or project.json file.".to_string(),
                ));
            }
        } else if candidate.is_dir() {
            candidate
        } else {
            return Err(CoreError::ProjectNotFound(candidate));
        };

        let session = ProjectSession::open(root)?;
        let summary = session.summary()?;
        let _ = session.record_audit(
            "project.opened",
            Some("project"),
            Some(&session.manifest.project_id.to_string()),
            serde_json::json!({}),
        );
        self.record_recent(&session);
        *session_guard = Some(session);
        Ok(summary)
    }

    pub fn close_project(&self) -> CoreResult<()> {
        let mut session_guard = self.lock_session()?;
        if let Some(session) = session_guard.take() {
            session.close()?;
        }
        Ok(())
    }

    pub fn project_health(&self) -> CoreResult<ProjectHealth> {
        let session = self.lock_session()?;
        let session = session.as_ref().ok_or(CoreError::NoProjectOpen)?;
        session.health()
    }

    /// Run an operation against the open project. The session is held for the
    /// duration of the operation, so long-running work must not retain data
    /// derived from borrowed state after returning.
    pub fn with_session<T>(
        &self,
        operation: impl FnOnce(&ProjectSession) -> CoreResult<T>,
    ) -> CoreResult<T> {
        let session = self.lock_session()?;
        let session = session.as_ref().ok_or(CoreError::NoProjectOpen)?;
        operation(session)
    }

    fn record_recent(&self, session: &ProjectSession) {
        let record = RecentProjectRecord {
            id: session.manifest.project_id.to_string(),
            name: session.manifest.name.clone(),
            path: session.paths.root.display().to_string(),
            last_opened_at: now_rfc3339(),
            archived: false,
        };
        if let Err(error) = self.global.record_opened(record) {
            tracing::warn!(?error, "could not update recent project list");
        }
    }

    pub(crate) fn lock_session(
        &self,
    ) -> CoreResult<std::sync::MutexGuard<'_, Option<ProjectSession>>> {
        self.session
            .lock()
            .map_err(|_| CoreError::Internal("project session lock was poisoned".to_string()))
    }
}

fn initialize_project_meta(database: &Database, manifest: &ProjectManifest) -> CoreResult<()> {
    let project_id = manifest.project_id.to_string();
    database.with_writer(|connection| {
        let transaction = connection.transaction()?;
        for (key, value) in [
            ("project_id", project_id.clone()),
            ("name", manifest.name.clone()),
            ("schema_version", manifest.schema_version.to_string()),
            ("created_at", manifest.created_at.clone()),
            ("app_version", manifest.app_version.clone()),
        ] {
            transaction.execute(
                "INSERT INTO project_meta (key, value) VALUES (?1, ?2);",
                params![key, value],
            )?;
        }
        insert_audit_event(
            &transaction,
            &project_id,
            "project.created",
            Some("project"),
            Some(&project_id),
            serde_json::json!({ "name": manifest.name, "appVersion": manifest.app_version }),
        )?;
        transaction.commit()?;
        Ok(())
    })
}

fn verify_project_meta(database: &Database, manifest: &ProjectManifest) -> CoreResult<()> {
    let stored_project_id: Option<String> = database.with_reader(|connection| {
        Ok(connection
            .query_row(
                "SELECT value FROM project_meta WHERE key = 'project_id';",
                [],
                |row| row.get(0),
            )
            .optional()?)
    })?;

    match stored_project_id {
        Some(stored) if stored == manifest.project_id.to_string() => Ok(()),
        Some(stored) => Err(CoreError::InvalidProject(format!(
            "project manifest and database disagree about project identity ({stored} vs {})",
            manifest.project_id
        ))),
        None => Err(CoreError::InvalidProject(
            "project database has no project identity record".to_string(),
        )),
    }
}

fn read_counts(database: &Database) -> CoreResult<(u32, u32, u32)> {
    database.with_reader(|connection| {
        let (books, documents, words): (i64, i64, i64) = connection.query_row(
            "SELECT
                (SELECT COUNT(*) FROM books),
                (SELECT COUNT(*) FROM documents WHERE status = 'active'),
                (SELECT COALESCE(SUM(word_count), 0) FROM documents WHERE status = 'active');",
            [],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )?;
        Ok((
            u32::try_from(books).unwrap_or(u32::MAX),
            u32::try_from(documents).unwrap_or(u32::MAX),
            u32::try_from(words).unwrap_or(u32::MAX),
        ))
    })
}

fn insert_audit_event(
    connection: &rusqlite::Connection,
    project_id: &str,
    event_type: &str,
    entity_type: Option<&str>,
    entity_id: Option<&str>,
    payload: serde_json::Value,
) -> CoreResult<()> {
    connection.execute(
        "INSERT INTO audit_events
            (id, project_id, event_type, entity_type, entity_id, payload_json, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7);",
        params![
            EventId::new().to_string(),
            project_id,
            event_type,
            entity_type,
            entity_id,
            serde_json::to_string(&payload)?,
            now_rfc3339(),
        ],
    )?;
    Ok(())
}

fn cleanup_stale_staging(parent: &Path) {
    let Ok(entries) = fs::read_dir(parent) else {
        return;
    };
    for entry in entries.flatten() {
        let name = entry.file_name();
        let name = name.to_string_lossy();
        if !name.starts_with(".coauthor-create-") && !name.starts_with(".writer-copilot-create-") {
            continue;
        }
        let stale = entry
            .metadata()
            .and_then(|metadata| metadata.modified())
            .ok()
            .and_then(|modified| modified.elapsed().ok())
            .is_some_and(|elapsed| elapsed.as_secs() > 24 * 60 * 60);
        if stale {
            let _ = fs::remove_dir_all(entry.path());
        }
    }
}

fn overall_status(checks: &[ProjectHealthCheck]) -> HealthStatus {
    if checks
        .iter()
        .any(|check| check.status == HealthStatus::Error)
    {
        HealthStatus::Error
    } else if checks
        .iter()
        .any(|check| check.status == HealthStatus::Warning)
    {
        HealthStatus::Warning
    } else {
        HealthStatus::Ok
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn service(directory: &Path) -> ProjectService {
        ProjectService::new(directory.join("app-data"), "0.1.0-test").expect("service")
    }

    fn create_input(parent: &Path, name: &str) -> CreateProjectInput {
        CreateProjectInput {
            parent_directory: parent.display().to_string(),
            name: name.to_string(),
        }
    }

    #[test]
    fn creates_opens_closes_and_reopens_a_project() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service = service(dir.path());

        let summary = service
            .create_project(create_input(dir.path(), "The Cartographer's Daughter"))
            .expect("create project");
        assert_eq!(summary.name, "The Cartographer's Daughter");
        assert!(Path::new(&summary.path).join(MANIFEST_FILE).is_file());
        assert!(Path::new(&summary.path).join("database.sqlite").is_file());
        assert_eq!(
            service.current_project().expect("current").unwrap().id,
            summary.id
        );

        service.close_project().expect("close");
        assert!(service.current_project().expect("current").is_none());

        let reopened = service.open_project(&summary.path).expect("reopen");
        assert_eq!(reopened.id, summary.id);
        let health = service.project_health().expect("health");
        assert_eq!(health.status, HealthStatus::Ok);
    }

    #[test]
    fn refuses_to_overwrite_existing_folder() {
        let dir = tempfile::tempdir().expect("temp dir");
        fs::create_dir(dir.path().join("Existing")).expect("existing dir");
        let service = service(dir.path());
        let error = service
            .create_project(create_input(dir.path(), "Existing"))
            .expect_err("should refuse");
        assert!(matches!(error, CoreError::Validation(_)));
    }

    #[test]
    fn refuses_second_project_in_same_window() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service = service(dir.path());
        service
            .create_project(create_input(dir.path(), "One"))
            .expect("first");
        let error = service
            .create_project(create_input(dir.path(), "Two"))
            .expect_err("second should fail");
        assert!(matches!(error, CoreError::ProjectAlreadyOpen));
    }

    #[test]
    fn records_recent_projects() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service = service(dir.path());
        let summary = service
            .create_project(create_input(dir.path(), "Recent Book"))
            .expect("create");
        service.close_project().expect("close");

        let recent = service.recent_projects().expect("recent");
        assert_eq!(recent.len(), 1);
        assert_eq!(recent[0].id, summary.id);
        assert!(recent[0].available);
    }
}

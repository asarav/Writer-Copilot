use std::fs;
use std::path::{Path, PathBuf};

use rusqlite::{OptionalExtension, params};

use crate::application::project_service::{ProjectService, ProjectSession};
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::ProjectId;
use crate::domain::manuscript::{normalize_content_json, validate_document_title};
use crate::domain::narrative::committed_blocks;
use crate::domain::project::{
    MANIFEST_FILE, ProjectManifest, ProjectPaths, now_rfc3339, validate_project_name,
};
use crate::dto::{
    CommitRevisionInput, CreateDocumentInput, DocumentSummary, DuplicateProjectInput,
    RecentProject, RelocateProjectInput, RenameProjectInput, SplitChapterInput, SplitChapterResult,
};
use crate::infrastructure::database::{Database, backup_database};
use crate::infrastructure::filesystem::atomic_write_json;
use crate::infrastructure::revision_store::read_revision;

impl ProjectService {
    pub fn archived_projects(&self) -> CoreResult<Vec<RecentProject>> {
        self.global
            .archived_projects()?
            .into_iter()
            .map(|record| {
                let available = Path::new(&record.path).join(MANIFEST_FILE).is_file();
                Ok(RecentProject {
                    id: record.id,
                    name: record.name,
                    path: record.path,
                    last_opened_at: record.last_opened_at,
                    available,
                    archived: record.archived,
                })
            })
            .collect()
    }

    pub fn archive_project(&self, path: &str) -> CoreResult<()> {
        self.global.set_archived(path, true)?;
        if let Ok(session) = self.lock_session()
            && let Some(open) = session.as_ref()
            && open.paths.root.display().to_string() == path
        {
            let _ = open.record_audit(
                "project.archived",
                Some("project"),
                Some(&open.manifest.project_id.to_string()),
                serde_json::json!({ "path": path }),
            );
        }
        Ok(())
    }

    pub fn restore_project(&self, path: &str) -> CoreResult<()> {
        self.global.set_archived(path, false)?;
        if let Ok(session) = self.lock_session()
            && let Some(open) = session.as_ref()
            && open.paths.root.display().to_string() == path
        {
            let _ = open.record_audit(
                "project.restored",
                Some("project"),
                Some(&open.manifest.project_id.to_string()),
                serde_json::json!({ "path": path }),
            );
        }
        Ok(())
    }

    pub fn rename_project(
        &self,
        input: RenameProjectInput,
    ) -> CoreResult<crate::dto::ProjectSummary> {
        let name = validate_project_name(&input.name)?;
        let mut guard = self.lock_session()?;
        let session = guard.as_mut().ok_or(CoreError::NoProjectOpen)?;
        let old_path = session.paths.root.display().to_string();
        session.manifest.name = name.clone();
        session.manifest.touch();
        atomic_write_json(&session.paths.manifest, &session.manifest)?;
        session.database.with_writer(|connection| {
            connection.execute(
                "UPDATE project_meta SET value = ?1 WHERE key = 'name';",
                params![name],
            )?;
            Ok(())
        })?;
        let _ = session.record_audit(
            "project.renamed",
            Some("project"),
            Some(&session.manifest.project_id.to_string()),
            serde_json::json!({ "name": name }),
        );
        self.global.update_project(&old_path, Some(&name), None)?;
        session.summary()
    }

    pub fn duplicate_project(
        &self,
        input: DuplicateProjectInput,
    ) -> CoreResult<crate::dto::ProjectSummary> {
        let name = validate_project_name(&input.name)?;
        let guard = self.lock_session()?;
        let session = guard.as_ref().ok_or(CoreError::NoProjectOpen)?;
        let parent = canonical_parent(&input.parent_directory)?;
        let target = parent.join(&name);
        if target.exists() {
            return Err(CoreError::Validation(format!(
                "A file or folder named '{}' already exists in that location.",
                name
            )));
        }
        let staging = parent.join(format!(".coauthor-duplicate-{}", ProjectId::new()));
        let result = (|| -> CoreResult<crate::dto::ProjectSummary> {
            copy_project_tree(&session.paths.root, &staging)?;
            let staging_paths = ProjectPaths::from_root(&staging);
            let fresh_db = staging_paths.database.clone();
            if fresh_db.exists() {
                fs::remove_file(&fresh_db)?;
            }
            backup_database(&session.paths.database, &fresh_db)?;

            let new_id = ProjectId::new();
            let old_id = session.manifest.project_id.to_string();
            let mut manifest = ProjectManifest::load(&staging_paths.manifest)?;
            manifest.project_id = new_id;
            manifest.name = name.clone();
            manifest.updated_at = now_rfc3339();
            atomic_write_json(&staging_paths.manifest, &manifest)?;

            let database = Database::open(&fresh_db)?;
            database.with_writer(|connection| {
                let transaction = connection.transaction()?;
                rewrite_project_ids(&transaction, &old_id, &new_id.to_string())?;
                transaction.execute(
                    "INSERT INTO project_meta (key, value) VALUES ('project_id', ?1)
                     ON CONFLICT(key) DO UPDATE SET value = excluded.value;",
                    params![new_id.to_string()],
                )?;
                transaction.execute(
                    "INSERT INTO project_meta (key, value) VALUES ('name', ?1)
                     ON CONFLICT(key) DO UPDATE SET value = excluded.value;",
                    params![name],
                )?;
                transaction.commit()?;
                Ok(())
            })?;
            database.checkpoint()?;
            drop(database);

            fs::rename(&staging, &target)?;
            let duplicate = ProjectSession::open(target.clone())?;
            let _ = duplicate.record_audit(
                "project.duplicated",
                Some("project"),
                Some(&duplicate.manifest.project_id.to_string()),
                serde_json::json!({ "sourceProjectId": old_id, "name": name }),
            );
            let summary = duplicate.summary()?;
            duplicate.close()?;
            Ok(summary)
        })();
        if result.is_err() {
            let _ = fs::remove_dir_all(&staging);
        }
        result
    }

    pub fn relocate_project(
        &self,
        input: RelocateProjectInput,
    ) -> CoreResult<crate::dto::ProjectSummary> {
        let mut guard = self.lock_session()?;
        let session = guard.take().ok_or(CoreError::NoProjectOpen)?;
        let old_root = session.paths.root.clone();
        let project_id = session.manifest.project_id.to_string();
        let name = session.manifest.name.clone();
        let old_path = old_root.display().to_string();
        if let Err(error) = session.close() {
            if let Ok(reopened) = ProjectSession::open(old_root.clone()) {
                *guard = Some(reopened);
            }
            return Err(error);
        }

        let reopen_old = |guard: &mut Option<ProjectSession>| {
            if guard.is_none()
                && let Ok(reopened) = ProjectSession::open(old_root.clone())
            {
                *guard = Some(reopened);
            }
        };

        let parent = match canonical_parent(&input.parent_directory) {
            Ok(parent) => parent,
            Err(error) => {
                reopen_old(&mut guard);
                return Err(error);
            }
        };
        let folder_name = match old_root.file_name().and_then(|name| name.to_str()) {
            Some(name) => name.to_string(),
            None => {
                reopen_old(&mut guard);
                return Err(CoreError::Validation(
                    "The project folder name is not valid.".to_string(),
                ));
            }
        };
        let target = parent.join(&folder_name);
        if target == old_root {
            reopen_old(&mut guard);
            return Err(CoreError::Validation(
                "Choose a different folder for the project.".to_string(),
            ));
        }
        if target.exists() {
            reopen_old(&mut guard);
            return Err(CoreError::Validation(format!(
                "A file or folder named '{}' already exists in that location.",
                folder_name
            )));
        }
        if parent.starts_with(&old_root) {
            reopen_old(&mut guard);
            return Err(CoreError::Validation(
                "Choose a destination outside the project folder.".to_string(),
            ));
        }
        let marker = parent.join(format!(".coauthor-relocation-{project_id}.json"));
        if let Err(error) = atomic_write_json(
            &marker,
            &serde_json::json!({
                "projectId": project_id,
                "from": old_root.display().to_string(),
                "to": target.display().to_string(),
                "startedAt": now_rfc3339(),
            }),
        ) {
            let _ = fs::remove_file(&marker);
            reopen_old(&mut guard);
            return Err(error);
        }

        let moved = (|| -> CoreResult<()> {
            match fs::rename(&old_root, &target) {
                Ok(()) => {}
                Err(_) => {
                    let staging = parent.join(format!(".coauthor-relocate-{}", ProjectId::new()));
                    copy_project_tree(&old_root, &staging)?;
                    fs::rename(&staging, &target)?;
                }
            }
            if !target.join(MANIFEST_FILE).is_file() || !target.join("database.sqlite").is_file() {
                return Err(CoreError::Validation(
                    "The relocated project could not be verified at its new location.".to_string(),
                ));
            }
            if target != old_root && old_root.exists() {
                fs::remove_dir_all(&old_root)?;
            }
            Ok(())
        })();
        if let Err(error) = moved {
            if target.exists() && !old_root.exists() {
                let _ = fs::rename(&target, &old_root);
            }
            let _ = fs::remove_file(&marker);
            reopen_old(&mut guard);
            return Err(error);
        }
        let _ = fs::remove_file(&marker);
        let reopened = match ProjectSession::open(target.clone()) {
            Ok(reopened) => reopened,
            Err(error) => {
                if target.exists() && !old_root.exists() {
                    let _ = fs::rename(&target, &old_root);
                }
                reopen_old(&mut guard);
                return Err(error);
            }
        };
        let new_path = target.display().to_string();
        if let Err(error) = self
            .global
            .update_project(&old_path, Some(&name), Some(&new_path))
        {
            *guard = Some(reopened);
            return Err(error);
        }
        let _ = reopened.record_audit(
            "project.relocated",
            Some("project"),
            Some(&project_id),
            serde_json::json!({ "from": old_path, "to": new_path }),
        );
        let summary = reopened.summary();
        *guard = Some(reopened);
        summary
    }
}

impl ProjectSession {
    pub fn split_chapter(&self, input: SplitChapterInput) -> CoreResult<SplitChapterResult> {
        let new_title = validate_document_title(&input.new_title)?;
        let project_id = self.manifest.project_id.to_string();
        let source_id = input.document_id.trim().to_string();
        let row = self
            .database
            .with_reader(|connection| {
                connection
                    .query_row(
                        "SELECT id, book_id, parent_id, kind, title, position, status, current_revision_id
                         FROM documents WHERE id = ?1 AND project_id = ?2;",
                        params![source_id, project_id],
                        |row| {
                            Ok((
                                row.get::<_, String>(0)?,
                                row.get::<_, String>(1)?,
                                row.get::<_, Option<String>>(2)?,
                                row.get::<_, String>(3)?,
                                row.get::<_, String>(4)?,
                                row.get::<_, i64>(5)?,
                                row.get::<_, String>(6)?,
                                row.get::<_, Option<String>>(7)?,
                            ))
                        },
                    )
                    .optional()
                    .map_err(CoreError::from)
            })?
            .ok_or_else(|| CoreError::Validation("That chapter no longer exists.".to_string()))?;
        let (
            source_id,
            book_id,
            parent_id,
            kind,
            _old_title,
            position,
            status,
            current_revision_id,
        ) = row;
        if status != "active" {
            return Err(CoreError::Validation(
                "Restore this chapter before splitting it.".to_string(),
            ));
        }
        if kind != "chapter" {
            return Err(CoreError::Validation(
                "Only chapters can be split.".to_string(),
            ));
        }
        let Some(current_revision_id) = current_revision_id else {
            return Err(CoreError::Validation(
                "This chapter has no committed text to split.".to_string(),
            ));
        };
        let storage_path: String = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT storage_path FROM revisions
                     WHERE id = ?1 AND document_id = ?2 AND project_id = ?3;",
                    params![current_revision_id, source_id, project_id],
                    |row| row.get(0),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation("This chapter has no committed revision.".to_string())
                })
        })?;
        let envelope = read_revision(&self.paths, &storage_path, &source_id)?;
        let nodes = envelope
            .content
            .get("content")
            .and_then(serde_json::Value::as_array)
            .cloned()
            .ok_or_else(|| {
                CoreError::Validation("The chapter content is not valid.".to_string())
            })?;
        let boundary = input.block_index as usize;
        if boundary == 0 || boundary >= nodes.len() {
            return Err(CoreError::Validation(
                "Choose a block boundary between the start and end of the chapter.".to_string(),
            ));
        }
        let mut before = envelope.content.clone();
        let mut after = envelope.content.clone();
        if let Some(object) = before.as_object_mut() {
            object.insert(
                "content".to_string(),
                serde_json::Value::Array(nodes[..boundary].to_vec()),
            );
        }
        if let Some(object) = after.as_object_mut() {
            object.insert(
                "content".to_string(),
                serde_json::Value::Array(nodes[boundary..].to_vec()),
            );
        }
        if committed_blocks(&before).is_empty() || committed_blocks(&after).is_empty() {
            return Err(CoreError::Validation(
                "Both sides of the split need text.".to_string(),
            ));
        }
        let before_json = serde_json::to_string(&before)?;
        let after_json = serde_json::to_string(&after)?;
        let _ = normalize_content_json(&before_json)?;
        let _ = normalize_content_json(&after_json)?;

        let source_revision = self.commit_revision(CommitRevisionInput {
            document_id: source_id.clone(),
            content_json: before_json,
            base_revision_id: Some(current_revision_id),
            reason: "manual".to_string(),
        })?;
        let new_document = self.create_document(CreateDocumentInput {
            book_id: book_id.clone(),
            parent_id: parent_id.clone(),
            kind: "chapter".to_string(),
            title: new_title.clone(),
        })?;
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            transaction.execute(
                "UPDATE documents SET position = position + 1
                 WHERE project_id = ?1 AND book_id = ?2 AND parent_id IS ?3
                   AND status = 'active' AND position > ?4 AND id <> ?5;",
                params![project_id, book_id, parent_id, position, new_document.id],
            )?;
            transaction.execute(
                "UPDATE documents SET position = ?1 WHERE id = ?2 AND project_id = ?3;",
                params![position + 1, new_document.id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let new_revision = self.commit_revision(CommitRevisionInput {
            document_id: new_document.id.clone(),
            content_json: after_json,
            base_revision_id: None,
            reason: "manual".to_string(),
        })?;
        let _ = self.record_audit(
            "document.split",
            Some("document"),
            Some(&source_id),
            serde_json::json!({
                "newDocumentId": new_document.id,
                "newTitle": new_title,
                "blockIndex": input.block_index,
                "sourceRevisionId": source_revision.id,
                "newRevisionId": new_revision.id,
            }),
        );
        let source_document = self.document_summary(&project_id, &source_id)?;
        let new_document = self.document_summary(&project_id, &new_document.id)?;
        Ok(SplitChapterResult {
            source_document,
            new_document,
            new_revision_id: new_revision.id,
        })
    }

    fn document_summary(&self, project_id: &str, document_id: &str) -> CoreResult<DocumentSummary> {
        self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT id, book_id, parent_id, kind, title, position, word_count, updated_at
                     FROM documents WHERE id = ?1 AND project_id = ?2;",
                    params![document_id, project_id],
                    |row| {
                        Ok(DocumentSummary {
                            id: row.get(0)?,
                            book_id: row.get(1)?,
                            parent_id: row.get(2)?,
                            kind: row.get(3)?,
                            title: row.get(4)?,
                            position: u32::try_from(row.get::<_, i64>(5)?).unwrap_or(0),
                            word_count: u32::try_from(row.get::<_, i64>(6)?).unwrap_or(0),
                            updated_at: row.get(7)?,
                        })
                    },
                )
                .optional()?
                .ok_or_else(|| CoreError::Validation("That document no longer exists.".to_string()))
        })
    }
}

fn canonical_parent(value: &str) -> CoreResult<PathBuf> {
    let parent = PathBuf::from(value);
    fs::create_dir_all(&parent).map_err(|_| {
        CoreError::Validation(
            "That project location is not available. Choose another folder.".to_string(),
        )
    })?;
    let parent = dunce::canonicalize(&parent).map_err(|_| {
        CoreError::Validation("Choose an existing folder for the project.".to_string())
    })?;
    if !parent.is_dir() {
        return Err(CoreError::Validation(
            "The selected location is not a folder.".to_string(),
        ));
    }
    Ok(parent)
}

fn copy_project_tree(source: &Path, destination: &Path) -> CoreResult<()> {
    fs::create_dir_all(destination)?;
    for entry in fs::read_dir(source)? {
        let entry = entry?;
        let name = entry.file_name();
        let name_text = name.to_string_lossy();
        if name_text == ".coauthor.lock"
            || name_text == ".writer-copilot.lock"
            || name_text == "exports"
            || name_text == "backups"
            || name_text == "database.sqlite"
            || name_text == "database.sqlite-wal"
            || name_text == "database.sqlite-shm"
            || name_text.starts_with(".coauthor-")
            || name_text.starts_with(".writer-copilot-")
        {
            continue;
        }
        let source_path = entry.path();
        let target_path = destination.join(&name);
        if entry.file_type()?.is_dir() {
            if name_text == "documents" {
                copy_documents_dir(&source_path, &target_path)?;
            } else {
                copy_project_tree(&source_path, &target_path)?;
            }
        } else if entry.file_type()?.is_file() {
            fs::copy(&source_path, &target_path)?;
        }
    }
    Ok(())
}

fn copy_documents_dir(source: &Path, destination: &Path) -> CoreResult<()> {
    fs::create_dir_all(destination)?;
    for entry in fs::read_dir(source)? {
        let entry = entry?;
        if entry.file_name().to_string_lossy() == ".recovery" {
            continue;
        }
        let target = destination.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_project_tree(&entry.path(), &target)?;
        } else if entry.file_type()?.is_file() {
            fs::copy(entry.path(), target)?;
        }
    }
    Ok(())
}

fn rewrite_project_ids(
    transaction: &rusqlite::Transaction<'_>,
    old_id: &str,
    new_id: &str,
) -> CoreResult<()> {
    let tables: Vec<String> = {
        let mut statement = transaction.prepare(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%';",
        )?;
        statement
            .query_map([], |row| row.get::<_, String>(0))?
            .collect::<Result<Vec<_>, _>>()?
    };
    for table in tables {
        let has_project_id = {
            let mut statement = transaction.prepare(&format!("PRAGMA table_info(\"{table}\");"))?;
            let columns = statement
                .query_map([], |row| row.get::<_, String>(1))?
                .collect::<Result<Vec<_>, _>>()?;
            columns.iter().any(|column| column == "project_id")
        };
        if has_project_id && table != "project_meta" {
            transaction.execute(
                &format!("UPDATE \"{table}\" SET project_id = ?1 WHERE project_id = ?2;"),
                params![new_id, old_id],
            )?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::application::project_service::ProjectService;
    use crate::dto::{CreateBookInput, CreateProjectInput};

    #[test]
    fn rename_duplicate_archive_restore_relocate_and_split_keep_history_and_ids() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service =
            ProjectService::new(dir.path().join("app-data"), "0.1.0-test").expect("service");
        let project = service
            .create_project(CreateProjectInput {
                parent_directory: dir.path().display().to_string(),
                name: "Lifecycle Test".to_string(),
            })
            .expect("project");
        let book = service
            .with_session(|session| {
                session.create_book(CreateBookInput {
                    title: "Book".into(),
                })
            })
            .expect("book");
        let document = service
            .with_session(|session| {
                session.create_document(CreateDocumentInput {
                    book_id: book.id,
                    parent_id: None,
                    kind: "chapter".to_string(),
                    title: "Chapter One".to_string(),
                })
            })
            .expect("document");
        let content = serde_json::json!({
            "type": "doc",
            "content": [
                { "type": "paragraph", "attrs": { "id": "block-a" }, "content": [{ "type": "text", "text": "First paragraph." }] },
                { "type": "paragraph", "attrs": { "id": "block-b" }, "content": [{ "type": "text", "text": "Second paragraph." }] },
                { "type": "paragraph", "attrs": { "id": "block-c" }, "content": [{ "type": "text", "text": "Third paragraph." }] }
            ]
        })
        .to_string();
        service
            .with_session(|session| {
                let loaded = session.load_document(&document.id)?;
                session.commit_revision(CommitRevisionInput {
                    document_id: document.id.clone(),
                    content_json: content,
                    base_revision_id: loaded.revision_id,
                    reason: "manual".to_string(),
                })
            })
            .expect("commit");

        let renamed = service
            .rename_project(RenameProjectInput {
                name: "Renamed Project".into(),
            })
            .expect("rename");
        assert_eq!(renamed.name, "Renamed Project");
        assert_eq!(
            renamed.path, project.path,
            "rename does not move the folder"
        );

        let copy = service
            .duplicate_project(DuplicateProjectInput {
                name: "Lifecycle Copy".into(),
                parent_directory: dir.path().display().to_string(),
            })
            .expect("duplicate");
        assert_ne!(copy.id, project.id);
        assert_ne!(copy.path, project.path);
        let duplicated = ProjectSession::open(PathBuf::from(&copy.path)).expect("open copy");
        assert_eq!(duplicated.manifest.project_id.to_string(), copy.id);
        let duplicated_docs = duplicated.workspace().expect("workspace").documents;
        assert_eq!(duplicated_docs.len(), 1);
        assert_eq!(
            duplicated_docs[0].id, document.id,
            "internal record IDs are preserved"
        );
        duplicated.close().expect("close copy");
        assert!(
            service
                .duplicate_project(DuplicateProjectInput {
                    name: "Lifecycle Copy".into(),
                    parent_directory: dir.path().display().to_string(),
                })
                .is_err(),
            "existing destinations are refused"
        );

        let split = service
            .with_session(|session| {
                session.split_chapter(SplitChapterInput {
                    document_id: document.id.clone(),
                    block_index: 2,
                    new_title: "Chapter Two".into(),
                })
            })
            .expect("split");
        assert_eq!(split.source_document.title, "Chapter One");
        assert_eq!(split.new_document.title, "Chapter Two");
        assert_eq!(
            split.new_document.position,
            split.source_document.position + 1
        );
        service
            .with_session(|session| {
                let revisions = session.list_revisions(&document.id)?;
                assert_eq!(revisions.len(), 2);
                assert!(revisions[0].is_current);
                let new_content = session.load_document(&split.new_document.id)?.content_json;
                assert!(
                    new_content.contains("block-c"),
                    "block IDs are preserved on the new side"
                );
                let old_content = session.get_revision_content(&revisions[1].id)?.content_json;
                assert!(old_content.contains("block-a"));
                Ok(())
            })
            .expect("split history");

        service.archive_project(&project.path).expect("archive");
        assert!(
            service
                .recent_projects()
                .expect("recent")
                .iter()
                .all(|entry| entry.path != project.path)
        );
        assert!(
            service
                .archived_projects()
                .expect("archived")
                .iter()
                .any(|entry| entry.path == project.path)
        );
        service.restore_project(&project.path).expect("restore");
        assert!(
            service
                .recent_projects()
                .expect("recent")
                .iter()
                .any(|entry| entry.path == project.path)
        );

        let destination = dir.path().join("moved");
        fs::create_dir_all(&destination).expect("destination");
        let collision = destination.join("Lifecycle Test");
        fs::create_dir_all(&collision).expect("collision folder");
        let collision_error = service
            .relocate_project(RelocateProjectInput {
                parent_directory: destination.display().to_string(),
            })
            .expect_err("existing destination is refused");
        assert!(collision_error.to_string().contains("already exists"));
        assert_eq!(
            service
                .current_project()
                .expect("current")
                .expect("open")
                .path,
            project.path,
            "collision keeps the original project open"
        );
        fs::remove_dir(&collision).expect("remove collision folder");
        let marker = destination.join(format!(".coauthor-relocation-{}.json", project.id));
        fs::create_dir(&marker).expect("marker blocker");
        let marker_error = service
            .relocate_project(RelocateProjectInput {
                parent_directory: destination.display().to_string(),
            })
            .expect_err("marker write failure is reported");
        assert_eq!(marker_error.code(), "io_error");
        assert_eq!(
            service
                .current_project()
                .expect("current")
                .expect("open")
                .path,
            project.path,
            "failed relocation keeps the original project open"
        );
        assert!(
            matches!(
                ProjectSession::open(PathBuf::from(&project.path)).err(),
                Some(CoreError::ProjectLocked { .. })
            ),
            "failed relocation restores the project lock"
        );
        assert!(!destination.join("Lifecycle Test").exists());
        fs::remove_dir(&marker).expect("remove marker blocker");
        let moved = service
            .relocate_project(RelocateProjectInput {
                parent_directory: destination.display().to_string(),
            })
            .expect("relocate");
        assert!(Path::new(&moved.path).join(MANIFEST_FILE).is_file());
        assert!(
            !Path::new(&project.path).exists(),
            "old path is removed after verification"
        );
        assert!(
            service
                .recent_projects()
                .expect("recent")
                .iter()
                .any(|entry| entry.path == moved.path)
        );
        assert_eq!(
            service
                .current_project()
                .expect("current")
                .expect("open")
                .path,
            moved.path
        );
        let locked = ProjectSession::open(PathBuf::from(&moved.path)).err();
        assert!(
            matches!(locked, Some(CoreError::ProjectLocked { .. })),
            "the relocated project keeps its lock"
        );
        service.close_project().expect("close after move");
        let lock_free = ProjectSession::open(PathBuf::from(&moved.path)).expect("open after move");
        lock_free.close().expect("close after move");
    }
}

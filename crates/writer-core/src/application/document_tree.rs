use rusqlite::{OptionalExtension, params};

use crate::application::project_service::ProjectSession;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::project::now_rfc3339;
use crate::dto::{ArchivedDocumentSummary, DocumentSummary, ReorderDocumentInput};

impl ProjectSession {
    pub fn archived_documents(&self) -> CoreResult<Vec<ArchivedDocumentSummary>> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT d.id, d.book_id, d.parent_id, d.kind, d.title, d.position,
                        d.word_count, d.updated_at, d.archived_at, b.title
                 FROM documents d
                 JOIN books b ON b.id = d.book_id
                 WHERE d.project_id = ?1 AND d.status = 'archived'
                 ORDER BY d.archived_at DESC, d.title ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| {
                    Ok(ArchivedDocumentSummary {
                        document: DocumentSummary {
                            id: row.get(0)?,
                            book_id: row.get(1)?,
                            parent_id: row.get(2)?,
                            kind: row.get(3)?,
                            title: row.get(4)?,
                            position: count_u32(row, 5)?,
                            word_count: count_u32(row, 6)?,
                            updated_at: row.get(7)?,
                        },
                        archived_at: row.get(8)?,
                        book_title: row.get(9)?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    /// Hide a document and its scenes. Revision files stay on disk and remain
    /// append-only; restoring is always possible.
    pub fn archive_document(&self, document_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let archived_ids = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let exists: i64 = transaction.query_row(
                "SELECT COUNT(*) FROM documents
                 WHERE id = ?1 AND project_id = ?2 AND status = 'active';",
                params![document_id, project_id],
                |row| row.get(0),
            )?;
            if exists == 0 {
                return Err(CoreError::Validation(
                    "That document no longer exists in this project.".to_string(),
                ));
            }

            let ids = {
                let mut statement = transaction.prepare(
                    "WITH RECURSIVE descendants(id) AS (
                        SELECT id FROM documents
                        WHERE id = ?1 AND project_id = ?2 AND status = 'active'
                        UNION ALL
                        SELECT d.id FROM documents d
                        JOIN descendants ON d.parent_id = descendants.id
                        WHERE d.project_id = ?2 AND d.status = 'active'
                     )
                     SELECT id FROM descendants;",
                )?;
                statement
                    .query_map(params![document_id, project_id], |row| row.get(0))?
                    .collect::<Result<Vec<String>, _>>()?
            };

            let now = now_rfc3339();
            transaction.execute(
                "WITH RECURSIVE descendants(id) AS (
                    SELECT id FROM documents
                    WHERE id = ?1 AND project_id = ?2 AND status = 'active'
                    UNION ALL
                    SELECT d.id FROM documents d
                    JOIN descendants ON d.parent_id = descendants.id
                    WHERE d.project_id = ?2 AND d.status = 'active'
                 )
                 UPDATE documents
                 SET status = 'archived', archived_at = ?3, updated_at = ?3
                 WHERE id IN (SELECT id FROM descendants);",
                params![document_id, project_id, now],
            )?;
            transaction.commit()?;
            Ok(ids)
        })?;

        self.remove_documents_from_index(&archived_ids);
        let _ = self.record_audit(
            "document.archived",
            Some("document"),
            Some(document_id),
            serde_json::json!({ "documentIds": archived_ids }),
        );
        Ok(())
    }

    /// Restore one archived document. Its scenes stay archived unless restored
    /// separately, so no hidden content returns by accident.
    pub fn restore_document(&self, document_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let row = transaction
                .query_row(
                    "SELECT book_id, parent_id, status FROM documents
                     WHERE id = ?1 AND project_id = ?2;",
                    params![document_id, project_id],
                    |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, Option<String>>(1)?,
                            row.get::<_, String>(2)?,
                        ))
                    },
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation("That document no longer exists.".to_string())
                })?;
            if row.2 != "archived" {
                return Err(CoreError::Validation(
                    "That document is already active.".to_string(),
                ));
            }
            if let Some(parent_id) = &row.1 {
                let parent_active: i64 = transaction.query_row(
                    "SELECT COUNT(*) FROM documents
                     WHERE id = ?1 AND project_id = ?2 AND status = 'active';",
                    params![parent_id, project_id],
                    |row| row.get(0),
                )?;
                if parent_active == 0 {
                    return Err(CoreError::Validation(
                        "Restore the parent chapter before restoring this scene.".to_string(),
                    ));
                }
            }

            let position: i64 = transaction.query_row(
                "SELECT COALESCE(MAX(position), -1) + 1 FROM documents
                 WHERE book_id = ?1 AND parent_id IS ?2 AND project_id = ?3
                   AND status = 'active';",
                params![row.0, row.1, project_id],
                |row| row.get(0),
            )?;
            let now = now_rfc3339();
            transaction.execute(
                "UPDATE documents
                 SET status = 'active', archived_at = NULL, position = ?1, updated_at = ?2
                 WHERE id = ?3 AND project_id = ?4;",
                params![position, now, document_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;

        if let Err(error) = self.index_document(document_id) {
            tracing::warn!(?error, "restored document could not be added to search");
        }
        let _ = self.record_audit(
            "document.restored",
            Some("document"),
            Some(document_id),
            serde_json::json!({}),
        );
        Ok(())
    }

    pub fn reorder_document(&self, input: ReorderDocumentInput) -> CoreResult<()> {
        let direction = input.direction.as_str();
        if direction != "up" && direction != "down" {
            return Err(CoreError::Validation(
                "Reorder direction must be up or down.".to_string(),
            ));
        }
        let project_id = self.manifest.project_id.to_string();
        let document_id = input.document_id;

        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let row = transaction
                .query_row(
                    "SELECT book_id, parent_id FROM documents
                     WHERE id = ?1 AND project_id = ?2 AND status = 'active';",
                    params![document_id, project_id],
                    |row| Ok((row.get::<_, String>(0)?, row.get::<_, Option<String>>(1)?)),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation("That document no longer exists.".to_string())
                })?;

            let mut ids = {
                let mut statement = transaction.prepare(
                    "SELECT id FROM documents
                     WHERE project_id = ?1 AND book_id = ?2 AND parent_id IS ?3
                       AND status = 'active'
                     ORDER BY position ASC, title ASC;",
                )?;
                statement
                    .query_map(params![project_id, row.0, row.1], |row| row.get(0))?
                    .collect::<Result<Vec<String>, _>>()?
            };
            let index = ids
                .iter()
                .position(|id| id == &document_id)
                .ok_or_else(|| {
                    CoreError::Validation("That document is not in this book.".to_string())
                })?;
            let target = match direction {
                "up" if index > 0 => index - 1,
                "down" if index + 1 < ids.len() => index + 1,
                "up" => {
                    return Err(CoreError::Validation(
                        "This document is already first.".to_string(),
                    ));
                }
                _ => {
                    return Err(CoreError::Validation(
                        "This document is already last.".to_string(),
                    ));
                }
            };
            ids.swap(index, target);
            let now = now_rfc3339();
            for (position, id) in ids.iter().enumerate() {
                transaction.execute(
                    "UPDATE documents SET position = ?1, updated_at = ?2
                     WHERE id = ?3 AND project_id = ?4;",
                    params![position as i64, now, id, project_id],
                )?;
            }
            transaction.commit()?;
            Ok(())
        })?;

        let _ = self.record_audit(
            "document.reordered",
            Some("document"),
            Some(&document_id),
            serde_json::json!({ "direction": direction }),
        );
        Ok(())
    }
}

fn count_u32(row: &rusqlite::Row<'_>, index: usize) -> rusqlite::Result<u32> {
    let value: i64 = row.get(index)?;
    Ok(u32::try_from(value).unwrap_or(u32::MAX))
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use crate::application::ProjectService;
    use crate::dto::{
        CreateBookInput, CreateDocumentInput, CreateProjectInput, ReorderDocumentInput,
    };

    fn setup(directory: &Path) -> (ProjectService, String, Vec<String>) {
        let service =
            ProjectService::new(directory.join("app-data"), "0.1.0-test").expect("service");
        service
            .create_project(CreateProjectInput {
                parent_directory: directory.display().to_string(),
                name: "Tree Tests".to_string(),
            })
            .expect("create project");
        let book = service
            .with_session(|session| {
                session.create_book(CreateBookInput {
                    title: "Book One".to_string(),
                })
            })
            .expect("book");
        let mut ids = Vec::new();
        for title in ["One", "Two", "Three"] {
            let document = service
                .with_session(|session| {
                    session.create_document(CreateDocumentInput {
                        book_id: book.id.clone(),
                        parent_id: None,
                        kind: "chapter".to_string(),
                        title: title.to_string(),
                    })
                })
                .expect("document");
            ids.push(document.id);
        }
        (service, book.id, ids)
    }

    #[test]
    fn archive_hides_a_document_and_restore_brings_it_back() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, _, ids) = setup(dir.path());

        service
            .with_session(|session| session.archive_document(&ids[0]))
            .expect("archive");
        let workspace = service
            .with_session(|session| session.workspace())
            .expect("workspace");
        assert_eq!(workspace.documents.len(), 2);
        assert_eq!(workspace.archived_documents.len(), 1);
        assert_eq!(workspace.archived_documents[0].document.id, ids[0]);
        assert_eq!(workspace.archived_documents[0].book_title, "Book One");

        service
            .with_session(|session| session.restore_document(&ids[0]))
            .expect("restore");
        let workspace = service
            .with_session(|session| session.workspace())
            .expect("workspace after restore");
        assert_eq!(workspace.documents.len(), 3);
        assert!(workspace.archived_documents.is_empty());
    }

    #[test]
    fn archiving_a_chapter_also_hides_its_scenes() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, book_id, ids) = setup(dir.path());
        let scene = service
            .with_session(|session| {
                session.create_document(CreateDocumentInput {
                    book_id,
                    parent_id: Some(ids[0].clone()),
                    kind: "scene".to_string(),
                    title: "Opening scene".to_string(),
                })
            })
            .expect("scene");

        service
            .with_session(|session| session.archive_document(&ids[0]))
            .expect("archive chapter");
        let workspace = service
            .with_session(|session| session.workspace())
            .expect("workspace");
        assert_eq!(workspace.documents.len(), 2);
        assert_eq!(workspace.archived_documents.len(), 2);
        assert!(
            workspace
                .archived_documents
                .iter()
                .any(|entry| entry.document.id == scene.id)
        );
    }

    #[test]
    fn reorder_persists_and_rejects_the_edges() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, _, ids) = setup(dir.path());

        service
            .with_session(|session| {
                session.reorder_document(ReorderDocumentInput {
                    document_id: ids[0].clone(),
                    direction: "down".to_string(),
                })
            })
            .expect("move down");
        let workspace = service
            .with_session(|session| session.workspace())
            .expect("workspace");
        assert_eq!(workspace.documents[0].id, ids[1]);
        assert_eq!(workspace.documents[1].id, ids[0]);

        service
            .with_session(|session| {
                session.reorder_document(ReorderDocumentInput {
                    document_id: ids[0].clone(),
                    direction: "up".to_string(),
                })
            })
            .expect("move back up");
        let workspace = service
            .with_session(|session| session.workspace())
            .expect("workspace again");
        assert_eq!(workspace.documents[0].id, ids[0]);

        let error = service
            .with_session(|session| {
                session.reorder_document(ReorderDocumentInput {
                    document_id: ids[0].clone(),
                    direction: "up".to_string(),
                })
            })
            .expect_err("first item cannot move up");
        assert_eq!(error.code(), "validation_error");
    }
}

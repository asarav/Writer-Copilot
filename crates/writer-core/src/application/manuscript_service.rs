use rusqlite::{OptionalExtension, Row, params};

use crate::application::project_service::ProjectSession;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::{BookId, DocumentId, RevisionId, SnapshotId};
use crate::domain::manuscript::{
    EDITOR_SCHEMA_VERSION, REVISION_FORMAT, RevisionEnvelope, empty_document,
    normalize_content_json, validate_commit_reason, validate_document_kind,
    validate_document_title,
};
use crate::domain::project::now_rfc3339;
use crate::dto::{
    BookSummary, CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateSnapshotInput,
    DocumentContent, DocumentSummary, RenameDocumentInput, RevisionContent, RevisionSummary,
    SaveDraftInput, SaveDraftResult, SnapshotSummary, WorkspaceSnapshot,
};
use crate::infrastructure::revision_store::{
    clear_draft, read_draft, read_revision, write_draft, write_revision,
};

#[derive(Debug)]
struct DocumentRow {
    id: String,
    book_id: String,
    parent_id: Option<String>,
    kind: String,
    title: String,
    position: u32,
    word_count: u32,
    current_revision_id: Option<String>,
    updated_at: String,
}

#[derive(Debug)]
struct RevisionRow {
    id: String,
    document_id: String,
    revision_number: u32,
    storage_path: String,
    content_hash: String,
    word_count: u32,
    reason: String,
    created_at: String,
}

struct CurrentRevision {
    meta: Option<RevisionRow>,
}

impl ProjectSession {
    pub fn workspace(&self) -> CoreResult<WorkspaceSnapshot> {
        let project = self.summary()?;
        let project_id = self.manifest.project_id.to_string();

        let books = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT id, title, position, created_at, updated_at
                 FROM books WHERE project_id = ?1
                 ORDER BY position ASC, title ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| {
                    Ok(BookSummary {
                        id: row.get(0)?,
                        title: row.get(1)?,
                        position: count_u32(row, 2)?,
                        created_at: row.get(3)?,
                        updated_at: row.get(4)?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;

        let documents = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT id, book_id, parent_id, kind, title, position, word_count, updated_at
                 FROM documents
                 WHERE project_id = ?1 AND status = 'active'
                 ORDER BY position ASC, title ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| {
                    Ok(DocumentSummary {
                        id: row.get(0)?,
                        book_id: row.get(1)?,
                        parent_id: row.get(2)?,
                        kind: row.get(3)?,
                        title: row.get(4)?,
                        position: count_u32(row, 5)?,
                        word_count: count_u32(row, 6)?,
                        updated_at: row.get(7)?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;

        Ok(WorkspaceSnapshot {
            project,
            books,
            documents,
            archived_documents: self.archived_documents()?,
        })
    }

    pub fn create_book(&self, input: CreateBookInput) -> CoreResult<BookSummary> {
        let title = validate_document_title(&input.title)?;
        let id = BookId::new().to_string();
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();

        let position = self.database.with_writer(|connection| {
            let position: i64 = connection.query_row(
                "SELECT COALESCE(MAX(position), -1) + 1 FROM books WHERE project_id = ?1;",
                params![project_id],
                |row| row.get(0),
            )?;
            connection.execute(
                "INSERT INTO books (id, project_id, title, position, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?5);",
                params![id, project_id, title, position, now],
            )?;
            Ok(u32::try_from(position).unwrap_or(u32::MAX))
        })?;

        let _ = self.record_audit(
            "book.created",
            Some("book"),
            Some(&id),
            serde_json::json!({ "title": title }),
        );

        Ok(BookSummary {
            id,
            title,
            position,
            created_at: now.clone(),
            updated_at: now,
        })
    }

    pub fn create_document(&self, input: CreateDocumentInput) -> CoreResult<DocumentSummary> {
        let title = validate_document_title(&input.title)?;
        let kind = validate_document_kind(&input.kind)?;
        let id = DocumentId::new().to_string();
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let book_id = input.book_id.clone();
        let parent_id = input.parent_id.clone();

        let (position, parent_id) = self.database.with_writer(|connection| {
            let book_exists: i64 = connection.query_row(
                "SELECT COUNT(*) FROM books WHERE id = ?1 AND project_id = ?2;",
                params![book_id, project_id],
                |row| row.get(0),
            )?;
            if book_exists == 0 {
                return Err(CoreError::Validation(
                    "That book no longer exists in this project.".to_string(),
                ));
            }

            if let Some(parent) = &parent_id {
                let parent_kind: Option<String> = connection
                    .query_row(
                        "SELECT kind FROM documents
                         WHERE id = ?1 AND book_id = ?2 AND project_id = ?3 AND status = 'active';",
                        params![parent, book_id, project_id],
                        |row| row.get(0),
                    )
                    .optional()?;
                match parent_kind.as_deref() {
                    Some("chapter") => {}
                    Some(other) => {
                        return Err(CoreError::Validation(format!(
                            "A {other} cannot contain scenes. Choose a chapter instead."
                        )));
                    }
                    None => {
                        return Err(CoreError::Validation(
                            "The parent chapter no longer exists.".to_string(),
                        ));
                    }
                }
            } else if kind == "scene" {
                return Err(CoreError::Validation(
                    "Scenes must belong to a chapter.".to_string(),
                ));
            }

            let position: i64 = connection.query_row(
                "SELECT COALESCE(MAX(position), -1) + 1 FROM documents
                 WHERE book_id = ?1 AND parent_id IS ?2 AND status = 'active';",
                params![book_id, parent_id],
                |row| row.get(0),
            )?;

            connection.execute(
                "INSERT INTO documents
                    (id, project_id, book_id, parent_id, kind, title, position, status,
                     current_revision_id, word_count, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'active', NULL, 0, ?8, ?8);",
                params![
                    id, project_id, book_id, parent_id, kind, title, position, now
                ],
            )?;

            Ok((u32::try_from(position).unwrap_or(u32::MAX), parent_id))
        })?;

        let _ = self.record_audit(
            "document.created",
            Some("document"),
            Some(&id),
            serde_json::json!({ "title": title, "kind": kind, "bookId": book_id }),
        );

        Ok(DocumentSummary {
            id,
            book_id,
            parent_id,
            kind: kind.to_string(),
            title,
            position,
            word_count: 0,
            updated_at: now,
        })
    }

    pub fn rename_document(&self, input: RenameDocumentInput) -> CoreResult<DocumentSummary> {
        let title = validate_document_title(&input.title)?;
        let project_id = self.manifest.project_id.to_string();
        let document_id = input.document_id;
        let now = now_rfc3339();

        self.database.with_writer(|connection| {
            let changed = connection.execute(
                "UPDATE documents SET title = ?1, updated_at = ?2
                 WHERE id = ?3 AND project_id = ?4 AND status = 'active';",
                params![title, now, document_id, project_id],
            )?;
            if changed == 0 {
                return Err(CoreError::Validation(
                    "That document no longer exists in this project.".to_string(),
                ));
            }
            Ok(())
        })?;

        let _ = self.record_audit(
            "document.renamed",
            Some("document"),
            Some(&document_id),
            serde_json::json!({ "title": title }),
        );
        self.update_search_title(&document_id, &title);

        self.database.with_reader(|connection| {
            let row = query_document(connection, &project_id, &document_id)?;
            Ok(DocumentSummary {
                id: row.id,
                book_id: row.book_id,
                parent_id: row.parent_id,
                kind: row.kind,
                title: row.title,
                position: row.position,
                word_count: row.word_count,
                updated_at: row.updated_at,
            })
        })
    }

    pub fn load_document(&self, document_id: &str) -> CoreResult<DocumentContent> {
        let project_id = self.manifest.project_id.to_string();
        let row = self
            .database
            .with_reader(|connection| query_document(connection, &project_id, document_id))?;

        let current = self.current_revision(&row)?;
        let (mut content, mut word_count, mut revision_id, mut revision_number) = (
            empty_document(),
            0u32,
            None,
            current
                .meta
                .as_ref()
                .map_or(0, |revision| revision.revision_number),
        );

        if let Some(meta) = &current.meta {
            let envelope = read_revision(&self.paths, &meta.storage_path, &row.id)?;
            content = envelope.content;
            word_count = envelope.word_count;
            revision_id = Some(meta.id.clone());
            revision_number = meta.revision_number;
        }

        let mut recovered = false;
        let mut recovered_at = None;
        if let Some(draft) = read_draft(&self.paths, &row.id) {
            let committed_hash = current.meta.as_ref().map(|meta| meta.content_hash.as_str());
            if committed_hash != Some(draft.content_hash.as_str()) {
                content = draft.content;
                word_count = draft.word_count;
                recovered = true;
                recovered_at = Some(draft.saved_at);
            }
        }

        Ok(DocumentContent {
            document_id: row.id,
            book_id: row.book_id,
            kind: row.kind,
            title: row.title,
            content_json: serde_json::to_string(&content)?,
            revision_id,
            revision_number,
            word_count,
            recovered,
            recovered_at,
            updated_at: row.updated_at,
        })
    }

    pub fn save_draft(&self, input: SaveDraftInput) -> CoreResult<SaveDraftResult> {
        let normalized = normalize_content_json(&input.content_json)?;
        let project_id = self.manifest.project_id.to_string();
        let row = self.database.with_reader(|connection| {
            query_document(connection, &project_id, &input.document_id)
        })?;
        let current = self.current_revision(&row)?;
        let committed_hash = current.meta.as_ref().map(|meta| meta.content_hash.as_str());

        if committed_hash == Some(normalized.hash.as_str()) {
            clear_draft(&self.paths, &input.document_id)?;
            return Ok(SaveDraftResult {
                saved_at: now_rfc3339(),
                word_count: normalized.word_count,
                content_hash: normalized.hash,
                pending_recovery: false,
            });
        }

        let draft = write_draft(
            &self.paths,
            &project_id,
            &input.document_id,
            current
                .meta
                .as_ref()
                .map(|meta| meta.id.clone())
                .or(input.base_revision_id),
            normalized.value,
            normalized.hash.clone(),
            normalized.word_count,
        )?;

        Ok(SaveDraftResult {
            saved_at: draft.saved_at,
            word_count: draft.word_count,
            content_hash: normalized.hash,
            pending_recovery: true,
        })
    }

    pub fn discard_draft(&self, document_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        self.database
            .with_reader(|connection| query_document(connection, &project_id, document_id))?;
        clear_draft(&self.paths, document_id)
    }

    pub fn commit_revision(&self, input: CommitRevisionInput) -> CoreResult<RevisionSummary> {
        let reason = validate_commit_reason(&input.reason)?;
        let normalized = normalize_content_json(&input.content_json)?;
        let project_id = self.manifest.project_id.to_string();
        let row = self.database.with_reader(|connection| {
            query_document(connection, &project_id, &input.document_id)
        })?;
        let current = self.current_revision(&row)?;
        let current_id = current.meta.as_ref().map(|meta| meta.id.clone());

        if input.base_revision_id != current_id {
            return Err(CoreError::RevisionConflict {
                expected: input.base_revision_id,
                actual: current_id,
            });
        }

        if let Some(meta) = &current.meta
            && meta.content_hash == normalized.hash
        {
            clear_draft(&self.paths, &row.id)?;
            return Ok(revision_summary(meta, &row.id, true));
        }

        let revision_id = RevisionId::new().to_string();
        let revision_number = current
            .meta
            .as_ref()
            .map_or(1, |meta| meta.revision_number.saturating_add(1));
        let created_at = now_rfc3339();

        let envelope = RevisionEnvelope {
            format: REVISION_FORMAT.to_string(),
            schema_version: EDITOR_SCHEMA_VERSION,
            project_id: project_id.clone(),
            document_id: row.id.clone(),
            revision_id: revision_id.clone(),
            revision_number,
            base_revision_id: current_id.clone(),
            content_hash: normalized.hash.clone(),
            word_count: normalized.word_count,
            reason: reason.to_string(),
            created_at: created_at.clone(),
            content: normalized.value,
        };
        let storage_path = write_revision(&self.paths, &envelope)?;

        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            transaction.execute(
                "INSERT INTO revisions
                    (id, project_id, document_id, parent_revision_id, revision_number,
                     storage_path, content_hash, word_count, reason, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10);",
                params![
                    revision_id,
                    project_id,
                    row.id,
                    current_id,
                    revision_number,
                    storage_path,
                    normalized.hash,
                    normalized.word_count,
                    reason,
                    created_at,
                ],
            )?;
            transaction.execute(
                "UPDATE documents
                 SET current_revision_id = ?1, word_count = ?2, updated_at = ?3
                 WHERE id = ?4;",
                params![revision_id, normalized.word_count, created_at, row.id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;

        if let Err(error) = clear_draft(&self.paths, &row.id) {
            tracing::warn!(
                ?error,
                "revision committed but recovery draft could not be removed"
            );
        }
        let _ = self.record_audit(
            "revision.committed",
            Some("document"),
            Some(&row.id),
            serde_json::json!({
                "revisionId": revision_id,
                "revisionNumber": revision_number,
                "wordCount": normalized.word_count,
                "reason": reason,
            }),
        );
        if let Err(error) = self.index_document(&row.id) {
            tracing::warn!(?error, "revision committed but search indexing failed");
        }

        Ok(RevisionSummary {
            id: revision_id,
            document_id: row.id,
            revision_number,
            word_count: normalized.word_count,
            reason: reason.to_string(),
            content_hash: normalized.hash,
            created_at,
            is_current: true,
        })
    }

    pub fn list_revisions(&self, document_id: &str) -> CoreResult<Vec<RevisionSummary>> {
        let project_id = self.manifest.project_id.to_string();
        let row = self
            .database
            .with_reader(|connection| query_document(connection, &project_id, document_id))?;
        let current_id = row.current_revision_id.clone();

        self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT id, document_id, revision_number, storage_path, content_hash,
                        word_count, reason, created_at
                 FROM revisions WHERE project_id = ?1 AND document_id = ?2
                 ORDER BY revision_number DESC;",
            )?;
            let rows = statement
                .query_map(params![project_id, document_id], revision_row)?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows
                .iter()
                .map(|meta| {
                    revision_summary(meta, document_id, Some(&meta.id) == current_id.as_ref())
                })
                .collect())
        })
    }

    pub fn get_revision_content(&self, revision_id: &str) -> CoreResult<RevisionContent> {
        let project_id = self.manifest.project_id.to_string();
        let meta = self.database.with_reader(|connection| {
            let meta = connection
                .query_row(
                    "SELECT id, document_id, revision_number, storage_path, content_hash,
                            word_count, reason, created_at
                     FROM revisions WHERE id = ?1 AND project_id = ?2;",
                    params![revision_id, project_id],
                    revision_row,
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation("That revision no longer exists.".to_string())
                })?;
            Ok(meta)
        })?;
        let envelope = read_revision(&self.paths, &meta.storage_path, &meta.document_id)?;
        Ok(RevisionContent {
            id: meta.id,
            document_id: meta.document_id,
            revision_number: meta.revision_number,
            word_count: meta.word_count,
            reason: meta.reason,
            created_at: meta.created_at,
            content_json: serde_json::to_string(&envelope.content)?,
        })
    }

    pub fn create_snapshot(&self, input: CreateSnapshotInput) -> CoreResult<SnapshotSummary> {
        let name = input.name.trim();
        if name.is_empty() {
            return Err(CoreError::Validation(
                "Give this snapshot a name before saving it.".to_string(),
            ));
        }
        if name.chars().count() > 120 {
            return Err(CoreError::Validation(
                "Snapshot names must be 120 characters or fewer.".to_string(),
            ));
        }
        if name.chars().any(char::is_control) {
            return Err(CoreError::Validation(
                "Snapshot names cannot contain control characters.".to_string(),
            ));
        }

        let project_id = self.manifest.project_id.to_string();
        let row = self.database.with_reader(|connection| {
            query_document(connection, &project_id, &input.document_id)
        })?;
        let revision_id = input
            .revision_id
            .or(row.current_revision_id.clone())
            .ok_or_else(|| {
                CoreError::Validation(
                    "Save a revision of this document before creating a snapshot.".to_string(),
                )
            })?;

        let snapshot_id = SnapshotId::new().to_string();
        let now = now_rfc3339();

        self.database.with_writer(|connection| {
            let meta = connection
                .query_row(
                    "SELECT id, document_id, revision_number, storage_path, content_hash,
                            word_count, reason, created_at
                     FROM revisions
                     WHERE id = ?1 AND document_id = ?2 AND project_id = ?3;",
                    params![revision_id, row.id, project_id],
                    revision_row,
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That revision no longer exists in this document.".to_string(),
                    )
                })?;
            connection.execute(
                "INSERT INTO snapshots
                    (id, project_id, document_id, revision_id, name, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6);",
                params![snapshot_id, project_id, row.id, revision_id, name, now],
            )?;
            Ok(SnapshotSummary {
                id: snapshot_id,
                document_id: meta.document_id,
                name: name.to_string(),
                revision_id: meta.id,
                revision_number: meta.revision_number,
                word_count: meta.word_count,
                created_at: now,
            })
        })
    }

    pub fn list_snapshots(&self, document_id: &str) -> CoreResult<Vec<SnapshotSummary>> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            query_document(connection, &project_id, document_id)?;
            let mut statement = connection.prepare(
                "SELECT s.id, s.document_id, s.name, s.revision_id,
                        r.revision_number, r.word_count, s.created_at
                 FROM snapshots s
                 JOIN revisions r ON r.id = s.revision_id
                 WHERE s.project_id = ?1 AND s.document_id = ?2
                 ORDER BY s.created_at DESC;",
            )?;
            let rows = statement
                .query_map(params![project_id, document_id], |row| {
                    Ok(SnapshotSummary {
                        id: row.get(0)?,
                        document_id: row.get(1)?,
                        name: row.get(2)?,
                        revision_id: row.get(3)?,
                        revision_number: count_u32(row, 4)?,
                        word_count: count_u32(row, 5)?,
                        created_at: row.get(6)?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    pub fn restore_snapshot(&self, snapshot_id: &str) -> CoreResult<DocumentContent> {
        let project_id = self.manifest.project_id.to_string();
        let snapshot = self.database.with_reader(|connection| {
            let snapshot = connection
                .query_row(
                    "SELECT s.document_id, s.name, r.id, r.storage_path
                     FROM snapshots s
                     JOIN revisions r ON r.id = s.revision_id
                     WHERE s.id = ?1 AND s.project_id = ?2;",
                    params![snapshot_id, project_id],
                    |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, String>(2)?,
                            row.get::<_, String>(3)?,
                        ))
                    },
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation("That snapshot no longer exists.".to_string())
                })?;
            let document = query_document(connection, &project_id, &snapshot.0)?;
            Ok((snapshot, document.current_revision_id))
        })?;

        let (snapshot, current_revision_id) = snapshot;
        let envelope = read_revision(&self.paths, &snapshot.3, &snapshot.0)?;
        let content_json = serde_json::to_string(&envelope.content)?;
        let committed = self.commit_revision(CommitRevisionInput {
            document_id: snapshot.0.clone(),
            content_json,
            base_revision_id: current_revision_id,
            reason: "restore".to_string(),
        })?;

        let _ = self.record_audit(
            "snapshot.restored",
            Some("document"),
            Some(&snapshot.0),
            serde_json::json!({
                "snapshotId": snapshot_id,
                "snapshotName": snapshot.1,
                "restoredRevisionId": committed.id,
            }),
        );

        self.load_document(&snapshot.0)
    }

    pub fn recovery_draft_count(&self) -> CoreResult<usize> {
        let entries = match std::fs::read_dir(&self.paths.recovery) {
            Ok(entries) => entries,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(0),
            Err(error) => return Err(CoreError::Io(error)),
        };
        let mut count = 0;
        for entry in entries {
            let entry = entry?;
            let name = entry.file_name();
            let name = name.to_string_lossy();
            if name.ends_with(".json") && !name.contains(".corrupt-") {
                count += 1;
            }
        }
        Ok(count)
    }

    fn current_revision(&self, row: &DocumentRow) -> CoreResult<CurrentRevision> {
        let Some(revision_id) = &row.current_revision_id else {
            return Ok(CurrentRevision { meta: None });
        };
        let project_id = self.manifest.project_id.to_string();
        let meta = self.database.with_reader(|connection| {
            let meta = connection
                .query_row(
                    "SELECT id, document_id, revision_number, storage_path, content_hash,
                            word_count, reason, created_at
                     FROM revisions
                     WHERE id = ?1 AND document_id = ?2 AND project_id = ?3;",
                    params![revision_id, row.id, project_id],
                    revision_row,
                )
                .optional()?;
            match meta {
                Some(meta) => Ok(meta),
                None => Err(CoreError::InvalidProject(
                    "document points to a missing revision".to_string(),
                )),
            }
        })?;
        Ok(CurrentRevision { meta: Some(meta) })
    }
}

fn query_document(
    connection: &rusqlite::Connection,
    project_id: &str,
    document_id: &str,
) -> CoreResult<DocumentRow> {
    connection
        .query_row(
            "SELECT id, book_id, parent_id, kind, title, position, word_count,
                    current_revision_id, updated_at
             FROM documents
             WHERE id = ?1 AND project_id = ?2 AND status = 'active';",
            params![document_id, project_id],
            |row| {
                Ok(DocumentRow {
                    id: row.get(0)?,
                    book_id: row.get(1)?,
                    parent_id: row.get(2)?,
                    kind: row.get(3)?,
                    title: row.get(4)?,
                    position: count_u32(row, 5)?,
                    word_count: count_u32(row, 6)?,
                    current_revision_id: row.get(7)?,
                    updated_at: row.get(8)?,
                })
            },
        )
        .optional()?
        .ok_or_else(|| CoreError::Validation("That document no longer exists.".to_string()))
}

fn revision_row(row: &Row<'_>) -> rusqlite::Result<RevisionRow> {
    Ok(RevisionRow {
        id: row.get(0)?,
        document_id: row.get(1)?,
        revision_number: count_u32(row, 2)?,
        storage_path: row.get(3)?,
        content_hash: row.get(4)?,
        word_count: count_u32(row, 5)?,
        reason: row.get(6)?,
        created_at: row.get(7)?,
    })
}

fn revision_summary(meta: &RevisionRow, document_id: &str, is_current: bool) -> RevisionSummary {
    RevisionSummary {
        id: meta.id.clone(),
        document_id: document_id.to_string(),
        revision_number: meta.revision_number,
        word_count: meta.word_count,
        reason: meta.reason.clone(),
        content_hash: meta.content_hash.clone(),
        created_at: meta.created_at.clone(),
        is_current,
    }
}

fn count_u32(row: &Row<'_>, index: usize) -> rusqlite::Result<u32> {
    let value: i64 = row.get(index)?;
    Ok(u32::try_from(value).unwrap_or(u32::MAX))
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use crate::application::ProjectService;
    use crate::application::project_service::ProjectSession;
    use crate::domain::manuscript::{count_words, empty_document};
    use crate::dto::{
        CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateProjectInput,
        CreateSnapshotInput, SaveDraftInput,
    };

    fn setup(directory: &Path) -> (ProjectService, String) {
        let service =
            ProjectService::new(directory.join("app-data"), "0.1.0-test").expect("service");
        service
            .create_project(CreateProjectInput {
                parent_directory: directory.display().to_string(),
                name: "Manuscript Tests".to_string(),
            })
            .expect("create project");
        let book = service
            .with_session(|session| {
                session.create_book(CreateBookInput {
                    title: "Book One".to_string(),
                })
            })
            .expect("create book");
        let document = service
            .with_session(|session| {
                session.create_document(CreateDocumentInput {
                    book_id: book.id,
                    parent_id: None,
                    kind: "chapter".to_string(),
                    title: "Chapter One".to_string(),
                })
            })
            .expect("create document");
        (service, document.id)
    }

    fn content(text: &str) -> String {
        serde_json::json!({
            "type": "doc",
            "content": [{ "type": "paragraph", "content": [
                { "type": "text", "text": text }
            ]}]
        })
        .to_string()
    }

    fn with_project<T>(
        service: &ProjectService,
        operation: impl FnOnce(&ProjectSession) -> crate::CoreResult<T>,
    ) -> T {
        service.with_session(operation).expect("project session")
    }

    #[test]
    fn empty_document_loads_without_a_revision() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, document_id) = setup(dir.path());
        let content = with_project(&service, |session| session.load_document(&document_id));
        assert!(!content.recovered);
        assert_eq!(content.revision_number, 0);
        assert_eq!(content.word_count, 0);
        let parsed: serde_json::Value = serde_json::from_str(&content.content_json).expect("json");
        assert_eq!(parsed, empty_document());
    }

    #[test]
    fn drafts_are_recovered_and_commits_are_append_only() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, document_id) = setup(dir.path());

        let draft = with_project(&service, |session| {
            session.save_draft(SaveDraftInput {
                document_id: document_id.clone(),
                content_json: content("The first light."),
                base_revision_id: None,
            })
        });
        assert!(draft.pending_recovery);
        assert_eq!(draft.word_count, 3);

        let recovered = with_project(&service, |session| session.load_document(&document_id));
        assert!(recovered.recovered);
        assert!(recovered.recovered_at.is_some());

        let first = with_project(&service, |session| {
            session.commit_revision(CommitRevisionInput {
                document_id: document_id.clone(),
                content_json: content("The first light."),
                base_revision_id: None,
                reason: "manual".to_string(),
            })
        });
        assert_eq!(first.revision_number, 1);
        assert_eq!(first.word_count, 3);

        let second = with_project(&service, |session| {
            session.commit_revision(CommitRevisionInput {
                document_id: document_id.clone(),
                content_json: content("The first light broke."),
                base_revision_id: Some(first.id.clone()),
                reason: "manual".to_string(),
            })
        });
        assert_eq!(second.revision_number, 2);

        let revisions = with_project(&service, |session| session.list_revisions(&document_id));
        assert_eq!(revisions.len(), 2);
        assert_eq!(revisions[0].id, second.id);
        assert!(revisions[0].is_current);

        let content = with_project(&service, |session| session.load_document(&document_id));
        assert!(!content.recovered);
        assert_eq!(content.word_count, 4);

        let snapshot = with_project(&service, |session| {
            session.create_snapshot(CreateSnapshotInput {
                document_id: document_id.clone(),
                name: "First light".to_string(),
                revision_id: Some(first.id.clone()),
            })
        });
        assert_eq!(snapshot.revision_number, 1);

        let restored = with_project(&service, |session| session.restore_snapshot(&snapshot.id));
        assert_eq!(restored.word_count, 3);
        let revisions = with_project(&service, |session| session.list_revisions(&document_id));
        assert_eq!(revisions.len(), 3);
        assert_eq!(revisions[0].reason, "restore");
    }

    #[test]
    fn rejects_stale_base_revisions() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, document_id) = setup(dir.path());
        let first = with_project(&service, |session| {
            session.commit_revision(CommitRevisionInput {
                document_id: document_id.clone(),
                content_json: content("One."),
                base_revision_id: None,
                reason: "manual".to_string(),
            })
        });
        let error = service
            .with_session(|session| {
                session.commit_revision(CommitRevisionInput {
                    document_id: document_id.clone(),
                    content_json: content("Two."),
                    base_revision_id: Some("stale-revision".to_string()),
                    reason: "manual".to_string(),
                })
            })
            .expect_err("stale commit must fail");
        assert_eq!(error.code(), "revision_conflict");
        assert_eq!(
            with_project(&service, |session| session.list_revisions(&document_id)).len(),
            1
        );
        assert_eq!(first.revision_number, 1);
    }

    #[test]
    fn word_count_matches_editor_text() {
        let parsed: serde_json::Value =
            serde_json::from_str(&content("One two three.")).expect("parse content");
        assert_eq!(count_words(&parsed), 3);
    }
}

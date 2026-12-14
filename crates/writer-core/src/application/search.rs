use rusqlite::{OptionalExtension, params};

use crate::application::project_service::ProjectSession;
use crate::domain::document_formats::document_blocks;
use crate::domain::error::CoreResult;
use crate::domain::project::now_rfc3339;
use crate::dto::{SearchIndexStatus, SearchInput, SearchResult};
use crate::infrastructure::revision_store::read_revision;

const DEFAULT_LIMIT: u32 = 40;
const MAX_LIMIT: u32 = 100;

impl ProjectSession {
    pub fn search(&self, input: SearchInput) -> CoreResult<Vec<SearchResult>> {
        let Some(query) = fts_query(&input.query) else {
            return Ok(Vec::new());
        };
        let project_id = self.manifest.project_id.to_string();
        let limit = input.limit.unwrap_or(DEFAULT_LIMIT).clamp(1, MAX_LIMIT);

        self.ensure_search_index()?;

        self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT s.document_id, d.title, d.book_id, b.title, s.revision_id,
                        s.block_id,
                        snippet(search_blocks, 4, '‹', '›', '…', 18) AS snippet,
                        bm25(search_blocks) AS score
                 FROM search_blocks s
                 JOIN documents d ON d.id = s.document_id
                 JOIN books b ON b.id = d.book_id
                 WHERE search_blocks MATCH ?1
                   AND d.project_id = ?2
                   AND d.status = 'active'
                   AND (?3 IS NULL OR d.book_id = ?3)
                   AND (?4 IS NULL OR d.id = ?4)
                 ORDER BY score ASC
                 LIMIT ?5;",
            )?;
            let rows = statement
                .query_map(
                    params![query, project_id, input.book_id, input.document_id, limit],
                    |row| {
                        Ok(SearchResult {
                            document_id: row.get(0)?,
                            document_title: row.get(1)?,
                            book_id: row.get(2)?,
                            book_title: row.get(3)?,
                            revision_id: row.get(4)?,
                            block_id: row.get(5)?,
                            snippet: row.get(6)?,
                            score: row.get(7)?,
                        })
                    },
                )?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    /// Rebuild the derived lexical index from committed revision files.
    pub fn rebuild_search_index(&self) -> CoreResult<SearchIndexStatus> {
        let project_id = self.manifest.project_id.to_string();
        let document_ids = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT id FROM documents
                 WHERE project_id = ?1 AND status = 'active'
                   AND current_revision_id IS NOT NULL
                 ORDER BY position ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| row.get(0))?
                .collect::<Result<Vec<String>, _>>()?;
            Ok(rows)
        })?;

        self.database.with_writer(|connection| {
            connection.execute("DELETE FROM search_blocks;", [])?;
            Ok(())
        })?;

        for document_id in document_ids {
            self.index_document(&document_id)?;
        }
        self.search_index_status()
    }

    pub fn search_index_status(&self) -> CoreResult<SearchIndexStatus> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let documents: i64 = connection.query_row(
                "SELECT COUNT(DISTINCT document_id) FROM search_blocks
                 JOIN documents ON documents.id = search_blocks.document_id
                 WHERE documents.project_id = ?1 AND documents.status = 'active';",
                params![project_id],
                |row| row.get(0),
            )?;
            let blocks: i64 = connection.query_row(
                "SELECT COUNT(*) FROM search_blocks
                 JOIN documents ON documents.id = search_blocks.document_id
                 WHERE documents.project_id = ?1 AND documents.status = 'active';",
                params![project_id],
                |row| row.get(0),
            )?;
            Ok(SearchIndexStatus {
                indexed_documents: u32::try_from(documents).unwrap_or(u32::MAX),
                indexed_blocks: u32::try_from(blocks).unwrap_or(u32::MAX),
                rebuilt_at: now_rfc3339(),
            })
        })
    }

    /// Fill the index when it is missing or points at an old revision. This is
    /// cheap for an already current project and safe because the index is
    /// derived data.
    pub fn ensure_search_index(&self) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let stale: i64 = self.database.with_reader(|connection| {
            let stale = connection.query_row(
                "SELECT COUNT(*) FROM documents d
                 WHERE d.project_id = ?1 AND d.status = 'active'
                   AND d.current_revision_id IS NOT NULL
                   AND NOT EXISTS (
                       SELECT 1 FROM search_blocks s
                       WHERE s.document_id = d.id AND s.revision_id = d.current_revision_id
                   );",
                params![project_id],
                |row| row.get(0),
            )?;
            Ok(stale)
        })?;
        if stale > 0 {
            self.rebuild_search_index()?;
        }
        Ok(())
    }

    pub(crate) fn index_document(&self, document_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let document = self.database.with_reader(|connection| {
            let document = connection
                .query_row(
                    "SELECT title, current_revision_id FROM documents
                     WHERE id = ?1 AND project_id = ?2 AND status = 'active';",
                    params![document_id, project_id],
                    |row| Ok((row.get::<_, String>(0)?, row.get::<_, Option<String>>(1)?)),
                )
                .optional()?;
            Ok(document)
        })?;

        let Some((title, Some(revision_id))) = document else {
            self.remove_documents_from_index(&[document_id.to_string()]);
            return Ok(());
        };

        let storage_path = self.database.with_reader(|connection| {
            let path: Option<String> = connection
                .query_row(
                    "SELECT storage_path FROM revisions
                     WHERE id = ?1 AND document_id = ?2 AND project_id = ?3;",
                    params![revision_id, document_id, project_id],
                    |row| row.get(0),
                )
                .optional()?;
            Ok(path)
        })?;
        let Some(storage_path) = storage_path else {
            self.remove_documents_from_index(&[document_id.to_string()]);
            return Ok(());
        };

        let envelope = read_revision(&self.paths, &storage_path, document_id)?;
        let blocks = document_blocks(&envelope.content);

        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            transaction.execute(
                "DELETE FROM search_blocks WHERE document_id = ?1;",
                params![document_id],
            )?;
            for (index, text) in blocks.iter().enumerate() {
                transaction.execute(
                    "INSERT INTO search_blocks
                        (document_id, revision_id, block_id, title, content)
                     VALUES (?1, ?2, ?3, ?4, ?5);",
                    params![
                        document_id,
                        revision_id,
                        format!("block-{index}"),
                        title,
                        text
                    ],
                )?;
            }
            transaction.commit()?;
            Ok(())
        })
    }

    pub(crate) fn remove_documents_from_index(&self, document_ids: &[String]) {
        if document_ids.is_empty() {
            return;
        }
        if let Err(error) = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            for document_id in document_ids {
                transaction.execute(
                    "DELETE FROM search_blocks WHERE document_id = ?1;",
                    params![document_id],
                )?;
            }
            transaction.commit()?;
            Ok(())
        }) {
            tracing::warn!(?error, "could not remove documents from the search index");
        }
    }

    pub(crate) fn update_search_title(&self, document_id: &str, title: &str) {
        if let Err(error) = self.database.with_writer(|connection| {
            connection.execute(
                "UPDATE search_blocks SET title = ?1 WHERE document_id = ?2;",
                params![title, document_id],
            )?;
            Ok(())
        }) {
            tracing::warn!(?error, "could not update the search title");
        }
    }

    /// Count documents whose current revision is not indexed. Used by health.
    pub fn search_index_lag(&self) -> CoreResult<u32> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let stale: i64 = connection.query_row(
                "SELECT COUNT(*) FROM documents d
                 WHERE d.project_id = ?1 AND d.status = 'active'
                   AND d.current_revision_id IS NOT NULL
                   AND NOT EXISTS (
                       SELECT 1 FROM search_blocks s
                       WHERE s.document_id = d.id AND s.revision_id = d.current_revision_id
                   );",
                params![project_id],
                |row| row.get(0),
            )?;
            Ok(u32::try_from(stale).unwrap_or(u32::MAX))
        })
    }
}

fn fts_query(query: &str) -> Option<String> {
    let terms: Vec<String> = query
        .split_whitespace()
        .take(12)
        .filter_map(|raw| {
            let cleaned: String = raw
                .chars()
                .filter(|character| character.is_alphanumeric())
                .collect();
            if cleaned.is_empty() {
                None
            } else {
                Some(format!("\"{cleaned}\"*"))
            }
        })
        .collect();
    if terms.is_empty() {
        None
    } else {
        Some(terms.join(" AND "))
    }
}

#[cfg(test)]
mod tests {
    use std::path::Path;
    use std::time::Instant;

    use crate::application::ProjectService;
    use crate::domain::manuscript::empty_document;
    use crate::dto::{
        CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateProjectInput, SearchInput,
    };

    fn setup(directory: &Path) -> (ProjectService, String, String) {
        let service =
            ProjectService::new(directory.join("app-data"), "0.1.0-test").expect("service");
        service
            .create_project(CreateProjectInput {
                parent_directory: directory.display().to_string(),
                name: "Search Tests".to_string(),
            })
            .expect("create project");
        let book = service
            .with_session(|session| {
                session.create_book(CreateBookInput {
                    title: "Book One".to_string(),
                })
            })
            .expect("book");
        let first = service
            .with_session(|session| {
                session.create_document(CreateDocumentInput {
                    book_id: book.id.clone(),
                    parent_id: None,
                    kind: "chapter".to_string(),
                    title: "The Salt Road".to_string(),
                })
            })
            .expect("first document");
        let second = service
            .with_session(|session| {
                session.create_document(CreateDocumentInput {
                    book_id: book.id,
                    parent_id: None,
                    kind: "chapter".to_string(),
                    title: "A Map of Small Lies".to_string(),
                })
            })
            .expect("second document");
        (service, first.id, second.id)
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

    fn commit(service: &ProjectService, document_id: &str, text: &str) {
        service
            .with_session(|session| {
                let loaded = session.load_document(document_id)?;
                session.commit_revision(CommitRevisionInput {
                    document_id: document_id.to_string(),
                    content_json: content(text),
                    base_revision_id: loaded.revision_id,
                    reason: "manual".to_string(),
                })
            })
            .expect("commit");
    }

    #[test]
    fn finds_committed_text_and_ignores_drafts() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, first, _) = setup(dir.path());
        commit(&service, &first, "The lighthouse keeper was waiting.");

        service
            .with_session(|session| {
                session.save_draft(crate::dto::SaveDraftInput {
                    document_id: first.clone(),
                    content_json: content("A secret draft about a ferryman."),
                    base_revision_id: None,
                })
            })
            .expect("draft");

        let results = service
            .with_session(|session| {
                session.search(SearchInput {
                    query: "lighthouse".to_string(),
                    book_id: None,
                    document_id: None,
                    limit: None,
                })
            })
            .expect("search");
        assert_eq!(results.len(), 1);
        assert_eq!(results[0].document_id, first);
        assert!(results[0].snippet.contains("lighthouse"));

        let draft_results = service
            .with_session(|session| {
                session.search(SearchInput {
                    query: "ferryman".to_string(),
                    book_id: None,
                    document_id: None,
                    limit: None,
                })
            })
            .expect("draft search");
        assert!(draft_results.is_empty());
    }

    #[test]
    fn rebuild_recovers_a_lost_index_and_survives_archive() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, first, second) = setup(dir.path());
        commit(&service, &first, "The tide went out at dawn.");
        commit(&service, &second, "Every map was wrong.");

        service
            .with_session(|session| {
                session.database.with_writer(|connection| {
                    connection.execute("DELETE FROM search_blocks;", [])?;
                    Ok(())
                })
            })
            .expect("drop index");

        let results = service
            .with_session(|session| {
                session.search(SearchInput {
                    query: "dawn".to_string(),
                    book_id: None,
                    document_id: None,
                    limit: None,
                })
            })
            .expect("search after rebuild");
        assert_eq!(results.len(), 1);

        service
            .with_session(|session| session.archive_document(&first))
            .expect("archive");
        let archived = service
            .with_session(|session| {
                session.search(SearchInput {
                    query: "dawn".to_string(),
                    book_id: None,
                    document_id: None,
                    limit: None,
                })
            })
            .expect("search archived");
        assert!(archived.is_empty());

        service
            .with_session(|session| session.restore_document(&first))
            .expect("restore");
        let restored = service
            .with_session(|session| {
                session.search(SearchInput {
                    query: "dawn".to_string(),
                    book_id: None,
                    document_id: None,
                    limit: None,
                })
            })
            .expect("search restored");
        assert_eq!(restored.len(), 1);
    }

    #[test]
    fn filters_by_document() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, first, second) = setup(dir.path());
        commit(&service, &first, "The harbour was wider.");
        commit(&service, &second, "The harbour was closer.");

        let results = service
            .with_session(|session| {
                session.search(SearchInput {
                    query: "harbour".to_string(),
                    book_id: None,
                    document_id: Some(second.clone()),
                    limit: None,
                })
            })
            .expect("search");
        assert_eq!(results.len(), 1);
        assert_eq!(results[0].document_id, second);
    }

    #[test]
    fn empty_document_is_still_valid() {
        assert_eq!(empty_document()["type"], "doc");
    }

    fn long_content(chapter: usize) -> String {
        let paragraphs: Vec<serde_json::Value> = (0..50)
            .map(|paragraph| {
                let text = if chapter == 12 && paragraph == 25 {
                    "The needleword waited in the middle of the long manuscript.".to_string()
                } else {
                    "the harbour tide salt ".repeat(25)
                };
                serde_json::json!({
                    "type": "paragraph",
                    "content": [{ "type": "text", "text": text }]
                })
            })
            .collect();
        serde_json::json!({ "type": "doc", "content": paragraphs }).to_string()
    }

    #[test]
    #[ignore = "manual 130k-word FTS5 latency baseline"]
    fn searches_130k_words_within_budget() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, _, _) = setup(dir.path());
        let book = service
            .with_session(|session| {
                session.create_book(CreateBookInput {
                    title: "Large Book".to_string(),
                })
            })
            .expect("book");

        for chapter in 0..26 {
            let document = service
                .with_session(|session| {
                    session.create_document(CreateDocumentInput {
                        book_id: book.id.clone(),
                        parent_id: None,
                        kind: "chapter".to_string(),
                        title: format!("Chapter {}", chapter + 1),
                    })
                })
                .expect("document");
            service
                .with_session(|session| {
                    session.commit_revision(CommitRevisionInput {
                        document_id: document.id,
                        content_json: long_content(chapter),
                        base_revision_id: None,
                        reason: "import".to_string(),
                    })
                })
                .expect("commit");
        }

        let indexed = service
            .with_session(|session| {
                let started = Instant::now();
                let status = session.rebuild_search_index()?;
                Ok((status, started.elapsed()))
            })
            .expect("rebuild");

        let mut samples = Vec::new();
        for _ in 0..20 {
            let started = Instant::now();
            let results = service
                .with_session(|session| {
                    session.search(SearchInput {
                        query: "needleword".to_string(),
                        book_id: None,
                        document_id: None,
                        limit: None,
                    })
                })
                .expect("search");
            assert_eq!(results.len(), 1);
            samples.push(started.elapsed().as_secs_f64() * 1000.0);
        }
        samples.sort_by(|left, right| left.total_cmp(right));
        let median = samples[samples.len() / 2];
        println!(
            "130k FTS5: {} documents / {} blocks, rebuild {:.1} ms, query median {:.1} ms, worst {:.1} ms",
            indexed.0.indexed_documents,
            indexed.0.indexed_blocks,
            indexed.1.as_secs_f64() * 1000.0,
            median,
            samples.last().copied().unwrap_or_default()
        );
        assert!(median < 250.0, "median query latency was {median:.1} ms");
    }
}

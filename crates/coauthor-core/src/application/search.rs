//! Source-grounded lexical search over committed manuscript revisions.
//!
//! FTS5 stores the derived block index, but exact matching is computed in Rust
//! from raw block text. The tokenizer cannot express literal mid-token
//! substrings or arbitrary punctuation, so query filters narrow indexed rows
//! and the domain matcher decides matches and scalar offsets.

use std::collections::HashSet;

use rusqlite::{OptionalExtension, Row, params};

use crate::application::project_service::ProjectSession;
use crate::domain::error::CoreResult;
use crate::domain::project::now_rfc3339;
use crate::domain::search::{
    SearchLinkedRecord, SearchOptions, block_search_surface, build_block_match, locate_search_hits,
    parse_search_terms, searchable_blocks, validate_search_query,
};
use crate::dto::{
    SearchGroup, SearchHighlight, SearchIndexStatus, SearchInput, SearchResponse, SearchResultItem,
    SearchResultKind,
};
use crate::infrastructure::revision_store::read_revision;

const DEFAULT_LIMIT: u32 = 50;
const MAX_LIMIT: u32 = 100;

const STALE_INDEX_SQL: &str = "
SELECT COUNT(*) FROM documents d
WHERE d.project_id = ?1
  AND d.status = 'active'
  AND (
    (
      d.current_revision_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM search_indexed_revisions si
        WHERE si.document_id = d.id AND si.revision_id = d.current_revision_id
      )
    )
    OR EXISTS (
      SELECT 1 FROM revisions r
      WHERE r.document_id = d.id
        AND NOT EXISTS (
          SELECT 1 FROM search_indexed_revisions si
          WHERE si.document_id = d.id AND si.revision_id = r.id
        )
    )
    OR EXISTS (
      SELECT 1 FROM search_indexed_revisions si
      JOIN revisions r ON r.id = si.revision_id AND r.document_id = d.id
      WHERE si.document_id = d.id
        AND si.block_count <> (
          SELECT COUNT(*) FROM search_blocks sb
          WHERE sb.document_id = d.id AND sb.revision_id = si.revision_id
        )
    )
  );
";

const CANDIDATE_SQL: &str = "
SELECT s.document_id, d.title, d.book_id, b.title, b.position, d.position,
       s.revision_id, r.revision_number, s.block_index, s.block_id, s.content,
       (d.current_revision_id = s.revision_id) AS is_current,
       cr.revision_number AS current_revision_number,
       EXISTS (
           SELECT 1 FROM entity_mentions em
           WHERE em.project_id = d.project_id
             AND em.document_id = s.document_id
             AND em.revision_id = s.revision_id
             AND em.block_index = s.block_index
             AND em.status <> 'rejected'
       ) AS has_mention,
       EXISTS (
           SELECT 1 FROM scenes sc
           WHERE sc.project_id = d.project_id
             AND sc.document_id = s.document_id
             AND sc.revision_id = s.revision_id
             AND sc.archived_at IS NULL
             AND s.block_index BETWEEN sc.start_block AND sc.end_block
       ) AS has_scene,
       EXISTS (
           SELECT 1 FROM event_evidence ee
           JOIN events e ON e.id = ee.event_id AND e.archived_at IS NULL
           JOIN evidence ev ON ev.id = ee.evidence_id
           WHERE ee.project_id = d.project_id
             AND ev.project_id = d.project_id
             AND ev.document_id = s.document_id
             AND ev.revision_id = s.revision_id
             AND ev.block_index = s.block_index
       ) AS has_event,
       EXISTS (
           SELECT 1 FROM fact_evidence fe
           JOIN evidence ev ON ev.id = fe.evidence_id
           WHERE fe.project_id = d.project_id
             AND ev.project_id = d.project_id
             AND ev.document_id = s.document_id
             AND ev.revision_id = s.revision_id
             AND ev.block_index = s.block_index
       ) AS has_fact
FROM search_blocks s
JOIN documents d ON d.id = s.document_id
JOIN books b ON b.id = d.book_id
JOIN revisions r ON r.id = s.revision_id AND r.document_id = d.id
LEFT JOIN revisions cr ON cr.id = d.current_revision_id
WHERE d.project_id = ?1
  AND d.status = 'active'
  AND (?2 IS NULL OR d.book_id = ?2)
  AND (?3 IS NULL OR d.id = ?3)
  AND (
    ?4 = 'all'
    OR (?4 = 'current' AND d.current_revision_id = s.revision_id)
    OR (
      ?4 = 'historical'
      AND d.current_revision_id IS NOT NULL
      AND d.current_revision_id <> s.revision_id
    )
  )
  AND (?5 = 0 OR EXISTS (
      SELECT 1 FROM entity_mentions em
      WHERE em.project_id = d.project_id
        AND em.document_id = s.document_id
        AND em.revision_id = s.revision_id
        AND em.block_index = s.block_index
        AND em.status <> 'rejected'
  ))
  AND (?6 = 0 OR EXISTS (
      SELECT 1 FROM scenes sc
      WHERE sc.project_id = d.project_id
        AND sc.document_id = s.document_id
        AND sc.revision_id = s.revision_id
        AND sc.archived_at IS NULL
        AND s.block_index BETWEEN sc.start_block AND sc.end_block
  ))
  AND (?7 = 0 OR EXISTS (
      SELECT 1 FROM event_evidence ee
      JOIN events e ON e.id = ee.event_id AND e.archived_at IS NULL
      JOIN evidence ev ON ev.id = ee.evidence_id
      WHERE ee.project_id = d.project_id
        AND ev.project_id = d.project_id
        AND ev.document_id = s.document_id
        AND ev.revision_id = s.revision_id
        AND ev.block_index = s.block_index
  ))
  AND (?8 = 0 OR EXISTS (
      SELECT 1 FROM fact_evidence fe
      JOIN evidence ev ON ev.id = fe.evidence_id
      WHERE fe.project_id = d.project_id
        AND ev.project_id = d.project_id
        AND ev.document_id = s.document_id
        AND ev.revision_id = s.revision_id
        AND ev.block_index = s.block_index
  ))
ORDER BY b.position ASC, d.position ASC, d.id ASC, r.revision_number DESC,
         s.block_index ASC, s.revision_id ASC, s.block_id ASC;
";

struct CandidateRow {
    document_id: String,
    document_title: String,
    book_id: String,
    book_title: String,
    document_position: u32,
    revision_id: String,
    revision_number: u32,
    block_index: u32,
    block_id: String,
    content: String,
    is_current: bool,
    current_revision_number: Option<u32>,
    linked_records: Vec<SearchLinkedRecord>,
}

impl ProjectSession {
    pub fn search(&self, input: SearchInput) -> CoreResult<SearchResponse> {
        let scope = input.revision_scope;
        let limit = input.limit.unwrap_or(DEFAULT_LIMIT).clamp(1, MAX_LIMIT);
        let trimmed = input.query.trim();
        if trimmed.chars().count() < 2 {
            return Ok(empty_response(trimmed.to_string(), scope, limit));
        }
        let query = validate_search_query(trimmed)?;
        let terms = parse_search_terms(&query, input.phrase)?;
        if !terms
            .iter()
            .any(|term| term.chars().any(char::is_alphanumeric))
        {
            return Ok(empty_response(query, scope, limit));
        }
        let options = SearchOptions {
            phrase: input.phrase,
            case_sensitive: input.case_sensitive,
            whole_word: input.whole_word,
        };
        let linked = &input.linked_to;
        let mention_filter = i64::from(linked.contains(&SearchLinkedRecord::Mention));
        let scene_filter = i64::from(linked.contains(&SearchLinkedRecord::Scene));
        let event_filter = i64::from(linked.contains(&SearchLinkedRecord::Event));
        let fact_filter = i64::from(linked.contains(&SearchLinkedRecord::Fact));

        self.ensure_search_index()?;
        let project_id = self.manifest.project_id.to_string();
        let book_id = input.book_id.as_deref();
        let document_id = input.document_id.as_deref();
        let scope_value = scope.as_str();

        self.database.with_reader(|connection| {
            let mut statement = connection.prepare(CANDIDATE_SQL)?;
            let mut rows = statement.query(params![
                project_id,
                book_id,
                document_id,
                scope_value,
                mention_filter,
                scene_filter,
                event_filter,
                fact_filter,
            ])?;
            let mut total: u32 = 0;
            let mut returned: u32 = 0;
            let mut groups: Vec<SearchGroup> = Vec::new();
            while let Some(row) = rows.next()? {
                let candidate = candidate_row(row)?;
                let hits = locate_search_hits(&candidate.content, &terms, options);
                if hits.is_empty() {
                    continue;
                }
                let Some(found) = build_block_match(&candidate.content, &hits) else {
                    continue;
                };
                total = total.saturating_add(1);
                if returned >= limit {
                    continue;
                }
                let surface = block_search_surface(
                    &candidate.content,
                    found.primary.char_start,
                    found.primary.char_end,
                );
                let item = SearchResultItem {
                    kind: SearchResultKind::Manuscript,
                    id: format!(
                        "manuscript:{}:{}:{}:{}",
                        candidate.revision_id,
                        candidate.block_index,
                        found.primary.char_start,
                        found.primary.char_end
                    ),
                    record_label: None,
                    block_index: Some(candidate.block_index),
                    block_id: Some(candidate.block_id),
                    char_start: Some(found.primary.char_start),
                    char_end: Some(found.primary.char_end),
                    surface,
                    excerpt: found.excerpt,
                    excerpt_start: Some(found.excerpt_start),
                    highlights: found
                        .highlights
                        .into_iter()
                        .map(|highlight| SearchHighlight {
                            start: highlight.start,
                            end: highlight.end,
                        })
                        .collect(),
                    truncated_before: found.truncated_before,
                    truncated_after: found.truncated_after,
                    linked_records: candidate.linked_records,
                };
                let same_group = groups.last().is_some_and(|group| {
                    group.document_id == candidate.document_id
                        && group.revision_id == candidate.revision_id
                });
                if same_group {
                    if let Some(group) = groups.last_mut() {
                        group.items.push(item);
                    }
                } else {
                    groups.push(SearchGroup {
                        document_id: candidate.document_id,
                        document_title: candidate.document_title,
                        book_id: candidate.book_id,
                        book_title: candidate.book_title,
                        document_position: candidate.document_position,
                        revision_id: candidate.revision_id,
                        revision_number: candidate.revision_number,
                        is_current_revision: candidate.is_current,
                        current_revision_number: candidate.current_revision_number,
                        items: vec![item],
                    });
                }
                returned = returned.saturating_add(1);
            }
            Ok(SearchResponse {
                query,
                revision_scope: scope,
                total,
                limit,
                groups,
            })
        })
    }

    /// Rebuild the derived lexical index from committed revision files.
    pub fn rebuild_search_index(&self) -> CoreResult<SearchIndexStatus> {
        let project_id = self.manifest.project_id.to_string();
        let document_ids = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT DISTINCT d.id
                 FROM documents d
                 JOIN revisions r ON r.document_id = d.id
                 WHERE d.project_id = ?1 AND d.status = 'active'
                 ORDER BY d.position ASC, d.id ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| row.get(0))?
                .collect::<Result<Vec<String>, _>>()?;
            Ok(rows)
        })?;

        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            transaction.execute("DELETE FROM search_blocks;", [])?;
            transaction.execute("DELETE FROM search_indexed_revisions;", [])?;
            transaction.commit()?;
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
                "SELECT COUNT(DISTINCT si.document_id) FROM search_indexed_revisions si
                 JOIN documents d ON d.id = si.document_id
                 WHERE d.project_id = ?1 AND d.status = 'active';",
                params![project_id],
                |row| row.get(0),
            )?;
            let revisions: i64 = connection.query_row(
                "SELECT COUNT(*) FROM search_indexed_revisions si
                 JOIN documents d ON d.id = si.document_id
                 WHERE d.project_id = ?1 AND d.status = 'active';",
                params![project_id],
                |row| row.get(0),
            )?;
            let blocks: i64 = connection.query_row(
                "SELECT COUNT(*) FROM search_blocks s
                 JOIN documents d ON d.id = s.document_id
                 WHERE d.project_id = ?1 AND d.status = 'active';",
                params![project_id],
                |row| row.get(0),
            )?;
            Ok(SearchIndexStatus {
                indexed_documents: u32::try_from(documents).unwrap_or(u32::MAX),
                indexed_revisions: u32::try_from(revisions).unwrap_or(u32::MAX),
                indexed_blocks: u32::try_from(blocks).unwrap_or(u32::MAX),
                rebuilt_at: now_rfc3339(),
            })
        })
    }

    /// Fill the index when it is missing, damaged, or points at an old
    /// revision. The index is derived data and safe to rebuild.
    pub fn ensure_search_index(&self) -> CoreResult<()> {
        let stale = self.search_index_lag_count()?;
        if stale > 0 {
            self.rebuild_search_index()?;
        }
        Ok(())
    }

    /// Index all committed revisions for an active document incrementally. A
    /// draft is never indexed. Archived or missing documents are removed from
    /// the index.
    pub(crate) fn index_document(&self, document_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let document = self.database.with_reader(|connection| {
            let document = connection
                .query_row(
                    "SELECT title FROM documents
                     WHERE id = ?1 AND project_id = ?2 AND status = 'active';",
                    params![document_id, project_id],
                    |row| row.get::<_, String>(0),
                )
                .optional()?;
            if document.is_none() {
                return Ok(None);
            }
            let mut statement = connection.prepare(
                "SELECT id, storage_path FROM revisions
                 WHERE document_id = ?1 AND project_id = ?2
                 ORDER BY revision_number ASC;",
            )?;
            let revisions = statement
                .query_map(params![document_id, project_id], |row| {
                    Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
                })?
                .collect::<Result<Vec<_>, _>>()?;
            let mut indexed_statement = connection.prepare(
                "SELECT revision_id FROM search_indexed_revisions WHERE document_id = ?1;",
            )?;
            let indexed = indexed_statement
                .query_map(params![document_id], |row| row.get::<_, String>(0))?
                .collect::<Result<HashSet<_>, _>>()?;
            Ok(Some((document.expect("checked"), revisions, indexed)))
        })?;

        let Some((title, revisions, indexed)) = document else {
            self.remove_documents_from_index(&[document_id.to_string()]);
            return Ok(());
        };
        if revisions.is_empty() {
            self.remove_documents_from_index(&[document_id.to_string()]);
            return Ok(());
        }

        let mut new_revisions = Vec::new();
        for (revision_id, storage_path) in &revisions {
            if indexed.contains(revision_id) {
                continue;
            }
            let envelope = read_revision(&self.paths, storage_path, document_id)?;
            let blocks = searchable_blocks(&envelope.content);
            new_revisions.push((revision_id.clone(), blocks));
        }

        let revision_ids: HashSet<String> = revisions
            .iter()
            .map(|(revision_id, _)| revision_id.clone())
            .collect();
        let now = now_rfc3339();
        let block_count = new_revisions
            .iter()
            .map(|(_, blocks)| blocks.len())
            .sum::<usize>();

        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            for old_id in indexed.difference(&revision_ids) {
                transaction.execute(
                    "DELETE FROM search_blocks WHERE document_id = ?1 AND revision_id = ?2;",
                    params![document_id, old_id],
                )?;
                transaction.execute(
                    "DELETE FROM search_indexed_revisions WHERE revision_id = ?1;",
                    params![old_id],
                )?;
            }
            for (revision_id, blocks) in &new_revisions {
                transaction.execute(
                    "DELETE FROM search_blocks WHERE document_id = ?1 AND revision_id = ?2;",
                    params![document_id, revision_id],
                )?;
                for block in blocks {
                    transaction.execute(
                        "INSERT INTO search_blocks
                            (document_id, revision_id, block_index, block_id, title, content)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6);",
                        params![
                            document_id,
                            revision_id,
                            block.index,
                            format!("block-{}", block.index),
                            title,
                            block.text
                        ],
                    )?;
                }
                transaction.execute(
                    "INSERT INTO search_indexed_revisions
                        (document_id, revision_id, block_count, indexed_at)
                     VALUES (?1, ?2, ?3, ?4);",
                    params![document_id, revision_id, blocks.len() as i64, now],
                )?;
            }
            transaction.execute(
                "UPDATE search_blocks SET title = ?1 WHERE document_id = ?2;",
                params![title, document_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        tracing::trace!(
            document_id,
            new_revisions = new_revisions.len(),
            block_count,
            "updated search index for document"
        );
        Ok(())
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
                transaction.execute(
                    "DELETE FROM search_indexed_revisions WHERE document_id = ?1;",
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

    /// Count active documents whose committed revisions are missing from the
    /// index or whose indexed block count disagrees with the derived rows.
    pub fn search_index_lag(&self) -> CoreResult<u32> {
        self.search_index_lag_count()
    }

    fn search_index_lag_count(&self) -> CoreResult<u32> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let stale: i64 =
                connection.query_row(STALE_INDEX_SQL, params![project_id], |row| row.get(0))?;
            Ok(u32::try_from(stale).unwrap_or(u32::MAX))
        })
    }
}

fn empty_response(
    query: String,
    revision_scope: crate::domain::search::SearchRevisionScope,
    limit: u32,
) -> SearchResponse {
    SearchResponse {
        query,
        revision_scope,
        total: 0,
        limit,
        groups: Vec::new(),
    }
}

fn candidate_row(row: &Row<'_>) -> rusqlite::Result<CandidateRow> {
    let has_mention: bool = row.get(13)?;
    let has_scene: bool = row.get(14)?;
    let has_event: bool = row.get(15)?;
    let has_fact: bool = row.get(16)?;
    let mut linked_records = Vec::new();
    if has_mention {
        linked_records.push(SearchLinkedRecord::Mention);
    }
    if has_scene {
        linked_records.push(SearchLinkedRecord::Scene);
    }
    if has_event {
        linked_records.push(SearchLinkedRecord::Event);
    }
    if has_fact {
        linked_records.push(SearchLinkedRecord::Fact);
    }
    Ok(CandidateRow {
        document_id: row.get(0)?,
        document_title: row.get(1)?,
        book_id: row.get(2)?,
        book_title: row.get(3)?,
        document_position: count_u32(row, 5)?,
        revision_id: row.get(6)?,
        revision_number: count_u32(row, 7)?,
        block_index: count_u32(row, 8)?,
        block_id: row.get(9)?,
        content: row.get(10)?,
        is_current: row.get(11)?,
        current_revision_number: optional_u32(row, 12)?,
        linked_records,
    })
}

fn count_u32(row: &Row<'_>, index: usize) -> rusqlite::Result<u32> {
    let value: i64 = row.get(index)?;
    Ok(u32::try_from(value).unwrap_or(u32::MAX))
}

fn optional_u32(row: &Row<'_>, index: usize) -> rusqlite::Result<Option<u32>> {
    let value: Option<i64> = row.get(index)?;
    Ok(value.map(|value| u32::try_from(value).unwrap_or(u32::MAX)))
}

#[cfg(test)]
mod tests;

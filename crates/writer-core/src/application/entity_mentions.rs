//! Deterministic entity mention scanning and review.
//!
//! Scanning reads committed revisions before opening one write transaction.
//! The scan never changes a confirmed or rejected author decision.

use std::collections::{HashMap, HashSet};
use std::time::Instant;

use rusqlite::{Connection, OptionalExtension, Row, params};

use crate::application::project_service::ProjectSession;
use crate::domain::entity_mentions::{
    MentionCandidateMatch, MentionMatch, MentionMatchKind, MentionPattern, MentionStatus,
    excerpt_for_mention, find_mentions, raw_block_text_at,
};
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::{EventId, MentionId};
use crate::domain::narrative::{EntityKind, validate_review_note};
use crate::domain::project::now_rfc3339;
use crate::dto::{
    EntityMention, EntityMentionList, ListEntityMentionsInput, MentionCandidate, MentionCounts,
    MentionResolutionAction, ResolveEntityMentionInput, ScanEntityMentionsResult,
};
use crate::infrastructure::revision_store::read_revision;

const DEFAULT_LIMIT: u32 = 50;
const MAX_LIMIT: u32 = 100;

struct ScannedDocument {
    document_id: String,
    revision_id: String,
    blocks_scanned: u32,
    matches: Vec<ScannedMatch>,
}

struct ScannedMatch {
    block_index: u32,
    matched: MentionMatch,
    excerpt: String,
    excerpt_start: u32,
}

struct ExistingMention {
    id: String,
    block_index: u32,
    char_start: u32,
    char_end: u32,
    status: MentionStatus,
}

struct MentionRow {
    id: String,
    document_id: String,
    document_title: String,
    revision_id: String,
    revision_number: u32,
    block_index: u32,
    char_start: u32,
    char_end: u32,
    surface: String,
    excerpt: String,
    excerpt_start: u32,
    status: String,
    confirmed_entity_id: Option<String>,
    review_note: String,
    created_at: String,
    reviewed_at: Option<String>,
}

impl ProjectSession {
    pub fn scan_entity_mentions(&self) -> CoreResult<ScanEntityMentionsResult> {
        let started = Instant::now();
        let project_id = self.manifest.project_id.to_string();
        let patterns = self.active_mention_patterns()?;
        let (documents, skipped_archived_documents) = self.scan_current_revisions(&patterns)?;
        let block_count = documents
            .iter()
            .map(|document| document.blocks_scanned)
            .sum::<u32>();

        let counts = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let mut created = 0u32;
            let mut updated = 0u32;
            let mut removed = transaction.execute(
                "DELETE FROM entity_mentions
                 WHERE project_id = ?1
                   AND status IN ('unresolved', 'candidate', 'ambiguous')
                   AND revision_id NOT IN (
                     SELECT current_revision_id FROM documents
                     WHERE project_id = ?1 AND status = 'active'
                       AND current_revision_id IS NOT NULL
                   );",
                params![project_id],
            )? as u32;

            for document in &documents {
                let existing = {
                    let mut statement = transaction.prepare(
                        "SELECT id, block_index, char_start, char_end, status
                         FROM entity_mentions
                         WHERE project_id = ?1 AND document_id = ?2 AND revision_id = ?3;",
                    )?;
                    statement
                        .query_map(
                            params![project_id, document.document_id, document.revision_id],
                            |row| {
                                Ok(ExistingMention {
                                    id: row.get(0)?,
                                    block_index: count_u32(row, 1)?,
                                    char_start: count_u32(row, 2)?,
                                    char_end: count_u32(row, 3)?,
                                    status: MentionStatus::parse(&row.get::<_, String>(4)?)
                                        .map_err(|error| {
                                            rusqlite::Error::InvalidParameterName(error.to_string())
                                        })?,
                                })
                            },
                        )?
                        .collect::<Result<Vec<_>, _>>()?
                };

                let mut existing_by_anchor = HashMap::new();
                for mention in existing {
                    existing_by_anchor.insert(
                        (mention.block_index, mention.char_start, mention.char_end),
                        mention,
                    );
                }
                let mut matched_anchors = HashSet::new();
                for matched in &document.matches {
                    let anchor = (
                        matched.block_index,
                        matched.matched.char_start,
                        matched.matched.char_end,
                    );
                    matched_anchors.insert(anchor);
                    if let Some(existing) = existing_by_anchor.get(&anchor) {
                        if existing.status.is_reviewed() {
                            continue;
                        }
                        transaction.execute(
                            "UPDATE entity_mentions
                             SET surface = ?1, normalized_surface = ?2, excerpt = ?3,
                                 excerpt_start = ?4, status = ?5, updated_at = ?6
                             WHERE id = ?7;",
                            params![
                                matched.matched.surface,
                                matched.matched.normalized_surface,
                                matched.excerpt,
                                matched.excerpt_start,
                                mention_status(&matched.matched).as_str(),
                                now_rfc3339(),
                                existing.id,
                            ],
                        )?;
                        replace_candidates(
                            &transaction,
                            &project_id,
                            &existing.id,
                            &matched.matched,
                        )?;
                        updated += 1;
                    } else {
                        insert_mention(
                            &transaction,
                            &project_id,
                            &document.document_id,
                            &document.revision_id,
                            matched,
                        )?;
                        created += 1;
                    }
                }

                for ((_, _, _), existing) in existing_by_anchor {
                    if existing.status.is_reviewed() {
                        continue;
                    }
                    if !matched_anchors.contains(&(
                        existing.block_index,
                        existing.char_start,
                        existing.char_end,
                    )) {
                        transaction.execute(
                            "DELETE FROM entity_mentions WHERE id = ?1;",
                            params![existing.id],
                        )?;
                        removed += 1;
                    }
                }
            }

            let unresolved = transaction
                .query_row(
                    "SELECT COUNT(*)
                     FROM entity_mentions m
                     JOIN documents d ON d.id = m.document_id AND d.project_id = m.project_id
                     WHERE m.project_id = ?1
                       AND m.revision_id = d.current_revision_id
                       AND m.status = 'unresolved';",
                    params![project_id],
                    |row| row.get::<_, i64>(0),
                )
                .map(|value| u32::try_from(value).unwrap_or(u32::MAX))?;

            let payload = serde_json::json!({
                "documentsScanned": documents.len() as u32,
                "blocksScanned": block_count,
                "mentionsCreated": created,
                "mentionsUpdated": updated,
                "mentionsRemoved": removed,
                "mentionsUnresolved": unresolved,
                "skippedArchivedDocuments": skipped_archived_documents,
            });
            transaction.execute(
                "INSERT INTO audit_events
                    (id, project_id, event_type, entity_type, entity_id, payload_json, created_at)
                 VALUES (?1, ?2, 'entity_mention.scan_completed', 'entity_mention', NULL, ?3, ?4);",
                params![
                    EventId::new().to_string(),
                    project_id,
                    serde_json::to_string(&payload)?,
                    now_rfc3339(),
                ],
            )?;
            transaction.commit()?;
            Ok((created, updated, removed, unresolved))
        })?;

        let scan_time_ms = u32::try_from(started.elapsed().as_millis()).unwrap_or(u32::MAX);
        Ok(ScanEntityMentionsResult {
            documents_scanned: documents.len() as u32,
            blocks_scanned: block_count,
            mentions_created: counts.0,
            mentions_updated: counts.1,
            mentions_removed: counts.2,
            mentions_unresolved: counts.3,
            skipped_archived_documents,
            scan_time_ms,
        })
    }

    pub fn list_entity_mentions(
        &self,
        input: ListEntityMentionsInput,
    ) -> CoreResult<EntityMentionList> {
        let project_id = self.manifest.project_id.to_string();
        let status = input.status;
        let status_text = status.map(MentionStatus::as_str);
        let document_id = input.document_id.filter(|value| !value.trim().is_empty());
        let limit = input.limit.unwrap_or(DEFAULT_LIMIT).clamp(1, MAX_LIMIT);
        let offset = input.offset.unwrap_or(0);

        self.database.with_reader(|connection| {
            let counts = read_counts(connection, &project_id, document_id.as_deref())?;
            let total: i64 = connection.query_row(
                "SELECT COUNT(*)
                 FROM entity_mentions m
                 JOIN documents d ON d.id = m.document_id AND d.project_id = m.project_id
                 WHERE m.project_id = ?1
                   AND m.revision_id = d.current_revision_id
                   AND d.status = 'active'
                   AND (?2 IS NULL OR m.status = ?2)
                   AND (?3 IS NULL OR m.document_id = ?3);",
                params![project_id, status_text, document_id],
                |row| row.get(0),
            )?;
            let mut statement = connection.prepare(
                "SELECT m.id, m.document_id, d.title, m.revision_id, r.revision_number,
                        m.block_index, m.char_start, m.char_end, m.surface, m.excerpt,
                        m.excerpt_start, m.status, m.confirmed_entity_id, m.review_note,
                        m.created_at, m.reviewed_at
                 FROM entity_mentions m
                 JOIN documents d ON d.id = m.document_id AND d.project_id = m.project_id
                 JOIN revisions r ON r.id = m.revision_id AND r.project_id = m.project_id
                 WHERE m.project_id = ?1
                   AND m.revision_id = d.current_revision_id
                   AND d.status = 'active'
                   AND (?2 IS NULL OR m.status = ?2)
                   AND (?3 IS NULL OR m.document_id = ?3)
                 ORDER BY d.position, m.block_index, m.char_start, m.id
                 LIMIT ?4 OFFSET ?5;",
            )?;
            let rows = statement
                .query_map(
                    params![project_id, status_text, document_id, limit, offset],
                    read_mention_row,
                )?
                .collect::<Result<Vec<_>, _>>()?;
            let items = rows
                .into_iter()
                .map(|row| load_mention_dto(connection, &project_id, row))
                .collect::<Result<Vec<_>, _>>()?;
            Ok(EntityMentionList {
                items,
                total: u32::try_from(total).unwrap_or(u32::MAX),
                limit,
                offset,
                counts,
            })
        })
    }

    pub fn get_entity_mention(&self, mention_id: &str) -> CoreResult<EntityMention> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT m.id, m.document_id, d.title, m.revision_id, r.revision_number,
                            m.block_index, m.char_start, m.char_end, m.surface, m.excerpt,
                            m.excerpt_start, m.status, m.confirmed_entity_id, m.review_note,
                            m.created_at, m.reviewed_at
                     FROM entity_mentions m
                     JOIN documents d ON d.id = m.document_id AND d.project_id = m.project_id
                     JOIN revisions r ON r.id = m.revision_id AND r.project_id = m.project_id
                     WHERE m.id = ?1 AND m.project_id = ?2;",
                    params![mention_id, project_id],
                    read_mention_row,
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation("That mention no longer exists.".to_string())
                })?;
            load_mention_dto(connection, &project_id, row)
        })
    }

    pub fn resolve_entity_mention(
        &self,
        input: ResolveEntityMentionInput,
    ) -> CoreResult<EntityMention> {
        let project_id = self.manifest.project_id.to_string();
        let note = validate_review_note(input.note.as_deref())?;
        let action = input.action;
        let mention_id = input.mention_id;
        let entity_id = input.entity_id;

        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let previous: Option<(String, String, String)> = transaction
                .query_row(
                    "SELECT m.revision_id, m.status, d.current_revision_id
                     FROM entity_mentions m
                     JOIN documents d ON d.id = m.document_id AND d.project_id = m.project_id
                     WHERE m.id = ?1 AND m.project_id = ?2;",
                    params![mention_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )
                .optional()?;
            let Some((revision_id, previous_status, current_revision)) = previous else {
                return Err(CoreError::Validation(
                    "That mention no longer exists in this project.".to_string(),
                ));
            };
            if revision_id != current_revision {
                return Err(CoreError::Validation(
                    "That mention belongs to an older revision. Scan the project again."
                        .to_string(),
                ));
            }
            if previous_status == MentionStatus::Rejected.as_str() {
                return Err(CoreError::Validation(
                    "A rejected mention is final in this version.".to_string(),
                ));
            }
            let now = now_rfc3339();
            let new_status = match action {
                MentionResolutionAction::Confirm => {
                    let Some(entity_id) = entity_id.as_deref() else {
                        return Err(CoreError::Validation(
                            "Choose an entity before confirming.".to_string(),
                        ));
                    };
                    let candidate: i64 = transaction.query_row(
                        "SELECT COUNT(*)
                         FROM mention_candidates c
                         JOIN entities e ON e.id = c.entity_id AND e.project_id = c.project_id
                         WHERE c.mention_id = ?1 AND c.entity_id = ?2 AND c.project_id = ?3
                           AND e.status = 'active';",
                        params![mention_id, entity_id, project_id],
                        |row| row.get(0),
                    )?;
                    if candidate == 0 {
                        return Err(CoreError::Validation(
                            "That entity is not an active candidate for this mention.".to_string(),
                        ));
                    }
                    transaction.execute(
                        "UPDATE entity_mentions
                         SET status = 'confirmed', confirmed_entity_id = ?1,
                             review_note = ?2, reviewed_at = ?3, updated_at = ?3
                         WHERE id = ?4;",
                        params![entity_id, note, now, mention_id],
                    )?;
                    MentionStatus::Confirmed
                }
                MentionResolutionAction::Reject => {
                    transaction.execute(
                        "UPDATE entity_mentions
                         SET status = 'rejected', confirmed_entity_id = NULL,
                             review_note = ?1, reviewed_at = ?2, updated_at = ?2
                         WHERE id = ?3;",
                        params![note, now, mention_id],
                    )?;
                    MentionStatus::Rejected
                }
            };
            let payload = serde_json::json!({
                "previousStatus": previous_status,
                "newStatus": new_status.as_str(),
                "entityId": entity_id,
                "notePresent": !note.is_empty(),
            });
            transaction.execute(
                "INSERT INTO audit_events
                    (id, project_id, event_type, entity_type, entity_id, payload_json, created_at)
                 VALUES (?1, ?2, ?3, 'entity_mention', ?4, ?5, ?6);",
                params![
                    EventId::new().to_string(),
                    project_id,
                    format!("entity_mention.{}", new_status.as_str()),
                    mention_id,
                    serde_json::to_string(&payload)?,
                    now_rfc3339(),
                ],
            )?;
            transaction.commit()?;
            Ok(())
        })?;

        self.load_entity_mention(&project_id, &mention_id)
    }

    fn active_mention_patterns(&self) -> CoreResult<Vec<MentionPattern>> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT e.id, e.name, a.name
                 FROM entities e
                 LEFT JOIN entity_aliases a
                   ON a.entity_id = e.id AND a.project_id = e.project_id
                 WHERE e.project_id = ?1 AND e.status = 'active'
                 ORDER BY e.id, a.name;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, Option<String>>(2)?,
                    ))
                })?
                .collect::<Result<Vec<_>, _>>()?;
            let mut entities: HashMap<String, (String, Vec<String>)> = HashMap::new();
            for (entity_id, name, alias) in rows {
                let entry = entities
                    .entry(entity_id)
                    .or_insert_with(|| (name, Vec::new()));
                if let Some(alias) = alias {
                    entry.1.push(alias);
                }
            }
            let mut patterns = Vec::new();
            let mut seen = HashSet::new();
            for (entity_id, (name, aliases)) in entities {
                for (text, kind) in std::iter::once((name, MentionMatchKind::Name)).chain(
                    aliases
                        .into_iter()
                        .map(|alias| (alias, MentionMatchKind::Alias)),
                ) {
                    if !seen.insert((text.clone(), kind)) {
                        continue;
                    }
                    patterns.push(MentionPattern::new(entity_id.clone(), &text, kind)?);
                }
            }
            Ok(patterns)
        })
    }

    fn scan_current_revisions(
        &self,
        patterns: &[MentionPattern],
    ) -> CoreResult<(Vec<ScannedDocument>, u32)> {
        let project_id = self.manifest.project_id.to_string();
        let (sources, skipped) = self.database.with_reader(|connection| {
            let skipped = connection.query_row(
                "SELECT COUNT(*) FROM documents
                 WHERE project_id = ?1 AND status = 'archived';",
                params![project_id],
                |row| row.get::<_, i64>(0),
            )?;
            let mut statement = connection.prepare(
                "SELECT d.id, d.title, d.current_revision_id, r.revision_number, r.storage_path
                 FROM documents d
                 JOIN revisions r ON r.id = d.current_revision_id AND r.project_id = d.project_id
                 WHERE d.project_id = ?1 AND d.status = 'active'
                   AND d.current_revision_id IS NOT NULL
                 ORDER BY d.position, d.id;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        count_u32(row, 3)?,
                        row.get::<_, String>(4)?,
                    ))
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok((rows, u32::try_from(skipped).unwrap_or(u32::MAX)))
        })?;

        let mut documents = Vec::new();
        for (document_id, _title, revision_id, _revision_number, storage_path) in sources {
            let envelope = read_revision(&self.paths, &storage_path, &document_id)?;
            let mut matches = Vec::new();
            let mut blocks_scanned = 0u32;
            let mut block_index = 0usize;
            while let Some(text) = raw_block_text_at(&envelope.content, block_index) {
                if !text.trim().is_empty() {
                    blocks_scanned += 1;
                    for matched in find_mentions(&text, patterns) {
                        let excerpt =
                            excerpt_for_mention(&text, matched.char_start, matched.char_end)?;
                        matches.push(ScannedMatch {
                            block_index: u32::try_from(block_index).unwrap_or(u32::MAX),
                            matched,
                            excerpt: excerpt.text,
                            excerpt_start: excerpt.surface_start,
                        });
                    }
                }
                block_index += 1;
            }
            documents.push(ScannedDocument {
                document_id,
                revision_id,
                blocks_scanned,
                matches,
            });
        }
        Ok((documents, skipped))
    }

    fn load_entity_mention(&self, project_id: &str, mention_id: &str) -> CoreResult<EntityMention> {
        let project_id = project_id.to_string();
        let mention_id = mention_id.to_string();
        self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT m.id, m.document_id, d.title, m.revision_id, r.revision_number,
                            m.block_index, m.char_start, m.char_end, m.surface, m.excerpt,
                            m.excerpt_start, m.status, m.confirmed_entity_id, m.review_note,
                            m.created_at, m.reviewed_at
                     FROM entity_mentions m
                     JOIN documents d ON d.id = m.document_id AND d.project_id = m.project_id
                     JOIN revisions r ON r.id = m.revision_id AND r.project_id = m.project_id
                     WHERE m.id = ?1 AND m.project_id = ?2;",
                    params![mention_id, project_id],
                    read_mention_row,
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation("That mention no longer exists.".to_string())
                })?;
            load_mention_dto(connection, &project_id, row)
        })
    }
}

fn count_u32(row: &Row<'_>, index: usize) -> rusqlite::Result<u32> {
    let value: i64 = row.get(index)?;
    Ok(u32::try_from(value).unwrap_or(u32::MAX))
}

fn mention_status(matched: &MentionMatch) -> MentionStatus {
    match matched.candidates.len() {
        0 => MentionStatus::Unresolved,
        1 => MentionStatus::Candidate,
        _ => MentionStatus::Ambiguous,
    }
}

fn insert_mention(
    connection: &Connection,
    project_id: &str,
    document_id: &str,
    revision_id: &str,
    matched: &ScannedMatch,
) -> CoreResult<()> {
    let mention_id = MentionId::new().to_string();
    let now = now_rfc3339();
    connection.execute(
        "INSERT INTO entity_mentions
            (id, project_id, document_id, revision_id, block_index, char_start, char_end,
             surface, normalized_surface, excerpt, excerpt_start, status, confirmed_entity_id,
             review_note, created_at, updated_at, reviewed_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, NULL, '', ?13, ?13, NULL);",
        params![
            mention_id,
            project_id,
            document_id,
            revision_id,
            matched.block_index,
            matched.matched.char_start,
            matched.matched.char_end,
            matched.matched.surface,
            matched.matched.normalized_surface,
            matched.excerpt,
            matched.excerpt_start,
            mention_status(&matched.matched).as_str(),
            now,
        ],
    )?;
    replace_candidates(connection, project_id, &mention_id, &matched.matched)?;
    Ok(())
}

fn replace_candidates(
    connection: &Connection,
    project_id: &str,
    mention_id: &str,
    matched: &MentionMatch,
) -> CoreResult<()> {
    connection.execute(
        "DELETE FROM mention_candidates WHERE mention_id = ?1;",
        params![mention_id],
    )?;
    for candidate in &matched.candidates {
        insert_candidate(connection, project_id, mention_id, candidate)?;
    }
    Ok(())
}

fn insert_candidate(
    connection: &Connection,
    project_id: &str,
    mention_id: &str,
    candidate: &MentionCandidateMatch,
) -> CoreResult<()> {
    connection.execute(
        "INSERT INTO mention_candidates
            (project_id, mention_id, entity_id, match_kind, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5);",
        params![
            project_id,
            mention_id,
            candidate.entity_id,
            candidate.match_kind.as_str(),
            now_rfc3339(),
        ],
    )?;
    Ok(())
}

fn read_mention_row(row: &Row<'_>) -> rusqlite::Result<MentionRow> {
    Ok(MentionRow {
        id: row.get(0)?,
        document_id: row.get(1)?,
        document_title: row.get(2)?,
        revision_id: row.get(3)?,
        revision_number: count_u32(row, 4)?,
        block_index: count_u32(row, 5)?,
        char_start: count_u32(row, 6)?,
        char_end: count_u32(row, 7)?,
        surface: row.get(8)?,
        excerpt: row.get(9)?,
        excerpt_start: count_u32(row, 10)?,
        status: row.get(11)?,
        confirmed_entity_id: row.get(12)?,
        review_note: row.get(13)?,
        created_at: row.get(14)?,
        reviewed_at: row.get(15)?,
    })
}

fn load_mention_dto(
    connection: &Connection,
    project_id: &str,
    row: MentionRow,
) -> CoreResult<EntityMention> {
    let status = MentionStatus::parse(&row.status)?;
    let mut statement = connection.prepare(
        "SELECT c.entity_id, e.name, e.kind, e.description, c.match_kind, e.status
         FROM mention_candidates c
         JOIN entities e ON e.id = c.entity_id AND e.project_id = c.project_id
         WHERE c.mention_id = ?1 AND c.project_id = ?2
         ORDER BY e.name COLLATE NOCASE, e.id;",
    )?;
    let candidates = statement
        .query_map(params![row.id, project_id], |candidate| {
            let kind: String = candidate.get(2)?;
            let match_kind: String = candidate.get(4)?;
            let entity_status: String = candidate.get(5)?;
            Ok(MentionCandidate {
                entity_id: candidate.get(0)?,
                entity_name: candidate.get(1)?,
                entity_kind: EntityKind::parse(&kind)
                    .map_err(|error| rusqlite::Error::InvalidParameterName(error.to_string()))?,
                entity_description: candidate.get(3)?,
                match_kind: MentionMatchKind::parse(&match_kind)
                    .map_err(|error| rusqlite::Error::InvalidParameterName(error.to_string()))?,
                entity_archived: entity_status == "archived",
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(EntityMention {
        id: row.id,
        document_id: row.document_id,
        document_title: row.document_title,
        revision_id: row.revision_id,
        revision_number: row.revision_number,
        block_index: row.block_index,
        block_id: format!("block-{}", row.block_index),
        char_start: row.char_start,
        char_end: row.char_end,
        surface: row.surface,
        excerpt: row.excerpt,
        excerpt_start: row.excerpt_start,
        status,
        confirmed_entity_id: row.confirmed_entity_id,
        review_note: row.review_note,
        created_at: row.created_at,
        reviewed_at: row.reviewed_at,
        candidates,
    })
}

#[cfg(test)]
mod tests;

fn read_counts(
    connection: &Connection,
    project_id: &str,
    document_id: Option<&str>,
) -> CoreResult<MentionCounts> {
    let mut counts = MentionCounts::default();
    let mut statement = connection.prepare(
        "SELECT m.status, COUNT(*)
         FROM entity_mentions m
         JOIN documents d ON d.id = m.document_id AND d.project_id = m.project_id
         WHERE m.project_id = ?1
           AND m.revision_id = d.current_revision_id
           AND d.status = 'active'
           AND (?2 IS NULL OR m.document_id = ?2)
         GROUP BY m.status;",
    )?;
    let rows = statement.query_map(params![project_id, document_id], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
    })?;
    for row in rows {
        let (status, count) = row?;
        let count = u32::try_from(count).unwrap_or(u32::MAX);
        match MentionStatus::parse(&status)? {
            MentionStatus::Unresolved => counts.unresolved = count,
            MentionStatus::Candidate => counts.candidate = count,
            MentionStatus::Ambiguous => counts.ambiguous = count,
            MentionStatus::Confirmed => counts.confirmed = count,
            MentionStatus::Rejected => counts.rejected = count,
        }
    }
    Ok(counts)
}

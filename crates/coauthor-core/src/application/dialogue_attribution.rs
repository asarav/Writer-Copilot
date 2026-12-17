//! Deterministic dialogue attribution scanning, listing, and review.
//!
//! A scan reads every current revision before one write transaction. Confirmed
//! and rejected rows are author decisions and survive later scans.

use std::collections::{HashMap, HashSet};
use std::time::Instant;

use rusqlite::{Connection, OptionalExtension, Row, params};
use serde_json::Value;

use crate::application::project_service::ProjectSession;
use crate::domain::dialogue_attribution::{
    DialogueAttributionDraft, DialogueBasis, DialogueStatus, DialogueTagPosition,
    extract_dialogue_attributions,
};
use crate::domain::entity_mentions::{MentionMatchKind, MentionPattern};
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::{DialogueAttributionId, EventId};
use crate::domain::narrative::{EntityKind, block_label, validate_review_note};
use crate::domain::project::now_rfc3339;
use crate::dto::{
    DialogueAttribution, DialogueAttributionCounts, DialogueAttributionList,
    DialogueResolutionAction, DialogueSpeakerCandidate, ListDialogueAttributionsInput,
    ResolveDialogueAttributionInput, ScanDialogueAttributionsResult,
};
use crate::infrastructure::revision_store::read_revision;

const DEFAULT_LIMIT: u32 = 50;
const MAX_LIMIT: u32 = 100;

struct ScannedDocument {
    id: String,
    revision_id: String,
    blocks: u32,
    drafts: Vec<DialogueAttributionDraft>,
    unclosed_quotes: u32,
    long_quotes: u32,
}

struct ExistingDialogue {
    id: String,
    block_index: u32,
    quote_char_start: u32,
    quote_char_end: u32,
    status: DialogueStatus,
}

struct AttributionHeader {
    document_id: String,
    revision_id: String,
    status: DialogueStatus,
    current_revision_id: Option<String>,
}

struct AttributionRow {
    id: String,
    document_id: String,
    document_title: String,
    revision_id: String,
    revision_number: u32,
    block_index: u32,
    quote_char_start: u32,
    quote_char_end: u32,
    quote_text: String,
    excerpt: String,
    excerpt_start: u32,
    status: DialogueStatus,
    speaker_entity_id: Option<String>,
    speaker_name: Option<String>,
    addressee_entity_id: Option<String>,
    addressee_name: Option<String>,
    tag_verb: String,
    tag_position: DialogueTagPosition,
    basis: DialogueBasis,
    explanation: String,
    review_note: String,
    created_at: String,
    reviewed_at: Option<String>,
}

impl ProjectSession {
    pub fn scan_dialogue_attributions(&self) -> CoreResult<ScanDialogueAttributionsResult> {
        let started = Instant::now();
        let project_id = self.manifest.project_id.to_string();
        let patterns = self.active_character_patterns()?;
        let (documents, skipped_archived_documents) = self.scan_dialogue_revisions(&patterns)?;
        let block_count = documents
            .iter()
            .map(|document| document.blocks)
            .sum::<u32>();
        let unclosed_quotes_skipped = documents
            .iter()
            .map(|document| document.unclosed_quotes)
            .sum::<u32>();
        let long_quotes_skipped = documents
            .iter()
            .map(|document| document.long_quotes)
            .sum::<u32>();
        let now = now_rfc3339();

        let counts = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let mut created = 0u32;
            let mut updated = 0u32;
            let mut removed = transaction.execute(
                "DELETE FROM dialogue_attributions
                 WHERE project_id = ?1
                   AND status IN ('unattributed', 'candidate', 'ambiguous')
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
                        "SELECT id, block_index, quote_char_start, quote_char_end, status
                         FROM dialogue_attributions
                         WHERE project_id = ?1 AND document_id = ?2 AND revision_id = ?3;",
                    )?;
                    statement
                        .query_map(
                            params![project_id, document.id, document.revision_id],
                            |row| {
                                Ok(ExistingDialogue {
                                    id: row.get(0)?,
                                    block_index: count_u32(row, 1)?,
                                    quote_char_start: count_u32(row, 2)?,
                                    quote_char_end: count_u32(row, 3)?,
                                    status: dialogue_status(row, 4)?,
                                })
                            },
                        )?
                        .collect::<Result<Vec<_>, _>>()?
                };
                let mut existing_by_anchor = HashMap::new();
                for row in existing {
                    existing_by_anchor.insert(
                        (row.block_index, row.quote_char_start, row.quote_char_end),
                        row,
                    );
                }
                let mut matched_anchors = HashSet::new();
                for draft in &document.drafts {
                    let anchor = (
                        draft.block_index,
                        draft.quote_char_start,
                        draft.quote_char_end,
                    );
                    matched_anchors.insert(anchor);
                    if let Some(existing) = existing_by_anchor.get(&anchor) {
                        if existing.status.is_reviewed() {
                            continue;
                        }
                        transaction.execute(
                            "UPDATE dialogue_attributions
                             SET quote_text = ?1, excerpt = ?2, excerpt_start = ?3,
                                 status = ?4, addressee_entity_id = ?5, tag_verb = ?6,
                                 tag_position = ?7, basis = ?8, explanation = ?9,
                                 updated_at = ?10
                             WHERE id = ?11;",
                            params![
                                draft.quote_text,
                                draft.excerpt,
                                draft.excerpt_start,
                                draft.status.as_str(),
                                draft.addressee_entity_id,
                                draft.tag_verb,
                                draft.tag_position.as_str(),
                                draft.basis.as_str(),
                                draft.explanation,
                                now,
                                existing.id,
                            ],
                        )?;
                        replace_candidates(&transaction, &project_id, &existing.id, draft)?;
                        updated += 1;
                    } else {
                        insert_attribution(
                            &transaction,
                            &project_id,
                            &document.id,
                            &document.revision_id,
                            draft,
                            &now,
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
                        existing.quote_char_start,
                        existing.quote_char_end,
                    )) {
                        transaction.execute(
                            "DELETE FROM dialogue_attributions WHERE id = ?1;",
                            params![existing.id],
                        )?;
                        removed += 1;
                    }
                }
            }

            let payload = serde_json::json!({
                "documentsScanned": documents.len() as u32,
                "blocksScanned": block_count,
                "attributionsCreated": created,
                "attributionsUpdated": updated,
                "attributionsRemoved": removed,
                "skippedArchivedDocuments": skipped_archived_documents,
            });
            transaction.execute(
                "INSERT INTO audit_events
                    (id, project_id, event_type, entity_type, entity_id, payload_json, created_at)
                 VALUES (?1, ?2, 'dialogue_attribution.scan_completed',
                         'dialogue_attribution', NULL, ?3, ?4);",
                params![
                    EventId::new().to_string(),
                    project_id,
                    serde_json::to_string(&payload)?,
                    now,
                ],
            )?;
            transaction.commit()?;
            Ok((created, updated, removed))
        })?;

        let all_drafts: Vec<&DialogueAttributionDraft> = documents
            .iter()
            .flat_map(|document| document.drafts.iter())
            .collect();
        let unattributed = all_drafts
            .iter()
            .filter(|draft| draft.status == DialogueStatus::Unattributed)
            .count() as u32;
        let ambiguous = all_drafts
            .iter()
            .filter(|draft| draft.status == DialogueStatus::Ambiguous)
            .count() as u32;
        Ok(ScanDialogueAttributionsResult {
            documents_scanned: documents.len() as u32,
            blocks_scanned: block_count,
            attributions_created: counts.0,
            attributions_updated: counts.1,
            attributions_removed: counts.2,
            unattributed,
            ambiguous,
            skipped_archived_documents,
            unclosed_quotes_skipped,
            long_quotes_skipped,
            scan_time_ms: u32::try_from(started.elapsed().as_millis()).unwrap_or(u32::MAX),
        })
    }

    pub fn list_dialogue_attributions(
        &self,
        input: ListDialogueAttributionsInput,
    ) -> CoreResult<DialogueAttributionList> {
        let project_id = self.manifest.project_id.to_string();
        let status = input.status;
        let status_text = status.map(DialogueStatus::as_str);
        let document_id = input.document_id.filter(|value| !value.trim().is_empty());
        let limit = input.limit.unwrap_or(DEFAULT_LIMIT).clamp(1, MAX_LIMIT);
        let offset = input.offset.unwrap_or(0);

        self.database.with_reader(|connection| {
            let counts = read_counts(connection, &project_id, document_id.as_deref())?;
            let total: i64 = connection.query_row(
                "SELECT COUNT(*)
                 FROM dialogue_attributions a
                 JOIN documents d ON d.id = a.document_id AND d.project_id = a.project_id
                 WHERE a.project_id = ?1
                   AND a.revision_id = d.current_revision_id
                   AND d.status = 'active'
                   AND (?2 IS NULL OR a.status = ?2)
                   AND (?3 IS NULL OR a.document_id = ?3);",
                params![project_id, status_text, document_id],
                |row| row.get(0),
            )?;
            let mut statement = connection.prepare(
                "SELECT a.id, a.document_id, d.title, a.revision_id, r.revision_number,
                        a.block_index, a.quote_char_start, a.quote_char_end, a.quote_text,
                        a.excerpt, a.excerpt_start, a.status, a.speaker_entity_id,
                        se.name, a.addressee_entity_id, ae.name, a.tag_verb, a.tag_position,
                        a.basis, a.explanation, a.review_note, a.created_at, a.reviewed_at
                 FROM dialogue_attributions a
                 JOIN documents d ON d.id = a.document_id AND d.project_id = a.project_id
                 JOIN revisions r ON r.id = a.revision_id AND r.project_id = a.project_id
                 LEFT JOIN entities se ON se.id = a.speaker_entity_id AND se.project_id = a.project_id
                 LEFT JOIN entities ae ON ae.id = a.addressee_entity_id AND ae.project_id = a.project_id
                 WHERE a.project_id = ?1
                   AND a.revision_id = d.current_revision_id
                   AND d.status = 'active'
                   AND (?2 IS NULL OR a.status = ?2)
                   AND (?3 IS NULL OR a.document_id = ?3)
                 ORDER BY d.position, a.block_index, a.quote_char_start, a.id
                 LIMIT ?4 OFFSET ?5;",
            )?;
            let rows = statement
                .query_map(
                    params![project_id, status_text, document_id, limit, offset],
                    read_row,
                )?
                .collect::<Result<Vec<_>, _>>()?;
            let items = rows
                .into_iter()
                .map(|row| load_dto(connection, &project_id, row))
                .collect::<Result<Vec<_>, _>>()?;
            Ok(DialogueAttributionList {
                items,
                total: u32::try_from(total).unwrap_or(u32::MAX),
                limit,
                offset,
                counts,
            })
        })
    }

    pub fn get_dialogue_attribution(
        &self,
        attribution_id: &str,
    ) -> CoreResult<DialogueAttribution> {
        let project_id = self.manifest.project_id.to_string();
        self.load_dialogue_attribution(&project_id, attribution_id)
    }

    pub fn resolve_dialogue_attribution(
        &self,
        input: ResolveDialogueAttributionInput,
    ) -> CoreResult<DialogueAttribution> {
        let project_id = self.manifest.project_id.to_string();
        let note = validate_review_note(input.note.as_deref())?;
        let header = self.load_dialogue_header(&input.attribution_id)?;
        if header.revision_id != header.current_revision_id.as_deref().unwrap_or("") {
            return Err(CoreError::Validation(
                "That dialogue attribution belongs to an older revision. Scan the project again."
                    .to_string(),
            ));
        }
        if header.status == DialogueStatus::Rejected {
            return Err(CoreError::Validation(
                "A rejected dialogue attribution is final in this version.".to_string(),
            ));
        }
        let now = now_rfc3339();
        match input.action {
            DialogueResolutionAction::Reject => {
                self.database.with_writer(|connection| {
                    let changed = connection.execute(
                        "UPDATE dialogue_attributions
                         SET status = 'rejected', speaker_entity_id = NULL,
                             addressee_entity_id = NULL, review_note = ?1,
                             reviewed_at = ?2, updated_at = ?2
                         WHERE id = ?3 AND project_id = ?4 AND status <> 'rejected';",
                        params![note, now, input.attribution_id, project_id],
                    )?;
                    if changed == 0 {
                        return Err(CoreError::Validation(
                            "This dialogue attribution has already been reviewed.".to_string(),
                        ));
                    }
                    Ok(())
                })?;
                let _ = self.record_audit(
                    "dialogue_attribution.rejected",
                    Some("dialogue_attribution"),
                    Some(&input.attribution_id),
                    serde_json::json!({
                        "documentId": header.document_id,
                        "previousStatus": header.status.as_str(),
                        "newStatus": "rejected"
                    }),
                );
            }
            DialogueResolutionAction::Confirm => {
                let Some(speaker_id) = input.speaker_entity_id.as_deref() else {
                    return Err(CoreError::Validation(
                        "Choose a speaker before confirming.".to_string(),
                    ));
                };
                self.require_active_character(&project_id, speaker_id)?;
                if let Some(addressee_id) = input.addressee_entity_id.as_deref() {
                    self.require_active_character(&project_id, addressee_id)?;
                    if addressee_id == speaker_id {
                        return Err(CoreError::Validation(
                            "Choose an addressee different from the speaker.".to_string(),
                        ));
                    }
                }
                self.database.with_writer(|connection| {
                    let changed = connection.execute(
                        "UPDATE dialogue_attributions
                         SET status = 'confirmed', speaker_entity_id = ?1,
                             addressee_entity_id = ?2, review_note = ?3,
                             reviewed_at = ?4, updated_at = ?4
                         WHERE id = ?5 AND project_id = ?6 AND status <> 'rejected';",
                        params![
                            speaker_id,
                            input.addressee_entity_id,
                            note,
                            now,
                            input.attribution_id,
                            project_id
                        ],
                    )?;
                    if changed == 0 {
                        return Err(CoreError::Validation(
                            "This dialogue attribution has already been reviewed.".to_string(),
                        ));
                    }
                    Ok(())
                })?;
                let _ = self.record_audit(
                    "dialogue_attribution.confirmed",
                    Some("dialogue_attribution"),
                    Some(&input.attribution_id),
                    serde_json::json!({
                        "documentId": header.document_id,
                        "previousStatus": header.status.as_str(),
                        "newStatus": "confirmed",
                        "speakerEntityId": speaker_id,
                        "addresseeEntityId": input.addressee_entity_id
                    }),
                );
            }
        }
        self.load_dialogue_attribution(&project_id, &input.attribution_id)
    }

    fn active_character_patterns(&self) -> CoreResult<Vec<MentionPattern>> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT e.id, e.name, a.name
                 FROM entities e
                 LEFT JOIN entity_aliases a
                   ON a.entity_id = e.id AND a.project_id = e.project_id
                 WHERE e.project_id = ?1 AND e.status = 'active' AND e.kind = 'character'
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
                    if !seen.insert((entity_id.clone(), text.clone(), kind)) {
                        continue;
                    }
                    patterns.push(MentionPattern::new(entity_id.clone(), &text, kind)?);
                }
            }
            Ok(patterns)
        })
    }

    fn scan_dialogue_revisions(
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
                "SELECT d.id, d.current_revision_id, r.storage_path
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
                    ))
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok((rows, u32::try_from(skipped).unwrap_or(u32::MAX)))
        })?;

        let mut documents = Vec::new();
        for (document_id, revision_id, storage_path) in sources {
            let envelope = read_revision(&self.paths, &storage_path, &document_id)?;
            let blocks = envelope
                .content
                .get("content")
                .and_then(Value::as_array)
                .map(|blocks| blocks.len() as u32)
                .unwrap_or(0);
            let extraction = extract_dialogue_attributions(&envelope.content, patterns);
            documents.push(ScannedDocument {
                id: document_id,
                revision_id,
                blocks,
                drafts: extraction.drafts,
                unclosed_quotes: extraction.unclosed_quotes,
                long_quotes: extraction.long_quotes,
            });
        }
        Ok((documents, skipped))
    }

    fn load_dialogue_header(&self, attribution_id: &str) -> CoreResult<AttributionHeader> {
        let project_id = self.manifest.project_id.to_string();
        self.database
            .with_reader(|connection| {
                connection
                    .query_row(
                        "SELECT a.document_id, a.revision_id, a.status, d.current_revision_id
                         FROM dialogue_attributions a
                         JOIN documents d ON d.id = a.document_id AND d.project_id = a.project_id
                         WHERE a.id = ?1 AND a.project_id = ?2;",
                        params![attribution_id, project_id],
                        |row| {
                            Ok(AttributionHeader {
                                document_id: row.get(0)?,
                                revision_id: row.get(1)?,
                                status: dialogue_status(row, 2)?,
                                current_revision_id: row.get(3)?,
                            })
                        },
                    )
                    .optional()
                    .map_err(CoreError::from)
            })?
            .ok_or_else(|| {
                CoreError::Validation(
                    "That dialogue attribution no longer exists in this project.".to_string(),
                )
            })
    }

    fn require_active_character(&self, project_id: &str, entity_id: &str) -> CoreResult<()> {
        let active: i64 = self.database.with_reader(|connection| {
            Ok(connection.query_row(
                "SELECT COUNT(*) FROM entities
                 WHERE id = ?1 AND project_id = ?2 AND status = 'active' AND kind = 'character';",
                params![entity_id, project_id],
                |row| row.get(0),
            )?)
        })?;
        if active == 0 {
            return Err(CoreError::Validation(
                "Choose an active character in this project.".to_string(),
            ));
        }
        Ok(())
    }

    fn load_dialogue_attribution(
        &self,
        project_id: &str,
        attribution_id: &str,
    ) -> CoreResult<DialogueAttribution> {
        self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT a.id, a.document_id, d.title, a.revision_id, r.revision_number,
                            a.block_index, a.quote_char_start, a.quote_char_end, a.quote_text,
                            a.excerpt, a.excerpt_start, a.status, a.speaker_entity_id,
                            se.name, a.addressee_entity_id, ae.name, a.tag_verb, a.tag_position,
                            a.basis, a.explanation, a.review_note, a.created_at, a.reviewed_at
                     FROM dialogue_attributions a
                     JOIN documents d ON d.id = a.document_id AND d.project_id = a.project_id
                     JOIN revisions r ON r.id = a.revision_id AND r.project_id = a.project_id
                     LEFT JOIN entities se ON se.id = a.speaker_entity_id AND se.project_id = a.project_id
                     LEFT JOIN entities ae ON ae.id = a.addressee_entity_id AND ae.project_id = a.project_id
                     WHERE a.id = ?1 AND a.project_id = ?2;",
                    params![attribution_id, project_id],
                    read_row,
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That dialogue attribution no longer exists.".to_string(),
                    )
                })?;
            load_dto(connection, project_id, row)
        })
    }
}

fn count_u32(row: &Row<'_>, index: usize) -> rusqlite::Result<u32> {
    let value: i64 = row.get(index)?;
    Ok(u32::try_from(value).unwrap_or(u32::MAX))
}

fn dialogue_status(row: &Row<'_>, index: usize) -> rusqlite::Result<DialogueStatus> {
    let value: String = row.get(index)?;
    DialogueStatus::parse(&value).ok_or_else(|| {
        rusqlite::Error::InvalidColumnType(index, value, rusqlite::types::Type::Text)
    })
}

fn read_row(row: &Row<'_>) -> rusqlite::Result<AttributionRow> {
    let status = dialogue_status(row, 11)?;
    let tag_position_text: String = row.get(17)?;
    let tag_position = DialogueTagPosition::parse(&tag_position_text).ok_or_else(|| {
        rusqlite::Error::InvalidColumnType(
            17,
            tag_position_text.clone(),
            rusqlite::types::Type::Text,
        )
    })?;
    let basis_text: String = row.get(18)?;
    let basis = DialogueBasis::parse(&basis_text).ok_or_else(|| {
        rusqlite::Error::InvalidColumnType(18, basis_text.clone(), rusqlite::types::Type::Text)
    })?;
    Ok(AttributionRow {
        id: row.get(0)?,
        document_id: row.get(1)?,
        document_title: row.get(2)?,
        revision_id: row.get(3)?,
        revision_number: count_u32(row, 4)?,
        block_index: count_u32(row, 5)?,
        quote_char_start: count_u32(row, 6)?,
        quote_char_end: count_u32(row, 7)?,
        quote_text: row.get(8)?,
        excerpt: row.get(9)?,
        excerpt_start: count_u32(row, 10)?,
        status,
        speaker_entity_id: row.get(12)?,
        speaker_name: row.get(13)?,
        addressee_entity_id: row.get(14)?,
        addressee_name: row.get(15)?,
        tag_verb: row.get(16)?,
        tag_position,
        basis,
        explanation: row.get(19)?,
        review_note: row.get(20)?,
        created_at: row.get(21)?,
        reviewed_at: row.get(22)?,
    })
}

fn load_dto(
    connection: &Connection,
    project_id: &str,
    row: AttributionRow,
) -> CoreResult<DialogueAttribution> {
    let mut statement = connection.prepare(
        "SELECT c.entity_id, e.name, e.kind, e.description, c.match_kind, e.status
         FROM dialogue_speaker_candidates c
         JOIN entities e ON e.id = c.entity_id AND e.project_id = c.project_id
         WHERE c.attribution_id = ?1 AND c.project_id = ?2
         ORDER BY e.name COLLATE NOCASE, e.id;",
    )?;
    let candidates = statement
        .query_map(params![row.id, project_id], |candidate| {
            let kind: String = candidate.get(2)?;
            let match_kind: String = candidate.get(4)?;
            let entity_status: String = candidate.get(5)?;
            Ok(DialogueSpeakerCandidate {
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
    Ok(DialogueAttribution {
        id: row.id,
        document_id: row.document_id,
        document_title: row.document_title,
        revision_id: row.revision_id,
        revision_number: row.revision_number,
        block_index: row.block_index,
        block_id: block_label(row.block_index as usize),
        quote_char_start: row.quote_char_start,
        quote_char_end: row.quote_char_end,
        quote_text: row.quote_text,
        excerpt: row.excerpt,
        excerpt_start: row.excerpt_start,
        status: row.status,
        speaker_entity_id: row.speaker_entity_id,
        speaker_name: row.speaker_name,
        addressee_entity_id: row.addressee_entity_id,
        addressee_name: row.addressee_name,
        tag_verb: row.tag_verb,
        tag_position: row.tag_position,
        basis: row.basis,
        explanation: row.explanation,
        review_note: row.review_note,
        created_at: row.created_at,
        reviewed_at: row.reviewed_at,
        candidates,
    })
}

fn insert_attribution(
    connection: &Connection,
    project_id: &str,
    document_id: &str,
    revision_id: &str,
    draft: &DialogueAttributionDraft,
    now: &str,
) -> CoreResult<()> {
    let id = DialogueAttributionId::new().to_string();
    connection.execute(
        "INSERT INTO dialogue_attributions
            (id, project_id, document_id, revision_id, block_index, quote_char_start,
             quote_char_end, quote_text, excerpt, excerpt_start, status, speaker_entity_id,
             addressee_entity_id, tag_verb, tag_position, basis, explanation, review_note,
             created_at, updated_at, reviewed_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, NULL, ?12, ?13, ?14,
                 ?15, ?16, '', ?17, ?17, NULL);",
        params![
            id,
            project_id,
            document_id,
            revision_id,
            draft.block_index,
            draft.quote_char_start,
            draft.quote_char_end,
            draft.quote_text,
            draft.excerpt,
            draft.excerpt_start,
            draft.status.as_str(),
            draft.addressee_entity_id,
            draft.tag_verb,
            draft.tag_position.as_str(),
            draft.basis.as_str(),
            draft.explanation,
            now,
        ],
    )?;
    replace_candidates(connection, project_id, &id, draft)?;
    Ok(())
}

fn replace_candidates(
    connection: &Connection,
    project_id: &str,
    attribution_id: &str,
    draft: &DialogueAttributionDraft,
) -> CoreResult<()> {
    connection.execute(
        "DELETE FROM dialogue_speaker_candidates WHERE attribution_id = ?1;",
        params![attribution_id],
    )?;
    for candidate in &draft.speaker_candidates {
        connection.execute(
            "INSERT OR IGNORE INTO dialogue_speaker_candidates
                (project_id, attribution_id, entity_id, match_kind, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5);",
            params![
                project_id,
                attribution_id,
                candidate.entity_id,
                candidate.match_kind.as_str(),
                now_rfc3339(),
            ],
        )?;
    }
    Ok(())
}

#[cfg(test)]
mod tests;

fn read_counts(
    connection: &Connection,
    project_id: &str,
    document_id: Option<&str>,
) -> CoreResult<DialogueAttributionCounts> {
    let mut counts = DialogueAttributionCounts::default();
    let mut statement = connection.prepare(
        "SELECT a.status, COUNT(*)
         FROM dialogue_attributions a
         JOIN documents d ON d.id = a.document_id AND d.project_id = a.project_id
         WHERE a.project_id = ?1
           AND a.revision_id = d.current_revision_id
           AND d.status = 'active'
           AND (?2 IS NULL OR a.document_id = ?2)
         GROUP BY a.status;",
    )?;
    let rows = statement.query_map(params![project_id, document_id], |row| {
        Ok((row.get::<_, String>(0)?, count_u32(row, 1)?))
    })?;
    for row in rows {
        let (status, count) = row?;
        match DialogueStatus::parse(&status) {
            Some(DialogueStatus::Unattributed) => counts.unattributed = count,
            Some(DialogueStatus::Candidate) => counts.candidate = count,
            Some(DialogueStatus::Ambiguous) => counts.ambiguous = count,
            Some(DialogueStatus::Confirmed) => counts.confirmed = count,
            Some(DialogueStatus::Rejected) => counts.rejected = count,
            None => {}
        }
    }
    Ok(counts)
}

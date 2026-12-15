//! Project-scoped character knowledge and reader reveal boundaries.
//!
//! Knowledge and reveals are author-entered records. Reveals reuse the shared
//! committed-excerpt hash and fail-closed staleness rules but never re-anchor.
//! No model calls, spoiler scores, automatic propagation, or manuscript writes
//! happen here.

use std::collections::HashMap;

use rusqlite::{OptionalExtension, Row, Transaction, params};

use crate::application::character_profiles::cleanup_orphaned_evidence;
use crate::application::project_service::ProjectSession;
use crate::domain::character_profiles::validate_optional_character_label;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::{CharacterKnowledgeId, ReaderRevealId};
use crate::domain::knowledge::{
    CharacterKnowledgeAccuracy, CharacterKnowledgeStance, knowledge_conflicts, normalize_claim,
    validate_claim,
};
use crate::domain::narrative::{
    AnchorStatus, EntityKind, FactReviewStatus, block_label, block_text_at, excerpt_for_range,
    excerpt_hash, validate_review_note,
};
use crate::domain::project::now_rfc3339;
use crate::dto::{
    CharacterKnowledge, LinkCharacterKnowledgeEvidenceInput, ReaderReveal,
    ReaderRevealKnowledgeRef, ReaderRevealReference, ReviewCharacterKnowledgeInput,
    SaveCharacterKnowledgeInput, SaveReaderRevealInput,
};
use crate::infrastructure::revision_store::read_revision;

struct KnowledgeRow {
    id: String,
    character_entity_id: String,
    character_name: String,
    claim: String,
    normalized_claim: String,
    stance: String,
    accuracy: String,
    frame_id: String,
    frame_label: String,
    timeline_id: Option<String>,
    timeline_label: Option<String>,
    event_id: Option<String>,
    event_title: Option<String>,
    time_label: Option<String>,
    valid_from: Option<String>,
    valid_to: Option<String>,
    review_status: String,
    review_note: String,
    reviewed_at: Option<String>,
    archived_at: Option<String>,
    created_at: String,
    updated_at: String,
}

struct KnowledgeRefRow {
    id: String,
    character_entity_id: String,
    character_name: String,
    stance: String,
    accuracy: String,
    review_status: String,
}

struct RevealRow {
    id: String,
    claim: String,
    normalized_claim: String,
    document_id: String,
    document_title: String,
    revision_id: String,
    revision_number: u32,
    block_index: u32,
    char_start: Option<u32>,
    char_end: Option<u32>,
    excerpt: String,
    excerpt_hash: String,
    created_at: String,
    updated_at: String,
    archived_at: Option<String>,
}

struct KnowledgeFields {
    claim: String,
    normalized_claim: String,
    stance: CharacterKnowledgeStance,
    accuracy: CharacterKnowledgeAccuracy,
    frame_id: String,
    timeline_id: Option<String>,
    event_id: Option<String>,
    time_label: Option<String>,
    valid_from: Option<String>,
    valid_to: Option<String>,
}

const KNOWLEDGE_SELECT: &str =
    "SELECT k.id, k.character_entity_id, e.name, k.claim, k.normalized_claim,
        k.stance, k.accuracy, k.frame_id, COALESCE(nf.label, ''),
        k.timeline_id, nt.label, k.event_id, ev.title,
        k.time_label, k.valid_from, k.valid_to, k.review_status, k.review_note,
        k.reviewed_at, k.archived_at, k.created_at, k.updated_at
 FROM character_knowledge k
 JOIN entities e ON e.id = k.character_entity_id AND e.project_id = k.project_id
 LEFT JOIN narrative_frames nf ON nf.id = k.frame_id AND nf.project_id = k.project_id
 LEFT JOIN narrative_timelines nt ON nt.id = k.timeline_id AND nt.project_id = k.project_id
 LEFT JOIN events ev ON ev.id = k.event_id AND ev.project_id = k.project_id";

const REVEAL_SELECT: &str = "SELECT rr.id, rr.claim, rr.normalized_claim, rr.document_id, d.title,
        rr.revision_id, r.revision_number, rr.block_index, rr.char_start, rr.char_end,
        rr.excerpt, rr.excerpt_hash, rr.created_at, rr.updated_at, rr.archived_at
 FROM reader_reveals rr
 JOIN documents d ON d.id = rr.document_id AND d.project_id = rr.project_id
 JOIN revisions r ON r.id = rr.revision_id AND r.project_id = rr.project_id
 LEFT JOIN books b ON b.id = d.book_id
";

impl ProjectSession {
    pub fn list_character_knowledge(&self, entity_id: &str) -> CoreResult<Vec<CharacterKnowledge>> {
        self.ensure_knowledge_character(entity_id)?;
        let project_id = self.manifest.project_id.to_string();
        let rows = self.database.with_reader(|connection| {
            let sql = format!(
                "{KNOWLEDGE_SELECT}
                 WHERE k.project_id = ?1 AND k.character_entity_id = ?2
                   AND k.archived_at IS NULL
                 ORDER BY CASE WHEN k.valid_from IS NULL OR trim(k.valid_from) = ''
                               THEN 1 ELSE 0 END,
                          k.valid_from ASC, k.created_at ASC, k.id ASC;"
            );
            let mut statement = connection.prepare(&sql)?;
            let rows = statement
                .query_map(params![project_id, entity_id], read_knowledge_row)?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        let mut conflict_map: HashMap<String, Vec<String>> = HashMap::new();
        for row in &rows {
            if matches!(
                FactReviewStatus::parse(&row.review_status)?,
                FactReviewStatus::Rejected | FactReviewStatus::Superseded
            ) {
                continue;
            }
            let left_stance = CharacterKnowledgeStance::parse(&row.stance)?;
            let left_accuracy = CharacterKnowledgeAccuracy::parse(&row.accuracy)?;
            let mut ids = Vec::new();
            for other in &rows {
                if other.id == row.id
                    || other.normalized_claim != row.normalized_claim
                    || other.frame_id != row.frame_id
                    || other.timeline_id != row.timeline_id
                {
                    continue;
                }
                if matches!(
                    FactReviewStatus::parse(&other.review_status)?,
                    FactReviewStatus::Rejected | FactReviewStatus::Superseded
                ) {
                    continue;
                }
                let right_stance = CharacterKnowledgeStance::parse(&other.stance)?;
                let right_accuracy = CharacterKnowledgeAccuracy::parse(&other.accuracy)?;
                if knowledge_conflicts(left_stance, left_accuracy, right_stance, right_accuracy) {
                    ids.push(other.id.clone());
                }
            }
            ids.sort();
            conflict_map.insert(row.id.clone(), ids);
        }
        rows.into_iter()
            .map(|row| {
                let conflict_ids = conflict_map.remove(&row.id).unwrap_or_default();
                self.build_character_knowledge(row, conflict_ids)
            })
            .collect()
    }

    pub fn save_character_knowledge(
        &self,
        input: SaveCharacterKnowledgeInput,
    ) -> CoreResult<CharacterKnowledge> {
        self.ensure_knowledge_character(&input.entity_id)?;
        let fields = validate_knowledge_fields(&input)?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let new_id = CharacterKnowledgeId::new().to_string();
        let (knowledge_id, created) = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            validate_knowledge_targets(
                &transaction,
                &project_id,
                &fields.frame_id,
                fields.timeline_id.as_deref(),
                fields.event_id.as_deref(),
            )?;
            if let Some(knowledge_id) = input.knowledge_id.as_deref() {
                let existing: Option<(String, Option<String>, String)> = transaction
                    .query_row(
                        "SELECT character_entity_id, archived_at, review_status
                         FROM character_knowledge
                         WHERE id = ?1 AND project_id = ?2;",
                        params![knowledge_id, project_id],
                        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                    )
                    .optional()?;
                let Some((owner_id, archived_at, review_status)) = existing else {
                    return Err(CoreError::Validation(
                        "That character knowledge record no longer exists in this project."
                            .to_string(),
                    ));
                };
                if owner_id != input.entity_id {
                    return Err(CoreError::Validation(
                        "That character knowledge record no longer exists in this project."
                            .to_string(),
                    ));
                }
                if archived_at.is_some() {
                    return Err(CoreError::Validation(
                        "An archived knowledge record cannot be changed.".to_string(),
                    ));
                }
                if review_status == "superseded" {
                    return Err(CoreError::Validation(
                        "A superseded knowledge record cannot be changed.".to_string(),
                    ));
                }
                transaction.execute(
                    "UPDATE character_knowledge
                     SET claim = ?1, normalized_claim = ?2, stance = ?3, accuracy = ?4,
                         frame_id = ?5, timeline_id = ?6, event_id = ?7, time_label = ?8,
                         valid_from = ?9, valid_to = ?10,
                         review_status = 'unreviewed', review_note = '', reviewed_at = NULL,
                         updated_at = ?11
                     WHERE id = ?12 AND project_id = ?13;",
                    params![
                        fields.claim,
                        fields.normalized_claim,
                        fields.stance.as_str(),
                        fields.accuracy.as_str(),
                        fields.frame_id,
                        fields.timeline_id,
                        fields.event_id,
                        fields.time_label,
                        fields.valid_from,
                        fields.valid_to,
                        now,
                        knowledge_id,
                        project_id
                    ],
                )?;
                transaction.commit()?;
                Ok((knowledge_id.to_string(), false))
            } else {
                transaction.execute(
                    "INSERT INTO character_knowledge
                        (id, project_id, character_entity_id, claim, normalized_claim,
                         stance, accuracy, frame_id, timeline_id, event_id, time_label,
                         valid_from, valid_to, review_status, review_note, reviewed_at,
                         archived_at, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13,
                             'unreviewed', '', NULL, NULL, ?14, ?14);",
                    params![
                        new_id,
                        project_id,
                        input.entity_id,
                        fields.claim,
                        fields.normalized_claim,
                        fields.stance.as_str(),
                        fields.accuracy.as_str(),
                        fields.frame_id,
                        fields.timeline_id,
                        fields.event_id,
                        fields.time_label,
                        fields.valid_from,
                        fields.valid_to,
                        now
                    ],
                )?;
                transaction.commit()?;
                Ok((new_id, true))
            }
        })?;

        let event_type = if created {
            "character_knowledge.created"
        } else {
            "character_knowledge.updated"
        };
        let _ = self.record_audit(
            event_type,
            Some("character_knowledge"),
            Some(&knowledge_id),
            serde_json::json!({
                "entityId": input.entity_id,
                "stance": fields.stance.as_str(),
                "accuracy": fields.accuracy.as_str()
            }),
        );
        self.load_character_knowledge(&knowledge_id)
    }

    pub fn review_character_knowledge(
        &self,
        input: ReviewCharacterKnowledgeInput,
    ) -> CoreResult<CharacterKnowledge> {
        let note = validate_review_note(input.note.as_deref())?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let reviewed_at = input.status.is_reviewed().then_some(now.as_str());
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let existing: Option<(Option<String>, String)> = transaction
                .query_row(
                    "SELECT archived_at, review_status FROM character_knowledge
                     WHERE id = ?1 AND project_id = ?2;",
                    params![input.knowledge_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?;
            let Some((archived_at, review_status)) = existing else {
                return Err(CoreError::Validation(
                    "That character knowledge record no longer exists in this project.".to_string(),
                ));
            };
            if archived_at.is_some() {
                return Err(CoreError::Validation(
                    "An archived knowledge record cannot be changed.".to_string(),
                ));
            }
            if review_status == "superseded" {
                return Err(CoreError::Validation(
                    "A superseded knowledge record cannot be changed.".to_string(),
                ));
            }
            transaction.execute(
                "UPDATE character_knowledge
                 SET review_status = ?1, review_note = ?2, reviewed_at = ?3, updated_at = ?4
                 WHERE id = ?5 AND project_id = ?6;",
                params![
                    input.status.as_str(),
                    note,
                    reviewed_at,
                    now,
                    input.knowledge_id,
                    project_id
                ],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "character_knowledge.reviewed",
            Some("character_knowledge"),
            Some(&input.knowledge_id),
            serde_json::json!({ "status": input.status.as_str() }),
        );
        self.load_character_knowledge(&input.knowledge_id)
    }

    pub fn archive_character_knowledge(&self, knowledge_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let changed = self.database.with_writer(|connection| {
            let changed = connection.execute(
                "UPDATE character_knowledge
                 SET archived_at = ?1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3 AND archived_at IS NULL;",
                params![now, knowledge_id, project_id],
            )?;
            Ok(changed)
        })?;
        if changed == 0 {
            return Err(CoreError::Validation(
                "That character knowledge record no longer exists in this project.".to_string(),
            ));
        }
        let _ = self.record_audit(
            "character_knowledge.archived",
            Some("character_knowledge"),
            Some(knowledge_id),
            serde_json::json!({}),
        );
        Ok(())
    }

    pub fn link_character_knowledge_evidence(
        &self,
        input: LinkCharacterKnowledgeEvidenceInput,
    ) -> CoreResult<CharacterKnowledge> {
        self.ensure_mutable_knowledge(&input.knowledge_id)?;
        let project_id = self.manifest.project_id.to_string();
        let (evidence_id, excerpt, hash, now) = self.prepare_evidence(
            &project_id,
            &input.document_id,
            &input.revision_id,
            input.block_index,
            input.char_start,
            input.char_end,
        )?;
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let duplicate: i64 = transaction.query_row(
                "SELECT COUNT(*)
                 FROM character_knowledge_evidence ke
                 JOIN evidence e ON e.id = ke.evidence_id AND e.project_id = ke.project_id
                 WHERE ke.project_id = ?1 AND ke.knowledge_id = ?2
                   AND e.document_id = ?3 AND e.revision_id = ?4
                   AND e.block_index = ?5
                   AND e.char_start IS ?6 AND e.char_end IS ?7;",
                params![
                    project_id,
                    input.knowledge_id,
                    input.document_id,
                    input.revision_id,
                    input.block_index,
                    input.char_start,
                    input.char_end
                ],
                |row| row.get(0),
            )?;
            if duplicate > 0 {
                return Err(CoreError::Validation(
                    "That source passage is already attached to this knowledge record.".to_string(),
                ));
            }
            transaction.execute(
                "INSERT INTO evidence
                    (id, project_id, document_id, revision_id, block_index,
                     char_start, char_end, excerpt, excerpt_hash, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10);",
                params![
                    evidence_id,
                    project_id,
                    input.document_id,
                    input.revision_id,
                    input.block_index,
                    input.char_start,
                    input.char_end,
                    excerpt,
                    hash,
                    now
                ],
            )?;
            transaction.execute(
                "INSERT INTO character_knowledge_evidence
                    (project_id, knowledge_id, evidence_id, created_at)
                 VALUES (?1, ?2, ?3, ?4);",
                params![project_id, input.knowledge_id, evidence_id, now],
            )?;
            transaction.execute(
                "UPDATE character_knowledge SET updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3;",
                params![now, input.knowledge_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "character_knowledge.evidence_linked",
            Some("character_knowledge"),
            Some(&input.knowledge_id),
            serde_json::json!({
                "documentId": input.document_id,
                "revisionId": input.revision_id,
                "blockIndex": input.block_index
            }),
        );
        self.load_character_knowledge(&input.knowledge_id)
    }

    pub fn unlink_character_knowledge_evidence(
        &self,
        knowledge_id: &str,
        evidence_id: &str,
    ) -> CoreResult<CharacterKnowledge> {
        self.ensure_mutable_knowledge(knowledge_id)?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let removed = transaction.execute(
                "DELETE FROM character_knowledge_evidence
                 WHERE project_id = ?1 AND knowledge_id = ?2 AND evidence_id = ?3;",
                params![project_id, knowledge_id, evidence_id],
            )?;
            if removed == 0 {
                return Err(CoreError::Validation(
                    "That evidence is not linked to this knowledge record.".to_string(),
                ));
            }
            cleanup_orphaned_evidence(&transaction, &project_id, evidence_id)?;
            transaction.execute(
                "UPDATE character_knowledge SET updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3;",
                params![now, knowledge_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "character_knowledge.evidence_unlinked",
            Some("character_knowledge"),
            Some(knowledge_id),
            serde_json::json!({ "evidenceId": evidence_id }),
        );
        self.load_character_knowledge(knowledge_id)
    }

    pub fn list_reader_reveals(&self) -> CoreResult<Vec<ReaderReveal>> {
        let project_id = self.manifest.project_id.to_string();
        let rows = self.database.with_reader(|connection| {
            let sql = format!(
                "{REVEAL_SELECT}
                 WHERE rr.project_id = ?1 AND rr.archived_at IS NULL
                 ORDER BY CASE WHEN b.position IS NULL THEN 1 ELSE 0 END,
                          b.position ASC, d.position ASC, d.title ASC,
                          rr.block_index ASC, COALESCE(rr.char_start, 0) ASC,
                          rr.created_at ASC, rr.id ASC;"
            );
            let mut statement = connection.prepare(&sql)?;
            let rows = statement
                .query_map(params![project_id], read_reveal_row)?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        let mut cache: HashMap<String, Vec<ReaderRevealKnowledgeRef>> = HashMap::new();
        let mut reveals = Vec::with_capacity(rows.len());
        for row in rows {
            let matching_knowledge = if let Some(cached) = cache.get(&row.normalized_claim) {
                cached.clone()
            } else {
                let refs = self.load_matching_knowledge(&row.normalized_claim)?;
                cache.insert(row.normalized_claim.clone(), refs.clone());
                refs
            };
            reveals.push(self.build_reader_reveal(row, matching_knowledge)?);
        }
        Ok(reveals)
    }

    pub fn save_reader_reveal(&self, input: SaveReaderRevealInput) -> CoreResult<ReaderReveal> {
        let claim = validate_claim(&input.claim)?;
        let normalized_claim = normalize_claim(&claim);
        let project_id = self.manifest.project_id.to_string();
        let (_, excerpt, hash, now) = self.prepare_evidence(
            &project_id,
            &input.document_id,
            &input.revision_id,
            input.block_index,
            input.char_start,
            input.char_end,
        )?;
        let new_id = ReaderRevealId::new().to_string();
        let (reveal_id, created) = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            if let Some(reveal_id) = input.reveal_id.as_deref() {
                let archived_at: Option<Option<String>> = transaction
                    .query_row(
                        "SELECT archived_at FROM reader_reveals
                         WHERE id = ?1 AND project_id = ?2;",
                        params![reveal_id, project_id],
                        |row| row.get(0),
                    )
                    .optional()?;
                let Some(archived_at) = archived_at else {
                    return Err(CoreError::Validation(
                        "That reader reveal no longer exists in this project.".to_string(),
                    ));
                };
                if archived_at.is_some() {
                    return Err(CoreError::Validation(
                        "An archived reader reveal cannot be changed.".to_string(),
                    ));
                }
                transaction.execute(
                    "UPDATE reader_reveals
                     SET claim = ?1, normalized_claim = ?2, document_id = ?3,
                         revision_id = ?4, block_index = ?5, char_start = ?6,
                         char_end = ?7, excerpt = ?8, excerpt_hash = ?9, updated_at = ?10
                     WHERE id = ?11 AND project_id = ?12;",
                    params![
                        claim,
                        normalized_claim,
                        input.document_id,
                        input.revision_id,
                        input.block_index,
                        input.char_start,
                        input.char_end,
                        excerpt,
                        hash,
                        now,
                        reveal_id,
                        project_id
                    ],
                )?;
                transaction.commit()?;
                Ok((reveal_id.to_string(), false))
            } else {
                transaction.execute(
                    "INSERT INTO reader_reveals
                        (id, project_id, claim, normalized_claim, document_id, revision_id,
                         block_index, char_start, char_end, excerpt, excerpt_hash,
                         created_at, updated_at, archived_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12, NULL);",
                    params![
                        new_id,
                        project_id,
                        claim,
                        normalized_claim,
                        input.document_id,
                        input.revision_id,
                        input.block_index,
                        input.char_start,
                        input.char_end,
                        excerpt,
                        hash,
                        now
                    ],
                )?;
                transaction.commit()?;
                Ok((new_id, true))
            }
        })?;
        let event_type = if created {
            "reader_reveal.created"
        } else {
            "reader_reveal.updated"
        };
        let _ = self.record_audit(
            event_type,
            Some("reader_reveal"),
            Some(&reveal_id),
            serde_json::json!({
                "documentId": input.document_id,
                "revisionId": input.revision_id,
                "blockIndex": input.block_index
            }),
        );
        self.load_reader_reveal(&reveal_id)
    }

    pub fn archive_reader_reveal(&self, reveal_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let changed = self.database.with_writer(|connection| {
            let changed = connection.execute(
                "UPDATE reader_reveals
                 SET archived_at = ?1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3 AND archived_at IS NULL;",
                params![now, reveal_id, project_id],
            )?;
            Ok(changed)
        })?;
        if changed == 0 {
            return Err(CoreError::Validation(
                "That reader reveal no longer exists in this project.".to_string(),
            ));
        }
        let _ = self.record_audit(
            "reader_reveal.archived",
            Some("reader_reveal"),
            Some(reveal_id),
            serde_json::json!({}),
        );
        Ok(())
    }

    fn ensure_knowledge_character(&self, entity_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let row: Option<(String, String)> = self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT status, kind FROM entities
                     WHERE id = ?1 AND project_id = ?2;",
                    params![entity_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?;
            Ok(row)
        })?;
        let (status, kind) = row.ok_or_else(|| {
            CoreError::Validation("That entity no longer exists in this project.".to_string())
        })?;
        if status != "active" {
            return Err(CoreError::Validation(
                "Choose an active character.".to_string(),
            ));
        }
        if EntityKind::parse(&kind)? != EntityKind::Character {
            return Err(CoreError::Validation(
                "Character knowledge belongs only to characters.".to_string(),
            ));
        }
        Ok(())
    }

    fn ensure_mutable_knowledge(&self, knowledge_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let row: Option<(Option<String>, String)> = self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT archived_at, review_status FROM character_knowledge
                     WHERE id = ?1 AND project_id = ?2;",
                    params![knowledge_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?;
            Ok(row)
        })?;
        let Some((archived_at, review_status)) = row else {
            return Err(CoreError::Validation(
                "That character knowledge record no longer exists in this project.".to_string(),
            ));
        };
        if archived_at.is_some() {
            return Err(CoreError::Validation(
                "An archived knowledge record cannot be changed.".to_string(),
            ));
        }
        if review_status == "superseded" {
            return Err(CoreError::Validation(
                "A superseded knowledge record cannot be changed.".to_string(),
            ));
        }
        Ok(())
    }

    fn load_character_knowledge(&self, knowledge_id: &str) -> CoreResult<CharacterKnowledge> {
        let project_id = self.manifest.project_id.to_string();
        let row = self.database.with_reader(|connection| {
            let sql = format!("{KNOWLEDGE_SELECT} WHERE k.project_id = ?1 AND k.id = ?2;");
            connection
                .query_row(&sql, params![project_id, knowledge_id], read_knowledge_row)
                .optional()
                .map_err(CoreError::from)
        })?;
        let row = row.ok_or_else(|| {
            CoreError::Validation(
                "That character knowledge record no longer exists in this project.".to_string(),
            )
        })?;
        let conflict_ids = self.conflict_ids_for_knowledge(&row)?;
        self.build_character_knowledge(row, conflict_ids)
    }

    fn conflict_ids_for_knowledge(&self, row: &KnowledgeRow) -> CoreResult<Vec<String>> {
        if row.archived_at.is_some()
            || matches!(
                FactReviewStatus::parse(&row.review_status)?,
                FactReviewStatus::Rejected | FactReviewStatus::Superseded
            )
        {
            return Ok(Vec::new());
        }
        let project_id = self.manifest.project_id.to_string();
        let left_stance = CharacterKnowledgeStance::parse(&row.stance)?;
        let left_accuracy = CharacterKnowledgeAccuracy::parse(&row.accuracy)?;
        let candidates = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT id, stance, accuracy FROM character_knowledge
                 WHERE project_id = ?1 AND character_entity_id = ?2
                   AND normalized_claim = ?3 AND frame_id = ?4
                   AND timeline_id IS ?5 AND archived_at IS NULL
                   AND review_status NOT IN ('rejected', 'superseded')
                   AND id <> ?6
                 ORDER BY created_at ASC, id ASC;",
            )?;
            let rows = statement
                .query_map(
                    params![
                        project_id,
                        row.character_entity_id,
                        row.normalized_claim,
                        row.frame_id,
                        row.timeline_id,
                        row.id
                    ],
                    |record| {
                        Ok((
                            record.get::<_, String>(0)?,
                            record.get::<_, String>(1)?,
                            record.get::<_, String>(2)?,
                        ))
                    },
                )?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        let mut ids = Vec::new();
        for (id, stance, accuracy) in candidates {
            let right_stance = CharacterKnowledgeStance::parse(&stance)?;
            let right_accuracy = CharacterKnowledgeAccuracy::parse(&accuracy)?;
            if knowledge_conflicts(left_stance, left_accuracy, right_stance, right_accuracy) {
                ids.push(id);
            }
        }
        ids.sort();
        Ok(ids)
    }

    fn build_character_knowledge(
        &self,
        row: KnowledgeRow,
        conflict_ids: Vec<String>,
    ) -> CoreResult<CharacterKnowledge> {
        let evidence = self.load_joined_evidence("character_knowledge_evidence", &row.id)?;
        let matching_reveals = self.load_matching_reveals(&row.normalized_claim)?;
        Ok(CharacterKnowledge {
            id: row.id,
            character_entity_id: row.character_entity_id,
            character_name: row.character_name,
            claim: row.claim,
            normalized_claim: row.normalized_claim,
            stance: CharacterKnowledgeStance::parse(&row.stance)?,
            accuracy: CharacterKnowledgeAccuracy::parse(&row.accuracy)?,
            frame_id: row.frame_id,
            frame_label: row.frame_label,
            timeline_id: row.timeline_id,
            timeline_label: row.timeline_label,
            event_id: row.event_id,
            event_title: row.event_title,
            time_label: row.time_label,
            valid_from: row.valid_from,
            valid_to: row.valid_to,
            review_status: FactReviewStatus::parse(&row.review_status)?,
            review_note: row.review_note,
            reviewed_at: row.reviewed_at,
            archived_at: row.archived_at,
            created_at: row.created_at,
            updated_at: row.updated_at,
            evidence,
            conflict_ids,
            matching_reveals,
        })
    }

    fn load_matching_reveals(
        &self,
        normalized_claim: &str,
    ) -> CoreResult<Vec<ReaderRevealReference>> {
        let project_id = self.manifest.project_id.to_string();
        let rows = self.database.with_reader(|connection| {
            let sql = format!(
                "{REVEAL_SELECT}
                 WHERE rr.project_id = ?1 AND rr.normalized_claim = ?2
                   AND rr.archived_at IS NULL
                 ORDER BY CASE WHEN b.position IS NULL THEN 1 ELSE 0 END,
                          b.position ASC, d.position ASC, d.title ASC,
                          rr.block_index ASC, COALESCE(rr.char_start, 0) ASC,
                          rr.created_at ASC, rr.id ASC;"
            );
            let mut statement = connection.prepare(&sql)?;
            let rows = statement
                .query_map(params![project_id, normalized_claim], read_reveal_row)?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        rows.into_iter()
            .map(|row| {
                let (status, stale_reason, is_current_revision) = self.evaluate_reveal_anchor(&row);
                Ok(ReaderRevealReference {
                    id: row.id,
                    claim: row.claim,
                    document_id: row.document_id,
                    document_title: row.document_title,
                    revision_id: row.revision_id,
                    revision_number: row.revision_number,
                    block_index: row.block_index,
                    block_id: block_label(row.block_index as usize),
                    excerpt: row.excerpt,
                    char_start: row.char_start,
                    char_end: row.char_end,
                    status,
                    stale_reason,
                    is_current_revision,
                })
            })
            .collect()
    }

    fn load_matching_knowledge(
        &self,
        normalized_claim: &str,
    ) -> CoreResult<Vec<ReaderRevealKnowledgeRef>> {
        let project_id = self.manifest.project_id.to_string();
        let rows = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT k.id, k.character_entity_id, e.name, k.stance, k.accuracy,
                        k.review_status
                 FROM character_knowledge k
                 JOIN entities e ON e.id = k.character_entity_id AND e.project_id = k.project_id
                 WHERE k.project_id = ?1 AND k.normalized_claim = ?2
                   AND k.archived_at IS NULL
                 ORDER BY e.name COLLATE NOCASE ASC, k.created_at ASC, k.id ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id, normalized_claim], |row| {
                    Ok(KnowledgeRefRow {
                        id: row.get(0)?,
                        character_entity_id: row.get(1)?,
                        character_name: row.get(2)?,
                        stance: row.get(3)?,
                        accuracy: row.get(4)?,
                        review_status: row.get(5)?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        rows.into_iter()
            .map(|row| {
                Ok(ReaderRevealKnowledgeRef {
                    id: row.id,
                    character_entity_id: row.character_entity_id,
                    character_name: row.character_name,
                    stance: CharacterKnowledgeStance::parse(&row.stance)?,
                    accuracy: CharacterKnowledgeAccuracy::parse(&row.accuracy)?,
                    review_status: FactReviewStatus::parse(&row.review_status)?,
                })
            })
            .collect()
    }

    fn load_reader_reveal(&self, reveal_id: &str) -> CoreResult<ReaderReveal> {
        let project_id = self.manifest.project_id.to_string();
        let row = self.database.with_reader(|connection| {
            let sql = format!("{REVEAL_SELECT} WHERE rr.project_id = ?1 AND rr.id = ?2;");
            connection
                .query_row(&sql, params![project_id, reveal_id], read_reveal_row)
                .optional()
                .map_err(CoreError::from)
        })?;
        let row = row.ok_or_else(|| {
            CoreError::Validation(
                "That reader reveal no longer exists in this project.".to_string(),
            )
        })?;
        let matching_knowledge = self.load_matching_knowledge(&row.normalized_claim)?;
        self.build_reader_reveal(row, matching_knowledge)
    }

    fn build_reader_reveal(
        &self,
        row: RevealRow,
        matching_knowledge: Vec<ReaderRevealKnowledgeRef>,
    ) -> CoreResult<ReaderReveal> {
        let (status, stale_reason, is_current_revision) = self.evaluate_reveal_anchor(&row);
        Ok(ReaderReveal {
            id: row.id,
            claim: row.claim,
            normalized_claim: row.normalized_claim,
            document_id: row.document_id,
            document_title: row.document_title,
            revision_id: row.revision_id,
            revision_number: row.revision_number,
            block_index: row.block_index,
            block_id: block_label(row.block_index as usize),
            char_start: row.char_start,
            char_end: row.char_end,
            excerpt: row.excerpt,
            status,
            stale_reason,
            is_current_revision,
            created_at: row.created_at,
            updated_at: row.updated_at,
            archived_at: row.archived_at,
            matching_knowledge,
        })
    }

    fn evaluate_reveal_anchor(&self, reveal: &RevealRow) -> (AnchorStatus, Option<String>, bool) {
        let project_id = self.manifest.project_id.to_string();
        let metadata: Option<(Option<String>, Option<String>, String)> =
            match self.database.with_reader(|connection| {
                let row = connection
                    .query_row(
                        "SELECT d.current_revision_id, r.storage_path, d.status
                         FROM documents d
                         LEFT JOIN revisions r ON r.id = ?3
                              AND r.document_id = d.id AND r.project_id = d.project_id
                         WHERE d.id = ?1 AND d.project_id = ?2;",
                        params![reveal.document_id, project_id, reveal.revision_id],
                        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                    )
                    .optional()?;
                Ok(row)
            }) {
                Ok(row) => row,
                Err(_) => {
                    return (
                        AnchorStatus::Stale,
                        Some("The source metadata could not be read.".to_string()),
                        false,
                    );
                }
            };
        let Some((current_revision, storage_path, status)) = metadata else {
            return (
                AnchorStatus::Stale,
                Some("The source metadata could not be read.".to_string()),
                false,
            );
        };
        if status != "active" {
            return (
                AnchorStatus::Stale,
                Some("The document is no longer active.".to_string()),
                false,
            );
        }
        let is_current_revision = current_revision.as_deref() == Some(reveal.revision_id.as_str());
        if !is_current_revision {
            return (
                AnchorStatus::Stale,
                Some("The document has a newer revision.".to_string()),
                false,
            );
        }
        let Some(storage_path) = storage_path else {
            return (
                AnchorStatus::Stale,
                Some("The source revision is missing.".to_string()),
                false,
            );
        };
        let envelope = match read_revision(&self.paths, &storage_path, &reveal.document_id) {
            Ok(envelope) => envelope,
            Err(_) => {
                return (
                    AnchorStatus::Stale,
                    Some("The source revision could not be read.".to_string()),
                    is_current_revision,
                );
            }
        };
        let Some(block) = block_text_at(&envelope.content, reveal.block_index as usize) else {
            return (
                AnchorStatus::Stale,
                Some("The anchored block no longer exists.".to_string()),
                is_current_revision,
            );
        };
        let actual = match excerpt_for_range(&block, reveal.char_start, reveal.char_end) {
            Ok(value) => value,
            Err(_) => {
                return (
                    AnchorStatus::Stale,
                    Some("The anchored range is outside the block.".to_string()),
                    is_current_revision,
                );
            }
        };
        if actual != reveal.excerpt.as_str()
            || excerpt_hash(&actual) != reveal.excerpt_hash.as_str()
        {
            return (
                AnchorStatus::Stale,
                Some("The source text changed.".to_string()),
                is_current_revision,
            );
        }
        (AnchorStatus::Current, None, is_current_revision)
    }
}

fn validate_knowledge_fields(input: &SaveCharacterKnowledgeInput) -> CoreResult<KnowledgeFields> {
    let claim = validate_claim(&input.claim)?;
    let normalized_claim = normalize_claim(&claim);
    let frame_id = input.frame_id.trim();
    if frame_id.is_empty() {
        return Err(CoreError::Validation(
            "Choose an active narrative frame.".to_string(),
        ));
    }
    let timeline_id = input
        .timeline_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string);
    let event_id = input
        .event_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string);
    Ok(KnowledgeFields {
        claim,
        normalized_claim,
        stance: input.stance,
        accuracy: input.accuracy,
        frame_id: frame_id.to_string(),
        timeline_id,
        event_id,
        time_label: validate_optional_character_label(input.time_label.as_deref(), "Time label")?,
        valid_from: validate_optional_character_label(input.valid_from.as_deref(), "Valid from")?,
        valid_to: validate_optional_character_label(input.valid_to.as_deref(), "Valid to")?,
    })
}

fn validate_knowledge_targets(
    transaction: &Transaction<'_>,
    project_id: &str,
    frame_id: &str,
    timeline_id: Option<&str>,
    event_id: Option<&str>,
) -> CoreResult<()> {
    let frame: Option<i64> = transaction
        .query_row(
            "SELECT 1 FROM narrative_frames
             WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
            params![frame_id, project_id],
            |row| row.get(0),
        )
        .optional()?;
    if frame.is_none() {
        return Err(CoreError::Validation(
            "Choose an active narrative frame.".to_string(),
        ));
    }
    if let Some(timeline_id) = timeline_id {
        let timeline: Option<i64> = transaction
            .query_row(
                "SELECT 1 FROM narrative_timelines
                 WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
                params![timeline_id, project_id],
                |row| row.get(0),
            )
            .optional()?;
        if timeline.is_none() {
            return Err(CoreError::Validation(
                "Choose an active narrative timeline.".to_string(),
            ));
        }
    }
    if let Some(event_id) = event_id {
        let event: Option<i64> = transaction
            .query_row(
                "SELECT 1 FROM events
                 WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
                params![event_id, project_id],
                |row| row.get(0),
            )
            .optional()?;
        if event.is_none() {
            return Err(CoreError::Validation("Choose an active event.".to_string()));
        }
    }
    Ok(())
}

fn read_knowledge_row(row: &Row<'_>) -> rusqlite::Result<KnowledgeRow> {
    Ok(KnowledgeRow {
        id: row.get(0)?,
        character_entity_id: row.get(1)?,
        character_name: row.get(2)?,
        claim: row.get(3)?,
        normalized_claim: row.get(4)?,
        stance: row.get(5)?,
        accuracy: row.get(6)?,
        frame_id: row.get(7)?,
        frame_label: row.get(8)?,
        timeline_id: row.get(9)?,
        timeline_label: row.get(10)?,
        event_id: row.get(11)?,
        event_title: row.get(12)?,
        time_label: row.get(13)?,
        valid_from: row.get(14)?,
        valid_to: row.get(15)?,
        review_status: row.get(16)?,
        review_note: row.get(17)?,
        reviewed_at: row.get(18)?,
        archived_at: row.get(19)?,
        created_at: row.get(20)?,
        updated_at: row.get(21)?,
    })
}

fn read_reveal_row(row: &Row<'_>) -> rusqlite::Result<RevealRow> {
    Ok(RevealRow {
        id: row.get(0)?,
        claim: row.get(1)?,
        normalized_claim: row.get(2)?,
        document_id: row.get(3)?,
        document_title: row.get(4)?,
        revision_id: row.get(5)?,
        revision_number: count_u32(row, 6)?,
        block_index: count_u32(row, 7)?,
        char_start: row.get(8)?,
        char_end: row.get(9)?,
        excerpt: row.get(10)?,
        excerpt_hash: row.get(11)?,
        created_at: row.get(12)?,
        updated_at: row.get(13)?,
        archived_at: row.get(14)?,
    })
}

fn count_u32(row: &Row<'_>, index: usize) -> rusqlite::Result<u32> {
    let value: i64 = row.get(index)?;
    Ok(u32::try_from(value).unwrap_or(0))
}

#[cfg(test)]
mod tests;

//! Author-entered meaning records, targets, evidence, and review workflow.

use std::collections::HashSet;

use rusqlite::{OptionalExtension, Row, Transaction, params};

use crate::application::character_profiles::cleanup_orphaned_evidence;
use crate::application::project_service::ProjectSession;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::MeaningRecordId;
use crate::domain::meaning::{
    MeaningRecordKind, MeaningTargetKind, decode_meaning_labels, encode_meaning_labels,
    validate_meaning_labels, validate_meaning_text, validate_optional_meaning_label,
};
use crate::domain::narrative::{FactReviewStatus, validate_review_note};
use crate::domain::project::now_rfc3339;
use crate::domain::world_rules::WorldRuleCertainty;
use crate::dto::{
    LinkMeaningRecordEvidenceInput, MeaningRecord, MeaningTarget, ReviewMeaningRecordInput,
    SaveMeaningRecordInput, SaveMeaningTargetInput,
};

struct MeaningRow {
    id: String,
    kind: String,
    title: String,
    statement: String,
    labels: String,
    frame_id: String,
    frame_label: String,
    timeline_id: Option<String>,
    timeline_label: Option<String>,
    valid_from: Option<String>,
    valid_to: Option<String>,
    certainty: String,
    review_status: String,
    review_note: String,
    reviewed_at: Option<String>,
    archived_at: Option<String>,
    created_at: String,
    updated_at: String,
}

const MEANING_SELECT: &str = "SELECT mr.id, mr.kind, mr.title, mr.statement, mr.labels,
            mr.frame_id, f.label, mr.timeline_id, t.label, mr.valid_from, mr.valid_to,
            mr.certainty, mr.review_status, mr.review_note, mr.reviewed_at, mr.archived_at,
            mr.created_at, mr.updated_at
     FROM meaning_records mr
     JOIN narrative_frames f ON f.id = mr.frame_id AND f.project_id = mr.project_id
     LEFT JOIN narrative_timelines t ON t.id = mr.timeline_id AND t.project_id = mr.project_id";

const MEANING_ORDER: &str = "ORDER BY
        CASE WHEN mr.valid_from IS NULL OR trim(mr.valid_from) = '' THEN 1 ELSE 0 END,
        mr.valid_from ASC,
        f.label ASC,
        COALESCE(t.label, '') ASC,
        mr.title COLLATE NOCASE ASC,
        mr.created_at ASC,
        mr.id ASC";

fn read_meaning_row(row: &Row<'_>) -> rusqlite::Result<MeaningRow> {
    Ok(MeaningRow {
        id: row.get(0)?,
        kind: row.get(1)?,
        title: row.get(2)?,
        statement: row.get(3)?,
        labels: row.get(4)?,
        frame_id: row.get(5)?,
        frame_label: row.get(6)?,
        timeline_id: row.get(7)?,
        timeline_label: row.get(8)?,
        valid_from: row.get(9)?,
        valid_to: row.get(10)?,
        certainty: row.get(11)?,
        review_status: row.get(12)?,
        review_note: row.get(13)?,
        reviewed_at: row.get(14)?,
        archived_at: row.get(15)?,
        created_at: row.get(16)?,
        updated_at: row.get(17)?,
    })
}

fn clean_optional(value: Option<&str>) -> Option<String> {
    value
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
}

fn ensure_mutable_meaning(row: Option<(Option<String>, String)>) -> CoreResult<()> {
    let Some((archived_at, review_status)) = row else {
        return Err(CoreError::Validation(
            "That meaning record no longer exists in this project.".to_string(),
        ));
    };
    if archived_at.is_some() {
        return Err(CoreError::Validation(
            "An archived meaning record cannot be changed.".to_string(),
        ));
    }
    if review_status == "superseded" {
        return Err(CoreError::Validation(
            "A superseded meaning record cannot be changed.".to_string(),
        ));
    }
    Ok(())
}

fn require_active_frame(
    transaction: &Transaction<'_>,
    project_id: &str,
    frame_id: &str,
) -> CoreResult<()> {
    let exists: Option<i64> = transaction
        .query_row(
            "SELECT 1 FROM narrative_frames
             WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
            params![frame_id, project_id],
            |row| row.get(0),
        )
        .optional()?;
    if exists.is_none() {
        return Err(CoreError::Validation(
            "Choose an active narrative frame.".to_string(),
        ));
    }
    Ok(())
}

fn require_active_timeline(
    transaction: &Transaction<'_>,
    project_id: &str,
    timeline_id: &str,
) -> CoreResult<()> {
    let exists: Option<i64> = transaction
        .query_row(
            "SELECT 1 FROM narrative_timelines
             WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
            params![timeline_id, project_id],
            |row| row.get(0),
        )
        .optional()?;
    if exists.is_none() {
        return Err(CoreError::Validation(
            "Choose an active narrative timeline.".to_string(),
        ));
    }
    Ok(())
}

fn require_active_target(
    transaction: &Transaction<'_>,
    project_id: &str,
    target: &SaveMeaningTargetInput,
) -> CoreResult<String> {
    let id = target.id.trim();
    if id.is_empty() {
        return Err(CoreError::Validation(
            "Choose a target before saving.".to_string(),
        ));
    }
    let (sql, label) = match target.kind {
        MeaningTargetKind::Document => (
            "SELECT 1 FROM documents
             WHERE id = ?1 AND project_id = ?2 AND status = 'active';",
            "active chapter",
        ),
        MeaningTargetKind::Scene => (
            "SELECT 1 FROM scenes
             WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
            "active scene",
        ),
        MeaningTargetKind::Event => (
            "SELECT 1 FROM events
             WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
            "active event",
        ),
    };
    let exists: Option<i64> = transaction
        .query_row(sql, params![id, project_id], |row| row.get(0))
        .optional()?;
    if exists.is_none() {
        return Err(CoreError::Validation(format!("Choose an {label}.")));
    }
    Ok(id.to_string())
}

impl ProjectSession {
    fn ensure_meaning_mutable(&self, meaning_record_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let row: Option<(Option<String>, String)> = self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT archived_at, review_status FROM meaning_records
                     WHERE id = ?1 AND project_id = ?2;",
                    params![meaning_record_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?;
            Ok(row)
        })?;
        ensure_mutable_meaning(row)
    }

    pub fn list_meaning_records(&self) -> CoreResult<Vec<MeaningRecord>> {
        let project_id = self.manifest.project_id.to_string();
        let rows = self.database.with_reader(|connection| {
            let sql = format!(
                "{MEANING_SELECT}
                 WHERE mr.project_id = ?1 AND mr.archived_at IS NULL
                 {MEANING_ORDER};"
            );
            let mut statement = connection.prepare(&sql)?;
            let rows = statement
                .query_map(params![project_id], read_meaning_row)?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        rows.into_iter()
            .map(|row| self.build_meaning_record(row))
            .collect()
    }

    pub fn save_meaning_record(&self, input: SaveMeaningRecordInput) -> CoreResult<MeaningRecord> {
        let title = validate_meaning_text(&input.title, "meaning title", 200)?;
        let statement = validate_meaning_text(&input.statement, "meaning statement", 4_000)?;
        let labels = validate_meaning_labels(&input.labels)?;
        let labels_json = encode_meaning_labels(&labels)?;
        let valid_from =
            validate_optional_meaning_label(input.valid_from.as_deref(), "Valid from")?;
        let valid_to = validate_optional_meaning_label(input.valid_to.as_deref(), "Valid to")?;
        let frame_id = input.frame_id.trim().to_string();
        if frame_id.is_empty() {
            return Err(CoreError::Validation(
                "Choose an active narrative frame.".to_string(),
            ));
        }
        let timeline_id = clean_optional(input.timeline_id.as_deref());
        let mut seen = HashSet::new();
        let mut targets = Vec::with_capacity(input.targets.len());
        for target in &input.targets {
            targets.push(target.clone());
        }
        for target in &targets {
            let id = target.id.trim().to_string();
            if !seen.insert((target.kind.as_str(), id)) {
                return Err(CoreError::Validation(
                    "Each target can be linked only once.".to_string(),
                ));
            }
        }
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let new_id = MeaningRecordId::new().to_string();
        let (record_id, created) = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            require_active_frame(&transaction, &project_id, &frame_id)?;
            if let Some(timeline_id) = timeline_id.as_deref() {
                require_active_timeline(&transaction, &project_id, timeline_id)?;
            }
            let mut resolved_targets = Vec::with_capacity(targets.len());
            for target in &targets {
                let id = require_active_target(&transaction, &project_id, target)?;
                resolved_targets.push((target.kind, id));
            }
            let (record_id, created) = if let Some(record_id) = input.meaning_record_id.as_deref() {
                let existing: Option<(Option<String>, String)> = transaction
                    .query_row(
                        "SELECT archived_at, review_status FROM meaning_records
                         WHERE id = ?1 AND project_id = ?2;",
                        params![record_id, project_id],
                        |row| Ok((row.get(0)?, row.get(1)?)),
                    )
                    .optional()?;
                ensure_mutable_meaning(existing)?;
                transaction.execute(
                    "UPDATE meaning_records
                     SET kind = ?1, title = ?2, statement = ?3, labels = ?4,
                         frame_id = ?5, timeline_id = ?6, valid_from = ?7, valid_to = ?8,
                         certainty = ?9, review_status = 'unreviewed', review_note = '',
                         reviewed_at = NULL, updated_at = ?10
                     WHERE id = ?11 AND project_id = ?12;",
                    params![
                        input.kind.as_str(),
                        title,
                        statement,
                        labels_json,
                        frame_id,
                        timeline_id,
                        valid_from,
                        valid_to,
                        input.certainty.as_str(),
                        now,
                        record_id,
                        project_id
                    ],
                )?;
                (record_id.to_string(), false)
            } else {
                transaction.execute(
                    "INSERT INTO meaning_records
                        (id, project_id, kind, title, statement, labels, frame_id, timeline_id,
                         valid_from, valid_to, certainty, review_status, review_note,
                         reviewed_at, archived_at, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 'unreviewed', '',
                             NULL, NULL, ?12, ?12);",
                    params![
                        new_id,
                        project_id,
                        input.kind.as_str(),
                        title,
                        statement,
                        labels_json,
                        frame_id,
                        timeline_id,
                        valid_from,
                        valid_to,
                        input.certainty.as_str(),
                        now
                    ],
                )?;
                (new_id, true)
            };
            transaction.execute(
                "DELETE FROM meaning_record_targets
                 WHERE meaning_record_id = ?1 AND project_id = ?2;",
                params![record_id, project_id],
            )?;
            for (kind, target_id) in resolved_targets {
                transaction.execute(
                    "INSERT INTO meaning_record_targets
                        (id, project_id, meaning_record_id, target_kind, target_id, created_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6);",
                    params![
                        MeaningRecordId::new().to_string(),
                        project_id,
                        record_id,
                        kind.as_str(),
                        target_id,
                        now
                    ],
                )?;
            }
            transaction.commit()?;
            Ok((record_id, created))
        })?;
        let _ = self.record_audit(
            if created {
                "meaning_record.created"
            } else {
                "meaning_record.updated"
            },
            Some("meaning_record"),
            Some(&record_id),
            serde_json::json!({
                "kind": input.kind.as_str(),
                "targetCount": targets.len(),
                "created": created
            }),
        );
        self.load_meaning_record(&record_id)
    }

    pub fn review_meaning_record(
        &self,
        input: ReviewMeaningRecordInput,
    ) -> CoreResult<MeaningRecord> {
        let note = validate_review_note(input.note.as_deref())?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let reviewed_at = input.status.is_reviewed().then_some(now.as_str());
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let row: Option<(Option<String>, String)> = transaction
                .query_row(
                    "SELECT archived_at, review_status FROM meaning_records
                     WHERE id = ?1 AND project_id = ?2;",
                    params![input.meaning_record_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?;
            ensure_mutable_meaning(row)?;
            transaction.execute(
                "UPDATE meaning_records
                 SET review_status = ?1, review_note = ?2, reviewed_at = ?3, updated_at = ?4
                 WHERE id = ?5 AND project_id = ?6;",
                params![
                    input.status.as_str(),
                    note,
                    reviewed_at,
                    now,
                    input.meaning_record_id,
                    project_id
                ],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "meaning_record.reviewed",
            Some("meaning_record"),
            Some(&input.meaning_record_id),
            serde_json::json!({ "status": input.status.as_str() }),
        );
        self.load_meaning_record(&input.meaning_record_id)
    }

    pub fn archive_meaning_record(&self, meaning_record_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let archived_at: Option<Option<String>> = transaction
                .query_row(
                    "SELECT archived_at FROM meaning_records
                     WHERE id = ?1 AND project_id = ?2;",
                    params![meaning_record_id, project_id],
                    |row| row.get(0),
                )
                .optional()?;
            let Some(archived_at) = archived_at else {
                return Err(CoreError::Validation(
                    "That meaning record no longer exists in this project.".to_string(),
                ));
            };
            if archived_at.is_some() {
                return Err(CoreError::Validation(
                    "That meaning record is already archived.".to_string(),
                ));
            }
            transaction.execute(
                "UPDATE meaning_records
                 SET archived_at = ?1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3;",
                params![now, meaning_record_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "meaning_record.archived",
            Some("meaning_record"),
            Some(meaning_record_id),
            serde_json::json!({}),
        );
        Ok(())
    }

    pub fn link_meaning_record_evidence(
        &self,
        input: LinkMeaningRecordEvidenceInput,
    ) -> CoreResult<MeaningRecord> {
        self.ensure_meaning_mutable(&input.meaning_record_id)?;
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
                 FROM meaning_record_evidence re
                 JOIN evidence e ON e.id = re.evidence_id AND e.project_id = re.project_id
                 WHERE re.project_id = ?1 AND re.meaning_record_id = ?2
                   AND e.document_id = ?3 AND e.revision_id = ?4 AND e.block_index = ?5
                   AND e.char_start IS ?6 AND e.char_end IS ?7;",
                params![
                    project_id,
                    input.meaning_record_id,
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
                    "That source passage is already attached to this meaning record.".to_string(),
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
                "INSERT INTO meaning_record_evidence
                    (project_id, meaning_record_id, evidence_id, created_at)
                 VALUES (?1, ?2, ?3, ?4);",
                params![project_id, input.meaning_record_id, evidence_id, now],
            )?;
            transaction.execute(
                "UPDATE meaning_records SET updated_at = ?1 WHERE id = ?2 AND project_id = ?3;",
                params![now, input.meaning_record_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "meaning_record.evidence_linked",
            Some("meaning_record"),
            Some(&input.meaning_record_id),
            serde_json::json!({
                "documentId": input.document_id,
                "revisionId": input.revision_id,
                "blockIndex": input.block_index
            }),
        );
        self.load_meaning_record(&input.meaning_record_id)
    }

    pub fn unlink_meaning_record_evidence(
        &self,
        meaning_record_id: &str,
        evidence_id: &str,
    ) -> CoreResult<MeaningRecord> {
        self.ensure_meaning_mutable(meaning_record_id)?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let removed = transaction.execute(
                "DELETE FROM meaning_record_evidence
                 WHERE project_id = ?1 AND meaning_record_id = ?2 AND evidence_id = ?3;",
                params![project_id, meaning_record_id, evidence_id],
            )?;
            if removed == 0 {
                return Err(CoreError::Validation(
                    "That evidence is not linked to this meaning record.".to_string(),
                ));
            }
            cleanup_orphaned_evidence(&transaction, &project_id, evidence_id)?;
            transaction.execute(
                "UPDATE meaning_records SET updated_at = ?1 WHERE id = ?2 AND project_id = ?3;",
                params![now, meaning_record_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "meaning_record.evidence_unlinked",
            Some("meaning_record"),
            Some(meaning_record_id),
            serde_json::json!({ "evidenceId": evidence_id }),
        );
        self.load_meaning_record(meaning_record_id)
    }

    fn load_meaning_record(&self, meaning_record_id: &str) -> CoreResult<MeaningRecord> {
        let project_id = self.manifest.project_id.to_string();
        let row = self.database.with_reader(|connection| {
            let sql = format!(
                "{MEANING_SELECT}
                 WHERE mr.project_id = ?1 AND mr.id = ?2;"
            );
            let row = connection
                .query_row(
                    &sql,
                    params![project_id, meaning_record_id],
                    read_meaning_row,
                )
                .optional()?;
            Ok(row)
        })?;
        let Some(row) = row else {
            return Err(CoreError::Validation(
                "That meaning record no longer exists in this project.".to_string(),
            ));
        };
        self.build_meaning_record(row)
    }

    fn build_meaning_record(&self, row: MeaningRow) -> CoreResult<MeaningRecord> {
        let project_id = self.manifest.project_id.to_string();
        let targets = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT t.target_kind, t.target_id,
                        CASE t.target_kind
                          WHEN 'document' THEN COALESCE((SELECT title FROM documents
                            WHERE id = t.target_id AND project_id = t.project_id), '')
                          WHEN 'scene' THEN COALESCE((SELECT title FROM scenes
                            WHERE id = t.target_id AND project_id = t.project_id), '')
                          ELSE COALESCE((SELECT title FROM events
                            WHERE id = t.target_id AND project_id = t.project_id), '')
                        END,
                        CASE t.target_kind
                          WHEN 'document' THEN COALESCE((SELECT status = 'archived' FROM documents
                            WHERE id = t.target_id AND project_id = t.project_id), 0)
                          WHEN 'scene' THEN COALESCE((SELECT archived_at IS NOT NULL FROM scenes
                            WHERE id = t.target_id AND project_id = t.project_id), 0)
                          ELSE COALESCE((SELECT archived_at IS NOT NULL FROM events
                            WHERE id = t.target_id AND project_id = t.project_id), 0)
                        END
                 FROM meaning_record_targets t
                 WHERE t.project_id = ?1 AND t.meaning_record_id = ?2
                 ORDER BY t.target_kind ASC, 3 COLLATE NOCASE ASC, t.target_id ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id, row.id], |target_row| {
                    Ok((
                        target_row.get::<_, String>(0)?,
                        target_row.get::<_, String>(1)?,
                        target_row.get::<_, String>(2)?,
                        target_row.get::<_, i64>(3)? != 0,
                    ))
                })?
                .collect::<Result<Vec<_>, _>>()?;
            let mut targets = Vec::with_capacity(rows.len());
            for (kind, id, title, archived) in rows {
                targets.push(MeaningTarget {
                    kind: MeaningTargetKind::parse(&kind)?,
                    id,
                    title,
                    archived,
                });
            }
            Ok(targets)
        })?;
        let evidence = self.load_joined_evidence("meaning_record_evidence", &row.id)?;
        Ok(MeaningRecord {
            id: row.id,
            kind: MeaningRecordKind::parse(&row.kind)?,
            title: row.title,
            statement: row.statement,
            labels: decode_meaning_labels(&row.labels)?,
            frame_id: row.frame_id,
            frame_label: row.frame_label,
            timeline_id: row.timeline_id,
            timeline_label: row.timeline_label,
            valid_from: row.valid_from,
            valid_to: row.valid_to,
            certainty: WorldRuleCertainty::parse(&row.certainty)?,
            review_status: FactReviewStatus::parse(&row.review_status)?,
            review_note: row.review_note,
            reviewed_at: row.reviewed_at,
            archived_at: row.archived_at,
            created_at: row.created_at,
            updated_at: row.updated_at,
            targets,
            evidence,
        })
    }
}

#[cfg(test)]
mod tests;

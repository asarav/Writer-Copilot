//! Deterministic continuity scans and author review.
//!
//! A scan derives findings from confirmed facts, scenes, and events in one
//! write transaction. Findings never edit canon or manuscript text. Reviewed
//! findings survive rescans; unreviewed findings follow the current records.

use std::collections::{HashMap, HashSet};

use rusqlite::{Connection, OptionalExtension, Row, params};

use crate::application::project_service::ProjectSession;
use crate::domain::continuity::{
    ContinuityRecordKind, ContinuityRule, ContinuityStatus, EventCandidate, FactCandidate,
    FindingDraft, SceneCandidate, SceneEventLink, generate_findings,
};
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::{ContinuityFindingId, EventId};
use crate::domain::narrative::{
    FactFrame, block_text_at, excerpt_for_range, excerpt_hash, validate_review_note,
};
use crate::domain::project::now_rfc3339;
use crate::dto::{
    ContinuityFinding, ContinuityFindingCounts, ContinuityFindingList, ContinuityPassage,
    ContinuitySide, ListContinuityFindingsInput, ResolveContinuityFindingInput,
    ScanContinuityResult,
};
use crate::infrastructure::revision_store::read_revision;

const DEFAULT_LIMIT: u32 = 50;
const MAX_LIMIT: u32 = 100;
const MAX_SCENE_EXCERPT_CHARS: usize = 500;

struct FindingRow {
    id: String,
    rule: String,
    status: String,
    title: String,
    explanation: String,
    record_a_kind: String,
    record_a_id: String,
    record_b_kind: String,
    record_b_id: String,
    review_note: String,
    created_at: String,
    updated_at: String,
    reviewed_at: Option<String>,
}

struct ExistingFinding {
    id: String,
    fingerprint: String,
    rule: String,
    status: String,
    title: String,
    explanation: String,
    record_a_kind: String,
    record_a_id: String,
    record_b_kind: String,
    record_b_id: String,
}

struct EvidenceRow {
    id: String,
    document_id: String,
    document_title: String,
    revision_id: String,
    revision_number: u32,
    block_index: u32,
    char_start: Option<u32>,
    char_end: Option<u32>,
    excerpt: String,
    excerpt_hash: String,
}

struct FactSideRow {
    review_status: String,
    subject_name: Option<String>,
    subject_status: Option<String>,
    predicate: String,
    object_entity_id: Option<String>,
    object_name: Option<String>,
    object_status: Option<String>,
    object_value: Option<String>,
    frame: String,
    timeline: Option<String>,
}

struct SceneSideRow {
    review_status: String,
    archived_at: Option<String>,
    title: String,
    summary: String,
    document_id: String,
    document_title: Option<String>,
    document_status: Option<String>,
    document_current_revision_id: Option<String>,
    revision_id: String,
    revision_number: Option<u32>,
    revision_storage_path: Option<String>,
    start_block: u32,
    end_block: u32,
    frame_id: String,
    timeline_id: Option<String>,
}

struct EventSideRow {
    review_status: String,
    archived_at: Option<String>,
    title: String,
    summary: String,
    time_label: Option<String>,
    frame_id: String,
    timeline_id: Option<String>,
}

impl ProjectSession {
    pub fn scan_continuity(&self) -> CoreResult<ScanContinuityResult> {
        let project_id = self.manifest.project_id.to_string();
        let facts = self
            .database
            .with_reader(|connection| load_fact_candidates(connection, &project_id))?;
        let scenes = self
            .database
            .with_reader(|connection| load_scene_candidates(connection, &project_id))?;
        let events = self
            .database
            .with_reader(|connection| load_event_candidates(connection, &project_id))?;
        let links = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT scene_id, event_id
                 FROM scene_events
                 WHERE project_id = ?1
                 ORDER BY scene_id ASC, event_id ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| {
                    Ok(SceneEventLink {
                        scene_id: row.get(0)?,
                        event_id: row.get(1)?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        let drafts = generate_findings(&facts, &scenes, &events, &links);

        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let now = now_rfc3339();
            let existing = read_existing_findings(&transaction, &project_id)?;
            let mut existing_by_fingerprint: HashMap<String, ExistingFinding> = existing
                .into_iter()
                .map(|finding| (finding.fingerprint.clone(), finding))
                .collect();
            let mut draft_fingerprints: HashSet<String> = HashSet::new();
            let mut created = 0_u32;
            let mut updated = 0_u32;
            let mut unchanged = 0_u32;
            let mut removed = 0_u32;

            for draft in &drafts {
                draft_fingerprints.insert(draft.fingerprint.clone());
                if let Some(current) = existing_by_fingerprint.remove(&draft.fingerprint) {
                    if !matches!(current.status.as_str(), "possible" | "likely") {
                        // Reviewed rows are immutable through scans.
                        continue;
                    }
                    if open_finding_matches(&current, draft) {
                        unchanged += 1;
                        continue;
                    }
                    transaction.execute(
                        "UPDATE continuity_findings
                         SET status = ?1, title = ?2, explanation = ?3,
                             record_a_kind = ?4, record_a_id = ?5,
                             record_b_kind = ?6, record_b_id = ?7,
                             updated_at = ?8
                         WHERE id = ?9 AND project_id = ?10;",
                        params![
                            draft.status.as_str(),
                            draft.title,
                            draft.explanation,
                            draft.record_a_kind.as_str(),
                            draft.record_a_id,
                            draft.record_b_kind.as_str(),
                            draft.record_b_id,
                            now,
                            current.id,
                            project_id
                        ],
                    )?;
                    updated += 1;
                } else {
                    transaction.execute(
                        "INSERT INTO continuity_findings
                            (id, project_id, fingerprint, rule, status, title, explanation,
                             record_a_kind, record_a_id, record_b_kind, record_b_id,
                             review_note, created_at, updated_at, reviewed_at)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11,
                                 '', ?12, ?12, NULL);",
                        params![
                            ContinuityFindingId::new().to_string(),
                            project_id,
                            draft.fingerprint,
                            draft.rule.as_str(),
                            draft.status.as_str(),
                            draft.title,
                            draft.explanation,
                            draft.record_a_kind.as_str(),
                            draft.record_a_id,
                            draft.record_b_kind.as_str(),
                            draft.record_b_id,
                            now
                        ],
                    )?;
                    created += 1;
                }
            }

            for remaining in existing_by_fingerprint.into_values() {
                if !matches!(remaining.status.as_str(), "possible" | "likely") {
                    continue;
                }
                if draft_fingerprints.contains(&remaining.fingerprint) {
                    continue;
                }
                transaction.execute(
                    "DELETE FROM continuity_findings WHERE id = ?1 AND project_id = ?2;",
                    params![remaining.id, project_id],
                )?;
                removed += 1;
            }

            let open = count_open_findings(&transaction, &project_id)?;
            let payload = serde_json::json!({
                "created": created,
                "updated": updated,
                "removed": removed,
                "unchanged": unchanged,
                "open": open,
            });
            transaction.execute(
                "INSERT INTO audit_events
                    (id, project_id, event_type, entity_type, entity_id, payload_json, created_at)
                 VALUES (?1, ?2, 'continuity.scan_completed', 'continuity_finding', NULL, ?3, ?4);",
                params![
                    EventId::new().to_string(),
                    project_id,
                    serde_json::to_string(&payload)?,
                    now,
                ],
            )?;
            transaction.commit()?;
            Ok(ScanContinuityResult {
                created,
                updated,
                removed,
                unchanged,
                open,
            })
        })
    }

    pub fn list_continuity_findings(
        &self,
        input: ListContinuityFindingsInput,
    ) -> CoreResult<ContinuityFindingList> {
        let project_id = self.manifest.project_id.to_string();
        let limit = input.limit.unwrap_or(DEFAULT_LIMIT).clamp(1, MAX_LIMIT);
        let offset = input.offset.unwrap_or(0);
        let rule_text = input.rule.map(ContinuityRule::as_str);
        let status_text = input.status.map(|status| status.as_str());

        let (rows, total, counts) = self.database.with_reader(|connection| {
            let counts = read_counts(connection, &project_id, rule_text)?;
            let total: i64 = connection.query_row(
                "SELECT COUNT(*) FROM continuity_findings
                 WHERE project_id = ?1
                   AND (?2 IS NULL OR rule = ?2)
                   AND (?3 IS NULL
                        OR (?3 = 'open' AND status IN ('possible', 'likely'))
                        OR status = ?3);",
                params![project_id, rule_text, status_text],
                |row| row.get(0),
            )?;
            let mut statement = connection.prepare(
                "SELECT id, rule, status, title, explanation,
                        record_a_kind, record_a_id, record_b_kind, record_b_id,
                        review_note, created_at, updated_at, reviewed_at
                 FROM continuity_findings
                 WHERE project_id = ?1
                   AND (?2 IS NULL OR rule = ?2)
                   AND (?3 IS NULL
                        OR (?3 = 'open' AND status IN ('possible', 'likely'))
                        OR status = ?3)
                 ORDER BY CASE status
                            WHEN 'likely' THEN 0
                            WHEN 'possible' THEN 1
                            WHEN 'confirmed' THEN 2
                            WHEN 'dismissed' THEN 3
                            ELSE 4
                          END,
                          rule ASC, fingerprint ASC, id ASC
                 LIMIT ?4 OFFSET ?5;",
            )?;
            let rows = statement
                .query_map(
                    params![project_id, rule_text, status_text, limit, offset],
                    read_finding_row,
                )?
                .collect::<Result<Vec<_>, _>>()?;
            Ok((rows, i64_to_u32(total), counts))
        })?;

        let mut items = Vec::with_capacity(rows.len());
        for row in rows {
            items.push(self.build_finding(row)?);
        }
        Ok(ContinuityFindingList {
            items,
            total,
            limit,
            offset,
            counts,
        })
    }

    pub fn resolve_continuity_finding(
        &self,
        input: ResolveContinuityFindingInput,
    ) -> CoreResult<ContinuityFinding> {
        let project_id = self.manifest.project_id.to_string();
        let note = validate_review_note(input.note.as_deref())?;
        let action = input.action;
        let finding_id = input.finding_id;

        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let existing: Option<String> = transaction
                .query_row(
                    "SELECT status FROM continuity_findings
                     WHERE id = ?1 AND project_id = ?2;",
                    params![finding_id, project_id],
                    |row| row.get(0),
                )
                .optional()?;
            let Some(status_text) = existing else {
                return Err(CoreError::Validation(
                    "That continuity finding no longer exists in this project.".to_string(),
                ));
            };
            let status = ContinuityStatus::parse(&status_text)?;
            if !status.is_open() {
                return Err(CoreError::Validation(
                    "This continuity finding is already resolved.".to_string(),
                ));
            }
            let new_status = action.result_status();
            let now = now_rfc3339();
            transaction.execute(
                "UPDATE continuity_findings
                 SET status = ?1, review_note = ?2, reviewed_at = ?3, updated_at = ?3
                 WHERE id = ?4 AND project_id = ?5;",
                params![new_status.as_str(), note, now, finding_id, project_id],
            )?;
            let payload = serde_json::json!({
                "id": finding_id,
                "status": new_status.as_str(),
            });
            transaction.execute(
                "INSERT INTO audit_events
                    (id, project_id, event_type, entity_type, entity_id, payload_json, created_at)
                 VALUES (?1, ?2, 'continuity.finding_resolved', 'continuity_finding', ?3, ?4, ?5);",
                params![
                    EventId::new().to_string(),
                    project_id,
                    finding_id,
                    serde_json::to_string(&payload)?,
                    now,
                ],
            )?;
            transaction.commit()?;
            Ok(())
        })?;

        self.load_finding(&project_id, &finding_id)
    }

    fn load_finding(&self, project_id: &str, finding_id: &str) -> CoreResult<ContinuityFinding> {
        let row = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT id, rule, status, title, explanation,
                            record_a_kind, record_a_id, record_b_kind, record_b_id,
                            review_note, created_at, updated_at, reviewed_at
                     FROM continuity_findings
                     WHERE id = ?1 AND project_id = ?2;",
                    params![finding_id, project_id],
                    read_finding_row,
                )
                .optional()
                .map_err(CoreError::from)
        })?;
        let Some(row) = row else {
            return Err(CoreError::Validation(
                "That continuity finding no longer exists in this project.".to_string(),
            ));
        };
        self.build_finding(row)
    }

    fn build_finding(&self, row: FindingRow) -> CoreResult<ContinuityFinding> {
        let rule = ContinuityRule::parse(&row.rule)?;
        let status = ContinuityStatus::parse(&row.status)?;
        let a_kind = ContinuityRecordKind::parse(&row.record_a_kind)?;
        let b_kind = ContinuityRecordKind::parse(&row.record_b_kind)?;
        let side_a = self.build_side(a_kind, &row.record_a_id)?;
        let side_b = self.build_side(b_kind, &row.record_b_id)?;
        let is_stale = side_a.is_stale || side_b.is_stale;
        Ok(ContinuityFinding {
            id: row.id,
            rule,
            status,
            title: row.title,
            explanation: row.explanation,
            record_a_kind: a_kind,
            record_a_id: row.record_a_id,
            record_b_kind: b_kind,
            record_b_id: row.record_b_id,
            side_a,
            side_b,
            review_note: row.review_note,
            created_at: row.created_at,
            updated_at: row.updated_at,
            reviewed_at: row.reviewed_at,
            is_stale,
        })
    }

    fn build_side(&self, kind: ContinuityRecordKind, id: &str) -> CoreResult<ContinuitySide> {
        match kind {
            ContinuityRecordKind::Fact => self.build_fact_side(id),
            ContinuityRecordKind::Scene => self.build_scene_side(id),
            ContinuityRecordKind::Event => self.build_event_side(id),
        }
    }

    fn build_fact_side(&self, id: &str) -> CoreResult<ContinuitySide> {
        let project_id = self.manifest.project_id.to_string();
        let row: Option<FactSideRow> = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT f.review_status, sub.name, sub.status, f.predicate,
                            f.object_entity_id, obj.name, obj.status, f.object_value,
                            f.frame, f.timeline
                     FROM narrative_facts f
                     LEFT JOIN entities sub
                       ON sub.id = f.subject_entity_id AND sub.project_id = f.project_id
                     LEFT JOIN entities obj
                       ON obj.id = f.object_entity_id AND obj.project_id = f.project_id
                     WHERE f.id = ?1 AND f.project_id = ?2;",
                    params![id, project_id],
                    |row| {
                        Ok(FactSideRow {
                            review_status: row.get(0)?,
                            subject_name: row.get(1)?,
                            subject_status: row.get(2)?,
                            predicate: row.get(3)?,
                            object_entity_id: row.get(4)?,
                            object_name: row.get(5)?,
                            object_status: row.get(6)?,
                            object_value: row.get(7)?,
                            frame: row.get(8)?,
                            timeline: row.get(9)?,
                        })
                    },
                )
                .optional()
                .map_err(CoreError::from)
        })?;
        let Some(row) = row else {
            return Ok(missing_side(ContinuityRecordKind::Fact, id));
        };
        let is_stale = row.review_status != "confirmed"
            || row.subject_status.as_deref() != Some("active")
            || (row.object_entity_id.is_some() && row.object_status.as_deref() != Some("active"));
        let value_display = if let Some(name) = row
            .object_name
            .as_deref()
            .filter(|name| !name.trim().is_empty())
        {
            name.to_string()
        } else if let Some(entity_id) = row.object_entity_id.as_deref() {
            entity_id.to_string()
        } else {
            let value = row.object_value.as_deref().unwrap_or("").trim();
            if value.is_empty() {
                "(empty value)".to_string()
            } else {
                value.to_string()
            }
        };
        let title = row
            .subject_name
            .filter(|name| !name.trim().is_empty())
            .unwrap_or_else(|| "Unknown subject".to_string());
        let summary = format!("{}: {}", row.predicate, value_display);
        let frame_label = fact_frame_label(&row.frame);
        let timeline_label = timeline_text_label(row.timeline.as_deref());
        let passages = self.build_evidence_passages("fact_evidence", "fact_id", id)?;
        Ok(ContinuitySide {
            kind: ContinuityRecordKind::Fact,
            id: id.to_string(),
            title,
            summary,
            frame_label,
            timeline_label,
            is_stale,
            passages,
        })
    }

    fn build_scene_side(&self, id: &str) -> CoreResult<ContinuitySide> {
        let project_id = self.manifest.project_id.to_string();
        let row: Option<SceneSideRow> = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT s.review_status, s.archived_at, s.title, s.summary,
                            s.document_id, d.title, d.status, d.current_revision_id,
                            s.revision_id, r.revision_number, r.storage_path,
                            s.start_block, s.end_block, s.frame_id, s.timeline_id
                     FROM scenes s
                     LEFT JOIN documents d
                       ON d.id = s.document_id AND d.project_id = s.project_id
                     LEFT JOIN revisions r
                       ON r.id = s.revision_id AND r.document_id = s.document_id
                      AND r.project_id = s.project_id
                     WHERE s.id = ?1 AND s.project_id = ?2;",
                    params![id, project_id],
                    |row| {
                        Ok(SceneSideRow {
                            review_status: row.get(0)?,
                            archived_at: row.get(1)?,
                            title: row.get(2)?,
                            summary: row.get(3)?,
                            document_id: row.get(4)?,
                            document_title: row.get(5)?,
                            document_status: row.get(6)?,
                            document_current_revision_id: row.get(7)?,
                            revision_id: row.get(8)?,
                            revision_number: optional_u32(row, 9)?,
                            revision_storage_path: row.get(10)?,
                            start_block: count_u32(row, 11)?,
                            end_block: count_u32(row, 12)?,
                            frame_id: row.get(13)?,
                            timeline_id: row.get(14)?,
                        })
                    },
                )
                .optional()
                .map_err(CoreError::from)
        })?;
        let Some(row) = row else {
            return Ok(missing_side(ContinuityRecordKind::Scene, id));
        };
        let is_stale = row.review_status != "confirmed"
            || row.archived_at.is_some()
            || row.document_status.as_deref() != Some("active");
        let document_title = row
            .document_title
            .clone()
            .filter(|title| !title.trim().is_empty())
            .unwrap_or_else(|| "Unknown document".to_string());
        let summary = if row.summary.trim().is_empty() {
            format!(
                "Blocks {} to {} in {}",
                row.start_block, row.end_block, document_title
            )
        } else {
            row.summary.clone()
        };
        let frame_label = self.frame_label(&row.frame_id)?;
        let timeline_label = self.timeline_label(row.timeline_id.as_deref())?;
        let (is_current_revision, is_passage_stale, stale_reason, excerpt) =
            self.evaluate_scene_passage(&row);
        let passage = ContinuityPassage {
            document_id: row.document_id.clone(),
            document_title,
            revision_id: row.revision_id.clone(),
            revision_number: row.revision_number.unwrap_or(0),
            block_index: row.start_block,
            end_block: Some(row.end_block),
            char_start: None,
            char_end: None,
            excerpt,
            is_current_revision,
            is_stale: is_passage_stale,
            stale_reason,
        };
        Ok(ContinuitySide {
            kind: ContinuityRecordKind::Scene,
            id: id.to_string(),
            title: row.title,
            summary,
            frame_label,
            timeline_label,
            is_stale,
            passages: vec![passage],
        })
    }

    fn build_event_side(&self, id: &str) -> CoreResult<ContinuitySide> {
        let project_id = self.manifest.project_id.to_string();
        let row: Option<EventSideRow> = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT review_status, archived_at, title, summary, time_label,
                            frame_id, timeline_id
                     FROM events
                     WHERE id = ?1 AND project_id = ?2;",
                    params![id, project_id],
                    |row| {
                        Ok(EventSideRow {
                            review_status: row.get(0)?,
                            archived_at: row.get(1)?,
                            title: row.get(2)?,
                            summary: row.get(3)?,
                            time_label: row.get(4)?,
                            frame_id: row.get(5)?,
                            timeline_id: row.get(6)?,
                        })
                    },
                )
                .optional()
                .map_err(CoreError::from)
        })?;
        let Some(row) = row else {
            return Ok(missing_side(ContinuityRecordKind::Event, id));
        };
        let is_stale = row.review_status != "confirmed" || row.archived_at.is_some();
        let summary = if !row.summary.trim().is_empty() {
            row.summary
        } else if let Some(label) = row
            .time_label
            .as_deref()
            .filter(|label| !label.trim().is_empty())
        {
            label.to_string()
        } else {
            "No summary.".to_string()
        };
        let frame_label = self.frame_label(&row.frame_id)?;
        let timeline_label = self.timeline_label(row.timeline_id.as_deref())?;
        let passages = self.build_evidence_passages("event_evidence", "event_id", id)?;
        Ok(ContinuitySide {
            kind: ContinuityRecordKind::Event,
            id: id.to_string(),
            title: row.title,
            summary,
            frame_label,
            timeline_label,
            is_stale,
            passages,
        })
    }

    fn build_evidence_passages(
        &self,
        join_table: &str,
        owner_column: &str,
        owner_id: &str,
    ) -> CoreResult<Vec<ContinuityPassage>> {
        let (join_table, owner_column) = match (join_table, owner_column) {
            ("fact_evidence", "fact_id") => ("fact_evidence", "fact_id"),
            ("event_evidence", "event_id") => ("event_evidence", "event_id"),
            _ => {
                return Err(CoreError::Internal(
                    "Unknown evidence link table.".to_string(),
                ));
            }
        };
        let project_id = self.manifest.project_id.to_string();
        let rows = self.database.with_reader(|connection| {
            let sql = format!(
                "SELECT e.id, e.document_id, d.title, e.revision_id, r.revision_number,
                        e.block_index, e.char_start, e.char_end, e.excerpt, e.excerpt_hash
                 FROM evidence e
                 JOIN {join_table} link
                   ON link.evidence_id = e.id AND link.{owner_column} = ?1
                 JOIN documents d
                   ON d.id = e.document_id AND d.project_id = e.project_id
                 JOIN revisions r
                   ON r.id = e.revision_id AND r.document_id = e.document_id
                  AND r.project_id = e.project_id
                 WHERE e.project_id = ?2
                 ORDER BY e.created_at ASC, e.id ASC;"
            );
            let mut statement = connection.prepare(&sql)?;
            let rows = statement
                .query_map(params![owner_id, project_id], |row| {
                    Ok(EvidenceRow {
                        id: row.get(0)?,
                        document_id: row.get(1)?,
                        document_title: row.get(2)?,
                        revision_id: row.get(3)?,
                        revision_number: count_u32(row, 4)?,
                        block_index: count_u32(row, 5)?,
                        char_start: row.get(6)?,
                        char_end: row.get(7)?,
                        excerpt: row.get(8)?,
                        excerpt_hash: row.get(9)?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        let mut passages = Vec::with_capacity(rows.len());
        for row in rows {
            let (is_current_revision, is_stale, stale_reason) = self.evaluate_evidence_anchor(&row);
            passages.push(ContinuityPassage {
                document_id: row.document_id.clone(),
                document_title: row.document_title.clone(),
                revision_id: row.revision_id.clone(),
                revision_number: row.revision_number,
                block_index: row.block_index,
                end_block: None,
                char_start: row.char_start,
                char_end: row.char_end,
                excerpt: row.excerpt.clone(),
                is_current_revision,
                is_stale,
                stale_reason,
            });
        }
        Ok(passages)
    }

    fn evaluate_evidence_anchor(&self, row: &EvidenceRow) -> (bool, bool, Option<String>) {
        let project_id = self.manifest.project_id.to_string();
        let info: Option<(String, Option<String>, Option<String>)> =
            match self.database.with_reader(|connection| {
                connection
                    .query_row(
                        "SELECT d.status, d.current_revision_id, r.storage_path
                         FROM evidence e
                         JOIN documents d
                           ON d.id = e.document_id AND d.project_id = e.project_id
                         JOIN revisions r
                           ON r.id = e.revision_id AND r.document_id = e.document_id
                          AND r.project_id = e.project_id
                         WHERE e.id = ?1 AND e.project_id = ?2;",
                        params![row.id, project_id],
                        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                    )
                    .optional()
                    .map_err(CoreError::from)
            }) {
                Ok(value) => value,
                Err(_) => {
                    return (
                        false,
                        true,
                        Some("The source metadata could not be read.".to_string()),
                    );
                }
            };
        let Some((status, current_revision, storage_path)) = info else {
            return (
                false,
                true,
                Some("The source document or revision is missing.".to_string()),
            );
        };
        let is_current_revision = current_revision.as_deref() == Some(row.revision_id.as_str());
        if status != "active" {
            return (
                is_current_revision,
                true,
                Some("The source document is archived.".to_string()),
            );
        }
        if !is_current_revision {
            return (
                false,
                true,
                Some("The document has a newer revision.".to_string()),
            );
        }
        let Some(storage_path) = storage_path else {
            return (
                is_current_revision,
                true,
                Some("The source revision is missing.".to_string()),
            );
        };
        let envelope = match read_revision(&self.paths, &storage_path, &row.document_id) {
            Ok(envelope) => envelope,
            Err(_) => {
                return (
                    is_current_revision,
                    true,
                    Some("The source revision could not be read.".to_string()),
                );
            }
        };
        let Some(block) = block_text_at(&envelope.content, row.block_index as usize) else {
            return (
                is_current_revision,
                true,
                Some("The anchored block no longer exists.".to_string()),
            );
        };
        let actual = match excerpt_for_range(&block, row.char_start, row.char_end) {
            Ok(value) => value,
            Err(_) => {
                return (
                    is_current_revision,
                    true,
                    Some("The anchored range is outside the block.".to_string()),
                );
            }
        };
        if actual != row.excerpt || excerpt_hash(&actual) != row.excerpt_hash {
            return (
                is_current_revision,
                true,
                Some("The source text changed.".to_string()),
            );
        }
        (true, false, None)
    }

    fn evaluate_scene_passage(&self, row: &SceneSideRow) -> (bool, bool, Option<String>, String) {
        let is_current_revision =
            row.document_current_revision_id.as_deref() == Some(row.revision_id.as_str());
        if row.document_status.is_none() || row.revision_number.is_none() {
            return (
                false,
                true,
                Some("The source document or revision is missing.".to_string()),
                String::new(),
            );
        }
        if row.document_status.as_deref() != Some("active") {
            return (
                is_current_revision,
                true,
                Some("The source document is archived.".to_string()),
                String::new(),
            );
        }
        if !is_current_revision {
            return (
                false,
                true,
                Some("The document has a newer revision.".to_string()),
                String::new(),
            );
        }
        let Some(storage_path) = row.revision_storage_path.as_deref() else {
            return (
                is_current_revision,
                true,
                Some("The source revision is missing.".to_string()),
                String::new(),
            );
        };
        let envelope = match read_revision(&self.paths, storage_path, &row.document_id) {
            Ok(envelope) => envelope,
            Err(_) => {
                return (
                    is_current_revision,
                    true,
                    Some("The source revision could not be read.".to_string()),
                    String::new(),
                );
            }
        };
        let mut pieces = Vec::new();
        for index in row.start_block..=row.end_block {
            let Some(text) = block_text_at(&envelope.content, index as usize) else {
                return (
                    is_current_revision,
                    true,
                    Some("The anchored block range no longer exists.".to_string()),
                    String::new(),
                );
            };
            pieces.push(text);
        }
        let excerpt = truncate_excerpt(&pieces.join("\n\n"), MAX_SCENE_EXCERPT_CHARS);
        (is_current_revision, false, None, excerpt)
    }

    fn frame_label(&self, frame_id: &str) -> CoreResult<String> {
        if frame_id.trim().is_empty() {
            return Ok("Unknown frame".to_string());
        }
        let project_id = self.manifest.project_id.to_string();
        let label: Option<String> = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT label FROM narrative_frames
                     WHERE id = ?1 AND project_id = ?2;",
                    params![frame_id, project_id],
                    |row| row.get(0),
                )
                .optional()
                .map_err(CoreError::from)
        })?;
        Ok(label
            .filter(|value| !value.trim().is_empty())
            .unwrap_or_else(|| "Unknown frame".to_string()))
    }

    fn timeline_label(&self, timeline_id: Option<&str>) -> CoreResult<String> {
        let Some(timeline_id) = timeline_id.filter(|value| !value.trim().is_empty()) else {
            return Ok("No timeline".to_string());
        };
        let project_id = self.manifest.project_id.to_string();
        let label: Option<String> = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT label FROM narrative_timelines
                     WHERE id = ?1 AND project_id = ?2;",
                    params![timeline_id, project_id],
                    |row| row.get(0),
                )
                .optional()
                .map_err(CoreError::from)
        })?;
        Ok(label
            .filter(|value| !value.trim().is_empty())
            .unwrap_or_else(|| "Unknown timeline".to_string()))
    }
}

fn load_fact_candidates(
    connection: &Connection,
    project_id: &str,
) -> CoreResult<Vec<FactCandidate>> {
    let mut statement = connection.prepare(
        "SELECT f.id, f.subject_entity_id, sub.name, f.predicate,
                f.object_entity_id, obj.name, f.object_value,
                f.frame, f.timeline, f.valid_from, f.valid_to
         FROM narrative_facts f
         JOIN entities sub
           ON sub.id = f.subject_entity_id AND sub.project_id = f.project_id
          AND sub.status = 'active'
         LEFT JOIN entities obj
           ON obj.id = f.object_entity_id AND obj.project_id = f.project_id
          AND obj.status = 'active'
         WHERE f.project_id = ?1
           AND f.review_status = 'confirmed'
           AND (f.object_entity_id IS NULL OR obj.id IS NOT NULL)
         ORDER BY f.id ASC;",
    )?;
    let rows = statement
        .query_map(params![project_id], |row| {
            Ok(FactCandidate {
                id: row.get(0)?,
                subject_id: row.get(1)?,
                subject_name: row.get(2)?,
                predicate: row.get(3)?,
                object_entity_id: row.get(4)?,
                object_entity_name: row.get(5)?,
                object_value: row.get(6)?,
                frame: row.get(7)?,
                timeline: row.get(8)?,
                valid_from: row.get(9)?,
                valid_to: row.get(10)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

fn load_scene_candidates(
    connection: &Connection,
    project_id: &str,
) -> CoreResult<Vec<SceneCandidate>> {
    let mut statement = connection.prepare(
        "SELECT s.id, s.title, loc.id, loc.name, s.frame_id, s.timeline_id
         FROM scenes s
         JOIN documents d
           ON d.id = s.document_id AND d.project_id = s.project_id
          AND d.status = 'active'
         LEFT JOIN entities loc
           ON loc.id = s.location_entity_id AND loc.project_id = s.project_id
          AND loc.status = 'active'
         WHERE s.project_id = ?1
           AND s.review_status = 'confirmed'
           AND s.archived_at IS NULL
         ORDER BY s.id ASC;",
    )?;
    let rows = statement
        .query_map(params![project_id], |row| {
            Ok(SceneCandidate {
                id: row.get(0)?,
                title: row.get(1)?,
                location_id: row.get(2)?,
                location_name: row.get(3)?,
                frame_id: row.get(4)?,
                timeline_id: row.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

fn load_event_candidates(
    connection: &Connection,
    project_id: &str,
) -> CoreResult<Vec<EventCandidate>> {
    let mut participants_by_event: HashMap<String, Vec<(String, String)>> = HashMap::new();
    {
        let mut statement = connection.prepare(
            "SELECT ep.event_id, e.id, e.name
             FROM event_participants ep
             JOIN entities e
               ON e.id = ep.entity_id AND e.project_id = ep.project_id
              AND e.status = 'active'
             WHERE ep.project_id = ?1
             ORDER BY ep.event_id ASC, e.name COLLATE NOCASE ASC, e.id ASC;",
        )?;
        let rows = statement
            .query_map(params![project_id], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    (row.get::<_, String>(1)?, row.get::<_, String>(2)?),
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        for (event_id, participant) in rows {
            participants_by_event
                .entry(event_id)
                .or_default()
                .push(participant);
        }
    }

    let mut statement = connection.prepare(
        "SELECT e.id, e.title, loc.id, loc.name, e.frame_id, e.timeline_id,
                e.valid_from, e.valid_to
         FROM events e
         LEFT JOIN entities loc
           ON loc.id = e.location_entity_id AND loc.project_id = e.project_id
          AND loc.status = 'active'
         WHERE e.project_id = ?1
           AND e.review_status = 'confirmed'
           AND e.archived_at IS NULL
         ORDER BY e.id ASC;",
    )?;
    let rows = statement
        .query_map(params![project_id], |row| {
            let id: String = row.get(0)?;
            Ok(EventCandidate {
                participants: participants_by_event.get(&id).cloned().unwrap_or_default(),
                id,
                title: row.get(1)?,
                location_id: row.get(2)?,
                location_name: row.get(3)?,
                frame_id: row.get(4)?,
                timeline_id: row.get(5)?,
                valid_from: row.get(6)?,
                valid_to: row.get(7)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

fn read_existing_findings(
    connection: &Connection,
    project_id: &str,
) -> CoreResult<Vec<ExistingFinding>> {
    let mut statement = connection.prepare(
        "SELECT id, fingerprint, rule, status, title, explanation,
                record_a_kind, record_a_id, record_b_kind, record_b_id
         FROM continuity_findings
         WHERE project_id = ?1;",
    )?;
    let rows = statement
        .query_map(params![project_id], |row| {
            Ok(ExistingFinding {
                id: row.get(0)?,
                fingerprint: row.get(1)?,
                rule: row.get(2)?,
                status: row.get(3)?,
                title: row.get(4)?,
                explanation: row.get(5)?,
                record_a_kind: row.get(6)?,
                record_a_id: row.get(7)?,
                record_b_kind: row.get(8)?,
                record_b_id: row.get(9)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

fn open_finding_matches(existing: &ExistingFinding, draft: &FindingDraft) -> bool {
    existing.rule == draft.rule.as_str()
        && existing.status == draft.status.as_str()
        && existing.title == draft.title
        && existing.explanation == draft.explanation
        && existing.record_a_kind == draft.record_a_kind.as_str()
        && existing.record_a_id == draft.record_a_id
        && existing.record_b_kind == draft.record_b_kind.as_str()
        && existing.record_b_id == draft.record_b_id
}

fn count_open_findings(connection: &Connection, project_id: &str) -> CoreResult<u32> {
    let count: i64 = connection.query_row(
        "SELECT COUNT(*) FROM continuity_findings
         WHERE project_id = ?1 AND status IN ('possible', 'likely');",
        params![project_id],
        |row| row.get(0),
    )?;
    Ok(i64_to_u32(count))
}

fn read_counts(
    connection: &Connection,
    project_id: &str,
    rule_text: Option<&str>,
) -> CoreResult<ContinuityFindingCounts> {
    connection
        .query_row(
            "SELECT
                COALESCE(SUM(CASE WHEN status IN ('possible', 'likely') THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN status = 'possible' THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN status = 'likely' THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN status = 'dismissed' THEN 1 ELSE 0 END), 0)
             FROM continuity_findings
             WHERE project_id = ?1 AND (?2 IS NULL OR rule = ?2);",
            params![project_id, rule_text],
            |row| {
                Ok(ContinuityFindingCounts {
                    open: i64_to_u32(row.get(0)?),
                    possible: i64_to_u32(row.get(1)?),
                    likely: i64_to_u32(row.get(2)?),
                    confirmed: i64_to_u32(row.get(3)?),
                    dismissed: i64_to_u32(row.get(4)?),
                })
            },
        )
        .map_err(CoreError::from)
}

fn read_finding_row(row: &Row<'_>) -> rusqlite::Result<FindingRow> {
    Ok(FindingRow {
        id: row.get(0)?,
        rule: row.get(1)?,
        status: row.get(2)?,
        title: row.get(3)?,
        explanation: row.get(4)?,
        record_a_kind: row.get(5)?,
        record_a_id: row.get(6)?,
        record_b_kind: row.get(7)?,
        record_b_id: row.get(8)?,
        review_note: row.get(9)?,
        created_at: row.get(10)?,
        updated_at: row.get(11)?,
        reviewed_at: row.get(12)?,
    })
}

fn missing_side(kind: ContinuityRecordKind, id: &str) -> ContinuitySide {
    let kind_label = match kind {
        ContinuityRecordKind::Fact => "fact",
        ContinuityRecordKind::Scene => "scene",
        ContinuityRecordKind::Event => "event",
    };
    ContinuitySide {
        kind,
        id: id.to_string(),
        title: format!("Missing {kind_label}"),
        summary: "This record no longer exists in the project.".to_string(),
        frame_label: "Unknown frame".to_string(),
        timeline_label: "No timeline".to_string(),
        is_stale: true,
        passages: Vec::new(),
    }
}

fn fact_frame_label(frame: &str) -> String {
    match FactFrame::parse(frame) {
        Ok(FactFrame::Objective) => "Objective".to_string(),
        Ok(FactFrame::Narrator) => "Narrator".to_string(),
        Ok(FactFrame::Character) => "Character".to_string(),
        Ok(FactFrame::Legend) => "Legend".to_string(),
        Ok(FactFrame::Dream) => "Dream".to_string(),
        Ok(FactFrame::Vision) => "Vision".to_string(),
        Ok(FactFrame::Hypothetical) => "Hypothetical".to_string(),
        Ok(FactFrame::Forged) => "Forged".to_string(),
        Ok(FactFrame::Embedded) => "Embedded".to_string(),
        Ok(FactFrame::ReaderInference) => "Reader inference".to_string(),
        Ok(FactFrame::Unresolved) => "Unresolved".to_string(),
        Err(_) => frame.to_string(),
    }
}

fn timeline_text_label(timeline: Option<&str>) -> String {
    let Some(value) = timeline.map(str::trim).filter(|value| !value.is_empty()) else {
        return "No timeline".to_string();
    };
    value.to_string()
}

fn truncate_excerpt(text: &str, max_chars: usize) -> String {
    let trimmed = text.trim();
    let mut chars = trimmed.chars();
    let collected: String = chars.by_ref().take(max_chars).collect();
    if chars.next().is_some() {
        format!("{}...", collected.trim_end())
    } else {
        collected
    }
}

fn i64_to_u32(value: i64) -> u32 {
    u32::try_from(value).unwrap_or(u32::MAX)
}

fn count_u32(row: &Row<'_>, index: usize) -> rusqlite::Result<u32> {
    let value: i64 = row.get(index)?;
    Ok(i64_to_u32(value))
}

fn optional_u32(row: &Row<'_>, index: usize) -> rusqlite::Result<Option<u32>> {
    let value: Option<i64> = row.get(index)?;
    Ok(value.map(i64_to_u32))
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use crate::application::ProjectService;
    use crate::domain::continuity::{
        ContinuityRecordKind, ContinuityResolutionAction, ContinuityRule, ContinuityStatus,
        ContinuityStatusFilter,
    };
    use crate::domain::narrative::{EntityKind, FactFrame, FactReviewStatus, FactValueType};
    use crate::domain::narrative_structure::TimelineKind;
    use crate::dto::{
        CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateEntityInput,
        CreateEventInput, CreateFactInput, CreateNarrativeTimelineInput, CreateProjectInput,
        CreateSceneInput, LinkEventEvidenceInput, LinkEventParticipantInput, LinkEventSceneInput,
        LinkEvidenceInput, NarrativeOrder, ReviewEventInput, ReviewFactInput, ReviewSceneInput,
    };

    use super::*;

    struct Fixture {
        service: ProjectService,
        project_path: String,
        document_id: String,
        revision_id: String,
        frame_id: String,
        timeline_id: String,
        location_a: String,
        location_b: String,
        actor_id: String,
    }

    fn setup(directory: &Path, name: &str) -> Fixture {
        let service =
            ProjectService::new(directory.join("app-data"), "0.1.0-test").expect("service");
        let summary = service
            .create_project(CreateProjectInput {
                parent_directory: directory.display().to_string(),
                name: name.to_string(),
            })
            .expect("create project");
        let book = service
            .with_session(|session| {
                session.create_book(CreateBookInput {
                    title: "Book One".to_string(),
                })
            })
            .expect("book");
        let document = service
            .with_session(|session| {
                session.create_document(CreateDocumentInput {
                    book_id: book.id,
                    parent_id: None,
                    kind: "chapter".to_string(),
                    title: "One".to_string(),
                })
            })
            .expect("document");
        let revision = service
            .with_session(|session| {
                session.commit_revision(CommitRevisionInput {
                    document_id: document.id.clone(),
                    content_json: serde_json::json!({
                        "type": "doc",
                        "content": [
                            { "type": "paragraph", "content": [{ "type": "text", "text": "Anna enters the hall." }] },
                            { "type": "paragraph", "content": [{ "type": "text", "text": "Rain falls outside." }] },
                            { "type": "paragraph", "content": [{ "type": "text", "text": "The lantern burns low." }] }
                        ]
                    })
                    .to_string(),
                    base_revision_id: None,
                    reason: "manual".to_string(),
                })
            })
            .expect("revision");
        let structure = service
            .with_session(|session| session.get_narrative_structure())
            .expect("structure");
        let timeline = service
            .with_session(|session| {
                session.create_narrative_timeline(CreateNarrativeTimelineInput {
                    parent_id: None,
                    label: "Main line".to_string(),
                    kind: TimelineKind::Story,
                    description: None,
                })
            })
            .expect("timeline");
        let location_a = create_entity(&service, "Hall", EntityKind::Location);
        let location_b = create_entity(&service, "Stable", EntityKind::Location);
        let actor_id = create_entity(&service, "Anna", EntityKind::Character);
        Fixture {
            service,
            project_path: summary.path,
            document_id: document.id,
            revision_id: revision.id,
            frame_id: structure.default_frame_id,
            timeline_id: timeline.id,
            location_a,
            location_b,
            actor_id,
        }
    }

    fn create_entity(service: &ProjectService, name: &str, kind: EntityKind) -> String {
        service
            .with_session(|session| {
                session.create_entity(CreateEntityInput {
                    name: name.to_string(),
                    kind,
                    description: None,
                })
            })
            .expect("entity")
            .id
    }

    fn order(story: u32) -> NarrativeOrder {
        NarrativeOrder {
            story_order: Some(story),
            reveal_order: Some(story),
            manuscript_order: Some(story),
        }
    }

    impl Fixture {
        fn fact(
            &self,
            predicate: &str,
            value: &str,
            valid_from: Option<&str>,
            valid_to: Option<&str>,
        ) -> String {
            self.service
                .with_session(|session| {
                    let fact = session.create_fact(CreateFactInput {
                        subject_entity_id: self.actor_id.clone(),
                        predicate: predicate.to_string(),
                        object_entity_id: None,
                        object_value: Some(value.to_string()),
                        value_type: FactValueType::Text,
                        frame: FactFrame::Objective,
                        timeline: Some("Main line".to_string()),
                        valid_from: valid_from.map(ToString::to_string),
                        valid_to: valid_to.map(ToString::to_string),
                        temporal_note: None,
                        confidence: None,
                    })?;
                    session.review_fact(ReviewFactInput {
                        fact_id: fact.id,
                        status: FactReviewStatus::Confirmed,
                        note: None,
                    })
                })
                .expect("fact")
                .id
        }

        fn scene(&self, title: &str, location: &str, story_order: u32) -> String {
            self.service
                .with_session(|session| {
                    let scene = session.create_scene(CreateSceneInput {
                        document_id: self.document_id.clone(),
                        revision_id: self.revision_id.clone(),
                        start_block: 0,
                        end_block: 1,
                        title: title.to_string(),
                        summary: Some("Anna returns.".to_string()),
                        frame_id: self.frame_id.clone(),
                        timeline_id: Some(self.timeline_id.clone()),
                        location_entity_id: Some(location.to_string()),
                        order: order(story_order),
                    })?;
                    session.review_scene(ReviewSceneInput {
                        scene_id: scene.id,
                        status: FactReviewStatus::Confirmed,
                        note: None,
                    })
                })
                .expect("scene")
                .id
        }

        fn event(
            &self,
            title: &str,
            location: &str,
            valid_from: Option<&str>,
            valid_to: Option<&str>,
            participants: &[&str],
            story_order: u32,
        ) -> String {
            self.service
                .with_session(|session| {
                    let event = session.create_event(CreateEventInput {
                        title: title.to_string(),
                        summary: Some("An event.".to_string()),
                        frame_id: self.frame_id.clone(),
                        timeline_id: Some(self.timeline_id.clone()),
                        location_entity_id: Some(location.to_string()),
                        time_label: Some("Dusk".to_string()),
                        valid_from: valid_from.map(ToString::to_string),
                        valid_to: valid_to.map(ToString::to_string),
                        order: order(story_order),
                    })?;
                    for participant in participants {
                        session.link_event_participant(LinkEventParticipantInput {
                            event_id: event.id.clone(),
                            entity_id: (*participant).to_string(),
                        })?;
                    }
                    session.review_event(ReviewEventInput {
                        event_id: event.id,
                        status: FactReviewStatus::Confirmed,
                        note: None,
                    })
                })
                .expect("event")
                .id
        }

        fn link_scene_event(&self, scene_id: &str, event_id: &str) {
            self.service
                .with_session(|session| {
                    session.link_event_scene(LinkEventSceneInput {
                        event_id: event_id.to_string(),
                        scene_id: scene_id.to_string(),
                    })
                })
                .expect("link scene event");
        }

        fn link_fact_evidence(&self, fact_id: &str, block_index: u32) {
            self.service
                .with_session(|session| {
                    session.link_evidence(LinkEvidenceInput {
                        fact_id: fact_id.to_string(),
                        document_id: self.document_id.clone(),
                        revision_id: self.revision_id.clone(),
                        block_index,
                        char_start: None,
                        char_end: None,
                    })
                })
                .expect("link fact evidence");
        }

        fn link_event_evidence(&self, event_id: &str, block_index: u32) {
            self.service
                .with_session(|session| {
                    session.link_event_evidence(LinkEventEvidenceInput {
                        event_id: event_id.to_string(),
                        document_id: self.document_id.clone(),
                        revision_id: self.revision_id.clone(),
                        block_index,
                        char_start: Some(0),
                        char_end: Some(4),
                    })
                })
                .expect("link event evidence");
        }

        fn scan(&self) -> ScanContinuityResult {
            self.service
                .with_session(|session| session.scan_continuity())
                .expect("scan continuity")
        }

        fn list(&self, input: ListContinuityFindingsInput) -> ContinuityFindingList {
            self.service
                .with_session(|session| session.list_continuity_findings(input))
                .expect("list continuity findings")
        }

        fn resolve(
            &self,
            finding_id: &str,
            action: ContinuityResolutionAction,
            note: Option<&str>,
        ) -> CoreResult<ContinuityFinding> {
            self.service.with_session(|session| {
                session.resolve_continuity_finding(ResolveContinuityFindingInput {
                    finding_id: finding_id.to_string(),
                    action,
                    note: note.map(ToString::to_string),
                })
            })
        }
    }

    fn seed_mixed_findings(fixture: &Fixture) -> (String, String, String, String) {
        // Two overlapping facts: likely.
        let fact_likely_a = fixture.fact("Title", "Queen", Some("2024-01-01"), Some("2024-06-30"));
        fixture.fact("Title", "King", Some("2024-06-01"), Some("2024-12-31"));
        fixture.link_fact_evidence(&fact_likely_a, 0);

        // Two facts without usable windows: possible.
        fixture.fact("Mood", "Calm", None, None);
        fixture.fact("Mood", "Angry", Some("2024-02-01"), None);

        // A disjoint explicit pair is skipped.
        fixture.fact("Seat", "North", Some("2024-01-01"), Some("2024-01-31"));
        fixture.fact("Seat", "South", Some("2024-03-01"), Some("2024-03-31"));

        // Linked scene and event with different locations: likely.
        let scene_id = fixture.scene("Arrival", &fixture.location_a, 1);
        let event_scene_id = fixture.event(
            "Arrival event",
            &fixture.location_b,
            Some("2024-01-01"),
            Some("2024-03-31"),
            &[],
            2,
        );
        fixture.link_scene_event(&scene_id, &event_scene_id);

        // Two events with a shared participant in different places: likely.
        let event_a = fixture.event(
            "Morning ride",
            &fixture.location_a,
            Some("2024-04-01"),
            Some("2024-06-30"),
            &[&fixture.actor_id],
            3,
        );
        let event_b = fixture.event(
            "Evening dinner",
            &fixture.location_b,
            Some("2024-06-01"),
            Some("2024-08-31"),
            &[&fixture.actor_id],
            4,
        );
        fixture.link_event_evidence(&event_b, 1);
        (fact_likely_a, scene_id, event_a, event_b)
    }

    #[test]
    fn scans_conflicts_resolves_sides_and_is_idempotent() {
        let directory = tempfile::tempdir().expect("temp dir");
        let fixture = setup(directory.path(), "Continuity Scan Tests");
        let (_, scene_id, _, _) = seed_mixed_findings(&fixture);

        let first = fixture.scan();
        assert_eq!(first.created, 4);
        assert_eq!(first.updated, 0);
        assert_eq!(first.removed, 0);
        assert_eq!(first.unchanged, 0);
        assert_eq!(first.open, 4);

        let listed = fixture.list(ListContinuityFindingsInput {
            status: Some(ContinuityStatusFilter::Open),
            ..Default::default()
        });
        assert_eq!(listed.total, 4);
        assert_eq!(listed.counts.open, 4);
        assert_eq!(listed.counts.likely, 3);
        assert_eq!(listed.counts.possible, 1);
        assert_eq!(listed.counts.confirmed, 0);
        assert_eq!(listed.counts.dismissed, 0);
        assert_eq!(listed.items.len(), 4);
        // Stable order: likely findings come before the possible one.
        assert_eq!(listed.items[3].status, ContinuityStatus::Possible);
        assert!(
            listed.items[..3]
                .iter()
                .all(|item| item.status == ContinuityStatus::Likely)
        );

        let fact_finding = listed
            .items
            .iter()
            .find(|item| {
                item.rule == ContinuityRule::FactValueConflict
                    && item.status == ContinuityStatus::Likely
            })
            .expect("likely fact finding");
        assert_eq!(fact_finding.side_a.kind, ContinuityRecordKind::Fact);
        assert_eq!(fact_finding.side_b.kind, ContinuityRecordKind::Fact);
        assert_eq!(fact_finding.side_a.frame_label, "Objective");
        assert_eq!(fact_finding.side_a.timeline_label, "Main line");
        assert!(fact_finding.side_a.title.contains("Anna"));
        assert!(fact_finding.side_a.summary.contains("Title"));
        assert_eq!(fact_finding.side_a.passages.len(), 1);
        let fact_passage = &fact_finding.side_a.passages[0];
        assert_eq!(fact_passage.excerpt, "Anna enters the hall.");
        assert_eq!(fact_passage.block_index, 0);
        assert!(fact_passage.is_current_revision);
        assert!(!fact_passage.is_stale);
        assert!(fact_passage.stale_reason.is_none());
        assert!(!fact_finding.is_stale);

        let scene_finding = listed
            .items
            .iter()
            .find(|item| item.rule == ContinuityRule::SceneEventLocation)
            .expect("scene finding");
        let scene_side = if scene_finding.side_a.kind == ContinuityRecordKind::Scene {
            &scene_finding.side_a
        } else {
            &scene_finding.side_b
        };
        assert_eq!(scene_side.id, scene_id);
        assert_eq!(scene_side.title, "Arrival");
        assert_eq!(scene_side.frame_label, "Outer frame");
        assert_eq!(scene_side.timeline_label, "Main line");
        assert_eq!(scene_side.passages.len(), 1);
        let scene_passage = &scene_side.passages[0];
        assert_eq!(scene_passage.block_index, 0);
        assert_eq!(scene_passage.end_block, Some(1));
        assert_eq!(
            scene_passage.excerpt,
            "Anna enters the hall.\n\nRain falls outside."
        );
        assert!(scene_passage.char_start.is_none());
        assert!(!scene_passage.is_stale);
        let event_side = if scene_finding.side_a.kind == ContinuityRecordKind::Event {
            &scene_finding.side_a
        } else {
            &scene_finding.side_b
        };
        assert_eq!(event_side.title, "Arrival event");
        assert!(event_side.summary.contains("An event"));

        let double_booking = listed
            .items
            .iter()
            .find(|item| item.rule == ContinuityRule::ParticipantDoubleBooking)
            .expect("double booking");
        let event_with_evidence = if double_booking.side_a.passages.is_empty() {
            &double_booking.side_b
        } else {
            &double_booking.side_a
        };
        assert_eq!(event_with_evidence.title, "Evening dinner");
        assert_eq!(event_with_evidence.passages.len(), 1);
        assert_eq!(event_with_evidence.passages[0].char_start, Some(0));
        assert_eq!(event_with_evidence.passages[0].char_end, Some(4));
        assert_eq!(event_with_evidence.passages[0].excerpt, "Rain");
        assert!(!event_with_evidence.passages[0].is_stale);

        // A second scan with unchanged records is idempotent.
        let second = fixture.scan();
        assert_eq!(
            (
                second.created,
                second.updated,
                second.removed,
                second.unchanged,
                second.open
            ),
            (0, 0, 0, 4, 4)
        );
        let after = fixture.list(ListContinuityFindingsInput::default());
        assert_eq!(after.total, 4);
        assert_eq!(
            after
                .items
                .iter()
                .map(|item| (&item.id, item.created_at.clone(), item.updated_at.clone()))
                .collect::<Vec<_>>(),
            listed
                .items
                .iter()
                .map(|item| (&item.id, item.created_at.clone(), item.updated_at.clone()))
                .collect::<Vec<_>>()
        );

        // Scan audit payload stores counts only and leaves canon untouched.
        let audit = fixture
            .service
            .with_session(|session| {
                session.database.with_reader(|connection| {
                    let payloads: Vec<String> = connection
                        .prepare(
                            "SELECT payload_json FROM audit_events
                         WHERE event_type = 'continuity.scan_completed'
                         ORDER BY created_at ASC, id ASC;",
                        )?
                        .query_map([], |row| row.get(0))?
                        .collect::<Result<Vec<_>, _>>()?;
                    let finding_count: i64 = connection.query_row(
                        "SELECT COUNT(*) FROM continuity_findings;",
                        [],
                        |row| row.get(0),
                    )?;
                    let fact_count: i64 = connection.query_row(
                        "SELECT COUNT(*) FROM narrative_facts;",
                        [],
                        |row| row.get(0),
                    )?;
                    let revision_count: i64 =
                        connection
                            .query_row("SELECT COUNT(*) FROM revisions;", [], |row| row.get(0))?;
                    let confirmed_revisions: i64 = connection.query_row(
                        "SELECT COUNT(*) FROM narrative_facts WHERE review_status = 'confirmed';",
                        [],
                        |row| row.get(0),
                    )?;
                    Ok((
                        payloads,
                        finding_count,
                        fact_count,
                        revision_count,
                        confirmed_revisions,
                    ))
                })
            })
            .expect("audit checks");
        assert_eq!(audit.0.len(), 2);
        let payload: serde_json::Value = serde_json::from_str(&audit.0[0]).expect("payload json");
        let keys: Vec<&str> = payload
            .as_object()
            .expect("object")
            .keys()
            .map(String::as_str)
            .collect();
        let mut sorted_keys = keys.clone();
        sorted_keys.sort_unstable();
        assert_eq!(
            sorted_keys,
            vec!["created", "open", "removed", "unchanged", "updated"]
        );
        assert_eq!(audit.1, 4);
        assert_eq!(audit.2, 6);
        assert_eq!(audit.3, 1);
        assert_eq!(audit.4, 6);
    }

    #[test]
    fn updates_changed_findings_and_removes_vanished_open_findings() {
        let directory = tempfile::tempdir().expect("temp dir");
        let fixture = setup(directory.path(), "Continuity Update Tests");
        let (fact_id, scene_id, _, _) = seed_mixed_findings(&fixture);
        assert_eq!(fixture.scan().created, 4);

        // Change one confirmed fact's value. The open finding keeps its ID but
        // updates its explanation snapshot.
        let before = fixture.list(ListContinuityFindingsInput::default());
        let fact_finding = before
            .items
            .iter()
            .find(|item| {
                item.rule == ContinuityRule::FactValueConflict
                    && item.status == ContinuityStatus::Likely
            })
            .expect("fact finding");
        fixture
            .service
            .with_session(|session| {
                session.database.with_writer(|connection| {
                    connection.execute(
                        "UPDATE narrative_facts SET object_value = 'Ruler' WHERE id = ?1;",
                        params![fact_id],
                    )?;
                    Ok(())
                })
            })
            .expect("change fact value");
        let updated = fixture.scan();
        assert_eq!(updated.updated, 1);
        assert_eq!(updated.created, 0);
        assert_eq!(updated.removed, 0);
        assert_eq!(updated.unchanged, 3);
        assert_eq!(updated.open, 4);
        let after_update = fixture.list(ListContinuityFindingsInput::default());
        let same = after_update
            .items
            .iter()
            .find(|item| item.id == fact_finding.id)
            .expect("same finding");
        assert!(same.explanation.contains("Ruler"));
        assert_ne!(same.explanation, fact_finding.explanation);

        // Move the scene to the linked event's location: the location conflict
        // vanishes and its open finding is removed.
        fixture
            .service
            .with_session(|session| {
                session.database.with_writer(|connection| {
                    connection.execute(
                        "UPDATE scenes SET location_entity_id = ?1 WHERE id = ?2;",
                        params![fixture.location_b, scene_id],
                    )?;
                    Ok(())
                })
            })
            .expect("move scene");
        let removed = fixture.scan();
        assert_eq!(removed.removed, 1);
        assert_eq!(removed.created, 0);
        assert_eq!(removed.updated, 0);
        assert_eq!(removed.unchanged, 3);
        assert_eq!(removed.open, 3);
        let after_removal = fixture.list(ListContinuityFindingsInput::default());
        assert_eq!(after_removal.total, 3);
        assert!(
            after_removal
                .items
                .iter()
                .all(|item| item.rule != ContinuityRule::SceneEventLocation)
        );
    }

    #[test]
    fn filters_rule_counts_order_and_pagination() {
        let directory = tempfile::tempdir().expect("temp dir");
        let fixture = setup(directory.path(), "Continuity Filter Tests");
        seed_mixed_findings(&fixture);
        fixture.scan();

        let open = fixture.list(ListContinuityFindingsInput {
            status: Some(ContinuityStatusFilter::Open),
            ..Default::default()
        });
        assert_eq!(open.counts.open, 4);
        assert_eq!(open.total, 4);

        let likely = fixture.list(ListContinuityFindingsInput {
            status: Some(ContinuityStatusFilter::Likely),
            ..Default::default()
        });
        assert_eq!(likely.total, 3);
        assert!(
            likely
                .items
                .iter()
                .all(|item| item.status == ContinuityStatus::Likely)
        );
        // Counts ignore the status filter.
        assert_eq!(likely.counts.open, 4);
        assert_eq!(likely.counts.possible, 1);

        let possible = fixture.list(ListContinuityFindingsInput {
            rule: Some(ContinuityRule::FactValueConflict),
            status: Some(ContinuityStatusFilter::Possible),
            ..Default::default()
        });
        assert_eq!(possible.total, 1);
        assert_eq!(possible.items[0].status, ContinuityStatus::Possible);
        assert_eq!(possible.items[0].rule, ContinuityRule::FactValueConflict);
        // Counts respect the rule filter but ignore the status filter.
        assert_eq!(possible.counts.open, 2);
        assert_eq!(possible.counts.likely, 1);
        assert_eq!(possible.counts.possible, 1);
        assert_eq!(possible.counts.confirmed, 0);

        let facts_only = fixture.list(ListContinuityFindingsInput {
            rule: Some(ContinuityRule::FactValueConflict),
            ..Default::default()
        });
        assert_eq!(facts_only.total, 2);
        assert!(
            facts_only
                .items
                .iter()
                .all(|item| item.rule == ContinuityRule::FactValueConflict)
        );
        assert_eq!(facts_only.items[0].status, ContinuityStatus::Likely);
        assert_eq!(facts_only.items[1].status, ContinuityStatus::Possible);

        // Limit clamps and offset paginates without gaps or duplicates.
        let paged = fixture.list(ListContinuityFindingsInput {
            limit: Some(0),
            ..Default::default()
        });
        assert_eq!(paged.limit, 1);
        assert_eq!(paged.items.len(), 1);
        let clamped = fixture.list(ListContinuityFindingsInput {
            limit: Some(500),
            ..Default::default()
        });
        assert_eq!(clamped.limit, 100);
        let first_page = fixture.list(ListContinuityFindingsInput {
            limit: Some(2),
            offset: Some(0),
            ..Default::default()
        });
        let second_page = fixture.list(ListContinuityFindingsInput {
            limit: Some(2),
            offset: Some(2),
            ..Default::default()
        });
        assert_eq!(first_page.items.len(), 2);
        assert_eq!(second_page.items.len(), 2);
        let all_ids: HashSet<&str> = first_page
            .items
            .iter()
            .chain(second_page.items.iter())
            .map(|item| item.id.as_str())
            .collect();
        assert_eq!(all_ids.len(), 4);
        assert!(
            second_page.items[0].status == ContinuityStatus::Likely
                || second_page.items[0].rule == ContinuityRule::FactValueConflict
        );
        assert!(
            first_page
                .items
                .iter()
                .all(|item| item.status == ContinuityStatus::Likely)
        );
    }

    #[test]
    fn reviewed_findings_survive_rescans_and_resolution_is_terminal() {
        let directory = tempfile::tempdir().expect("temp dir");
        let fixture = setup(directory.path(), "Continuity Review Tests");
        fixture.fact("Title", "Queen", Some("2024-01-01"), Some("2024-06-30"));
        fixture.fact("Title", "King", Some("2024-06-01"), Some("2024-12-31"));
        let fact_id = fixture.fact("Mood", "Calm", None, None);
        fixture.fact("Mood", "Angry", Some("2024-02-01"), None);
        assert_eq!(fixture.scan().open, 2);
        let listed = fixture.list(ListContinuityFindingsInput::default());
        let likely = listed
            .items
            .iter()
            .find(|item| item.status == ContinuityStatus::Likely)
            .expect("likely")
            .clone();
        let possible = listed
            .items
            .iter()
            .find(|item| item.status == ContinuityStatus::Possible)
            .expect("possible")
            .clone();

        let confirmed = fixture
            .resolve(
                &likely.id,
                ContinuityResolutionAction::Confirm,
                Some("  Canon choice  "),
            )
            .expect("confirm");
        assert_eq!(confirmed.status, ContinuityStatus::Confirmed);
        assert_eq!(confirmed.review_note, "Canon choice");
        assert!(confirmed.reviewed_at.is_some());

        let dismissed = fixture
            .resolve(&possible.id, ContinuityResolutionAction::Dismiss, None)
            .expect("dismiss");
        assert_eq!(dismissed.status, ContinuityStatus::Dismissed);
        assert!(dismissed.review_note.is_empty());
        assert!(dismissed.reviewed_at.is_some());

        // Terminal: no second resolution, no reopen, and note length is checked.
        assert!(
            fixture
                .resolve(&likely.id, ContinuityResolutionAction::Dismiss, None)
                .is_err()
        );
        assert!(
            fixture
                .resolve(&possible.id, ContinuityResolutionAction::Confirm, None)
                .is_err()
        );
        let too_long = "x".repeat(1001);
        fixture.fact("Rank", "Captain", None, None);
        fixture.fact("Rank", "Major", None, None);
        fixture.scan();
        let newest = fixture
            .list(ListContinuityFindingsInput {
                status: Some(ContinuityStatusFilter::Open),
                ..Default::default()
            })
            .items
            .into_iter()
            .next()
            .expect("new open finding");
        assert!(
            fixture
                .resolve(
                    &newest.id,
                    ContinuityResolutionAction::Confirm,
                    Some(&too_long)
                )
                .is_err()
        );

        // Rescan does not touch reviewed findings, even when records change.
        fixture
            .service
            .with_session(|session| {
                session.database.with_writer(|connection| {
                    connection.execute(
                        "UPDATE narrative_facts SET review_status = 'rejected' WHERE id = ?1;",
                        params![fact_id],
                    )?;
                    Ok(())
                })
            })
            .expect("unconfirm fact");
        let rescanned = fixture.scan();
        assert_eq!(rescanned.updated, 0);
        assert_eq!(rescanned.removed, 0);
        assert_eq!(rescanned.open, 1);

        let after = fixture.list(ListContinuityFindingsInput {
            status: Some(ContinuityStatusFilter::Confirmed),
            ..Default::default()
        });
        assert_eq!(after.total, 1);
        let survived = &after.items[0];
        assert_eq!(survived.id, confirmed.id);
        assert_eq!(survived.status, ContinuityStatus::Confirmed);
        assert_eq!(survived.review_note, "Canon choice");
        assert_eq!(survived.reviewed_at, confirmed.reviewed_at);
        assert_eq!(survived.created_at, confirmed.created_at);
        let dismissed_after = fixture.list(ListContinuityFindingsInput {
            status: Some(ContinuityStatusFilter::Dismissed),
            ..Default::default()
        });
        assert_eq!(dismissed_after.total, 1);
        assert_eq!(dismissed_after.items[0].id, dismissed.id);

        // Audit for resolution stores only the finding ID and new status.
        let payload: serde_json::Value = fixture
            .service
            .with_session(|session| {
                session.database.with_reader(|connection| {
                    connection
                        .query_row(
                            "SELECT payload_json FROM audit_events
                         WHERE event_type = 'continuity.finding_resolved'
                         ORDER BY created_at ASC, id ASC LIMIT 1;",
                            [],
                            |row| row.get(0),
                        )
                        .map_err(CoreError::from)
                })
            })
            .and_then(|value: String| {
                serde_json::from_str(&value).map_err(|error| {
                    CoreError::Internal(format!("could not parse audit payload: {error}"))
                })
            })
            .expect("resolution payload");
        let mut keys: Vec<&str> = payload
            .as_object()
            .expect("payload object")
            .keys()
            .map(String::as_str)
            .collect();
        keys.sort_unstable();
        assert_eq!(keys, vec!["id", "status"]);
        assert_eq!(payload["id"], confirmed.id);
        assert_eq!(payload["status"], "confirmed");
    }

    #[test]
    fn reviewed_finding_remains_stale_when_cited_record_disappears() {
        let directory = tempfile::tempdir().expect("temp dir");
        let fixture = setup(directory.path(), "Continuity Missing Tests");
        let first = fixture.fact("Title", "Queen", None, None);
        fixture.fact("Title", "King", None, None);
        fixture.scan();
        let finding = fixture
            .list(ListContinuityFindingsInput::default())
            .items
            .into_iter()
            .next()
            .expect("finding");
        fixture
            .resolve(&finding.id, ContinuityResolutionAction::Confirm, None)
            .expect("confirm");
        fixture
            .service
            .with_session(|session| {
                session.database.with_writer(|connection| {
                    connection
                        .execute("DELETE FROM narrative_facts WHERE id = ?1;", params![first])?;
                    Ok(())
                })
            })
            .expect("delete fact");
        let scanned = fixture.scan();
        assert_eq!(scanned.removed, 0);
        assert_eq!(scanned.open, 0);
        let survived = fixture
            .list(ListContinuityFindingsInput {
                status: Some(ContinuityStatusFilter::Confirmed),
                ..Default::default()
            })
            .items
            .into_iter()
            .next()
            .expect("confirmed survives");
        assert!(survived.is_stale);
        let stale_side = if survived.side_a.id == first {
            &survived.side_a
        } else {
            &survived.side_b
        };
        assert!(stale_side.is_stale);
        assert_eq!(stale_side.title, "Missing fact");
        assert!(stale_side.passages.is_empty());
    }

    #[test]
    fn stale_passages_fail_closed_and_stale_records_are_marked() {
        let directory = tempfile::tempdir().expect("temp dir");
        let fixture = setup(directory.path(), "Continuity Stale Tests");
        let first_fact = fixture.fact("Title", "Queen", Some("2024-01-01"), Some("2024-06-30"));
        fixture.link_fact_evidence(&first_fact, 0);
        fixture.fact("Title", "King", Some("2024-06-01"), Some("2024-12-31"));

        let scene_id = fixture.scene("Arrival", &fixture.location_a, 1);
        let event_id = fixture.event(
            "Arrival event",
            &fixture.location_b,
            Some("2024-01-01"),
            Some("2024-03-31"),
            &[],
            2,
        );
        fixture.link_scene_event(&scene_id, &event_id);
        fixture.scan();

        let before = fixture.list(ListContinuityFindingsInput::default());
        assert!(before.items.iter().all(|item| !item.is_stale));
        let fact_before = before
            .items
            .iter()
            .find(|item| item.rule == ContinuityRule::FactValueConflict)
            .expect("fact finding");
        assert!(
            !fact_before.side_a.passages[0].is_stale || !fact_before.side_b.passages[0].is_stale
        );

        // Commit a new revision: anchored evidence and scenes now point to an
        // older revision and must fail closed.
        let new_revision = fixture
            .service
            .with_session(|session| {
                session.commit_revision(CommitRevisionInput {
                    document_id: fixture.document_id.clone(),
                    content_json: serde_json::json!({
                        "type": "doc",
                        "content": [
                            { "type": "paragraph", "content": [{ "type": "text", "text": "Anna enters the hall." }] },
                            { "type": "paragraph", "content": [{ "type": "text", "text": "Rain falls outside." }] }
                        ]
                    })
                    .to_string(),
                    base_revision_id: Some(fixture.revision_id.clone()),
                    reason: "manual".to_string(),
                })
            })
            .expect("new revision");
        let after_commit = fixture.list(ListContinuityFindingsInput::default());
        let fact_after = after_commit
            .items
            .iter()
            .find(|item| item.rule == ContinuityRule::FactValueConflict)
            .expect("fact finding");
        let fact_passage = fact_after
            .side_a
            .passages
            .iter()
            .chain(fact_after.side_b.passages.iter())
            .find(|passage| passage.block_index == 0 && passage.end_block.is_none())
            .expect("fact passage");
        assert!(fact_passage.is_stale);
        assert!(!fact_passage.is_current_revision);
        assert_eq!(
            fact_passage.stale_reason.as_deref(),
            Some("The document has a newer revision.")
        );
        // The cited facts are still confirmed and active, so the finding itself
        // is not stale; only its source passage is.
        assert!(!fact_after.is_stale);

        let scene_finding = after_commit
            .items
            .iter()
            .find(|item| item.rule == ContinuityRule::SceneEventLocation)
            .expect("scene finding");
        let scene_passage = scene_finding
            .side_a
            .passages
            .iter()
            .chain(scene_finding.side_b.passages.iter())
            .find(|passage| passage.end_block.is_some())
            .expect("scene passage");
        assert!(scene_passage.is_stale);
        assert!(!scene_passage.is_current_revision);
        assert_eq!(
            scene_passage.stale_reason.as_deref(),
            Some("The document has a newer revision.")
        );

        // Move the scene anchor to the current revision with a missing block.
        fixture
            .service
            .with_session(|session| {
                session.database.with_writer(|connection| {
                    connection.execute(
                        "UPDATE scenes SET revision_id = ?1, end_block = 99 WHERE id = ?2;",
                        params![new_revision.id, scene_id],
                    )?;
                    Ok(())
                })
            })
            .expect("break scene range");
        let after_range = fixture.list(ListContinuityFindingsInput::default());
        let scene_passage = after_range
            .items
            .iter()
            .find(|item| item.rule == ContinuityRule::SceneEventLocation)
            .expect("scene finding")
            .side_a
            .passages
            .iter()
            .chain(
                after_range
                    .items
                    .iter()
                    .find(|item| item.rule == ContinuityRule::SceneEventLocation)
                    .expect("scene finding")
                    .side_b
                    .passages
                    .iter(),
            )
            .find(|passage| passage.end_block.is_some())
            .expect("scene passage");
        assert!(scene_passage.is_stale);
        assert!(scene_passage.is_current_revision);
        assert_eq!(
            scene_passage.stale_reason.as_deref(),
            Some("The anchored block range no longer exists.")
        );

        // Unconfirming a cited fact marks its side and the finding stale.
        fixture
            .service
            .with_session(|session| {
                session.database.with_writer(|connection| {
                    connection.execute(
                        "UPDATE narrative_facts SET review_status = 'rejected' WHERE id = ?1;",
                        params![first_fact],
                    )?;
                    Ok(())
                })
            })
            .expect("unconfirm fact");
        let stale_finding = fixture
            .list(ListContinuityFindingsInput {
                rule: Some(ContinuityRule::FactValueConflict),
                ..Default::default()
            })
            .items
            .into_iter()
            .find(|item| item.side_a.id == first_fact || item.side_b.id == first_fact)
            .expect("fact finding");
        assert!(stale_finding.is_stale);
        let stale_side = if stale_finding.side_a.id == first_fact {
            &stale_finding.side_a
        } else {
            &stale_finding.side_b
        };
        assert!(stale_side.is_stale);
    }

    #[test]
    fn projects_are_isolated_and_rescan_keeps_reviewed_rows() {
        let directory = tempfile::tempdir().expect("temp dir");
        let other_directory = directory.path().join("other");
        std::fs::create_dir_all(&other_directory).expect("other dir");
        let fixture = setup(directory.path(), "Continuity Project A");
        fixture.fact("Title", "Queen", None, None);
        fixture.fact("Title", "King", None, None);
        fixture.scan();
        let finding_id = fixture
            .list(ListContinuityFindingsInput::default())
            .items
            .into_iter()
            .next()
            .expect("finding")
            .id;
        fixture.service.close_project().expect("close A");

        let other_service =
            ProjectService::new(directory.path().join("app-data-other"), "0.1.0-test")
                .expect("other service");
        other_service
            .create_project(CreateProjectInput {
                parent_directory: other_directory.display().to_string(),
                name: "Continuity Project B".to_string(),
            })
            .expect("create B");
        let other_list = other_service
            .with_session(|session| {
                session.scan_continuity()?;
                session.list_continuity_findings(ListContinuityFindingsInput::default())
            })
            .expect("scan B");
        assert_eq!(other_list.total, 0);
        assert_eq!(other_list.counts.open, 0);
        let cross_project = other_service.with_session(|session| {
            session.resolve_continuity_finding(ResolveContinuityFindingInput {
                finding_id: finding_id.clone(),
                action: ContinuityResolutionAction::Confirm,
                note: None,
            })
        });
        assert!(cross_project.is_err());
        other_service.close_project().expect("close B");

        fixture
            .service
            .open_project(&fixture.project_path)
            .expect("reopen A");
        let reopened = fixture.list(ListContinuityFindingsInput {
            status: Some(ContinuityStatusFilter::Open),
            ..Default::default()
        });
        assert_eq!(reopened.total, 1);
        assert_eq!(reopened.items[0].id, finding_id);
    }
}

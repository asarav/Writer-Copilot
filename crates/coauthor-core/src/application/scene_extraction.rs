//! Deterministic scene and event proposal scanning, listing, and review.
//!
//! A scan reads every current revision before one write transaction. Confirmed
//! and rejected proposals are author decisions and survive later scans.

use std::collections::{HashMap, HashSet};
use std::time::Instant;

use rusqlite::{Connection, OptionalExtension, Row, params};
use serde_json::Value;

use crate::application::project_service::ProjectSession;
use crate::domain::entity_mentions::raw_block_text_at;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::{EventProposalId, EvidenceId, SceneProposalId};
use crate::domain::narrative::{
    block_label, block_text_at, excerpt_for_range, excerpt_hash, validate_review_note,
};
use crate::domain::project::now_rfc3339;
use crate::domain::scene_extraction::{
    ProposalTitleBasis, SceneEventProposalKind, SceneEventProposalStatus, extract_event_proposals,
    extract_scene_proposals,
};
use crate::domain::scenes_and_events::{validate_narrative_summary, validate_narrative_title};
use crate::dto::{
    ListSceneEventProposalsInput, ResolveEventProposalInput, ResolveSceneProposalInput,
    ScanSceneEventProposalsResult, SceneEventProposal, SceneEventProposalAction,
    SceneEventProposalCounts, SceneEventProposalList,
};
use crate::infrastructure::revision_store::read_revision;

const DEFAULT_LIMIT: u32 = 50;
const MAX_LIMIT: u32 = 100;

struct ProposalDocument {
    id: String,
    revision_id: String,
    blocks: u32,
    scene_drafts: Vec<crate::domain::scene_extraction::SceneProposalDraft>,
    event_drafts: Vec<crate::domain::scene_extraction::EventProposalDraft>,
}

struct ExistingSceneProposal {
    id: String,
    start_block: u32,
    end_block: u32,
    status: SceneEventProposalStatus,
}

struct ExistingEventProposal {
    id: String,
    block_index: u32,
    char_start: u32,
    char_end: u32,
    status: SceneEventProposalStatus,
}

struct SceneHeader {
    document_id: String,
    revision_id: String,
    start_block: u32,
    end_block: u32,
    title: String,
    summary: String,
    status: SceneEventProposalStatus,
}

struct EventHeader {
    document_id: String,
    revision_id: String,
    block_index: u32,
    char_start: u32,
    char_end: u32,
    title: String,
    summary: String,
    status: SceneEventProposalStatus,
}

impl ProjectSession {
    pub fn scan_scene_event_proposals(&self) -> CoreResult<ScanSceneEventProposalsResult> {
        let started = Instant::now();
        let project_id = self.manifest.project_id.to_string();
        let (documents, skipped_archived_documents) = self.scan_proposal_revisions()?;
        let block_count = documents
            .iter()
            .map(|document| document.blocks)
            .sum::<u32>();
        let now = now_rfc3339();

        let counts = self
            .database
            .with_writer(|connection| {
                let transaction = connection.transaction()?;
                let mut scene_created = 0u32;
                let mut scene_updated = 0u32;
                let mut event_created = 0u32;
                let mut event_updated = 0u32;
                let mut removed = transaction.execute(
                    "DELETE FROM scene_proposals
                     WHERE project_id = ?1
                       AND status = 'unreviewed'
                       AND revision_id NOT IN (
                         SELECT current_revision_id FROM documents
                         WHERE project_id = ?1 AND status = 'active'
                           AND current_revision_id IS NOT NULL
                       );",
                    params![project_id],
                )? as u32;
                removed += transaction.execute(
                    "DELETE FROM event_proposals
                     WHERE project_id = ?1
                       AND status = 'unreviewed'
                       AND revision_id NOT IN (
                         SELECT current_revision_id FROM documents
                         WHERE project_id = ?1 AND status = 'active'
                           AND current_revision_id IS NOT NULL
                       );",
                    params![project_id],
                )? as u32;

                for document in &documents {
                    let mut scene_existing = HashMap::new();
                    {
                        let mut statement = transaction.prepare(
                            "SELECT id, start_block, end_block, status
                             FROM scene_proposals
                             WHERE project_id = ?1 AND document_id = ?2 AND revision_id = ?3;",
                        )?;
                        let rows = statement
                            .query_map(
                                params![
                                    project_id,
                                    document.id,
                                    document.revision_id
                                ],
                                |row| {
                                    Ok(ExistingSceneProposal {
                                        id: row.get(0)?,
                                        start_block: count_u32(row, 1)?,
                                        end_block: count_u32(row, 2)?,
                                        status: proposal_status(row, 3)?,
                                    })
                                },
                            )?
                            .collect::<Result<Vec<_>, _>>()?;
                        for proposal in rows {
                            scene_existing
                                .insert((proposal.start_block, proposal.end_block), proposal);
                        }
                    }
                    let mut matched_scene_anchors = HashSet::new();
                    for draft in &document.scene_drafts {
                        let anchor = (draft.start_block, draft.end_block);
                        matched_scene_anchors.insert(anchor);
                        if let Some(existing) = scene_existing.get(&anchor) {
                            if existing.status.is_reviewed() {
                                continue;
                            }
                            transaction.execute(
                                "UPDATE scene_proposals
                                 SET title = ?1, summary = ?2, title_basis = ?3,
                                     explanation = ?4, excerpt = ?5, updated_at = ?6
                                 WHERE id = ?7;",
                                params![
                                    draft.title,
                                    draft.summary,
                                    draft.title_basis.as_str(),
                                    draft.explanation,
                                    draft.excerpt,
                                    now,
                                    existing.id,
                                ],
                            )?;
                            scene_updated += 1;
                        } else {
                            insert_scene_proposal(
                                &transaction,
                                &project_id,
                                &document.id,
                                &document.revision_id,
                                draft,
                                &now,
                            )?;
                            scene_created += 1;
                        }
                    }
                    for (anchor, existing) in scene_existing {
                        if existing.status.is_reviewed()
                            || matched_scene_anchors.contains(&anchor)
                        {
                            continue;
                        }
                        transaction.execute(
                            "DELETE FROM scene_proposals WHERE id = ?1;",
                            params![existing.id],
                        )?;
                        removed += 1;
                    }

                    let mut event_existing = HashMap::new();
                    {
                        let mut statement = transaction.prepare(
                            "SELECT id, block_index, char_start, char_end, status
                             FROM event_proposals
                             WHERE project_id = ?1 AND document_id = ?2 AND revision_id = ?3;",
                        )?;
                        let rows = statement
                            .query_map(
                                params![
                                    project_id,
                                    document.id,
                                    document.revision_id
                                ],
                                |row| {
                                    Ok(ExistingEventProposal {
                                        id: row.get(0)?,
                                        block_index: count_u32(row, 1)?,
                                        char_start: count_u32(row, 2)?,
                                        char_end: count_u32(row, 3)?,
                                        status: proposal_status(row, 4)?,
                                    })
                                },
                            )?
                            .collect::<Result<Vec<_>, _>>()?;
                        for proposal in rows {
                            event_existing.insert(
                                (
                                    proposal.block_index,
                                    proposal.char_start,
                                    proposal.char_end,
                                ),
                                proposal,
                            );
                        }
                    }
                    let mut matched_event_anchors = HashSet::new();
                    for draft in &document.event_drafts {
                        let anchor = (draft.block_index, draft.char_start, draft.char_end);
                        matched_event_anchors.insert(anchor);
                        if let Some(existing) = event_existing.get(&anchor) {
                            if existing.status.is_reviewed() {
                                continue;
                            }
                            transaction.execute(
                                "UPDATE event_proposals
                                 SET title = ?1, summary = ?2, title_basis = ?3,
                                     explanation = ?4, excerpt = ?5, excerpt_start = ?6,
                                     updated_at = ?7
                                 WHERE id = ?8;",
                                params![
                                    draft.title,
                                    draft.summary,
                                    draft.title_basis.as_str(),
                                    draft.explanation,
                                    draft.excerpt,
                                    draft.excerpt_start,
                                    now,
                                    existing.id,
                                ],
                            )?;
                            event_updated += 1;
                        } else {
                            insert_event_proposal(
                                &transaction,
                                &project_id,
                                &document.id,
                                &document.revision_id,
                                draft,
                                &now,
                            )?;
                            event_created += 1;
                        }
                    }
                    for (anchor, existing) in event_existing {
                        if existing.status.is_reviewed()
                            || matched_event_anchors.contains(&anchor)
                        {
                            continue;
                        }
                        transaction.execute(
                            "DELETE FROM event_proposals WHERE id = ?1;",
                            params![existing.id],
                        )?;
                        removed += 1;
                    }
                }

                let payload = serde_json::json!({
                    "documentsScanned": documents.len() as u32,
                    "blocksScanned": block_count,
                    "sceneProposalsCreated": scene_created,
                    "sceneProposalsUpdated": scene_updated,
                    "eventProposalsCreated": event_created,
                    "eventProposalsUpdated": event_updated,
                    "proposalsRemoved": removed,
                    "skippedArchivedDocuments": skipped_archived_documents,
                });
                transaction.execute(
                    "INSERT INTO audit_events
                        (id, project_id, event_type, entity_type, entity_id, payload_json, created_at)
                     VALUES (?1, ?2, 'scene_event_proposal.scan_completed', 'proposal', NULL, ?3, ?4);",
                    params![
                        crate::domain::ids::EventId::new().to_string(),
                        project_id,
                        serde_json::to_string(&payload)?,
                        now,
                    ],
                )?;
                transaction.commit()?;
                Ok((
                    scene_created,
                    scene_updated,
                    event_created,
                    event_updated,
                    removed,
                ))
            })?;

        Ok(ScanSceneEventProposalsResult {
            documents_scanned: documents.len() as u32,
            blocks_scanned: block_count,
            scene_proposals_created: counts.0,
            scene_proposals_updated: counts.1,
            event_proposals_created: counts.2,
            event_proposals_updated: counts.3,
            proposals_removed: counts.4,
            skipped_archived_documents,
            scan_time_ms: u32::try_from(started.elapsed().as_millis()).unwrap_or(u32::MAX),
        })
    }

    pub fn list_scene_event_proposals(
        &self,
        input: ListSceneEventProposalsInput,
    ) -> CoreResult<SceneEventProposalList> {
        let project_id = self.manifest.project_id.to_string();
        let kind = input.kind;
        let status = input.status;
        let kind_text = kind.map(SceneEventProposalKind::as_str);
        let status_text = status.map(SceneEventProposalStatus::as_str);
        let document_id = input.document_id.filter(|value| !value.trim().is_empty());
        let limit = input.limit.unwrap_or(DEFAULT_LIMIT).clamp(1, MAX_LIMIT);
        let offset = input.offset.unwrap_or(0);

        self.database.with_reader(|connection| {
            let counts =
                read_proposal_counts(connection, &project_id, kind, document_id.as_deref())?;
            let total: i64 = connection.query_row(
                "SELECT COUNT(*) FROM (
                    SELECT s.id, 'scene' AS kind, s.document_id, s.status
                    FROM scene_proposals s
                    JOIN documents d ON d.id = s.document_id AND d.project_id = s.project_id
                    WHERE s.project_id = ?1 AND d.status = 'active'
                      AND s.revision_id = d.current_revision_id
                    UNION ALL
                    SELECT e.id, 'event' AS kind, e.document_id, e.status
                    FROM event_proposals e
                    JOIN documents d ON d.id = e.document_id AND d.project_id = e.project_id
                    WHERE e.project_id = ?1 AND d.status = 'active'
                      AND e.revision_id = d.current_revision_id
                 ) p
                 WHERE (?2 IS NULL OR p.kind = ?2)
                   AND (?3 IS NULL OR p.status = ?3)
                   AND (?4 IS NULL OR p.document_id = ?4);",
                params![project_id, kind_text, status_text, document_id],
                |row| row.get(0),
            )?;
            let sql = "SELECT p.id, p.kind, p.document_id, p.document_title, p.revision_id,
                              p.revision_number, p.start_block, p.end_block, p.block_index,
                              p.char_start, p.char_end, p.title, p.summary, p.title_basis,
                              p.explanation, p.excerpt, p.excerpt_start, p.status,
                              p.confirmed_scene_id, p.confirmed_event_id, p.review_note,
                              p.reviewed_at, p.created_at, p.updated_at
                       FROM (
                         SELECT s.id, 'scene' AS kind, s.document_id, d.title AS document_title,
                                s.revision_id, r.revision_number, s.start_block, s.end_block,
                                s.start_block AS block_index, NULL AS char_start, NULL AS char_end,
                                s.title, s.summary, s.title_basis, s.explanation, s.excerpt,
                                0 AS excerpt_start, s.status, s.confirmed_scene_id,
                                NULL AS confirmed_event_id, s.review_note, s.reviewed_at,
                                s.created_at, s.updated_at
                         FROM scene_proposals s
                         JOIN documents d ON d.id = s.document_id AND d.project_id = s.project_id
                         JOIN revisions r ON r.id = s.revision_id AND r.project_id = s.project_id
                         WHERE s.project_id = ?1 AND d.status = 'active'
                           AND s.revision_id = d.current_revision_id
                         UNION ALL
                         SELECT e.id, 'event', e.document_id, d.title, e.revision_id,
                                r.revision_number, e.block_index, e.block_index, e.block_index,
                                e.char_start, e.char_end, e.title, e.summary, e.title_basis,
                                e.explanation, e.excerpt, e.excerpt_start, e.status, NULL,
                                e.confirmed_event_id, e.review_note, e.reviewed_at,
                                e.created_at, e.updated_at
                         FROM event_proposals e
                         JOIN documents d ON d.id = e.document_id AND d.project_id = e.project_id
                         JOIN revisions r ON r.id = e.revision_id AND r.project_id = e.project_id
                         WHERE e.project_id = ?1 AND d.status = 'active'
                           AND e.revision_id = d.current_revision_id
                       ) p
                       WHERE (?2 IS NULL OR p.kind = ?2)
                         AND (?3 IS NULL OR p.status = ?3)
                         AND (?4 IS NULL OR p.document_id = ?4)
                       ORDER BY p.document_title COLLATE NOCASE, p.block_index, p.kind, p.id
                       LIMIT ?5 OFFSET ?6;";
            let mut statement = connection.prepare(sql)?;
            let items = statement
                .query_map(
                    params![
                        project_id,
                        kind_text,
                        status_text,
                        document_id,
                        limit,
                        offset
                    ],
                    proposal_from_row,
                )?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(SceneEventProposalList {
                items,
                total: u32::try_from(total).unwrap_or(u32::MAX),
                limit,
                offset,
                counts,
            })
        })
    }

    pub fn get_scene_event_proposal(&self, proposal_id: &str) -> CoreResult<SceneEventProposal> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let sql = "SELECT p.id, p.kind, p.document_id, p.document_title, p.revision_id,
                              p.revision_number, p.start_block, p.end_block, p.block_index,
                              p.char_start, p.char_end, p.title, p.summary, p.title_basis,
                              p.explanation, p.excerpt, p.excerpt_start, p.status,
                              p.confirmed_scene_id, p.confirmed_event_id, p.review_note,
                              p.reviewed_at, p.created_at, p.updated_at
                       FROM (
                         SELECT s.id, 'scene' AS kind, s.document_id, d.title AS document_title,
                                s.revision_id, r.revision_number, s.start_block, s.end_block,
                                s.start_block AS block_index, NULL AS char_start, NULL AS char_end,
                                s.title, s.summary, s.title_basis, s.explanation, s.excerpt,
                                0 AS excerpt_start, s.status, s.confirmed_scene_id,
                                NULL AS confirmed_event_id, s.review_note, s.reviewed_at,
                                s.created_at, s.updated_at
                         FROM scene_proposals s
                         JOIN documents d ON d.id = s.document_id AND d.project_id = s.project_id
                         JOIN revisions r ON r.id = s.revision_id AND r.project_id = s.project_id
                         WHERE s.id = ?1 AND s.project_id = ?2
                         UNION ALL
                         SELECT e.id, 'event', e.document_id, d.title, e.revision_id,
                                r.revision_number, e.block_index, e.block_index, e.block_index,
                                e.char_start, e.char_end, e.title, e.summary, e.title_basis,
                                e.explanation, e.excerpt, e.excerpt_start, e.status, NULL,
                                e.confirmed_event_id, e.review_note, e.reviewed_at,
                                e.created_at, e.updated_at
                         FROM event_proposals e
                         JOIN documents d ON d.id = e.document_id AND d.project_id = e.project_id
                         JOIN revisions r ON r.id = e.revision_id AND r.project_id = e.project_id
                         WHERE e.id = ?1 AND e.project_id = ?2
                       ) p;";
            connection
                .query_row(sql, params![proposal_id, project_id], proposal_from_row)
                .optional()?
                .ok_or_else(|| CoreError::Validation("That proposal no longer exists.".to_string()))
        })
    }

    pub fn resolve_scene_proposal(
        &self,
        input: ResolveSceneProposalInput,
    ) -> CoreResult<SceneEventProposal> {
        let project_id = self.manifest.project_id.to_string();
        let header = self.load_scene_header(&input.proposal_id)?;
        if header.status != SceneEventProposalStatus::Unreviewed {
            return Err(CoreError::Validation(
                "This scene proposal has already been reviewed.".to_string(),
            ));
        }
        let note = validate_review_note(input.note.as_deref())?;
        match input.action {
            SceneEventProposalAction::Reject => {
                self.reject_proposal("scene_proposals", &project_id, &input.proposal_id, &note)?;
                let _ = self.record_audit(
                    "scene_proposal.rejected",
                    Some("scene_proposal"),
                    Some(&input.proposal_id),
                    serde_json::json!({ "documentId": header.document_id }),
                );
            }
            SceneEventProposalAction::Confirm => {
                let title = validate_narrative_title(
                    input.title.as_deref().unwrap_or(&header.title),
                    "scene",
                )?;
                let summary = validate_narrative_summary(
                    input.summary.as_deref().or(Some(header.summary.as_str())),
                    "scene",
                )?;
                let frame_id = self.resolve_proposal_frame(input.frame_id.as_deref())?;
                let content = self.current_proposal_content(
                    &project_id,
                    &header.document_id,
                    &header.revision_id,
                )?;
                if block_text_at(&content, header.start_block as usize).is_none()
                    || block_text_at(&content, header.end_block as usize).is_none()
                {
                    return Err(CoreError::Validation(
                        "The proposed scene range no longer exists in the source revision."
                            .to_string(),
                    ));
                }
                let scene_id = crate::domain::ids::SceneId::new().to_string();
                let now = now_rfc3339();
                self.database.with_writer(|connection| {
                    let transaction = connection.transaction()?;
                    transaction.execute(
                        "INSERT INTO scenes
                            (id, project_id, document_id, revision_id, start_block, end_block,
                             title, summary, frame_id, timeline_id, location_entity_id,
                             story_order, reveal_order, manuscript_order, review_status,
                             review_note, created_at, updated_at, reviewed_at, archived_at)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, NULL, NULL,
                                 NULL, NULL, NULL, 'unreviewed', '', ?10, ?10, NULL, NULL);",
                        params![
                            scene_id,
                            project_id,
                            header.document_id,
                            header.revision_id,
                            header.start_block,
                            header.end_block,
                            title,
                            summary,
                            frame_id,
                            now,
                        ],
                    )?;
                    let changed = transaction.execute(
                        "UPDATE scene_proposals
                         SET status = 'confirmed', confirmed_scene_id = ?1,
                             review_note = ?2, reviewed_at = ?3, updated_at = ?3
                         WHERE id = ?4 AND project_id = ?5 AND status = 'unreviewed';",
                        params![scene_id, note, now, input.proposal_id, project_id],
                    )?;
                    if changed == 0 {
                        return Err(CoreError::Validation(
                            "This scene proposal has already been reviewed.".to_string(),
                        ));
                    }
                    transaction.commit()?;
                    Ok(())
                })?;
                let _ = self.record_audit(
                    "scene_proposal.confirmed",
                    Some("scene_proposal"),
                    Some(&input.proposal_id),
                    serde_json::json!({ "sceneId": scene_id, "documentId": header.document_id }),
                );
            }
        }
        self.load_scene_proposal(&input.proposal_id)
    }

    pub fn resolve_event_proposal(
        &self,
        input: ResolveEventProposalInput,
    ) -> CoreResult<SceneEventProposal> {
        let project_id = self.manifest.project_id.to_string();
        let header = self.load_event_header(&input.proposal_id)?;
        if header.status != SceneEventProposalStatus::Unreviewed {
            return Err(CoreError::Validation(
                "This event proposal has already been reviewed.".to_string(),
            ));
        }
        let note = validate_review_note(input.note.as_deref())?;
        match input.action {
            SceneEventProposalAction::Reject => {
                self.reject_proposal("event_proposals", &project_id, &input.proposal_id, &note)?;
                let _ = self.record_audit(
                    "event_proposal.rejected",
                    Some("event_proposal"),
                    Some(&input.proposal_id),
                    serde_json::json!({ "documentId": header.document_id }),
                );
            }
            SceneEventProposalAction::Confirm => {
                let title = validate_narrative_title(
                    input.title.as_deref().unwrap_or(&header.title),
                    "event",
                )?;
                let summary = validate_narrative_summary(
                    input.summary.as_deref().or(Some(header.summary.as_str())),
                    "event",
                )?;
                let frame_id = self.resolve_proposal_frame(input.frame_id.as_deref())?;
                let content = self.current_proposal_content(
                    &project_id,
                    &header.document_id,
                    &header.revision_id,
                )?;
                let Some(text) = raw_block_text_at(&content, header.block_index as usize) else {
                    return Err(CoreError::Validation(
                        "The proposed event sentence no longer exists in the source revision."
                            .to_string(),
                    ));
                };
                let excerpt =
                    excerpt_for_range(&text, Some(header.char_start), Some(header.char_end))?;
                let hash = excerpt_hash(&excerpt);
                let event_id = crate::domain::ids::EventRecordId::new().to_string();
                let evidence_id = EvidenceId::new().to_string();
                let now = now_rfc3339();
                self.database.with_writer(|connection| {
                    let transaction = connection.transaction()?;
                    transaction.execute(
                        "INSERT INTO events
                            (id, project_id, title, summary, frame_id, timeline_id,
                             location_entity_id, time_label, valid_from, valid_to,
                             story_order, reveal_order, manuscript_order, review_status,
                             review_note, created_at, updated_at, reviewed_at, archived_at)
                         VALUES (?1, ?2, ?3, ?4, ?5, NULL, NULL, NULL, NULL, NULL,
                                 NULL, NULL, NULL, 'unreviewed', '', ?6, ?6, NULL, NULL);",
                        params![event_id, project_id, title, summary, frame_id, now],
                    )?;
                    transaction.execute(
                        "INSERT INTO evidence
                            (id, project_id, document_id, revision_id, block_index, char_start,
                             char_end, excerpt, excerpt_hash, created_at)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10);",
                        params![
                            evidence_id,
                            project_id,
                            header.document_id,
                            header.revision_id,
                            header.block_index,
                            header.char_start,
                            header.char_end,
                            excerpt,
                            hash,
                            now,
                        ],
                    )?;
                    transaction.execute(
                        "INSERT INTO event_evidence
                            (project_id, event_id, evidence_id, created_at)
                         VALUES (?1, ?2, ?3, ?4);",
                        params![project_id, event_id, evidence_id, now],
                    )?;
                    let changed = transaction.execute(
                        "UPDATE event_proposals
                         SET status = 'confirmed', confirmed_event_id = ?1,
                             review_note = ?2, reviewed_at = ?3, updated_at = ?3
                         WHERE id = ?4 AND project_id = ?5 AND status = 'unreviewed';",
                        params![event_id, note, now, input.proposal_id, project_id],
                    )?;
                    if changed == 0 {
                        return Err(CoreError::Validation(
                            "This event proposal has already been reviewed.".to_string(),
                        ));
                    }
                    transaction.commit()?;
                    Ok(())
                })?;
                let _ = self.record_audit(
                    "event_proposal.confirmed",
                    Some("event_proposal"),
                    Some(&input.proposal_id),
                    serde_json::json!({
                        "eventId": event_id,
                        "evidenceId": evidence_id,
                        "documentId": header.document_id
                    }),
                );
            }
        }
        self.load_event_proposal(&input.proposal_id)
    }

    fn scan_proposal_revisions(&self) -> CoreResult<(Vec<ProposalDocument>, u32)> {
        let project_id = self.manifest.project_id.to_string();
        let documents = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT d.id, d.title, d.current_revision_id, r.revision_number, r.storage_path
                 FROM documents d
                 JOIN revisions r ON r.id = d.current_revision_id AND r.project_id = d.project_id
                 WHERE d.project_id = ?1 AND d.status = 'active'
                   AND d.current_revision_id IS NOT NULL
                 ORDER BY d.title COLLATE NOCASE, d.id;",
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
            let archived: i64 = connection.query_row(
                "SELECT COUNT(*) FROM documents
                 WHERE project_id = ?1 AND status = 'archived';",
                params![project_id],
                |row| row.get(0),
            )?;
            Ok((rows, u32::try_from(archived).unwrap_or(u32::MAX)))
        })?;

        let mut scanned = Vec::new();
        for (document_id, title, revision_id, _revision_number, storage_path) in documents.0 {
            let envelope = read_revision(&self.paths, &storage_path, &document_id)?;
            let blocks = envelope
                .content
                .get("content")
                .and_then(Value::as_array)
                .map(|blocks| blocks.len() as u32)
                .unwrap_or(0);
            let scene_drafts =
                extract_scene_proposals(&envelope.content, &document_id, &revision_id, &title);
            let event_drafts =
                extract_event_proposals(&envelope.content, &document_id, &revision_id);
            scanned.push(ProposalDocument {
                id: document_id,
                revision_id,
                blocks,
                scene_drafts,
                event_drafts,
            });
        }
        Ok((scanned, documents.1))
    }

    fn load_scene_header(&self, proposal_id: &str) -> CoreResult<SceneHeader> {
        let project_id = self.manifest.project_id.to_string();
        self.database
            .with_reader(|connection| {
                connection
                    .query_row(
                        "SELECT document_id, revision_id, start_block, end_block, title,
                                summary, status
                         FROM scene_proposals
                         WHERE id = ?1 AND project_id = ?2;",
                        params![proposal_id, project_id],
                        |row| {
                            Ok(SceneHeader {
                                document_id: row.get(0)?,
                                revision_id: row.get(1)?,
                                start_block: count_u32(row, 2)?,
                                end_block: count_u32(row, 3)?,
                                title: row.get(4)?,
                                summary: row.get(5)?,
                                status: proposal_status(row, 6)?,
                            })
                        },
                    )
                    .optional()
                    .map_err(CoreError::from)
            })?
            .ok_or_else(|| {
                CoreError::Validation("That scene proposal no longer exists.".to_string())
            })
    }

    fn load_event_header(&self, proposal_id: &str) -> CoreResult<EventHeader> {
        let project_id = self.manifest.project_id.to_string();
        self.database
            .with_reader(|connection| {
                connection
                    .query_row(
                        "SELECT document_id, revision_id, block_index, char_start, char_end,
                                title, summary, status
                         FROM event_proposals
                         WHERE id = ?1 AND project_id = ?2;",
                        params![proposal_id, project_id],
                        |row| {
                            Ok(EventHeader {
                                document_id: row.get(0)?,
                                revision_id: row.get(1)?,
                                block_index: count_u32(row, 2)?,
                                char_start: count_u32(row, 3)?,
                                char_end: count_u32(row, 4)?,
                                title: row.get(5)?,
                                summary: row.get(6)?,
                                status: proposal_status(row, 7)?,
                            })
                        },
                    )
                    .optional()
                    .map_err(CoreError::from)
            })?
            .ok_or_else(|| {
                CoreError::Validation("That event proposal no longer exists.".to_string())
            })
    }

    fn reject_proposal(
        &self,
        table: &str,
        project_id: &str,
        proposal_id: &str,
        note: &str,
    ) -> CoreResult<()> {
        if table != "scene_proposals" && table != "event_proposals" {
            return Err(CoreError::Internal("Unknown proposal table.".to_string()));
        }
        let sql = format!(
            "UPDATE {table}
             SET status = 'rejected', review_note = ?1, reviewed_at = ?2, updated_at = ?2
             WHERE id = ?3 AND project_id = ?4 AND status = 'unreviewed';"
        );
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let changed = connection.execute(&sql, params![note, now, proposal_id, project_id])?;
            if changed == 0 {
                return Err(CoreError::Validation(
                    "This proposal has already been reviewed.".to_string(),
                ));
            }
            Ok(())
        })
    }

    fn resolve_proposal_frame(&self, requested: Option<&str>) -> CoreResult<String> {
        let project_id = self.manifest.project_id.to_string();
        self.database
            .with_reader(|connection| {
                let frame: Option<String> = if let Some(frame_id) = requested {
                    connection
                        .query_row(
                            "SELECT id FROM narrative_frames
                         WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
                            params![frame_id, project_id],
                            |row| row.get(0),
                        )
                        .optional()?
                } else {
                    connection
                        .query_row(
                            "SELECT id FROM narrative_frames
                         WHERE project_id = ?1 AND is_default = 1 AND archived_at IS NULL;",
                            params![project_id],
                            |row| row.get(0),
                        )
                        .optional()?
                };
                Ok(frame)
            })?
            .ok_or_else(|| {
                CoreError::Validation("Choose an active frame in this project.".to_string())
            })
    }

    fn current_proposal_content(
        &self,
        project_id: &str,
        document_id: &str,
        revision_id: &str,
    ) -> CoreResult<Value> {
        let storage_path: String = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT r.storage_path
                     FROM documents d
                     JOIN revisions r ON r.id = d.current_revision_id AND r.project_id = d.project_id
                     WHERE d.id = ?1 AND d.project_id = ?2 AND d.status = 'active'
                       AND d.current_revision_id = ?3 AND r.id = ?3;",
                    params![document_id, project_id, revision_id],
                    |row| row.get(0),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "The source changed. Scan again before confirming this proposal."
                            .to_string(),
                    )
                })
        })?;
        Ok(read_revision(&self.paths, &storage_path, document_id)?.content)
    }

    fn load_scene_proposal(&self, proposal_id: &str) -> CoreResult<SceneEventProposal> {
        self.find_proposal(SceneEventProposalKind::Scene, proposal_id)
            .ok_or_else(|| {
                CoreError::Validation("That scene proposal no longer exists.".to_string())
            })
    }

    fn load_event_proposal(&self, proposal_id: &str) -> CoreResult<SceneEventProposal> {
        self.find_proposal(SceneEventProposalKind::Event, proposal_id)
            .ok_or_else(|| {
                CoreError::Validation("That event proposal no longer exists.".to_string())
            })
    }

    fn find_proposal(
        &self,
        kind: SceneEventProposalKind,
        proposal_id: &str,
    ) -> Option<SceneEventProposal> {
        let mut offset = 0;
        loop {
            let list = self
                .list_scene_event_proposals(ListSceneEventProposalsInput {
                    kind: Some(kind),
                    status: None,
                    document_id: None,
                    limit: Some(MAX_LIMIT),
                    offset: Some(offset),
                })
                .ok()?;
            let found = list
                .items
                .iter()
                .find(|proposal| proposal.id == proposal_id)
                .cloned();
            if found.is_some() {
                return found;
            }
            offset = offset.saturating_add(list.items.len() as u32);
            if offset >= list.total || list.items.is_empty() {
                return None;
            }
        }
    }
}

fn insert_scene_proposal(
    connection: &Connection,
    project_id: &str,
    document_id: &str,
    revision_id: &str,
    draft: &crate::domain::scene_extraction::SceneProposalDraft,
    now: &str,
) -> CoreResult<()> {
    connection.execute(
        "INSERT INTO scene_proposals
            (id, project_id, document_id, revision_id, start_block, end_block, title, summary,
             title_basis, explanation, excerpt, status, confirmed_scene_id, review_note,
             created_at, updated_at, reviewed_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 'unreviewed', NULL, '',
                 ?12, ?12, NULL);",
        params![
            SceneProposalId::new().to_string(),
            project_id,
            document_id,
            revision_id,
            draft.start_block,
            draft.end_block,
            draft.title,
            draft.summary,
            draft.title_basis.as_str(),
            draft.explanation,
            draft.excerpt,
            now,
        ],
    )?;
    Ok(())
}

fn insert_event_proposal(
    connection: &Connection,
    project_id: &str,
    document_id: &str,
    revision_id: &str,
    draft: &crate::domain::scene_extraction::EventProposalDraft,
    now: &str,
) -> CoreResult<()> {
    connection.execute(
        "INSERT INTO event_proposals
            (id, project_id, document_id, revision_id, block_index, char_start, char_end,
             title, summary, title_basis, explanation, excerpt, excerpt_start, status,
             confirmed_event_id, review_note, created_at, updated_at, reviewed_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13,
                 'unreviewed', NULL, '', ?14, ?14, NULL);",
        params![
            EventProposalId::new().to_string(),
            project_id,
            document_id,
            revision_id,
            draft.block_index,
            draft.char_start,
            draft.char_end,
            draft.title,
            draft.summary,
            draft.title_basis.as_str(),
            draft.explanation,
            draft.excerpt,
            draft.excerpt_start,
            now,
        ],
    )?;
    Ok(())
}

fn read_proposal_counts(
    connection: &Connection,
    project_id: &str,
    kind: Option<SceneEventProposalKind>,
    document_id: Option<&str>,
) -> CoreResult<SceneEventProposalCounts> {
    let mut counts = SceneEventProposalCounts::default();
    let mut add = |status: &str, count: u32| match status {
        "unreviewed" => counts.unreviewed += count,
        "confirmed" => counts.confirmed += count,
        "rejected" => counts.rejected += count,
        _ => {}
    };
    if kind != Some(SceneEventProposalKind::Event) {
        let sql = "SELECT s.status, COUNT(*)
                   FROM scene_proposals s
                   JOIN documents d ON d.id = s.document_id AND d.project_id = s.project_id
                   WHERE s.project_id = ?1 AND d.status = 'active'
                     AND s.revision_id = d.current_revision_id
                     AND (?2 IS NULL OR s.document_id = ?2)
                   GROUP BY s.status;";
        let mut statement = connection.prepare(sql)?;
        let rows = statement.query_map(params![project_id, document_id], |row| {
            Ok((row.get::<_, String>(0)?, count_u32(row, 1)?))
        })?;
        for row in rows {
            let (status, count) = row?;
            add(&status, count);
        }
    }
    if kind != Some(SceneEventProposalKind::Scene) {
        let sql = "SELECT e.status, COUNT(*)
                   FROM event_proposals e
                   JOIN documents d ON d.id = e.document_id AND d.project_id = e.project_id
                   WHERE e.project_id = ?1 AND d.status = 'active'
                     AND e.revision_id = d.current_revision_id
                     AND (?2 IS NULL OR e.document_id = ?2)
                   GROUP BY e.status;";
        let mut statement = connection.prepare(sql)?;
        let rows = statement.query_map(params![project_id, document_id], |row| {
            Ok((row.get::<_, String>(0)?, count_u32(row, 1)?))
        })?;
        for row in rows {
            let (status, count) = row?;
            add(&status, count);
        }
    }
    Ok(counts)
}

fn proposal_from_row(row: &Row<'_>) -> rusqlite::Result<SceneEventProposal> {
    let kind_string: String = row.get(1)?;
    let kind = match kind_string.as_str() {
        "scene" => SceneEventProposalKind::Scene,
        "event" => SceneEventProposalKind::Event,
        _ => {
            return Err(rusqlite::Error::InvalidColumnType(
                1,
                kind_string,
                rusqlite::types::Type::Text,
            ));
        }
    };
    let status_string: String = row.get(17)?;
    let status = SceneEventProposalStatus::parse(&status_string).ok_or_else(|| {
        rusqlite::Error::InvalidColumnType(17, status_string.clone(), rusqlite::types::Type::Text)
    })?;
    let basis_string: String = row.get(13)?;
    let title_basis = ProposalTitleBasis::parse(&basis_string).ok_or_else(|| {
        rusqlite::Error::InvalidColumnType(13, basis_string.clone(), rusqlite::types::Type::Text)
    })?;
    let start_block = count_u32(row, 6)?;
    Ok(SceneEventProposal {
        id: row.get(0)?,
        kind,
        document_id: row.get(2)?,
        document_title: row.get(3)?,
        revision_id: row.get(4)?,
        revision_number: count_u32(row, 5)?,
        start_block,
        end_block: count_u32(row, 7)?,
        block_id: block_label(start_block as usize),
        char_start: optional_u32(row, 9)?,
        char_end: optional_u32(row, 10)?,
        title: row.get(11)?,
        summary: row.get(12)?,
        title_basis,
        explanation: row.get(14)?,
        excerpt: row.get(15)?,
        excerpt_start: count_u32(row, 16)?,
        status,
        confirmed_scene_id: row.get(18)?,
        confirmed_event_id: row.get(19)?,
        review_note: row.get(20)?,
        reviewed_at: row.get(21)?,
        created_at: row.get(22)?,
        updated_at: row.get(23)?,
    })
}

fn proposal_status(row: &Row<'_>, index: usize) -> rusqlite::Result<SceneEventProposalStatus> {
    let value: String = row.get(index)?;
    SceneEventProposalStatus::parse(&value).ok_or_else(|| {
        rusqlite::Error::InvalidColumnType(index, value, rusqlite::types::Type::Text)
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

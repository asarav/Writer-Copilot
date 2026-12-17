//! Project-scoped world state transitions and event consequences.
//!
//! Transitions are explicit author-entered history records. They keep static
//! world profiles untouched, never scan or simulate, never cascade into other
//! records, and never write manuscript text. Review is explicit.

use rusqlite::{OptionalExtension, Row, Transaction, params};

use crate::application::character_profiles::cleanup_orphaned_evidence;
use crate::application::project_service::ProjectSession;
use crate::domain::character_profiles::validate_optional_character_label;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::WorldTransitionId;
use crate::domain::narrative::{EntityKind, FactReviewStatus, validate_review_note};
use crate::domain::project::now_rfc3339;
use crate::domain::world_transitions::{
    WorldTransitionBasis, WorldTransitionCategory, WorldTransitionCertainty,
    WorldTransitionDirectness, WorldTransitionTiming, validate_world_state,
};
use crate::dto::{
    LinkWorldTransitionEvidenceInput, ReviewWorldTransitionInput, SaveWorldTransitionInput,
    WorldTransition,
};

struct TransitionRow {
    id: String,
    affected_entity_id: String,
    affected_entity_name: String,
    affected_entity_kind: String,
    event_id: String,
    event_title: String,
    frame_id: String,
    frame_label: String,
    timeline_id: Option<String>,
    timeline_label: Option<String>,
    prior_state: String,
    new_state: String,
    timing: String,
    consequence_category: String,
    directness: String,
    basis: String,
    certainty: String,
    valid_from: Option<String>,
    valid_to: Option<String>,
    review_status: String,
    review_note: String,
    reviewed_at: Option<String>,
    archived_at: Option<String>,
    created_at: String,
    updated_at: String,
}

const TRANSITION_SELECT: &str =
    "SELECT wt.id, wt.affected_entity_id, en.name, en.kind, wt.event_id, ev.title,
            wt.frame_id, COALESCE(nf.label, ''), wt.timeline_id, nt.label,
            wt.prior_state, wt.new_state, wt.timing, wt.consequence_category,
            wt.directness, wt.basis, wt.certainty, wt.valid_from, wt.valid_to,
            wt.review_status, wt.review_note, wt.reviewed_at, wt.archived_at,
            wt.created_at, wt.updated_at
     FROM world_transitions wt
     JOIN entities en ON en.id = wt.affected_entity_id AND en.project_id = wt.project_id
     JOIN events ev ON ev.id = wt.event_id AND ev.project_id = wt.project_id
     JOIN narrative_frames nf ON nf.id = wt.frame_id AND nf.project_id = wt.project_id
     LEFT JOIN narrative_timelines nt ON nt.id = wt.timeline_id AND nt.project_id = wt.project_id";

fn read_transition_row(row: &Row<'_>) -> rusqlite::Result<TransitionRow> {
    Ok(TransitionRow {
        id: row.get(0)?,
        affected_entity_id: row.get(1)?,
        affected_entity_name: row.get(2)?,
        affected_entity_kind: row.get(3)?,
        event_id: row.get(4)?,
        event_title: row.get(5)?,
        frame_id: row.get(6)?,
        frame_label: row.get(7)?,
        timeline_id: row.get(8)?,
        timeline_label: row.get(9)?,
        prior_state: row.get(10)?,
        new_state: row.get(11)?,
        timing: row.get(12)?,
        consequence_category: row.get(13)?,
        directness: row.get(14)?,
        basis: row.get(15)?,
        certainty: row.get(16)?,
        valid_from: row.get(17)?,
        valid_to: row.get(18)?,
        review_status: row.get(19)?,
        review_note: row.get(20)?,
        reviewed_at: row.get(21)?,
        archived_at: row.get(22)?,
        created_at: row.get(23)?,
        updated_at: row.get(24)?,
    })
}

impl ProjectSession {
    pub fn list_world_transitions(
        &self,
        entity_id: Option<&str>,
        event_id: Option<&str>,
    ) -> CoreResult<Vec<WorldTransition>> {
        let entity_id = entity_id.map(str::trim).filter(|value| !value.is_empty());
        let event_id = event_id.map(str::trim).filter(|value| !value.is_empty());
        if entity_id.is_none() && event_id.is_none() {
            return Err(CoreError::Validation(
                "Choose an entity or event to list world state transitions.".to_string(),
            ));
        }
        if let Some(entity_id) = entity_id {
            self.ensure_world_entity(entity_id, false)?;
        }
        if let Some(event_id) = event_id {
            self.ensure_event(event_id, false)?;
        }
        let project_id = self.manifest.project_id.to_string();
        let rows = self.database.with_reader(|connection| {
            let sql = format!(
                "{TRANSITION_SELECT}
                 WHERE wt.project_id = ?1 AND wt.archived_at IS NULL
                   AND (?2 IS NULL OR wt.affected_entity_id = ?2)
                   AND (?3 IS NULL OR wt.event_id = ?3)
                 ORDER BY CASE WHEN wt.valid_from IS NULL OR trim(wt.valid_from) = ''
                               THEN 1 ELSE 0 END,
                          wt.valid_from ASC,
                          CASE WHEN wt.timing = 'immediate' THEN 0 ELSE 1 END,
                          wt.created_at ASC, wt.id ASC;"
            );
            let mut statement = connection.prepare(&sql)?;
            let rows = statement
                .query_map(
                    params![project_id, entity_id, event_id],
                    read_transition_row,
                )?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        rows.into_iter()
            .map(|row| self.build_world_transition(row))
            .collect()
    }

    pub fn save_world_transition(
        &self,
        input: SaveWorldTransitionInput,
    ) -> CoreResult<WorldTransition> {
        let prior_state = validate_world_state(&input.prior_state, "prior state")?;
        let new_state = validate_world_state(&input.new_state, "new state")?;
        let valid_from =
            validate_optional_character_label(input.valid_from.as_deref(), "Valid from")?;
        let valid_to = validate_optional_character_label(input.valid_to.as_deref(), "Valid to")?;
        let timeline_id = input
            .timeline_id
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_string);
        let affected_entity_id = input.affected_entity_id.trim().to_string();
        let event_id = input.event_id.trim().to_string();
        let frame_id = input.frame_id.trim().to_string();
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let new_id = WorldTransitionId::new().to_string();
        let (transition_id, created) = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            validate_transition_targets(
                &transaction,
                &project_id,
                &affected_entity_id,
                &event_id,
                &frame_id,
                timeline_id.as_deref(),
            )?;
            if let Some(transition_id) = input.transition_id.as_deref() {
                let existing: Option<(Option<String>, String)> = transaction
                    .query_row(
                        "SELECT archived_at, review_status FROM world_transitions
                         WHERE id = ?1 AND project_id = ?2;",
                        params![transition_id, project_id],
                        |row| Ok((row.get(0)?, row.get(1)?)),
                    )
                    .optional()?;
                let Some((archived_at, review_status)) = existing else {
                    return Err(CoreError::Validation(
                        "That world state transition no longer exists in this project.".to_string(),
                    ));
                };
                if archived_at.is_some() {
                    return Err(CoreError::Validation(
                        "An archived world state transition cannot be changed.".to_string(),
                    ));
                }
                if review_status == "superseded" {
                    return Err(CoreError::Validation(
                        "A superseded world state transition cannot be changed.".to_string(),
                    ));
                }
                transaction.execute(
                    "UPDATE world_transitions
                     SET affected_entity_id = ?1, event_id = ?2, frame_id = ?3,
                         timeline_id = ?4, prior_state = ?5, new_state = ?6,
                         timing = ?7, consequence_category = ?8, directness = ?9,
                         basis = ?10, certainty = ?11, valid_from = ?12, valid_to = ?13,
                         review_status = 'unreviewed', review_note = '', reviewed_at = NULL,
                         updated_at = ?14
                     WHERE id = ?15 AND project_id = ?16;",
                    params![
                        affected_entity_id,
                        event_id,
                        frame_id,
                        timeline_id,
                        prior_state,
                        new_state,
                        input.timing.as_str(),
                        input.consequence_category.as_str(),
                        input.directness.as_str(),
                        input.basis.as_str(),
                        input.certainty.as_str(),
                        valid_from,
                        valid_to,
                        now,
                        transition_id,
                        project_id
                    ],
                )?;
                transaction.commit()?;
                Ok((transition_id.to_string(), false))
            } else {
                transaction.execute(
                    "INSERT INTO world_transitions
                        (id, project_id, affected_entity_id, event_id, frame_id, timeline_id,
                         prior_state, new_state, timing, consequence_category, directness,
                         basis, certainty, valid_from, valid_to, review_status, review_note,
                         reviewed_at, archived_at, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14,
                             ?15, 'unreviewed', '', NULL, NULL, ?16, ?16);",
                    params![
                        new_id,
                        project_id,
                        affected_entity_id,
                        event_id,
                        frame_id,
                        timeline_id,
                        prior_state,
                        new_state,
                        input.timing.as_str(),
                        input.consequence_category.as_str(),
                        input.directness.as_str(),
                        input.basis.as_str(),
                        input.certainty.as_str(),
                        valid_from,
                        valid_to,
                        now
                    ],
                )?;
                transaction.commit()?;
                Ok((new_id, true))
            }
        })?;
        let event_type = if created {
            "world_transition.created"
        } else {
            "world_transition.updated"
        };
        let _ = self.record_audit(
            event_type,
            Some("world_transition"),
            Some(&transition_id),
            serde_json::json!({
                "affectedEntityId": affected_entity_id,
                "eventId": event_id,
                "timing": input.timing.as_str()
            }),
        );
        self.load_world_transition(&transition_id)
    }

    pub fn review_world_transition(
        &self,
        input: ReviewWorldTransitionInput,
    ) -> CoreResult<WorldTransition> {
        let note = validate_review_note(input.note.as_deref())?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let reviewed_at = input.status.is_reviewed().then_some(now.as_str());
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let existing: Option<(Option<String>, String)> = transaction
                .query_row(
                    "SELECT archived_at, review_status FROM world_transitions
                     WHERE id = ?1 AND project_id = ?2;",
                    params![input.transition_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?;
            let Some((archived_at, review_status)) = existing else {
                return Err(CoreError::Validation(
                    "That world state transition no longer exists in this project.".to_string(),
                ));
            };
            if archived_at.is_some() {
                return Err(CoreError::Validation(
                    "An archived world state transition cannot be changed.".to_string(),
                ));
            }
            if review_status == "superseded" {
                return Err(CoreError::Validation(
                    "A superseded world state transition cannot be changed.".to_string(),
                ));
            }
            transaction.execute(
                "UPDATE world_transitions
                 SET review_status = ?1, review_note = ?2, reviewed_at = ?3, updated_at = ?4
                 WHERE id = ?5 AND project_id = ?6;",
                params![
                    input.status.as_str(),
                    note,
                    reviewed_at,
                    now,
                    input.transition_id,
                    project_id
                ],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "world_transition.reviewed",
            Some("world_transition"),
            Some(&input.transition_id),
            serde_json::json!({ "status": input.status.as_str() }),
        );
        self.load_world_transition(&input.transition_id)
    }

    pub fn archive_world_transition(&self, transition_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let changed = self.database.with_writer(|connection| {
            let changed = connection.execute(
                "UPDATE world_transitions
                 SET archived_at = ?1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3 AND archived_at IS NULL;",
                params![now, transition_id, project_id],
            )?;
            Ok(changed)
        })?;
        if changed == 0 {
            return Err(CoreError::Validation(
                "That world state transition no longer exists in this project.".to_string(),
            ));
        }
        let _ = self.record_audit(
            "world_transition.archived",
            Some("world_transition"),
            Some(transition_id),
            serde_json::json!({}),
        );
        Ok(())
    }

    pub fn link_world_transition_evidence(
        &self,
        input: LinkWorldTransitionEvidenceInput,
    ) -> CoreResult<WorldTransition> {
        self.ensure_mutable_transition(&input.transition_id)?;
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
                 FROM world_transition_evidence te
                 JOIN evidence e ON e.id = te.evidence_id AND e.project_id = te.project_id
                 WHERE te.project_id = ?1 AND te.transition_id = ?2
                   AND e.document_id = ?3 AND e.revision_id = ?4
                   AND e.block_index = ?5
                   AND e.char_start IS ?6 AND e.char_end IS ?7;",
                params![
                    project_id,
                    input.transition_id,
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
                    "That source passage is already attached to this world change.".to_string(),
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
                "INSERT INTO world_transition_evidence
                    (project_id, transition_id, evidence_id, created_at)
                 VALUES (?1, ?2, ?3, ?4);",
                params![project_id, input.transition_id, evidence_id, now],
            )?;
            transaction.execute(
                "UPDATE world_transitions SET updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3;",
                params![now, input.transition_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "world_transition.evidence_linked",
            Some("world_transition"),
            Some(&input.transition_id),
            serde_json::json!({
                "documentId": input.document_id,
                "revisionId": input.revision_id,
                "blockIndex": input.block_index
            }),
        );
        self.load_world_transition(&input.transition_id)
    }

    pub fn unlink_world_transition_evidence(
        &self,
        transition_id: &str,
        evidence_id: &str,
    ) -> CoreResult<WorldTransition> {
        self.ensure_mutable_transition(transition_id)?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let removed = transaction.execute(
                "DELETE FROM world_transition_evidence
                 WHERE project_id = ?1 AND transition_id = ?2 AND evidence_id = ?3;",
                params![project_id, transition_id, evidence_id],
            )?;
            if removed == 0 {
                return Err(CoreError::Validation(
                    "That evidence is not linked to this world change.".to_string(),
                ));
            }
            cleanup_orphaned_evidence(&transaction, &project_id, evidence_id)?;
            transaction.execute(
                "UPDATE world_transitions SET updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3;",
                params![now, transition_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "world_transition.evidence_unlinked",
            Some("world_transition"),
            Some(transition_id),
            serde_json::json!({ "evidenceId": evidence_id }),
        );
        self.load_world_transition(transition_id)
    }

    fn ensure_world_entity(&self, entity_id: &str, require_active: bool) -> CoreResult<()> {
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
        validate_world_entity_row(row, require_active)
    }

    fn ensure_event(&self, event_id: &str, require_active: bool) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let exists: Option<i64> = self.database.with_reader(|connection| {
            Ok(connection
                .query_row(
                    "SELECT 1 FROM events
                     WHERE id = ?1 AND project_id = ?2
                       AND (?3 = 0 OR archived_at IS NULL);",
                    params![event_id, project_id, i32::from(require_active)],
                    |row| row.get(0),
                )
                .optional()?)
        })?;
        if exists.is_none() {
            return Err(CoreError::Validation(if require_active {
                "Choose an active event.".to_string()
            } else {
                "That event no longer exists in this project.".to_string()
            }));
        }
        Ok(())
    }

    fn ensure_mutable_transition(&self, transition_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let row: Option<(Option<String>, String)> = self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT archived_at, review_status FROM world_transitions
                     WHERE id = ?1 AND project_id = ?2;",
                    params![transition_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?;
            Ok(row)
        })?;
        validate_mutable_transition_row(row)
    }

    fn load_world_transition(&self, transition_id: &str) -> CoreResult<WorldTransition> {
        let project_id = self.manifest.project_id.to_string();
        let row = self.database.with_reader(|connection| {
            let sql = format!("{TRANSITION_SELECT} WHERE wt.project_id = ?1 AND wt.id = ?2;");
            connection
                .query_row(
                    &sql,
                    params![project_id, transition_id],
                    read_transition_row,
                )
                .optional()
                .map_err(CoreError::from)
        })?;
        let row = row.ok_or_else(|| {
            CoreError::Validation(
                "That world state transition no longer exists in this project.".to_string(),
            )
        })?;
        self.build_world_transition(row)
    }

    fn build_world_transition(&self, row: TransitionRow) -> CoreResult<WorldTransition> {
        let evidence = self.load_joined_evidence("world_transition_evidence", &row.id)?;
        Ok(WorldTransition {
            id: row.id,
            affected_entity_id: row.affected_entity_id,
            affected_entity_name: row.affected_entity_name,
            affected_entity_kind: EntityKind::parse(&row.affected_entity_kind)?,
            event_id: row.event_id,
            event_title: row.event_title,
            frame_id: row.frame_id,
            frame_label: row.frame_label,
            timeline_id: row.timeline_id,
            timeline_label: row.timeline_label,
            prior_state: row.prior_state,
            new_state: row.new_state,
            timing: WorldTransitionTiming::parse(&row.timing)?,
            consequence_category: WorldTransitionCategory::parse(&row.consequence_category)?,
            directness: WorldTransitionDirectness::parse(&row.directness)?,
            basis: WorldTransitionBasis::parse(&row.basis)?,
            certainty: WorldTransitionCertainty::parse(&row.certainty)?,
            valid_from: row.valid_from,
            valid_to: row.valid_to,
            review_status: FactReviewStatus::parse(&row.review_status)?,
            review_note: row.review_note,
            reviewed_at: row.reviewed_at,
            archived_at: row.archived_at,
            created_at: row.created_at,
            updated_at: row.updated_at,
            evidence,
        })
    }
}

fn validate_world_entity_row(
    row: Option<(String, String)>,
    require_active: bool,
) -> CoreResult<()> {
    let (status, kind) = row.ok_or_else(|| {
        CoreError::Validation("That entity no longer exists in this project.".to_string())
    })?;
    if require_active && status != "active" {
        return Err(CoreError::Validation(
            "Choose an active location or organization.".to_string(),
        ));
    }
    match EntityKind::parse(&kind)? {
        EntityKind::Location | EntityKind::Organization => Ok(()),
        _ => Err(CoreError::Validation(
            "World state changes belong only to locations and organizations.".to_string(),
        )),
    }
}

fn validate_mutable_transition_row(row: Option<(Option<String>, String)>) -> CoreResult<()> {
    let Some((archived_at, review_status)) = row else {
        return Err(CoreError::Validation(
            "That world state transition no longer exists in this project.".to_string(),
        ));
    };
    if archived_at.is_some() {
        return Err(CoreError::Validation(
            "An archived world state transition cannot be changed.".to_string(),
        ));
    }
    if review_status == "superseded" {
        return Err(CoreError::Validation(
            "A superseded world state transition cannot be changed.".to_string(),
        ));
    }
    Ok(())
}

fn validate_transition_targets(
    transaction: &Transaction<'_>,
    project_id: &str,
    entity_id: &str,
    event_id: &str,
    frame_id: &str,
    timeline_id: Option<&str>,
) -> CoreResult<()> {
    let entity_row: Option<(String, String)> = transaction
        .query_row(
            "SELECT status, kind FROM entities
             WHERE id = ?1 AND project_id = ?2;",
            params![entity_id, project_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?;
    validate_world_entity_row(entity_row, true)?;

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
    Ok(())
}

#[cfg(test)]
mod tests;

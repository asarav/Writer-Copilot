//! Project-scoped static world profiles for locations and organizations.

use std::collections::HashSet;

use rusqlite::{OptionalExtension, Row, Transaction, params};

use crate::application::project_service::ProjectSession;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::WorldProfileId;
use crate::domain::narrative::{
    EntityKind, FactReviewStatus, validate_description, validate_optional_line,
    validate_review_note,
};
use crate::domain::project::now_rfc3339;
use crate::domain::world_profiles::{
    WorldProfileKind, profile_kind_for_entity, validate_world_details,
};
use crate::dto::{
    CreateWorldProfileInput, EntityReference, LinkWorldProfileEvidenceInput,
    ReviewWorldProfileInput, UpdateWorldProfileInput, WorldProfile,
};

struct WorldProfileRow {
    id: String,
    profile_kind: String,
    summary: String,
    details: String,
    founded_label: Option<String>,
    dissolved_label: Option<String>,
    review_status: String,
    review_note: String,
    created_at: String,
    updated_at: String,
    reviewed_at: Option<String>,
    archived_at: Option<String>,
    entity_id: String,
    entity_name: String,
    entity_kind: String,
    parent_id: Option<String>,
    parent_name: Option<String>,
    parent_kind: Option<String>,
    seat_id: Option<String>,
    seat_name: Option<String>,
    seat_kind: Option<String>,
}

struct ProfileFields {
    parent_entity_id: Option<String>,
    seat_entity_id: Option<String>,
    summary: String,
    details: String,
    founded_label: Option<String>,
    dissolved_label: Option<String>,
}

impl ProjectSession {
    pub fn get_world_profile(&self, entity_id: &str) -> CoreResult<Option<WorldProfile>> {
        let project_id = self.manifest.project_id.to_string();
        let (status, kind): (String, String) = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT status, kind FROM entities
                         WHERE id = ?1 AND project_id = ?2;",
                    params![entity_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That entity no longer exists in this project.".to_string(),
                    )
                })
        })?;
        if status != "active" {
            return Err(CoreError::Validation(
                "That entity no longer exists in this project.".to_string(),
            ));
        }
        profile_kind_for_entity(EntityKind::parse(&kind)?)?;
        let profile_id = self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT id FROM world_profiles
                     WHERE project_id = ?1 AND entity_id = ?2 AND archived_at IS NULL;",
                    params![project_id, entity_id],
                    |row| row.get::<_, String>(0),
                )
                .optional()?;
            Ok(row)
        })?;
        match profile_id {
            Some(profile_id) => self.load_world_profile(&profile_id).map(Some),
            None => Ok(None),
        }
    }

    pub fn create_world_profile(&self, input: CreateWorldProfileInput) -> CoreResult<WorldProfile> {
        let project_id = self.manifest.project_id.to_string();
        let fields = validate_fields(
            input.summary.as_deref(),
            input.details.as_deref(),
            input.founded_label.as_deref(),
            input.dissolved_label.as_deref(),
            input.parent_entity_id,
            input.seat_entity_id,
        )?;
        let kind = self.active_profile_kind(&input.entity_id)?;
        let id = WorldProfileId::new().to_string();
        let now = now_rfc3339();

        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let existing: i64 = transaction.query_row(
                "SELECT COUNT(*) FROM world_profiles
                 WHERE project_id = ?1 AND entity_id = ?2 AND archived_at IS NULL;",
                params![project_id, input.entity_id],
                |row| row.get(0),
            )?;
            if existing > 0 {
                return Err(CoreError::Validation(
                    "This entity already has an active world profile.".to_string(),
                ));
            }
            validate_relations(
                &transaction,
                &project_id,
                &input.entity_id,
                kind,
                fields.parent_entity_id.as_deref(),
                fields.seat_entity_id.as_deref(),
            )?;
            transaction.execute(
                "INSERT INTO world_profiles
                    (id, project_id, entity_id, profile_kind, parent_entity_id, seat_entity_id,
                     summary, details, founded_label, dissolved_label, review_status, review_note,
                     created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 'unreviewed', '', ?11, ?11);",
                params![
                    id,
                    project_id,
                    input.entity_id,
                    kind.as_str(),
                    fields.parent_entity_id,
                    fields.seat_entity_id,
                    fields.summary,
                    fields.details,
                    fields.founded_label,
                    fields.dissolved_label,
                    now
                ],
            )?;
            transaction.commit()?;
            Ok(())
        })?;

        let _ = self.record_audit(
            "world_profile.created",
            Some("world_profile"),
            Some(&id),
            serde_json::json!({
                "entityId": input.entity_id,
                "kind": kind.as_str()
            }),
        );
        self.load_world_profile(&id)
    }

    pub fn update_world_profile(&self, input: UpdateWorldProfileInput) -> CoreResult<WorldProfile> {
        let project_id = self.manifest.project_id.to_string();
        let fields = validate_fields(
            input.summary.as_deref(),
            input.details.as_deref(),
            input.founded_label.as_deref(),
            input.dissolved_label.as_deref(),
            input.parent_entity_id,
            input.seat_entity_id,
        )?;
        let now = now_rfc3339();
        let (entity_id, kind) = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let (entity_id, kind, review_status): (String, String, String) = transaction
                .query_row(
                    "SELECT entity_id, profile_kind, review_status FROM world_profiles
                     WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
                    params![input.profile_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That world profile no longer exists in this project.".to_string(),
                    )
                })?;
            if review_status == "superseded" {
                return Err(CoreError::Validation(
                    "A superseded world profile cannot be edited.".to_string(),
                ));
            }
            let kind = WorldProfileKind::parse(&kind)?;
            validate_relations(
                &transaction,
                &project_id,
                &entity_id,
                kind,
                fields.parent_entity_id.as_deref(),
                fields.seat_entity_id.as_deref(),
            )?;
            transaction.execute(
                "UPDATE world_profiles
                 SET parent_entity_id = ?1, seat_entity_id = ?2, summary = ?3, details = ?4,
                     founded_label = ?5, dissolved_label = ?6, review_status = 'unreviewed',
                     review_note = '', reviewed_at = NULL, updated_at = ?7
                 WHERE id = ?8 AND project_id = ?9;",
                params![
                    fields.parent_entity_id,
                    fields.seat_entity_id,
                    fields.summary,
                    fields.details,
                    fields.founded_label,
                    fields.dissolved_label,
                    now,
                    input.profile_id,
                    project_id
                ],
            )?;
            transaction.commit()?;
            Ok((entity_id, kind))
        })?;

        let _ = self.record_audit(
            "world_profile.updated",
            Some("world_profile"),
            Some(&input.profile_id),
            serde_json::json!({
                "entityId": entity_id,
                "kind": kind.as_str()
            }),
        );
        self.load_world_profile(&input.profile_id)
    }

    pub fn review_world_profile(&self, input: ReviewWorldProfileInput) -> CoreResult<WorldProfile> {
        let project_id = self.manifest.project_id.to_string();
        let note = validate_review_note(input.note.as_deref())?;
        let now = now_rfc3339();
        let reviewed_at = (input.status != FactReviewStatus::Unreviewed).then_some(now.clone());
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let current: Option<String> = transaction
                .query_row(
                    "SELECT review_status FROM world_profiles
                     WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
                    params![input.profile_id, project_id],
                    |row| row.get(0),
                )
                .optional()?;
            let current = current.ok_or_else(|| {
                CoreError::Validation(
                    "That world profile no longer exists in this project.".to_string(),
                )
            })?;
            if current == "superseded" {
                return Err(CoreError::Validation(
                    "A superseded world profile cannot be reviewed again.".to_string(),
                ));
            }
            transaction.execute(
                "UPDATE world_profiles
                 SET review_status = ?1, review_note = ?2, reviewed_at = ?3, updated_at = ?4
                 WHERE id = ?5 AND project_id = ?6;",
                params![
                    input.status.as_str(),
                    note,
                    reviewed_at,
                    now,
                    input.profile_id,
                    project_id
                ],
            )?;
            transaction.commit()?;
            Ok(())
        })?;

        let _ = self.record_audit(
            "world_profile.reviewed",
            Some("world_profile"),
            Some(&input.profile_id),
            serde_json::json!({ "status": input.status.as_str() }),
        );
        self.load_world_profile(&input.profile_id)
    }

    pub fn archive_world_profile(&self, profile_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let changed = self.database.with_writer(|connection| {
            let changed = connection.execute(
                "UPDATE world_profiles
                 SET archived_at = ?1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3 AND archived_at IS NULL;",
                params![now, profile_id, project_id],
            )?;
            Ok(changed)
        })?;
        if changed == 0 {
            return Err(CoreError::Validation(
                "That world profile no longer exists in this project.".to_string(),
            ));
        }
        let _ = self.record_audit(
            "world_profile.archived",
            Some("world_profile"),
            Some(profile_id),
            serde_json::json!({}),
        );
        Ok(())
    }

    pub fn link_world_profile_evidence(
        &self,
        input: LinkWorldProfileEvidenceInput,
    ) -> CoreResult<WorldProfile> {
        let project_id = self.manifest.project_id.to_string();
        self.ensure_active_world_profile(&input.profile_id)?;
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
                 FROM world_profile_evidence wpe
                 JOIN evidence e ON e.id = wpe.evidence_id AND e.project_id = wpe.project_id
                 WHERE wpe.project_id = ?1 AND wpe.profile_id = ?2
                   AND e.document_id = ?3 AND e.revision_id = ?4 AND e.block_index = ?5
                   AND e.char_start IS ?6 AND e.char_end IS ?7;",
                params![
                    project_id,
                    input.profile_id,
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
                    "That source passage is already attached to this profile.".to_string(),
                ));
            }
            transaction.execute(
                "INSERT INTO evidence
                    (id, project_id, document_id, revision_id, block_index, char_start, char_end,
                     excerpt, excerpt_hash, created_at)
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
                "INSERT INTO world_profile_evidence
                    (project_id, profile_id, evidence_id, created_at)
                 VALUES (?1, ?2, ?3, ?4);",
                params![project_id, input.profile_id, evidence_id, now],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "world_profile.evidence_linked",
            Some("world_profile"),
            Some(&input.profile_id),
            serde_json::json!({
                "documentId": input.document_id,
                "revisionId": input.revision_id,
                "blockIndex": input.block_index
            }),
        );
        self.load_world_profile(&input.profile_id)
    }

    pub fn unlink_world_profile_evidence(
        &self,
        profile_id: &str,
        evidence_id: &str,
    ) -> CoreResult<WorldProfile> {
        let project_id = self.manifest.project_id.to_string();
        self.ensure_active_world_profile(profile_id)?;
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let removed = transaction.execute(
                "DELETE FROM world_profile_evidence
                 WHERE project_id = ?1 AND profile_id = ?2 AND evidence_id = ?3;",
                params![project_id, profile_id, evidence_id],
            )?;
            if removed == 0 {
                return Err(CoreError::Validation(
                    "That evidence is not linked to this world profile.".to_string(),
                ));
            }
            let remaining: i64 = transaction.query_row(
                "SELECT (SELECT COUNT(*) FROM fact_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM relationship_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM event_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM world_profile_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM character_profile_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM character_state_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM character_knowledge_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM world_transition_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM world_rule_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM social_response_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM meaning_record_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2);",
                params![project_id, evidence_id],
                |row| row.get(0),
            )?;
            if remaining == 0 {
                transaction.execute(
                    "DELETE FROM evidence WHERE id = ?1 AND project_id = ?2;",
                    params![evidence_id, project_id],
                )?;
            }
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "world_profile.evidence_unlinked",
            Some("world_profile"),
            Some(profile_id),
            serde_json::json!({ "evidenceId": evidence_id }),
        );
        self.load_world_profile(profile_id)
    }

    fn active_profile_kind(&self, entity_id: &str) -> CoreResult<WorldProfileKind> {
        let project_id = self.manifest.project_id.to_string();
        let (status, kind): (String, String) = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT status, kind FROM entities
                         WHERE id = ?1 AND project_id = ?2;",
                    params![entity_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That entity no longer exists in this project.".to_string(),
                    )
                })
        })?;
        if status != "active" {
            return Err(CoreError::Validation(
                "Choose an active location or organization.".to_string(),
            ));
        }
        profile_kind_for_entity(EntityKind::parse(&kind)?)
    }

    fn ensure_active_world_profile(&self, profile_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let exists: i64 = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT COUNT(*) FROM world_profiles
                     WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
                    params![profile_id, project_id],
                    |row| row.get(0),
                )
                .map_err(CoreError::from)
        })?;
        if exists == 0 {
            return Err(CoreError::Validation(
                "That world profile no longer exists in this project.".to_string(),
            ));
        }
        Ok(())
    }

    fn load_world_profile(&self, profile_id: &str) -> CoreResult<WorldProfile> {
        let project_id = self.manifest.project_id.to_string();
        let row = self.database.with_reader(|connection| {
            connection
                .query_row(
                    &profile_select(),
                    params![project_id, profile_id],
                    read_profile_row,
                )
                .optional()
                .map_err(CoreError::from)
        })?;
        let row = row.ok_or_else(|| {
            CoreError::Validation(
                "That world profile no longer exists in this project.".to_string(),
            )
        })?;
        let evidence = self.load_joined_evidence("world_profile_evidence", &row.id)?;
        Ok(WorldProfile {
            id: row.id,
            entity: entity_reference(&row.entity_id, &row.entity_name, &row.entity_kind)?,
            kind: WorldProfileKind::parse(&row.profile_kind)?,
            parent: optional_entity_reference(
                row.parent_id.as_deref(),
                row.parent_name.as_deref(),
                row.parent_kind.as_deref(),
            )?,
            seat: optional_entity_reference(
                row.seat_id.as_deref(),
                row.seat_name.as_deref(),
                row.seat_kind.as_deref(),
            )?,
            summary: row.summary,
            details: row.details,
            founded_label: row.founded_label,
            dissolved_label: row.dissolved_label,
            review_status: FactReviewStatus::parse(&row.review_status)?,
            review_note: row.review_note,
            created_at: row.created_at,
            updated_at: row.updated_at,
            reviewed_at: row.reviewed_at,
            archived_at: row.archived_at,
            evidence,
        })
    }
}

fn profile_select() -> String {
    "SELECT p.id, p.profile_kind, p.summary, p.details, p.founded_label,
            p.dissolved_label, p.review_status, p.review_note, p.created_at, p.updated_at,
            p.reviewed_at, p.archived_at,
            e.id, e.name, e.kind,
            pe.id, pe.name, pe.kind,
            se.id, se.name, se.kind
     FROM world_profiles p
     JOIN entities e ON e.id = p.entity_id AND e.project_id = p.project_id
     LEFT JOIN entities pe ON pe.id = p.parent_entity_id AND pe.project_id = p.project_id
     LEFT JOIN entities se ON se.id = p.seat_entity_id AND se.project_id = p.project_id
     WHERE p.project_id = ?1 AND p.id = ?2 AND p.archived_at IS NULL;"
        .to_string()
}

fn read_profile_row(row: &Row<'_>) -> rusqlite::Result<WorldProfileRow> {
    Ok(WorldProfileRow {
        id: row.get(0)?,
        profile_kind: row.get(1)?,
        summary: row.get(2)?,
        details: row.get(3)?,
        founded_label: row.get(4)?,
        dissolved_label: row.get(5)?,
        review_status: row.get(6)?,
        review_note: row.get(7)?,
        created_at: row.get(8)?,
        updated_at: row.get(9)?,
        reviewed_at: row.get(10)?,
        archived_at: row.get(11)?,
        entity_id: row.get(12)?,
        entity_name: row.get(13)?,
        entity_kind: row.get(14)?,
        parent_id: row.get(15)?,
        parent_name: row.get(16)?,
        parent_kind: row.get(17)?,
        seat_id: row.get(18)?,
        seat_name: row.get(19)?,
        seat_kind: row.get(20)?,
    })
}

fn entity_reference(id: &str, name: &str, kind: &str) -> CoreResult<EntityReference> {
    Ok(EntityReference {
        id: id.to_string(),
        name: name.to_string(),
        kind: EntityKind::parse(kind)?,
    })
}

fn optional_entity_reference(
    id: Option<&str>,
    name: Option<&str>,
    kind: Option<&str>,
) -> CoreResult<Option<EntityReference>> {
    match (id, name, kind) {
        (Some(id), Some(name), Some(kind)) => Ok(Some(entity_reference(id, name, kind)?)),
        _ => Ok(None),
    }
}

fn validate_fields(
    summary: Option<&str>,
    details: Option<&str>,
    founded_label: Option<&str>,
    dissolved_label: Option<&str>,
    parent_entity_id: Option<String>,
    seat_entity_id: Option<String>,
) -> CoreResult<ProfileFields> {
    Ok(ProfileFields {
        parent_entity_id,
        seat_entity_id,
        summary: validate_description(summary)?,
        details: validate_world_details(details)?,
        founded_label: validate_optional_line(founded_label, "The founded label")?,
        dissolved_label: validate_optional_line(dissolved_label, "The dissolved label")?,
    })
}

fn validate_relations(
    transaction: &Transaction<'_>,
    project_id: &str,
    entity_id: &str,
    kind: WorldProfileKind,
    parent_entity_id: Option<&str>,
    seat_entity_id: Option<&str>,
) -> CoreResult<()> {
    if let Some(parent_id) = parent_entity_id {
        if parent_id == entity_id {
            return Err(CoreError::Validation(
                "A world profile cannot be its own parent.".to_string(),
            ));
        }
        let parent: Option<(String, String)> = transaction
            .query_row(
                "SELECT status, kind FROM entities
                 WHERE id = ?1 AND project_id = ?2;",
                params![parent_id, project_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;
        let (status, parent_kind) = parent.ok_or_else(|| {
            CoreError::Validation("Choose an active parent from this project.".to_string())
        })?;
        if status != "active" {
            return Err(CoreError::Validation(
                "The parent entity must be active.".to_string(),
            ));
        }
        if profile_kind_for_entity(EntityKind::parse(&parent_kind)?)? != kind {
            return Err(CoreError::Validation(
                "The parent must be the same kind as this profile.".to_string(),
            ));
        }

        let mut seen = HashSet::from([entity_id.to_string()]);
        let mut current = parent_id.to_string();
        loop {
            if !seen.insert(current.clone()) {
                return Err(CoreError::Validation(
                    "World profile parents cannot form a cycle.".to_string(),
                ));
            }
            let next: Option<String> = transaction
                .query_row(
                    "SELECT parent_entity_id FROM world_profiles
                     WHERE project_id = ?1 AND entity_id = ?2 AND archived_at IS NULL;",
                    params![project_id, current],
                    |row| row.get(0),
                )
                .optional()?
                .flatten();
            match next {
                Some(next_id) => current = next_id,
                None => break,
            }
        }
    }

    if let Some(seat_id) = seat_entity_id {
        if kind != WorldProfileKind::Organization {
            return Err(CoreError::Validation(
                "Only organizations can have a seat.".to_string(),
            ));
        }
        let seat: Option<(String, String)> = transaction
            .query_row(
                "SELECT status, kind FROM entities
                 WHERE id = ?1 AND project_id = ?2;",
                params![seat_id, project_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;
        let (status, seat_kind) = seat.ok_or_else(|| {
            CoreError::Validation("Choose an active seat location from this project.".to_string())
        })?;
        if status != "active" || seat_kind != EntityKind::Location.as_str() {
            return Err(CoreError::Validation(
                "The seat must be an active location.".to_string(),
            ));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests;

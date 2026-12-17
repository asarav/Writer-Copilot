//! Project-scoped authored social responses to story events.

use rusqlite::{OptionalExtension, Row, Transaction, params};

use crate::application::character_profiles::cleanup_orphaned_evidence;
use crate::application::project_service::ProjectSession;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::SocialResponseId;
use crate::domain::narrative::{FactReviewStatus, validate_review_note};
use crate::domain::project::now_rfc3339;
use crate::domain::social_responses::{
    SocialResponseStance, validate_optional_response_text, validate_response_label,
    validate_response_summary,
};
use crate::domain::world_rules::{WorldRuleCertainty, validate_optional_rule_label};
use crate::dto::{
    LinkSocialResponseEvidenceInput, ReviewSocialResponseInput, SaveSocialResponseInput,
    SocialResponse,
};

struct ResponseRow {
    id: String,
    event_id: String,
    event_title: String,
    frame_id: String,
    frame_label: String,
    timeline_id: Option<String>,
    timeline_label: Option<String>,
    responder_entity_id: Option<String>,
    responder_entity_name: Option<String>,
    responder_label: String,
    parent_entity_id: Option<String>,
    parent_entity_name: Option<String>,
    stance: String,
    summary: String,
    affected_population: Option<String>,
    incentives: Option<String>,
    information_access: Option<String>,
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

const RESPONSE_SELECT: &str =
    "SELECT sr.id, sr.event_id, ev.title, sr.frame_id, COALESCE(nf.label, ''),
            sr.timeline_id, nt.label, sr.responder_entity_id, re.name, sr.responder_label,
            sr.parent_entity_id, pe.name, sr.stance, sr.summary, sr.affected_population,
            sr.incentives, sr.information_access, sr.valid_from, sr.valid_to, sr.certainty,
            sr.review_status, sr.review_note, sr.reviewed_at, sr.archived_at,
            sr.created_at, sr.updated_at
     FROM social_responses sr
     JOIN events ev ON ev.id = sr.event_id AND ev.project_id = sr.project_id
     JOIN narrative_frames nf ON nf.id = sr.frame_id AND nf.project_id = sr.project_id
     LEFT JOIN narrative_timelines nt ON nt.id = sr.timeline_id AND nt.project_id = sr.project_id
     LEFT JOIN entities re ON re.id = sr.responder_entity_id AND re.project_id = sr.project_id
     LEFT JOIN entities pe ON pe.id = sr.parent_entity_id AND pe.project_id = sr.project_id";

fn read_response_row(row: &Row<'_>) -> rusqlite::Result<ResponseRow> {
    Ok(ResponseRow {
        id: row.get(0)?,
        event_id: row.get(1)?,
        event_title: row.get(2)?,
        frame_id: row.get(3)?,
        frame_label: row.get(4)?,
        timeline_id: row.get(5)?,
        timeline_label: row.get(6)?,
        responder_entity_id: row.get(7)?,
        responder_entity_name: row.get(8)?,
        responder_label: row.get(9)?,
        parent_entity_id: row.get(10)?,
        parent_entity_name: row.get(11)?,
        stance: row.get(12)?,
        summary: row.get(13)?,
        affected_population: row.get(14)?,
        incentives: row.get(15)?,
        information_access: row.get(16)?,
        valid_from: row.get(17)?,
        valid_to: row.get(18)?,
        certainty: row.get(19)?,
        review_status: row.get(20)?,
        review_note: row.get(21)?,
        reviewed_at: row.get(22)?,
        archived_at: row.get(23)?,
        created_at: row.get(24)?,
        updated_at: row.get(25)?,
    })
}

fn clean_optional(value: Option<&str>) -> Option<String> {
    value
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
}

fn require_entity(
    transaction: &Transaction<'_>,
    project_id: &str,
    entity_id: &str,
    allowed_kinds: Option<&[&str]>,
    label: &str,
) -> CoreResult<()> {
    let row: Option<(String, String)> = transaction
        .query_row(
            "SELECT status, kind FROM entities WHERE id = ?1 AND project_id = ?2;",
            params![entity_id, project_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?;
    let Some((status, kind)) = row else {
        return Err(CoreError::Validation(format!(
            "That {label} no longer exists in this project."
        )));
    };
    if status != "active" {
        return Err(CoreError::Validation(format!("Choose an active {label}.")));
    }
    if let Some(allowed) = allowed_kinds
        && !allowed.contains(&kind.as_str())
    {
        return Err(CoreError::Validation(format!(
            "Choose a valid {label} for this record."
        )));
    }
    Ok(())
}

fn require_context_row(
    transaction: &Transaction<'_>,
    table: &str,
    project_id: &str,
    id: &str,
    label: &str,
) -> CoreResult<()> {
    let sql =
        format!("SELECT 1 FROM {table} WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;");
    let exists: Option<i64> = transaction
        .query_row(&sql, params![id, project_id], |row| row.get(0))
        .optional()?;
    if exists.is_none() {
        return Err(CoreError::Validation(format!("Choose an active {label}.")));
    }
    Ok(())
}

fn validate_mutable_response(row: Option<(Option<String>, String)>) -> CoreResult<()> {
    let Some((archived_at, review_status)) = row else {
        return Err(CoreError::Validation(
            "That social response no longer exists in this project.".to_string(),
        ));
    };
    if archived_at.is_some() {
        return Err(CoreError::Validation(
            "An archived social response cannot be changed.".to_string(),
        ));
    }
    if review_status == "superseded" {
        return Err(CoreError::Validation(
            "A superseded social response cannot be changed.".to_string(),
        ));
    }
    Ok(())
}

impl ProjectSession {
    pub fn list_social_responses(
        &self,
        event_id: Option<&str>,
        entity_id: Option<&str>,
    ) -> CoreResult<Vec<SocialResponse>> {
        let target_event = clean_optional(event_id);
        let target_entity = clean_optional(entity_id);
        if target_event.is_none() && target_entity.is_none() {
            return Err(CoreError::Validation(
                "Choose an event or entity to list social responses.".to_string(),
            ));
        }
        let project_id = self.manifest.project_id.to_string();
        let rows = self.database.with_reader(|connection| {
            if let Some(event_id) = target_event.as_deref() {
                let exists: Option<i64> = connection
                    .query_row(
                        "SELECT 1 FROM events WHERE id = ?1 AND project_id = ?2;",
                        params![event_id, project_id],
                        |row| row.get(0),
                    )
                    .optional()?;
                if exists.is_none() {
                    return Err(CoreError::Validation(
                        "That event no longer exists in this project.".to_string(),
                    ));
                }
            }
            if let Some(entity_id) = target_entity.as_deref() {
                let exists: Option<i64> = connection
                    .query_row(
                        "SELECT 1 FROM entities WHERE id = ?1 AND project_id = ?2;",
                        params![entity_id, project_id],
                        |row| row.get(0),
                    )
                    .optional()?;
                if exists.is_none() {
                    return Err(CoreError::Validation(
                        "That entity no longer exists in this project.".to_string(),
                    ));
                }
            }
            let sql = format!(
                "{RESPONSE_SELECT}
                 WHERE sr.project_id = ?1 AND sr.archived_at IS NULL
                   AND (?2 IS NULL OR sr.event_id = ?2)
                   AND (?3 IS NULL OR sr.responder_entity_id = ?3 OR sr.parent_entity_id = ?3)
                 ORDER BY sr.created_at ASC, sr.id ASC;"
            );
            let mut statement = connection.prepare(&sql)?;
            let rows = statement
                .query_map(
                    params![project_id, target_event, target_entity],
                    read_response_row,
                )?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        rows.into_iter()
            .map(|row| self.build_social_response(row))
            .collect()
    }

    pub fn save_social_response(
        &self,
        input: SaveSocialResponseInput,
    ) -> CoreResult<SocialResponse> {
        let event_id = input.event_id.trim().to_string();
        let frame_id = input.frame_id.trim().to_string();
        let timeline_id = clean_optional(input.timeline_id.as_deref());
        let responder_entity_id = clean_optional(input.responder_entity_id.as_deref());
        let responder_label = validate_response_label(&input.responder_label)?;
        let parent_entity_id = clean_optional(input.parent_entity_id.as_deref());
        let summary = validate_response_summary(&input.summary)?;
        let affected_population = validate_optional_response_text(
            input.affected_population.as_deref(),
            "Affected population",
            200,
        )?;
        let incentives =
            validate_optional_response_text(input.incentives.as_deref(), "Incentives", 1_000)?;
        let information_access = validate_optional_response_text(
            input.information_access.as_deref(),
            "Information access",
            1_000,
        )?;
        let valid_from = validate_optional_rule_label(input.valid_from.as_deref(), "Valid from")?;
        let valid_to = validate_optional_rule_label(input.valid_to.as_deref(), "Valid to")?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let new_id = SocialResponseId::new().to_string();
        let (response_id, created) = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            require_context_row(&transaction, "events", &project_id, &event_id, "event")?;
            require_context_row(
                &transaction,
                "narrative_frames",
                &project_id,
                &frame_id,
                "narrative frame",
            )?;
            if let Some(timeline_id) = timeline_id.as_deref() {
                require_context_row(
                    &transaction,
                    "narrative_timelines",
                    &project_id,
                    timeline_id,
                    "narrative timeline",
                )?;
            }
            if let Some(entity_id) = responder_entity_id.as_deref() {
                require_entity(
                    &transaction,
                    &project_id,
                    entity_id,
                    None,
                    "responder entity",
                )?;
            }
            if let Some(entity_id) = parent_entity_id.as_deref() {
                require_entity(
                    &transaction,
                    &project_id,
                    entity_id,
                    Some(&["organization", "location", "group", "institution"]),
                    "parent organization, location, group, or institution",
                )?;
            }
            if let Some(response_id) = input.response_id.as_deref() {
                let existing: Option<(Option<String>, String)> = transaction
                    .query_row(
                        "SELECT archived_at, review_status FROM social_responses
                         WHERE id = ?1 AND project_id = ?2;",
                        params![response_id, project_id],
                        |row| Ok((row.get(0)?, row.get(1)?)),
                    )
                    .optional()?;
                validate_mutable_response(existing)?;
                transaction.execute(
                    "UPDATE social_responses
                     SET event_id = ?1, frame_id = ?2, timeline_id = ?3,
                         responder_entity_id = ?4, responder_label = ?5,
                         parent_entity_id = ?6, stance = ?7, summary = ?8,
                         affected_population = ?9, incentives = ?10,
                         information_access = ?11, valid_from = ?12, valid_to = ?13,
                         certainty = ?14, review_status = 'unreviewed', review_note = '',
                         reviewed_at = NULL, updated_at = ?15
                     WHERE id = ?16 AND project_id = ?17;",
                    params![
                        event_id,
                        frame_id,
                        timeline_id,
                        responder_entity_id,
                        responder_label,
                        parent_entity_id,
                        input.stance.as_str(),
                        summary,
                        affected_population,
                        incentives,
                        information_access,
                        valid_from,
                        valid_to,
                        input.certainty.as_str(),
                        now,
                        response_id,
                        project_id
                    ],
                )?;
                transaction.commit()?;
                Ok((response_id.to_string(), false))
            } else {
                transaction.execute(
                    "INSERT INTO social_responses
                        (id, project_id, event_id, frame_id, timeline_id,
                         responder_entity_id, responder_label, parent_entity_id,
                         stance, summary, affected_population, incentives,
                         information_access, valid_from, valid_to, certainty,
                         review_status, review_note, reviewed_at, archived_at,
                         created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13,
                             ?14, ?15, ?16, 'unreviewed', '', NULL, NULL, ?17, ?17);",
                    params![
                        new_id,
                        project_id,
                        event_id,
                        frame_id,
                        timeline_id,
                        responder_entity_id,
                        responder_label,
                        parent_entity_id,
                        input.stance.as_str(),
                        summary,
                        affected_population,
                        incentives,
                        information_access,
                        valid_from,
                        valid_to,
                        input.certainty.as_str(),
                        now
                    ],
                )?;
                transaction.commit()?;
                Ok((new_id, true))
            }
        })?;
        let _ = self.record_audit(
            if created {
                "social_response.created"
            } else {
                "social_response.updated"
            },
            Some("social_response"),
            Some(&response_id),
            serde_json::json!({
                "eventId": event_id,
                "stance": input.stance.as_str(),
                "created": created
            }),
        );
        self.load_social_response(&response_id)
    }

    pub fn review_social_response(
        &self,
        input: ReviewSocialResponseInput,
    ) -> CoreResult<SocialResponse> {
        let note = validate_review_note(input.note.as_deref())?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let reviewed_at = input.status.is_reviewed().then_some(now.as_str());
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let row: Option<(Option<String>, String)> = transaction
                .query_row(
                    "SELECT archived_at, review_status FROM social_responses
                     WHERE id = ?1 AND project_id = ?2;",
                    params![input.response_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?;
            validate_mutable_response(row)?;
            transaction.execute(
                "UPDATE social_responses
                 SET review_status = ?1, review_note = ?2, reviewed_at = ?3, updated_at = ?4
                 WHERE id = ?5 AND project_id = ?6;",
                params![
                    input.status.as_str(),
                    note,
                    reviewed_at,
                    now,
                    input.response_id,
                    project_id
                ],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "social_response.reviewed",
            Some("social_response"),
            Some(&input.response_id),
            serde_json::json!({ "status": input.status.as_str() }),
        );
        self.load_social_response(&input.response_id)
    }

    pub fn archive_social_response(&self, response_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let changed = self.database.with_writer(|connection| {
            let changed = connection.execute(
                "UPDATE social_responses SET archived_at = ?1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3 AND archived_at IS NULL;",
                params![now, response_id, project_id],
            )?;
            Ok(changed)
        })?;
        if changed == 0 {
            return Err(CoreError::Validation(
                "That social response no longer exists in this project.".to_string(),
            ));
        }
        let _ = self.record_audit(
            "social_response.archived",
            Some("social_response"),
            Some(response_id),
            serde_json::json!({}),
        );
        Ok(())
    }

    fn ensure_mutable_response(&self, response_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let row: Option<(Option<String>, String)> = self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT archived_at, review_status FROM social_responses
                     WHERE id = ?1 AND project_id = ?2;",
                    params![response_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?;
            Ok(row)
        })?;
        validate_mutable_response(row)
    }

    pub fn link_social_response_evidence(
        &self,
        input: LinkSocialResponseEvidenceInput,
    ) -> CoreResult<SocialResponse> {
        self.ensure_mutable_response(&input.response_id)?;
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
                 FROM social_response_evidence re
                 JOIN evidence e ON e.id = re.evidence_id AND e.project_id = re.project_id
                 WHERE re.project_id = ?1 AND re.response_id = ?2
                   AND e.document_id = ?3 AND e.revision_id = ?4 AND e.block_index = ?5
                   AND e.char_start IS ?6 AND e.char_end IS ?7;",
                params![
                    project_id,
                    input.response_id,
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
                    "That source passage is already attached to this social response.".to_string(),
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
                "INSERT INTO social_response_evidence
                    (project_id, response_id, evidence_id, created_at)
                 VALUES (?1, ?2, ?3, ?4);",
                params![project_id, input.response_id, evidence_id, now],
            )?;
            transaction.execute(
                "UPDATE social_responses SET updated_at = ?1 WHERE id = ?2 AND project_id = ?3;",
                params![now, input.response_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "social_response.evidence_linked",
            Some("social_response"),
            Some(&input.response_id),
            serde_json::json!({
                "documentId": input.document_id,
                "revisionId": input.revision_id,
                "blockIndex": input.block_index
            }),
        );
        self.load_social_response(&input.response_id)
    }

    pub fn unlink_social_response_evidence(
        &self,
        response_id: &str,
        evidence_id: &str,
    ) -> CoreResult<SocialResponse> {
        self.ensure_mutable_response(response_id)?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let removed = transaction.execute(
                "DELETE FROM social_response_evidence
                 WHERE project_id = ?1 AND response_id = ?2 AND evidence_id = ?3;",
                params![project_id, response_id, evidence_id],
            )?;
            if removed == 0 {
                return Err(CoreError::Validation(
                    "That evidence is not linked to this social response.".to_string(),
                ));
            }
            cleanup_orphaned_evidence(&transaction, &project_id, evidence_id)?;
            transaction.execute(
                "UPDATE social_responses SET updated_at = ?1 WHERE id = ?2 AND project_id = ?3;",
                params![now, response_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "social_response.evidence_unlinked",
            Some("social_response"),
            Some(response_id),
            serde_json::json!({ "evidenceId": evidence_id }),
        );
        self.load_social_response(response_id)
    }

    fn load_social_response(&self, response_id: &str) -> CoreResult<SocialResponse> {
        let project_id = self.manifest.project_id.to_string();
        let row = self.database.with_reader(|connection| {
            let sql = format!("{RESPONSE_SELECT} WHERE sr.project_id = ?1 AND sr.id = ?2;");
            connection
                .query_row(&sql, params![project_id, response_id], read_response_row)
                .optional()
                .map_err(CoreError::from)
        })?;
        let row = row.ok_or_else(|| {
            CoreError::Validation(
                "That social response no longer exists in this project.".to_string(),
            )
        })?;
        self.build_social_response(row)
    }

    fn build_social_response(&self, row: ResponseRow) -> CoreResult<SocialResponse> {
        let evidence = self.load_joined_evidence("social_response_evidence", &row.id)?;
        Ok(SocialResponse {
            id: row.id,
            event_id: row.event_id,
            event_title: row.event_title,
            frame_id: row.frame_id,
            frame_label: row.frame_label,
            timeline_id: row.timeline_id,
            timeline_label: row.timeline_label,
            responder_entity_id: row.responder_entity_id,
            responder_entity_name: row.responder_entity_name,
            responder_label: row.responder_label,
            parent_entity_id: row.parent_entity_id,
            parent_entity_name: row.parent_entity_name,
            stance: SocialResponseStance::parse(&row.stance)?,
            summary: row.summary,
            affected_population: row.affected_population,
            incentives: row.incentives,
            information_access: row.information_access,
            valid_from: row.valid_from,
            valid_to: row.valid_to,
            certainty: WorldRuleCertainty::parse(&row.certainty)?,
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

#[cfg(test)]
mod tests;

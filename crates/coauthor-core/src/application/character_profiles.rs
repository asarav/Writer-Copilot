//! Project-scoped character profiles and time-varying states.
//!
//! Profiles and states are author-entered. Evidence uses the shared anchors and
//! staleness rules. Nothing here changes manuscript text or other narrative
//! records.

use rusqlite::{OptionalExtension, Row, Transaction, params};

use crate::application::project_service::ProjectSession;
use crate::domain::character_profiles::{
    CharacterStateKind, validate_character_line, validate_character_state_label,
    validate_character_text, validate_optional_character_label,
};
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::{CharacterProfileId, CharacterStateId};
use crate::domain::narrative::EntityKind;
use crate::domain::project::now_rfc3339;
use crate::dto::{
    CharacterProfile, CharacterState, EntityReference, LinkCharacterProfileEvidenceInput,
    LinkCharacterStateEvidenceInput, SaveCharacterProfileInput, SaveCharacterStateInput,
};

struct ProfileRow {
    id: String,
    entity_id: String,
    entity_name: String,
    entity_kind: String,
    summary: String,
    temperament: String,
    values_notes: String,
    motivations: String,
    fears: String,
    strengths: String,
    weaknesses: String,
    behavior_patterns: String,
    speech_profile: String,
    physical_expression: String,
    social_behavior: String,
    created_at: String,
    updated_at: String,
}

struct ProfileFields {
    summary: String,
    temperament: String,
    values_notes: String,
    motivations: String,
    fears: String,
    strengths: String,
    weaknesses: String,
    behavior_patterns: String,
    speech_profile: String,
    physical_expression: String,
    social_behavior: String,
}

struct StateRow {
    id: String,
    character_entity_id: String,
    kind: String,
    label: String,
    details: String,
    frame_id: String,
    frame_label: String,
    timeline_id: Option<String>,
    timeline_label: Option<String>,
    event_id: Option<String>,
    event_title: Option<String>,
    time_label: Option<String>,
    valid_from: Option<String>,
    valid_to: Option<String>,
    created_at: String,
    updated_at: String,
    archived_at: Option<String>,
}

struct StateFields {
    kind: CharacterStateKind,
    label: String,
    details: String,
    frame_id: String,
    timeline_id: Option<String>,
    event_id: Option<String>,
    time_label: Option<String>,
    valid_from: Option<String>,
    valid_to: Option<String>,
}

impl ProjectSession {
    pub fn get_character_profile(&self, entity_id: &str) -> CoreResult<Option<CharacterProfile>> {
        self.ensure_active_character(entity_id)?;
        let project_id = self.manifest.project_id.to_string();
        let profile_id = self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT id FROM character_profiles
                     WHERE project_id = ?1 AND entity_id = ?2;",
                    params![project_id, entity_id],
                    |row| row.get::<_, String>(0),
                )
                .optional()?;
            Ok(row)
        })?;
        match profile_id {
            Some(profile_id) => self.load_character_profile(&profile_id).map(Some),
            None => Ok(None),
        }
    }

    pub fn save_character_profile(
        &self,
        input: SaveCharacterProfileInput,
    ) -> CoreResult<CharacterProfile> {
        self.ensure_active_character(&input.entity_id)?;
        let fields = validate_profile_fields(&input)?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let new_id = CharacterProfileId::new().to_string();
        let (profile_id, created) = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let existing: Option<String> = transaction
                .query_row(
                    "SELECT id FROM character_profiles
                     WHERE project_id = ?1 AND entity_id = ?2;",
                    params![project_id, input.entity_id],
                    |row| row.get(0),
                )
                .optional()?;
            let (profile_id, created) = if let Some(profile_id) = existing {
                transaction.execute(
                    "UPDATE character_profiles
                     SET summary = ?1, temperament = ?2, values_notes = ?3,
                         motivations = ?4, fears = ?5, strengths = ?6, weaknesses = ?7,
                         behavior_patterns = ?8, speech_profile = ?9,
                         physical_expression = ?10, social_behavior = ?11, updated_at = ?12
                     WHERE id = ?13 AND project_id = ?14;",
                    params![
                        fields.summary,
                        fields.temperament,
                        fields.values_notes,
                        fields.motivations,
                        fields.fears,
                        fields.strengths,
                        fields.weaknesses,
                        fields.behavior_patterns,
                        fields.speech_profile,
                        fields.physical_expression,
                        fields.social_behavior,
                        now,
                        profile_id,
                        project_id
                    ],
                )?;
                (profile_id, false)
            } else {
                transaction.execute(
                    "INSERT INTO character_profiles
                        (id, project_id, entity_id, summary, temperament, values_notes,
                         motivations, fears, strengths, weaknesses, behavior_patterns,
                         speech_profile, physical_expression, social_behavior,
                         created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14,
                             ?15, ?15);",
                    params![
                        new_id,
                        project_id,
                        input.entity_id,
                        fields.summary,
                        fields.temperament,
                        fields.values_notes,
                        fields.motivations,
                        fields.fears,
                        fields.strengths,
                        fields.weaknesses,
                        fields.behavior_patterns,
                        fields.speech_profile,
                        fields.physical_expression,
                        fields.social_behavior,
                        now
                    ],
                )?;
                (new_id, true)
            };
            transaction.commit()?;
            Ok((profile_id, created))
        })?;

        let event_type = if created {
            "character_profile.created"
        } else {
            "character_profile.updated"
        };
        let _ = self.record_audit(
            event_type,
            Some("character_profile"),
            Some(&profile_id),
            serde_json::json!({ "entityId": input.entity_id }),
        );
        self.load_character_profile(&profile_id)
    }

    pub fn link_character_profile_evidence(
        &self,
        input: LinkCharacterProfileEvidenceInput,
    ) -> CoreResult<CharacterProfile> {
        self.ensure_character_profile(&input.profile_id)?;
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
                 FROM character_profile_evidence cpe
                 JOIN evidence e ON e.id = cpe.evidence_id AND e.project_id = cpe.project_id
                 WHERE cpe.project_id = ?1 AND cpe.profile_id = ?2
                   AND e.document_id = ?3 AND e.revision_id = ?4
                   AND e.block_index = ?5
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
                    "That source passage is already attached to this character profile."
                        .to_string(),
                ));
            }
            insert_profile_evidence(
                &transaction,
                &project_id,
                &input.profile_id,
                &evidence_id,
                &input.document_id,
                &input.revision_id,
                input.block_index,
                input.char_start,
                input.char_end,
                &excerpt,
                &hash,
                &now,
            )?;
            transaction.execute(
                "UPDATE character_profiles SET updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3;",
                params![now, input.profile_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "character_profile.evidence_linked",
            Some("character_profile"),
            Some(&input.profile_id),
            serde_json::json!({
                "documentId": input.document_id,
                "revisionId": input.revision_id,
                "blockIndex": input.block_index
            }),
        );
        self.load_character_profile(&input.profile_id)
    }

    pub fn unlink_character_profile_evidence(
        &self,
        profile_id: &str,
        evidence_id: &str,
    ) -> CoreResult<CharacterProfile> {
        self.ensure_character_profile(profile_id)?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let removed = transaction.execute(
                "DELETE FROM character_profile_evidence
                 WHERE project_id = ?1 AND profile_id = ?2 AND evidence_id = ?3;",
                params![project_id, profile_id, evidence_id],
            )?;
            if removed == 0 {
                return Err(CoreError::Validation(
                    "That evidence is not linked to this character profile.".to_string(),
                ));
            }
            cleanup_orphaned_evidence(&transaction, &project_id, evidence_id)?;
            transaction.execute(
                "UPDATE character_profiles SET updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3;",
                params![now, profile_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "character_profile.evidence_unlinked",
            Some("character_profile"),
            Some(profile_id),
            serde_json::json!({ "evidenceId": evidence_id }),
        );
        self.load_character_profile(profile_id)
    }

    pub fn list_character_states(&self, entity_id: &str) -> CoreResult<Vec<CharacterState>> {
        self.ensure_active_character(entity_id)?;
        let project_id = self.manifest.project_id.to_string();
        let rows = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT cs.id, cs.character_entity_id, cs.kind, cs.label, cs.details,
                        cs.frame_id, f.label, cs.timeline_id, t.label,
                        cs.event_id, e.title, cs.time_label, cs.valid_from, cs.valid_to,
                        cs.created_at, cs.updated_at, cs.archived_at
                 FROM character_states cs
                 JOIN narrative_frames f
                   ON f.id = cs.frame_id AND f.project_id = cs.project_id
                 LEFT JOIN narrative_timelines t
                   ON t.id = cs.timeline_id AND t.project_id = cs.project_id
                 LEFT JOIN events e
                   ON e.id = cs.event_id AND e.project_id = cs.project_id
                 WHERE cs.project_id = ?1 AND cs.character_entity_id = ?2
                   AND cs.archived_at IS NULL
                 ORDER BY CASE WHEN cs.valid_from IS NULL OR trim(cs.valid_from) = ''
                               THEN 1 ELSE 0 END,
                          cs.valid_from ASC, cs.created_at ASC, cs.id ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id, entity_id], read_state_row)?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        rows.into_iter()
            .map(|row| self.build_character_state(row))
            .collect()
    }

    pub fn save_character_state(
        &self,
        input: SaveCharacterStateInput,
    ) -> CoreResult<CharacterState> {
        self.ensure_active_character(&input.entity_id)?;
        let fields = validate_state_fields(&input)?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let new_id = CharacterStateId::new().to_string();
        let (state_id, created) = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            validate_state_targets(
                &transaction,
                &project_id,
                &fields.frame_id,
                fields.timeline_id.as_deref(),
                fields.event_id.as_deref(),
            )?;
            if let Some(state_id) = input.state_id.as_deref() {
                let existing: Option<(String, Option<String>)> = transaction
                    .query_row(
                        "SELECT character_entity_id, archived_at FROM character_states
                         WHERE id = ?1 AND project_id = ?2;",
                        params![state_id, project_id],
                        |row| Ok((row.get(0)?, row.get(1)?)),
                    )
                    .optional()?;
                let Some((owner_id, archived_at)) = existing else {
                    return Err(CoreError::Validation(
                        "That character state no longer exists in this project.".to_string(),
                    ));
                };
                if owner_id != input.entity_id {
                    return Err(CoreError::Validation(
                        "That character state no longer exists in this project.".to_string(),
                    ));
                }
                if archived_at.is_some() {
                    return Err(CoreError::Validation(
                        "An archived character state cannot be edited.".to_string(),
                    ));
                }
                transaction.execute(
                    "UPDATE character_states
                     SET kind = ?1, label = ?2, details = ?3, frame_id = ?4,
                         timeline_id = ?5, event_id = ?6, time_label = ?7,
                         valid_from = ?8, valid_to = ?9, updated_at = ?10
                     WHERE id = ?11 AND project_id = ?12;",
                    params![
                        fields.kind.as_str(),
                        fields.label,
                        fields.details,
                        fields.frame_id,
                        fields.timeline_id,
                        fields.event_id,
                        fields.time_label,
                        fields.valid_from,
                        fields.valid_to,
                        now,
                        state_id,
                        project_id
                    ],
                )?;
                transaction.commit()?;
                Ok((state_id.to_string(), false))
            } else {
                transaction.execute(
                    "INSERT INTO character_states
                        (id, project_id, character_entity_id, kind, label, details,
                         frame_id, timeline_id, event_id, time_label, valid_from, valid_to,
                         created_at, updated_at, archived_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?13, NULL);",
                    params![
                        new_id,
                        project_id,
                        input.entity_id,
                        fields.kind.as_str(),
                        fields.label,
                        fields.details,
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
            "character_state.created"
        } else {
            "character_state.updated"
        };
        let _ = self.record_audit(
            event_type,
            Some("character_state"),
            Some(&state_id),
            serde_json::json!({
                "entityId": input.entity_id,
                "kind": fields.kind.as_str()
            }),
        );
        self.load_character_state(&state_id)
    }

    pub fn archive_character_state(&self, state_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let changed = self.database.with_writer(|connection| {
            let changed = connection.execute(
                "UPDATE character_states
                 SET archived_at = ?1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3 AND archived_at IS NULL;",
                params![now, state_id, project_id],
            )?;
            Ok(changed)
        })?;
        if changed == 0 {
            return Err(CoreError::Validation(
                "That character state no longer exists in this project.".to_string(),
            ));
        }
        let _ = self.record_audit(
            "character_state.archived",
            Some("character_state"),
            Some(state_id),
            serde_json::json!({}),
        );
        Ok(())
    }

    pub fn link_character_state_evidence(
        &self,
        input: LinkCharacterStateEvidenceInput,
    ) -> CoreResult<CharacterState> {
        self.ensure_active_character_state(&input.state_id)?;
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
                 FROM character_state_evidence cse
                 JOIN evidence e ON e.id = cse.evidence_id AND e.project_id = cse.project_id
                 WHERE cse.project_id = ?1 AND cse.state_id = ?2
                   AND e.document_id = ?3 AND e.revision_id = ?4
                   AND e.block_index = ?5
                   AND e.char_start IS ?6 AND e.char_end IS ?7;",
                params![
                    project_id,
                    input.state_id,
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
                    "That source passage is already attached to this character state.".to_string(),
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
                "INSERT INTO character_state_evidence
                    (project_id, state_id, evidence_id, created_at)
                 VALUES (?1, ?2, ?3, ?4);",
                params![project_id, input.state_id, evidence_id, now],
            )?;
            transaction.execute(
                "UPDATE character_states SET updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3;",
                params![now, input.state_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "character_state.evidence_linked",
            Some("character_state"),
            Some(&input.state_id),
            serde_json::json!({
                "documentId": input.document_id,
                "revisionId": input.revision_id,
                "blockIndex": input.block_index
            }),
        );
        self.load_character_state(&input.state_id)
    }

    pub fn unlink_character_state_evidence(
        &self,
        state_id: &str,
        evidence_id: &str,
    ) -> CoreResult<CharacterState> {
        self.ensure_active_character_state(state_id)?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let removed = transaction.execute(
                "DELETE FROM character_state_evidence
                 WHERE project_id = ?1 AND state_id = ?2 AND evidence_id = ?3;",
                params![project_id, state_id, evidence_id],
            )?;
            if removed == 0 {
                return Err(CoreError::Validation(
                    "That evidence is not linked to this character state.".to_string(),
                ));
            }
            cleanup_orphaned_evidence(&transaction, &project_id, evidence_id)?;
            transaction.execute(
                "UPDATE character_states SET updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3;",
                params![now, state_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "character_state.evidence_unlinked",
            Some("character_state"),
            Some(state_id),
            serde_json::json!({ "evidenceId": evidence_id }),
        );
        self.load_character_state(state_id)
    }

    fn ensure_active_character(&self, entity_id: &str) -> CoreResult<()> {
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
                "Character profiles belong only to characters.".to_string(),
            ));
        }
        Ok(())
    }

    fn ensure_character_profile(&self, profile_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let exists: i64 = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT COUNT(*) FROM character_profiles
                     WHERE id = ?1 AND project_id = ?2;",
                    params![profile_id, project_id],
                    |row| row.get(0),
                )
                .map_err(CoreError::from)
        })?;
        if exists == 0 {
            return Err(CoreError::Validation(
                "That character profile no longer exists in this project.".to_string(),
            ));
        }
        Ok(())
    }

    fn ensure_active_character_state(&self, state_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let exists: i64 = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT COUNT(*) FROM character_states
                     WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
                    params![state_id, project_id],
                    |row| row.get(0),
                )
                .map_err(CoreError::from)
        })?;
        if exists == 0 {
            return Err(CoreError::Validation(
                "That character state no longer exists in this project.".to_string(),
            ));
        }
        Ok(())
    }

    fn load_character_profile(&self, profile_id: &str) -> CoreResult<CharacterProfile> {
        let project_id = self.manifest.project_id.to_string();
        let row = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT p.id, p.entity_id, e.name, e.kind,
                            p.summary, p.temperament, p.values_notes, p.motivations,
                            p.fears, p.strengths, p.weaknesses, p.behavior_patterns,
                            p.speech_profile, p.physical_expression, p.social_behavior,
                            p.created_at, p.updated_at
                     FROM character_profiles p
                     JOIN entities e ON e.id = p.entity_id AND e.project_id = p.project_id
                     WHERE p.project_id = ?1 AND p.id = ?2;",
                    params![project_id, profile_id],
                    read_profile_row,
                )
                .optional()
                .map_err(CoreError::from)
        })?;
        let row = row.ok_or_else(|| {
            CoreError::Validation(
                "That character profile no longer exists in this project.".to_string(),
            )
        })?;
        let evidence = self.load_joined_evidence("character_profile_evidence", &row.id)?;
        Ok(CharacterProfile {
            id: row.id,
            entity: EntityReference {
                id: row.entity_id,
                name: row.entity_name,
                kind: EntityKind::parse(&row.entity_kind)?,
            },
            summary: row.summary,
            temperament: row.temperament,
            values_notes: row.values_notes,
            motivations: row.motivations,
            fears: row.fears,
            strengths: row.strengths,
            weaknesses: row.weaknesses,
            behavior_patterns: row.behavior_patterns,
            speech_profile: row.speech_profile,
            physical_expression: row.physical_expression,
            social_behavior: row.social_behavior,
            created_at: row.created_at,
            updated_at: row.updated_at,
            evidence,
        })
    }

    fn load_character_state(&self, state_id: &str) -> CoreResult<CharacterState> {
        let project_id = self.manifest.project_id.to_string();
        let row = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT cs.id, cs.character_entity_id, cs.kind, cs.label, cs.details,
                            cs.frame_id, f.label, cs.timeline_id, t.label,
                            cs.event_id, e.title, cs.time_label, cs.valid_from, cs.valid_to,
                            cs.created_at, cs.updated_at, cs.archived_at
                     FROM character_states cs
                     JOIN narrative_frames f
                       ON f.id = cs.frame_id AND f.project_id = cs.project_id
                     LEFT JOIN narrative_timelines t
                       ON t.id = cs.timeline_id AND t.project_id = cs.project_id
                     LEFT JOIN events e
                       ON e.id = cs.event_id AND e.project_id = cs.project_id
                     WHERE cs.project_id = ?1 AND cs.id = ?2;",
                    params![project_id, state_id],
                    read_state_row,
                )
                .optional()
                .map_err(CoreError::from)
        })?;
        let row = row.ok_or_else(|| {
            CoreError::Validation(
                "That character state no longer exists in this project.".to_string(),
            )
        })?;
        self.build_character_state(row)
    }

    fn build_character_state(&self, row: StateRow) -> CoreResult<CharacterState> {
        let kind = CharacterStateKind::parse(&row.kind)?;
        let evidence = self.load_joined_evidence("character_state_evidence", &row.id)?;
        Ok(CharacterState {
            id: row.id,
            character_entity_id: row.character_entity_id,
            kind,
            label: row.label,
            details: row.details,
            frame_id: row.frame_id,
            frame_label: row.frame_label,
            timeline_id: row.timeline_id,
            timeline_label: row.timeline_label,
            event_id: row.event_id,
            event_title: row.event_title,
            time_label: row.time_label,
            valid_from: row.valid_from,
            valid_to: row.valid_to,
            created_at: row.created_at,
            updated_at: row.updated_at,
            archived_at: row.archived_at,
            evidence,
        })
    }
}

fn read_profile_row(row: &Row<'_>) -> rusqlite::Result<ProfileRow> {
    Ok(ProfileRow {
        id: row.get(0)?,
        entity_id: row.get(1)?,
        entity_name: row.get(2)?,
        entity_kind: row.get(3)?,
        summary: row.get(4)?,
        temperament: row.get(5)?,
        values_notes: row.get(6)?,
        motivations: row.get(7)?,
        fears: row.get(8)?,
        strengths: row.get(9)?,
        weaknesses: row.get(10)?,
        behavior_patterns: row.get(11)?,
        speech_profile: row.get(12)?,
        physical_expression: row.get(13)?,
        social_behavior: row.get(14)?,
        created_at: row.get(15)?,
        updated_at: row.get(16)?,
    })
}

fn read_state_row(row: &Row<'_>) -> rusqlite::Result<StateRow> {
    Ok(StateRow {
        id: row.get(0)?,
        character_entity_id: row.get(1)?,
        kind: row.get(2)?,
        label: row.get(3)?,
        details: row.get(4)?,
        frame_id: row.get(5)?,
        frame_label: row.get(6)?,
        timeline_id: row.get(7)?,
        timeline_label: row.get(8)?,
        event_id: row.get(9)?,
        event_title: row.get(10)?,
        time_label: row.get(11)?,
        valid_from: row.get(12)?,
        valid_to: row.get(13)?,
        created_at: row.get(14)?,
        updated_at: row.get(15)?,
        archived_at: row.get(16)?,
    })
}

fn validate_profile_fields(input: &SaveCharacterProfileInput) -> CoreResult<ProfileFields> {
    Ok(ProfileFields {
        summary: validate_character_line(input.summary.as_deref(), "The character summary")?,
        temperament: validate_character_text(input.temperament.as_deref(), "Temperament")?,
        values_notes: validate_character_text(input.values_notes.as_deref(), "Values notes")?,
        motivations: validate_character_text(input.motivations.as_deref(), "Motivations")?,
        fears: validate_character_text(input.fears.as_deref(), "Fears")?,
        strengths: validate_character_text(input.strengths.as_deref(), "Strengths")?,
        weaknesses: validate_character_text(input.weaknesses.as_deref(), "Weaknesses")?,
        behavior_patterns: validate_character_text(
            input.behavior_patterns.as_deref(),
            "Behavior patterns",
        )?,
        speech_profile: validate_character_text(input.speech_profile.as_deref(), "Speech profile")?,
        physical_expression: validate_character_text(
            input.physical_expression.as_deref(),
            "Physical expression",
        )?,
        social_behavior: validate_character_text(
            input.social_behavior.as_deref(),
            "Social behavior",
        )?,
    })
}

fn validate_state_fields(input: &SaveCharacterStateInput) -> CoreResult<StateFields> {
    let frame_id = input.frame_id.trim().to_string();
    if frame_id.is_empty() {
        return Err(CoreError::Validation(
            "Choose an active narrative frame.".to_string(),
        ));
    }
    Ok(StateFields {
        kind: input.kind,
        label: validate_character_state_label(&input.label)?,
        details: validate_character_text(input.details.as_deref(), "Character state details")?,
        frame_id,
        timeline_id: normalize_id(input.timeline_id.as_deref()),
        event_id: normalize_id(input.event_id.as_deref()),
        time_label: validate_optional_character_label(
            input.time_label.as_deref(),
            "The time label",
        )?,
        valid_from: validate_optional_character_label(
            input.valid_from.as_deref(),
            "The valid-from label",
        )?,
        valid_to: validate_optional_character_label(
            input.valid_to.as_deref(),
            "The valid-to label",
        )?,
    })
}

fn normalize_id(value: Option<&str>) -> Option<String> {
    let value = value?.trim();
    if value.is_empty() {
        None
    } else {
        Some(value.to_string())
    }
}

fn validate_state_targets(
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

#[allow(clippy::too_many_arguments)]
fn insert_profile_evidence(
    transaction: &Transaction<'_>,
    project_id: &str,
    profile_id: &str,
    evidence_id: &str,
    document_id: &str,
    revision_id: &str,
    block_index: u32,
    char_start: Option<u32>,
    char_end: Option<u32>,
    excerpt: &str,
    hash: &str,
    now: &str,
) -> CoreResult<()> {
    transaction.execute(
        "INSERT INTO evidence
            (id, project_id, document_id, revision_id, block_index,
             char_start, char_end, excerpt, excerpt_hash, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10);",
        params![
            evidence_id,
            project_id,
            document_id,
            revision_id,
            block_index,
            char_start,
            char_end,
            excerpt,
            hash,
            now
        ],
    )?;
    transaction.execute(
        "INSERT INTO character_profile_evidence
            (project_id, profile_id, evidence_id, created_at)
         VALUES (?1, ?2, ?3, ?4);",
        params![project_id, profile_id, evidence_id, now],
    )?;
    Ok(())
}

pub(crate) fn cleanup_orphaned_evidence(
    transaction: &Transaction<'_>,
    project_id: &str,
    evidence_id: &str,
) -> CoreResult<()> {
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
    Ok(())
}

#[cfg(test)]
mod tests;

//! Project-scoped scenes and events.
//!
//! Phase 2.4 stores author-entered records. Scenes anchor to committed manuscript
//! blocks. Events may link to scenes and use the shared evidence table.

use rusqlite::{Connection, OptionalExtension, Row, params};

use crate::application::project_service::ProjectSession;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::{EventRecordId, SceneId};
use crate::domain::narrative::{
    AnchorStatus, EntityKind, FactReviewStatus, block_text_at, validate_optional_line,
    validate_review_note,
};
use crate::domain::narrative_structure::validate_narrative_order_positions;
use crate::domain::project::now_rfc3339;
use crate::domain::scenes_and_events::{
    validate_block_range, validate_narrative_summary, validate_narrative_title,
};
use crate::dto::{
    CreateEventInput, CreateSceneInput, EntityReference, EventReference, LinkEventEvidenceInput,
    LinkEventParticipantInput, LinkEventSceneInput, LinkSceneParticipantInput, NarrativeEvent,
    NarrativeOrder, ReviewEventInput, ReviewSceneInput, Scene, SceneReference, UpdateEventInput,
    UpdateSceneInput,
};
use crate::infrastructure::revision_store::read_revision;

struct SceneRow {
    id: String,
    document_id: String,
    document_title: String,
    revision_id: String,
    revision_number: u32,
    start_block: u32,
    end_block: u32,
    title: String,
    summary: String,
    frame_id: String,
    timeline_id: Option<String>,
    location_entity_id: Option<String>,
    story_order: Option<u32>,
    reveal_order: Option<u32>,
    manuscript_order: Option<u32>,
    review_status: String,
    review_note: String,
    created_at: String,
    updated_at: String,
    reviewed_at: Option<String>,
    archived_at: Option<String>,
}

struct EventRow {
    id: String,
    title: String,
    summary: String,
    frame_id: String,
    timeline_id: Option<String>,
    location_entity_id: Option<String>,
    time_label: Option<String>,
    valid_from: Option<String>,
    valid_to: Option<String>,
    story_order: Option<u32>,
    reveal_order: Option<u32>,
    manuscript_order: Option<u32>,
    review_status: String,
    review_note: String,
    created_at: String,
    updated_at: String,
    reviewed_at: Option<String>,
    archived_at: Option<String>,
}

struct SceneFields {
    title: String,
    summary: String,
    frame_id: String,
    timeline_id: Option<String>,
    location_entity_id: Option<String>,
    order: NarrativeOrder,
    time_label: Option<String>,
    valid_from: Option<String>,
    valid_to: Option<String>,
}

struct SceneFieldInput<'a> {
    project_id: &'a str,
    field: &'static str,
    title: &'a str,
    summary: Option<&'a str>,
    frame_id: &'a str,
    timeline_id: Option<&'a str>,
    location_entity_id: Option<&'a str>,
    order: NarrativeOrder,
    time_label: Option<&'a str>,
    valid_from: Option<&'a str>,
    valid_to: Option<&'a str>,
}

#[derive(Clone, Copy)]
enum OrderAxis {
    Story,
    Reveal,
    Manuscript,
}

impl ProjectSession {
    pub fn list_scenes(&self, document_id: Option<&str>) -> CoreResult<Vec<Scene>> {
        let project_id = self.manifest.project_id.to_string();
        if let Some(document_id) = document_id {
            self.database.with_reader(|connection| {
                let active: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM documents
                     WHERE id = ?1 AND project_id = ?2 AND status = 'active';",
                    params![document_id, project_id],
                    |row| row.get(0),
                )?;
                if active == 0 {
                    return Err(CoreError::Validation(
                        "That document is not active in this project.".to_string(),
                    ));
                }
                Ok(())
            })?;
        }
        let ids = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT s.id
                 FROM scenes s
                 JOIN documents d ON d.id = s.document_id AND d.project_id = s.project_id
                 WHERE s.project_id = ?1 AND s.archived_at IS NULL
                   AND (?2 IS NULL OR s.document_id = ?2)
                 ORDER BY d.title COLLATE NOCASE, s.manuscript_order IS NULL,
                          s.manuscript_order, s.created_at, s.id;",
            )?;
            let rows = statement
                .query_map(params![project_id, document_id], |row| row.get(0))?
                .collect::<Result<Vec<String>, _>>()?;
            Ok(rows)
        })?;
        ids.into_iter().map(|id| self.load_scene(&id)).collect()
    }

    pub fn list_events(&self) -> CoreResult<Vec<NarrativeEvent>> {
        let project_id = self.manifest.project_id.to_string();
        let ids = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT id FROM events
                 WHERE project_id = ?1 AND archived_at IS NULL
                 ORDER BY manuscript_order IS NULL, manuscript_order, created_at, id;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| row.get(0))?
                .collect::<Result<Vec<String>, _>>()?;
            Ok(rows)
        })?;
        ids.into_iter().map(|id| self.load_event(&id)).collect()
    }

    pub fn create_scene(&self, input: CreateSceneInput) -> CoreResult<Scene> {
        let project_id = self.manifest.project_id.to_string();
        let scene_id = SceneId::new().to_string();
        let now = now_rfc3339();
        validate_block_range(input.start_block, input.end_block)?;
        self.validate_scene_anchor(
            &project_id,
            &input.document_id,
            &input.revision_id,
            input.start_block,
            input.end_block,
        )?;
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let fields = validate_scene_fields(
                &transaction,
                SceneFieldInput {
                    project_id: &project_id,
                    field: "scene",
                    title: &input.title,
                    summary: input.summary.as_deref(),
                    frame_id: &input.frame_id,
                    timeline_id: input.timeline_id.as_deref(),
                    location_entity_id: input.location_entity_id.as_deref(),
                    order: input.order,
                    time_label: None,
                    valid_from: None,
                    valid_to: None,
                },
            )?;
            ensure_order_available(
                &transaction,
                "scenes",
                &project_id,
                fields.timeline_id.as_deref(),
                OrderAxis::Story,
                fields.order.story_order,
                None,
            )?;
            ensure_order_available(
                &transaction,
                "scenes",
                &project_id,
                fields.timeline_id.as_deref(),
                OrderAxis::Reveal,
                fields.order.reveal_order,
                None,
            )?;
            ensure_order_available(
                &transaction,
                "scenes",
                &project_id,
                fields.timeline_id.as_deref(),
                OrderAxis::Manuscript,
                fields.order.manuscript_order,
                None,
            )?;
            transaction.execute(
                "INSERT INTO scenes
                    (id, project_id, document_id, revision_id, start_block, end_block, title,
                     summary, frame_id, timeline_id, location_entity_id, story_order, reveal_order,
                     manuscript_order, review_status, review_note, created_at, updated_at,
                     reviewed_at, archived_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14,
                         'unreviewed', '', ?15, ?15, NULL, NULL);",
                params![
                    scene_id,
                    project_id,
                    input.document_id,
                    input.revision_id,
                    input.start_block,
                    input.end_block,
                    fields.title,
                    fields.summary,
                    fields.frame_id,
                    fields.timeline_id,
                    fields.location_entity_id,
                    fields.order.story_order,
                    fields.order.reveal_order,
                    fields.order.manuscript_order,
                    now
                ],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "scene.created",
            Some("scene"),
            Some(&scene_id),
            serde_json::json!({ "documentId": input.document_id }),
        );
        self.load_scene(&scene_id)
    }

    pub fn update_scene(&self, input: UpdateSceneInput) -> CoreResult<Scene> {
        let project_id = self.manifest.project_id.to_string();
        validate_block_range(input.start_block, input.end_block)?;
        self.validate_scene_anchor(
            &project_id,
            &input.document_id,
            &input.revision_id,
            input.start_block,
            input.end_block,
        )?;
        let previous = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let previous_status: String = transaction
                .query_row(
                    "SELECT review_status FROM scenes
                     WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
                    params![input.scene_id, project_id],
                    |row| row.get(0),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That scene no longer exists in this project.".to_string(),
                    )
                })?;
            if previous_status == "superseded" {
                return Err(CoreError::Validation(
                    "A superseded scene cannot be edited.".to_string(),
                ));
            }
            let fields = validate_scene_fields(
                &transaction,
                SceneFieldInput {
                    project_id: &project_id,
                    field: "scene",
                    title: &input.title,
                    summary: input.summary.as_deref(),
                    frame_id: &input.frame_id,
                    timeline_id: input.timeline_id.as_deref(),
                    location_entity_id: input.location_entity_id.as_deref(),
                    order: input.order,
                    time_label: None,
                    valid_from: None,
                    valid_to: None,
                },
            )?;
            for (axis, value) in [
                (OrderAxis::Story, fields.order.story_order),
                (OrderAxis::Reveal, fields.order.reveal_order),
                (OrderAxis::Manuscript, fields.order.manuscript_order),
            ] {
                ensure_order_available(
                    &transaction,
                    "scenes",
                    &project_id,
                    fields.timeline_id.as_deref(),
                    axis,
                    value,
                    Some(&input.scene_id),
                )?;
            }
            transaction.execute(
                "UPDATE scenes
                 SET document_id = ?1, revision_id = ?2, start_block = ?3, end_block = ?4,
                     title = ?5, summary = ?6, frame_id = ?7, timeline_id = ?8,
                     location_entity_id = ?9, story_order = ?10, reveal_order = ?11,
                     manuscript_order = ?12, review_status = 'unreviewed', review_note = '',
                     reviewed_at = NULL, updated_at = ?13
                 WHERE id = ?14 AND project_id = ?15 AND archived_at IS NULL;",
                params![
                    input.document_id,
                    input.revision_id,
                    input.start_block,
                    input.end_block,
                    fields.title,
                    fields.summary,
                    fields.frame_id,
                    fields.timeline_id,
                    fields.location_entity_id,
                    fields.order.story_order,
                    fields.order.reveal_order,
                    fields.order.manuscript_order,
                    now_rfc3339(),
                    input.scene_id,
                    project_id
                ],
            )?;
            transaction.commit()?;
            Ok(previous_status)
        })?;
        let _ = self.record_audit(
            "scene.updated",
            Some("scene"),
            Some(&input.scene_id),
            serde_json::json!({ "previousReviewStatus": previous }),
        );
        self.load_scene(&input.scene_id)
    }

    pub fn review_scene(&self, input: ReviewSceneInput) -> CoreResult<Scene> {
        let project_id = self.manifest.project_id.to_string();
        let note = validate_review_note(input.note.as_deref())?;
        let status = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let previous: String = transaction
                .query_row(
                    "SELECT review_status FROM scenes
                     WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
                    params![input.scene_id, project_id],
                    |row| row.get(0),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That scene no longer exists in this project.".to_string(),
                    )
                })?;
            if previous == "superseded" {
                return Err(CoreError::Validation(
                    "A superseded scene cannot be reviewed again.".to_string(),
                ));
            }
            let now = now_rfc3339();
            let reviewed_at = input.status.is_reviewed().then_some(now.as_str());
            transaction.execute(
                "UPDATE scenes
                 SET review_status = ?1, review_note = ?2, reviewed_at = ?3, updated_at = ?4
                 WHERE id = ?5 AND project_id = ?6 AND archived_at IS NULL;",
                params![
                    input.status.as_str(),
                    note,
                    reviewed_at,
                    now,
                    input.scene_id,
                    project_id
                ],
            )?;
            transaction.commit()?;
            Ok(previous)
        })?;
        let _ = self.record_audit(
            "scene.reviewed",
            Some("scene"),
            Some(&input.scene_id),
            serde_json::json!({ "previousStatus": status, "status": input.status.as_str() }),
        );
        self.load_scene(&input.scene_id)
    }

    pub fn archive_scene(&self, scene_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let changed = self.database.with_writer(|connection| {
            let changed = connection.execute(
                "UPDATE scenes SET archived_at = ?1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3 AND archived_at IS NULL;",
                params![now, scene_id, project_id],
            )?;
            Ok(changed)
        })?;
        if changed == 0 {
            return Err(CoreError::Validation(
                "That scene no longer exists in this project.".to_string(),
            ));
        }
        let _ = self.record_audit(
            "scene.archived",
            Some("scene"),
            Some(scene_id),
            serde_json::json!({}),
        );
        Ok(())
    }

    pub fn link_scene_participant(&self, input: LinkSceneParticipantInput) -> CoreResult<Scene> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            ensure_active_scene(&transaction, &project_id, &input.scene_id)?;
            ensure_active_entity(&transaction, &project_id, &input.entity_id)?;
            let exists: i64 = transaction.query_row(
                "SELECT COUNT(*) FROM scene_participants
                 WHERE project_id = ?1 AND scene_id = ?2 AND entity_id = ?3;",
                params![project_id, input.scene_id, input.entity_id],
                |row| row.get(0),
            )?;
            if exists > 0 {
                return Err(CoreError::Validation(
                    "That participant is already linked to this scene.".to_string(),
                ));
            }
            transaction.execute(
                "INSERT INTO scene_participants (project_id, scene_id, entity_id, created_at)
                 VALUES (?1, ?2, ?3, ?4);",
                params![project_id, input.scene_id, input.entity_id, now_rfc3339()],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "scene.participant_linked",
            Some("scene"),
            Some(&input.scene_id),
            serde_json::json!({ "entityId": input.entity_id }),
        );
        self.load_scene(&input.scene_id)
    }

    pub fn unlink_scene_participant(&self, scene_id: &str, entity_id: &str) -> CoreResult<Scene> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            ensure_scene_exists(&transaction, &project_id, scene_id)?;
            let removed = transaction.execute(
                "DELETE FROM scene_participants
                 WHERE project_id = ?1 AND scene_id = ?2 AND entity_id = ?3;",
                params![project_id, scene_id, entity_id],
            )?;
            if removed == 0 {
                return Err(CoreError::Validation(
                    "That participant is not linked to this scene.".to_string(),
                ));
            }
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "scene.participant_unlinked",
            Some("scene"),
            Some(scene_id),
            serde_json::json!({ "entityId": entity_id }),
        );
        self.load_scene(scene_id)
    }

    pub fn create_event(&self, input: CreateEventInput) -> CoreResult<NarrativeEvent> {
        let project_id = self.manifest.project_id.to_string();
        let event_id = EventRecordId::new().to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let fields = validate_scene_fields(
                &transaction,
                SceneFieldInput {
                    project_id: &project_id,
                    field: "event",
                    title: &input.title,
                    summary: input.summary.as_deref(),
                    frame_id: &input.frame_id,
                    timeline_id: input.timeline_id.as_deref(),
                    location_entity_id: input.location_entity_id.as_deref(),
                    order: input.order,
                    time_label: input.time_label.as_deref(),
                    valid_from: input.valid_from.as_deref(),
                    valid_to: input.valid_to.as_deref(),
                },
            )?;
            for (axis, value) in [
                (OrderAxis::Story, fields.order.story_order),
                (OrderAxis::Reveal, fields.order.reveal_order),
                (OrderAxis::Manuscript, fields.order.manuscript_order),
            ] {
                ensure_order_available(
                    &transaction,
                    "events",
                    &project_id,
                    fields.timeline_id.as_deref(),
                    axis,
                    value,
                    None,
                )?;
            }
            transaction.execute(
                "INSERT INTO events
                    (id, project_id, title, summary, frame_id, timeline_id, location_entity_id,
                     time_label, valid_from, valid_to, story_order, reveal_order,
                     manuscript_order, review_status, review_note, created_at, updated_at,
                     reviewed_at, archived_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13,
                         'unreviewed', '', ?14, ?14, NULL, NULL);",
                params![
                    event_id,
                    project_id,
                    fields.title,
                    fields.summary,
                    fields.frame_id,
                    fields.timeline_id,
                    fields.location_entity_id,
                    fields.time_label,
                    fields.valid_from,
                    fields.valid_to,
                    fields.order.story_order,
                    fields.order.reveal_order,
                    fields.order.manuscript_order,
                    now
                ],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "event.created",
            Some("event"),
            Some(&event_id),
            serde_json::json!({}),
        );
        self.load_event(&event_id)
    }

    pub fn update_event(&self, input: UpdateEventInput) -> CoreResult<NarrativeEvent> {
        let project_id = self.manifest.project_id.to_string();
        let previous = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let previous_status: String = transaction
                .query_row(
                    "SELECT review_status FROM events
                     WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
                    params![input.event_id, project_id],
                    |row| row.get(0),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That event no longer exists in this project.".to_string(),
                    )
                })?;
            if previous_status == "superseded" {
                return Err(CoreError::Validation(
                    "A superseded event cannot be edited.".to_string(),
                ));
            }
            let fields = validate_scene_fields(
                &transaction,
                SceneFieldInput {
                    project_id: &project_id,
                    field: "event",
                    title: &input.title,
                    summary: input.summary.as_deref(),
                    frame_id: &input.frame_id,
                    timeline_id: input.timeline_id.as_deref(),
                    location_entity_id: input.location_entity_id.as_deref(),
                    order: input.order,
                    time_label: input.time_label.as_deref(),
                    valid_from: input.valid_from.as_deref(),
                    valid_to: input.valid_to.as_deref(),
                },
            )?;
            for (axis, value) in [
                (OrderAxis::Story, fields.order.story_order),
                (OrderAxis::Reveal, fields.order.reveal_order),
                (OrderAxis::Manuscript, fields.order.manuscript_order),
            ] {
                ensure_order_available(
                    &transaction,
                    "events",
                    &project_id,
                    fields.timeline_id.as_deref(),
                    axis,
                    value,
                    Some(&input.event_id),
                )?;
            }
            transaction.execute(
                "UPDATE events
                 SET title = ?1, summary = ?2, frame_id = ?3, timeline_id = ?4,
                     location_entity_id = ?5, time_label = ?6, valid_from = ?7, valid_to = ?8,
                     story_order = ?9, reveal_order = ?10, manuscript_order = ?11,
                     review_status = 'unreviewed', review_note = '', reviewed_at = NULL,
                     updated_at = ?12
                 WHERE id = ?13 AND project_id = ?14 AND archived_at IS NULL;",
                params![
                    fields.title,
                    fields.summary,
                    fields.frame_id,
                    fields.timeline_id,
                    fields.location_entity_id,
                    fields.time_label,
                    fields.valid_from,
                    fields.valid_to,
                    fields.order.story_order,
                    fields.order.reveal_order,
                    fields.order.manuscript_order,
                    now_rfc3339(),
                    input.event_id,
                    project_id
                ],
            )?;
            transaction.commit()?;
            Ok(previous_status)
        })?;
        let _ = self.record_audit(
            "event.updated",
            Some("event"),
            Some(&input.event_id),
            serde_json::json!({ "previousReviewStatus": previous }),
        );
        self.load_event(&input.event_id)
    }

    pub fn review_event(&self, input: ReviewEventInput) -> CoreResult<NarrativeEvent> {
        let project_id = self.manifest.project_id.to_string();
        let note = validate_review_note(input.note.as_deref())?;
        let previous = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let previous: String = transaction
                .query_row(
                    "SELECT review_status FROM events
                     WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
                    params![input.event_id, project_id],
                    |row| row.get(0),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That event no longer exists in this project.".to_string(),
                    )
                })?;
            if previous == "superseded" {
                return Err(CoreError::Validation(
                    "A superseded event cannot be reviewed again.".to_string(),
                ));
            }
            let now = now_rfc3339();
            let reviewed_at = input.status.is_reviewed().then_some(now.as_str());
            transaction.execute(
                "UPDATE events
                 SET review_status = ?1, review_note = ?2, reviewed_at = ?3, updated_at = ?4
                 WHERE id = ?5 AND project_id = ?6 AND archived_at IS NULL;",
                params![
                    input.status.as_str(),
                    note,
                    reviewed_at,
                    now,
                    input.event_id,
                    project_id
                ],
            )?;
            transaction.commit()?;
            Ok(previous)
        })?;
        let _ = self.record_audit(
            "event.reviewed",
            Some("event"),
            Some(&input.event_id),
            serde_json::json!({ "previousStatus": previous, "status": input.status.as_str() }),
        );
        self.load_event(&input.event_id)
    }

    pub fn archive_event(&self, event_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let changed = self.database.with_writer(|connection| {
            let changed = connection.execute(
                "UPDATE events SET archived_at = ?1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3 AND archived_at IS NULL;",
                params![now, event_id, project_id],
            )?;
            Ok(changed)
        })?;
        if changed == 0 {
            return Err(CoreError::Validation(
                "That event no longer exists in this project.".to_string(),
            ));
        }
        let _ = self.record_audit(
            "event.archived",
            Some("event"),
            Some(event_id),
            serde_json::json!({}),
        );
        Ok(())
    }

    pub fn link_event_scene(&self, input: LinkEventSceneInput) -> CoreResult<NarrativeEvent> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            ensure_active_event(&transaction, &project_id, &input.event_id)?;
            ensure_active_scene(&transaction, &project_id, &input.scene_id)?;
            let exists: i64 = transaction.query_row(
                "SELECT COUNT(*) FROM scene_events
                 WHERE project_id = ?1 AND scene_id = ?2 AND event_id = ?3;",
                params![project_id, input.scene_id, input.event_id],
                |row| row.get(0),
            )?;
            if exists > 0 {
                return Err(CoreError::Validation(
                    "That scene is already linked to this event.".to_string(),
                ));
            }
            transaction.execute(
                "INSERT INTO scene_events (project_id, scene_id, event_id, created_at)
                 VALUES (?1, ?2, ?3, ?4);",
                params![project_id, input.scene_id, input.event_id, now_rfc3339()],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "event.scene_linked",
            Some("event"),
            Some(&input.event_id),
            serde_json::json!({ "sceneId": input.scene_id }),
        );
        self.load_event(&input.event_id)
    }

    pub fn unlink_event_scene(&self, event_id: &str, scene_id: &str) -> CoreResult<NarrativeEvent> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            ensure_event_exists(&transaction, &project_id, event_id)?;
            let removed = transaction.execute(
                "DELETE FROM scene_events
                 WHERE project_id = ?1 AND event_id = ?2 AND scene_id = ?3;",
                params![project_id, event_id, scene_id],
            )?;
            if removed == 0 {
                return Err(CoreError::Validation(
                    "That scene is not linked to this event.".to_string(),
                ));
            }
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "event.scene_unlinked",
            Some("event"),
            Some(event_id),
            serde_json::json!({ "sceneId": scene_id }),
        );
        self.load_event(event_id)
    }

    pub fn link_event_participant(
        &self,
        input: LinkEventParticipantInput,
    ) -> CoreResult<NarrativeEvent> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            ensure_active_event(&transaction, &project_id, &input.event_id)?;
            ensure_active_entity(&transaction, &project_id, &input.entity_id)?;
            let exists: i64 = transaction.query_row(
                "SELECT COUNT(*) FROM event_participants
                 WHERE project_id = ?1 AND event_id = ?2 AND entity_id = ?3;",
                params![project_id, input.event_id, input.entity_id],
                |row| row.get(0),
            )?;
            if exists > 0 {
                return Err(CoreError::Validation(
                    "That participant is already linked to this event.".to_string(),
                ));
            }
            transaction.execute(
                "INSERT INTO event_participants (project_id, event_id, entity_id, created_at)
                 VALUES (?1, ?2, ?3, ?4);",
                params![project_id, input.event_id, input.entity_id, now_rfc3339()],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "event.participant_linked",
            Some("event"),
            Some(&input.event_id),
            serde_json::json!({ "entityId": input.entity_id }),
        );
        self.load_event(&input.event_id)
    }

    pub fn unlink_event_participant(
        &self,
        event_id: &str,
        entity_id: &str,
    ) -> CoreResult<NarrativeEvent> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            ensure_event_exists(&transaction, &project_id, event_id)?;
            let removed = transaction.execute(
                "DELETE FROM event_participants
                 WHERE project_id = ?1 AND event_id = ?2 AND entity_id = ?3;",
                params![project_id, event_id, entity_id],
            )?;
            if removed == 0 {
                return Err(CoreError::Validation(
                    "That participant is not linked to this event.".to_string(),
                ));
            }
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "event.participant_unlinked",
            Some("event"),
            Some(event_id),
            serde_json::json!({ "entityId": entity_id }),
        );
        self.load_event(event_id)
    }

    pub fn link_event_evidence(&self, input: LinkEventEvidenceInput) -> CoreResult<NarrativeEvent> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let exists: i64 = connection.query_row(
                "SELECT COUNT(*) FROM events
                 WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
                params![input.event_id, project_id],
                |row| row.get(0),
            )?;
            if exists == 0 {
                return Err(CoreError::Validation(
                    "That event no longer exists in this project.".to_string(),
                ));
            }
            Ok(())
        })?;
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
                "INSERT INTO event_evidence (project_id, event_id, evidence_id, created_at)
                 VALUES (?1, ?2, ?3, ?4);",
                params![project_id, input.event_id, evidence_id, now],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "event.evidence_linked",
            Some("event"),
            Some(&input.event_id),
            serde_json::json!({
                "documentId": input.document_id,
                "revisionId": input.revision_id,
                "blockIndex": input.block_index
            }),
        );
        self.load_event(&input.event_id)
    }

    pub fn unlink_event_evidence(
        &self,
        event_id: &str,
        evidence_id: &str,
    ) -> CoreResult<NarrativeEvent> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let removed = transaction.execute(
                "DELETE FROM event_evidence
                 WHERE project_id = ?1 AND event_id = ?2 AND evidence_id = ?3;",
                params![project_id, event_id, evidence_id],
            )?;
            if removed == 0 {
                return Err(CoreError::Validation(
                    "That evidence is not linked to this event.".to_string(),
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
            "event.evidence_unlinked",
            Some("event"),
            Some(event_id),
            serde_json::json!({ "evidenceId": evidence_id }),
        );
        self.load_event(event_id)
    }

    fn validate_scene_anchor(
        &self,
        project_id: &str,
        document_id: &str,
        revision_id: &str,
        start_block: u32,
        end_block: u32,
    ) -> CoreResult<()> {
        let storage_path: String = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT r.storage_path
                     FROM documents d
                     JOIN revisions r ON r.document_id = d.id AND r.project_id = d.project_id
                     WHERE d.id = ?1 AND d.project_id = ?2 AND d.status = 'active'
                       AND r.id = ?3 AND r.project_id = ?2;",
                    params![document_id, project_id, revision_id],
                    |row| row.get(0),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "Choose an active document and committed revision from this project."
                            .to_string(),
                    )
                })
        })?;
        let envelope = read_revision(&self.paths, &storage_path, document_id)?;
        for block in [start_block, end_block] {
            if block_text_at(&envelope.content, block as usize).is_none() {
                return Err(CoreError::Validation(
                    "The selected block range no longer exists in this revision.".to_string(),
                ));
            }
        }
        Ok(())
    }

    fn evaluate_scene_anchor(
        &self,
        document_id: &str,
        revision_id: &str,
        start_block: u32,
        end_block: u32,
    ) -> (AnchorStatus, Option<String>, bool) {
        let project_id = self.manifest.project_id.to_string();
        let values = self.database.with_reader(|connection| {
            let current: Option<(String, Option<String>, String)> = connection
                .query_row(
                    "SELECT d.status, d.current_revision_id, r.storage_path
                     FROM documents d
                     JOIN revisions r ON r.id = ?2 AND r.document_id = d.id
                     WHERE d.id = ?1 AND d.project_id = ?3 AND r.project_id = ?3;",
                    params![document_id, revision_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )
                .optional()?;
            Ok(current)
        });
        let Ok(Some((status, current_revision, storage_path))) = values else {
            return (
                AnchorStatus::Stale,
                Some("The source document or revision is missing.".to_string()),
                false,
            );
        };
        if status != "active" {
            return (
                AnchorStatus::Stale,
                Some("The source document is archived.".to_string()),
                false,
            );
        }
        let is_current = current_revision.as_deref() == Some(revision_id);
        if !is_current {
            return (
                AnchorStatus::Stale,
                Some("The document has a newer revision.".to_string()),
                false,
            );
        }
        let envelope = match read_revision(&self.paths, &storage_path, document_id) {
            Ok(envelope) => envelope,
            Err(_) => {
                return (
                    AnchorStatus::Stale,
                    Some("The source revision could not be read.".to_string()),
                    is_current,
                );
            }
        };
        if block_text_at(&envelope.content, start_block as usize).is_none()
            || block_text_at(&envelope.content, end_block as usize).is_none()
        {
            return (
                AnchorStatus::Stale,
                Some("The anchored block range no longer exists.".to_string()),
                is_current,
            );
        }
        (AnchorStatus::Current, None, is_current)
    }

    fn load_scene(&self, scene_id: &str) -> CoreResult<Scene> {
        let project_id = self.manifest.project_id.to_string();
        let row: Option<SceneRow> = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT s.id, s.document_id, d.title, s.revision_id, r.revision_number,
                            s.start_block, s.end_block, s.title, s.summary, s.frame_id,
                            s.timeline_id, s.location_entity_id, s.story_order, s.reveal_order,
                            s.manuscript_order, s.review_status, s.review_note, s.created_at,
                            s.updated_at, s.reviewed_at, s.archived_at
                     FROM scenes s
                     JOIN documents d ON d.id = s.document_id AND d.project_id = s.project_id
                     JOIN revisions r ON r.id = s.revision_id AND r.project_id = s.project_id
                     WHERE s.id = ?1 AND s.project_id = ?2;",
                    params![scene_id, project_id],
                    |row| {
                        Ok(SceneRow {
                            id: row.get(0)?,
                            document_id: row.get(1)?,
                            document_title: row.get(2)?,
                            revision_id: row.get(3)?,
                            revision_number: count_u32(row, 4)?,
                            start_block: count_u32(row, 5)?,
                            end_block: count_u32(row, 6)?,
                            title: row.get(7)?,
                            summary: row.get(8)?,
                            frame_id: row.get(9)?,
                            timeline_id: row.get(10)?,
                            location_entity_id: row.get(11)?,
                            story_order: optional_u32(row, 12)?,
                            reveal_order: optional_u32(row, 13)?,
                            manuscript_order: optional_u32(row, 14)?,
                            review_status: row.get(15)?,
                            review_note: row.get(16)?,
                            created_at: row.get(17)?,
                            updated_at: row.get(18)?,
                            reviewed_at: row.get(19)?,
                            archived_at: row.get(20)?,
                        })
                    },
                )
                .optional()
                .map_err(CoreError::from)
        })?;
        let Some(row) = row else {
            return Err(CoreError::Validation(
                "That scene no longer exists in this project.".to_string(),
            ));
        };
        let location = self.load_entity_ref(row.location_entity_id.as_deref())?;
        let participants = self.load_scene_participants(&row.id)?;
        let events = self.load_scene_events(&row.id)?;
        let (anchor_status, stale_reason, is_current_revision) = self.evaluate_scene_anchor(
            &row.document_id,
            &row.revision_id,
            row.start_block,
            row.end_block,
        );
        Ok(Scene {
            id: row.id,
            document_id: row.document_id,
            document_title: row.document_title,
            revision_id: row.revision_id,
            revision_number: row.revision_number,
            start_block: row.start_block,
            end_block: row.end_block,
            title: row.title,
            summary: row.summary,
            frame_id: row.frame_id,
            timeline_id: row.timeline_id,
            location,
            participants,
            events,
            order: NarrativeOrder {
                story_order: row.story_order,
                reveal_order: row.reveal_order,
                manuscript_order: row.manuscript_order,
            },
            review_status: FactReviewStatus::parse(&row.review_status)?,
            review_note: row.review_note,
            anchor_status,
            stale_reason,
            is_current_revision,
            created_at: row.created_at,
            updated_at: row.updated_at,
            reviewed_at: row.reviewed_at,
            archived_at: row.archived_at,
        })
    }

    fn load_event(&self, event_id: &str) -> CoreResult<NarrativeEvent> {
        let project_id = self.manifest.project_id.to_string();
        let row: Option<EventRow> = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT id, title, summary, frame_id, timeline_id, location_entity_id,
                            time_label, valid_from, valid_to, story_order, reveal_order,
                            manuscript_order, review_status, review_note, created_at, updated_at,
                            reviewed_at, archived_at
                     FROM events
                     WHERE id = ?1 AND project_id = ?2;",
                    params![event_id, project_id],
                    |row| {
                        Ok(EventRow {
                            id: row.get(0)?,
                            title: row.get(1)?,
                            summary: row.get(2)?,
                            frame_id: row.get(3)?,
                            timeline_id: row.get(4)?,
                            location_entity_id: row.get(5)?,
                            time_label: row.get(6)?,
                            valid_from: row.get(7)?,
                            valid_to: row.get(8)?,
                            story_order: optional_u32(row, 9)?,
                            reveal_order: optional_u32(row, 10)?,
                            manuscript_order: optional_u32(row, 11)?,
                            review_status: row.get(12)?,
                            review_note: row.get(13)?,
                            created_at: row.get(14)?,
                            updated_at: row.get(15)?,
                            reviewed_at: row.get(16)?,
                            archived_at: row.get(17)?,
                        })
                    },
                )
                .optional()
                .map_err(CoreError::from)
        })?;
        let Some(row) = row else {
            return Err(CoreError::Validation(
                "That event no longer exists in this project.".to_string(),
            ));
        };
        Ok(NarrativeEvent {
            id: row.id.clone(),
            title: row.title,
            summary: row.summary,
            frame_id: row.frame_id,
            timeline_id: row.timeline_id,
            location: self.load_entity_ref(row.location_entity_id.as_deref())?,
            time_label: row.time_label,
            valid_from: row.valid_from,
            valid_to: row.valid_to,
            participants: self.load_event_participants(&row.id)?,
            scenes: self.load_event_scenes(&row.id)?,
            evidence: self.load_joined_evidence("event_evidence", &row.id)?,
            order: NarrativeOrder {
                story_order: row.story_order,
                reveal_order: row.reveal_order,
                manuscript_order: row.manuscript_order,
            },
            review_status: FactReviewStatus::parse(&row.review_status)?,
            review_note: row.review_note,
            created_at: row.created_at,
            updated_at: row.updated_at,
            reviewed_at: row.reviewed_at,
            archived_at: row.archived_at,
        })
    }

    fn load_entity_ref(&self, entity_id: Option<&str>) -> CoreResult<Option<EntityReference>> {
        let Some(entity_id) = entity_id else {
            return Ok(None);
        };
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT id, name, kind FROM entities WHERE id = ?1 AND project_id = ?2;",
                    params![entity_id, project_id],
                    |row| {
                        Ok(EntityReference {
                            id: row.get(0)?,
                            name: row.get(1)?,
                            kind: EntityKind::parse(&row.get::<_, String>(2)?)
                                .map_err(to_sql_error)?,
                        })
                    },
                )
                .optional()
                .map_err(CoreError::from)
        })
    }

    fn load_scene_participants(&self, scene_id: &str) -> CoreResult<Vec<EntityReference>> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT e.id, e.name, e.kind
                 FROM scene_participants sp
                 JOIN entities e ON e.id = sp.entity_id AND e.project_id = sp.project_id
                 WHERE sp.project_id = ?1 AND sp.scene_id = ?2 AND e.status = 'active'
                 ORDER BY e.name COLLATE NOCASE, e.id;",
            )?;
            let rows = statement
                .query_map(params![project_id, scene_id], read_entity_ref)?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    fn load_event_participants(&self, event_id: &str) -> CoreResult<Vec<EntityReference>> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT e.id, e.name, e.kind
                 FROM event_participants ep
                 JOIN entities e ON e.id = ep.entity_id AND e.project_id = ep.project_id
                 WHERE ep.project_id = ?1 AND ep.event_id = ?2 AND e.status = 'active'
                 ORDER BY e.name COLLATE NOCASE, e.id;",
            )?;
            let rows = statement
                .query_map(params![project_id, event_id], read_entity_ref)?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    fn load_scene_events(&self, scene_id: &str) -> CoreResult<Vec<EventReference>> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT e.id, e.title
                 FROM scene_events se
                 JOIN events e ON e.id = se.event_id AND e.project_id = se.project_id
                 WHERE se.project_id = ?1 AND se.scene_id = ?2 AND e.archived_at IS NULL
                 ORDER BY e.manuscript_order IS NULL, e.manuscript_order, e.created_at, e.id;",
            )?;
            let rows = statement
                .query_map(params![project_id, scene_id], |row| {
                    Ok(EventReference {
                        id: row.get(0)?,
                        title: row.get(1)?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    fn load_event_scenes(&self, event_id: &str) -> CoreResult<Vec<SceneReference>> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT s.id, s.title
                 FROM scene_events se
                 JOIN scenes s ON s.id = se.scene_id AND s.project_id = se.project_id
                 WHERE se.project_id = ?1 AND se.event_id = ?2 AND s.archived_at IS NULL
                 ORDER BY s.manuscript_order IS NULL, s.manuscript_order, s.created_at, s.id;",
            )?;
            let rows = statement
                .query_map(params![project_id, event_id], |row| {
                    Ok(SceneReference {
                        id: row.get(0)?,
                        title: row.get(1)?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }
}

fn validate_scene_fields(
    connection: &Connection,
    input: SceneFieldInput<'_>,
) -> CoreResult<SceneFields> {
    let title = validate_narrative_title(input.title, input.field)?;
    let summary = validate_narrative_summary(input.summary, input.field)?;
    ensure_active_frame(connection, input.project_id, input.frame_id)?;
    if let Some(timeline_id) = input.timeline_id {
        ensure_active_timeline(connection, input.project_id, timeline_id)?;
    }
    if let Some(location_id) = input.location_entity_id {
        ensure_active_location(connection, input.project_id, location_id)?;
    }
    validate_narrative_order_positions(
        input.order.story_order,
        input.order.reveal_order,
        input.order.manuscript_order,
    )?;
    Ok(SceneFields {
        title,
        summary,
        frame_id: input.frame_id.to_string(),
        timeline_id: input.timeline_id.map(ToString::to_string),
        location_entity_id: input.location_entity_id.map(ToString::to_string),
        order: input.order,
        time_label: validate_optional_line(input.time_label, "The time label")?,
        valid_from: validate_optional_line(input.valid_from, "The valid-from value")?,
        valid_to: validate_optional_line(input.valid_to, "The valid-to value")?,
    })
}

fn ensure_active_frame(
    connection: &Connection,
    project_id: &str,
    frame_id: &str,
) -> CoreResult<()> {
    let active: i64 = connection.query_row(
        "SELECT COUNT(*) FROM narrative_frames
         WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
        params![frame_id, project_id],
        |row| row.get(0),
    )?;
    if active == 0 {
        return Err(CoreError::Validation(
            "Choose an active narrative frame from this project.".to_string(),
        ));
    }
    Ok(())
}

fn ensure_active_timeline(
    connection: &Connection,
    project_id: &str,
    timeline_id: &str,
) -> CoreResult<()> {
    let active: i64 = connection.query_row(
        "SELECT COUNT(*) FROM narrative_timelines
         WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
        params![timeline_id, project_id],
        |row| row.get(0),
    )?;
    if active == 0 {
        return Err(CoreError::Validation(
            "Choose an active narrative timeline from this project.".to_string(),
        ));
    }
    Ok(())
}

fn ensure_active_entity(
    connection: &Connection,
    project_id: &str,
    entity_id: &str,
) -> CoreResult<()> {
    let active: i64 = connection.query_row(
        "SELECT COUNT(*) FROM entities
         WHERE id = ?1 AND project_id = ?2 AND status = 'active';",
        params![entity_id, project_id],
        |row| row.get(0),
    )?;
    if active == 0 {
        return Err(CoreError::Validation(
            "Choose an active entity from this project.".to_string(),
        ));
    }
    Ok(())
}

fn ensure_active_location(
    connection: &Connection,
    project_id: &str,
    entity_id: &str,
) -> CoreResult<()> {
    let kind: Option<String> = connection
        .query_row(
            "SELECT kind FROM entities
             WHERE id = ?1 AND project_id = ?2 AND status = 'active';",
            params![entity_id, project_id],
            |row| row.get(0),
        )
        .optional()?;
    if kind.as_deref() != Some("location") {
        return Err(CoreError::Validation(
            "Choose an active location entity from this project.".to_string(),
        ));
    }
    Ok(())
}

fn ensure_scene_exists(
    connection: &Connection,
    project_id: &str,
    scene_id: &str,
) -> CoreResult<()> {
    let exists: i64 = connection.query_row(
        "SELECT COUNT(*) FROM scenes WHERE id = ?1 AND project_id = ?2;",
        params![scene_id, project_id],
        |row| row.get(0),
    )?;
    if exists == 0 {
        return Err(CoreError::Validation(
            "That scene no longer exists in this project.".to_string(),
        ));
    }
    Ok(())
}

fn ensure_active_scene(
    connection: &Connection,
    project_id: &str,
    scene_id: &str,
) -> CoreResult<()> {
    let exists: i64 = connection.query_row(
        "SELECT COUNT(*) FROM scenes
         WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
        params![scene_id, project_id],
        |row| row.get(0),
    )?;
    if exists == 0 {
        return Err(CoreError::Validation(
            "That scene no longer exists in this project.".to_string(),
        ));
    }
    Ok(())
}

fn ensure_event_exists(
    connection: &Connection,
    project_id: &str,
    event_id: &str,
) -> CoreResult<()> {
    let exists: i64 = connection.query_row(
        "SELECT COUNT(*) FROM events WHERE id = ?1 AND project_id = ?2;",
        params![event_id, project_id],
        |row| row.get(0),
    )?;
    if exists == 0 {
        return Err(CoreError::Validation(
            "That event no longer exists in this project.".to_string(),
        ));
    }
    Ok(())
}

fn ensure_active_event(
    connection: &Connection,
    project_id: &str,
    event_id: &str,
) -> CoreResult<()> {
    let exists: i64 = connection.query_row(
        "SELECT COUNT(*) FROM events
         WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
        params![event_id, project_id],
        |row| row.get(0),
    )?;
    if exists == 0 {
        return Err(CoreError::Validation(
            "That event no longer exists in this project.".to_string(),
        ));
    }
    Ok(())
}

fn ensure_order_available(
    connection: &Connection,
    table: &str,
    project_id: &str,
    timeline_id: Option<&str>,
    axis: OrderAxis,
    value: Option<u32>,
    exclude_id: Option<&str>,
) -> CoreResult<()> {
    let Some(value) = value else {
        return Ok(());
    };
    let (column, label) = match axis {
        OrderAxis::Story => ("story_order", "Story order"),
        OrderAxis::Reveal => ("reveal_order", "Reveal order"),
        OrderAxis::Manuscript => ("manuscript_order", "Manuscript order"),
    };
    let table = match table {
        "scenes" => "scenes",
        "events" => "events",
        _ => {
            return Err(CoreError::Internal(
                "Unknown scene or event table.".to_string(),
            ));
        }
    };
    let sql = format!(
        "SELECT COUNT(*) FROM {table}
         WHERE project_id = ?1 AND COALESCE(timeline_id, '') = COALESCE(?2, '')
           AND archived_at IS NULL AND {column} = ?3 AND id <> ?4;"
    );
    let count: i64 = connection.query_row(
        &sql,
        params![project_id, timeline_id, value, exclude_id.unwrap_or("")],
        |row| row.get(0),
    )?;
    if count > 0 {
        return Err(CoreError::Validation(format!(
            "{label} {value} is already used in this timeline."
        )));
    }
    Ok(())
}

fn read_entity_ref(row: &Row<'_>) -> rusqlite::Result<EntityReference> {
    Ok(EntityReference {
        id: row.get(0)?,
        name: row.get(1)?,
        kind: EntityKind::parse(&row.get::<_, String>(2)?).map_err(to_sql_error)?,
    })
}

fn optional_u32(row: &Row<'_>, index: usize) -> rusqlite::Result<Option<u32>> {
    let value: Option<i64> = row.get(index)?;
    Ok(value.map(|value| u32::try_from(value).unwrap_or(u32::MAX)))
}

fn count_u32(row: &Row<'_>, index: usize) -> rusqlite::Result<u32> {
    let value: i64 = row.get(index)?;
    Ok(u32::try_from(value).unwrap_or(u32::MAX))
}

fn to_sql_error(error: CoreError) -> rusqlite::Error {
    rusqlite::Error::ToSqlConversionFailure(Box::new(error))
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use crate::application::ProjectService;
    use crate::domain::narrative_structure::TimelineKind;
    use crate::dto::{
        CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateEntityInput,
        CreateNarrativeTimelineInput, CreateProjectInput,
    };

    use super::*;

    struct Fixture {
        service: ProjectService,
        document_id: String,
        revision_id: String,
        frame_id: String,
        timeline_id: String,
        location_id: String,
        actor_id: String,
    }

    fn setup(directory: &Path, name: &str) -> Fixture {
        let service =
            ProjectService::new(directory.join("app-data"), "0.1.0-test").expect("service");
        service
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
                            { "type": "paragraph", "content": [{ "type": "text", "text": "Rain falls outside." }] }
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
        let location = create_entity(&service, "The hall", EntityKind::Location);
        let actor = create_entity(&service, "Anna", EntityKind::Character);
        Fixture {
            service,
            document_id: document.id,
            revision_id: revision.id,
            frame_id: structure.default_frame_id,
            timeline_id: timeline.id,
            location_id: location,
            actor_id: actor,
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

    fn order(story: u32, reveal: u32, manuscript: u32) -> NarrativeOrder {
        NarrativeOrder {
            story_order: Some(story),
            reveal_order: Some(reveal),
            manuscript_order: Some(manuscript),
        }
    }

    fn scene_input(fixture: &Fixture) -> CreateSceneInput {
        CreateSceneInput {
            document_id: fixture.document_id.clone(),
            revision_id: fixture.revision_id.clone(),
            start_block: 0,
            end_block: 1,
            title: "The hall".to_string(),
            summary: Some("Anna returns.".to_string()),
            frame_id: fixture.frame_id.clone(),
            timeline_id: Some(fixture.timeline_id.clone()),
            location_entity_id: Some(fixture.location_id.clone()),
            order: order(1, 1, 1),
        }
    }

    #[test]
    fn creates_scenes_and_events_with_links_and_detects_stale_anchors() {
        let directory = tempfile::tempdir().expect("temp dir");
        let fixture = setup(directory.path(), "Scene Tests");
        let scene = fixture
            .service
            .with_session(|session| session.create_scene(scene_input(&fixture)))
            .expect("scene");
        assert_eq!(scene.participants.len(), 0);
        assert_eq!(scene.anchor_status, AnchorStatus::Current);

        let event = fixture
            .service
            .with_session(|session| {
                session.create_event(CreateEventInput {
                    title: "The return".to_string(),
                    summary: Some("Anna comes home.".to_string()),
                    frame_id: fixture.frame_id.clone(),
                    timeline_id: Some(fixture.timeline_id.clone()),
                    location_entity_id: Some(fixture.location_id.clone()),
                    time_label: Some("Dusk".to_string()),
                    valid_from: None,
                    valid_to: None,
                    order: order(1, 1, 1),
                })
            })
            .expect("event");

        let linked_scene = fixture
            .service
            .with_session(|session| {
                session.link_scene_participant(LinkSceneParticipantInput {
                    scene_id: scene.id.clone(),
                    entity_id: fixture.actor_id.clone(),
                })
            })
            .expect("scene participant");
        assert_eq!(linked_scene.participants[0].name, "Anna");

        let linked_event = fixture
            .service
            .with_session(|session| {
                session.link_event_scene(LinkEventSceneInput {
                    event_id: event.id.clone(),
                    scene_id: scene.id.clone(),
                })
            })
            .expect("event scene");
        assert_eq!(linked_event.scenes[0].title, "The hall");

        let linked_event = fixture
            .service
            .with_session(|session| {
                session.link_event_participant(LinkEventParticipantInput {
                    event_id: event.id.clone(),
                    entity_id: fixture.actor_id.clone(),
                })
            })
            .expect("event participant");
        assert_eq!(linked_event.participants[0].name, "Anna");

        let linked_event = fixture
            .service
            .with_session(|session| {
                session.link_event_evidence(LinkEventEvidenceInput {
                    event_id: event.id.clone(),
                    document_id: fixture.document_id.clone(),
                    revision_id: fixture.revision_id.clone(),
                    block_index: 0,
                    char_start: Some(0),
                    char_end: Some(4),
                })
            })
            .expect("event evidence");
        assert_eq!(linked_event.evidence[0].status, AnchorStatus::Current);
        assert_eq!(linked_event.evidence[0].excerpt, "Anna");

        fixture
            .service
            .with_session(|session| {
                session.commit_revision(CommitRevisionInput {
                    document_id: fixture.document_id.clone(),
                    content_json: serde_json::json!({
                        "type": "doc",
                        "content": [
                            { "type": "paragraph", "content": [{ "type": "text", "text": "Anna enters the dark hall." }] },
                            { "type": "paragraph", "content": [{ "type": "text", "text": "Rain falls outside." }] }
                        ]
                    })
                    .to_string(),
                    base_revision_id: Some(fixture.revision_id.clone()),
                    reason: "manual".to_string(),
                })
            })
            .expect("new revision");

        let scenes = fixture
            .service
            .with_session(|session| session.list_scenes(None))
            .expect("scenes");
        assert_eq!(scenes[0].anchor_status, AnchorStatus::Stale);
        assert!(
            scenes[0]
                .stale_reason
                .as_deref()
                .is_some_and(|reason| reason.contains("newer revision"))
        );

        let events = fixture
            .service
            .with_session(|session| session.list_events())
            .expect("events");
        assert_eq!(events[0].evidence[0].status, AnchorStatus::Stale);
    }

    #[test]
    fn enforces_order_review_and_archive_rules() {
        let directory = tempfile::tempdir().expect("temp dir");
        let fixture = setup(directory.path(), "Scene Rules");
        let scene = fixture
            .service
            .with_session(|session| session.create_scene(scene_input(&fixture)))
            .expect("scene");

        let duplicate = fixture
            .service
            .with_session(|session| {
                let mut input = scene_input(&fixture);
                input.title = "Another scene".to_string();
                session.create_scene(input)
            })
            .expect_err("duplicate order");
        assert_eq!(duplicate.code(), "validation_error");

        let invalid_location = fixture
            .service
            .with_session(|session| {
                let mut input = scene_input(&fixture);
                input.title = "Bad location".to_string();
                input.order = order(2, 2, 2);
                input.location_entity_id = Some(fixture.actor_id.clone());
                session.create_scene(input)
            })
            .expect_err("non-location entity");
        assert_eq!(invalid_location.code(), "validation_error");

        fixture
            .service
            .with_session(|session| {
                session.link_scene_participant(LinkSceneParticipantInput {
                    scene_id: scene.id.clone(),
                    entity_id: fixture.actor_id.clone(),
                })
            })
            .expect("scene participant");
        assert!(
            fixture
                .service
                .with_session(|session| {
                    session.link_scene_participant(LinkSceneParticipantInput {
                        scene_id: scene.id.clone(),
                        entity_id: fixture.actor_id.clone(),
                    })
                })
                .is_err()
        );

        let event = fixture
            .service
            .with_session(|session| {
                session.create_event(CreateEventInput {
                    title: "The return".to_string(),
                    summary: None,
                    frame_id: fixture.frame_id.clone(),
                    timeline_id: Some(fixture.timeline_id.clone()),
                    location_entity_id: Some(fixture.location_id.clone()),
                    time_label: None,
                    valid_from: None,
                    valid_to: None,
                    order: order(2, 2, 2),
                })
            })
            .expect("event");
        fixture
            .service
            .with_session(|session| {
                session.link_event_scene(LinkEventSceneInput {
                    event_id: event.id.clone(),
                    scene_id: scene.id.clone(),
                })
            })
            .expect("event scene");
        assert!(
            fixture
                .service
                .with_session(|session| {
                    session.link_event_scene(LinkEventSceneInput {
                        event_id: event.id.clone(),
                        scene_id: scene.id.clone(),
                    })
                })
                .is_err()
        );
        fixture
            .service
            .with_session(|session| {
                session.link_event_participant(LinkEventParticipantInput {
                    event_id: event.id.clone(),
                    entity_id: fixture.actor_id.clone(),
                })
            })
            .expect("event participant");
        assert!(
            fixture
                .service
                .with_session(|session| {
                    session.link_event_participant(LinkEventParticipantInput {
                        event_id: event.id.clone(),
                        entity_id: fixture.actor_id.clone(),
                    })
                })
                .is_err()
        );

        fixture
            .service
            .with_session(|session| {
                session.review_event(ReviewEventInput {
                    event_id: event.id.clone(),
                    status: FactReviewStatus::Confirmed,
                    note: None,
                })
            })
            .expect("event review");
        let updated_event = fixture
            .service
            .with_session(|session| {
                session.update_event(UpdateEventInput {
                    event_id: event.id.clone(),
                    title: "The late return".to_string(),
                    summary: None,
                    frame_id: fixture.frame_id.clone(),
                    timeline_id: Some(fixture.timeline_id.clone()),
                    location_entity_id: None,
                    time_label: Some("Dusk".to_string()),
                    valid_from: None,
                    valid_to: None,
                    order: order(2, 2, 2),
                })
            })
            .expect("event update");
        assert_eq!(updated_event.review_status, FactReviewStatus::Unreviewed);
        fixture
            .service
            .with_session(|session| {
                session.review_event(ReviewEventInput {
                    event_id: event.id.clone(),
                    status: FactReviewStatus::Superseded,
                    note: None,
                })
            })
            .expect("event supersede");
        assert!(
            fixture
                .service
                .with_session(|session| {
                    session.update_event(UpdateEventInput {
                        event_id: event.id.clone(),
                        title: "Impossible".to_string(),
                        summary: None,
                        frame_id: fixture.frame_id.clone(),
                        timeline_id: None,
                        location_entity_id: None,
                        time_label: None,
                        valid_from: None,
                        valid_to: None,
                        order: order(3, 3, 3),
                    })
                })
                .is_err()
        );
        fixture
            .service
            .with_session(|session| session.archive_event(&event.id))
            .expect("archive event");
        assert!(
            fixture
                .service
                .with_session(|session| session.list_events())
                .expect("events")
                .is_empty()
        );

        let reviewed = fixture
            .service
            .with_session(|session| {
                session.review_scene(ReviewSceneInput {
                    scene_id: scene.id.clone(),
                    status: FactReviewStatus::Confirmed,
                    note: Some("Matches the draft.".to_string()),
                })
            })
            .expect("review");
        assert_eq!(reviewed.review_status, FactReviewStatus::Confirmed);

        let updated = fixture
            .service
            .with_session(|session| {
                session.update_scene(UpdateSceneInput {
                    scene_id: scene.id.clone(),
                    document_id: fixture.document_id.clone(),
                    revision_id: fixture.revision_id.clone(),
                    start_block: 0,
                    end_block: 1,
                    title: "The hall at dusk".to_string(),
                    summary: Some("Anna returns at dusk.".to_string()),
                    frame_id: fixture.frame_id.clone(),
                    timeline_id: Some(fixture.timeline_id.clone()),
                    location_entity_id: Some(fixture.location_id.clone()),
                    order: order(1, 1, 1),
                })
            })
            .expect("update");
        assert_eq!(updated.review_status, FactReviewStatus::Unreviewed);

        fixture
            .service
            .with_session(|session| {
                session.review_scene(ReviewSceneInput {
                    scene_id: scene.id.clone(),
                    status: FactReviewStatus::Superseded,
                    note: None,
                })
            })
            .expect("supersede");
        assert!(
            fixture
                .service
                .with_session(|session| {
                    session.review_scene(ReviewSceneInput {
                        scene_id: scene.id.clone(),
                        status: FactReviewStatus::Confirmed,
                        note: None,
                    })
                })
                .is_err()
        );

        fixture
            .service
            .with_session(|session| session.archive_scene(&scene.id))
            .expect("archive");
        assert!(
            fixture
                .service
                .with_session(|session| session.list_scenes(None))
                .expect("scenes")
                .is_empty()
        );
    }

    #[test]
    fn records_audit_events_for_scene_and_event_changes() {
        let directory = tempfile::tempdir().expect("temp dir");
        let fixture = setup(directory.path(), "Audit Tests");
        let scene = fixture
            .service
            .with_session(|session| session.create_scene(scene_input(&fixture)))
            .expect("scene");
        fixture
            .service
            .with_session(|session| {
                session.review_scene(ReviewSceneInput {
                    scene_id: scene.id.clone(),
                    status: FactReviewStatus::Confirmed,
                    note: None,
                })
            })
            .expect("scene review");
        let event = fixture
            .service
            .with_session(|session| {
                session.create_event(CreateEventInput {
                    title: "The return".to_string(),
                    summary: None,
                    frame_id: fixture.frame_id.clone(),
                    timeline_id: None,
                    location_entity_id: None,
                    time_label: None,
                    valid_from: None,
                    valid_to: None,
                    order: order(3, 3, 3),
                })
            })
            .expect("event");
        fixture
            .service
            .with_session(|session| {
                session.link_event_evidence(LinkEventEvidenceInput {
                    event_id: event.id.clone(),
                    document_id: fixture.document_id.clone(),
                    revision_id: fixture.revision_id.clone(),
                    block_index: 0,
                    char_start: None,
                    char_end: None,
                })
            })
            .expect("event evidence");

        let actions: Vec<String> = fixture
            .service
            .with_session(|session| {
                session.database.with_reader(|connection| {
                    let mut statement = connection.prepare(
                        "SELECT event_type FROM audit_events
                         WHERE event_type LIKE 'scene.%' OR event_type LIKE 'event.%'
                         ORDER BY created_at, event_type;",
                    )?;
                    let rows = statement
                        .query_map([], |row| row.get(0))?
                        .collect::<Result<Vec<String>, _>>()?;
                    Ok(rows)
                })
            })
            .expect("audit actions");
        assert!(actions.contains(&"scene.created".to_string()));
        assert!(actions.contains(&"scene.reviewed".to_string()));
        assert!(actions.contains(&"event.created".to_string()));
        assert!(actions.contains(&"event.evidence_linked".to_string()));
    }

    #[test]
    fn keeps_scenes_and_events_inside_one_project() {
        let directory = tempfile::tempdir().expect("temp dir");
        let first = setup(directory.path(), "First Project");
        let scene = first
            .service
            .with_session(|session| session.create_scene(scene_input(&first)))
            .expect("scene");

        first.service.close_project().expect("close first project");
        first
            .service
            .create_project(CreateProjectInput {
                parent_directory: directory.path().display().to_string(),
                name: "Second Project".to_string(),
            })
            .expect("second project");
        assert!(
            first
                .service
                .with_session(|session| session.list_scenes(None))
                .expect("scenes")
                .is_empty()
        );
        let error = first
            .service
            .with_session(|session| {
                session.link_scene_participant(LinkSceneParticipantInput {
                    scene_id: scene.id,
                    entity_id: first.actor_id,
                })
            })
            .expect_err("cross-project link");
        assert_eq!(error.code(), "validation_error");
    }
}

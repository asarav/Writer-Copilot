//! Project-scoped narrative frames and timelines.

use rusqlite::{Connection, OptionalExtension, Row, Transaction, params};

use crate::application::project_service::ProjectSession;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::{NarrativeFrameId, NarrativeTimelineId};
use crate::domain::narrative::FactFrame;
use crate::domain::narrative_structure::{
    TimelineKind, validate_narrative_description, validate_narrative_label,
};
use crate::domain::project::now_rfc3339;
use crate::dto::{
    CreateNarrativeFrameInput, CreateNarrativeTimelineInput, NarrativeFrame, NarrativeStructure,
    NarrativeTimeline, UpdateNarrativeFrameInput, UpdateNarrativeTimelineInput,
};

struct FrameRow {
    id: String,
    parent_id: Option<String>,
    label: String,
    kind: String,
    description: String,
    sort_order: u32,
    is_default: bool,
    created_at: String,
    updated_at: String,
    archived_at: Option<String>,
}

struct TimelineRow {
    id: String,
    parent_id: Option<String>,
    label: String,
    kind: String,
    description: String,
    sort_order: u32,
    created_at: String,
    updated_at: String,
    archived_at: Option<String>,
}

impl ProjectSession {
    pub fn ensure_narrative_defaults(&self) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let (created_default, seeded_frames, seeded_timelines) =
            self.database.with_writer(|connection| {
                let transaction = connection.transaction()?;
                let created_default =
                    ensure_default_frame(&transaction, &project_id, &now_rfc3339())?;
                let seeded = transaction
                    .query_row(
                        "SELECT value FROM project_meta WHERE key = 'narrative_seed_v1';",
                        [],
                        |row| row.get::<_, String>(0),
                    )
                    .optional()?
                    .is_none();
                let mut seeded_frames = 0;
                let mut seeded_timelines = 0;
                if seeded {
                    seeded_frames = seed_legacy_frames(&transaction, &project_id)?;
                    seeded_timelines = seed_legacy_timelines(&transaction, &project_id)?;
                    transaction.execute(
                        "INSERT OR REPLACE INTO project_meta (key, value)
                         VALUES ('narrative_seed_v1', '1');",
                        [],
                    )?;
                }
                transaction.commit()?;
                Ok((created_default, seeded_frames, seeded_timelines))
            })?;

        if created_default || seeded_frames > 0 || seeded_timelines > 0 {
            let _ = self.record_audit(
                "narrative.defaults_seeded",
                Some("project"),
                Some(&project_id),
                serde_json::json!({
                    "defaultFrameCreated": created_default,
                    "framesSeeded": seeded_frames,
                    "timelinesSeeded": seeded_timelines
                }),
            );
        }
        Ok(())
    }

    pub fn get_narrative_structure(&self) -> CoreResult<NarrativeStructure> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let frames = read_active_frames(connection, &project_id)?;
            let timelines = read_active_timelines(connection, &project_id)?;
            let default_frame_id = active_default_frame(connection, &project_id)?;
            Ok(NarrativeStructure {
                frames,
                timelines,
                default_frame_id,
            })
        })
    }

    pub fn create_narrative_frame(
        &self,
        input: CreateNarrativeFrameInput,
    ) -> CoreResult<NarrativeFrame> {
        let project_id = self.manifest.project_id.to_string();
        let label = validate_narrative_label(&input.label, "frame")?;
        let description = validate_narrative_description(input.description.as_deref())?;
        let frame_id = NarrativeFrameId::new().to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            if let Some(parent_id) = input.parent_id.as_deref() {
                validate_active_parent_frame(&transaction, &project_id, parent_id)?;
            }
            ensure_unique_frame_sibling(
                &transaction,
                &project_id,
                input.parent_id.as_deref(),
                &label,
                None,
            )?;
            let sort_order = next_sort_order(
                &transaction,
                "narrative_frames",
                &project_id,
                input.parent_id.as_deref(),
            )?;
            transaction.execute(
                "INSERT INTO narrative_frames
                    (id, project_id, parent_id, label, normalized_label, kind, description,
                     sort_order, is_default, created_at, updated_at, archived_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0, ?9, ?9, NULL);",
                params![
                    frame_id,
                    project_id,
                    input.parent_id,
                    label,
                    normalized_label(&label),
                    input.kind.as_str(),
                    description,
                    sort_order,
                    now
                ],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "narrative_frame.created",
            Some("narrative_frame"),
            Some(&frame_id),
            serde_json::json!({ "parentId": input.parent_id, "kind": input.kind.as_str() }),
        );
        self.load_narrative_frame(&frame_id)
    }

    pub fn update_narrative_frame(
        &self,
        input: UpdateNarrativeFrameInput,
    ) -> CoreResult<NarrativeFrame> {
        let project_id = self.manifest.project_id.to_string();
        let label = validate_narrative_label(&input.label, "frame")?;
        let description = validate_narrative_description(input.description.as_deref())?;
        let previous = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let (previous_parent, previous_kind, is_default): (Option<String>, String, i64) =
                transaction
                    .query_row(
                        "SELECT parent_id, kind, is_default FROM narrative_frames
                         WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
                        params![input.frame_id, project_id],
                        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                    )
                    .optional()?
                    .ok_or_else(|| {
                        CoreError::Validation(
                            "That narrative frame no longer exists in this project.".to_string(),
                        )
                    })?;
            if is_default != 0 && (input.parent_id.is_some() || input.kind != FactFrame::Objective)
            {
                return Err(CoreError::Validation(
                    "The default frame must stay an objective root frame.".to_string(),
                ));
            }
            if let Some(parent_id) = input.parent_id.as_deref() {
                validate_active_parent_frame(&transaction, &project_id, parent_id)?;
                reject_frame_cycle(&transaction, &project_id, &input.frame_id, parent_id)?;
            }
            ensure_unique_frame_sibling(
                &transaction,
                &project_id,
                input.parent_id.as_deref(),
                &label,
                Some(&input.frame_id),
            )?;
            transaction.execute(
                "UPDATE narrative_frames
                 SET parent_id = ?1, label = ?2, normalized_label = ?3, kind = ?4,
                     description = ?5, updated_at = ?6
                 WHERE id = ?7 AND project_id = ?8 AND archived_at IS NULL;",
                params![
                    input.parent_id,
                    label,
                    normalized_label(&label),
                    input.kind.as_str(),
                    description,
                    now_rfc3339(),
                    input.frame_id,
                    project_id
                ],
            )?;
            transaction.commit()?;
            Ok((previous_parent, previous_kind))
        })?;
        let _ = self.record_audit(
            "narrative_frame.updated",
            Some("narrative_frame"),
            Some(&input.frame_id),
            serde_json::json!({
                "previousParentId": previous.0,
                "previousKind": previous.1,
                "parentId": input.parent_id,
                "kind": input.kind.as_str()
            }),
        );
        self.load_narrative_frame(&input.frame_id)
    }

    pub fn set_default_narrative_frame(&self, frame_id: &str) -> CoreResult<NarrativeFrame> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let (parent_id, kind): (Option<String>, String) = transaction
                .query_row(
                    "SELECT parent_id, kind FROM narrative_frames
                     WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
                    params![frame_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That narrative frame no longer exists in this project.".to_string(),
                    )
                })?;
            if parent_id.is_some() || kind != FactFrame::Objective.as_str() {
                return Err(CoreError::Validation(
                    "Choose an active objective root frame as the default.".to_string(),
                ));
            }
            transaction.execute(
                "UPDATE narrative_frames SET is_default = 0
                 WHERE project_id = ?1 AND is_default = 1;",
                params![project_id],
            )?;
            transaction.execute(
                "UPDATE narrative_frames SET is_default = 1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3;",
                params![now, frame_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "narrative_frame.default_set",
            Some("narrative_frame"),
            Some(frame_id),
            serde_json::json!({}),
        );
        self.load_narrative_frame(frame_id)
    }

    pub fn archive_narrative_frame(&self, frame_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let (is_default, archived_at): (i64, Option<String>) = transaction
                .query_row(
                    "SELECT is_default, archived_at FROM narrative_frames
                     WHERE id = ?1 AND project_id = ?2;",
                    params![frame_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That narrative frame no longer exists in this project.".to_string(),
                    )
                })?;
            if archived_at.is_some() {
                return Err(CoreError::Validation(
                    "That narrative frame is already archived.".to_string(),
                ));
            }
            if is_default != 0 {
                return Err(CoreError::Validation(
                    "Set another default frame before archiving this one.".to_string(),
                ));
            }
            let children: i64 = transaction.query_row(
                "SELECT COUNT(*) FROM narrative_frames
                 WHERE project_id = ?1 AND parent_id = ?2 AND archived_at IS NULL;",
                params![project_id, frame_id],
                |row| row.get(0),
            )?;
            if children > 0 {
                return Err(CoreError::Validation(
                    "Archive the child frames first.".to_string(),
                ));
            }
            transaction.execute(
                "UPDATE narrative_frames SET archived_at = ?1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3;",
                params![now, frame_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "narrative_frame.archived",
            Some("narrative_frame"),
            Some(frame_id),
            serde_json::json!({}),
        );
        Ok(())
    }

    pub fn create_narrative_timeline(
        &self,
        input: CreateNarrativeTimelineInput,
    ) -> CoreResult<NarrativeTimeline> {
        let project_id = self.manifest.project_id.to_string();
        let label = validate_narrative_label(&input.label, "timeline")?;
        let description = validate_narrative_description(input.description.as_deref())?;
        if input.kind == TimelineKind::Branch && input.parent_id.is_none() {
            return Err(CoreError::Validation(
                "Choose a parent timeline for this branch.".to_string(),
            ));
        }
        let timeline_id = NarrativeTimelineId::new().to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            if let Some(parent_id) = input.parent_id.as_deref() {
                validate_active_parent_timeline(&transaction, &project_id, parent_id)?;
            }
            ensure_unique_timeline_sibling(
                &transaction,
                &project_id,
                input.parent_id.as_deref(),
                &label,
                None,
            )?;
            let sort_order = next_sort_order(
                &transaction,
                "narrative_timelines",
                &project_id,
                input.parent_id.as_deref(),
            )?;
            transaction.execute(
                "INSERT INTO narrative_timelines
                    (id, project_id, parent_id, label, normalized_label, kind, description,
                     sort_order, created_at, updated_at, archived_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9, NULL);",
                params![
                    timeline_id,
                    project_id,
                    input.parent_id,
                    label,
                    normalized_label(&label),
                    input.kind.as_str(),
                    description,
                    sort_order,
                    now
                ],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "narrative_timeline.created",
            Some("narrative_timeline"),
            Some(&timeline_id),
            serde_json::json!({ "parentId": input.parent_id, "kind": input.kind.as_str() }),
        );
        self.load_narrative_timeline(&timeline_id)
    }

    pub fn update_narrative_timeline(
        &self,
        input: UpdateNarrativeTimelineInput,
    ) -> CoreResult<NarrativeTimeline> {
        let project_id = self.manifest.project_id.to_string();
        let label = validate_narrative_label(&input.label, "timeline")?;
        let description = validate_narrative_description(input.description.as_deref())?;
        if input.kind == TimelineKind::Branch && input.parent_id.is_none() {
            return Err(CoreError::Validation(
                "Choose a parent timeline for this branch.".to_string(),
            ));
        }
        let previous = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let previous_parent: Option<String> = transaction
                .query_row(
                    "SELECT parent_id FROM narrative_timelines
                     WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
                    params![input.timeline_id, project_id],
                    |row| row.get(0),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That narrative timeline no longer exists in this project.".to_string(),
                    )
                })?;
            if let Some(parent_id) = input.parent_id.as_deref() {
                validate_active_parent_timeline(&transaction, &project_id, parent_id)?;
                reject_timeline_cycle(&transaction, &project_id, &input.timeline_id, parent_id)?;
            }
            ensure_unique_timeline_sibling(
                &transaction,
                &project_id,
                input.parent_id.as_deref(),
                &label,
                Some(&input.timeline_id),
            )?;
            transaction.execute(
                "UPDATE narrative_timelines
                 SET parent_id = ?1, label = ?2, normalized_label = ?3, kind = ?4,
                     description = ?5, updated_at = ?6
                 WHERE id = ?7 AND project_id = ?8 AND archived_at IS NULL;",
                params![
                    input.parent_id,
                    label,
                    normalized_label(&label),
                    input.kind.as_str(),
                    description,
                    now_rfc3339(),
                    input.timeline_id,
                    project_id
                ],
            )?;
            transaction.commit()?;
            Ok(previous_parent)
        })?;
        let _ = self.record_audit(
            "narrative_timeline.updated",
            Some("narrative_timeline"),
            Some(&input.timeline_id),
            serde_json::json!({
                "previousParentId": previous,
                "parentId": input.parent_id,
                "kind": input.kind.as_str()
            }),
        );
        self.load_narrative_timeline(&input.timeline_id)
    }

    pub fn archive_narrative_timeline(&self, timeline_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let archived_at: Option<String> = transaction
                .query_row(
                    "SELECT archived_at FROM narrative_timelines
                     WHERE id = ?1 AND project_id = ?2;",
                    params![timeline_id, project_id],
                    |row| row.get(0),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That narrative timeline no longer exists in this project.".to_string(),
                    )
                })?;
            if archived_at.is_some() {
                return Err(CoreError::Validation(
                    "That narrative timeline is already archived.".to_string(),
                ));
            }
            let children: i64 = transaction.query_row(
                "SELECT COUNT(*) FROM narrative_timelines
                 WHERE project_id = ?1 AND parent_id = ?2 AND archived_at IS NULL;",
                params![project_id, timeline_id],
                |row| row.get(0),
            )?;
            if children > 0 {
                return Err(CoreError::Validation(
                    "Archive the child branches first.".to_string(),
                ));
            }
            transaction.execute(
                "UPDATE narrative_timelines SET archived_at = ?1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3;",
                params![now, timeline_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "narrative_timeline.archived",
            Some("narrative_timeline"),
            Some(timeline_id),
            serde_json::json!({}),
        );
        Ok(())
    }

    fn load_narrative_frame(&self, frame_id: &str) -> CoreResult<NarrativeFrame> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT id, parent_id, label, kind, description, sort_order, is_default,
                            created_at, updated_at, archived_at
                     FROM narrative_frames
                     WHERE id = ?1 AND project_id = ?2;",
                    params![frame_id, project_id],
                    read_frame_row,
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That narrative frame no longer exists in this project.".to_string(),
                    )
                })?;
            frame_from_row(row)
        })
    }

    fn load_narrative_timeline(&self, timeline_id: &str) -> CoreResult<NarrativeTimeline> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT id, parent_id, label, kind, description, sort_order,
                            created_at, updated_at, archived_at
                     FROM narrative_timelines
                     WHERE id = ?1 AND project_id = ?2;",
                    params![timeline_id, project_id],
                    read_timeline_row,
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That narrative timeline no longer exists in this project.".to_string(),
                    )
                })?;
            timeline_from_row(row)
        })
    }
}

fn read_frame_row(row: &Row<'_>) -> rusqlite::Result<FrameRow> {
    Ok(FrameRow {
        id: row.get(0)?,
        parent_id: row.get(1)?,
        label: row.get(2)?,
        kind: row.get(3)?,
        description: row.get(4)?,
        sort_order: u32::try_from(row.get::<_, i64>(5)?).unwrap_or(0),
        is_default: row.get::<_, i64>(6)? != 0,
        created_at: row.get(7)?,
        updated_at: row.get(8)?,
        archived_at: row.get(9)?,
    })
}

fn read_timeline_row(row: &Row<'_>) -> rusqlite::Result<TimelineRow> {
    Ok(TimelineRow {
        id: row.get(0)?,
        parent_id: row.get(1)?,
        label: row.get(2)?,
        kind: row.get(3)?,
        description: row.get(4)?,
        sort_order: u32::try_from(row.get::<_, i64>(5)?).unwrap_or(0),
        created_at: row.get(6)?,
        updated_at: row.get(7)?,
        archived_at: row.get(8)?,
    })
}

fn frame_from_row(row: FrameRow) -> CoreResult<NarrativeFrame> {
    Ok(NarrativeFrame {
        id: row.id,
        parent_id: row.parent_id,
        label: row.label,
        kind: FactFrame::parse(&row.kind)?,
        description: row.description,
        sort_order: row.sort_order,
        is_default: row.is_default,
        created_at: row.created_at,
        updated_at: row.updated_at,
        archived_at: row.archived_at,
    })
}

fn timeline_from_row(row: TimelineRow) -> CoreResult<NarrativeTimeline> {
    Ok(NarrativeTimeline {
        id: row.id,
        parent_id: row.parent_id,
        label: row.label,
        kind: TimelineKind::parse(&row.kind)?,
        description: row.description,
        sort_order: row.sort_order,
        created_at: row.created_at,
        updated_at: row.updated_at,
        archived_at: row.archived_at,
    })
}

fn read_active_frames(
    connection: &Connection,
    project_id: &str,
) -> CoreResult<Vec<NarrativeFrame>> {
    let mut statement = connection.prepare(
        "SELECT id, parent_id, label, kind, description, sort_order, is_default,
                created_at, updated_at, archived_at
         FROM narrative_frames
         WHERE project_id = ?1 AND archived_at IS NULL
         ORDER BY sort_order ASC, label COLLATE NOCASE ASC;",
    )?;
    let rows = statement
        .query_map(params![project_id], read_frame_row)?
        .collect::<Result<Vec<_>, _>>()?;
    rows.into_iter().map(frame_from_row).collect()
}

fn read_active_timelines(
    connection: &Connection,
    project_id: &str,
) -> CoreResult<Vec<NarrativeTimeline>> {
    let mut statement = connection.prepare(
        "SELECT id, parent_id, label, kind, description, sort_order,
                created_at, updated_at, archived_at
         FROM narrative_timelines
         WHERE project_id = ?1 AND archived_at IS NULL
         ORDER BY sort_order ASC, label COLLATE NOCASE ASC;",
    )?;
    let rows = statement
        .query_map(params![project_id], read_timeline_row)?
        .collect::<Result<Vec<_>, _>>()?;
    rows.into_iter().map(timeline_from_row).collect()
}

fn active_default_frame(connection: &Connection, project_id: &str) -> CoreResult<String> {
    connection
        .query_row(
            "SELECT id FROM narrative_frames
             WHERE project_id = ?1 AND is_default = 1 AND archived_at IS NULL;",
            params![project_id],
            |row| row.get(0),
        )
        .optional()?
        .ok_or_else(|| {
            CoreError::Validation("This project has no active default frame.".to_string())
        })
}

fn validate_active_parent_frame(
    transaction: &Transaction<'_>,
    project_id: &str,
    parent_id: &str,
) -> CoreResult<()> {
    let exists: i64 = transaction.query_row(
        "SELECT COUNT(*) FROM narrative_frames
         WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
        params![parent_id, project_id],
        |row| row.get(0),
    )?;
    if exists == 0 {
        return Err(CoreError::Validation(
            "Choose an active parent frame from this project.".to_string(),
        ));
    }
    Ok(())
}

fn validate_active_parent_timeline(
    transaction: &Transaction<'_>,
    project_id: &str,
    parent_id: &str,
) -> CoreResult<()> {
    let exists: i64 = transaction.query_row(
        "SELECT COUNT(*) FROM narrative_timelines
         WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
        params![parent_id, project_id],
        |row| row.get(0),
    )?;
    if exists == 0 {
        return Err(CoreError::Validation(
            "Choose an active parent timeline from this project.".to_string(),
        ));
    }
    Ok(())
}

fn reject_frame_cycle(
    transaction: &Transaction<'_>,
    project_id: &str,
    frame_id: &str,
    parent_id: &str,
) -> CoreResult<()> {
    let mut cursor = Some(parent_id.to_string());
    while let Some(current) = cursor {
        if current == frame_id {
            return Err(CoreError::Validation(
                "A frame cannot be its own ancestor.".to_string(),
            ));
        }
        cursor = transaction
            .query_row(
                "SELECT parent_id FROM narrative_frames
                 WHERE id = ?1 AND project_id = ?2;",
                params![current, project_id],
                |row| row.get(0),
            )
            .optional()?
            .flatten();
    }
    Ok(())
}

fn reject_timeline_cycle(
    transaction: &Transaction<'_>,
    project_id: &str,
    timeline_id: &str,
    parent_id: &str,
) -> CoreResult<()> {
    let mut cursor = Some(parent_id.to_string());
    while let Some(current) = cursor {
        if current == timeline_id {
            return Err(CoreError::Validation(
                "A timeline cannot be its own ancestor.".to_string(),
            ));
        }
        cursor = transaction
            .query_row(
                "SELECT parent_id FROM narrative_timelines
                 WHERE id = ?1 AND project_id = ?2;",
                params![current, project_id],
                |row| row.get(0),
            )
            .optional()?
            .flatten();
    }
    Ok(())
}

fn ensure_unique_frame_sibling(
    transaction: &Transaction<'_>,
    project_id: &str,
    parent_id: Option<&str>,
    label: &str,
    exclude_id: Option<&str>,
) -> CoreResult<()> {
    let count: i64 = transaction.query_row(
        "SELECT COUNT(*) FROM narrative_frames
         WHERE project_id = ?1 AND IFNULL(parent_id, '') = IFNULL(?2, '')
           AND normalized_label = ?3 AND archived_at IS NULL
           AND (?4 IS NULL OR id <> ?4);",
        params![project_id, parent_id, normalized_label(label), exclude_id],
        |row| row.get(0),
    )?;
    if count > 0 {
        return Err(CoreError::Validation(
            "A frame with this label already exists at this level.".to_string(),
        ));
    }
    Ok(())
}

fn ensure_unique_timeline_sibling(
    transaction: &Transaction<'_>,
    project_id: &str,
    parent_id: Option<&str>,
    label: &str,
    exclude_id: Option<&str>,
) -> CoreResult<()> {
    let count: i64 = transaction.query_row(
        "SELECT COUNT(*) FROM narrative_timelines
         WHERE project_id = ?1 AND IFNULL(parent_id, '') = IFNULL(?2, '')
           AND normalized_label = ?3 AND archived_at IS NULL
           AND (?4 IS NULL OR id <> ?4);",
        params![project_id, parent_id, normalized_label(label), exclude_id],
        |row| row.get(0),
    )?;
    if count > 0 {
        return Err(CoreError::Validation(
            "A timeline with this label already exists at this level.".to_string(),
        ));
    }
    Ok(())
}

fn next_sort_order(
    transaction: &Transaction<'_>,
    table: &str,
    project_id: &str,
    parent_id: Option<&str>,
) -> CoreResult<u32> {
    let query = format!(
        "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM {table}
         WHERE project_id = ?1 AND IFNULL(parent_id, '') = IFNULL(?2, '');"
    );
    let next: i64 =
        transaction.query_row(&query, params![project_id, parent_id], |row| row.get(0))?;
    Ok(u32::try_from(next).unwrap_or(u32::MAX))
}

fn ensure_default_frame(
    transaction: &Transaction<'_>,
    project_id: &str,
    now: &str,
) -> CoreResult<bool> {
    if transaction
        .query_row(
            "SELECT id FROM narrative_frames
             WHERE project_id = ?1 AND is_default = 1 AND archived_at IS NULL;",
            params![project_id],
            |row| row.get::<_, String>(0),
        )
        .optional()?
        .is_some()
    {
        return Ok(false);
    }

    let existing: Option<String> = transaction
        .query_row(
            "SELECT id FROM narrative_frames
             WHERE project_id = ?1 AND parent_id IS NULL AND kind = 'objective'
               AND archived_at IS NULL
             ORDER BY sort_order ASC, label COLLATE NOCASE ASC LIMIT 1;",
            params![project_id],
            |row| row.get(0),
        )
        .optional()?;
    if let Some(frame_id) = existing {
        transaction.execute(
            "UPDATE narrative_frames SET is_default = 1, updated_at = ?1
             WHERE id = ?2 AND project_id = ?3;",
            params![now, frame_id, project_id],
        )?;
        return Ok(true);
    }

    let frame_id = NarrativeFrameId::new().to_string();
    transaction.execute(
        "INSERT INTO narrative_frames
            (id, project_id, parent_id, label, normalized_label, kind, description,
             sort_order, is_default, created_at, updated_at, archived_at)
         VALUES (?1, ?2, NULL, 'Outer frame', 'outer frame', 'objective', '', 0, 1, ?3, ?3, NULL);",
        params![frame_id, project_id, now],
    )?;
    Ok(true)
}

fn seed_legacy_frames(transaction: &Transaction<'_>, project_id: &str) -> CoreResult<usize> {
    let default_id = active_default_frame(transaction, project_id)?;
    let mut statement = transaction.prepare(
        "SELECT frame FROM narrative_facts WHERE project_id = ?1
         UNION
         SELECT frame FROM relationships WHERE project_id = ?1;",
    )?;
    let values = statement
        .query_map(params![project_id], |row| row.get::<_, String>(0))?
        .collect::<Result<Vec<_>, _>>()?;
    let mut created = 0;
    for value in values {
        let kind = FactFrame::parse(&value)?;
        if kind == FactFrame::Objective {
            continue;
        }
        let exists: i64 = transaction.query_row(
            "SELECT COUNT(*) FROM narrative_frames
             WHERE project_id = ?1 AND parent_id = ?2 AND kind = ?3 AND archived_at IS NULL;",
            params![project_id, default_id, kind.as_str()],
            |row| row.get(0),
        )?;
        if exists > 0 {
            continue;
        }
        let label = frame_label(kind);
        let frame_id = NarrativeFrameId::new().to_string();
        let now = now_rfc3339();
        let sort_order = next_sort_order(
            transaction,
            "narrative_frames",
            project_id,
            Some(&default_id),
        )?;
        transaction.execute(
            "INSERT INTO narrative_frames
                (id, project_id, parent_id, label, normalized_label, kind, description,
                 sort_order, is_default, created_at, updated_at, archived_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, '', ?7, 0, ?8, ?8, NULL);",
            params![
                frame_id,
                project_id,
                default_id,
                label,
                normalized_label(label),
                kind.as_str(),
                sort_order,
                now
            ],
        )?;
        created += 1;
    }
    Ok(created)
}

fn seed_legacy_timelines(transaction: &Transaction<'_>, project_id: &str) -> CoreResult<usize> {
    let mut statement = transaction.prepare(
        "SELECT timeline FROM narrative_facts
         WHERE project_id = ?1 AND timeline IS NOT NULL AND TRIM(timeline) <> ''
         UNION
         SELECT timeline FROM relationships
         WHERE project_id = ?1 AND timeline IS NOT NULL AND TRIM(timeline) <> '';",
    )?;
    let values = statement
        .query_map(params![project_id], |row| row.get::<_, String>(0))?
        .collect::<Result<Vec<_>, _>>()?;
    let mut created = 0;
    for value in values {
        let label = value.split_whitespace().collect::<Vec<_>>().join(" ");
        if label.is_empty() {
            continue;
        }
        let exists: i64 = transaction.query_row(
            "SELECT COUNT(*) FROM narrative_timelines
             WHERE project_id = ?1 AND parent_id IS NULL AND normalized_label = ?2
               AND archived_at IS NULL;",
            params![project_id, normalized_label(&label)],
            |row| row.get(0),
        )?;
        if exists > 0 {
            continue;
        }
        let timeline_id = NarrativeTimelineId::new().to_string();
        let now = now_rfc3339();
        let sort_order = next_sort_order(transaction, "narrative_timelines", project_id, None)?;
        transaction.execute(
            "INSERT INTO narrative_timelines
                (id, project_id, parent_id, label, normalized_label, kind, description,
                 sort_order, created_at, updated_at, archived_at)
             VALUES (?1, ?2, NULL, ?3, ?4, 'story', '', ?5, ?6, ?6, NULL);",
            params![
                timeline_id,
                project_id,
                label,
                normalized_label(&label),
                sort_order,
                now
            ],
        )?;
        created += 1;
    }
    Ok(created)
}

fn normalized_label(label: &str) -> String {
    label
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

fn frame_label(kind: FactFrame) -> &'static str {
    match kind {
        FactFrame::Objective => "Outer frame",
        FactFrame::Narrator => "Narrator",
        FactFrame::Character => "Character account",
        FactFrame::Legend => "Legend",
        FactFrame::Dream => "Dream",
        FactFrame::Vision => "Vision",
        FactFrame::Hypothetical => "Hypothetical",
        FactFrame::Forged => "Forged account",
        FactFrame::Embedded => "Embedded story",
        FactFrame::ReaderInference => "Reader inference",
        FactFrame::Unresolved => "Unresolved",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::application::project_service::ProjectService;
    use crate::domain::narrative::{FactFrame, FactValueType};
    use crate::dto::{CreateEntityInput, CreateFactInput, CreateProjectInput};
    use std::path::Path;

    fn service(directory: &Path) -> ProjectService {
        ProjectService::new(directory.join("app-data"), "0.1.0-test").expect("service")
    }

    fn create_project(service: &ProjectService, directory: &Path, name: &str) {
        service
            .create_project(CreateProjectInput {
                parent_directory: directory.display().to_string(),
                name: name.to_string(),
            })
            .expect("create project");
    }

    fn frame_input(
        parent_id: Option<&str>,
        label: &str,
        kind: FactFrame,
    ) -> CreateNarrativeFrameInput {
        CreateNarrativeFrameInput {
            parent_id: parent_id.map(ToString::to_string),
            label: label.to_string(),
            kind,
            description: None,
        }
    }

    #[test]
    fn creates_a_default_frame_and_seeds_legacy_values() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service = service(dir.path());
        create_project(&service, dir.path(), "Frames");
        let structure = service
            .with_session(|session| session.get_narrative_structure())
            .expect("structure");
        assert_eq!(structure.frames.len(), 1);
        assert!(structure.frames[0].is_default);
        assert_eq!(structure.frames[0].kind, FactFrame::Objective);
        assert!(structure.frames[0].parent_id.is_none());

        let entity = service
            .with_session(|session| {
                session.create_entity(CreateEntityInput {
                    name: "Anna".to_string(),
                    kind: crate::domain::narrative::EntityKind::Character,
                    description: None,
                })
            })
            .expect("entity");
        service
            .with_session(|session| {
                session.create_fact(CreateFactInput {
                    subject_entity_id: entity.id,
                    predicate: "appears in".to_string(),
                    object_entity_id: None,
                    object_value: Some("a legend".to_string()),
                    value_type: FactValueType::Text,
                    frame: FactFrame::Legend,
                    timeline: Some("Main line".to_string()),
                    valid_from: None,
                    valid_to: None,
                    temporal_note: None,
                    confidence: None,
                })
            })
            .expect("fact");
        service
            .with_session(|session| {
                session.database.with_writer(|connection| {
                    connection.execute(
                        "DELETE FROM project_meta WHERE key = 'narrative_seed_v1';",
                        [],
                    )?;
                    Ok(())
                })?;
                session.ensure_narrative_defaults()
            })
            .expect("seed");

        let seeded = service
            .with_session(|session| session.get_narrative_structure())
            .expect("seeded structure");
        assert!(
            seeded
                .frames
                .iter()
                .any(|frame| frame.kind == FactFrame::Legend)
        );
        assert!(
            seeded
                .timelines
                .iter()
                .any(|timeline| timeline.label == "Main line"
                    && timeline.kind == TimelineKind::Story)
        );
    }

    #[test]
    fn enforces_frame_tree_and_archive_rules() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service = service(dir.path());
        create_project(&service, dir.path(), "Frame Rules");
        let default_id = service
            .with_session(|session| session.get_narrative_structure())
            .expect("structure")
            .default_frame_id;

        let root = service
            .with_session(|session| {
                session.create_narrative_frame(frame_input(
                    None,
                    "Mirror world",
                    FactFrame::Objective,
                ))
            })
            .expect("root frame");
        let child = service
            .with_session(|session| {
                session.create_narrative_frame(frame_input(
                    Some(&default_id),
                    "Anna's account",
                    FactFrame::Character,
                ))
            })
            .expect("child frame");
        service
            .with_session(|session| {
                session.create_narrative_frame(frame_input(
                    Some(&root.id),
                    "Mirror Anna",
                    FactFrame::Character,
                ))
            })
            .expect("root child");

        let duplicate = service
            .with_session(|session| {
                session.create_narrative_frame(frame_input(
                    Some(&default_id),
                    "anna's account",
                    FactFrame::Narrator,
                ))
            })
            .expect_err("duplicate sibling");
        assert_eq!(duplicate.code(), "validation_error");

        let cycle = service
            .with_session(|session| {
                session.update_narrative_frame(UpdateNarrativeFrameInput {
                    frame_id: default_id.clone(),
                    parent_id: Some(child.id.clone()),
                    label: "Outer frame".to_string(),
                    kind: FactFrame::Objective,
                    description: None,
                })
            })
            .expect_err("cycle");
        assert_eq!(cycle.code(), "validation_error");

        let default_archive = service
            .with_session(|session| session.archive_narrative_frame(&default_id))
            .expect_err("default archive");
        assert_eq!(default_archive.code(), "validation_error");

        let parent_archive = service
            .with_session(|session| session.archive_narrative_frame(&root.id))
            .expect_err("root with active child");
        assert_eq!(parent_archive.code(), "validation_error");

        service
            .with_session(|session| session.set_default_narrative_frame(&root.id))
            .expect("new default");
        service
            .with_session(|session| session.archive_narrative_frame(&child.id))
            .expect("archive child");
        service
            .with_session(|session| session.archive_narrative_frame(&default_id))
            .expect("archive old default");
        let after = service
            .with_session(|session| session.get_narrative_structure())
            .expect("after archive");
        assert_eq!(after.default_frame_id, root.id);
        assert!(!after.frames.iter().any(|frame| frame.id == default_id));
    }

    #[test]
    fn enforces_timeline_kind_parent_and_archive_rules() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service = service(dir.path());
        create_project(&service, dir.path(), "Timeline Rules");
        let story = service
            .with_session(|session| {
                session.create_narrative_timeline(CreateNarrativeTimelineInput {
                    parent_id: None,
                    label: "Main line".to_string(),
                    kind: TimelineKind::Story,
                    description: None,
                })
            })
            .expect("story");
        let branch = service
            .with_session(|session| {
                session.create_narrative_timeline(CreateNarrativeTimelineInput {
                    parent_id: Some(story.id.clone()),
                    label: "What if".to_string(),
                    kind: TimelineKind::Branch,
                    description: None,
                })
            })
            .expect("branch");

        let missing_parent = service
            .with_session(|session| {
                session.create_narrative_timeline(CreateNarrativeTimelineInput {
                    parent_id: None,
                    label: "Orphan".to_string(),
                    kind: TimelineKind::Branch,
                    description: None,
                })
            })
            .expect_err("orphan branch");
        assert_eq!(missing_parent.code(), "validation_error");

        let cycle = service
            .with_session(|session| {
                session.update_narrative_timeline(UpdateNarrativeTimelineInput {
                    timeline_id: story.id.clone(),
                    parent_id: Some(branch.id.clone()),
                    label: "Main line".to_string(),
                    kind: TimelineKind::Story,
                    description: None,
                })
            })
            .expect_err("timeline cycle");
        assert_eq!(cycle.code(), "validation_error");

        let parent_archive = service
            .with_session(|session| session.archive_narrative_timeline(&story.id))
            .expect_err("parent archive");
        assert_eq!(parent_archive.code(), "validation_error");
        service
            .with_session(|session| session.archive_narrative_timeline(&branch.id))
            .expect("branch archive");
        service
            .with_session(|session| session.archive_narrative_timeline(&story.id))
            .expect("story archive");
        let after = service
            .with_session(|session| session.get_narrative_structure())
            .expect("after archive");
        assert!(after.timelines.is_empty());
    }

    #[test]
    fn structure_is_scoped_to_one_project_and_writes_audit_events() {
        let first_dir = tempfile::tempdir().expect("first dir");
        let second_dir = tempfile::tempdir().expect("second dir");
        let first = service(first_dir.path());
        let second = service(second_dir.path());
        create_project(&first, first_dir.path(), "First");
        create_project(&second, second_dir.path(), "Second");
        let frame = first
            .with_session(|session| {
                session.create_narrative_frame(frame_input(None, "Parallel", FactFrame::Objective))
            })
            .expect("frame");
        let cross_project = second
            .with_session(|session| session.set_default_narrative_frame(&frame.id))
            .expect_err("cross-project frame");
        assert_eq!(cross_project.code(), "validation_error");

        let events: i64 = first
            .with_session(|session| {
                session.database.with_reader(|connection| {
                    connection
                        .query_row(
                            "SELECT COUNT(*) FROM audit_events WHERE event_type = 'narrative_frame.created';",
                            [],
                            |row| row.get(0),
                        )
                        .map_err(CoreError::from)
                })
            })
            .expect("audit count");
        assert_eq!(events, 1);
    }

    #[test]
    fn order_axes_are_independent_and_bounded() {
        crate::domain::narrative_structure::validate_narrative_order_positions(
            Some(4),
            Some(4),
            Some(4),
        )
        .expect("same value on each axis");
        let error = crate::domain::narrative_structure::validate_narrative_order_positions(
            Some(1_000_001),
            None,
            None,
        )
        .expect_err("out of range");
        assert_eq!(error.code(), "validation_error");
    }
}

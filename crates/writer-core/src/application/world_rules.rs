//! Project-scoped world rules, exceptions, interpretations, evidence, and
//! read-only consistency suggestions.

use rusqlite::{OptionalExtension, Row, Transaction, params};

use crate::application::character_profiles::cleanup_orphaned_evidence;
use crate::application::project_service::ProjectSession;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::WorldRuleId;
use crate::domain::narrative::{FactReviewStatus, validate_review_note};
use crate::domain::project::now_rfc3339;
use crate::domain::world_rules::{
    WorldRuleCertainty, WorldRuleKind, WorldRuleScope, WorldRuleSuggestionKind,
    validate_optional_rule_label, validate_rule_text,
};
use crate::domain::world_transitions::WorldTransitionBasis;
use crate::dto::{
    LinkWorldRuleEvidenceInput, ReviewWorldRuleInput, SaveWorldRuleExceptionInput,
    SaveWorldRuleInput, SaveWorldRuleInterpretationInput, WorldRule, WorldRuleException,
    WorldRuleInterpretation, WorldRuleSuggestion,
};

struct RuleRow {
    id: String,
    title: String,
    statement: String,
    kind: String,
    scope: String,
    scope_entity_id: Option<String>,
    scope_entity_name: Option<String>,
    scope_custom_text: Option<String>,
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

const RULE_SELECT: &str =
    "SELECT wr.id, wr.title, wr.statement, wr.kind, wr.scope, wr.scope_entity_id,
            en.name, wr.scope_custom_text, wr.frame_id, COALESCE(nf.label, ''),
            wr.timeline_id, nt.label, wr.valid_from, wr.valid_to, wr.certainty,
            wr.review_status, wr.review_note, wr.reviewed_at, wr.archived_at,
            wr.created_at, wr.updated_at
     FROM world_rules wr
     LEFT JOIN entities en ON en.id = wr.scope_entity_id AND en.project_id = wr.project_id
     JOIN narrative_frames nf ON nf.id = wr.frame_id AND nf.project_id = wr.project_id
     LEFT JOIN narrative_timelines nt ON nt.id = wr.timeline_id AND nt.project_id = wr.project_id";

fn read_rule_row(row: &Row<'_>) -> rusqlite::Result<RuleRow> {
    Ok(RuleRow {
        id: row.get(0)?,
        title: row.get(1)?,
        statement: row.get(2)?,
        kind: row.get(3)?,
        scope: row.get(4)?,
        scope_entity_id: row.get(5)?,
        scope_entity_name: row.get(6)?,
        scope_custom_text: row.get(7)?,
        frame_id: row.get(8)?,
        frame_label: row.get(9)?,
        timeline_id: row.get(10)?,
        timeline_label: row.get(11)?,
        valid_from: row.get(12)?,
        valid_to: row.get(13)?,
        certainty: row.get(14)?,
        review_status: row.get(15)?,
        review_note: row.get(16)?,
        reviewed_at: row.get(17)?,
        archived_at: row.get(18)?,
        created_at: row.get(19)?,
        updated_at: row.get(20)?,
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

fn ensure_rule_mutable_row(row: Option<(Option<String>, String)>) -> CoreResult<()> {
    let Some((archived_at, review_status)) = row else {
        return Err(CoreError::Validation(
            "That world rule no longer exists in this project.".to_string(),
        ));
    };
    if archived_at.is_some() {
        return Err(CoreError::Validation(
            "An archived world rule cannot be changed.".to_string(),
        ));
    }
    if review_status == "superseded" {
        return Err(CoreError::Validation(
            "A superseded world rule cannot be changed.".to_string(),
        ));
    }
    Ok(())
}

impl ProjectSession {
    fn ensure_rule_mutable_tx(
        transaction: &Transaction<'_>,
        project_id: &str,
        rule_id: &str,
    ) -> CoreResult<()> {
        let row: Option<(Option<String>, String)> = transaction
            .query_row(
                "SELECT archived_at, review_status FROM world_rules
                 WHERE id = ?1 AND project_id = ?2;",
                params![rule_id, project_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;
        ensure_rule_mutable_row(row)
    }

    fn ensure_rule_mutable(&self, rule_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let row: Option<(Option<String>, String)> = self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT archived_at, review_status FROM world_rules
                     WHERE id = ?1 AND project_id = ?2;",
                    params![rule_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?;
            Ok(row)
        })?;
        ensure_rule_mutable_row(row)
    }

    pub fn list_world_rules(&self) -> CoreResult<Vec<WorldRule>> {
        let project_id = self.manifest.project_id.to_string();
        let rows = self.database.with_reader(|connection| {
            let sql = format!(
                "{RULE_SELECT}
                 WHERE wr.project_id = ?1 AND wr.archived_at IS NULL
                 ORDER BY wr.created_at ASC, wr.id ASC;"
            );
            let mut statement = connection.prepare(&sql)?;
            let rows = statement
                .query_map(params![project_id], read_rule_row)?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        rows.into_iter()
            .map(|row| self.build_world_rule(row))
            .collect()
    }

    pub fn save_world_rule(&self, input: SaveWorldRuleInput) -> CoreResult<WorldRule> {
        let title = validate_rule_text(&input.title, "rule title", 200)?;
        let statement = validate_rule_text(&input.statement, "rule statement", 4_000)?;
        let valid_from = validate_optional_rule_label(input.valid_from.as_deref(), "Valid from")?;
        let valid_to = validate_optional_rule_label(input.valid_to.as_deref(), "Valid to")?;
        let frame_id = input.frame_id.trim().to_string();
        let timeline_id = clean_optional(input.timeline_id.as_deref());
        let scope_entity_id = clean_optional(input.scope_entity_id.as_deref());
        let scope_custom_text = clean_optional(input.scope_custom_text.as_deref());
        match input.scope {
            WorldRuleScope::Global => {
                if scope_entity_id.is_some() || scope_custom_text.is_some() {
                    return Err(CoreError::Validation(
                        "A global rule cannot have a scope entity or custom scope text."
                            .to_string(),
                    ));
                }
            }
            WorldRuleScope::Entity => {
                if scope_entity_id.is_none() {
                    return Err(CoreError::Validation(
                        "Choose an active entity for an entity-scoped rule.".to_string(),
                    ));
                }
                if scope_custom_text.is_some() {
                    return Err(CoreError::Validation(
                        "An entity-scoped rule cannot also have custom scope text.".to_string(),
                    ));
                }
            }
            WorldRuleScope::Custom => {
                if scope_entity_id.is_some() {
                    return Err(CoreError::Validation(
                        "A custom-scoped rule cannot also have a scope entity.".to_string(),
                    ));
                }
                if scope_custom_text.is_none() {
                    return Err(CoreError::Validation(
                        "Enter the custom scope before saving.".to_string(),
                    ));
                }
            }
        }
        let scope_custom_text = match scope_custom_text {
            Some(text) => Some(validate_rule_text(&text, "custom scope", 200)?),
            None => None,
        };
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let new_id = WorldRuleId::new().to_string();
        let (rule_id, created, event_type) = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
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
            if let Some(entity_id) = scope_entity_id.as_deref() {
                require_entity(&transaction, &project_id, entity_id, None, "entity")?;
            }
            if let Some(rule_id) = input.rule_id.as_deref() {
                let existing: Option<(Option<String>, String)> = transaction
                    .query_row(
                        "SELECT archived_at, review_status FROM world_rules
                         WHERE id = ?1 AND project_id = ?2;",
                        params![rule_id, project_id],
                        |row| Ok((row.get(0)?, row.get(1)?)),
                    )
                    .optional()?;
                ensure_rule_mutable_row(existing)?;
                transaction.execute(
                    "UPDATE world_rules
                     SET title = ?1, statement = ?2, kind = ?3, scope = ?4,
                         scope_entity_id = ?5, scope_custom_text = ?6, frame_id = ?7,
                         timeline_id = ?8, valid_from = ?9, valid_to = ?10,
                         certainty = ?11, review_status = 'unreviewed', review_note = '',
                         reviewed_at = NULL, updated_at = ?12
                     WHERE id = ?13 AND project_id = ?14;",
                    params![
                        title,
                        statement,
                        input.kind.as_str(),
                        input.scope.as_str(),
                        scope_entity_id,
                        scope_custom_text,
                        frame_id,
                        timeline_id,
                        valid_from,
                        valid_to,
                        input.certainty.as_str(),
                        now,
                        rule_id,
                        project_id
                    ],
                )?;
                transaction.commit()?;
                Ok((rule_id.to_string(), false, "world_rule.updated"))
            } else {
                transaction.execute(
                    "INSERT INTO world_rules
                        (id, project_id, title, statement, kind, scope, scope_entity_id,
                         scope_custom_text, frame_id, timeline_id, valid_from, valid_to,
                         certainty, review_status, review_note, reviewed_at, archived_at,
                         created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13,
                             'unreviewed', '', NULL, NULL, ?14, ?14);",
                    params![
                        new_id,
                        project_id,
                        title,
                        statement,
                        input.kind.as_str(),
                        input.scope.as_str(),
                        scope_entity_id,
                        scope_custom_text,
                        frame_id,
                        timeline_id,
                        valid_from,
                        valid_to,
                        input.certainty.as_str(),
                        now
                    ],
                )?;
                transaction.commit()?;
                Ok((new_id, true, "world_rule.created"))
            }
        })?;
        let _ = self.record_audit(
            event_type,
            Some("world_rule"),
            Some(&rule_id),
            serde_json::json!({
                "kind": input.kind.as_str(),
                "scope": input.scope.as_str(),
                "created": created
            }),
        );
        self.load_world_rule(&rule_id)
    }

    pub fn review_world_rule(&self, input: ReviewWorldRuleInput) -> CoreResult<WorldRule> {
        let note = validate_review_note(input.note.as_deref())?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let reviewed_at = input.status.is_reviewed().then_some(now.as_str());
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let row = transaction
                .query_row(
                    "SELECT archived_at, review_status FROM world_rules
                     WHERE id = ?1 AND project_id = ?2;",
                    params![input.rule_id, project_id],
                    |row| Ok((row.get::<_, Option<String>>(0)?, row.get::<_, String>(1)?)),
                )
                .optional()?;
            ensure_rule_mutable_row(row)?;
            transaction.execute(
                "UPDATE world_rules
                 SET review_status = ?1, review_note = ?2, reviewed_at = ?3, updated_at = ?4
                 WHERE id = ?5 AND project_id = ?6;",
                params![
                    input.status.as_str(),
                    note,
                    reviewed_at,
                    now,
                    input.rule_id,
                    project_id
                ],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "world_rule.reviewed",
            Some("world_rule"),
            Some(&input.rule_id),
            serde_json::json!({ "status": input.status.as_str() }),
        );
        self.load_world_rule(&input.rule_id)
    }

    pub fn archive_world_rule(&self, rule_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let changed = self.database.with_writer(|connection| {
            let changed = connection.execute(
                "UPDATE world_rules SET archived_at = ?1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3 AND archived_at IS NULL;",
                params![now, rule_id, project_id],
            )?;
            Ok(changed)
        })?;
        if changed == 0 {
            return Err(CoreError::Validation(
                "That world rule no longer exists in this project.".to_string(),
            ));
        }
        let _ = self.record_audit(
            "world_rule.archived",
            Some("world_rule"),
            Some(rule_id),
            serde_json::json!({}),
        );
        Ok(())
    }

    fn reset_parent_review_tx(
        transaction: &Transaction<'_>,
        project_id: &str,
        rule_id: &str,
        now: &str,
    ) -> CoreResult<()> {
        transaction.execute(
            "UPDATE world_rules
             SET review_status = 'unreviewed', review_note = '', reviewed_at = NULL,
                 updated_at = ?1
             WHERE id = ?2 AND project_id = ?3;",
            params![now, rule_id, project_id],
        )?;
        Ok(())
    }

    pub fn save_world_rule_exception(
        &self,
        input: SaveWorldRuleExceptionInput,
    ) -> CoreResult<WorldRule> {
        let description = validate_rule_text(&input.description, "exception description", 4_000)?;
        let scope_entity_id = clean_optional(input.scope_entity_id.as_deref());
        let event_id = clean_optional(input.event_id.as_deref());
        let valid_from = validate_optional_rule_label(input.valid_from.as_deref(), "Valid from")?;
        let valid_to = validate_optional_rule_label(input.valid_to.as_deref(), "Valid to")?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let new_id = WorldRuleId::new().to_string();
        let (exception_id, created) = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            Self::ensure_rule_mutable_tx(&transaction, &project_id, &input.rule_id)?;
            if let Some(entity_id) = scope_entity_id.as_deref() {
                require_entity(&transaction, &project_id, entity_id, None, "entity")?;
            }
            if let Some(event_id) = event_id.as_deref() {
                require_context_row(&transaction, "events", &project_id, event_id, "event")?;
            }
            let (id, created) = if let Some(exception_id) = input.exception_id.as_deref() {
                let existing: Option<Option<String>> = transaction
                    .query_row(
                        "SELECT archived_at FROM world_rule_exceptions
                         WHERE id = ?1 AND project_id = ?2 AND rule_id = ?3;",
                        params![exception_id, project_id, input.rule_id],
                        |row| row.get(0),
                    )
                    .optional()?;
                let Some(archived_at) = existing else {
                    return Err(CoreError::Validation(
                        "That rule exception no longer exists in this project.".to_string(),
                    ));
                };
                if archived_at.is_some() {
                    return Err(CoreError::Validation(
                        "An archived rule exception cannot be changed.".to_string(),
                    ));
                }
                transaction.execute(
                    "UPDATE world_rule_exceptions
                     SET description = ?1, scope_entity_id = ?2, event_id = ?3,
                         valid_from = ?4, valid_to = ?5, updated_at = ?6
                     WHERE id = ?7 AND project_id = ?8 AND rule_id = ?9;",
                    params![
                        description,
                        scope_entity_id,
                        event_id,
                        valid_from,
                        valid_to,
                        now,
                        exception_id,
                        project_id,
                        input.rule_id
                    ],
                )?;
                (exception_id.to_string(), false)
            } else {
                transaction.execute(
                    "INSERT INTO world_rule_exceptions
                        (id, project_id, rule_id, description, scope_entity_id, event_id,
                         valid_from, valid_to, archived_at, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, NULL, ?9, ?9);",
                    params![
                        new_id,
                        project_id,
                        input.rule_id,
                        description,
                        scope_entity_id,
                        event_id,
                        valid_from,
                        valid_to,
                        now
                    ],
                )?;
                (new_id, true)
            };
            Self::reset_parent_review_tx(&transaction, &project_id, &input.rule_id, &now)?;
            transaction.commit()?;
            Ok((id, created))
        })?;
        let _ = self.record_audit(
            if created {
                "world_rule_exception.created"
            } else {
                "world_rule_exception.updated"
            },
            Some("world_rule_exception"),
            Some(&exception_id),
            serde_json::json!({ "ruleId": input.rule_id }),
        );
        self.load_world_rule(&input.rule_id)
    }

    pub fn archive_world_rule_exception(&self, exception_id: &str) -> CoreResult<WorldRule> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let rule_id = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let parent: Option<(String, Option<String>)> = transaction
                .query_row(
                    "SELECT rule_id, archived_at FROM world_rule_exceptions
                     WHERE id = ?1 AND project_id = ?2;",
                    params![exception_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?;
            let Some((rule_id, archived_at)) = parent else {
                return Err(CoreError::Validation(
                    "That rule exception no longer exists in this project.".to_string(),
                ));
            };
            Self::ensure_rule_mutable_tx(&transaction, &project_id, &rule_id)?;
            if archived_at.is_some() {
                return Err(CoreError::Validation(
                    "That rule exception is already archived.".to_string(),
                ));
            }
            transaction.execute(
                "UPDATE world_rule_exceptions
                 SET archived_at = ?1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3;",
                params![now, exception_id, project_id],
            )?;
            Self::reset_parent_review_tx(&transaction, &project_id, &rule_id, &now)?;
            transaction.commit()?;
            Ok(rule_id)
        })?;
        let _ = self.record_audit(
            "world_rule_exception.archived",
            Some("world_rule_exception"),
            Some(exception_id),
            serde_json::json!({ "ruleId": rule_id }),
        );
        self.load_world_rule(&rule_id)
    }

    pub fn save_world_rule_interpretation(
        &self,
        input: SaveWorldRuleInterpretationInput,
    ) -> CoreResult<WorldRule> {
        let label = validate_rule_text(&input.label, "interpretation label", 200)?;
        let interpretation = validate_rule_text(&input.interpretation, "interpretation", 4_000)?;
        let source_entity_id = clean_optional(input.source_entity_id.as_deref());
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let new_id = WorldRuleId::new().to_string();
        let (interpretation_id, created) = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            Self::ensure_rule_mutable_tx(&transaction, &project_id, &input.rule_id)?;
            if let Some(entity_id) = source_entity_id.as_deref() {
                require_entity(&transaction, &project_id, entity_id, None, "source entity")?;
            }
            let (id, created) = if let Some(interpretation_id) = input.interpretation_id.as_deref()
            {
                let existing: Option<Option<String>> = transaction
                    .query_row(
                        "SELECT archived_at FROM world_rule_interpretations
                         WHERE id = ?1 AND project_id = ?2 AND rule_id = ?3;",
                        params![interpretation_id, project_id, input.rule_id],
                        |row| row.get(0),
                    )
                    .optional()?;
                let Some(archived_at) = existing else {
                    return Err(CoreError::Validation(
                        "That rule interpretation no longer exists in this project.".to_string(),
                    ));
                };
                if archived_at.is_some() {
                    return Err(CoreError::Validation(
                        "An archived rule interpretation cannot be changed.".to_string(),
                    ));
                }
                transaction.execute(
                    "UPDATE world_rule_interpretations
                     SET label = ?1, interpretation = ?2, source_entity_id = ?3,
                         certainty = ?4, updated_at = ?5
                     WHERE id = ?6 AND project_id = ?7 AND rule_id = ?8;",
                    params![
                        label,
                        interpretation,
                        source_entity_id,
                        input.certainty.as_str(),
                        now,
                        interpretation_id,
                        project_id,
                        input.rule_id
                    ],
                )?;
                (interpretation_id.to_string(), false)
            } else {
                transaction.execute(
                    "INSERT INTO world_rule_interpretations
                        (id, project_id, rule_id, label, interpretation, source_entity_id,
                         certainty, archived_at, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, NULL, ?8, ?8);",
                    params![
                        new_id,
                        project_id,
                        input.rule_id,
                        label,
                        interpretation,
                        source_entity_id,
                        input.certainty.as_str(),
                        now
                    ],
                )?;
                (new_id, true)
            };
            Self::reset_parent_review_tx(&transaction, &project_id, &input.rule_id, &now)?;
            transaction.commit()?;
            Ok((id, created))
        })?;
        let _ = self.record_audit(
            if created {
                "world_rule_interpretation.created"
            } else {
                "world_rule_interpretation.updated"
            },
            Some("world_rule_interpretation"),
            Some(&interpretation_id),
            serde_json::json!({ "ruleId": input.rule_id }),
        );
        self.load_world_rule(&input.rule_id)
    }

    pub fn archive_world_rule_interpretation(
        &self,
        interpretation_id: &str,
    ) -> CoreResult<WorldRule> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let rule_id = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let parent: Option<(String, Option<String>)> = transaction
                .query_row(
                    "SELECT rule_id, archived_at FROM world_rule_interpretations
                     WHERE id = ?1 AND project_id = ?2;",
                    params![interpretation_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?;
            let Some((rule_id, archived_at)) = parent else {
                return Err(CoreError::Validation(
                    "That rule interpretation no longer exists in this project.".to_string(),
                ));
            };
            Self::ensure_rule_mutable_tx(&transaction, &project_id, &rule_id)?;
            if archived_at.is_some() {
                return Err(CoreError::Validation(
                    "That rule interpretation is already archived.".to_string(),
                ));
            }
            transaction.execute(
                "UPDATE world_rule_interpretations
                 SET archived_at = ?1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3;",
                params![now, interpretation_id, project_id],
            )?;
            Self::reset_parent_review_tx(&transaction, &project_id, &rule_id, &now)?;
            transaction.commit()?;
            Ok(rule_id)
        })?;
        let _ = self.record_audit(
            "world_rule_interpretation.archived",
            Some("world_rule_interpretation"),
            Some(interpretation_id),
            serde_json::json!({ "ruleId": rule_id }),
        );
        self.load_world_rule(&rule_id)
    }

    pub fn link_world_rule_evidence(
        &self,
        input: LinkWorldRuleEvidenceInput,
    ) -> CoreResult<WorldRule> {
        self.ensure_rule_mutable(&input.rule_id)?;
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
                 FROM world_rule_evidence re
                 JOIN evidence e ON e.id = re.evidence_id AND e.project_id = re.project_id
                 WHERE re.project_id = ?1 AND re.rule_id = ?2
                   AND e.document_id = ?3 AND e.revision_id = ?4 AND e.block_index = ?5
                   AND e.char_start IS ?6 AND e.char_end IS ?7;",
                params![
                    project_id,
                    input.rule_id,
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
                    "That source passage is already attached to this world rule.".to_string(),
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
                "INSERT INTO world_rule_evidence
                    (project_id, rule_id, evidence_id, created_at)
                 VALUES (?1, ?2, ?3, ?4);",
                params![project_id, input.rule_id, evidence_id, now],
            )?;
            transaction.execute(
                "UPDATE world_rules SET updated_at = ?1 WHERE id = ?2 AND project_id = ?3;",
                params![now, input.rule_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "world_rule.evidence_linked",
            Some("world_rule"),
            Some(&input.rule_id),
            serde_json::json!({
                "documentId": input.document_id,
                "revisionId": input.revision_id,
                "blockIndex": input.block_index
            }),
        );
        self.load_world_rule(&input.rule_id)
    }

    pub fn unlink_world_rule_evidence(
        &self,
        rule_id: &str,
        evidence_id: &str,
    ) -> CoreResult<WorldRule> {
        self.ensure_rule_mutable(rule_id)?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let removed = transaction.execute(
                "DELETE FROM world_rule_evidence
                 WHERE project_id = ?1 AND rule_id = ?2 AND evidence_id = ?3;",
                params![project_id, rule_id, evidence_id],
            )?;
            if removed == 0 {
                return Err(CoreError::Validation(
                    "That evidence is not linked to this world rule.".to_string(),
                ));
            }
            cleanup_orphaned_evidence(&transaction, &project_id, evidence_id)?;
            transaction.execute(
                "UPDATE world_rules SET updated_at = ?1 WHERE id = ?2 AND project_id = ?3;",
                params![now, rule_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "world_rule.evidence_unlinked",
            Some("world_rule"),
            Some(rule_id),
            serde_json::json!({ "evidenceId": evidence_id }),
        );
        self.load_world_rule(rule_id)
    }

    pub fn list_world_rule_suggestions(
        &self,
        entity_id: Option<&str>,
        event_id: Option<&str>,
    ) -> CoreResult<Vec<WorldRuleSuggestion>> {
        let transitions = self.list_world_transitions(entity_id, event_id)?;
        let rules = self.list_world_rules()?;
        let mut suggestions = Vec::new();
        for transition in transitions.into_iter().filter(|entry| {
            entry.basis == WorldTransitionBasis::Deterministic
                && !matches!(
                    entry.review_status,
                    FactReviewStatus::Rejected | FactReviewStatus::Superseded
                )
        }) {
            let matching: Vec<&WorldRule> = rules
                .iter()
                .filter(|rule| {
                    rule.review_status != FactReviewStatus::Rejected
                        && rule.frame_id == transition.frame_id
                        && (rule.timeline_id.is_none()
                            || rule.timeline_id == transition.timeline_id)
                        && ranges_overlap(
                            rule.valid_from.as_deref(),
                            rule.valid_to.as_deref(),
                            transition.valid_from.as_deref(),
                            transition.valid_to.as_deref(),
                        )
                        && match rule.scope {
                            WorldRuleScope::Global | WorldRuleScope::Custom => true,
                            WorldRuleScope::Entity => {
                                rule.scope_entity_id.as_deref()
                                    == Some(transition.affected_entity_id.as_str())
                            }
                        }
                })
                .collect();
            if matching.is_empty() {
                suggestions.push(WorldRuleSuggestion {
                    transition_id: transition.id,
                    kind: WorldRuleSuggestionKind::NoMatchingRule,
                    message: "No active world rule matches this change.".to_string(),
                    rule_id: None,
                    rule_title: None,
                });
                continue;
            }
            if let Some(rule) = matching.iter().find(|rule| {
                rule.exceptions.iter().any(|exception| {
                    exception.archived_at.is_none()
                        && exception
                            .scope_entity_id
                            .as_deref()
                            .is_none_or(|value| value == transition.affected_entity_id)
                        && exception
                            .event_id
                            .as_deref()
                            .is_none_or(|value| value == transition.event_id)
                        && ranges_overlap(
                            exception.valid_from.as_deref(),
                            exception.valid_to.as_deref(),
                            transition.valid_from.as_deref(),
                            transition.valid_to.as_deref(),
                        )
                })
            }) {
                suggestions.push(WorldRuleSuggestion {
                    transition_id: transition.id,
                    kind: WorldRuleSuggestionKind::PossibleException,
                    message: format!(
                        "Possible exception: {} has an active exception for this change.",
                        rule.title
                    ),
                    rule_id: Some(rule.id.clone()),
                    rule_title: Some(rule.title.clone()),
                });
            }
        }
        Ok(suggestions)
    }

    fn load_world_rule(&self, rule_id: &str) -> CoreResult<WorldRule> {
        let project_id = self.manifest.project_id.to_string();
        let row = self.database.with_reader(|connection| {
            let sql = format!("{RULE_SELECT} WHERE wr.project_id = ?1 AND wr.id = ?2;");
            connection
                .query_row(&sql, params![project_id, rule_id], read_rule_row)
                .optional()
                .map_err(CoreError::from)
        })?;
        let row = row.ok_or_else(|| {
            CoreError::Validation("That world rule no longer exists in this project.".to_string())
        })?;
        self.build_world_rule(row)
    }

    fn build_world_rule(&self, row: RuleRow) -> CoreResult<WorldRule> {
        let project_id = self.manifest.project_id.to_string();
        let (exceptions, interpretations) = self.database.with_reader(|connection| {
            let exception_sql = "SELECT ex.id, ex.rule_id, ex.description, ex.scope_entity_id,
                    en.name, ex.event_id, ev.title, ex.valid_from, ex.valid_to,
                    ex.archived_at, ex.created_at, ex.updated_at
                 FROM world_rule_exceptions ex
                 LEFT JOIN entities en ON en.id = ex.scope_entity_id AND en.project_id = ex.project_id
                 LEFT JOIN events ev ON ev.id = ex.event_id AND ev.project_id = ex.project_id
                 WHERE ex.project_id = ?1 AND ex.rule_id = ?2 AND ex.archived_at IS NULL
                 ORDER BY ex.created_at ASC, ex.id ASC;";
            let mut statement = connection.prepare(exception_sql)?;
            let exceptions = statement
                .query_map(params![project_id, row.id], |row| {
                    Ok(WorldRuleException {
                        id: row.get(0)?,
                        rule_id: row.get(1)?,
                        description: row.get(2)?,
                        scope_entity_id: row.get(3)?,
                        scope_entity_name: row.get(4)?,
                        event_id: row.get(5)?,
                        event_title: row.get(6)?,
                        valid_from: row.get(7)?,
                        valid_to: row.get(8)?,
                        archived_at: row.get(9)?,
                        created_at: row.get(10)?,
                        updated_at: row.get(11)?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            let interpretation_sql = "SELECT it.id, it.rule_id, it.label, it.interpretation,
                    it.source_entity_id, en.name, it.certainty, it.archived_at,
                    it.created_at, it.updated_at
                 FROM world_rule_interpretations it
                 LEFT JOIN entities en ON en.id = it.source_entity_id AND en.project_id = it.project_id
                 WHERE it.project_id = ?1 AND it.rule_id = ?2 AND it.archived_at IS NULL
                 ORDER BY it.created_at ASC, it.id ASC;";
            let mut statement = connection.prepare(interpretation_sql)?;
            let interpretations = statement
                .query_map(params![project_id, row.id], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, String>(3)?,
                        row.get::<_, Option<String>>(4)?,
                        row.get::<_, Option<String>>(5)?,
                        row.get::<_, String>(6)?,
                        row.get::<_, Option<String>>(7)?,
                        row.get::<_, String>(8)?,
                        row.get::<_, String>(9)?,
                    ))
                })?
                .map(|row| {
                    let (
                        id,
                        rule_id,
                        label,
                        interpretation,
                        source_entity_id,
                        source_entity_name,
                        certainty,
                        archived_at,
                        created_at,
                        updated_at,
                    ) = row?;
                    Ok(WorldRuleInterpretation {
                        id,
                        rule_id,
                        label,
                        interpretation,
                        source_entity_id,
                        source_entity_name,
                        certainty: WorldRuleCertainty::parse(&certainty)?,
                        archived_at,
                        created_at,
                        updated_at,
                    })
                })
                .collect::<Result<Vec<_>, CoreError>>()?;
            Ok((exceptions, interpretations))
        })?;
        let evidence = self.load_joined_evidence("world_rule_evidence", &row.id)?;
        Ok(WorldRule {
            id: row.id,
            title: row.title,
            statement: row.statement,
            kind: WorldRuleKind::parse(&row.kind)?,
            scope: WorldRuleScope::parse(&row.scope)?,
            scope_entity_id: row.scope_entity_id,
            scope_entity_name: row.scope_entity_name,
            scope_custom_text: row.scope_custom_text,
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
            exceptions,
            interpretations,
            evidence,
        })
    }
}

fn ranges_overlap(
    left_from: Option<&str>,
    left_to: Option<&str>,
    right_from: Option<&str>,
    right_to: Option<&str>,
) -> bool {
    if let (Some(left), Some(right)) = (left_from, right_to)
        && left > right
    {
        return false;
    }
    if let (Some(left), Some(right)) = (left_to, right_from)
        && left < right
    {
        return false;
    }
    true
}

#[cfg(test)]
mod tests;

//! Local assistant settings, permission, templates, run provenance, and drafts.
//!
//! The application layer owns every check before a loopback request can start
//! and every database write after it finishes. It never edits manuscript,
//! canon, review states, or revision files, and never stores request or
//! response bodies in audit payloads or run rows.

use rusqlite::{OptionalExtension, Row, params};
use uuid::Uuid;

use crate::application::advisory_notes::{
    CitationCatalog, extract_notes, insert_advisory_notes, label_context_package,
};
use crate::application::project_service::{ProjectService, ProjectSession};
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::local_assistant::{
    LOCAL_ASSISTANT_CLOSING_REMINDER, LOCAL_ASSISTANT_DATA_END, LOCAL_ASSISTANT_DATA_START,
    LOCAL_ASSISTANT_MAX_PROMPT_CHARS, LocalAssistantTemplateId, template, template_instructions,
    templates, validate_loopback_endpoint, validate_model_name, validate_settings_numbers,
};
use crate::domain::project::now_rfc3339;
use crate::dto::{
    ContextPackage, LocalAssistantRun, LocalAssistantRunEvent, LocalAssistantRunList,
    LocalAssistantRunStatus, LocalAssistantSettings, LocalAssistantStarted,
    LocalAssistantSuggestion, LocalAssistantSuggestionList, LocalAssistantSuggestionStatus,
    LocalAssistantTemplateList, LocalAssistantTemplateSummary, ProjectLocalAssistantPermission,
    StartLocalAssistantRunInput,
};
use crate::infrastructure::local_runtime::LocalChatRequest;

pub struct LocalPrompt {
    pub system: String,
    pub user: String,
    pub character_count: usize,
    pub catalog: CitationCatalog,
}

#[derive(Debug, Clone)]
pub struct PreparedLocalRun {
    pub started: LocalAssistantStarted,
    pub chat_request: LocalChatRequest,
    pub project_id: String,
    pub citation_catalog: CitationCatalog,
}

#[derive(Debug, Clone)]
pub enum LocalRunFinish {
    Completed(String),
    Cancelled,
    Failed { code: String, message: String },
}

const LIST_LIMIT: i64 = 50;

fn normalize_settings(
    mut settings: LocalAssistantSettings,
    require_enabled_fields: bool,
) -> CoreResult<LocalAssistantSettings> {
    validate_settings_numbers(
        settings.context_limit_tokens,
        settings.timeout_seconds,
        settings.max_output_tokens,
    )?;
    settings.endpoint = settings.endpoint.trim().to_string();
    settings.model = settings.model.trim().to_string();
    if settings.enabled || require_enabled_fields {
        validate_loopback_endpoint(&settings.endpoint)?;
        settings.model = validate_model_name(&settings.model)?;
    } else {
        if !settings.endpoint.is_empty() {
            validate_loopback_endpoint(&settings.endpoint)?;
        }
        if !settings.model.is_empty() {
            settings.model = validate_model_name(&settings.model)?;
        }
    }
    Ok(settings)
}

fn template_id_from_db(value: &str) -> LocalAssistantTemplateId {
    LocalAssistantTemplateId::ALL
        .into_iter()
        .find(|id| id.as_str() == value)
        .unwrap_or(LocalAssistantTemplateId::SummarizeScope)
}

fn run_from_row(row: &Row<'_>) -> rusqlite::Result<LocalAssistantRun> {
    let template_id: String = row.get(2)?;
    let status: String = row.get(4)?;
    Ok(LocalAssistantRun {
        id: row.get(0)?,
        project_id: row.get(1)?,
        template_id: template_id_from_db(&template_id),
        template_version: row.get(3)?,
        status: LocalAssistantRunStatus::parse(&status),
        scope_digest: row.get(5)?,
        model: row.get(6)?,
        endpoint_origin: row.get(7)?,
        context_tokens: row.get(8)?,
        max_output_tokens: row.get(9)?,
        timeout_seconds: row.get(10)?,
        error_code: row.get(11)?,
        error_message: row.get(12)?,
        created_at: row.get(13)?,
        completed_at: row.get(14)?,
    })
}

fn suggestion_from_row(row: &Row<'_>) -> rusqlite::Result<LocalAssistantSuggestion> {
    let template_id: String = row.get(3)?;
    let status: String = row.get(5)?;
    Ok(LocalAssistantSuggestion {
        id: row.get(0)?,
        project_id: row.get(1)?,
        run_id: row.get(2)?,
        template_id: template_id_from_db(&template_id),
        content: row.get(4)?,
        status: LocalAssistantSuggestionStatus::parse(&status),
        created_at: row.get(6)?,
        dismissed_at: row.get(7)?,
        advisory_note_count: row.get(8)?,
    })
}

const RUN_COLUMNS: &str = "id, project_id, template_id, template_version, status, scope_digest,
    model, endpoint_origin, context_tokens, max_output_tokens, timeout_seconds,
    error_code, error_message, created_at, completed_at";

const SUGGESTION_COLUMNS: &str = "id, project_id, run_id, template_id, content, status,
    created_at, dismissed_at,
    (SELECT COUNT(*) FROM advisory_notes WHERE suggestion_id = intelligence_suggestions.id)";

pub fn build_local_prompt(
    template_id: LocalAssistantTemplateId,
    package: &ContextPackage,
) -> LocalPrompt {
    let template = template(template_id);
    let system = template_instructions(template_id);
    let (data, catalog) = label_context_package(package);
    let user = format!(
        "Template: {} (version {}).\n\n{LOCAL_ASSISTANT_DATA_START}\n{data}\n{LOCAL_ASSISTANT_DATA_END}\n\n{LOCAL_ASSISTANT_CLOSING_REMINDER}",
        template.id.as_str(),
        template.version
    );
    let character_count = system.chars().count() + user.chars().count();
    LocalPrompt {
        system,
        user,
        character_count,
        catalog,
    }
}

impl ProjectService {
    pub fn get_local_assistant_settings(&self) -> CoreResult<LocalAssistantSettings> {
        self.global.assistant_settings()
    }

    pub fn save_local_assistant_settings(
        &self,
        settings: LocalAssistantSettings,
    ) -> CoreResult<LocalAssistantSettings> {
        let normalized = normalize_settings(settings, false)?;
        self.global.save_assistant_settings(normalized)
    }

    pub fn list_local_assistant_templates(&self) -> CoreResult<LocalAssistantTemplateList> {
        Ok(LocalAssistantTemplateList {
            templates: templates()
                .into_iter()
                .map(|template| LocalAssistantTemplateSummary {
                    id: template.id,
                    version: template.version,
                    title: template.title.to_string(),
                    description: template.description.to_string(),
                    instructions: template_instructions(template.id),
                })
                .collect(),
        })
    }

    pub fn start_local_assistant_run(
        &self,
        input: StartLocalAssistantRunInput,
    ) -> CoreResult<PreparedLocalRun> {
        let settings = normalize_settings(self.global.assistant_settings()?, false)?;
        if !settings.enabled {
            return Err(CoreError::Validation(
                "The local assistant is turned off. Open Local assistant settings to turn it on."
                    .to_string(),
            ));
        }
        let endpoint_origin = validate_loopback_endpoint(&settings.endpoint)?;
        let session_guard = self.lock_session()?;
        let session = session_guard.as_ref().ok_or(CoreError::NoProjectOpen)?;
        if !session.project_local_assistant_permission()?.allowed {
            return Err(CoreError::Validation(
                "The local assistant is not allowed in this project. Open Local assistant settings and allow it for this project."
                    .to_string(),
            ));
        }
        let template = template(input.template_id);
        if template.version == 0 {
            return Err(CoreError::Validation(
                "Choose a valid local draft template.".to_string(),
            ));
        }
        let package = session.get_context_package(input.context_package)?;
        if package.digest != input.expected_digest.trim() {
            return Err(CoreError::Validation(
                "This context scope changed after the preview was prepared. Refresh the preview and try again."
                    .to_string(),
            ));
        }
        let allowed_tokens = settings.context_limit_tokens.min(package.max_tokens);
        if package.estimated_tokens > allowed_tokens {
            return Err(CoreError::Validation(format!(
                "This scope is too large for the local model's context limit ({allowed_tokens} tokens). Select fewer chapters, a passage, or uncheck included records."
            )));
        }
        let prompt = build_local_prompt(template.id, &package);
        if prompt.character_count > LOCAL_ASSISTANT_MAX_PROMPT_CHARS {
            return Err(CoreError::Validation(format!(
                "This scope is too large for the local model prompt limit ({LOCAL_ASSISTANT_MAX_PROMPT_CHARS} characters). Select fewer chapters or records."
            )));
        }

        let run_id = Uuid::now_v7().to_string();
        let project_id = session.manifest.project_id.to_string();
        let now = now_rfc3339();
        let context_tokens = package.estimated_tokens;
        let timeout_seconds = settings.timeout_seconds;
        let max_output_tokens = settings.max_output_tokens;
        {
            session.database.with_writer(|connection| {
                connection.execute(
                    "INSERT INTO intelligence_runs
                        (id, project_id, template_id, template_version, status, scope_digest,
                         model, endpoint_origin, context_tokens, max_output_tokens, timeout_seconds,
                         created_at)
                     VALUES (?1, ?2, ?3, ?4, 'running', ?5, ?6, ?7, ?8, ?9, ?10, ?11);",
                    params![
                        run_id,
                        project_id,
                        template.id.as_str(),
                        template.version,
                        package.digest,
                        settings.model,
                        endpoint_origin,
                        context_tokens,
                        max_output_tokens,
                        timeout_seconds,
                        now,
                    ],
                )?;
                Ok(())
            })?;
        }
        session.record_audit(
            "local_assistant.run_started",
            Some("intelligence_run"),
            Some(&run_id),
            serde_json::json!({
                "templateId": template.id.as_str(),
                "templateVersion": template.version,
                "scopeDigest": package.digest,
                "model": settings.model,
                "endpointOrigin": endpoint_origin,
                "contextTokens": context_tokens,
                "maxOutputTokens": max_output_tokens,
                "timeoutSeconds": timeout_seconds,
            }),
        )?;

        let started = LocalAssistantStarted {
            run_id,
            template_id: template.id,
            template_version: template.version,
            scope_digest: package.digest.clone(),
            model: settings.model.clone(),
            endpoint_origin: endpoint_origin.clone(),
            estimated_tokens: context_tokens,
            max_output_tokens,
        };
        let chat_request = LocalChatRequest {
            endpoint: settings.endpoint,
            model: settings.model,
            timeout_seconds,
            max_output_tokens,
            system: prompt.system,
            user: prompt.user,
        };
        Ok(PreparedLocalRun {
            started,
            chat_request,
            project_id,
            citation_catalog: prompt.catalog,
        })
    }
}

impl ProjectSession {
    pub fn project_local_assistant_permission(
        &self,
    ) -> CoreResult<ProjectLocalAssistantPermission> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT allow_local_assistant, updated_at
                     FROM project_assistant_settings WHERE project_id = ?1;",
                    params![project_id],
                    |row| Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?)),
                )
                .optional()?;
            Ok(match row {
                Some((allowed, updated_at)) => ProjectLocalAssistantPermission {
                    allowed: allowed != 0,
                    updated_at: Some(updated_at),
                },
                None => ProjectLocalAssistantPermission {
                    allowed: false,
                    updated_at: None,
                },
            })
        })
    }

    pub fn set_project_local_assistant_permission(
        &self,
        allowed: bool,
    ) -> CoreResult<ProjectLocalAssistantPermission> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            connection.execute(
                "INSERT INTO project_assistant_settings
                    (project_id, allow_local_assistant, updated_at)
                 VALUES (?1, ?2, ?3)
                 ON CONFLICT(project_id) DO UPDATE SET
                    allow_local_assistant = excluded.allow_local_assistant,
                    updated_at = excluded.updated_at;",
                params![project_id, if allowed { 1 } else { 0 }, now],
            )?;
            Ok(())
        })?;
        self.record_audit(
            "local_assistant.permission_updated",
            Some("project_assistant_settings"),
            Some(&project_id),
            serde_json::json!({ "allowed": allowed }),
        )?;
        Ok(ProjectLocalAssistantPermission {
            allowed,
            updated_at: Some(now),
        })
    }

    pub fn finish_local_assistant_run(
        &self,
        run_id: &str,
        outcome: LocalRunFinish,
    ) -> CoreResult<LocalAssistantRunEvent> {
        self.finish_local_assistant_run_with_catalog(run_id, outcome, None)
    }

    pub fn finish_local_assistant_run_with_catalog(
        &self,
        run_id: &str,
        outcome: LocalRunFinish,
        catalog: Option<&CitationCatalog>,
    ) -> CoreResult<LocalAssistantRunEvent> {
        let project_id = self.manifest.project_id.to_string();
        let run_template: Option<(String, u32)> = self.database.with_reader(|connection| {
            Ok(connection
                .query_row(
                    "SELECT template_id, template_version FROM intelligence_runs
                     WHERE id = ?1 AND project_id = ?2 AND status = 'running';",
                    params![run_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?)
        })?;
        let Some((template_id, template_version)) = run_template else {
            return Err(CoreError::Validation(
                "That local draft is no longer running in this project.".to_string(),
            ));
        };
        let now = now_rfc3339();
        match outcome {
            LocalRunFinish::Completed(content) => {
                if content.trim().is_empty() {
                    return self.finish_local_assistant_run(
                        run_id,
                        LocalRunFinish::Failed {
                            code: "invalid_response".to_string(),
                            message: "The local model returned no text. Check that the model name is correct."
                                .to_string(),
                        },
                    );
                }
                let suggestion_id = Uuid::now_v7().to_string();
                let template_id_enum = template_id_from_db(&template_id);
                let notes = catalog
                    .map(|catalog| extract_notes(&content, template_id_enum, catalog))
                    .unwrap_or_default();
                let template_version = template_version.max(1);
                self.database.with_writer(|connection| {
                    connection.execute(
                        "UPDATE intelligence_runs
                         SET status = 'completed', completed_at = ?3
                         WHERE id = ?1 AND project_id = ?2 AND status = 'running';",
                        params![run_id, project_id, now],
                    )?;
                    connection.execute(
                        "INSERT INTO intelligence_suggestions
                            (id, project_id, run_id, template_id, content, status, created_at)
                         VALUES (?1, ?2, ?3, ?4, ?5, 'ready', ?6);",
                        params![suggestion_id, project_id, run_id, template_id, content, now],
                    )?;
                    insert_advisory_notes(
                        connection,
                        &project_id,
                        run_id,
                        &suggestion_id,
                        template_id_enum,
                        template_version,
                        &now,
                        &notes,
                    )?;
                    Ok(())
                })?;
                self.record_audit(
                    "local_assistant.run_finished",
                    Some("intelligence_run"),
                    Some(run_id),
                    serde_json::json!({
                        "status": "completed",
                        "templateId": template_id,
                    }),
                )?;
                let suggestion = self.get_local_assistant_suggestion(&suggestion_id)?;
                Ok(LocalAssistantRunEvent {
                    run_id: run_id.to_string(),
                    status: LocalAssistantRunStatus::Completed,
                    suggestion: Some(suggestion),
                    error_code: None,
                    error_message: None,
                })
            }
            LocalRunFinish::Cancelled => {
                self.database.with_writer(|connection| {
                    connection.execute(
                        "UPDATE intelligence_runs
                         SET status = 'cancelled', completed_at = ?3
                         WHERE id = ?1 AND project_id = ?2 AND status = 'running';",
                        params![run_id, project_id, now],
                    )?;
                    Ok(())
                })?;
                self.record_audit(
                    "local_assistant.run_finished",
                    Some("intelligence_run"),
                    Some(run_id),
                    serde_json::json!({
                        "status": "cancelled",
                        "templateId": template_id,
                    }),
                )?;
                Ok(LocalAssistantRunEvent {
                    run_id: run_id.to_string(),
                    status: LocalAssistantRunStatus::Cancelled,
                    suggestion: None,
                    error_code: None,
                    error_message: None,
                })
            }
            LocalRunFinish::Failed { code, message } => {
                let code = code.chars().take(64).collect::<String>();
                let message = message.chars().take(400).collect::<String>();
                self.database.with_writer(|connection| {
                    connection.execute(
                        "UPDATE intelligence_runs
                         SET status = 'failed', completed_at = ?3, error_code = ?4,
                             error_message = ?5
                         WHERE id = ?1 AND project_id = ?2 AND status = 'running';",
                        params![run_id, project_id, now, code, message],
                    )?;
                    Ok(())
                })?;
                self.record_audit(
                    "local_assistant.run_finished",
                    Some("intelligence_run"),
                    Some(run_id),
                    serde_json::json!({
                        "status": "failed",
                        "templateId": template_id,
                        "errorCode": code,
                    }),
                )?;
                Ok(LocalAssistantRunEvent {
                    run_id: run_id.to_string(),
                    status: LocalAssistantRunStatus::Failed,
                    suggestion: None,
                    error_code: Some(code),
                    error_message: Some(message),
                })
            }
        }
    }

    pub fn list_local_assistant_runs(&self) -> CoreResult<LocalAssistantRunList> {
        let project_id = self.manifest.project_id.to_string();
        let runs = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(&format!(
                "SELECT {RUN_COLUMNS} FROM intelligence_runs
                 WHERE project_id = ?1
                 ORDER BY created_at DESC, rowid DESC LIMIT ?2;"
            ))?;
            let rows = statement
                .query_map(params![project_id, LIST_LIMIT], run_from_row)?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        Ok(LocalAssistantRunList { runs })
    }

    pub fn list_local_assistant_suggestions(&self) -> CoreResult<LocalAssistantSuggestionList> {
        let project_id = self.manifest.project_id.to_string();
        let suggestions = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(&format!(
                "SELECT {SUGGESTION_COLUMNS} FROM intelligence_suggestions
                 WHERE project_id = ?1
                 ORDER BY created_at DESC, rowid DESC LIMIT ?2;"
            ))?;
            let rows = statement
                .query_map(params![project_id, LIST_LIMIT], suggestion_from_row)?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        Ok(LocalAssistantSuggestionList { suggestions })
    }

    fn get_local_assistant_suggestion(
        &self,
        suggestion_id: &str,
    ) -> CoreResult<LocalAssistantSuggestion> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            connection
                .query_row(
                    &format!(
                        "SELECT {SUGGESTION_COLUMNS} FROM intelligence_suggestions
                         WHERE id = ?1 AND project_id = ?2;"
                    ),
                    params![suggestion_id, project_id],
                    suggestion_from_row,
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That draft is not available in this project.".to_string(),
                    )
                })
        })
    }

    pub fn dismiss_local_assistant_suggestion(
        &self,
        suggestion_id: &str,
    ) -> CoreResult<LocalAssistantSuggestion> {
        let project_id = self.manifest.project_id.to_string();
        let existing = self.get_local_assistant_suggestion(suggestion_id)?;
        if existing.status == LocalAssistantSuggestionStatus::Dismissed {
            return Ok(existing);
        }
        let now = now_rfc3339();
        let dismissed_notes = self.database.with_writer(|connection| {
            connection.execute(
                "UPDATE intelligence_suggestions
                 SET status = 'dismissed', dismissed_at = ?3
                 WHERE id = ?1 AND project_id = ?2;",
                params![suggestion_id, project_id, now],
            )?;
            let count = connection.execute(
                "UPDATE advisory_notes
                 SET status = 'dismissed', updated_at = ?3, decided_at = ?3
                 WHERE suggestion_id = ?1 AND project_id = ?2 AND status = 'open';",
                params![suggestion_id, project_id, now],
            )?;
            Ok(count)
        })?;
        self.record_audit(
            "local_assistant.suggestion_dismissed",
            Some("intelligence_suggestion"),
            Some(suggestion_id),
            serde_json::json!({ "runId": existing.run_id, "dismissedNotes": dismissed_notes }),
        )?;
        self.get_local_assistant_suggestion(suggestion_id)
    }

    pub(crate) fn recover_interrupted_local_runs(&self) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let updated = self.database.with_writer(|connection| {
            let count = connection.execute(
                "UPDATE intelligence_runs
                 SET status = 'failed', completed_at = ?2, error_code = 'interrupted',
                     error_message = 'The project closed before this local draft finished.'
                 WHERE project_id = ?1 AND status = 'running';",
                params![project_id, now],
            )?;
            Ok(count)
        })?;
        if updated > 0 {
            tracing::info!(updated, "recovered interrupted local assistant runs");
        }
        Ok(())
    }
}

#[cfg(test)]
#[path = "local_assistant_tests.rs"]
mod tests;

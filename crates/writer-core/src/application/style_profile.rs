//! Project-scoped author style profile.

use rusqlite::{OptionalExtension, params};

use crate::application::project_service::ProjectSession;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::project::now_rfc3339;
use crate::domain::style_profile::{
    NarrativeDistance, NarrativeTense, PointOfView, validate_audience, validate_free_text,
    validate_genres,
};
use crate::dto::{ProjectStyleProfile, UpdateProjectStyleProfileInput};

const AUDIT_FIELDS: [&str; 9] = [
    "audience",
    "genres",
    "pointOfView",
    "tense",
    "narrativeDistance",
    "voiceNotes",
    "stylePreferences",
    "avoidList",
    "contentBoundaries",
];

impl ProjectSession {
    pub fn get_project_style_profile(&self) -> CoreResult<Option<ProjectStyleProfile>> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT project_id, audience, genres_json, point_of_view, tense,
                                narrative_distance, voice_notes, style_preferences, avoid_list,
                                content_boundaries, created_at, updated_at
                         FROM project_style_profiles
                         WHERE project_id = ?1;",
                    params![project_id],
                    |row| {
                        let genres_json: String = row.get(2)?;
                        Ok(ProjectStyleProfile {
                            project_id: row.get(0)?,
                            audience: row.get(1)?,
                            genres: serde_json::from_str(&genres_json).map_err(|_| {
                                rusqlite::Error::InvalidColumnType(
                                    2,
                                    "genres_json".to_string(),
                                    rusqlite::types::Type::Text,
                                )
                            })?,
                            point_of_view: PointOfView::parse(&row.get::<_, String>(3)?).map_err(
                                |_| {
                                    rusqlite::Error::InvalidColumnType(
                                        3,
                                        "point_of_view".to_string(),
                                        rusqlite::types::Type::Text,
                                    )
                                },
                            )?,
                            tense: NarrativeTense::parse(&row.get::<_, String>(4)?).map_err(
                                |_| {
                                    rusqlite::Error::InvalidColumnType(
                                        4,
                                        "tense".to_string(),
                                        rusqlite::types::Type::Text,
                                    )
                                },
                            )?,
                            narrative_distance: NarrativeDistance::parse(&row.get::<_, String>(5)?)
                                .map_err(|_| {
                                    rusqlite::Error::InvalidColumnType(
                                        5,
                                        "narrative_distance".to_string(),
                                        rusqlite::types::Type::Text,
                                    )
                                })?,
                            voice_notes: row.get(6)?,
                            style_preferences: row.get(7)?,
                            avoid_list: row.get(8)?,
                            content_boundaries: row.get(9)?,
                            created_at: row.get(10)?,
                            updated_at: row.get(11)?,
                        })
                    },
                )
                .optional()
                .map_err(CoreError::from)
        })
    }

    pub fn update_project_style_profile(
        &self,
        input: UpdateProjectStyleProfileInput,
    ) -> CoreResult<ProjectStyleProfile> {
        let project_id = self.manifest.project_id.to_string();
        let audience = validate_audience(&input.audience)?;
        let genres = validate_genres(&input.genres)?;
        let genres_json = serde_json::to_string(&genres)?;
        let voice_notes = validate_free_text(&input.voice_notes, "Voice notes")?;
        let style_preferences = validate_free_text(&input.style_preferences, "Style preferences")?;
        let avoid_list = validate_free_text(&input.avoid_list, "Avoid list")?;
        let content_boundaries =
            validate_free_text(&input.content_boundaries, "Content boundaries")?;
        let now = now_rfc3339();

        self.database.with_writer(|connection| {
            connection.execute(
                "INSERT INTO project_style_profiles
                    (project_id, audience, genres_json, point_of_view, tense,
                     narrative_distance, voice_notes, style_preferences, avoid_list,
                     content_boundaries, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?11)
                 ON CONFLICT(project_id) DO UPDATE SET
                    audience = excluded.audience,
                    genres_json = excluded.genres_json,
                    point_of_view = excluded.point_of_view,
                    tense = excluded.tense,
                    narrative_distance = excluded.narrative_distance,
                    voice_notes = excluded.voice_notes,
                    style_preferences = excluded.style_preferences,
                    avoid_list = excluded.avoid_list,
                    content_boundaries = excluded.content_boundaries,
                    updated_at = excluded.updated_at;",
                params![
                    project_id,
                    audience,
                    genres_json,
                    input.point_of_view.as_str(),
                    input.tense.as_str(),
                    input.narrative_distance.as_str(),
                    voice_notes,
                    style_preferences,
                    avoid_list,
                    content_boundaries,
                    now
                ],
            )?;
            Ok(())
        })?;

        self.record_audit(
            "project.style_profile.updated",
            Some("project"),
            Some(&project_id),
            serde_json::json!({ "fields": AUDIT_FIELDS }),
        )?;

        self.get_project_style_profile()?.ok_or_else(|| {
            CoreError::Internal("the project style profile was not saved".to_string())
        })
    }
}

#[cfg(test)]
mod tests;

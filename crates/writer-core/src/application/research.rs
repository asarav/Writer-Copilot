//! Author-entered research notes and sources with provenance and project links.
//!
//! The workspace is offline only. URLs are stored as citation text and are
//! never fetched. Audit payloads contain identifiers only, never note or source
//! bodies.

use std::collections::HashSet;

use rusqlite::{OptionalExtension, Row, Transaction, params};
use uuid::Uuid;

use crate::application::project_service::ProjectSession;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::{ResearchNoteId, ResearchSourceId};
use crate::domain::project::now_rfc3339;
use crate::domain::research::{
    MAX_RESEARCH_AUTHOR_CHARS, MAX_RESEARCH_DATE_LABEL_CHARS, MAX_RESEARCH_FINDING_CHARS,
    MAX_RESEARCH_INTENDED_USE_CHARS, MAX_RESEARCH_LINK_EXCERPT_CHARS,
    MAX_RESEARCH_LINK_LOCATOR_CHARS, MAX_RESEARCH_LOCATOR_CHARS, MAX_RESEARCH_PUBLISHER_CHARS,
    MAX_RESEARCH_QUALITY_NOTE_CHARS, MAX_RESEARCH_QUESTION_CHARS, MAX_RESEARCH_SUMMARY_CHARS,
    MAX_RESEARCH_TITLE_CHARS, MAX_RESEARCH_UNCERTAINTY_CHARS, MAX_RESEARCH_URL_CHARS,
    ResearchSourceType, ResearchTargetKind, validate_research_optional, validate_research_text,
};
use crate::domain::world_rules::WorldRuleCertainty;
use crate::dto::{
    ResearchNote, ResearchNoteLink, ResearchNoteSource, ResearchSource, SaveResearchNoteInput,
    SaveResearchSourceInput,
};

struct ResearchSourceRow {
    id: String,
    title: String,
    source_type: String,
    author: String,
    publisher: String,
    url: String,
    published_label: String,
    accessed_label: String,
    locator: String,
    summary: String,
    certainty: String,
    quality_note: String,
    archived_at: Option<String>,
    created_at: String,
    updated_at: String,
    linked_note_count: u32,
}

struct ResearchNoteRow {
    id: String,
    title: String,
    question: String,
    finding: String,
    intended_use: String,
    certainty: String,
    uncertainty: String,
    archived_at: Option<String>,
    created_at: String,
    updated_at: String,
}

const RESEARCH_SOURCE_SELECT: &str = "SELECT s.id, s.title, s.source_type, s.author, s.publisher,
            s.url, s.published_label, s.accessed_label, s.locator, s.summary, s.certainty,
            s.quality_note, s.archived_at, s.created_at, s.updated_at,
            (SELECT COUNT(*) FROM research_note_sources ns
             JOIN research_notes n ON n.id = ns.note_id AND n.project_id = ns.project_id
             WHERE ns.project_id = s.project_id AND ns.source_id = s.id
               AND n.archived_at IS NULL)
     FROM research_sources s";

const RESEARCH_NOTE_SELECT: &str = "SELECT n.id, n.title, n.question, n.finding, n.intended_use,
            n.certainty, n.uncertainty, n.archived_at, n.created_at, n.updated_at
     FROM research_notes n";

fn read_source_row(row: &Row<'_>) -> rusqlite::Result<ResearchSourceRow> {
    Ok(ResearchSourceRow {
        id: row.get(0)?,
        title: row.get(1)?,
        source_type: row.get(2)?,
        author: row.get(3)?,
        publisher: row.get(4)?,
        url: row.get(5)?,
        published_label: row.get(6)?,
        accessed_label: row.get(7)?,
        locator: row.get(8)?,
        summary: row.get(9)?,
        certainty: row.get(10)?,
        quality_note: row.get(11)?,
        archived_at: row.get(12)?,
        created_at: row.get(13)?,
        updated_at: row.get(14)?,
        linked_note_count: row.get::<_, i64>(15)?.max(0) as u32,
    })
}

fn read_note_row(row: &Row<'_>) -> rusqlite::Result<ResearchNoteRow> {
    Ok(ResearchNoteRow {
        id: row.get(0)?,
        title: row.get(1)?,
        question: row.get(2)?,
        finding: row.get(3)?,
        intended_use: row.get(4)?,
        certainty: row.get(5)?,
        uncertainty: row.get(6)?,
        archived_at: row.get(7)?,
        created_at: row.get(8)?,
        updated_at: row.get(9)?,
    })
}

fn existing_source_ids(
    transaction: &Transaction<'_>,
    project_id: &str,
    note_id: &str,
) -> CoreResult<HashSet<String>> {
    let mut statement = transaction.prepare(
        "SELECT source_id FROM research_note_sources
         WHERE project_id = ?1 AND note_id = ?2;",
    )?;
    let rows = statement
        .query_map(params![project_id, note_id], |row| row.get::<_, String>(0))?
        .collect::<Result<HashSet<_>, _>>()?;
    Ok(rows)
}

fn existing_link_keys(
    transaction: &Transaction<'_>,
    project_id: &str,
    note_id: &str,
) -> CoreResult<HashSet<(String, String)>> {
    let mut statement = transaction.prepare(
        "SELECT target_kind, target_id FROM research_note_links
         WHERE project_id = ?1 AND note_id = ?2;",
    )?;
    let rows = statement
        .query_map(params![project_id, note_id], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })?
        .collect::<Result<HashSet<_>, _>>()?;
    Ok(rows)
}

fn target_archived(
    transaction: &Transaction<'_>,
    project_id: &str,
    kind: ResearchTargetKind,
    target_id: &str,
) -> CoreResult<Option<bool>> {
    let sql = match kind {
        ResearchTargetKind::Document => {
            "SELECT status = 'archived' FROM documents WHERE id = ?1 AND project_id = ?2;"
        }
        ResearchTargetKind::Scene => {
            "SELECT archived_at IS NOT NULL FROM scenes WHERE id = ?1 AND project_id = ?2;"
        }
        ResearchTargetKind::Event => {
            "SELECT archived_at IS NOT NULL FROM events WHERE id = ?1 AND project_id = ?2;"
        }
        ResearchTargetKind::Entity => {
            "SELECT status = 'archived' OR archived_at IS NOT NULL
             FROM entities WHERE id = ?1 AND project_id = ?2;"
        }
    };
    let archived: Option<i64> = transaction
        .query_row(sql, params![target_id, project_id], |row| row.get(0))
        .optional()?;
    Ok(archived.map(|value| value != 0))
}

impl ProjectSession {
    pub fn list_research_sources(&self) -> CoreResult<Vec<ResearchSource>> {
        let project_id = self.manifest.project_id.to_string();
        let rows = self.database.with_reader(|connection| {
            let sql = format!(
                "{RESEARCH_SOURCE_SELECT}
                 WHERE s.project_id = ?1 AND s.archived_at IS NULL
                 ORDER BY s.title COLLATE NOCASE ASC, s.created_at ASC, s.id ASC;"
            );
            let mut statement = connection.prepare(&sql)?;
            let rows = statement
                .query_map(params![project_id], read_source_row)?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        rows.into_iter().map(Self::build_research_source).collect()
    }

    fn load_research_source(&self, source_id: &str) -> CoreResult<ResearchSource> {
        let project_id = self.manifest.project_id.to_string();
        let row = self.database.with_reader(|connection| {
            let sql = format!("{RESEARCH_SOURCE_SELECT} WHERE s.id = ?1 AND s.project_id = ?2;");
            let row = connection
                .query_row(&sql, params![source_id, project_id], read_source_row)
                .optional()?;
            Ok(row)
        })?;
        let Some(row) = row else {
            return Err(CoreError::Validation(
                "That research source no longer exists in this project.".to_string(),
            ));
        };
        Self::build_research_source(row)
    }

    fn build_research_source(row: ResearchSourceRow) -> CoreResult<ResearchSource> {
        Ok(ResearchSource {
            id: row.id,
            title: row.title,
            source_type: ResearchSourceType::parse(&row.source_type)?,
            author: row.author,
            publisher: row.publisher,
            url: row.url,
            published_label: row.published_label,
            accessed_label: row.accessed_label,
            locator: row.locator,
            summary: row.summary,
            certainty: WorldRuleCertainty::parse(&row.certainty)?,
            quality_note: row.quality_note,
            archived_at: row.archived_at,
            created_at: row.created_at,
            updated_at: row.updated_at,
            linked_note_count: row.linked_note_count,
        })
    }

    pub fn save_research_source(
        &self,
        input: SaveResearchSourceInput,
    ) -> CoreResult<ResearchSource> {
        let title = validate_research_text(&input.title, "source title", MAX_RESEARCH_TITLE_CHARS)?;
        let author =
            validate_research_optional(&input.author, "source author", MAX_RESEARCH_AUTHOR_CHARS)?;
        let publisher = validate_research_optional(
            &input.publisher,
            "source publisher",
            MAX_RESEARCH_PUBLISHER_CHARS,
        )?;
        let url = validate_research_optional(&input.url, "source URL", MAX_RESEARCH_URL_CHARS)?;
        let published_label = validate_research_optional(
            &input.published_label,
            "published date",
            MAX_RESEARCH_DATE_LABEL_CHARS,
        )?;
        let accessed_label = validate_research_optional(
            &input.accessed_label,
            "accessed date",
            MAX_RESEARCH_DATE_LABEL_CHARS,
        )?;
        let locator = validate_research_optional(
            &input.locator,
            "source locator",
            MAX_RESEARCH_LOCATOR_CHARS,
        )?;
        let summary = validate_research_optional(
            &input.summary,
            "source summary",
            MAX_RESEARCH_SUMMARY_CHARS,
        )?;
        let quality_note = validate_research_optional(
            &input.quality_note,
            "source quality note",
            MAX_RESEARCH_QUALITY_NOTE_CHARS,
        )?;
        let source_id = input
            .source_id
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_string);
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let new_id = ResearchSourceId::new().to_string();
        let (source_id, created) = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let (source_id, created) = if let Some(source_id) = source_id {
                let archived: Option<Option<String>> = transaction
                    .query_row(
                        "SELECT archived_at FROM research_sources
                         WHERE id = ?1 AND project_id = ?2;",
                        params![source_id, project_id],
                        |row| row.get(0),
                    )
                    .optional()?;
                let Some(archived_at) = archived else {
                    return Err(CoreError::Validation(
                        "That research source no longer exists in this project.".to_string(),
                    ));
                };
                if archived_at.is_some() {
                    return Err(CoreError::Validation(
                        "An archived research source cannot be changed.".to_string(),
                    ));
                }
                transaction.execute(
                    "UPDATE research_sources
                     SET title = ?1, source_type = ?2, author = ?3, publisher = ?4, url = ?5,
                         published_label = ?6, accessed_label = ?7, locator = ?8, summary = ?9,
                         certainty = ?10, quality_note = ?11, updated_at = ?12
                     WHERE id = ?13 AND project_id = ?14;",
                    params![
                        title,
                        input.source_type.as_str(),
                        author,
                        publisher,
                        url,
                        published_label,
                        accessed_label,
                        locator,
                        summary,
                        input.certainty.as_str(),
                        quality_note,
                        now,
                        source_id,
                        project_id
                    ],
                )?;
                (source_id, false)
            } else {
                transaction.execute(
                    "INSERT INTO research_sources
                        (id, project_id, title, source_type, author, publisher, url,
                         published_label, accessed_label, locator, summary, certainty,
                         quality_note, archived_at, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, NULL, ?14, ?14);",
                    params![
                        new_id,
                        project_id,
                        title,
                        input.source_type.as_str(),
                        author,
                        publisher,
                        url,
                        published_label,
                        accessed_label,
                        locator,
                        summary,
                        input.certainty.as_str(),
                        quality_note,
                        now
                    ],
                )?;
                (new_id, true)
            };
            transaction.commit()?;
            Ok((source_id, created))
        })?;
        let _ = self.record_audit(
            if created {
                "research_source.created"
            } else {
                "research_source.updated"
            },
            Some("research_source"),
            Some(&source_id),
            serde_json::json!({}),
        );
        self.load_research_source(&source_id)
    }

    pub fn archive_research_source(&self, source_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let archived: Option<Option<String>> = transaction
                .query_row(
                    "SELECT archived_at FROM research_sources
                     WHERE id = ?1 AND project_id = ?2;",
                    params![source_id, project_id],
                    |row| row.get(0),
                )
                .optional()?;
            let Some(archived_at) = archived else {
                return Err(CoreError::Validation(
                    "That research source no longer exists in this project.".to_string(),
                ));
            };
            if archived_at.is_some() {
                return Err(CoreError::Validation(
                    "That research source is already archived.".to_string(),
                ));
            }
            transaction.execute(
                "UPDATE research_sources
                 SET archived_at = ?1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3;",
                params![now, source_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "research_source.archived",
            Some("research_source"),
            Some(source_id),
            serde_json::json!({}),
        );
        Ok(())
    }

    pub fn list_research_notes(&self) -> CoreResult<Vec<ResearchNote>> {
        let project_id = self.manifest.project_id.to_string();
        let rows = self.database.with_reader(|connection| {
            let sql = format!(
                "{RESEARCH_NOTE_SELECT}
                 WHERE n.project_id = ?1 AND n.archived_at IS NULL
                 ORDER BY n.updated_at DESC, n.title COLLATE NOCASE ASC, n.id ASC;"
            );
            let mut statement = connection.prepare(&sql)?;
            let rows = statement
                .query_map(params![project_id], read_note_row)?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        rows.into_iter()
            .map(|row| self.build_research_note(row))
            .collect()
    }

    fn load_research_note(&self, note_id: &str) -> CoreResult<ResearchNote> {
        let project_id = self.manifest.project_id.to_string();
        let row = self.database.with_reader(|connection| {
            let sql = format!("{RESEARCH_NOTE_SELECT} WHERE n.id = ?1 AND n.project_id = ?2;");
            let row = connection
                .query_row(&sql, params![note_id, project_id], read_note_row)
                .optional()?;
            Ok(row)
        })?;
        let Some(row) = row else {
            return Err(CoreError::Validation(
                "That research note no longer exists in this project.".to_string(),
            ));
        };
        self.build_research_note(row)
    }

    fn build_research_note(&self, row: ResearchNoteRow) -> CoreResult<ResearchNote> {
        let project_id = self.manifest.project_id.to_string();
        let sources = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT s.id, s.title, s.source_type, s.author, s.publisher, s.url,
                        s.published_label, s.accessed_label, s.locator, s.summary, s.certainty,
                        s.quality_note, s.archived_at IS NOT NULL, ns.locator, ns.excerpt
                 FROM research_note_sources ns
                 JOIN research_sources s ON s.id = ns.source_id AND s.project_id = ns.project_id
                 WHERE ns.project_id = ?1 AND ns.note_id = ?2
                 ORDER BY s.title COLLATE NOCASE ASC, s.id ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id, row.id], |source_row| {
                    Ok(ResearchNoteSource {
                        source_id: source_row.get(0)?,
                        title: source_row.get(1)?,
                        source_type: ResearchSourceType::parse(&source_row.get::<_, String>(2)?)
                            .map_err(|_| {
                                rusqlite::Error::InvalidColumnType(
                                    2,
                                    "source_type".to_string(),
                                    rusqlite::types::Type::Text,
                                )
                            })?,
                        author: source_row.get(3)?,
                        publisher: source_row.get(4)?,
                        url: source_row.get(5)?,
                        published_label: source_row.get(6)?,
                        accessed_label: source_row.get(7)?,
                        locator: source_row.get(8)?,
                        summary: source_row.get(9)?,
                        certainty: WorldRuleCertainty::parse(&source_row.get::<_, String>(10)?)
                            .map_err(|_| {
                                rusqlite::Error::InvalidColumnType(
                                    10,
                                    "certainty".to_string(),
                                    rusqlite::types::Type::Text,
                                )
                            })?,
                        quality_note: source_row.get(11)?,
                        archived: source_row.get::<_, i64>(12)? != 0,
                        link_locator: source_row.get(13)?,
                        excerpt: source_row.get(14)?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        let links = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT l.target_kind, l.target_id,
                        CASE l.target_kind
                          WHEN 'document' THEN COALESCE((SELECT title FROM documents
                            WHERE id = l.target_id AND project_id = l.project_id), '')
                          WHEN 'scene' THEN COALESCE((SELECT title FROM scenes
                            WHERE id = l.target_id AND project_id = l.project_id), '')
                          WHEN 'event' THEN COALESCE((SELECT title FROM events
                            WHERE id = l.target_id AND project_id = l.project_id), '')
                          ELSE COALESCE((SELECT name FROM entities
                            WHERE id = l.target_id AND project_id = l.project_id), '')
                        END,
                        CASE l.target_kind
                          WHEN 'document' THEN COALESCE((SELECT status = 'archived' FROM documents
                            WHERE id = l.target_id AND project_id = l.project_id), 0)
                          WHEN 'scene' THEN COALESCE((SELECT archived_at IS NOT NULL FROM scenes
                            WHERE id = l.target_id AND project_id = l.project_id), 0)
                          WHEN 'event' THEN COALESCE((SELECT archived_at IS NOT NULL FROM events
                            WHERE id = l.target_id AND project_id = l.project_id), 0)
                          ELSE COALESCE((SELECT status = 'archived' OR archived_at IS NOT NULL
                            FROM entities WHERE id = l.target_id AND project_id = l.project_id), 0)
                        END
                 FROM research_note_links l
                 WHERE l.project_id = ?1 AND l.note_id = ?2
                 ORDER BY l.target_kind ASC, 3 COLLATE NOCASE ASC, l.target_id ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id, row.id], |link_row| {
                    Ok(ResearchNoteLink {
                        kind: ResearchTargetKind::parse(&link_row.get::<_, String>(0)?).map_err(
                            |_| {
                                rusqlite::Error::InvalidColumnType(
                                    0,
                                    "target_kind".to_string(),
                                    rusqlite::types::Type::Text,
                                )
                            },
                        )?,
                        id: link_row.get(1)?,
                        title: link_row.get(2)?,
                        archived: link_row.get::<_, i64>(3)? != 0,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        Ok(ResearchNote {
            id: row.id,
            title: row.title,
            question: row.question,
            finding: row.finding,
            intended_use: row.intended_use,
            certainty: WorldRuleCertainty::parse(&row.certainty)?,
            uncertainty: row.uncertainty,
            archived_at: row.archived_at,
            created_at: row.created_at,
            updated_at: row.updated_at,
            sources,
            links,
        })
    }

    pub fn save_research_note(&self, input: SaveResearchNoteInput) -> CoreResult<ResearchNote> {
        let title = validate_research_text(
            &input.title,
            "research note title",
            MAX_RESEARCH_TITLE_CHARS,
        )?;
        let question = validate_research_optional(
            &input.question,
            "research question",
            MAX_RESEARCH_QUESTION_CHARS,
        )?;
        let finding = validate_research_text(
            &input.finding,
            "research finding",
            MAX_RESEARCH_FINDING_CHARS,
        )?;
        let intended_use = validate_research_optional(
            &input.intended_use,
            "intended use",
            MAX_RESEARCH_INTENDED_USE_CHARS,
        )?;
        let uncertainty = validate_research_optional(
            &input.uncertainty,
            "research uncertainty",
            MAX_RESEARCH_UNCERTAINTY_CHARS,
        )?;
        let mut source_links = Vec::with_capacity(input.sources.len());
        let mut seen_sources = HashSet::new();
        for source in &input.sources {
            let source_id = source.source_id.trim().to_string();
            if source_id.is_empty() {
                return Err(CoreError::Validation(
                    "Choose a source before saving.".to_string(),
                ));
            }
            if !seen_sources.insert(source_id.clone()) {
                return Err(CoreError::Validation(
                    "Each source can be linked only once.".to_string(),
                ));
            }
            let locator = validate_research_optional(
                &source.locator,
                "source link locator",
                MAX_RESEARCH_LINK_LOCATOR_CHARS,
            )?;
            let excerpt = validate_research_optional(
                &source.excerpt,
                "source link excerpt",
                MAX_RESEARCH_LINK_EXCERPT_CHARS,
            )?;
            source_links.push((source_id, locator, excerpt));
        }
        let mut target_links = Vec::with_capacity(input.links.len());
        let mut seen_targets = HashSet::new();
        for link in &input.links {
            let target_id = link.id.trim().to_string();
            if target_id.is_empty() {
                return Err(CoreError::Validation(
                    "Choose a record before saving.".to_string(),
                ));
            }
            if !seen_targets.insert((link.kind.as_str(), target_id.clone())) {
                return Err(CoreError::Validation(
                    "Each record can be linked only once.".to_string(),
                ));
            }
            target_links.push((link.kind, target_id));
        }
        let note_id = input
            .note_id
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_string);
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let new_id = ResearchNoteId::new().to_string();
        let (note_id, created) = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let (existing_sources, existing_links) = if let Some(note_id) = note_id.as_deref() {
                let archived: Option<Option<String>> = transaction
                    .query_row(
                        "SELECT archived_at FROM research_notes
                         WHERE id = ?1 AND project_id = ?2;",
                        params![note_id, project_id],
                        |row| row.get(0),
                    )
                    .optional()?;
                let Some(archived_at) = archived else {
                    return Err(CoreError::Validation(
                        "That research note no longer exists in this project.".to_string(),
                    ));
                };
                if archived_at.is_some() {
                    return Err(CoreError::Validation(
                        "An archived research note cannot be changed.".to_string(),
                    ));
                }
                (
                    existing_source_ids(&transaction, &project_id, note_id)?,
                    existing_link_keys(&transaction, &project_id, note_id)?,
                )
            } else {
                (HashSet::new(), HashSet::new())
            };
            for (source_id, _, _) in &source_links {
                let archived: Option<Option<String>> = transaction
                    .query_row(
                        "SELECT archived_at FROM research_sources
                         WHERE id = ?1 AND project_id = ?2;",
                        params![source_id, project_id],
                        |row| row.get(0),
                    )
                    .optional()?;
                let Some(archived_at) = archived else {
                    return Err(CoreError::Validation(
                        "Choose a source from this project.".to_string(),
                    ));
                };
                if archived_at.is_some() && !existing_sources.contains(source_id) {
                    return Err(CoreError::Validation(
                        "Choose an active source.".to_string(),
                    ));
                }
            }
            for (kind, target_id) in &target_links {
                let label = match kind {
                    ResearchTargetKind::Document => "chapter",
                    ResearchTargetKind::Scene => "scene",
                    ResearchTargetKind::Event => "event",
                    ResearchTargetKind::Entity => "entity",
                };
                let Some(archived) = target_archived(&transaction, &project_id, *kind, target_id)?
                else {
                    return Err(CoreError::Validation(format!(
                        "Choose a {label} from this project."
                    )));
                };
                let key = (kind.as_str().to_string(), target_id.clone());
                if archived && !existing_links.contains(&key) {
                    return Err(CoreError::Validation(format!("Choose an active {label}.")));
                }
            }
            let (note_id, created) = if let Some(note_id) = note_id {
                transaction.execute(
                    "UPDATE research_notes
                     SET title = ?1, question = ?2, finding = ?3, intended_use = ?4,
                         certainty = ?5, uncertainty = ?6, updated_at = ?7
                     WHERE id = ?8 AND project_id = ?9;",
                    params![
                        title,
                        question,
                        finding,
                        intended_use,
                        input.certainty.as_str(),
                        uncertainty,
                        now,
                        note_id,
                        project_id
                    ],
                )?;
                (note_id, false)
            } else {
                transaction.execute(
                    "INSERT INTO research_notes
                        (id, project_id, title, question, finding, intended_use, certainty,
                         uncertainty, archived_at, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, NULL, ?9, ?9);",
                    params![
                        new_id,
                        project_id,
                        title,
                        question,
                        finding,
                        intended_use,
                        input.certainty.as_str(),
                        uncertainty,
                        now
                    ],
                )?;
                (new_id, true)
            };
            transaction.execute(
                "DELETE FROM research_note_sources WHERE note_id = ?1 AND project_id = ?2;",
                params![note_id, project_id],
            )?;
            transaction.execute(
                "DELETE FROM research_note_links WHERE note_id = ?1 AND project_id = ?2;",
                params![note_id, project_id],
            )?;
            for (source_id, locator, excerpt) in &source_links {
                transaction.execute(
                    "INSERT INTO research_note_sources
                        (project_id, note_id, source_id, locator, excerpt, created_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6);",
                    params![project_id, note_id, source_id, locator, excerpt, now],
                )?;
            }
            for (kind, target_id) in &target_links {
                transaction.execute(
                    "INSERT INTO research_note_links
                        (id, project_id, note_id, target_kind, target_id, created_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6);",
                    params![
                        Uuid::now_v7().to_string(),
                        project_id,
                        note_id,
                        kind.as_str(),
                        target_id,
                        now
                    ],
                )?;
            }
            transaction.commit()?;
            Ok((note_id, created))
        })?;
        let _ = self.record_audit(
            if created {
                "research_note.created"
            } else {
                "research_note.updated"
            },
            Some("research_note"),
            Some(&note_id),
            serde_json::json!({}),
        );
        self.load_research_note(&note_id)
    }

    pub fn archive_research_note(&self, note_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let archived: Option<Option<String>> = transaction
                .query_row(
                    "SELECT archived_at FROM research_notes
                     WHERE id = ?1 AND project_id = ?2;",
                    params![note_id, project_id],
                    |row| row.get(0),
                )
                .optional()?;
            let Some(archived_at) = archived else {
                return Err(CoreError::Validation(
                    "That research note no longer exists in this project.".to_string(),
                ));
            };
            if archived_at.is_some() {
                return Err(CoreError::Validation(
                    "That research note is already archived.".to_string(),
                ));
            }
            transaction.execute(
                "UPDATE research_notes
                 SET archived_at = ?1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3;",
                params![now, note_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "research_note.archived",
            Some("research_note"),
            Some(note_id),
            serde_json::json!({}),
        );
        Ok(())
    }
}

#[cfg(test)]
mod tests;

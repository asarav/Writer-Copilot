//! Read-only global record search. Matches stored record titles and summary
//! fields only, never manuscript bodies.

use rusqlite::Connection;

use crate::application::project_service::ProjectSession;
use crate::domain::error::CoreResult;
use crate::dto::{RecordSearchKind, RecordSearchResult, SearchRecordsInput, SearchRecordsResult};

const DEFAULT_LIMIT: u32 = 30;
const MAX_LIMIT: u32 = 50;

struct Hit {
    id: String,
    title: String,
    summary: String,
    field: &'static str,
}

impl ProjectSession {
    pub fn search_records(&self, input: SearchRecordsInput) -> CoreResult<SearchRecordsResult> {
        let query = input.query.trim().to_lowercase();
        let limit = input.limit.unwrap_or(DEFAULT_LIMIT).clamp(1, MAX_LIMIT);
        if query.is_empty() {
            return Ok(SearchRecordsResult {
                items: Vec::new(),
                total: 0,
                limit,
            });
        }
        let project_id = self.manifest.project_id.to_string();
        let mut results: Vec<(u8, u8, u8, RecordSearchResult)> = Vec::new();
        self.database.with_reader(|connection| {
            let mut collect = |kind: RecordSearchKind, hits: Vec<Hit>| {
                for hit in hits {
                    let lower_title = hit.title.to_lowercase();
                    let lower_summary = hit.summary.to_lowercase();
                    let (field_rank, match_rank, matched_field) =
                        if !lower_title.is_empty() && lower_title == query {
                            (0u8, 0u8, "title")
                        } else if !lower_title.is_empty() && lower_title.starts_with(&query) {
                            (0u8, 1u8, "title")
                        } else if !lower_title.is_empty() && lower_title.contains(&query) {
                            (0u8, 2u8, "title")
                        } else if lower_summary.starts_with(&query) {
                            (1u8, 1u8, hit.field)
                        } else {
                            (1u8, 2u8, hit.field)
                        };
                    results.push((
                        field_rank,
                        match_rank,
                        kind.order(),
                        RecordSearchResult {
                            id: hit.id,
                            kind,
                            kind_label: kind.label().to_string(),
                            title: hit.title,
                            summary: truncate(&hit.summary, 200),
                            surface: kind.surface().to_string(),
                            matched_field: matched_field.to_string(),
                        },
                    ));
                }
            };
            let pid = project_id.as_str();
            let q = query.as_str();
            collect(RecordSearchKind::Entity, table(connection, pid, q, "entities", "name", "description", "description", true)?);
            collect(RecordSearchKind::WorldProfile, joined_profile(connection, pid, q, "world_profiles", "summary", true)?);
            collect(RecordSearchKind::Fact, table(connection, pid, q, "narrative_facts", "predicate", "object_value", "value_type", false)?);
            collect(RecordSearchKind::Relationship, table(connection, pid, q, "relationships", "label", "relation_kind", "label", true)?);
            collect(RecordSearchKind::Scene, table(connection, pid, q, "scenes", "title", "summary", "summary", true)?);
            collect(RecordSearchKind::Event, table(connection, pid, q, "events", "title", "summary", "summary", true)?);
            collect(RecordSearchKind::Frame, table(connection, pid, q, "narrative_frames", "label", "description", "description", true)?);
            collect(RecordSearchKind::Timeline, table(connection, pid, q, "narrative_timelines", "label", "description", "description", true)?);
            collect(RecordSearchKind::CharacterProfile, joined_profile(connection, pid, q, "character_profiles", "summary", false)?);
            collect(RecordSearchKind::CharacterKnowledge, table(connection, pid, q, "character_knowledge", "claim", "review_note", "claim", true)?);
            collect(RecordSearchKind::ReaderReveal, table(connection, pid, q, "reader_reveals", "claim", "excerpt", "excerpt", true)?);
            collect(RecordSearchKind::WorldTransition, table(connection, pid, q, "world_transitions", "prior_state", "new_state", "new_state", true)?);
            collect(RecordSearchKind::WorldRule, table(connection, pid, q, "world_rules", "title", "statement", "statement", true)?);
            collect(RecordSearchKind::MeaningRecord, table(connection, pid, q, "meaning_records", "title", "statement", "statement", true)?);
            collect(RecordSearchKind::VisualAsset, table(connection, pid, q, "visual_assets", "title", "description", "alt_text", false)?);
            collect(RecordSearchKind::VisualBoard, table(connection, pid, q, "visual_boards", "title", "description", "description", false)?);
            let mut statement = connection.prepare(
                "SELECT p.entity_id, e.name, COALESCE(p.region_label, '')
                 FROM location_map_placements p
                 JOIN entities e ON e.id = p.entity_id AND e.project_id = p.project_id
                 WHERE p.project_id = ?1
                   AND (instr(lower(e.name), ?2) > 0 OR instr(lower(COALESCE(p.region_label, '')), ?2) > 0)
                   AND e.archived_at IS NULL
                 ORDER BY e.name COLLATE NOCASE ASC, p.entity_id ASC
                 LIMIT 100;",
            )?;
            let map_hits = statement
                .query_map(rusqlite::params![pid, q], |row| {
                    Ok(Hit {
                        id: row.get(0)?,
                        title: row.get(1)?,
                        summary: row.get(2)?,
                        field: "region",
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            collect(RecordSearchKind::MapLocation, map_hits);
            Ok(())
        })?;
        results.sort_by(|a, b| {
            (a.0, a.1, a.2, a.3.title.to_lowercase(), a.3.id.clone()).cmp(&(
                b.0,
                b.1,
                b.2,
                b.3.title.to_lowercase(),
                b.3.id.clone(),
            ))
        });
        let total = u32::try_from(results.len()).unwrap_or(u32::MAX);
        let items = results
            .into_iter()
            .take(limit as usize)
            .map(|(_, _, _, item)| item)
            .collect();
        Ok(SearchRecordsResult {
            items,
            total,
            limit,
        })
    }
}

#[allow(clippy::too_many_arguments)]
fn table(
    connection: &Connection,
    project_id: &str,
    query: &str,
    table: &str,
    title_col: &str,
    summary_col: &str,
    field: &'static str,
    active_only: bool,
) -> CoreResult<Vec<Hit>> {
    // Table and column names are fixed constants from this module, never user input.
    let active_clause = if active_only {
        " AND archived_at IS NULL"
    } else {
        ""
    };
    let sql = format!(
        "SELECT id, COALESCE({title_col}, ''), COALESCE({summary_col}, '')
         FROM {table}
         WHERE project_id = ?1
           AND (instr(lower(COALESCE({title_col}, '')), ?2) > 0
                OR instr(lower(COALESCE({summary_col}, '')), ?2) > 0){active_clause}
         ORDER BY 2 COLLATE NOCASE ASC, id ASC
         LIMIT 100;"
    );
    let mut statement = connection.prepare(&sql)?;
    let rows = statement
        .query_map(rusqlite::params![project_id, query], |row| {
            Ok(Hit {
                id: row.get(0)?,
                title: row.get(1)?,
                summary: row.get(2)?,
                field,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

fn joined_profile(
    connection: &Connection,
    project_id: &str,
    query: &str,
    table: &str,
    summary_col: &str,
    active_only: bool,
) -> CoreResult<Vec<Hit>> {
    let active_clause = if active_only {
        " AND p.archived_at IS NULL"
    } else {
        ""
    };
    let sql = format!(
        "SELECT p.id, COALESCE(e.name, ''), COALESCE(p.{summary_col}, '')
         FROM {table} p
         LEFT JOIN entities e ON e.id = p.entity_id AND e.project_id = p.project_id
         WHERE p.project_id = ?1
           AND (instr(lower(COALESCE(e.name, '')), ?2) > 0
                OR instr(lower(COALESCE(p.{summary_col}, '')), ?2) > 0){active_clause}
         ORDER BY 2 COLLATE NOCASE ASC, p.id ASC
         LIMIT 100;"
    );
    let mut statement = connection.prepare(&sql)?;
    let rows = statement
        .query_map(rusqlite::params![project_id, query], |row| {
            Ok(Hit {
                id: row.get(0)?,
                title: row.get(1)?,
                summary: row.get(2)?,
                field: "summary",
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

fn truncate(value: &str, limit: usize) -> String {
    let chars: Vec<char> = value.chars().collect();
    if chars.len() <= limit {
        value.to_string()
    } else {
        format!("{}…", chars.into_iter().take(limit).collect::<String>())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::application::project_service::ProjectService;
    use crate::domain::narrative::EntityKind;
    use crate::dto::{
        CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateEntityInput,
        CreateProjectInput,
    };

    fn open_project(service: &ProjectService, dir: &std::path::Path, name: &str) {
        service
            .create_project(CreateProjectInput {
                parent_directory: dir.display().to_string(),
                name: name.to_string(),
            })
            .expect("create project");
    }

    #[test]
    fn searches_record_titles_and_summaries_only_and_isolates_projects() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service =
            ProjectService::new(dir.path().join("app-data"), "0.1.0-test").expect("service");
        open_project(&service, dir.path(), "Search Test");
        let book = service
            .with_session(|session| {
                session.create_book(CreateBookInput {
                    title: "Book".into(),
                })
            })
            .expect("book");
        let document = service
            .with_session(|session| {
                session.create_document(CreateDocumentInput {
                    book_id: book.id,
                    parent_id: None,
                    kind: "chapter".to_string(),
                    title: "The Return".to_string(),
                })
            })
            .expect("document");
        let body = serde_json::json!({
            "type": "doc",
            "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "The hidden manuscript phrase appears only in prose." }] }]
        })
        .to_string();
        service
            .with_session(|session| {
                let loaded = session.load_document(&document.id)?;
                session.commit_revision(CommitRevisionInput {
                    document_id: document.id.clone(),
                    content_json: body,
                    base_revision_id: loaded.revision_id,
                    reason: "manual".to_string(),
                })
            })
            .expect("commit");
        service
            .with_session(|session| {
                session.create_entity(CreateEntityInput {
                    name: "Mara".to_string(),
                    kind: EntityKind::Character,
                    description: Some("Cartographer of the Salt Road".to_string()),
                })
            })
            .expect("entity");
        let by_name = service
            .with_session(|session| {
                session.search_records(SearchRecordsInput {
                    query: "mara".into(),
                    limit: None,
                })
            })
            .expect("search name");
        assert_eq!(by_name.items.len(), 1);
        assert_eq!(by_name.items[0].title, "Mara");
        assert_eq!(by_name.items[0].surface, "entities");
        let by_summary = service
            .with_session(|session| {
                session.search_records(SearchRecordsInput {
                    query: "cartographer".into(),
                    limit: None,
                })
            })
            .expect("search summary");
        assert_eq!(by_summary.items.len(), 1);
        assert_eq!(by_summary.items[0].matched_field, "description");
        let prose = service
            .with_session(|session| {
                session.search_records(SearchRecordsInput {
                    query: "hidden manuscript phrase".into(),
                    limit: None,
                })
            })
            .expect("search prose");
        assert!(
            prose.items.is_empty(),
            "manuscript bodies are not indexed by record search"
        );
        let chapter = service
            .with_session(|session| {
                session.search_records(SearchRecordsInput {
                    query: "return".into(),
                    limit: None,
                })
            })
            .expect("search chapter title via entity?");
        assert!(
            !chapter
                .items
                .iter()
                .any(|item| item.kind == RecordSearchKind::Scene)
        );
        service.close_project().expect("close");
        open_project(&service, dir.path(), "Other Project");
        let isolated = service
            .with_session(|session| {
                session.search_records(SearchRecordsInput {
                    query: "mara".into(),
                    limit: None,
                })
            })
            .expect("isolated search");
        assert!(isolated.items.is_empty());
    }

    #[test]
    fn caps_results_and_ranks_exact_before_prefix_and_substring() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service =
            ProjectService::new(dir.path().join("app-data"), "0.1.0-test").expect("service");
        open_project(&service, dir.path(), "Rank Test");
        service
            .with_session(|session| {
                for name in ["Mara", "Mara Two", "Old Mara"] {
                    session.create_entity(CreateEntityInput {
                        name: name.to_string(),
                        kind: EntityKind::Character,
                        description: None,
                    })?;
                }
                let result = session.search_records(SearchRecordsInput {
                    query: "mara".into(),
                    limit: Some(2),
                })?;
                assert_eq!(result.items.len(), 2);
                assert_eq!(result.total, 3);
                assert_eq!(result.items[0].title, "Mara");
                Ok(())
            })
            .expect("rank");
    }
}

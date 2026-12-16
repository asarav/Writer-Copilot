//! Deterministic, offline editorial brief.
//!
//! This read model joins committed chapter metrics with open review work. It
//! never edits manuscript text, never calls a model or network service, and
//! never computes a literary quality score.

use std::collections::HashMap;

use rusqlite::params;

use crate::application::editorial_signals::sentence_ranges;
use crate::application::project_service::ProjectSession;
use crate::domain::error::CoreResult;
use crate::domain::narrative::committed_blocks;
use crate::dto::{
    EditorialBrief, EditorialChapterBrief, ListContinuityFindingsInput, ReviewQueueInput,
};
use crate::infrastructure::revision_store::read_revision;

/// Fixed, disclosed reading-speed estimate used for the brief's reading time.
pub(crate) const READING_WORDS_PER_MINUTE: u32 = 200;

struct DocumentRow {
    id: String,
    title: String,
    book_title: String,
    revision_number: u32,
    storage_path: Option<String>,
    updated_at: String,
}

fn count_u32(value: usize) -> u32 {
    u32::try_from(value).unwrap_or(u32::MAX)
}

impl ProjectSession {
    pub fn get_editorial_brief(&self) -> CoreResult<EditorialBrief> {
        let project_id = self.manifest.project_id.to_string();
        let documents = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT d.id, d.title, COALESCE(b.title, 'Manuscript'),
                        COALESCE(r.revision_number, 0), r.storage_path, d.updated_at
                 FROM documents d
                 LEFT JOIN books b ON b.id = d.book_id AND b.project_id = d.project_id
                 LEFT JOIN revisions r
                   ON r.id = d.current_revision_id AND r.project_id = d.project_id
                 LEFT JOIN documents parent
                   ON parent.id = d.parent_id AND parent.project_id = d.project_id
                 WHERE d.project_id = ?1 AND d.status = 'active'
                 ORDER BY COALESCE(b.position, 0) ASC,
                          COALESCE(parent.position, d.position) ASC,
                          CASE WHEN d.parent_id IS NULL THEN 0 ELSE 1 END ASC,
                          d.position ASC, d.title ASC, d.id ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| {
                    Ok(DocumentRow {
                        id: row.get(0)?,
                        title: row.get(1)?,
                        book_title: row.get(2)?,
                        revision_number: count_u32_from_i64(row.get(3)?),
                        storage_path: row.get(4)?,
                        updated_at: row.get(5)?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;

        let (scene_counts, event_counts) = self.database.with_reader(|connection| {
            let mut scene_statement = connection.prepare(
                "SELECT document_id, COUNT(*) FROM scenes
                 WHERE project_id = ?1 AND archived_at IS NULL
                 GROUP BY document_id;",
            )?;
            let scene_counts = scene_statement
                .query_map(params![project_id], |row| {
                    Ok((row.get::<_, String>(0)?, count_u32_from_i64(row.get(1)?)))
                })?
                .collect::<Result<HashMap<_, _>, _>>()?;

            let mut event_statement = connection.prepare(
                "SELECT document_id, COUNT(DISTINCT event_id) FROM (
                    SELECT ev.document_id AS document_id, e.id AS event_id
                    FROM events e
                    JOIN event_evidence ee
                      ON ee.event_id = e.id AND ee.project_id = e.project_id
                    JOIN evidence ev
                      ON ev.id = ee.evidence_id AND ev.project_id = ee.project_id
                    WHERE e.project_id = ?1 AND e.archived_at IS NULL
                    UNION ALL
                    SELECT s.document_id AS document_id, e.id AS event_id
                    FROM events e
                    JOIN scene_events se
                      ON se.event_id = e.id AND se.project_id = e.project_id
                    JOIN scenes s
                      ON s.id = se.scene_id AND s.project_id = se.project_id
                    WHERE e.project_id = ?1 AND e.archived_at IS NULL
                      AND s.archived_at IS NULL
                 )
                 GROUP BY document_id;",
            )?;
            let event_counts = event_statement
                .query_map(params![project_id], |row| {
                    Ok((row.get::<_, String>(0)?, count_u32_from_i64(row.get(1)?)))
                })?
                .collect::<Result<HashMap<_, _>, _>>()?;
            Ok((scene_counts, event_counts))
        })?;

        let open_signal_counts = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT s.document_id, COUNT(*)
                 FROM editorial_signals s
                 JOIN documents d
                   ON d.id = s.document_id AND d.project_id = s.project_id
                 WHERE s.project_id = ?1 AND s.status = 'open'
                   AND d.status = 'active' AND s.revision_id = d.current_revision_id
                 GROUP BY s.document_id;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| {
                    Ok((row.get::<_, String>(0)?, count_u32_from_i64(row.get(1)?)))
                })?
                .collect::<Result<HashMap<_, _>, _>>()?;
            Ok(rows)
        })?;

        let open_review_counts = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT x.document_id, COUNT(*)
                 FROM (
                    SELECT m.document_id, m.revision_id
                    FROM entity_mentions m
                    WHERE m.project_id = ?1
                      AND m.status NOT IN ('confirmed', 'rejected')
                    UNION ALL
                    SELECT p.document_id, p.revision_id
                    FROM scene_proposals p
                    WHERE p.project_id = ?1
                      AND p.status NOT IN ('confirmed', 'rejected')
                    UNION ALL
                    SELECT p.document_id, p.revision_id
                    FROM event_proposals p
                    WHERE p.project_id = ?1
                      AND p.status NOT IN ('confirmed', 'rejected')
                    UNION ALL
                    SELECT a.document_id, a.revision_id
                    FROM dialogue_attributions a
                    WHERE a.project_id = ?1
                      AND a.status NOT IN ('confirmed', 'rejected')
                 ) x
                 JOIN documents d
                   ON d.id = x.document_id AND d.project_id = ?1
                 WHERE d.status = 'active' AND x.revision_id = d.current_revision_id
                 GROUP BY x.document_id;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| {
                    Ok((row.get::<_, String>(0)?, count_u32_from_i64(row.get(1)?)))
                })?
                .collect::<Result<HashMap<_, _>, _>>()?;
            Ok(rows)
        })?;

        let (total_scene_count, total_event_count) = self.database.with_reader(|connection| {
            let scenes: i64 = connection.query_row(
                "SELECT COUNT(*) FROM scenes WHERE project_id = ?1 AND archived_at IS NULL;",
                params![project_id],
                |row| row.get(0),
            )?;
            let events: i64 = connection.query_row(
                "SELECT COUNT(*) FROM events WHERE project_id = ?1 AND archived_at IS NULL;",
                params![project_id],
                |row| row.get(0),
            )?;
            Ok((count_u32_from_i64(scenes), count_u32_from_i64(events)))
        })?;

        let queue = self.list_review_queue(ReviewQueueInput {
            limit: Some(1),
            offset: Some(0),
            ..Default::default()
        })?;
        let continuity = self.list_continuity_findings(ListContinuityFindingsInput {
            limit: Some(1),
            offset: Some(0),
            ..Default::default()
        })?;
        let canon = self.get_canon_review_summary()?;

        let mut chapters = Vec::with_capacity(documents.len());
        let mut total_word_count = 0u32;
        let mut open_signal_count = 0u32;
        let mut empty_chapter_count = 0u32;
        let mut unscened_chapter_count = 0u32;

        for document in &documents {
            let mut word_count = 0usize;
            let mut sentence_count = 0usize;
            let mut paragraph_count = 0usize;
            let mut text_chars = 0usize;
            let mut dialogue_chars = 0usize;
            if let Some(storage_path) = &document.storage_path
                && let Ok(envelope) = read_revision(&self.paths, storage_path, &document.id)
            {
                let blocks = committed_blocks(&envelope.content);
                paragraph_count = blocks.len();
                for block in &blocks {
                    word_count += block.text.split_whitespace().count();
                    let chars: Vec<char> = block.text.chars().collect();
                    text_chars += chars.len();
                    if chars
                        .iter()
                        .any(|character| matches!(character, '"' | '“' | '”'))
                    {
                        dialogue_chars += chars.len();
                    }
                    sentence_count += sentence_ranges(&block.text).len();
                }
            }
            let average_sentence_length = if sentence_count > 0 {
                ((word_count as f64 / sentence_count as f64) * 10.0).round() / 10.0
            } else {
                0.0
            };
            let dialogue_share_percent = if text_chars > 0 {
                ((dialogue_chars as f64 * 100.0 / text_chars as f64).round()) as u32
            } else {
                0
            };
            let word_count = count_u32(word_count);
            let estimated_reading_minutes = word_count.div_ceil(READING_WORDS_PER_MINUTE);
            let scene_count = scene_counts.get(&document.id).copied().unwrap_or(0);
            let event_count = event_counts.get(&document.id).copied().unwrap_or(0);
            let chapter_open_signal_count =
                open_signal_counts.get(&document.id).copied().unwrap_or(0);
            let chapter_open_review_count =
                open_review_counts.get(&document.id).copied().unwrap_or(0);
            if word_count == 0 {
                empty_chapter_count = empty_chapter_count.saturating_add(1);
            } else if scene_count == 0 {
                unscened_chapter_count = unscened_chapter_count.saturating_add(1);
            }
            total_word_count = total_word_count.saturating_add(word_count);
            open_signal_count = open_signal_count.saturating_add(chapter_open_signal_count);
            chapters.push(EditorialChapterBrief {
                document_id: document.id.clone(),
                title: document.title.clone(),
                book_title: document.book_title.clone(),
                word_count,
                paragraph_count: count_u32(paragraph_count),
                sentence_count: count_u32(sentence_count),
                average_sentence_length,
                dialogue_share_percent,
                estimated_reading_minutes,
                scene_count,
                event_count,
                open_signal_count: chapter_open_signal_count,
                open_review_count: chapter_open_review_count,
                latest_revision_number: document.revision_number,
                updated_at: document.updated_at.clone(),
            });
        }

        Ok(EditorialBrief {
            chapter_count: count_u32(chapters.len()),
            total_word_count,
            total_reading_minutes: total_word_count.div_ceil(READING_WORDS_PER_MINUTE),
            total_scene_count,
            total_event_count,
            open_signal_count,
            open_review_count: queue.counts.needs_review,
            open_continuity_count: continuity.counts.open,
            unreviewed_canon_count: canon.counts.unreviewed,
            deferred_canon_count: canon.counts.deferred,
            stale_evidence_count: canon.counts.stale_evidence,
            knowledge_conflict_count: canon.counts.knowledge_conflict,
            empty_chapter_count,
            unscened_chapter_count,
            chapters,
        })
    }
}

fn count_u32_from_i64(value: i64) -> u32 {
    u32::try_from(value.max(0)).unwrap_or(u32::MAX)
}

#[cfg(test)]
mod tests {
    use crate::application::project_service::ProjectService;
    use crate::domain::narrative::{EntityKind, FactFrame, FactValueType};
    use crate::dto::{
        CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateEntityInput,
        CreateEventInput, CreateFactInput, CreateProjectInput, CreateSceneInput,
        LinkEventSceneInput, NarrativeOrder,
    };

    fn paragraph_doc(paragraphs: &[&str]) -> String {
        serde_json::json!({
            "type": "doc",
            "content": paragraphs.iter().map(|text| serde_json::json!({
                "type": "paragraph",
                "content": [{ "type": "text", "text": text }]
            })).collect::<Vec<_>>()
        })
        .to_string()
    }

    fn empty_order() -> NarrativeOrder {
        NarrativeOrder {
            story_order: None,
            reveal_order: None,
            manuscript_order: None,
        }
    }

    #[test]
    fn brief_is_zero_for_an_empty_project() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service =
            ProjectService::new(dir.path().join("app-data"), "0.1.0-test").expect("service");
        service
            .create_project(CreateProjectInput {
                parent_directory: dir.path().display().to_string(),
                name: "Empty Brief".to_string(),
            })
            .expect("create project");
        let brief = service
            .with_session(|session| session.get_editorial_brief())
            .expect("brief");
        assert_eq!(brief.chapter_count, 0);
        assert_eq!(brief.total_word_count, 0);
        assert_eq!(brief.total_reading_minutes, 0);
        assert_eq!(brief.open_signal_count, 0);
        assert_eq!(brief.chapters.len(), 0);
    }

    #[test]
    fn brief_measures_committed_text_and_reads_saved_records() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service =
            ProjectService::new(dir.path().join("app-data"), "0.1.0-test").expect("service");
        service
            .create_project(CreateProjectInput {
                parent_directory: dir.path().display().to_string(),
                name: "Brief Test".to_string(),
            })
            .expect("create project");
        let book = service
            .with_session(|session| {
                session.create_book(CreateBookInput {
                    title: "Book One".to_string(),
                })
            })
            .expect("book");
        let chapter = service
            .with_session(|session| {
                session.create_document(CreateDocumentInput {
                    book_id: book.id.clone(),
                    parent_id: None,
                    kind: "chapter".to_string(),
                    title: "Chapter One".to_string(),
                })
            })
            .expect("chapter");
        let empty_chapter = service
            .with_session(|session| {
                session.create_document(CreateDocumentInput {
                    book_id: book.id,
                    parent_id: None,
                    kind: "chapter".to_string(),
                    title: "Chapter Two".to_string(),
                })
            })
            .expect("empty chapter");
        let content = paragraph_doc(&[
            "She waited. The harbour was very quiet.",
            "“Come back,” she said. “Now.”",
        ]);
        let revision = service
            .with_session(|session| {
                session.commit_revision(CommitRevisionInput {
                    document_id: chapter.id.clone(),
                    content_json: content,
                    base_revision_id: None,
                    reason: "manual".to_string(),
                })
            })
            .expect("revision");
        let frame_id = service
            .with_session(|session| session.get_narrative_structure())
            .expect("structure")
            .default_frame_id;
        let scene = service
            .with_session(|session| {
                session.create_scene(CreateSceneInput {
                    document_id: chapter.id.clone(),
                    revision_id: revision.id.clone(),
                    start_block: 0,
                    end_block: 1,
                    title: "The harbour".to_string(),
                    summary: Some("A quiet morning.".to_string()),
                    frame_id: frame_id.clone(),
                    timeline_id: None,
                    location_entity_id: None,
                    order: empty_order(),
                })
            })
            .expect("scene");
        let event = service
            .with_session(|session| {
                session.create_event(CreateEventInput {
                    title: "The return".to_string(),
                    summary: None,
                    frame_id,
                    timeline_id: None,
                    location_entity_id: None,
                    time_label: None,
                    valid_from: None,
                    valid_to: None,
                    order: empty_order(),
                })
            })
            .expect("event");
        service
            .with_session(|session| {
                session.link_event_scene(LinkEventSceneInput {
                    event_id: event.id,
                    scene_id: scene.id,
                })
            })
            .expect("link event scene");
        let entity = service
            .with_session(|session| {
                session.create_entity(CreateEntityInput {
                    name: "Harbour".to_string(),
                    kind: EntityKind::Location,
                    description: None,
                })
            })
            .expect("entity");
        service
            .with_session(|session| {
                session.create_fact(CreateFactInput {
                    subject_entity_id: entity.id,
                    predicate: "keeps".to_string(),
                    object_entity_id: None,
                    object_value: Some("the coast records".to_string()),
                    value_type: FactValueType::Text,
                    frame: FactFrame::Objective,
                    timeline: None,
                    valid_from: None,
                    valid_to: None,
                    temporal_note: None,
                    confidence: None,
                })
            })
            .expect("fact");
        service
            .with_session(|session| session.scan_entity_mentions())
            .expect("mention scan");
        let scan = service
            .with_session(|session| session.scan_editorial_signals())
            .expect("signal scan");
        assert_eq!(scan.open, 2);

        let audit_before: i64 = service
            .with_session(|session| {
                session.database.with_reader(|connection| {
                    Ok(connection
                        .query_row("SELECT COUNT(*) FROM audit_events;", [], |row| row.get(0))?)
                })
            })
            .expect("audit before");
        let brief = service
            .with_session(|session| session.get_editorial_brief())
            .expect("brief");
        let audit_after: i64 = service
            .with_session(|session| {
                session.database.with_reader(|connection| {
                    Ok(connection
                        .query_row("SELECT COUNT(*) FROM audit_events;", [], |row| row.get(0))?)
                })
            })
            .expect("audit after");
        assert_eq!(audit_before, audit_after);

        assert_eq!(brief.chapter_count, 2);
        assert_eq!(brief.total_word_count, 12);
        assert_eq!(brief.total_reading_minutes, 1);
        assert_eq!(brief.total_scene_count, 1);
        assert_eq!(brief.total_event_count, 1);
        assert_eq!(brief.open_signal_count, 2);
        assert!(brief.open_review_count >= 1);
        assert_eq!(brief.open_continuity_count, 0);
        assert!(brief.unreviewed_canon_count >= 1);
        assert_eq!(brief.empty_chapter_count, 1);
        assert_eq!(brief.unscened_chapter_count, 0);
        assert_eq!(brief.chapters.len(), 2);

        let first = &brief.chapters[0];
        assert_eq!(first.document_id, chapter.id);
        assert_eq!(first.title, "Chapter One");
        assert_eq!(first.book_title, "Book One");
        assert_eq!(first.word_count, 12);
        assert_eq!(first.paragraph_count, 2);
        assert_eq!(first.sentence_count, 4);
        assert_eq!(first.average_sentence_length, 3.0);
        assert_eq!(first.dialogue_share_percent, 43);
        assert_eq!(first.estimated_reading_minutes, 1);
        assert_eq!(first.scene_count, 1);
        assert_eq!(first.event_count, 1);
        assert_eq!(first.open_signal_count, 2);
        assert!(first.open_review_count >= 1);
        assert_eq!(first.latest_revision_number, 1);

        let second = &brief.chapters[1];
        assert_eq!(second.document_id, empty_chapter.id);
        assert_eq!(second.title, "Chapter Two");
        assert_eq!(second.word_count, 0);
        assert_eq!(second.paragraph_count, 0);
        assert_eq!(second.sentence_count, 0);
        assert_eq!(second.average_sentence_length, 0.0);
        assert_eq!(second.dialogue_share_percent, 0);
        assert_eq!(second.estimated_reading_minutes, 0);
        assert_eq!(second.scene_count, 0);
        assert_eq!(second.event_count, 0);
        assert_eq!(second.latest_revision_number, 0);
    }
}

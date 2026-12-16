//! Read-only story graph and timeline snapshot derived from active records.

use rusqlite::params;

use crate::application::project_service::ProjectSession;
use crate::domain::error::CoreResult;
use crate::dto::{EntityFilter, StoryMap};

impl ProjectSession {
    /// Return one consistent snapshot of active story structure. Relationships
    /// come only from saved rows; no causal, plotline, or layout data is inferred.
    pub fn get_story_map(&self) -> CoreResult<StoryMap> {
        let structure = self.get_narrative_structure()?;
        let entities = self.list_entities(EntityFilter {
            query: None,
            kind: None,
        })?;
        let project_id = self.manifest.project_id.to_string();
        let relationship_ids = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT r.id
                 FROM relationships r
                 JOIN entities source
                   ON source.id = r.source_entity_id
                  AND source.project_id = r.project_id
                  AND source.status = 'active'
                 JOIN entities target
                   ON target.id = r.target_entity_id
                  AND target.project_id = r.project_id
                  AND target.status = 'active'
                 WHERE r.project_id = ?1 AND r.archived_at IS NULL
                 ORDER BY r.relation_kind COLLATE NOCASE ASC,
                          r.label COLLATE NOCASE ASC,
                          r.id ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| row.get(0))?
                .collect::<Result<Vec<String>, _>>()?;
            Ok(rows)
        })?;
        let relationships = relationship_ids
            .iter()
            .map(|id| self.load_relationship(id))
            .collect::<CoreResult<Vec<_>>>()?;
        let scenes = self.list_scenes(None)?;
        let events = self.list_events()?;
        Ok(StoryMap {
            frames: structure.frames,
            timelines: structure.timelines,
            default_frame_id: structure.default_frame_id,
            entities,
            relationships,
            scenes,
            events,
        })
    }
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use crate::application::ProjectService;
    use crate::domain::narrative::{EntityKind, FactFrame, RelationshipDirection};
    use crate::domain::narrative_structure::TimelineKind;
    use crate::dto::{
        CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateEntityInput,
        CreateEventInput, CreateNarrativeTimelineInput, CreateProjectInput,
        CreateRelationshipInput, CreateSceneInput, LinkEventEvidenceInput,
        LinkRelationshipEvidenceInput, NarrativeOrder,
    };

    struct Fixture {
        service: ProjectService,
        document_id: String,
        revision_id: String,
        frame_id: String,
        timeline_id: String,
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
        Fixture {
            service,
            document_id: document.id,
            revision_id: revision.id,
            frame_id: structure.default_frame_id,
            timeline_id: timeline.id,
        }
    }

    fn entity(service: &ProjectService, name: &str, kind: EntityKind) -> String {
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

    fn rel_id(service: &ProjectService, source: &str, target: &str, label: &str) -> String {
        service
            .with_session(|session| {
                session.create_relationship(CreateRelationshipInput {
                    source_entity_id: source.to_string(),
                    target_entity_id: target.to_string(),
                    relation_kind: "bond".to_string(),
                    label: label.to_string(),
                    inverse_label: None,
                    direction: RelationshipDirection::Directed,
                    frame: FactFrame::Objective,
                    timeline: None,
                    valid_from: None,
                    valid_to: None,
                    confidence: None,
                })
            })
            .expect("relationship")
            .id
    }

    #[test]
    fn empty_project_returns_structure_and_empty_collections() {
        let dir = tempfile::tempdir().expect("temp dir");
        let fixture = setup(dir.path(), "Empty map");
        let map = fixture
            .service
            .with_session(|session| session.get_story_map())
            .expect("story map");
        assert_eq!(map.frames.len(), 1);
        assert_eq!(map.default_frame_id, fixture.frame_id);
        assert_eq!(map.timelines.len(), 1);
        assert!(map.entities.is_empty());
        assert!(map.relationships.is_empty());
        assert!(map.scenes.is_empty());
        assert!(map.events.is_empty());
    }

    #[test]
    fn derives_active_records_and_keeps_relationship_evidence() {
        let dir = tempfile::tempdir().expect("temp dir");
        let fixture = setup(dir.path(), "Active map");
        let anna = entity(&fixture.service, "Anna", EntityKind::Character);
        let hall = entity(&fixture.service, "The hall", EntityKind::Location);
        let boat = entity(&fixture.service, "The boat", EntityKind::Object);
        let archived_entity = entity(&fixture.service, "Old keeper", EntityKind::Character);

        let kept = rel_id(&fixture.service, &anna, &hall, "walks into");
        let archived_rel = rel_id(&fixture.service, &anna, &boat, "owns");
        let _hidden_rel = rel_id(&fixture.service, &archived_entity, &boat, "guards");

        fixture
            .service
            .with_session(|session| {
                session.link_relationship_evidence(LinkRelationshipEvidenceInput {
                    relationship_id: kept.clone(),
                    document_id: fixture.document_id.clone(),
                    revision_id: fixture.revision_id.clone(),
                    block_index: 0,
                    char_start: None,
                    char_end: None,
                })
            })
            .expect("relationship evidence");
        fixture
            .service
            .with_session(|session| session.archive_relationship(&archived_rel))
            .expect("archive relationship");
        fixture
            .service
            .with_session(|session| session.archive_entity(&archived_entity))
            .expect("archive entity");

        let scene = fixture
            .service
            .with_session(|session| {
                session.create_scene(CreateSceneInput {
                    document_id: fixture.document_id.clone(),
                    revision_id: fixture.revision_id.clone(),
                    start_block: 0,
                    end_block: 1,
                    title: "Arrival".to_string(),
                    summary: None,
                    frame_id: fixture.frame_id.clone(),
                    timeline_id: Some(fixture.timeline_id.clone()),
                    location_entity_id: Some(hall.clone()),
                    order: NarrativeOrder {
                        story_order: Some(1),
                        reveal_order: Some(2),
                        manuscript_order: Some(1),
                    },
                })
            })
            .expect("scene");
        let archived_scene = fixture
            .service
            .with_session(|session| {
                session.create_scene(CreateSceneInput {
                    document_id: fixture.document_id.clone(),
                    revision_id: fixture.revision_id.clone(),
                    start_block: 1,
                    end_block: 1,
                    title: "Cut scene".to_string(),
                    summary: None,
                    frame_id: fixture.frame_id.clone(),
                    timeline_id: None,
                    location_entity_id: None,
                    order: NarrativeOrder {
                        story_order: Some(2),
                        reveal_order: Some(3),
                        manuscript_order: Some(2),
                    },
                })
            })
            .expect("archived scene");
        fixture
            .service
            .with_session(|session| session.archive_scene(&archived_scene.id))
            .expect("archive scene");

        let event = fixture
            .service
            .with_session(|session| {
                session.create_event(CreateEventInput {
                    title: "The rain stops".to_string(),
                    summary: None,
                    frame_id: fixture.frame_id.clone(),
                    timeline_id: Some(fixture.timeline_id.clone()),
                    location_entity_id: Some(hall.clone()),
                    time_label: Some("Evening".to_string()),
                    valid_from: None,
                    valid_to: None,
                    order: NarrativeOrder {
                        story_order: Some(1),
                        reveal_order: Some(3),
                        manuscript_order: Some(1),
                    },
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
                    block_index: 1,
                    char_start: None,
                    char_end: None,
                })
            })
            .expect("event evidence");
        let archived_event = fixture
            .service
            .with_session(|session| {
                session.create_event(CreateEventInput {
                    title: "Deleted event".to_string(),
                    summary: None,
                    frame_id: fixture.frame_id.clone(),
                    timeline_id: None,
                    location_entity_id: None,
                    time_label: None,
                    valid_from: None,
                    valid_to: None,
                    order: NarrativeOrder {
                        story_order: Some(2),
                        reveal_order: Some(4),
                        manuscript_order: Some(2),
                    },
                })
            })
            .expect("archived event");
        fixture
            .service
            .with_session(|session| session.archive_event(&archived_event.id))
            .expect("archive event");

        let map = fixture
            .service
            .with_session(|session| session.get_story_map())
            .expect("story map");
        assert_eq!(
            map.entities
                .iter()
                .map(|entry| entry.name.as_str())
                .collect::<Vec<_>>(),
            vec!["Anna", "The boat", "The hall"]
        );
        assert_eq!(map.relationships.len(), 1);
        assert_eq!(map.relationships[0].id, kept);
        assert_eq!(map.relationships[0].source.id, anna);
        assert_eq!(map.relationships[0].target.id, hall);
        assert_eq!(map.relationships[0].evidence.len(), 1);
        assert_eq!(
            map.relationships
                .iter()
                .map(|entry| entry.id.as_str())
                .collect::<Vec<_>>(),
            vec![kept.as_str()],
            "only saved relationship rows become graph edges"
        );
        assert_eq!(map.scenes.len(), 1);
        assert_eq!(map.scenes[0].id, scene.id);
        assert_eq!(
            map.scenes[0].location.as_ref().map(|e| e.id.as_str()),
            Some(hall.as_str())
        );
        assert_eq!(map.events.len(), 1);
        assert_eq!(map.events[0].id, event.id);
        assert_eq!(map.events[0].evidence.len(), 1);

        let again = fixture
            .service
            .with_session(|session| session.get_story_map())
            .expect("second map");
        assert_eq!(
            serde_json::to_value(&map).expect("json"),
            serde_json::to_value(&again).expect("json"),
            "derived snapshot order is deterministic"
        );
    }

    #[test]
    fn isolates_projects_and_uses_own_active_records() {
        let dir = tempfile::tempdir().expect("temp dir");
        let app_data = dir.path().join("app-data-shared");
        let service = ProjectService::new(app_data, "0.1.0-test").expect("service");
        service
            .create_project(CreateProjectInput {
                parent_directory: dir.path().display().to_string(),
                name: "First project".to_string(),
            })
            .expect("first");
        entity(&service, "Anna", EntityKind::Character);
        service.close_project().expect("close");
        service
            .create_project(CreateProjectInput {
                parent_directory: dir.path().display().to_string(),
                name: "Second project".to_string(),
            })
            .expect("second");
        entity(&service, "Hall", EntityKind::Location);
        let map = service
            .with_session(|session| session.get_story_map())
            .expect("story map");
        assert_eq!(
            map.entities
                .iter()
                .map(|entry| entry.name.as_str())
                .collect::<Vec<_>>(),
            vec!["Hall"]
        );
        assert!(map.relationships.is_empty());
    }
}

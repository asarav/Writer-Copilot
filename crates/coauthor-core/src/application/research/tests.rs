use std::path::Path;

use crate::application::project_service::ProjectService;
use crate::domain::narrative::EntityKind;
use crate::domain::narrative_structure::TimelineKind;
use crate::domain::research::{ResearchSourceType, ResearchTargetKind};
use crate::domain::world_rules::WorldRuleCertainty;
use crate::dto::{
    CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateEntityInput, CreateEventInput,
    CreateNarrativeTimelineInput, CreateProjectInput, CreateSceneInput, NarrativeOrder,
    SaveResearchNoteInput, SaveResearchNoteLinkInput, SaveResearchNoteSourceInput,
    SaveResearchSourceInput,
};

struct Fixture {
    service: ProjectService,
    document_id: String,
    entity_id: String,
    scene_id: String,
    event_id: String,
}

fn setup(directory: &Path, name: &str) -> Fixture {
    let service = ProjectService::new(directory.join("app-data"), "0.1.0-test").expect("service");
    service
        .create_project(CreateProjectInput {
            parent_directory: directory.display().to_string(),
            name: name.to_string(),
        })
        .expect("create project");
    let book = service
        .with_session(|session| {
            session.create_book(CreateBookInput {
                title: "Book".to_string(),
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
                    "content": [{"type": "paragraph", "content": [{"type": "text", "text": "The harbour guild keeps the coast road."}]}]
                })
                .to_string(),
                base_revision_id: None,
                reason: "manual".to_string(),
            })
        })
        .expect("revision");
    let entity_id = service
        .with_session(|session| {
            session.create_entity(CreateEntityInput {
                name: "Harbour".to_string(),
                kind: EntityKind::Location,
                description: None,
            })
        })
        .expect("entity")
        .id;
    let frame_id = service
        .with_session(|session| session.get_narrative_structure())
        .expect("structure")
        .default_frame_id;
    let timeline = service
        .with_session(|session| {
            session.create_narrative_timeline(CreateNarrativeTimelineInput {
                parent_id: None,
                label: "Main".to_string(),
                kind: TimelineKind::Story,
                description: None,
            })
        })
        .expect("timeline");
    let event = service
        .with_session(|session| {
            session.create_event(CreateEventInput {
                title: "The storm".to_string(),
                summary: None,
                frame_id: frame_id.clone(),
                timeline_id: Some(timeline.id.clone()),
                location_entity_id: Some(entity_id.clone()),
                time_label: None,
                valid_from: None,
                valid_to: None,
                order: NarrativeOrder {
                    story_order: Some(1),
                    reveal_order: None,
                    manuscript_order: None,
                },
            })
        })
        .expect("event");
    let scene = service
        .with_session(|session| {
            session.create_scene(CreateSceneInput {
                document_id: document.id.clone(),
                revision_id: revision.id.clone(),
                start_block: 0,
                end_block: 0,
                title: "Opening".to_string(),
                summary: None,
                frame_id,
                timeline_id: Some(timeline.id.clone()),
                location_entity_id: Some(entity_id.clone()),
                order: NarrativeOrder {
                    story_order: Some(1),
                    reveal_order: Some(1),
                    manuscript_order: Some(1),
                },
            })
        })
        .expect("scene");
    Fixture {
        service,
        document_id: document.id,
        entity_id,
        scene_id: scene.id,
        event_id: event.id,
    }
}

fn source_input() -> SaveResearchSourceInput {
    SaveResearchSourceInput {
        source_id: None,
        title: "Coastal pilotage notes".to_string(),
        source_type: ResearchSourceType::Archive,
        author: "Harbour archive".to_string(),
        publisher: "Local records".to_string(),
        url: "https://example.invalid/archive/pilotage".to_string(),
        published_label: "1892".to_string(),
        accessed_label: "2026-12-17".to_string(),
        locator: "Box 4, folder 2".to_string(),
        summary: "Notes on tidal channels and harbour lights.".to_string(),
        certainty: WorldRuleCertainty::Likely,
        quality_note: "A secondary transcription; check the original ledger.".to_string(),
    }
}

fn note_input(fixture: &Fixture, source_id: &str) -> SaveResearchNoteInput {
    SaveResearchNoteInput {
        note_id: None,
        title: "Harbour light history".to_string(),
        question: "When was the harbour light first recorded?".to_string(),
        finding: "The archive places a light on the quay before the current chart.".to_string(),
        intended_use: "Ground the opening scene's harbour description.".to_string(),
        certainty: WorldRuleCertainty::Possible,
        uncertainty: "The archive is a later transcription.".to_string(),
        sources: vec![SaveResearchNoteSourceInput {
            source_id: source_id.to_string(),
            locator: "p. 12".to_string(),
            excerpt: "A light was kept on the quay.".to_string(),
        }],
        links: vec![
            SaveResearchNoteLinkInput {
                kind: ResearchTargetKind::Document,
                id: fixture.document_id.clone(),
            },
            SaveResearchNoteLinkInput {
                kind: ResearchTargetKind::Entity,
                id: fixture.entity_id.clone(),
            },
            SaveResearchNoteLinkInput {
                kind: ResearchTargetKind::Scene,
                id: fixture.scene_id.clone(),
            },
            SaveResearchNoteLinkInput {
                kind: ResearchTargetKind::Event,
                id: fixture.event_id.clone(),
            },
        ],
    }
}

#[test]
fn saves_lists_updates_and_archives_sources_and_notes_without_editing_manuscript() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path(), "Research");
    let source = fixture
        .service
        .with_session(|session| session.save_research_source(source_input()))
        .expect("source");
    assert_eq!(source.source_type, ResearchSourceType::Archive);
    assert_eq!(source.certainty, WorldRuleCertainty::Likely);
    assert_eq!(source.linked_note_count, 0);

    let note = fixture
        .service
        .with_session(|session| session.save_research_note(note_input(&fixture, &source.id)))
        .expect("note");
    assert_eq!(note.sources.len(), 1);
    assert_eq!(note.sources[0].source_id, source.id);
    assert_eq!(note.sources[0].link_locator, "p. 12");
    assert_eq!(note.links.len(), 4);
    assert!(
        note.links
            .iter()
            .any(|link| link.kind == ResearchTargetKind::Entity)
    );
    assert!(note.links.iter().all(|link| !link.archived));

    let sources = fixture
        .service
        .with_session(|session| session.list_research_sources())
        .expect("sources");
    assert_eq!(sources.len(), 1);
    assert_eq!(sources[0].linked_note_count, 1);

    let updated = fixture
        .service
        .with_session(|session| {
            session.save_research_note(SaveResearchNoteInput {
                note_id: Some(note.id.clone()),
                title: "Harbour light history revised".to_string(),
                links: vec![SaveResearchNoteLinkInput {
                    kind: ResearchTargetKind::Document,
                    id: fixture.document_id.clone(),
                }],
                ..note_input(&fixture, &source.id)
            })
        })
        .expect("update note");
    assert_eq!(updated.title, "Harbour light history revised");
    assert_eq!(updated.links.len(), 1);

    fixture
        .service
        .with_session(|session| session.archive_research_source(&source.id))
        .expect("archive source");
    let notes = fixture
        .service
        .with_session(|session| session.list_research_notes())
        .expect("notes");
    assert_eq!(notes.len(), 1);
    assert!(notes[0].sources[0].archived);
    assert_eq!(notes[0].sources[0].title, "Coastal pilotage notes");

    fixture
        .service
        .with_session(|session| session.archive_research_note(&note.id))
        .expect("archive note");
    assert!(
        fixture
            .service
            .with_session(|session| session.list_research_notes())
            .expect("notes")
            .is_empty()
    );
    assert!(
        fixture
            .service
            .with_session(|session| session.list_research_sources())
            .expect("sources")
            .is_empty()
    );

    let audit = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                let mut statement = connection.prepare(
                    "SELECT event_type, entity_type, entity_id, payload_json
                     FROM audit_events
                     WHERE event_type LIKE 'research_%'
                     ORDER BY created_at ASC, id ASC;",
                )?;
                let rows = statement
                    .query_map([], |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, Option<String>>(1)?,
                            row.get::<_, Option<String>>(2)?,
                            row.get::<_, String>(3)?,
                        ))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                Ok(rows)
            })
        })
        .expect("audit");
    assert!(audit.iter().any(|row| row.0 == "research_source.created"));
    assert!(audit.iter().any(|row| row.0 == "research_note.updated"));
    assert!(audit.iter().any(|row| row.0 == "research_note.archived"));
    for (_, entity_type, entity_id, payload) in &audit {
        assert!(
            entity_type.as_deref() == Some("research_source")
                || entity_type.as_deref() == Some("research_note")
        );
        assert!(entity_id.is_some());
        assert_eq!(payload, "{}");
    }
    assert!(!audit.iter().any(|row| row.3.contains("Harbour light")));
}

#[test]
fn validates_bounds_duplicates_archived_records_and_missing_targets() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path(), "Research validation");
    let source = fixture
        .service
        .with_session(|session| session.save_research_source(source_input()))
        .expect("source");

    for invalid in [
        SaveResearchSourceInput {
            title: " ".to_string(),
            ..source_input()
        },
        SaveResearchSourceInput {
            url: "x".repeat(2001),
            ..source_input()
        },
        SaveResearchSourceInput {
            source_id: Some("missing".to_string()),
            ..source_input()
        },
    ] {
        assert!(
            fixture
                .service
                .with_session(|session| session.save_research_source(invalid))
                .is_err()
        );
    }

    let base = note_input(&fixture, &source.id);
    for invalid in [
        SaveResearchNoteInput {
            title: " ".to_string(),
            ..base.clone()
        },
        SaveResearchNoteInput {
            finding: "x".repeat(8001),
            ..base.clone()
        },
        SaveResearchNoteInput {
            sources: vec![
                SaveResearchNoteSourceInput {
                    source_id: source.id.clone(),
                    locator: String::new(),
                    excerpt: String::new(),
                },
                SaveResearchNoteSourceInput {
                    source_id: source.id.clone(),
                    locator: String::new(),
                    excerpt: String::new(),
                },
            ],
            ..base.clone()
        },
        SaveResearchNoteInput {
            sources: vec![SaveResearchNoteSourceInput {
                source_id: "missing".to_string(),
                locator: String::new(),
                excerpt: String::new(),
            }],
            ..base.clone()
        },
        SaveResearchNoteInput {
            links: vec![
                SaveResearchNoteLinkInput {
                    kind: ResearchTargetKind::Document,
                    id: fixture.document_id.clone(),
                },
                SaveResearchNoteLinkInput {
                    kind: ResearchTargetKind::Document,
                    id: fixture.document_id.clone(),
                },
            ],
            ..base.clone()
        },
        SaveResearchNoteInput {
            links: vec![SaveResearchNoteLinkInput {
                kind: ResearchTargetKind::Scene,
                id: "missing".to_string(),
            }],
            ..base.clone()
        },
    ] {
        assert!(
            fixture
                .service
                .with_session(|session| session.save_research_note(invalid))
                .is_err()
        );
    }

    let note = fixture
        .service
        .with_session(|session| session.save_research_note(base.clone()))
        .expect("note");
    fixture
        .service
        .with_session(|session| session.archive_research_source(&source.id))
        .expect("archive source");
    assert!(
        fixture
            .service
            .with_session(|session| session.save_research_note(SaveResearchNoteInput {
                note_id: None,
                ..base.clone()
            }))
            .is_err()
    );
    let preserved = fixture
        .service
        .with_session(|session| {
            session.save_research_note(SaveResearchNoteInput {
                note_id: Some(note.id.clone()),
                ..base.clone()
            })
        })
        .expect("existing archived source link can be preserved");
    assert!(preserved.sources[0].archived);

    fixture
        .service
        .with_session(|session| session.archive_research_note(&note.id))
        .expect("archive note");
    assert!(
        fixture
            .service
            .with_session(|session| session.save_research_note(SaveResearchNoteInput {
                note_id: Some(note.id.clone()),
                ..base
            }))
            .is_err()
    );
}

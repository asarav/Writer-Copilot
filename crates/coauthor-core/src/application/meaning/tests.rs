use std::path::Path;

use crate::application::project_service::ProjectService;
use crate::domain::meaning::{MeaningRecordKind, MeaningTargetKind};
use crate::domain::narrative::{EntityKind, FactReviewStatus};
use crate::domain::narrative_structure::TimelineKind;
use crate::domain::world_rules::WorldRuleCertainty;
use crate::dto::{
    CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateEntityInput, CreateEventInput,
    CreateNarrativeTimelineInput, CreateProjectInput, CreateSceneInput,
    LinkMeaningRecordEvidenceInput, NarrativeOrder, ReviewMeaningRecordInput,
    SaveMeaningRecordInput, SaveMeaningTargetInput,
};

struct Fixture {
    service: ProjectService,
    document_id: String,
    revision_id: String,
    frame_id: String,
    timeline_id: String,
    event_id: String,
    scene_id: String,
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
                frame_id: frame_id.clone(),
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
        revision_id: revision.id,
        frame_id,
        timeline_id: timeline.id,
        event_id: event.id,
        scene_id: scene.id,
    }
}

fn meaning_input(fixture: &Fixture) -> SaveMeaningRecordInput {
    SaveMeaningRecordInput {
        meaning_record_id: None,
        kind: MeaningRecordKind::Theme,
        title: "Homecoming".to_string(),
        statement: "Return changes what home means.".to_string(),
        labels: vec!["identity".to_string(), "exile".to_string()],
        frame_id: fixture.frame_id.clone(),
        timeline_id: Some(fixture.timeline_id.clone()),
        valid_from: Some("2024-01-01".to_string()),
        valid_to: None,
        certainty: WorldRuleCertainty::Likely,
        targets: vec![
            SaveMeaningTargetInput {
                kind: MeaningTargetKind::Event,
                id: fixture.event_id.clone(),
            },
            SaveMeaningTargetInput {
                kind: MeaningTargetKind::Document,
                id: fixture.document_id.clone(),
            },
            SaveMeaningTargetInput {
                kind: MeaningTargetKind::Scene,
                id: fixture.scene_id.clone(),
            },
        ],
    }
}

#[test]
fn saves_targets_validates_orders_evidence_and_locks_after_review_and_archive() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path(), "Meaning");
    let base = meaning_input(&fixture);

    let created = fixture
        .service
        .with_session(|session| session.save_meaning_record(base.clone()))
        .expect("meaning");
    assert_eq!(created.review_status, FactReviewStatus::Unreviewed);
    assert_eq!(created.kind, MeaningRecordKind::Theme);
    assert_eq!(created.labels, vec!["identity", "exile"]);
    assert_eq!(created.targets.len(), 3);
    assert!(
        created
            .targets
            .iter()
            .any(|target| target.kind == MeaningTargetKind::Scene)
    );
    assert!(
        created
            .targets
            .iter()
            .any(|target| target.kind == MeaningTargetKind::Document)
    );
    assert!(
        created
            .targets
            .iter()
            .any(|target| target.kind == MeaningTargetKind::Event)
    );

    for invalid in [
        SaveMeaningRecordInput {
            title: "   ".to_string(),
            ..base.clone()
        },
        SaveMeaningRecordInput {
            labels: vec!["Same".to_string(), "same".to_string()],
            ..base.clone()
        },
        SaveMeaningRecordInput {
            frame_id: "missing".to_string(),
            ..base.clone()
        },
        SaveMeaningRecordInput {
            timeline_id: Some("missing".to_string()),
            ..base.clone()
        },
        SaveMeaningRecordInput {
            targets: vec![
                SaveMeaningTargetInput {
                    kind: MeaningTargetKind::Event,
                    id: fixture.event_id.clone(),
                },
                SaveMeaningTargetInput {
                    kind: MeaningTargetKind::Event,
                    id: fixture.event_id.clone(),
                },
            ],
            ..base.clone()
        },
        SaveMeaningRecordInput {
            targets: vec![SaveMeaningTargetInput {
                kind: MeaningTargetKind::Document,
                id: "missing".to_string(),
            }],
            ..base.clone()
        },
    ] {
        assert!(
            fixture
                .service
                .with_session(|session| session.save_meaning_record(invalid))
                .is_err()
        );
    }

    let reviewed = fixture
        .service
        .with_session(|session| {
            session.review_meaning_record(ReviewMeaningRecordInput {
                meaning_record_id: created.id.clone(),
                status: FactReviewStatus::Confirmed,
                note: Some("Checked".to_string()),
            })
        })
        .expect("review");
    assert_eq!(reviewed.review_status, FactReviewStatus::Confirmed);

    let mut edited_input = base.clone();
    edited_input.meaning_record_id = Some(created.id.clone());
    edited_input.statement = "Return reshapes home.".to_string();
    edited_input.targets = vec![SaveMeaningTargetInput {
        kind: MeaningTargetKind::Event,
        id: fixture.event_id.clone(),
    }];
    let edited = fixture
        .service
        .with_session(|session| session.save_meaning_record(edited_input))
        .expect("edit");
    assert_eq!(edited.review_status, FactReviewStatus::Unreviewed);
    assert_eq!(edited.targets.len(), 1);

    let linked = fixture
        .service
        .with_session(|session| {
            session.link_meaning_record_evidence(LinkMeaningRecordEvidenceInput {
                meaning_record_id: created.id.clone(),
                document_id: fixture.document_id.clone(),
                revision_id: fixture.revision_id.clone(),
                block_index: 0,
                char_start: Some(0),
                char_end: Some(7),
            })
        })
        .expect("evidence");
    assert_eq!(linked.evidence.len(), 1);
    assert_eq!(linked.evidence[0].excerpt, "The har");
    let evidence_id = linked.evidence[0].id.clone();
    assert!(
        fixture
            .service
            .with_session(|session| {
                session.link_meaning_record_evidence(LinkMeaningRecordEvidenceInput {
                    meaning_record_id: created.id.clone(),
                    document_id: fixture.document_id.clone(),
                    revision_id: fixture.revision_id.clone(),
                    block_index: 0,
                    char_start: Some(0),
                    char_end: Some(7),
                })
            })
            .is_err()
    );
    let unlinked = fixture
        .service
        .with_session(|session| session.unlink_meaning_record_evidence(&created.id, &evidence_id))
        .expect("unlink");
    assert!(unlinked.evidence.is_empty());

    let mut second_input = base.clone();
    second_input.title = "A motif".to_string();
    second_input.kind = MeaningRecordKind::Motif;
    second_input.valid_from = Some("2024-03-01".to_string());
    let second = fixture
        .service
        .with_session(|session| session.save_meaning_record(second_input))
        .expect("second");
    let listed = fixture
        .service
        .with_session(|session| session.list_meaning_records())
        .expect("list");
    assert_eq!(listed.len(), 2);
    assert_eq!(listed[0].id, created.id);
    assert_eq!(listed[1].id, second.id);

    fixture
        .service
        .with_session(|session| {
            session.review_meaning_record(ReviewMeaningRecordInput {
                meaning_record_id: second.id.clone(),
                status: FactReviewStatus::Superseded,
                note: None,
            })
        })
        .expect("supersede");
    let mut superseded_edit = base.clone();
    superseded_edit.meaning_record_id = Some(second.id.clone());
    assert!(
        fixture
            .service
            .with_session(|session| session.save_meaning_record(superseded_edit))
            .is_err()
    );

    fixture
        .service
        .with_session(|session| session.archive_meaning_record(&created.id))
        .expect("archive");
    assert_eq!(
        fixture
            .service
            .with_session(|session| session.list_meaning_records())
            .expect("list")
            .len(),
        1
    );
    let mut archived_edit = base.clone();
    archived_edit.meaning_record_id = Some(created.id.clone());
    assert!(
        fixture
            .service
            .with_session(|session| session.save_meaning_record(archived_edit))
            .is_err()
    );
    assert!(
        fixture
            .service
            .with_session(|session| session.archive_meaning_record(&created.id))
            .is_err()
    );

    let audit_count: i64 = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM audit_events WHERE event_type LIKE 'meaning_record%';",
                    [],
                    |row| row.get(0),
                )?)
            })
        })
        .expect("audit");
    assert!(audit_count >= 5);
}

#[test]
fn rejects_archived_targets_and_isolates_projects() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path(), "Meaning Isolation");
    let mut input = meaning_input(&fixture);
    input.targets = vec![SaveMeaningTargetInput {
        kind: MeaningTargetKind::Scene,
        id: fixture.scene_id.clone(),
    }];
    let created = fixture
        .service
        .with_session(|session| session.save_meaning_record(input))
        .expect("meaning");
    fixture
        .service
        .with_session(|session| session.archive_scene(&fixture.scene_id))
        .expect("archive scene");
    let listed = fixture
        .service
        .with_session(|session| session.list_meaning_records())
        .expect("list after archive");
    let listed_record = listed
        .iter()
        .find(|record| record.id == created.id)
        .expect("record");
    assert_eq!(listed_record.targets.len(), 1);
    assert_eq!(listed_record.targets[0].title, "Opening");
    assert!(listed_record.targets[0].archived);

    let mut invalid = meaning_input(&fixture);
    invalid.targets = vec![SaveMeaningTargetInput {
        kind: MeaningTargetKind::Scene,
        id: fixture.scene_id.clone(),
    }];
    assert!(
        fixture
            .service
            .with_session(|session| session.save_meaning_record(invalid))
            .is_err()
    );
    let second_dir = tempfile::tempdir().expect("temp dir 2");
    let second = setup(second_dir.path(), "Other Project");
    let other_list = second
        .service
        .with_session(|session| session.list_meaning_records())
        .expect("other list");
    assert!(other_list.is_empty());
    assert_ne!(created.id, fixture.event_id);
}

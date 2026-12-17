use std::path::Path;

use crate::application::project_service::ProjectService;
use crate::domain::narrative::{EntityKind, FactReviewStatus};
use crate::domain::social_responses::SocialResponseStance;
use crate::domain::world_rules::WorldRuleCertainty;
use crate::dto::{
    CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateEntityInput, CreateEventInput,
    CreateProjectInput, LinkSocialResponseEvidenceInput, NarrativeOrder, ReviewSocialResponseInput,
    SaveSocialResponseInput,
};

struct Fixture {
    service: ProjectService,
    document_id: String,
    revision_id: String,
    location_id: String,
    organization_id: String,
    character_id: String,
    frame_id: String,
    timeline_id: String,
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
                    "content": [{"type": "paragraph", "content": [{"type": "text", "text": "The guild closes the harbour."}]}]
                })
                .to_string(),
                base_revision_id: None,
                reason: "manual".to_string(),
            })
        })
        .expect("revision");
    let make_entity = |name: &str, kind: EntityKind| {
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
    };
    let location_id = make_entity("Harbour", EntityKind::Location);
    let organization_id = make_entity("Harbour Guild", EntityKind::Organization);
    let character_id = make_entity("Mara", EntityKind::Character);
    let frame_id = service
        .with_session(|session| session.get_narrative_structure())
        .expect("structure")
        .default_frame_id;
    let timeline = service
        .with_session(|session| {
            session.create_narrative_timeline(crate::dto::CreateNarrativeTimelineInput {
                parent_id: None,
                label: "Main".to_string(),
                kind: crate::domain::narrative_structure::TimelineKind::Story,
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
                location_entity_id: Some(location_id.clone()),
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
    Fixture {
        service,
        document_id: document.id,
        revision_id: revision.id,
        location_id,
        organization_id,
        character_id,
        frame_id,
        timeline_id: timeline.id,
        event_id: event.id,
    }
}

fn response_input(fixture: &Fixture) -> SaveSocialResponseInput {
    SaveSocialResponseInput {
        response_id: None,
        event_id: fixture.event_id.clone(),
        frame_id: fixture.frame_id.clone(),
        timeline_id: Some(fixture.timeline_id.clone()),
        responder_entity_id: Some(fixture.location_id.clone()),
        responder_label: "Harbour residents".to_string(),
        parent_entity_id: Some(fixture.organization_id.clone()),
        stance: SocialResponseStance::Cautious,
        summary: "Residents wait for the guild to reopen the quay.".to_string(),
        affected_population: Some("Dock workers".to_string()),
        incentives: Some("Restored trade".to_string()),
        information_access: Some("Hear the warning bell".to_string()),
        valid_from: Some("2024-01-01".to_string()),
        valid_to: None,
        certainty: WorldRuleCertainty::Likely,
    }
}

#[test]
fn saves_lists_reviews_archives_evidence_and_validates() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path(), "Responses");
    let created = fixture
        .service
        .with_session(|session| session.save_social_response(response_input(&fixture)))
        .expect("response");
    assert_eq!(created.responder_entity_name.as_deref(), Some("Harbour"));
    assert_eq!(created.parent_entity_name.as_deref(), Some("Harbour Guild"));
    assert_eq!(created.stance, SocialResponseStance::Cautious);

    let by_event = fixture
        .service
        .with_session(|session| session.list_social_responses(Some(&fixture.event_id), None))
        .expect("by event");
    assert_eq!(by_event.len(), 1);
    let by_parent = fixture
        .service
        .with_session(|session| session.list_social_responses(None, Some(&fixture.organization_id)))
        .expect("by parent");
    assert_eq!(by_parent.len(), 1);
    let by_responder = fixture
        .service
        .with_session(|session| session.list_social_responses(None, Some(&fixture.location_id)))
        .expect("by responder");
    assert_eq!(by_responder.len(), 1);
    assert!(
        fixture
            .service
            .with_session(|session| session.list_social_responses(None, None))
            .is_err()
    );

    let mut bad_parent = response_input(&fixture);
    bad_parent.parent_entity_id = Some(fixture.character_id.clone());
    let mut blank_label = response_input(&fixture);
    blank_label.responder_label = "  ".to_string();
    let mut missing_event = response_input(&fixture);
    missing_event.event_id = "missing".to_string();
    let mut long_incentive = response_input(&fixture);
    long_incentive.incentives = Some("x".repeat(1_001));
    for input in [bad_parent, blank_label, missing_event, long_incentive] {
        assert!(
            fixture
                .service
                .with_session(|session| session.save_social_response(input))
                .is_err()
        );
    }

    let reviewed = fixture
        .service
        .with_session(|session| {
            session.review_social_response(ReviewSocialResponseInput {
                response_id: created.id.clone(),
                status: FactReviewStatus::Confirmed,
                note: Some("Checked".to_string()),
            })
        })
        .expect("review");
    assert_eq!(reviewed.review_status, FactReviewStatus::Confirmed);

    let mut edit = response_input(&fixture);
    edit.response_id = Some(created.id.clone());
    edit.summary = "Updated summary".to_string();
    let edited = fixture
        .service
        .with_session(|session| session.save_social_response(edit))
        .expect("edit");
    assert_eq!(edited.summary, "Updated summary");
    assert_eq!(edited.review_status, FactReviewStatus::Unreviewed);

    let linked = fixture
        .service
        .with_session(|session| {
            session.link_social_response_evidence(LinkSocialResponseEvidenceInput {
                response_id: created.id.clone(),
                document_id: fixture.document_id.clone(),
                revision_id: fixture.revision_id.clone(),
                block_index: 0,
                char_start: None,
                char_end: None,
            })
        })
        .expect("evidence");
    assert_eq!(linked.evidence.len(), 1);
    let evidence_id = linked.evidence[0].id.clone();
    assert!(
        fixture
            .service
            .with_session(|session| {
                session.link_social_response_evidence(LinkSocialResponseEvidenceInput {
                    response_id: created.id.clone(),
                    document_id: fixture.document_id.clone(),
                    revision_id: fixture.revision_id.clone(),
                    block_index: 0,
                    char_start: None,
                    char_end: None,
                })
            })
            .is_err()
    );
    let unlinked = fixture
        .service
        .with_session(|session| session.unlink_social_response_evidence(&created.id, &evidence_id))
        .expect("unlink");
    assert!(unlinked.evidence.is_empty());

    fixture
        .service
        .with_session(|session| session.archive_social_response(&created.id))
        .expect("archive");
    let mut locked = response_input(&fixture);
    locked.response_id = Some(created.id.clone());
    assert!(
        fixture
            .service
            .with_session(|session| session.save_social_response(locked))
            .is_err()
    );
    assert!(
        fixture
            .service
            .with_session(|session| session.list_social_responses(Some(&fixture.event_id), None))
            .expect("list after archive")
            .is_empty()
    );
}

#[test]
fn isolates_projects_and_leaves_other_records_unchanged() {
    let dir = tempfile::tempdir().expect("temp dir");
    let first = setup(dir.path(), "One");
    let second_dir = tempfile::tempdir().expect("other dir");
    let second = setup(second_dir.path(), "Two");
    let created = first
        .service
        .with_session(|session| session.save_social_response(response_input(&first)))
        .expect("response");
    let other_input = response_input(&second);
    let other = second
        .service
        .with_session(|session| session.save_social_response(other_input))
        .expect("other response");
    let before = second
        .service
        .with_session(|session| session.list_social_responses(Some(&second.event_id), None))
        .expect("before");
    assert!(
        second
            .service
            .with_session(|session| {
                session.review_social_response(ReviewSocialResponseInput {
                    response_id: created.id.clone(),
                    status: FactReviewStatus::Confirmed,
                    note: None,
                })
            })
            .is_err()
    );
    assert!(
        second
            .service
            .with_session(|session| session.archive_social_response(&created.id))
            .is_err()
    );
    let after = second
        .service
        .with_session(|session| session.list_social_responses(Some(&second.event_id), None))
        .expect("after");
    assert_eq!(before.len(), after.len());
    assert_eq!(after[0].id, other.id);
}

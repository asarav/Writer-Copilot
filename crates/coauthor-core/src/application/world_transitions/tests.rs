use std::path::Path;

use crate::application::project_service::ProjectService;
use crate::domain::narrative::{AnchorStatus, EntityKind, FactReviewStatus};
use crate::domain::narrative_structure::TimelineKind;
use crate::domain::world_transitions::{
    WorldTransitionBasis, WorldTransitionCategory, WorldTransitionCertainty,
    WorldTransitionDirectness, WorldTransitionTiming,
};
use crate::dto::{
    CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateEntityInput, CreateEventInput,
    CreateNarrativeTimelineInput, CreateProjectInput, LinkWorldTransitionEvidenceInput,
    NarrativeOrder, ReviewWorldTransitionInput,
};

use super::*;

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
                content_json: block_json("The harbour guild keeps the coast road."),
                base_revision_id: None,
                reason: "manual".to_string(),
            })
        })
        .expect("revision");
    let location_id = create_entity(&service, "Harbour", EntityKind::Location);
    let organization_id = create_entity(&service, "Harbour Guild", EntityKind::Organization);
    let character_id = create_entity(&service, "Mara", EntityKind::Character);
    let frame_id = service
        .with_session(|session| session.get_narrative_structure())
        .expect("structure")
        .default_frame_id;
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
    let event = service
        .with_session(|session| {
            session.create_event(CreateEventInput {
                title: "The storm".to_string(),
                summary: Some("A storm closes the harbour.".to_string()),
                frame_id: frame_id.clone(),
                timeline_id: Some(timeline.id.clone()),
                location_entity_id: Some(location_id.clone()),
                time_label: Some("Night".to_string()),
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

fn block_json(text: &str) -> String {
    serde_json::json!({
        "type": "doc",
        "content": [
            { "type": "paragraph", "content": [{ "type": "text", "text": text }] }
        ]
    })
    .to_string()
}

fn create_entity(service: &ProjectService, name: &str, kind: EntityKind) -> String {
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

fn transition_input(fixture: &Fixture, entity_id: &str) -> SaveWorldTransitionInput {
    SaveWorldTransitionInput {
        transition_id: None,
        affected_entity_id: entity_id.to_string(),
        event_id: fixture.event_id.clone(),
        frame_id: fixture.frame_id.clone(),
        timeline_id: Some(fixture.timeline_id.clone()),
        prior_state: "The harbour is open.".to_string(),
        new_state: "The harbour is closed.".to_string(),
        timing: WorldTransitionTiming::Immediate,
        consequence_category: WorldTransitionCategory::Economic,
        directness: WorldTransitionDirectness::Direct,
        basis: WorldTransitionBasis::Explicit,
        certainty: WorldTransitionCertainty::Certain,
        valid_from: None,
        valid_to: None,
    }
}

#[test]
fn lists_immediate_and_delayed_consequences_in_historical_order() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "World Consequences");
    let (dated_early, dated_late, undated_delayed, undated_immediate, organization) = fixture
        .service
        .with_session(|session| {
            let mut early = transition_input(&fixture, &fixture.location_id);
            early.valid_from = Some("2024-01-10".to_string());
            early.timing = WorldTransitionTiming::Delayed;
            let early = session.save_world_transition(early)?;

            let mut late = transition_input(&fixture, &fixture.location_id);
            late.valid_from = Some("2024-02-01".to_string());
            late.timing = WorldTransitionTiming::Immediate;
            let late = session.save_world_transition(late)?;

            let mut delayed = transition_input(&fixture, &fixture.location_id);
            delayed.prior_state = "The harbour is closed.".to_string();
            delayed.new_state = "The harbour has reopened.".to_string();
            delayed.timing = WorldTransitionTiming::Delayed;
            delayed.consequence_category = WorldTransitionCategory::Social;
            delayed.certainty = WorldTransitionCertainty::Likely;
            let delayed = session.save_world_transition(delayed)?;

            let mut immediate = transition_input(&fixture, &fixture.location_id);
            immediate.prior_state = "The storm is coming.".to_string();
            immediate.new_state = "The harbour is closed.".to_string();
            immediate.basis = WorldTransitionBasis::Deterministic;
            immediate.directness = WorldTransitionDirectness::Indirect;
            let immediate = session.save_world_transition(immediate)?;

            let mut org = transition_input(&fixture, &fixture.organization_id);
            org.prior_state = "The guild meets in the open.".to_string();
            org.new_state = "The guild suspends meetings.".to_string();
            org.consequence_category = WorldTransitionCategory::Institutional;
            org.basis = WorldTransitionBasis::Hypothesis;
            org.certainty = WorldTransitionCertainty::Speculative;
            let org = session.save_world_transition(org)?;

            Ok::<_, CoreError>((early, late, delayed, immediate, org))
        })
        .expect("save transitions");
    assert_eq!(dated_early.event_title, "The storm");
    assert_eq!(dated_early.affected_entity_name, "Harbour");
    assert_eq!(dated_early.affected_entity_kind, EntityKind::Location);
    assert_eq!(dated_early.frame_label, "Outer frame");
    assert_eq!(dated_early.timeline_label.as_deref(), Some("Main line"));
    assert_eq!(organization.affected_entity_kind, EntityKind::Organization);

    let by_event = fixture
        .service
        .with_session(|session| session.list_world_transitions(None, Some(&fixture.event_id)))
        .expect("list by event");
    assert_eq!(
        by_event
            .iter()
            .map(|entry| entry.id.as_str())
            .collect::<Vec<_>>(),
        vec![
            dated_early.id.as_str(),
            dated_late.id.as_str(),
            undated_immediate.id.as_str(),
            organization.id.as_str(),
            undated_delayed.id.as_str()
        ]
    );
    let by_location = fixture
        .service
        .with_session(|session| session.list_world_transitions(Some(&fixture.location_id), None))
        .expect("list by entity");
    assert_eq!(by_location.len(), 4);
    assert!(
        by_location
            .iter()
            .all(|entry| entry.affected_entity_name == "Harbour")
    );
    let by_organization = fixture
        .service
        .with_session(|session| {
            session.list_world_transitions(Some(&fixture.organization_id), Some(&fixture.event_id))
        })
        .expect("list by both");
    assert_eq!(by_organization.len(), 1);
    assert_eq!(by_organization[0].id, organization.id);

    let missing_target = fixture
        .service
        .with_session(|session| session.list_world_transitions(None, None));
    assert!(missing_target.is_err());
}

#[test]
fn editing_resets_review_and_supersede_and_archive_lock_the_record() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "World Review");
    let created = fixture
        .service
        .with_session(|session| {
            session.save_world_transition(transition_input(&fixture, &fixture.location_id))
        })
        .expect("create");
    assert_eq!(created.review_status, FactReviewStatus::Unreviewed);
    assert_eq!(created.basis, WorldTransitionBasis::Explicit);

    let confirmed = fixture
        .service
        .with_session(|session| {
            session.review_world_transition(ReviewWorldTransitionInput {
                transition_id: created.id.clone(),
                status: FactReviewStatus::Confirmed,
                note: Some("  Stated in chapter two.  ".to_string()),
            })
        })
        .expect("confirm");
    assert_eq!(confirmed.review_status, FactReviewStatus::Confirmed);
    assert_eq!(confirmed.review_note, "Stated in chapter two.");
    assert!(confirmed.reviewed_at.is_some());

    let mut edited_input = transition_input(&fixture, &fixture.location_id);
    edited_input.transition_id = Some(created.id.clone());
    edited_input.new_state = "  The harbour stays closed for a week.  ".to_string();
    edited_input.timing = WorldTransitionTiming::Delayed;
    edited_input.certainty = WorldTransitionCertainty::Possible;
    let edited = fixture
        .service
        .with_session(|session| session.save_world_transition(edited_input))
        .expect("edit");
    assert_eq!(edited.new_state, "The harbour stays closed for a week.");
    assert_eq!(edited.review_status, FactReviewStatus::Unreviewed);
    assert_eq!(edited.review_note, "");
    assert_eq!(edited.reviewed_at, None);

    let superseded = fixture
        .service
        .with_session(|session| {
            session.review_world_transition(ReviewWorldTransitionInput {
                transition_id: created.id.clone(),
                status: FactReviewStatus::Superseded,
                note: None,
            })
        })
        .expect("supersede");
    assert_eq!(superseded.review_status, FactReviewStatus::Superseded);

    let mut locked_edit = transition_input(&fixture, &fixture.location_id);
    locked_edit.transition_id = Some(created.id.clone());
    for result in [
        fixture
            .service
            .with_session(|session| session.save_world_transition(locked_edit).map(|_| ())),
        fixture.service.with_session(|session| {
            session
                .review_world_transition(ReviewWorldTransitionInput {
                    transition_id: created.id.clone(),
                    status: FactReviewStatus::Confirmed,
                    note: None,
                })
                .map(|_| ())
        }),
        fixture.service.with_session(|session| {
            session
                .link_world_transition_evidence(LinkWorldTransitionEvidenceInput {
                    transition_id: created.id.clone(),
                    document_id: fixture.document_id.clone(),
                    revision_id: fixture.revision_id.clone(),
                    block_index: 0,
                    char_start: None,
                    char_end: None,
                })
                .map(|_| ())
        }),
    ] {
        assert!(result.is_err());
    }

    fixture
        .service
        .with_session(|session| session.archive_world_transition(&created.id))
        .expect("archive superseded");
    for result in [
        fixture.service.with_session(|session| {
            session
                .review_world_transition(ReviewWorldTransitionInput {
                    transition_id: created.id.clone(),
                    status: FactReviewStatus::Confirmed,
                    note: None,
                })
                .map(|_| ())
        }),
        fixture
            .service
            .with_session(|session| session.archive_world_transition(&created.id)),
    ] {
        assert!(result.is_err());
    }
    let listed = fixture
        .service
        .with_session(|session| session.list_world_transitions(None, Some(&fixture.event_id)))
        .expect("list");
    assert!(listed.is_empty());
    let archived = fixture
        .service
        .with_session(|session| session.load_world_transition(&created.id))
        .expect("load archived");
    assert!(archived.archived_at.is_some());
    let mut archived_edit = transition_input(&fixture, &fixture.location_id);
    archived_edit.transition_id = Some(created.id.clone());
    assert!(
        fixture
            .service
            .with_session(|session| session.save_world_transition(archived_edit).map(|_| ()))
            .is_err()
    );
}

#[test]
fn evidence_links_reject_duplicates_and_clean_up_and_go_stale() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "World Evidence");
    let first = fixture
        .service
        .with_session(|session| {
            session.save_world_transition(transition_input(&fixture, &fixture.location_id))
        })
        .expect("first");
    let second = fixture
        .service
        .with_session(|session| {
            let mut input = transition_input(&fixture, &fixture.location_id);
            input.new_state = "The harbour reopens.".to_string();
            session.save_world_transition(input)
        })
        .expect("second");
    let linked = fixture
        .service
        .with_session(|session| {
            session.link_world_transition_evidence(LinkWorldTransitionEvidenceInput {
                transition_id: first.id.clone(),
                document_id: fixture.document_id.clone(),
                revision_id: fixture.revision_id.clone(),
                block_index: 0,
                char_start: Some(4),
                char_end: Some(11),
            })
        })
        .expect("link");
    assert_eq!(linked.evidence.len(), 1);
    assert_eq!(linked.evidence[0].excerpt, "harbour");
    let duplicate = fixture.service.with_session(|session| {
        session.link_world_transition_evidence(LinkWorldTransitionEvidenceInput {
            transition_id: first.id.clone(),
            document_id: fixture.document_id.clone(),
            revision_id: fixture.revision_id.clone(),
            block_index: 0,
            char_start: Some(4),
            char_end: Some(11),
        })
    });
    assert!(duplicate.is_err());

    let other = fixture
        .service
        .with_session(|session| {
            session.link_world_transition_evidence(LinkWorldTransitionEvidenceInput {
                transition_id: second.id.clone(),
                document_id: fixture.document_id.clone(),
                revision_id: fixture.revision_id.clone(),
                block_index: 0,
                char_start: Some(4),
                char_end: Some(11),
            })
        })
        .expect("other link");
    let evidence_id = linked.evidence[0].id.clone();
    let other_evidence_id = other.evidence[0].id.clone();
    assert_ne!(evidence_id, other_evidence_id);
    let unlinked = fixture
        .service
        .with_session(|session| session.unlink_world_transition_evidence(&first.id, &evidence_id))
        .expect("unlink");
    assert!(unlinked.evidence.is_empty());
    let remaining: i64 = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                let count = connection.query_row(
                    "SELECT COUNT(*) FROM evidence WHERE id = ?1;",
                    params![evidence_id],
                    |row| row.get(0),
                )?;
                Ok(count)
            })
        })
        .expect("count");
    assert_eq!(remaining, 0);
    assert_eq!(other.evidence.len(), 1);
    fixture
        .service
        .with_session(|session| {
            session.unlink_world_transition_evidence(&second.id, &other_evidence_id)
        })
        .expect("unlink second");
    let remaining: i64 = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                let count = connection.query_row(
                    "SELECT COUNT(*) FROM evidence WHERE id = ?1;",
                    params![other_evidence_id],
                    |row| row.get(0),
                )?;
                Ok(count)
            })
        })
        .expect("count second");
    assert_eq!(remaining, 0);

    let relinked = fixture
        .service
        .with_session(|session| {
            session.link_world_transition_evidence(LinkWorldTransitionEvidenceInput {
                transition_id: first.id.clone(),
                document_id: fixture.document_id.clone(),
                revision_id: fixture.revision_id.clone(),
                block_index: 0,
                char_start: None,
                char_end: None,
            })
        })
        .expect("relink");
    fixture
        .service
        .with_session(|session| {
            session.commit_revision(CommitRevisionInput {
                document_id: fixture.document_id.clone(),
                content_json: block_json("A completely new sentence."),
                base_revision_id: Some(fixture.revision_id.clone()),
                reason: "manual".to_string(),
            })
        })
        .expect("new revision");
    let stale = fixture
        .service
        .with_session(|session| session.load_world_transition(&first.id))
        .expect("stale");
    assert_eq!(stale.evidence.len(), 1);
    assert_eq!(stale.evidence[0].status, AnchorStatus::Stale);
    assert_eq!(stale.evidence[0].excerpt, relinked.evidence[0].excerpt);
    assert_eq!(stale.evidence[0].revision_id, fixture.revision_id);
    assert!(!stale.evidence[0].is_current_revision);
}

#[test]
fn validates_targets_text_fields_audits_and_isolates_projects() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "World Validation");
    let mut blank = transition_input(&fixture, &fixture.location_id);
    blank.prior_state = "   ".to_string();
    let mut control = transition_input(&fixture, &fixture.location_id);
    control.new_state = "bad\u{0007}state".to_string();
    let mut long = transition_input(&fixture, &fixture.location_id);
    long.new_state = "x".repeat(4_001);
    let mut bad_label = transition_input(&fixture, &fixture.location_id);
    bad_label.valid_to = Some("x".repeat(201));
    let character_target = transition_input(&fixture, &fixture.character_id);
    let mut bad_timeline = transition_input(&fixture, &fixture.location_id);
    bad_timeline.timeline_id = Some("missing-timeline".to_string());
    for invalid in [
        blank,
        control,
        long,
        bad_label,
        character_target,
        bad_timeline,
    ] {
        assert!(
            fixture
                .service
                .with_session(|session| session.save_world_transition(invalid).map(|_| ()))
                .is_err()
        );
    }

    let created = fixture
        .service
        .with_session(|session| {
            let mut input = transition_input(&fixture, &fixture.organization_id);
            input.valid_from = Some("  2024-03-01  ".to_string());
            input.valid_to = Some("2024-04-01".to_string());
            session.save_world_transition(input)
        })
        .expect("create");
    assert_eq!(created.valid_from.as_deref(), Some("2024-03-01"));
    assert_eq!(created.valid_to.as_deref(), Some("2024-04-01"));

    let other_directory = tempfile::tempdir().expect("other temp dir");
    let other = setup(other_directory.path(), "Other World");
    for result in [
        other.service.with_session(|session| {
            session
                .review_world_transition(ReviewWorldTransitionInput {
                    transition_id: created.id.clone(),
                    status: FactReviewStatus::Confirmed,
                    note: None,
                })
                .map(|_| ())
        }),
        other
            .service
            .with_session(|session| session.archive_world_transition(&created.id)),
        other.service.with_session(|session| {
            session
                .link_world_transition_evidence(LinkWorldTransitionEvidenceInput {
                    transition_id: created.id.clone(),
                    document_id: other.document_id.clone(),
                    revision_id: other.revision_id.clone(),
                    block_index: 0,
                    char_start: None,
                    char_end: None,
                })
                .map(|_| ())
        }),
        other.service.with_session(|session| {
            let mut input = transition_input(&other, &other.location_id);
            input.transition_id = Some(created.id.clone());
            session.save_world_transition(input).map(|_| ())
        }),
    ] {
        assert!(result.is_err());
    }

    let audit_events: Vec<String> = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                let mut statement = connection.prepare(
                    "SELECT event_type FROM audit_events
                     WHERE event_type LIKE 'world_transition.%'
                     ORDER BY event_type;",
                )?;
                let rows = statement
                    .query_map([], |row| row.get(0))?
                    .collect::<Result<Vec<String>, _>>()?;
                Ok(rows)
            })
        })
        .expect("audits");
    assert_eq!(audit_events, vec!["world_transition.created".to_string()]);

    // Archiving a target prevents new transitions against it without touching this one.
    fixture
        .service
        .with_session(|session| session.archive_event(&fixture.event_id))
        .expect("archive event");
    assert!(
        fixture
            .service
            .with_session(|session| {
                session
                    .save_world_transition(transition_input(&fixture, &fixture.location_id))
                    .map(|_| ())
            })
            .is_err()
    );
    let archived_event_rows = fixture
        .service
        .with_session(|session| session.list_world_transitions(None, Some(&fixture.event_id)))
        .expect("archived event history remains readable");
    assert_eq!(archived_event_rows.len(), 1);
    fixture
        .service
        .with_session(|session| session.archive_entity(&fixture.organization_id))
        .expect("archive organization");
    let archived_entity_rows = fixture
        .service
        .with_session(|session| {
            session.list_world_transitions(Some(&fixture.organization_id), None)
        })
        .expect("archived entity history remains readable");
    assert_eq!(archived_entity_rows.len(), 1);
}

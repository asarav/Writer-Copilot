use std::path::Path;

use crate::application::project_service::ProjectService;
use crate::domain::narrative::{AnchorStatus, EntityKind};
use crate::domain::narrative_structure::TimelineKind;
use crate::dto::{
    CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateEntityInput, CreateEventInput,
    CreateNarrativeTimelineInput, CreateProjectInput, NarrativeOrder,
};

use super::*;

struct Fixture {
    service: ProjectService,
    document_id: String,
    revision_id: String,
    actor_id: String,
    harbour_id: String,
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
                content_json: serde_json::json!({
                    "type": "doc",
                    "content": [
                        { "type": "paragraph", "content": [{ "type": "text", "text": "The harbour guild keeps the coast road." }] }
                    ]
                })
                .to_string(),
                base_revision_id: None,
                reason: "manual".to_string(),
            })
        })
        .expect("revision");
    let actor_id = create_entity(&service, "Anna", EntityKind::Character);
    let harbour_id = create_entity(&service, "The harbour", EntityKind::Location);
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
                summary: Some("Rain hits the harbour.".to_string()),
                frame_id: frame_id.clone(),
                timeline_id: Some(timeline.id.clone()),
                location_entity_id: Some(harbour_id.clone()),
                time_label: Some("Night".to_string()),
                valid_from: Some("2024-01-01".to_string()),
                valid_to: Some("2024-01-02".to_string()),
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
        actor_id,
        harbour_id,
        frame_id,
        timeline_id: timeline.id,
        event_id: event.id,
    }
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

fn profile_input(entity_id: &str) -> SaveCharacterProfileInput {
    SaveCharacterProfileInput {
        entity_id: entity_id.to_string(),
        summary: Some("A cartographer who came home.".to_string()),
        temperament: Some("Quiet, watchful.".to_string()),
        values_notes: Some("Loyalty to the crew.".to_string()),
        motivations: Some("Find her father's charts.".to_string()),
        fears: Some("Deep water.".to_string()),
        strengths: Some("Patient.".to_string()),
        weaknesses: Some("Stubborn.".to_string()),
        behavior_patterns: Some("Grows still under pressure.".to_string()),
        speech_profile: Some("Short sentences; asks questions back.".to_string()),
        physical_expression: Some("Rubs a thumb along a map edge.".to_string()),
        social_behavior: Some("Defers to elders, challenges equals.".to_string()),
    }
}

fn state_input(
    fixture: &Fixture,
    state_id: Option<&str>,
    label: &str,
    kind: CharacterStateKind,
    valid_from: Option<&str>,
) -> SaveCharacterStateInput {
    SaveCharacterStateInput {
        state_id: state_id.map(str::to_string),
        entity_id: fixture.actor_id.clone(),
        kind,
        label: label.to_string(),
        details: Some("Held through the storm.".to_string()),
        frame_id: fixture.frame_id.clone(),
        timeline_id: Some(fixture.timeline_id.clone()),
        event_id: Some(fixture.event_id.clone()),
        time_label: Some("Night".to_string()),
        valid_from: valid_from.map(str::to_string),
        valid_to: None,
    }
}

fn profile_evidence_input(
    profile_id: &str,
    fixture: &Fixture,
) -> LinkCharacterProfileEvidenceInput {
    LinkCharacterProfileEvidenceInput {
        profile_id: profile_id.to_string(),
        document_id: fixture.document_id.clone(),
        revision_id: fixture.revision_id.clone(),
        block_index: 0,
        char_start: Some(0),
        char_end: Some(11),
    }
}

fn state_evidence_input(state_id: &str, fixture: &Fixture) -> LinkCharacterStateEvidenceInput {
    LinkCharacterStateEvidenceInput {
        state_id: state_id.to_string(),
        document_id: fixture.document_id.clone(),
        revision_id: fixture.revision_id.clone(),
        block_index: 0,
        char_start: Some(0),
        char_end: Some(11),
    }
}

#[test]
fn saves_one_profile_per_character_and_rejects_non_characters() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "Character Tests");
    assert!(
        fixture
            .service
            .with_session(|session| session.get_character_profile(&fixture.actor_id))
            .expect("empty profile")
            .is_none()
    );

    let created = fixture
        .service
        .with_session(|session| session.save_character_profile(profile_input(&fixture.actor_id)))
        .expect("created profile");
    assert_eq!(created.entity.id, fixture.actor_id);
    assert_eq!(created.summary, "A cartographer who came home.");
    assert_eq!(
        created.speech_profile,
        "Short sentences; asks questions back."
    );
    assert_eq!(created.evidence.len(), 0);

    let mut updated_input = profile_input(&fixture.actor_id);
    updated_input.summary = Some("  A cartographer who stayed.  ".to_string());
    updated_input.temperament = None;
    let updated = fixture
        .service
        .with_session(|session| session.save_character_profile(updated_input))
        .expect("updated profile");
    assert_eq!(updated.id, created.id);
    assert_eq!(updated.summary, "A cartographer who stayed.");
    assert_eq!(updated.temperament, "");
    assert_eq!(updated.created_at, created.created_at);

    let count: i64 = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM character_profiles WHERE entity_id = ?1;",
                    params![fixture.actor_id],
                    |row| row.get(0),
                )?)
            })
        })
        .expect("profile count");
    assert_eq!(count, 1);

    let wrong_kind = fixture
        .service
        .with_session(|session| session.save_character_profile(profile_input(&fixture.harbour_id)))
        .expect_err("location cannot have a character profile");
    assert_eq!(wrong_kind.code(), "validation_error");
    let missing = fixture
        .service
        .with_session(|session| session.save_character_profile(profile_input("missing-entity")))
        .expect_err("missing entity");
    assert_eq!(missing.code(), "validation_error");

    let mut too_long = profile_input(&fixture.actor_id);
    too_long.summary = Some("x".repeat(4_001));
    let error = fixture
        .service
        .with_session(|session| session.save_character_profile(too_long))
        .expect_err("too long summary");
    assert_eq!(error.code(), "validation_error");
}

#[test]
fn links_profile_and_state_evidence_with_staleness_and_shared_cleanup() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "Character Evidence");
    let profile = fixture
        .service
        .with_session(|session| session.save_character_profile(profile_input(&fixture.actor_id)))
        .expect("profile");
    let state = fixture
        .service
        .with_session(|session| {
            session.save_character_state(state_input(
                &fixture,
                None,
                "Grieving",
                CharacterStateKind::Emotional,
                Some("2024-02-01"),
            ))
        })
        .expect("state");

    let linked_profile = fixture
        .service
        .with_session(|session| {
            session.link_character_profile_evidence(profile_evidence_input(&profile.id, &fixture))
        })
        .expect("profile evidence");
    assert_eq!(linked_profile.evidence.len(), 1);
    assert_eq!(linked_profile.evidence[0].excerpt, "The harbour");
    assert_eq!(linked_profile.evidence[0].status, AnchorStatus::Current);

    let duplicate = fixture
        .service
        .with_session(|session| {
            session.link_character_profile_evidence(profile_evidence_input(&profile.id, &fixture))
        })
        .expect_err("duplicate profile evidence");
    assert_eq!(duplicate.code(), "validation_error");

    let linked_state = fixture
        .service
        .with_session(|session| {
            session.link_character_state_evidence(state_evidence_input(&state.id, &fixture))
        })
        .expect("state evidence");
    assert_eq!(linked_state.evidence.len(), 1);

    let state_duplicate = fixture
        .service
        .with_session(|session| {
            session.link_character_state_evidence(state_evidence_input(&state.id, &fixture))
        })
        .expect_err("duplicate state evidence");
    assert_eq!(state_duplicate.code(), "validation_error");

    // Unlinking one owner keeps shared evidence while the other owner uses it.
    let unlinked_profile = fixture
        .service
        .with_session(|session| {
            session.unlink_character_profile_evidence(&profile.id, &linked_profile.evidence[0].id)
        })
        .expect("unlink profile evidence");
    assert!(unlinked_profile.evidence.is_empty());
    let still_linked = fixture
        .service
        .with_session(|session| session.list_character_states(&fixture.actor_id))
        .expect("states")
        .into_iter()
        .find(|entry| entry.id == state.id)
        .expect("state");
    assert_eq!(still_linked.evidence.len(), 1);

    let unlinked_state = fixture
        .service
        .with_session(|session| {
            session.unlink_character_state_evidence(&state.id, &linked_state.evidence[0].id)
        })
        .expect("unlink state evidence");
    assert!(unlinked_state.evidence.is_empty());

    // A newer revision makes any fresh anchor stale without moving it.
    fixture
        .service
        .with_session(|session| {
            session.commit_revision(CommitRevisionInput {
                document_id: fixture.document_id.clone(),
                content_json: serde_json::json!({
                    "type": "doc",
                    "content": [
                        { "type": "paragraph", "content": [{ "type": "text", "text": "The harbour guild keeps the coast road and the lighthouse." }] }
                    ]
                })
                .to_string(),
                base_revision_id: Some(fixture.revision_id.clone()),
                reason: "manual".to_string(),
            })
        })
        .expect("revision two");
    let stale_state = fixture
        .service
        .with_session(|session| {
            session.link_character_state_evidence(state_evidence_input(&state.id, &fixture))
        })
        .expect("stale state evidence");
    assert_eq!(stale_state.evidence[0].status, AnchorStatus::Stale);
    assert_eq!(
        stale_state.evidence[0].stale_reason.as_deref(),
        Some("The document has a newer revision.")
    );
}

#[test]
fn lists_states_by_time_updates_and_archives_them() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "Character States");
    let second = fixture
        .service
        .with_session(|session| {
            session.save_character_state(state_input(
                &fixture,
                None,
                "Grieving",
                CharacterStateKind::Emotional,
                Some("2024-02-01"),
            ))
        })
        .expect("grieving");
    let first = fixture
        .service
        .with_session(|session| {
            session.save_character_state(state_input(
                &fixture,
                None,
                "Determined",
                CharacterStateKind::Goal,
                Some("2024-01-01"),
            ))
        })
        .expect("determined");
    let undated = fixture
        .service
        .with_session(|session| {
            session.save_character_state(state_input(
                &fixture,
                None,
                "Unsettled",
                CharacterStateKind::Other,
                None,
            ))
        })
        .expect("undated");

    assert_eq!(first.frame_label, "Outer frame");
    assert_eq!(first.timeline_label.as_deref(), Some("Main line"));
    assert_eq!(first.event_title.as_deref(), Some("The storm"));
    assert_eq!(first.time_label.as_deref(), Some("Night"));
    assert_eq!(first.valid_from.as_deref(), Some("2024-01-01"));

    let listed = fixture
        .service
        .with_session(|session| session.list_character_states(&fixture.actor_id))
        .expect("list states");
    let ids: Vec<&str> = listed.iter().map(|state| state.id.as_str()).collect();
    assert_eq!(
        ids,
        vec![first.id.as_str(), second.id.as_str(), undated.id.as_str()]
    );

    let mut edit = state_input(
        &fixture,
        Some(&first.id),
        "Driven",
        CharacterStateKind::Goal,
        Some("2024-01-02"),
    );
    edit.details = Some("Set after the storm.".to_string());
    edit.timeline_id = None;
    edit.event_id = None;
    let updated = fixture
        .service
        .with_session(|session| session.save_character_state(edit))
        .expect("update state");
    assert_eq!(updated.id, first.id);
    assert_eq!(updated.label, "Driven");
    assert_eq!(updated.details, "Set after the storm.");
    assert!(updated.timeline_id.is_none());
    assert!(updated.event_title.is_none());

    fixture
        .service
        .with_session(|session| session.archive_character_state(&second.id))
        .expect("archive state");
    let listed = fixture
        .service
        .with_session(|session| session.list_character_states(&fixture.actor_id))
        .expect("states after archive");
    assert_eq!(listed.len(), 2);
    assert!(listed.iter().all(|state| state.id != second.id));
    let archive_again = fixture
        .service
        .with_session(|session| session.archive_character_state(&second.id))
        .expect_err("archive twice");
    assert_eq!(archive_again.code(), "validation_error");
    let edit_archived = fixture
        .service
        .with_session(|session| {
            session.save_character_state(state_input(
                &fixture,
                Some(&second.id),
                "Back",
                CharacterStateKind::Emotional,
                None,
            ))
        })
        .expect_err("edit archived");
    assert_eq!(edit_archived.code(), "validation_error");
}

#[test]
fn rejects_invalid_state_targets_and_records_audit_events() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "Character Validation");

    let mut missing_label = state_input(&fixture, None, "   ", CharacterStateKind::Emotional, None);
    missing_label.label = "   ".to_string();
    assert_eq!(
        fixture
            .service
            .with_session(|session| session.save_character_state(missing_label))
            .expect_err("empty label")
            .code(),
        "validation_error"
    );

    let mut wrong_entity = state_input(
        &fixture,
        None,
        "Out of place",
        CharacterStateKind::Emotional,
        None,
    );
    wrong_entity.entity_id = fixture.harbour_id.clone();
    assert_eq!(
        fixture
            .service
            .with_session(|session| session.save_character_state(wrong_entity))
            .expect_err("location state")
            .code(),
        "validation_error"
    );

    let mut missing_frame = state_input(
        &fixture,
        None,
        "Unframed",
        CharacterStateKind::Emotional,
        None,
    );
    missing_frame.frame_id = "missing-frame".to_string();
    assert_eq!(
        fixture
            .service
            .with_session(|session| session.save_character_state(missing_frame))
            .expect_err("missing frame")
            .code(),
        "validation_error"
    );

    let mut missing_timeline = state_input(
        &fixture,
        None,
        "Untimed",
        CharacterStateKind::Emotional,
        None,
    );
    missing_timeline.timeline_id = Some("missing-timeline".to_string());
    assert_eq!(
        fixture
            .service
            .with_session(|session| session.save_character_state(missing_timeline))
            .expect_err("missing timeline")
            .code(),
        "validation_error"
    );

    let mut missing_event = state_input(
        &fixture,
        None,
        "Unplaced",
        CharacterStateKind::Physical,
        None,
    );
    missing_event.event_id = Some("missing-event".to_string());
    assert_eq!(
        fixture
            .service
            .with_session(|session| session.save_character_state(missing_event))
            .expect_err("missing event")
            .code(),
        "validation_error"
    );

    let profile = fixture
        .service
        .with_session(|session| session.save_character_profile(profile_input(&fixture.actor_id)))
        .expect("profile");
    fixture
        .service
        .with_session(|session| {
            session.save_character_state(state_input(
                &fixture,
                None,
                "Grieving",
                CharacterStateKind::Emotional,
                None,
            ))
        })
        .expect("state");
    fixture
        .service
        .with_session(|session| {
            session.link_character_profile_evidence(profile_evidence_input(&profile.id, &fixture))
        })
        .expect("profile evidence");

    let events: Vec<String> = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                let mut statement = connection.prepare(
                    "SELECT event_type FROM audit_events
                     WHERE entity_type IN ('character_profile', 'character_state')
                     ORDER BY rowid ASC;",
                )?;
                let rows = statement
                    .query_map([], |row| row.get(0))?
                    .collect::<Result<Vec<String>, _>>()?;
                Ok(rows)
            })
        })
        .expect("audit rows");
    assert_eq!(
        events,
        vec![
            "character_profile.created",
            "character_state.created",
            "character_profile.evidence_linked",
        ]
    );
}

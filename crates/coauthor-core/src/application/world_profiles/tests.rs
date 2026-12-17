use std::path::Path;

use crate::application::project_service::ProjectService;
use crate::domain::narrative::{AnchorStatus, EntityKind};
use crate::dto::{
    CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateEntityInput,
    CreateProjectInput, UpdateEntityInput,
};

use super::*;

struct Fixture {
    service: ProjectService,
    document_id: String,
    revision_id: String,
    coast_id: String,
    harbour_id: String,
    guild_id: String,
    actor_id: String,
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
    let coast_id = create_entity(&service, "The coast", EntityKind::Location);
    let harbour_id = create_entity(&service, "The harbour", EntityKind::Location);
    let guild_id = create_entity(&service, "The harbour guild", EntityKind::Organization);
    let actor_id = create_entity(&service, "Anna", EntityKind::Character);
    Fixture {
        service,
        document_id: document.id,
        revision_id: revision.id,
        coast_id,
        harbour_id,
        guild_id,
        actor_id,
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

fn location_input(entity_id: &str, parent_entity_id: Option<&str>) -> CreateWorldProfileInput {
    CreateWorldProfileInput {
        entity_id: entity_id.to_string(),
        parent_entity_id: parent_entity_id.map(str::to_string),
        seat_entity_id: None,
        summary: Some("A quiet stretch of coast.".to_string()),
        details: Some("It floods in winter.".to_string()),
        founded_label: None,
        dissolved_label: None,
    }
}

fn organization_input(entity_id: &str, seat_entity_id: Option<&str>) -> CreateWorldProfileInput {
    CreateWorldProfileInput {
        entity_id: entity_id.to_string(),
        parent_entity_id: None,
        seat_entity_id: seat_entity_id.map(str::to_string),
        summary: Some("The guild that keeps the coast road.".to_string()),
        details: None,
        founded_label: Some("Year 12".to_string()),
        dissolved_label: None,
    }
}

fn evidence_input(profile_id: &str, fixture: &Fixture) -> LinkWorldProfileEvidenceInput {
    LinkWorldProfileEvidenceInput {
        profile_id: profile_id.to_string(),
        document_id: fixture.document_id.clone(),
        revision_id: fixture.revision_id.clone(),
        block_index: 0,
        char_start: Some(0),
        char_end: Some(11),
    }
}

#[test]
fn creates_hierarchies_reviews_evidence_and_marks_anchors_stale() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "World Tests");
    assert!(
        fixture
            .service
            .with_session(|session| session.get_world_profile(&fixture.harbour_id))
            .expect("empty profile")
            .is_none()
    );

    let coast = fixture
        .service
        .with_session(|session| {
            session.create_world_profile(location_input(&fixture.coast_id, None))
        })
        .expect("coast profile");
    let harbour = fixture
        .service
        .with_session(|session| {
            session
                .create_world_profile(location_input(&fixture.harbour_id, Some(&fixture.coast_id)))
        })
        .expect("harbour profile");
    assert_eq!(harbour.kind, WorldProfileKind::Location);
    assert_eq!(harbour.parent.as_ref().expect("parent").id, coast.entity.id);

    let guild = fixture
        .service
        .with_session(|session| {
            session.create_world_profile(organization_input(
                &fixture.guild_id,
                Some(&fixture.harbour_id),
            ))
        })
        .expect("guild profile");
    assert_eq!(guild.kind, WorldProfileKind::Organization);
    assert_eq!(guild.seat.as_ref().expect("seat").id, fixture.harbour_id);

    let linked = fixture
        .service
        .with_session(|session| {
            session.link_world_profile_evidence(evidence_input(&guild.id, &fixture))
        })
        .expect("profile evidence");
    assert_eq!(linked.evidence.len(), 1);
    assert_eq!(linked.evidence[0].excerpt, "The harbour");

    let duplicate = fixture
        .service
        .with_session(|session| {
            session.link_world_profile_evidence(evidence_input(&guild.id, &fixture))
        })
        .expect_err("duplicate evidence");
    assert_eq!(duplicate.code(), "validation_error");

    let unlinked = fixture
        .service
        .with_session(|session| {
            session.unlink_world_profile_evidence(&guild.id, &linked.evidence[0].id)
        })
        .expect("unlink evidence");
    assert!(unlinked.evidence.is_empty());
    let relinked = fixture
        .service
        .with_session(|session| {
            session.link_world_profile_evidence(evidence_input(&guild.id, &fixture))
        })
        .expect("relink evidence");
    assert_eq!(relinked.evidence.len(), 1);

    let reviewed = fixture
        .service
        .with_session(|session| {
            session.review_world_profile(ReviewWorldProfileInput {
                profile_id: guild.id.clone(),
                status: FactReviewStatus::Confirmed,
                note: Some("Matches the chapter.".to_string()),
            })
        })
        .expect("review");
    assert_eq!(reviewed.review_status, FactReviewStatus::Confirmed);
    assert_eq!(reviewed.review_note, "Matches the chapter.");
    assert!(reviewed.reviewed_at.is_some());

    let updated = fixture
        .service
        .with_session(|session| {
            session.update_world_profile(UpdateWorldProfileInput {
                profile_id: guild.id.clone(),
                parent_entity_id: None,
                seat_entity_id: Some(fixture.harbour_id.clone()),
                summary: Some("The guild still keeps the road.".to_string()),
                details: Some("Its seat is the harbour.".to_string()),
                founded_label: Some("Year 12".to_string()),
                dissolved_label: Some("Year 90".to_string()),
            })
        })
        .expect("update");
    assert_eq!(updated.review_status, FactReviewStatus::Unreviewed);
    assert!(updated.reviewed_at.is_none());
    assert_eq!(updated.evidence.len(), 1);

    let superseded = fixture
        .service
        .with_session(|session| {
            session.review_world_profile(ReviewWorldProfileInput {
                profile_id: guild.id.clone(),
                status: FactReviewStatus::Superseded,
                note: None,
            })
        })
        .expect("supersede");
    assert_eq!(superseded.review_status, FactReviewStatus::Superseded);
    let terminal = fixture
        .service
        .with_session(|session| {
            session.update_world_profile(UpdateWorldProfileInput {
                profile_id: guild.id.clone(),
                parent_entity_id: None,
                seat_entity_id: Some(fixture.harbour_id.clone()),
                summary: None,
                details: None,
                founded_label: None,
                dissolved_label: None,
            })
        })
        .expect_err("terminal profile");
    assert_eq!(terminal.code(), "validation_error");

    fixture
        .service
        .with_session(|session| {
            session.commit_revision(CommitRevisionInput {
                document_id: fixture.document_id.clone(),
                content_json: serde_json::json!({
                    "type": "doc",
                    "content": [
                        { "type": "paragraph", "content": [{ "type": "text", "text": "The guild has left the harbour." }] }
                    ]
                })
                .to_string(),
                base_revision_id: Some(fixture.revision_id.clone()),
                reason: "manual".to_string(),
            })
        })
        .expect("new revision");
    let stale = fixture
        .service
        .with_session(|session| session.get_world_profile(&fixture.guild_id))
        .expect("profile")
        .expect("active profile");
    assert_eq!(stale.evidence[0].status, AnchorStatus::Stale);
}

#[test]
fn enforces_relation_kind_lock_and_archive_rules() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "World Rules");

    let invalid_label = fixture
        .service
        .with_session(|session| {
            let mut input = location_input(&fixture.coast_id, None);
            input.founded_label = Some("x".repeat(201));
            session.create_world_profile(input)
        })
        .expect_err("invalid label");
    assert_eq!(invalid_label.code(), "validation_error");

    let invalid_details = fixture
        .service
        .with_session(|session| {
            let mut input = location_input(&fixture.coast_id, None);
            input.details = Some("bad\u{0}text".to_string());
            session.create_world_profile(input)
        })
        .expect_err("invalid details");
    assert_eq!(invalid_details.code(), "validation_error");

    let wrong_entity = fixture
        .service
        .with_session(|session| {
            session.create_world_profile(location_input(&fixture.actor_id, None))
        })
        .expect_err("character profile");
    assert_eq!(wrong_entity.code(), "validation_error");

    let coast = fixture
        .service
        .with_session(|session| {
            session.create_world_profile(location_input(&fixture.coast_id, None))
        })
        .expect("coast profile");
    let duplicate = fixture
        .service
        .with_session(|session| {
            session.create_world_profile(location_input(&fixture.coast_id, None))
        })
        .expect_err("second active profile");
    assert_eq!(duplicate.code(), "validation_error");

    let wrong_parent = fixture
        .service
        .with_session(|session| {
            session
                .create_world_profile(location_input(&fixture.harbour_id, Some(&fixture.guild_id)))
        })
        .expect_err("wrong parent kind");
    assert_eq!(wrong_parent.code(), "validation_error");

    let location_seat = fixture
        .service
        .with_session(|session| {
            let mut input = location_input(&fixture.harbour_id, Some(&fixture.coast_id));
            input.seat_entity_id = Some(fixture.coast_id.clone());
            session.create_world_profile(input)
        })
        .expect_err("location seat");
    assert_eq!(location_seat.code(), "validation_error");

    let bad_seat = fixture
        .service
        .with_session(|session| {
            session.create_world_profile(organization_input(
                &fixture.guild_id,
                Some(&fixture.actor_id),
            ))
        })
        .expect_err("non-location seat");
    assert_eq!(bad_seat.code(), "validation_error");

    let harbour = fixture
        .service
        .with_session(|session| {
            session
                .create_world_profile(location_input(&fixture.harbour_id, Some(&fixture.coast_id)))
        })
        .expect("harbour profile");
    let cycle = fixture
        .service
        .with_session(|session| {
            session.update_world_profile(UpdateWorldProfileInput {
                profile_id: coast.id.clone(),
                parent_entity_id: Some(fixture.harbour_id.clone()),
                seat_entity_id: None,
                summary: None,
                details: None,
                founded_label: None,
                dissolved_label: None,
            })
        })
        .expect_err("parent cycle");
    assert_eq!(cycle.code(), "validation_error");

    let locked = fixture
        .service
        .with_session(|session| {
            session.update_entity(UpdateEntityInput {
                entity_id: fixture.coast_id.clone(),
                name: "The coast".to_string(),
                kind: EntityKind::Organization,
                description: None,
            })
        })
        .expect_err("kind lock");
    assert_eq!(locked.code(), "validation_error");

    fixture
        .service
        .with_session(|session| session.archive_world_profile(&coast.id))
        .expect("archive profile");
    assert!(
        fixture
            .service
            .with_session(|session| session.get_world_profile(&fixture.coast_id))
            .expect("archived profile")
            .is_none()
    );
    fixture
        .service
        .with_session(|session| {
            session.update_entity(UpdateEntityInput {
                entity_id: fixture.coast_id.clone(),
                name: "The coast".to_string(),
                kind: EntityKind::Organization,
                description: None,
            })
        })
        .expect("kind change after archive");

    let org = fixture
        .service
        .with_session(|session| {
            session.create_world_profile(organization_input(
                &fixture.guild_id,
                Some(&fixture.harbour_id),
            ))
        })
        .expect("organization profile");
    fixture
        .service
        .with_session(|session| {
            session.link_world_profile_evidence(evidence_input(&org.id, &fixture))
        })
        .expect("evidence");
    fixture
        .service
        .with_session(|session| session.archive_world_profile(&org.id))
        .expect("archive org");
    let archived_evidence: i64 = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                connection
                    .query_row(
                        "SELECT COUNT(*) FROM world_profile_evidence WHERE project_id = ?1;",
                        params![session.manifest.project_id.to_string()],
                        |row| row.get(0),
                    )
                    .map_err(CoreError::from)
            })
        })
        .expect("archived evidence");
    assert_eq!(archived_evidence, 1);
    assert_eq!(harbour.parent.expect("harbour parent").id, fixture.coast_id);

    let actions: Vec<String> = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                let mut statement = connection.prepare(
                    "SELECT event_type FROM audit_events
                     WHERE event_type LIKE 'world_profile.%'
                     ORDER BY created_at, event_type;",
                )?;
                let rows = statement
                    .query_map([], |row| row.get(0))?
                    .collect::<Result<Vec<String>, _>>()?;
                Ok(rows)
            })
        })
        .expect("audit actions");
    assert!(actions.contains(&"world_profile.created".to_string()));
    assert!(actions.contains(&"world_profile.archived".to_string()));
    assert!(actions.contains(&"world_profile.evidence_linked".to_string()));
}

#[test]
fn keeps_world_profiles_inside_one_project() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "First World");
    let profile = fixture
        .service
        .with_session(|session| {
            session.create_world_profile(location_input(&fixture.coast_id, None))
        })
        .expect("profile");
    fixture.service.close_project().expect("close project");
    fixture
        .service
        .create_project(CreateProjectInput {
            parent_directory: directory.path().display().to_string(),
            name: "Second World".to_string(),
        })
        .expect("second project");

    let error = fixture
        .service
        .with_session(|session| session.get_world_profile(&fixture.coast_id))
        .expect_err("cross-project read");
    assert_eq!(error.code(), "validation_error");
    let error = fixture
        .service
        .with_session(|session| session.unlink_world_profile_evidence(&profile.id, "missing"))
        .expect_err("cross-project write");
    assert_eq!(error.code(), "validation_error");
}

use std::path::Path;

use crate::application::ProjectService;
use crate::domain::narrative::{EntityKind, FactFrame, FactReviewStatus, RelationshipDirection};
use crate::domain::world_transitions::{
    WorldTransitionBasis, WorldTransitionCategory, WorldTransitionCertainty,
    WorldTransitionDirectness, WorldTransitionTiming,
};
use crate::dto::{
    CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateEntityInput, CreateEventInput,
    CreateProjectInput, CreateSceneInput, CreateWorldProfileInput, LinkWorldProfileEvidenceInput,
    NarrativeOrder, ReviewWorldProfileInput, SaveLocationMapPlacementInput,
    SaveWorldTransitionInput,
};

use super::*;

struct Fixture {
    service: ProjectService,
    document_id: String,
    revision_id: String,
    frame_id: String,
    coast_id: String,
    harbour_id: String,
    road_id: String,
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
    let structure = service
        .with_session(|session| session.get_narrative_structure())
        .expect("structure");
    let coast_id = create_entity(&service, "The coast", EntityKind::Location);
    let harbour_id = create_entity(&service, "The harbour", EntityKind::Location);
    let road_id = create_entity(&service, "The inland road", EntityKind::Location);
    let guild_id = create_entity(&service, "The harbour guild", EntityKind::Organization);
    let actor_id = create_entity(&service, "Anna", EntityKind::Character);
    Fixture {
        service,
        document_id: document.id,
        revision_id: revision.id,
        frame_id: structure.default_frame_id,
        coast_id,
        harbour_id,
        road_id,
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

fn location_profile(
    entity_id: &str,
    parent_entity_id: Option<&str>,
    summary: &str,
) -> CreateWorldProfileInput {
    CreateWorldProfileInput {
        entity_id: entity_id.to_string(),
        parent_entity_id: parent_entity_id.map(str::to_string),
        seat_entity_id: None,
        summary: Some(summary.to_string()),
        details: Some("Details.".to_string()),
        founded_label: None,
        dissolved_label: None,
    }
}

fn org_profile(entity_id: &str, seat_entity_id: Option<&str>) -> CreateWorldProfileInput {
    CreateWorldProfileInput {
        entity_id: entity_id.to_string(),
        parent_entity_id: None,
        seat_entity_id: seat_entity_id.map(str::to_string),
        summary: Some("Keeps the coast road.".to_string()),
        details: None,
        founded_label: None,
        dissolved_label: None,
    }
}

fn build_map(service: &ProjectService) -> LocationMap {
    service
        .with_session(|session| session.get_location_map())
        .expect("location map")
}

fn location<'a>(map: &'a LocationMap, entity_id: &str) -> &'a LocationMapLocation {
    map.locations
        .iter()
        .find(|entry| entry.entity.id == entity_id)
        .expect("location")
}

#[test]
fn derives_regions_inheritance_links_and_evidence() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "Location Map");
    let coast = fixture
        .service
        .with_session(|session| {
            session.create_world_profile(location_profile(&fixture.coast_id, None, "The coast."))
        })
        .expect("coast profile");
    fixture
        .service
        .with_session(|session| {
            session.create_world_profile(location_profile(
                &fixture.harbour_id,
                Some(&fixture.coast_id),
                "The harbour.",
            ))
        })
        .expect("harbour profile");
    fixture
        .service
        .with_session(|session| {
            session.create_world_profile(location_profile(
                &fixture.road_id,
                Some(&fixture.harbour_id),
                "The road.",
            ))
        })
        .expect("road profile");
    fixture
        .service
        .with_session(|session| {
            session.create_world_profile(org_profile(&fixture.guild_id, Some(&fixture.harbour_id)))
        })
        .expect("org profile");
    fixture
        .service
        .with_session(|session| {
            session.link_world_profile_evidence(LinkWorldProfileEvidenceInput {
                profile_id: coast.id.clone(),
                document_id: fixture.document_id.clone(),
                revision_id: fixture.revision_id.clone(),
                block_index: 0,
                char_start: None,
                char_end: None,
            })
        })
        .expect("evidence");
    fixture
        .service
        .with_session(|session| {
            session.review_world_profile(ReviewWorldProfileInput {
                profile_id: coast.id.clone(),
                status: FactReviewStatus::Confirmed,
                note: Some("Checked.".to_string()),
            })
        })
        .expect("review");

    let scene = fixture
        .service
        .with_session(|session| {
            session.create_scene(CreateSceneInput {
                document_id: fixture.document_id.clone(),
                revision_id: fixture.revision_id.clone(),
                start_block: 0,
                end_block: 0,
                title: "Arrival".to_string(),
                summary: None,
                frame_id: fixture.frame_id.clone(),
                timeline_id: None,
                location_entity_id: Some(fixture.harbour_id.clone()),
                order: NarrativeOrder {
                    story_order: Some(1),
                    reveal_order: None,
                    manuscript_order: Some(1),
                },
            })
        })
        .expect("scene");
    let event = fixture
        .service
        .with_session(|session| {
            session.create_event(CreateEventInput {
                title: "The tide turns".to_string(),
                summary: None,
                frame_id: fixture.frame_id.clone(),
                timeline_id: None,
                location_entity_id: Some(fixture.harbour_id.clone()),
                time_label: None,
                valid_from: None,
                valid_to: None,
                order: NarrativeOrder {
                    story_order: Some(1),
                    reveal_order: None,
                    manuscript_order: Some(1),
                },
            })
        })
        .expect("event");
    fixture
        .service
        .with_session(|session| {
            session.save_world_transition(SaveWorldTransitionInput {
                transition_id: None,
                affected_entity_id: fixture.harbour_id.clone(),
                event_id: event.id.clone(),
                frame_id: fixture.frame_id.clone(),
                timeline_id: None,
                prior_state: "Quiet".to_string(),
                new_state: "Flooded".to_string(),
                timing: WorldTransitionTiming::Immediate,
                consequence_category: WorldTransitionCategory::Environmental,
                directness: WorldTransitionDirectness::Direct,
                basis: WorldTransitionBasis::Explicit,
                certainty: WorldTransitionCertainty::Certain,
                valid_from: None,
                valid_to: None,
            })
        })
        .expect("transition");

    let map = build_map(&fixture.service);
    assert_eq!(map.locations.len(), 3);
    let coast_entry = location(&map, &fixture.coast_id);
    assert_eq!(coast_entry.effective_region.as_deref(), Some("The coast"));
    assert!(coast_entry.explicit_region.is_none());
    assert_eq!(coast_entry.depth, 0);
    assert_eq!(coast_entry.path.len(), 1);
    assert_eq!(coast_entry.children.len(), 1);
    assert_eq!(coast_entry.children[0].id, fixture.harbour_id);
    assert_eq!(
        coast_entry
            .profile
            .as_ref()
            .expect("profile")
            .evidence
            .len(),
        1
    );
    assert_eq!(
        coast_entry.profile.as_ref().expect("profile").review_status,
        FactReviewStatus::Confirmed
    );

    let harbour_entry = location(&map, &fixture.harbour_id);
    assert_eq!(harbour_entry.effective_region.as_deref(), Some("The coast"));
    assert_eq!(harbour_entry.depth, 1);
    assert_eq!(
        harbour_entry
            .path
            .iter()
            .map(|entry| entry.name.as_str())
            .collect::<Vec<_>>(),
        vec!["The coast", "The harbour"]
    );
    assert_eq!(
        harbour_entry.parent.as_ref().expect("parent").id,
        fixture.coast_id
    );
    assert_eq!(harbour_entry.children.len(), 1);
    assert_eq!(harbour_entry.children[0].id, fixture.road_id);
    assert_eq!(harbour_entry.organizations.len(), 1);
    assert_eq!(harbour_entry.organizations[0].id, fixture.guild_id);
    assert_eq!(harbour_entry.scenes.len(), 1);
    assert_eq!(harbour_entry.scenes[0].id, scene.id);
    assert_eq!(harbour_entry.scenes[0].document_id, fixture.document_id);
    assert_eq!(harbour_entry.events.len(), 1);
    assert_eq!(harbour_entry.events[0].id, event.id);
    assert_eq!(harbour_entry.transitions.len(), 1);
    assert_eq!(harbour_entry.transitions[0].new_state, "Flooded");

    let road_entry = location(&map, &fixture.road_id);
    assert_eq!(road_entry.effective_region.as_deref(), Some("The coast"));
    assert_eq!(road_entry.depth, 2);
    assert_eq!(road_entry.path.len(), 3);

    let again = build_map(&fixture.service);
    assert_eq!(
        serde_json::to_value(&map).expect("json"),
        serde_json::to_value(&again).expect("json"),
        "map reads are deterministic"
    );
}

#[test]
fn saves_overrides_clears_and_never_changes_source_records() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "Placement Rules");
    fixture
        .service
        .with_session(|session| {
            session.create_world_profile(location_profile(&fixture.coast_id, None, "The coast."))
        })
        .expect("coast profile");
    fixture
        .service
        .with_session(|session| {
            session.create_world_profile(location_profile(
                &fixture.harbour_id,
                Some(&fixture.coast_id),
                "The harbour.",
            ))
        })
        .expect("harbour profile");

    let before_entities = fixture
        .service
        .with_session(|session| {
            session.list_entities(crate::dto::EntityFilter {
                query: None,
                kind: None,
            })
        })
        .expect("entities");
    let before_profiles = fixture
        .service
        .with_session(|session| session.get_world_profile(&fixture.harbour_id))
        .expect("profile");

    let saved = fixture
        .service
        .with_session(|session| {
            session.save_location_map_placement(SaveLocationMapPlacementInput {
                entity_id: fixture.harbour_id.clone(),
                region_label: "  The   North Coast  ".to_string(),
            })
        })
        .expect("save placement");
    assert_eq!(saved.region_label, "The North Coast");
    let map = build_map(&fixture.service);
    let harbour = location(&map, &fixture.harbour_id);
    assert_eq!(harbour.explicit_region.as_deref(), Some("The North Coast"));
    assert_eq!(harbour.effective_region.as_deref(), Some("The North Coast"));

    let updated = fixture
        .service
        .with_session(|session| {
            session.save_location_map_placement(SaveLocationMapPlacementInput {
                entity_id: fixture.harbour_id.clone(),
                region_label: "The South Coast".to_string(),
            })
        })
        .expect("update placement");
    assert_eq!(updated.region_label, "The South Coast");
    assert_eq!(updated.created_at, saved.created_at);

    fixture
        .service
        .with_session(|session| session.clear_location_map_placement(&fixture.harbour_id))
        .expect("clear placement");
    let map = build_map(&fixture.service);
    let harbour = location(&map, &fixture.harbour_id);
    assert!(harbour.explicit_region.is_none());
    assert_eq!(harbour.effective_region.as_deref(), Some("The coast"));

    let clear_again = fixture
        .service
        .with_session(|session| session.clear_location_map_placement(&fixture.harbour_id))
        .expect_err("clear without placement");
    assert_eq!(clear_again.code(), "validation_error");

    let after_entities = fixture
        .service
        .with_session(|session| {
            session.list_entities(crate::dto::EntityFilter {
                query: None,
                kind: None,
            })
        })
        .expect("entities");
    let after_profiles = fixture
        .service
        .with_session(|session| session.get_world_profile(&fixture.harbour_id))
        .expect("profile");
    assert_eq!(
        serde_json::to_value(&before_entities).expect("json"),
        serde_json::to_value(&after_entities).expect("json")
    );
    assert_eq!(
        serde_json::to_value(&before_profiles).expect("json"),
        serde_json::to_value(&after_profiles).expect("json")
    );

    let actions: Vec<String> = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                let mut statement = connection.prepare(
                    "SELECT event_type FROM audit_events
                     WHERE event_type LIKE 'location_map.%'
                     ORDER BY created_at, event_type;",
                )?;
                let rows = statement
                    .query_map([], |row| row.get(0))?
                    .collect::<Result<Vec<String>, _>>()?;
                Ok(rows)
            })
        })
        .expect("audit actions");
    assert!(actions.contains(&"location_map.placement_saved".to_string()));
    assert!(actions.contains(&"location_map.placement_cleared".to_string()));
}

#[test]
fn validates_targets_and_isolates_projects() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "First Map");
    for (entity_id, label) in [
        (fixture.actor_id.clone(), "North"),
        (fixture.guild_id.clone(), "North"),
        ("missing".to_string(), "North"),
    ] {
        let error = fixture
            .service
            .with_session(|session| {
                session.save_location_map_placement(SaveLocationMapPlacementInput {
                    entity_id,
                    region_label: label.to_string(),
                })
            })
            .expect_err("invalid target");
        assert_eq!(error.code(), "validation_error");
    }
    let empty = fixture
        .service
        .with_session(|session| {
            session.save_location_map_placement(SaveLocationMapPlacementInput {
                entity_id: fixture.harbour_id.clone(),
                region_label: "   ".to_string(),
            })
        })
        .expect_err("empty region");
    assert_eq!(empty.code(), "validation_error");
    let too_long = fixture
        .service
        .with_session(|session| {
            session.save_location_map_placement(SaveLocationMapPlacementInput {
                entity_id: fixture.harbour_id.clone(),
                region_label: "x".repeat(81),
            })
        })
        .expect_err("long region");
    assert_eq!(too_long.code(), "validation_error");

    fixture
        .service
        .with_session(|session| {
            session.save_location_map_placement(SaveLocationMapPlacementInput {
                entity_id: fixture.harbour_id.clone(),
                region_label: "North".to_string(),
            })
        })
        .expect("placement");
    fixture
        .service
        .with_session(|session| session.archive_entity(&fixture.harbour_id))
        .expect("archive location");
    let archived = fixture
        .service
        .with_session(|session| {
            session.save_location_map_placement(SaveLocationMapPlacementInput {
                entity_id: fixture.harbour_id.clone(),
                region_label: "North".to_string(),
            })
        })
        .expect_err("archived location");
    assert_eq!(archived.code(), "validation_error");
    let map = build_map(&fixture.service);
    assert!(
        !map.locations
            .iter()
            .any(|entry| entry.entity.id == fixture.harbour_id)
    );

    fixture.service.close_project().expect("close");
    fixture
        .service
        .create_project(CreateProjectInput {
            parent_directory: directory.path().display().to_string(),
            name: "Second Map".to_string(),
        })
        .expect("second project");
    let second = build_map(&fixture.service);
    assert!(second.locations.is_empty());
    let cross = fixture
        .service
        .with_session(|session| {
            session.save_location_map_placement(SaveLocationMapPlacementInput {
                entity_id: fixture.coast_id.clone(),
                region_label: "North".to_string(),
            })
        })
        .expect_err("cross-project location");
    assert_eq!(cross.code(), "validation_error");
}

#[test]
fn orders_no_region_last_and_handles_missing_profiles() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "Ordering");
    let map = build_map(&fixture.service);
    let names = map
        .locations
        .iter()
        .map(|entry| entry.entity.name.as_str())
        .collect::<Vec<_>>();
    assert_eq!(names, vec!["The coast", "The harbour", "The inland road"]);
    let road = location(&map, &fixture.road_id);
    assert!(road.profile.is_none());
    assert_eq!(road.effective_region.as_deref(), Some("The inland road"));
    assert_eq!(road.depth, 0);
    let _ = (FactFrame::Objective, RelationshipDirection::Directed);
}

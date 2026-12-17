use std::path::Path;

use crate::application::project_service::ProjectService;
use crate::domain::narrative::{EntityKind, FactReviewStatus};
use crate::domain::narrative_structure::TimelineKind;
use crate::domain::world_rules::{
    WorldRuleCertainty, WorldRuleKind, WorldRuleScope, WorldRuleSuggestionKind,
};
use crate::domain::world_transitions::{
    WorldTransitionBasis, WorldTransitionCategory, WorldTransitionCertainty,
    WorldTransitionDirectness, WorldTransitionTiming,
};
use crate::dto::{
    CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateEntityInput, CreateEventInput,
    CreateNarrativeTimelineInput, CreateProjectInput, LinkWorldRuleEvidenceInput, NarrativeOrder,
    ReviewWorldRuleInput, SaveWorldRuleExceptionInput, SaveWorldRuleInput,
    SaveWorldRuleInterpretationInput, SaveWorldTransitionInput,
};

struct Fixture {
    service: ProjectService,
    document_id: String,
    revision_id: String,
    entity_id: String,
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
    Fixture {
        service,
        document_id: document.id,
        revision_id: revision.id,
        entity_id,
        frame_id,
        timeline_id: timeline.id,
        event_id: event.id,
    }
}

fn rule_input(fixture: &Fixture) -> SaveWorldRuleInput {
    SaveWorldRuleInput {
        rule_id: None,
        title: "Tidal law".to_string(),
        statement: "Trade stops while the storm warning flies.".to_string(),
        kind: WorldRuleKind::Legal,
        scope: WorldRuleScope::Global,
        scope_entity_id: None,
        scope_custom_text: None,
        frame_id: fixture.frame_id.clone(),
        timeline_id: Some(fixture.timeline_id.clone()),
        certainty: WorldRuleCertainty::Likely,
        valid_from: Some("2024-01-01".to_string()),
        valid_to: None,
    }
}

fn transition_input(fixture: &Fixture, basis: WorldTransitionBasis) -> SaveWorldTransitionInput {
    SaveWorldTransitionInput {
        transition_id: None,
        affected_entity_id: fixture.entity_id.clone(),
        event_id: fixture.event_id.clone(),
        frame_id: fixture.frame_id.clone(),
        timeline_id: Some(fixture.timeline_id.clone()),
        prior_state: "Open".to_string(),
        new_state: "Closed".to_string(),
        timing: WorldTransitionTiming::Immediate,
        consequence_category: WorldTransitionCategory::Economic,
        directness: WorldTransitionDirectness::Direct,
        basis,
        certainty: WorldTransitionCertainty::Certain,
        valid_from: Some("2024-02-01".to_string()),
        valid_to: None,
    }
}

#[test]
fn saves_scopes_reviews_children_evidence_and_audits() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path(), "Rules");
    let base = rule_input(&fixture);
    let created = fixture
        .service
        .with_session(|session| session.save_world_rule(base.clone()))
        .expect("rule");
    assert_eq!(created.review_status, FactReviewStatus::Unreviewed);
    assert_eq!(created.scope, WorldRuleScope::Global);

    let mut entity_rule = base.clone();
    entity_rule.title = "Harbour law".to_string();
    entity_rule.scope = WorldRuleScope::Entity;
    entity_rule.scope_entity_id = Some(fixture.entity_id.clone());
    let entity_rule = fixture
        .service
        .with_session(|session| session.save_world_rule(entity_rule))
        .expect("entity rule");
    assert_eq!(entity_rule.scope_entity_name.as_deref(), Some("Harbour"));

    let mut custom_rule = base.clone();
    custom_rule.title = "Custom law".to_string();
    custom_rule.scope = WorldRuleScope::Custom;
    custom_rule.scope_custom_text = Some("Only beyond the reef".to_string());
    assert!(
        fixture
            .service
            .with_session(|session| session.save_world_rule(custom_rule))
            .is_ok()
    );

    let mut invalid_global = base.clone();
    invalid_global.scope_custom_text = Some("Bad".to_string());
    let mut invalid_entity = base.clone();
    invalid_entity.scope = WorldRuleScope::Entity;
    let mut invalid_custom = base.clone();
    invalid_custom.scope = WorldRuleScope::Custom;
    let mut blank = base.clone();
    blank.statement = "   ".to_string();
    let mut bad_frame = base.clone();
    bad_frame.frame_id = "missing".to_string();
    for input in [
        invalid_global,
        invalid_entity,
        invalid_custom,
        blank,
        bad_frame,
    ] {
        assert!(
            fixture
                .service
                .with_session(|session| session.save_world_rule(input))
                .is_err()
        );
    }

    let reviewed = fixture
        .service
        .with_session(|session| {
            session.review_world_rule(ReviewWorldRuleInput {
                rule_id: created.id.clone(),
                status: FactReviewStatus::Confirmed,
                note: Some("Checked".to_string()),
            })
        })
        .expect("review");
    assert_eq!(reviewed.review_status, FactReviewStatus::Confirmed);

    let exception = fixture
        .service
        .with_session(|session| {
            session.save_world_rule_exception(SaveWorldRuleExceptionInput {
                exception_id: None,
                rule_id: created.id.clone(),
                description: "The harbourmaster may grant passage.".to_string(),
                scope_entity_id: Some(fixture.entity_id.clone()),
                event_id: Some(fixture.event_id.clone()),
                valid_from: Some("2024-01-15".to_string()),
                valid_to: None,
            })
        })
        .expect("exception");
    assert_eq!(exception.exceptions.len(), 1);
    assert_eq!(exception.review_status, FactReviewStatus::Unreviewed);

    let exception_edit = SaveWorldRuleExceptionInput {
        exception_id: Some(exception.exceptions[0].id.clone()),
        rule_id: created.id.clone(),
        description: "Updated exception".to_string(),
        scope_entity_id: None,
        event_id: None,
        valid_from: None,
        valid_to: None,
    };
    let edited = fixture
        .service
        .with_session(|session| session.save_world_rule_exception(exception_edit.clone()))
        .expect("edit exception");
    assert_eq!(edited.exceptions[0].description, "Updated exception");

    fixture
        .service
        .with_session(|session| {
            session.review_world_rule(ReviewWorldRuleInput {
                rule_id: created.id.clone(),
                status: FactReviewStatus::Confirmed,
                note: None,
            })
        })
        .expect("confirm again");
    let interpretation = fixture
        .service
        .with_session(|session| {
            session.save_world_rule_interpretation(SaveWorldRuleInterpretationInput {
                interpretation_id: None,
                rule_id: created.id.clone(),
                label: "Guild reading".to_string(),
                interpretation: "Warnings include incoming storms.".to_string(),
                source_entity_id: Some(fixture.entity_id.clone()),
                certainty: WorldRuleCertainty::Disputed,
            })
        })
        .expect("interpretation");
    assert_eq!(interpretation.interpretations.len(), 1);
    assert_eq!(interpretation.review_status, FactReviewStatus::Unreviewed);

    let evidence = fixture
        .service
        .with_session(|session| {
            session.link_world_rule_evidence(LinkWorldRuleEvidenceInput {
                rule_id: created.id.clone(),
                document_id: fixture.document_id.clone(),
                revision_id: fixture.revision_id.clone(),
                block_index: 0,
                char_start: Some(0),
                char_end: Some(7),
            })
        })
        .expect("evidence");
    assert_eq!(evidence.evidence.len(), 1);
    assert_eq!(evidence.evidence[0].excerpt, "The har");
    let evidence_id = evidence.evidence[0].id.clone();
    let duplicate = fixture.service.with_session(|session| {
        session.link_world_rule_evidence(LinkWorldRuleEvidenceInput {
            rule_id: created.id.clone(),
            document_id: fixture.document_id.clone(),
            revision_id: fixture.revision_id.clone(),
            block_index: 0,
            char_start: Some(0),
            char_end: Some(7),
        })
    });
    assert!(duplicate.is_err());

    let archived_exception = fixture
        .service
        .with_session(|session| session.archive_world_rule_exception(&edited.exceptions[0].id))
        .expect("archive exception");
    assert!(archived_exception.exceptions.is_empty());
    let unlinked = fixture
        .service
        .with_session(|session| session.unlink_world_rule_evidence(&created.id, &evidence_id))
        .expect("unlink");
    assert!(unlinked.evidence.is_empty());

    let mut locked = base.clone();
    locked.rule_id = Some(created.id.clone());
    fixture
        .service
        .with_session(|session| session.archive_world_rule(&created.id))
        .expect("archive rule");
    assert!(
        fixture
            .service
            .with_session(|session| session.save_world_rule(locked))
            .is_err()
    );
    assert!(
        fixture
            .service
            .with_session(|session| session.save_world_rule_exception(exception_edit))
            .is_err()
    );
    assert!(
        fixture
            .service
            .with_session(|session| session
                .archive_world_rule_interpretation(&interpretation.interpretations[0].id))
            .is_err()
    );

    let audit_count: i64 = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM audit_events WHERE event_type LIKE 'world_rule%';",
                    [],
                    |row| row.get(0),
                )?)
            })
        })
        .expect("audit");
    assert!(audit_count >= 5);
}

#[test]
fn suggestions_are_advisory_and_cover_missing_rules_and_exceptions() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path(), "Suggestions");
    let explicit = fixture
        .service
        .with_session(|session| {
            session
                .save_world_transition(transition_input(&fixture, WorldTransitionBasis::Explicit))
        })
        .expect("explicit");
    let deterministic = fixture
        .service
        .with_session(|session| {
            session.save_world_transition(transition_input(
                &fixture,
                WorldTransitionBasis::Deterministic,
            ))
        })
        .expect("deterministic");

    let before = fixture
        .service
        .with_session(|session| session.list_world_rule_suggestions(Some(&fixture.entity_id), None))
        .expect("suggestions");
    assert_eq!(before.len(), 1);
    assert_eq!(before[0].transition_id, deterministic.id);
    assert_eq!(before[0].kind, WorldRuleSuggestionKind::NoMatchingRule);
    assert_ne!(before[0].transition_id, explicit.id);

    let rule = fixture
        .service
        .with_session(|session| session.save_world_rule(rule_input(&fixture)))
        .expect("rule");
    let matched = fixture
        .service
        .with_session(|session| session.list_world_rule_suggestions(Some(&fixture.entity_id), None))
        .expect("suggestions");
    assert!(matched.is_empty());

    let with_exception = fixture
        .service
        .with_session(|session| {
            session.save_world_rule_exception(SaveWorldRuleExceptionInput {
                exception_id: None,
                rule_id: rule.id.clone(),
                description: "Storm warning does not apply to relief ships.".to_string(),
                scope_entity_id: Some(fixture.entity_id.clone()),
                event_id: Some(fixture.event_id.clone()),
                valid_from: None,
                valid_to: None,
            })
        })
        .expect("exception");
    let noted = fixture
        .service
        .with_session(|session| session.list_world_rule_suggestions(Some(&fixture.entity_id), None))
        .expect("suggestions");
    assert_eq!(noted.len(), 1);
    assert_eq!(noted[0].kind, WorldRuleSuggestionKind::PossibleException);
    assert_eq!(noted[0].rule_id.as_deref(), Some(rule.id.as_str()));
    assert!(noted[0].message.contains("Possible exception"));

    let transitions = fixture
        .service
        .with_session(|session| session.list_world_transitions(Some(&fixture.entity_id), None))
        .expect("transitions unchanged");
    assert_eq!(transitions.len(), 2);
    assert_eq!(with_exception.review_status, FactReviewStatus::Unreviewed);

    fixture
        .service
        .with_session(|session| {
            session.review_world_rule(ReviewWorldRuleInput {
                rule_id: rule.id.clone(),
                status: FactReviewStatus::Rejected,
                note: None,
            })
        })
        .expect("reject rule");
    let rejected = fixture
        .service
        .with_session(|session| session.list_world_rule_suggestions(Some(&fixture.entity_id), None))
        .expect("suggestions");
    assert_eq!(rejected.len(), 1);
    assert_eq!(rejected[0].kind, WorldRuleSuggestionKind::NoMatchingRule);
}

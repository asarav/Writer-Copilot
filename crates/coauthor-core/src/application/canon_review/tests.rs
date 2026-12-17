use std::path::Path;

use crate::application::project_service::ProjectService;
use crate::domain::knowledge::{CharacterKnowledgeAccuracy, CharacterKnowledgeStance};
use crate::domain::meaning::MeaningRecordKind;
use crate::domain::narrative::{EntityKind, FactFrame, FactReviewStatus, FactValueType};
use crate::domain::world_rules::WorldRuleCertainty;
use crate::dto::{
    CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateEntityInput, CreateFactInput,
    CreateProjectInput, LinkMeaningRecordEvidenceInput, ListCanonReviewItemsInput, ReviewFactInput,
    ReviewMeaningRecordInput, SaveCharacterKnowledgeInput, SaveMeaningRecordInput,
};

struct Fixture {
    service: ProjectService,
    document_id: String,
    revision_id: String,
    frame_id: String,
    entity_id: String,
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
    Fixture {
        service,
        document_id: document.id,
        revision_id: revision.id,
        frame_id,
        entity_id,
    }
}

fn meaning_input(fixture: &Fixture, title: &str) -> SaveMeaningRecordInput {
    SaveMeaningRecordInput {
        meaning_record_id: None,
        kind: MeaningRecordKind::Theme,
        title: title.to_string(),
        statement: "The story is about return.".to_string(),
        labels: vec![],
        frame_id: fixture.frame_id.clone(),
        timeline_id: None,
        valid_from: None,
        valid_to: None,
        certainty: WorldRuleCertainty::Certain,
        targets: vec![],
    }
}

#[test]
fn canon_summary_and_items_aggregate_review_stale_continuity_and_conflicts_without_writes() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path(), "Canon");

    let unconfirmed = fixture
        .service
        .with_session(|session| session.save_meaning_record(meaning_input(&fixture, "Return")))
        .expect("unconfirmed meaning");
    let deferred = fixture
        .service
        .with_session(|session| session.save_meaning_record(meaning_input(&fixture, "Exile")))
        .expect("deferred meaning");
    fixture
        .service
        .with_session(|session| {
            session.review_meaning_record(ReviewMeaningRecordInput {
                meaning_record_id: deferred.id.clone(),
                status: FactReviewStatus::Deferred,
                note: None,
            })
        })
        .expect("defer");

    // Link evidence against the original revision, then commit another revision to make it stale.
    fixture
        .service
        .with_session(|session| {
            session.link_meaning_record_evidence(LinkMeaningRecordEvidenceInput {
                meaning_record_id: unconfirmed.id.clone(),
                document_id: fixture.document_id.clone(),
                revision_id: fixture.revision_id.clone(),
                block_index: 0,
                char_start: None,
                char_end: None,
            })
        })
        .expect("link evidence");
    fixture
        .service
        .with_session(|session| {
            session.commit_revision(CommitRevisionInput {
                document_id: fixture.document_id.clone(),
                content_json: serde_json::json!({
                    "type": "doc",
                    "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Everything changed."}]}]
                })
                .to_string(),
                base_revision_id: Some(fixture.revision_id.clone()),
                reason: "manual".to_string(),
            })
        })
        .expect("second revision");

    // A character with conflicting knowledge claims.
    let character_id = fixture
        .service
        .with_session(|session| {
            session.create_entity(CreateEntityInput {
                name: "Mara".to_string(),
                kind: EntityKind::Character,
                description: None,
            })
        })
        .expect("character")
        .id;
    fixture
        .service
        .with_session(|session| {
            session.save_character_knowledge(SaveCharacterKnowledgeInput {
                knowledge_id: None,
                entity_id: character_id.clone(),
                claim: "The boat sank".to_string(),
                stance: CharacterKnowledgeStance::Knows,
                accuracy: CharacterKnowledgeAccuracy::Accurate,
                frame_id: fixture.frame_id.clone(),
                timeline_id: None,
                event_id: None,
                time_label: None,
                valid_from: None,
                valid_to: None,
            })
        })
        .expect("knowledge 1");
    fixture
        .service
        .with_session(|session| {
            session.save_character_knowledge(SaveCharacterKnowledgeInput {
                knowledge_id: None,
                entity_id: character_id.clone(),
                claim: "The boat sank".to_string(),
                stance: CharacterKnowledgeStance::Misunderstands,
                accuracy: CharacterKnowledgeAccuracy::Inaccurate,
                frame_id: fixture.frame_id.clone(),
                timeline_id: None,
                event_id: None,
                time_label: None,
                valid_from: None,
                valid_to: None,
            })
        })
        .expect("knowledge 2");

    // Two confirmed contradictory facts produce an open continuity finding.
    let first_fact = fixture
        .service
        .with_session(|session| {
            session.create_fact(CreateFactInput {
                subject_entity_id: fixture.entity_id.clone(),
                predicate: "status".to_string(),
                object_entity_id: None,
                object_value: Some("open".to_string()),
                value_type: FactValueType::Text,
                frame: FactFrame::Objective,
                timeline: None,
                valid_from: None,
                valid_to: None,
                temporal_note: None,
                confidence: None,
            })
        })
        .expect("fact 1");
    let second_fact = fixture
        .service
        .with_session(|session| {
            session.create_fact(CreateFactInput {
                subject_entity_id: fixture.entity_id.clone(),
                predicate: "status".to_string(),
                object_entity_id: None,
                object_value: Some("closed".to_string()),
                value_type: FactValueType::Text,
                frame: FactFrame::Objective,
                timeline: None,
                valid_from: None,
                valid_to: None,
                temporal_note: None,
                confidence: None,
            })
        })
        .expect("fact 2");
    for fact_id in [&first_fact.id, &second_fact.id] {
        fixture
            .service
            .with_session(|session| {
                session.review_fact(ReviewFactInput {
                    fact_id: fact_id.clone(),
                    status: FactReviewStatus::Confirmed,
                    note: None,
                })
            })
            .expect("confirm fact");
    }
    fixture
        .service
        .with_session(|session| session.scan_continuity())
        .expect("scan");

    let before: i64 = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT (SELECT COUNT(*) FROM meaning_records) + (SELECT COUNT(*) FROM narrative_facts);",
                    [],
                    |row| row.get(0),
                )?)
            })
        })
        .expect("counts");

    let summary = fixture
        .service
        .with_session(|session| session.get_canon_review_summary())
        .expect("summary");
    assert!(summary.counts.unreviewed >= 1);
    assert!(summary.counts.deferred >= 1);
    assert!(summary.counts.open_continuity >= 1);
    assert!(summary.counts.knowledge_conflict >= 1);
    assert!(summary.counts.stale_evidence >= 1);
    assert_eq!(
        summary.counts.total,
        summary.counts.unreviewed
            + summary.counts.deferred
            + summary.counts.stale_evidence
            + summary.counts.open_continuity
            + summary.counts.knowledge_conflict
    );
    assert_eq!(summary.categories.len(), 12);
    let meaning_counts = summary
        .categories
        .iter()
        .find(|entry| entry.category.as_str() == "meaning_records")
        .expect("meaning category");
    assert!(meaning_counts.counts.unreviewed >= 1);

    let all = fixture
        .service
        .with_session(|session| {
            session.list_canon_review_items(ListCanonReviewItemsInput::default())
        })
        .expect("items");
    assert_eq!(all.total as usize, all.items.len());
    assert!(
        all.items
            .iter()
            .any(|item| item.issue.as_str() == "open_continuity")
    );
    assert!(
        all.items
            .iter()
            .any(|item| item.issue.as_str() == "knowledge_conflict")
    );
    assert!(
        all.items
            .iter()
            .any(|item| item.issue.as_str() == "deferred")
    );

    let page = fixture
        .service
        .with_session(|session| {
            session.list_canon_review_items(ListCanonReviewItemsInput {
                limit: Some(1),
                offset: Some(1),
                ..Default::default()
            })
        })
        .expect("page");
    assert_eq!(page.items.len(), 1);
    assert_eq!(page.limit, 1);
    assert_eq!(page.offset, 1);
    assert!(page.has_more);

    let filtered = fixture
        .service
        .with_session(|session| {
            session.list_canon_review_items(ListCanonReviewItemsInput {
                filter: Some(crate::dto::CanonReviewIssue::OpenContinuity),
                ..Default::default()
            })
        })
        .expect("filtered");
    assert!(!filtered.items.is_empty());
    assert!(
        filtered
            .items
            .iter()
            .all(|item| item.issue.as_str() == "open_continuity")
    );
    assert!(
        filtered
            .items
            .iter()
            .all(|item| item.category.as_str() == "continuity")
    );

    let after: i64 = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT (SELECT COUNT(*) FROM meaning_records) + (SELECT COUNT(*) FROM narrative_facts);",
                    [],
                    |row| row.get(0),
                )?)
            })
        })
        .expect("counts after");
    assert_eq!(before, after);
}

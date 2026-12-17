use std::path::Path;

use serde_json::{Value, json};

use super::*;
use crate::application::project_service::ProjectService;
use crate::domain::entity_mentions::MentionStatus;
use crate::domain::narrative::EntityKind;
use crate::dto::{
    CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateEntityInput,
    CreateProjectInput, DialogueResolutionAction, MentionResolutionAction,
    ResolveDialogueAttributionInput, ResolveEntityMentionInput,
};

struct Fixture {
    service: ProjectService,
    document_id: String,
}

fn setup(directory: &Path) -> Fixture {
    let service = ProjectService::new(directory.join("app-data"), "0.1.0-test").expect("service");
    service
        .create_project(CreateProjectInput {
            parent_directory: directory.display().to_string(),
            name: "Review Queue Tests".to_string(),
        })
        .expect("project");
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
                title: "The Harbour".to_string(),
            })
        })
        .expect("document");
    Fixture {
        service,
        document_id: document.id,
    }
}

fn paragraph(text: &str) -> Value {
    json!({
        "type": "paragraph",
        "content": [{ "type": "text", "text": text }]
    })
}

fn heading(text: &str) -> Value {
    json!({
        "type": "heading",
        "attrs": { "level": 2 },
        "content": [{ "type": "text", "text": text }]
    })
}

fn commit(fixture: &Fixture, blocks: Vec<Value>) -> String {
    let json = serde_json::to_string(&json!({ "type": "doc", "content": blocks })).expect("json");
    fixture
        .service
        .with_session(|session| {
            let base = session
                .list_revisions(&fixture.document_id)
                .ok()
                .and_then(|revisions| revisions.first().map(|revision| revision.id.clone()));
            session.commit_revision(CommitRevisionInput {
                document_id: fixture.document_id.clone(),
                content_json: json,
                base_revision_id: base,
                reason: "manual".to_string(),
            })
        })
        .expect("commit")
        .id
}

fn entity(fixture: &Fixture, name: &str) -> String {
    fixture
        .service
        .with_session(|session| {
            session.create_entity(CreateEntityInput {
                name: name.to_string(),
                kind: EntityKind::Character,
                description: None,
            })
        })
        .expect("entity")
        .id
}

fn scan_all(fixture: &Fixture) {
    fixture
        .service
        .with_session(|session| session.scan_entity_mentions())
        .expect("mention scan");
    fixture
        .service
        .with_session(|session| session.scan_scene_event_proposals())
        .expect("proposal scan");
    fixture
        .service
        .with_session(|session| session.scan_dialogue_attributions())
        .expect("dialogue scan");
}

fn queue(fixture: &Fixture, input: ReviewQueueInput) -> ReviewQueueResponse {
    fixture
        .service
        .with_session(|session| session.list_review_queue(input))
        .expect("queue")
}

fn content() -> Vec<Value> {
    vec![
        heading("The harbour"),
        paragraph("Mara said to Elin, “Wait.”"),
        paragraph("At dawn, Mara arrived at the harbour."),
        paragraph("***"),
        paragraph("The gulls went quiet."),
    ]
}

#[test]
fn lists_all_derived_records_with_shared_statuses_and_payloads() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    entity(&fixture, "Mara");
    entity(&fixture, "Elin");
    commit(&fixture, content());
    scan_all(&fixture);

    let all = queue(&fixture, ReviewQueueInput::default());
    assert!(all.total >= 4);
    assert_eq!(all.counts.needs_review, all.total);
    assert_eq!(all.counts.ambiguous, 0);
    assert_eq!(all.counts.confirmed, 0);
    assert_eq!(all.counts.rejected, 0);

    let kinds = all
        .items
        .iter()
        .map(|item| item.kind)
        .collect::<std::collections::HashSet<_>>();
    assert!(kinds.contains(&ReviewQueueKind::Mention));
    assert!(kinds.contains(&ReviewQueueKind::Scene));
    assert!(kinds.contains(&ReviewQueueKind::Event));
    assert!(kinds.contains(&ReviewQueueKind::Dialogue));

    for item in &all.items {
        match item.kind {
            ReviewQueueKind::Mention => {
                assert!(item.mention.is_some());
                assert!(item.proposal.is_none());
                assert!(item.dialogue.is_none());
            }
            ReviewQueueKind::Scene | ReviewQueueKind::Event => {
                assert!(item.proposal.is_some());
                assert!(item.mention.is_none());
                assert!(item.dialogue.is_none());
            }
            ReviewQueueKind::Dialogue => {
                assert!(item.dialogue.is_some());
                assert!(item.mention.is_none());
                assert!(item.proposal.is_none());
            }
        }
    }

    let mut ordered = all.items.clone();
    ordered.sort_by_key(|item| {
        (
            item.block_index,
            item.char_start.unwrap_or(0),
            item.id.clone(),
        )
    });
    assert_eq!(
        all.items
            .iter()
            .map(|item| item.id.clone())
            .collect::<Vec<_>>(),
        ordered
            .iter()
            .map(|item| item.id.clone())
            .collect::<Vec<_>>()
    );
}

#[test]
fn filters_by_kind_status_document_and_age_and_counts_ignore_status() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    entity(&fixture, "Mara");
    entity(&fixture, "Elin");
    commit(&fixture, content());
    scan_all(&fixture);

    let all = queue(&fixture, ReviewQueueInput::default());
    let dialogue = all
        .items
        .iter()
        .find(|item| item.kind == ReviewQueueKind::Dialogue)
        .expect("dialogue");
    let mention = all
        .items
        .iter()
        .find(|item| item.kind == ReviewQueueKind::Mention)
        .expect("mention");

    fixture
        .service
        .with_session(|session| {
            session.resolve_dialogue_attribution(ResolveDialogueAttributionInput {
                attribution_id: dialogue.id.clone(),
                action: DialogueResolutionAction::Confirm,
                speaker_entity_id: dialogue
                    .dialogue
                    .as_ref()
                    .and_then(|dialogue| dialogue.speaker_entity_id.clone())
                    .or_else(|| {
                        dialogue
                            .dialogue
                            .as_ref()
                            .and_then(|dialogue| dialogue.candidates.first())
                            .map(|candidate| candidate.entity_id.clone())
                    }),
                addressee_entity_id: None,
                note: Some("Confirmed in a test.".to_string()),
            })
        })
        .expect("confirm dialogue");
    fixture
        .service
        .with_session(|session| {
            session.resolve_entity_mention(ResolveEntityMentionInput {
                mention_id: mention.id.clone(),
                action: MentionResolutionAction::Reject,
                entity_id: None,
                note: Some("Rejected in a test.".to_string()),
            })
        })
        .expect("reject mention");

    let confirmed = queue(
        &fixture,
        ReviewQueueInput {
            status: Some(ReviewQueueStatus::Confirmed),
            ..Default::default()
        },
    );
    assert_eq!(confirmed.total, 1);
    assert_eq!(confirmed.counts.confirmed, 1);
    assert_eq!(confirmed.counts.needs_review, all.total - 2);

    let rejected = queue(
        &fixture,
        ReviewQueueInput {
            status: Some(ReviewQueueStatus::Rejected),
            ..Default::default()
        },
    );
    assert_eq!(rejected.total, 1);

    let scenes = queue(
        &fixture,
        ReviewQueueInput {
            kinds: vec![ReviewQueueKind::Scene],
            ..Default::default()
        },
    );
    assert!(scenes.total > 0);
    assert!(
        scenes
            .items
            .iter()
            .all(|item| item.kind == ReviewQueueKind::Scene)
    );

    let other_document = queue(
        &fixture,
        ReviewQueueInput {
            document_id: Some("missing-document".to_string()),
            ..Default::default()
        },
    );
    assert_eq!(other_document.total, 0);

    let fresh = queue(
        &fixture,
        ReviewQueueInput {
            older_than_days: Some(0),
            ..Default::default()
        },
    );
    assert_eq!(fresh.total, all.total);

    let too_old = fixture.service.with_session(|session| {
        session.list_review_queue(ReviewQueueInput {
            older_than_days: Some(3651),
            ..Default::default()
        })
    });
    assert!(too_old.is_err());
}

#[test]
fn maps_ambiguous_records_and_keeps_them_in_needs_review() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    entity(&fixture, "Mara");
    entity(&fixture, "Mara");
    commit(
        &fixture,
        vec![paragraph("Mara said, “Wait.”"), paragraph("Mara waited.")],
    );
    scan_all(&fixture);

    let all = queue(&fixture, ReviewQueueInput::default());
    assert!(all.counts.ambiguous > 0);
    assert!(all.counts.needs_review >= all.counts.ambiguous);

    let ambiguous = queue(
        &fixture,
        ReviewQueueInput {
            status: Some(ReviewQueueStatus::Ambiguous),
            ..Default::default()
        },
    );
    assert_eq!(ambiguous.total, all.counts.ambiguous);
    assert!(
        ambiguous
            .items
            .iter()
            .all(|item| item.status == ReviewQueueStatus::Ambiguous)
    );

    let pending = queue(
        &fixture,
        ReviewQueueInput {
            status: Some(ReviewQueueStatus::NeedsReview),
            ..Default::default()
        },
    );
    assert_eq!(pending.total, all.counts.needs_review);
    assert!(
        pending
            .items
            .iter()
            .any(|item| item.status == ReviewQueueStatus::Ambiguous)
    );
}

#[test]
fn excludes_archived_documents_and_older_revisions() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    entity(&fixture, "Mara");
    commit(&fixture, content());
    scan_all(&fixture);
    let first = queue(&fixture, ReviewQueueInput::default());
    assert!(first.total > 0);

    commit(
        &fixture,
        vec![
            heading("The road"),
            paragraph("Mara said to Elin, “Go.”"),
            paragraph("At dusk, Mara left the harbour."),
            paragraph("***"),
        ],
    );
    scan_all(&fixture);
    let second = queue(&fixture, ReviewQueueInput::default());
    assert!(second.total > 0);
    assert!(second.items.iter().all(|item| item.revision_number == 2));

    fixture
        .service
        .with_session(|session| session.archive_document(&fixture.document_id))
        .expect("archive");
    let archived = queue(&fixture, ReviewQueueInput::default());
    assert_eq!(archived.total, 0);
    assert_eq!(archived.counts.needs_review, 0);
}

#[test]
fn keeps_projects_isolated_and_paginates() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    entity(&fixture, "Mara");
    commit(&fixture, content());
    scan_all(&fixture);

    let first = queue(
        &fixture,
        ReviewQueueInput {
            limit: Some(1),
            ..Default::default()
        },
    );
    assert_eq!(first.items.len(), 1);
    assert!(first.total > 1);
    let second = queue(
        &fixture,
        ReviewQueueInput {
            limit: Some(1),
            offset: Some(1),
            ..Default::default()
        },
    );
    assert_eq!(second.items.len(), 1);
    assert_ne!(first.items[0].id, second.items[0].id);

    let other = ProjectService::new(directory.path().join("other-app-data"), "0.1.0-test")
        .expect("other service");
    other
        .create_project(CreateProjectInput {
            parent_directory: directory.path().join("other").display().to_string(),
            name: "Other Project".to_string(),
        })
        .expect("other project");
    let isolated = other
        .with_session(|session| session.list_review_queue(ReviewQueueInput::default()))
        .expect("isolated queue");
    assert_eq!(isolated.total, 0);
}

#[test]
fn mention_status_mapping_is_exhaustive() {
    assert_eq!(MentionStatus::Unresolved.as_str(), "unresolved");
    assert_eq!(MentionStatus::Candidate.as_str(), "candidate");
    assert_eq!(MentionStatus::Ambiguous.as_str(), "ambiguous");
    assert_eq!(MentionStatus::Confirmed.as_str(), "confirmed");
    assert_eq!(MentionStatus::Rejected.as_str(), "rejected");
}

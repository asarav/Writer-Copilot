use std::path::Path;

use rusqlite::params;
use serde_json::{Value, json};

use super::*;
use crate::application::project_service::ProjectService;
use crate::dto::{
    CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateProjectInput,
    ListSceneEventProposalsInput, ResolveEventProposalInput, ResolveSceneProposalInput,
};

struct Fixture {
    service: ProjectService,
    project_root: std::path::PathBuf,
    document_id: String,
}

fn setup(directory: &Path) -> Fixture {
    let service = ProjectService::new(directory.join("app-data"), "0.1.0-test").expect("service");
    let project = service
        .create_project(CreateProjectInput {
            parent_directory: directory.display().to_string(),
            name: "Extraction Tests".to_string(),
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
                title: "The Salt Road".to_string(),
            })
        })
        .expect("document");
    Fixture {
        service,
        project_root: std::path::PathBuf::from(project.path),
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

fn blocks() -> Vec<Value> {
    vec![
        paragraph("Mara found the boat."),
        paragraph("***"),
        heading("The road"),
        paragraph("At dawn, Mara arrived at the harbour."),
        paragraph("The gulls went quiet."),
    ]
}

fn commit(fixture: &Fixture, content: Vec<Value>) -> String {
    let json =
        serde_json::to_string(&json!({ "type": "doc", "content": content })).expect("content json");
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

fn list(
    fixture: &Fixture,
    kind: Option<SceneEventProposalKind>,
    status: Option<SceneEventProposalStatus>,
) -> SceneEventProposalList {
    fixture
        .service
        .with_session(|session| {
            session.list_scene_event_proposals(ListSceneEventProposalsInput {
                kind,
                status,
                document_id: None,
                limit: None,
                offset: None,
            })
        })
        .expect("list")
}

#[test]
fn scans_confirms_and_creates_scene_and_event_records() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    commit(&fixture, blocks());

    let scan = fixture
        .service
        .with_session(|session| session.scan_scene_event_proposals())
        .expect("scan");
    assert_eq!(scan.documents_scanned, 1);
    assert_eq!(scan.blocks_scanned, 5);
    assert_eq!(scan.scene_proposals_created, 2);
    assert_eq!(scan.event_proposals_created, 1);
    assert_eq!(scan.proposals_removed, 0);

    let all = list(&fixture, None, None);
    assert_eq!(all.total, 3);
    assert_eq!(all.counts.unreviewed, 3);
    assert_eq!(all.counts.confirmed, 0);

    let scene = list(
        &fixture,
        Some(SceneEventProposalKind::Scene),
        Some(SceneEventProposalStatus::Unreviewed),
    )
    .items
    .into_iter()
    .next()
    .expect("scene proposal");
    let confirmed_scene = fixture
        .service
        .with_session(|session| {
            session.resolve_scene_proposal(ResolveSceneProposalInput {
                proposal_id: scene.id.clone(),
                action: SceneEventProposalAction::Confirm,
                title: Some("The return".to_string()),
                summary: Some("Mara comes home.".to_string()),
                frame_id: None,
                note: Some("Confirmed in a test.".to_string()),
            })
        })
        .expect("confirm scene");
    assert_eq!(confirmed_scene.status, SceneEventProposalStatus::Confirmed);
    let scene_id = confirmed_scene.confirmed_scene_id.expect("scene id");

    let scenes = fixture
        .service
        .with_session(|session| session.list_scenes(None))
        .expect("scenes");
    assert_eq!(scenes.len(), 1);
    assert_eq!(scenes[0].id, scene_id);
    assert_eq!(scenes[0].title, "The return");
    assert_eq!(scenes[0].start_block, 0);
    assert_eq!(scenes[0].end_block, 0);
    assert_eq!(
        scenes[0].review_status,
        crate::domain::narrative::FactReviewStatus::Unreviewed
    );

    let event = list(
        &fixture,
        Some(SceneEventProposalKind::Event),
        Some(SceneEventProposalStatus::Unreviewed),
    )
    .items
    .into_iter()
    .next()
    .expect("event proposal");
    let confirmed_event = fixture
        .service
        .with_session(|session| {
            session.resolve_event_proposal(ResolveEventProposalInput {
                proposal_id: event.id.clone(),
                action: SceneEventProposalAction::Confirm,
                title: None,
                summary: None,
                frame_id: None,
                note: None,
            })
        })
        .expect("confirm event");
    assert_eq!(confirmed_event.status, SceneEventProposalStatus::Confirmed);
    let events = fixture
        .service
        .with_session(|session| session.list_events())
        .expect("events");
    assert_eq!(events.len(), 1);
    assert_eq!(events[0].evidence.len(), 1);
    assert!(events[0].evidence[0].excerpt.contains("Mara arrived"));

    let rescanned = fixture
        .service
        .with_session(|session| session.scan_scene_event_proposals())
        .expect("rescan");
    assert_eq!(rescanned.scene_proposals_created, 0);
    assert_eq!(rescanned.event_proposals_created, 0);
    assert_eq!(rescanned.scene_proposals_updated, 1);
    let after = list(&fixture, None, None);
    assert_eq!(after.counts.confirmed, 2);
    assert_eq!(after.counts.unreviewed, 1);
}

#[test]
fn rejection_is_terminal_and_survives_rescans() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    commit(&fixture, blocks());
    fixture
        .service
        .with_session(|session| session.scan_scene_event_proposals())
        .expect("scan");
    let proposal = list(&fixture, Some(SceneEventProposalKind::Scene), None)
        .items
        .into_iter()
        .next()
        .expect("proposal");
    let rejected = fixture
        .service
        .with_session(|session| {
            session.resolve_scene_proposal(ResolveSceneProposalInput {
                proposal_id: proposal.id.clone(),
                action: SceneEventProposalAction::Reject,
                title: None,
                summary: None,
                frame_id: None,
                note: Some("Not a scene.".to_string()),
            })
        })
        .expect("reject");
    assert_eq!(rejected.status, SceneEventProposalStatus::Rejected);

    let second = fixture.service.with_session(|session| {
        session.resolve_scene_proposal(ResolveSceneProposalInput {
            proposal_id: proposal.id.clone(),
            action: SceneEventProposalAction::Confirm,
            title: None,
            summary: None,
            frame_id: None,
            note: None,
        })
    });
    assert!(second.is_err());

    fixture
        .service
        .with_session(|session| session.scan_scene_event_proposals())
        .expect("rescan");
    let after = list(&fixture, None, None);
    assert_eq!(after.counts.rejected, 1);
    assert_eq!(
        after
            .items
            .iter()
            .find(|item| item.id == proposal.id)
            .map(|item| item.status),
        Some(SceneEventProposalStatus::Rejected)
    );
}

#[test]
fn removes_stale_unreviewed_proposals_and_keeps_reviewed_ones() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    commit(&fixture, blocks());
    fixture
        .service
        .with_session(|session| session.scan_scene_event_proposals())
        .expect("scan");
    let confirmed = list(&fixture, Some(SceneEventProposalKind::Event), None)
        .items
        .into_iter()
        .next()
        .expect("event");
    fixture
        .service
        .with_session(|session| {
            session.resolve_event_proposal(ResolveEventProposalInput {
                proposal_id: confirmed.id,
                action: SceneEventProposalAction::Confirm,
                title: None,
                summary: None,
                frame_id: None,
                note: None,
            })
        })
        .expect("confirm");
    let remaining = list(&fixture, None, None)
        .items
        .into_iter()
        .find(|item| item.kind == SceneEventProposalKind::Scene)
        .expect("scene");
    fixture
        .service
        .with_session(|session| {
            session.resolve_scene_proposal(ResolveSceneProposalInput {
                proposal_id: remaining.id,
                action: SceneEventProposalAction::Reject,
                title: None,
                summary: None,
                frame_id: None,
                note: None,
            })
        })
        .expect("reject");

    commit(&fixture, vec![paragraph("A different chapter entirely.")]);
    let scan = fixture
        .service
        .with_session(|session| session.scan_scene_event_proposals())
        .expect("rescan");
    assert_eq!(scan.proposals_removed, 1);
    let after = list(&fixture, None, None);
    assert_eq!(after.total, 1);
    assert_eq!(after.counts.unreviewed, 1);
}

#[test]
fn rejects_confirmation_after_a_new_revision() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    commit(&fixture, blocks());
    fixture
        .service
        .with_session(|session| session.scan_scene_event_proposals())
        .expect("scan");
    let proposal = list(&fixture, None, None)
        .items
        .into_iter()
        .next()
        .expect("proposal");
    commit(&fixture, vec![paragraph("A changed chapter.")]);
    let stale = fixture.service.with_session(|session| {
        if proposal.kind == SceneEventProposalKind::Scene {
            session.resolve_scene_proposal(ResolveSceneProposalInput {
                proposal_id: proposal.id,
                action: SceneEventProposalAction::Confirm,
                title: None,
                summary: None,
                frame_id: None,
                note: None,
            })
        } else {
            session.resolve_event_proposal(ResolveEventProposalInput {
                proposal_id: proposal.id,
                action: SceneEventProposalAction::Confirm,
                title: None,
                summary: None,
                frame_id: None,
                note: None,
            })
        }
    });
    assert!(stale.is_err());
}

#[test]
fn paginates_and_skips_archived_documents() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    let mut content = Vec::new();
    for index in 0..55 {
        content.push(heading(&format!("Section {index}")));
        content.push(paragraph(&format!("Prose for section {index}.")));
    }
    commit(&fixture, content);
    fixture
        .service
        .with_session(|session| session.scan_scene_event_proposals())
        .expect("scan");
    let first = list(&fixture, Some(SceneEventProposalKind::Scene), None);
    assert_eq!(first.total, 55);
    assert_eq!(first.items.len(), 50);
    let second = fixture
        .service
        .with_session(|session| {
            session.list_scene_event_proposals(ListSceneEventProposalsInput {
                kind: Some(SceneEventProposalKind::Scene),
                status: None,
                document_id: None,
                limit: Some(100),
                offset: Some(50),
            })
        })
        .expect("second page");
    assert_eq!(second.items.len(), 5);

    fixture
        .service
        .with_session(|session| session.archive_document(&fixture.document_id))
        .expect("archive");
    let scan = fixture
        .service
        .with_session(|session| session.scan_scene_event_proposals())
        .expect("rescan");
    assert_eq!(scan.skipped_archived_documents, 1);
    assert_eq!(list(&fixture, None, None).total, 0);
}

#[test]
fn fails_before_writing_when_a_revision_cannot_be_read() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    commit(&fixture, blocks());
    let storage_path: String = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                connection
                    .query_row(
                        "SELECT storage_path FROM revisions WHERE document_id = ?1;",
                        params![fixture.document_id],
                        |row| row.get(0),
                    )
                    .map_err(CoreError::from)
            })
        })
        .expect("storage path");
    std::fs::remove_file(fixture.project_root.join(storage_path)).expect("remove revision");

    assert!(
        fixture
            .service
            .with_session(|session| session.scan_scene_event_proposals())
            .is_err()
    );
    let count: i64 = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                connection
                    .query_row(
                        "SELECT (SELECT COUNT(*) FROM scene_proposals)
                                + (SELECT COUNT(*) FROM event_proposals);",
                        [],
                        |row| row.get(0),
                    )
                    .map_err(CoreError::from)
            })
        })
        .expect("count");
    assert_eq!(count, 0);
}

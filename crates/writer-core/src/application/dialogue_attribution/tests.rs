use std::path::Path;

use rusqlite::params;
use serde_json::{Value, json};

use super::*;
use crate::application::project_service::ProjectService;
use crate::domain::dialogue_attribution::{DialogueBasis, DialogueStatus, DialogueTagPosition};
use crate::domain::narrative::EntityKind;
use crate::dto::{
    AddEntityAliasInput, CommitRevisionInput, CreateBookInput, CreateDocumentInput,
    CreateEntityInput, CreateProjectInput, DialogueResolutionAction, ListDialogueAttributionsInput,
    ResolveDialogueAttributionInput,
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
            name: "Dialogue Tests".to_string(),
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

fn commit_document(fixture: &Fixture, document_id: &str, blocks: Vec<Value>) -> String {
    let json = serde_json::to_string(&json!({ "type": "doc", "content": blocks })).expect("json");
    fixture
        .service
        .with_session(|session| {
            let base = session
                .list_revisions(document_id)
                .ok()
                .and_then(|revisions| revisions.first().map(|revision| revision.id.clone()));
            session.commit_revision(CommitRevisionInput {
                document_id: document_id.to_string(),
                content_json: json,
                base_revision_id: base,
                reason: "manual".to_string(),
            })
        })
        .expect("commit")
        .id
}

fn commit(fixture: &Fixture, blocks: Vec<Value>) -> String {
    commit_document(fixture, &fixture.document_id, blocks)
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

fn list(
    fixture: &Fixture,
    status: Option<DialogueStatus>,
    limit: Option<u32>,
    offset: Option<u32>,
) -> crate::dto::DialogueAttributionList {
    fixture
        .service
        .with_session(|session| {
            session.list_dialogue_attributions(ListDialogueAttributionsInput {
                status,
                document_id: None,
                limit,
                offset,
            })
        })
        .expect("list")
}

fn resolve(
    fixture: &Fixture,
    id: &str,
    action: DialogueResolutionAction,
    speaker: Option<&str>,
    addressee: Option<&str>,
) -> CoreResult<crate::dto::DialogueAttribution> {
    fixture.service.with_session(|session| {
        session.resolve_dialogue_attribution(ResolveDialogueAttributionInput {
            attribution_id: id.to_string(),
            action,
            speaker_entity_id: speaker.map(ToString::to_string),
            addressee_entity_id: addressee.map(ToString::to_string),
            note: Some("Reviewed in a test.".to_string()),
        })
    })
}

#[test]
fn scans_confirms_rejects_and_preserves_reviewed_dialogue() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    let mara = entity(&fixture, "Mara");
    let elin = entity(&fixture, "Elin");
    commit(
        &fixture,
        vec![
            paragraph("Mara said to Elin, “Wait.”"),
            paragraph("“Go,” Elin replied."),
            paragraph("“No one spoke.”"),
        ],
    );

    let scan = fixture
        .service
        .with_session(|session| session.scan_dialogue_attributions())
        .expect("scan");
    assert_eq!(scan.documents_scanned, 1);
    assert_eq!(scan.blocks_scanned, 3);
    assert_eq!(scan.attributions_created, 3);
    assert_eq!(scan.attributions_updated, 0);
    assert_eq!(scan.unattributed, 1);
    assert_eq!(scan.ambiguous, 0);

    let all = list(&fixture, None, None, None);
    assert_eq!(all.total, 3);
    assert_eq!(all.counts.candidate, 2);
    assert_eq!(all.counts.unattributed, 1);
    let first = all
        .items
        .iter()
        .find(|item| item.quote_text.contains("Wait"))
        .expect("first quote");
    assert_eq!(first.status, DialogueStatus::Candidate);
    assert_eq!(first.tag_position, DialogueTagPosition::Before);
    assert_eq!(first.basis, DialogueBasis::ExplicitTag);
    assert_eq!(first.addressee_entity_id.as_deref(), Some(elin.as_str()));
    assert!(first.explanation.contains("Mara"));

    let confirmed = resolve(
        &fixture,
        &first.id,
        DialogueResolutionAction::Confirm,
        Some(&mara),
        Some(&elin),
    )
    .expect("confirm");
    assert_eq!(confirmed.status, DialogueStatus::Confirmed);
    assert_eq!(confirmed.speaker_entity_id.as_deref(), Some(mara.as_str()));
    assert_eq!(confirmed.speaker_name.as_deref(), Some("Mara"));
    assert!(confirmed.reviewed_at.is_some());

    let unattr = all
        .items
        .iter()
        .find(|item| item.status == DialogueStatus::Unattributed)
        .expect("unattributed");
    let rejected = resolve(
        &fixture,
        &unattr.id,
        DialogueResolutionAction::Reject,
        None,
        None,
    )
    .expect("reject");
    assert_eq!(rejected.status, DialogueStatus::Rejected);
    assert!(
        resolve(
            &fixture,
            &unattr.id,
            DialogueResolutionAction::Confirm,
            Some(&mara),
            None
        )
        .is_err()
    );

    let rescan = fixture
        .service
        .with_session(|session| session.scan_dialogue_attributions())
        .expect("rescan");
    assert_eq!(rescan.attributions_created, 0);
    assert_eq!(rescan.attributions_updated, 1);
    let after = list(&fixture, None, None, None);
    assert_eq!(after.counts.confirmed, 1);
    assert_eq!(after.counts.rejected, 1);
    assert_eq!(after.counts.candidate, 1);
    assert_eq!(
        after
            .items
            .iter()
            .find(|item| item.id == confirmed.id)
            .map(|item| item.status),
        Some(DialogueStatus::Confirmed)
    );

    let audit: i64 = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM audit_events
                     WHERE event_type IN ('dialogue_attribution.scan_completed',
                                          'dialogue_attribution.confirmed',
                                          'dialogue_attribution.rejected');",
                    [],
                    |row| row.get(0),
                )?)
            })
        })
        .expect("audit");
    assert_eq!(audit, 4);
}

#[test]
fn shared_names_are_ambiguous_for_active_characters_only() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    let first = entity(&fixture, "Mara");
    let second = entity(&fixture, "Mara");
    let archived = entity(&fixture, "Elin");
    fixture
        .service
        .with_session(|session| session.archive_entity(&archived))
        .expect("archive");
    fixture
        .service
        .with_session(|session| {
            session.add_entity_alias(AddEntityAliasInput {
                entity_id: second.clone(),
                name: "the keeper".to_string(),
            })
        })
        .expect("alias");
    commit(
        &fixture,
        vec![
            paragraph("Mara said, “Wait.”"),
            paragraph("“Stay,” the keeper replied."),
            paragraph("“Go,” Elin replied."),
        ],
    );

    let scan = fixture
        .service
        .with_session(|session| session.scan_dialogue_attributions())
        .expect("scan");
    assert_eq!(scan.ambiguous, 1);
    assert_eq!(scan.unattributed, 1);

    let all = list(&fixture, None, None, None);
    let shared = all
        .items
        .iter()
        .find(|item| item.quote_text.contains("Wait"))
        .expect("shared quote");
    assert_eq!(shared.status, DialogueStatus::Ambiguous);
    assert_eq!(shared.candidates.len(), 2);
    assert!(
        shared
            .candidates
            .iter()
            .any(|candidate| candidate.entity_id == first)
    );
    assert!(
        shared
            .candidates
            .iter()
            .any(|candidate| candidate.entity_id == second)
    );

    let alias = all
        .items
        .iter()
        .find(|item| item.quote_text.contains("Stay"))
        .expect("alias quote");
    assert_eq!(alias.status, DialogueStatus::Candidate);
    assert_eq!(alias.speaker_entity_id, None);
    assert!(
        alias
            .candidates
            .iter()
            .any(|candidate| candidate.entity_id == second
                && candidate.match_kind == MentionMatchKind::Alias)
    );
    assert!(
        !alias
            .candidates
            .iter()
            .any(|candidate| candidate.entity_id == archived)
    );

    let confirmed = resolve(
        &fixture,
        &shared.id,
        DialogueResolutionAction::Confirm,
        Some(&second),
        None,
    )
    .expect("confirm ambiguous");
    assert_eq!(confirmed.status, DialogueStatus::Confirmed);
    assert_eq!(
        confirmed.speaker_entity_id.as_deref(),
        Some(second.as_str())
    );
}

#[test]
fn rejects_stale_or_archived_review_targets() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    let mara = entity(&fixture, "Mara");
    commit(&fixture, vec![paragraph("“Wait.” Mara said.")]);
    fixture
        .service
        .with_session(|session| session.scan_dialogue_attributions())
        .expect("scan");
    let item = list(&fixture, None, None, None).items.remove(0);

    commit(&fixture, vec![paragraph("The harbour was empty.")]);
    assert!(
        resolve(
            &fixture,
            &item.id,
            DialogueResolutionAction::Confirm,
            Some(&mara),
            None
        )
        .is_err()
    );

    let fresh = fixture
        .service
        .with_session(|session| session.scan_dialogue_attributions())
        .expect("scan again");
    assert_eq!(fresh.attributions_removed, 1);
    commit(&fixture, vec![paragraph("“Wait.” Mara said.")]);
    fixture
        .service
        .with_session(|session| session.scan_dialogue_attributions())
        .expect("scan after restore");
    let candidate = list(&fixture, None, None, None).items.remove(0);
    fixture
        .service
        .with_session(|session| session.archive_entity(&mara))
        .expect("archive");
    assert!(
        resolve(
            &fixture,
            &candidate.id,
            DialogueResolutionAction::Confirm,
            Some(&mara),
            None
        )
        .is_err()
    );
}

#[test]
fn paginates_skips_archived_and_fails_before_writing() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    let _mara = entity(&fixture, "Mara");
    let blocks = (0..55)
        .map(|index| paragraph(&format!("“Line {index}.” Mara said.")))
        .collect();
    commit(&fixture, blocks);
    fixture
        .service
        .with_session(|session| session.scan_dialogue_attributions())
        .expect("scan");
    let first = list(&fixture, None, None, None);
    assert_eq!(first.total, 55);
    assert_eq!(first.items.len(), 50);
    let second = list(&fixture, None, Some(100), Some(50));
    assert_eq!(second.items.len(), 5);

    fixture
        .service
        .with_session(|session| session.archive_document(&fixture.document_id))
        .expect("archive");
    let archived = fixture
        .service
        .with_session(|session| session.scan_dialogue_attributions())
        .expect("scan archived");
    assert_eq!(archived.skipped_archived_documents, 1);
    assert_eq!(list(&fixture, None, None, None).total, 0);

    let before = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM dialogue_attributions;",
                    [],
                    |row| row.get::<_, i64>(0),
                )?)
            })
        })
        .expect("count");
    let book = fixture
        .service
        .with_session(|session| {
            session.create_book(CreateBookInput {
                title: "Book".to_string(),
            })
        })
        .expect("book");
    let doc = fixture
        .service
        .with_session(|session| {
            session.create_document(CreateDocumentInput {
                book_id: book.id,
                parent_id: None,
                kind: "chapter".to_string(),
                title: "Broken".to_string(),
            })
        })
        .expect("doc");
    commit_document(&fixture, &doc.id, vec![paragraph("Broken chapter.")]);
    let storage_path: String = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                connection
                    .query_row(
                        "SELECT storage_path FROM revisions WHERE document_id = ?1
                         ORDER BY revision_number DESC LIMIT 1;",
                        params![doc.id],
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
            .with_session(|session| session.scan_dialogue_attributions())
            .is_err()
    );
    let after = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM dialogue_attributions;",
                    [],
                    |row| row.get::<_, i64>(0),
                )?)
            })
        })
        .expect("count");
    assert_eq!(before, after);
}

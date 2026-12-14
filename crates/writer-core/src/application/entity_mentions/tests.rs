use std::path::Path;

use serde_json::json;

use super::*;
use crate::application::project_service::ProjectService;
use crate::domain::narrative::EntityKind;
use crate::dto::{
    AddEntityAliasInput, CommitRevisionInput, CreateBookInput, CreateDocumentInput,
    CreateEntityInput, CreateProjectInput, ListEntityMentionsInput, MentionResolutionAction,
    ResolveEntityMentionInput,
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
            name: "Mention Tests".to_string(),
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
                title: "Chapter One".to_string(),
            })
        })
        .expect("document");
    Fixture {
        service,
        project_root: std::path::PathBuf::from(project.path),
        document_id: document.id,
    }
}

fn content(paragraphs: &[&str]) -> String {
    serde_json::to_string(&json!({
        "type": "doc",
        "content": paragraphs.iter().map(|text| json!({
            "type": "paragraph",
            "content": [{ "type": "text", "text": text }],
        })).collect::<Vec<_>>(),
    }))
    .expect("content")
}

fn commit(fixture: &Fixture, paragraphs: &[&str]) -> String {
    fixture
        .service
        .with_session(|session| {
            let base = session
                .list_revisions(&fixture.document_id)
                .ok()
                .and_then(|revisions| revisions.first().map(|revision| revision.id.clone()));
            session.commit_revision(CommitRevisionInput {
                document_id: fixture.document_id.clone(),
                content_json: content(paragraphs),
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

fn list(fixture: &Fixture, input: ListEntityMentionsInput) -> crate::dto::EntityMentionList {
    fixture
        .service
        .with_session(|session| session.list_entity_mentions(input))
        .expect("list")
}

fn default_list() -> ListEntityMentionsInput {
    ListEntityMentionsInput {
        status: None,
        document_id: None,
        limit: None,
        offset: None,
    }
}

fn resolve(
    fixture: &Fixture,
    mention_id: &str,
    action: MentionResolutionAction,
    entity_id: Option<&str>,
) -> CoreResult<crate::dto::EntityMention> {
    fixture.service.with_session(|session| {
        session.resolve_entity_mention(ResolveEntityMentionInput {
            mention_id: mention_id.to_string(),
            action,
            entity_id: entity_id.map(ToString::to_string),
            note: Some("Reviewed in a test.".to_string()),
        })
    })
}

#[test]
fn scans_resolves_and_preserves_reviewed_mentions() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    let mara = entity(&fixture, "Mara");
    fixture
        .service
        .with_session(|session| {
            session.add_entity_alias(AddEntityAliasInput {
                entity_id: mara.clone(),
                name: "the cartographer".to_string(),
            })
        })
        .expect("alias");
    commit(
        &fixture,
        &["Mara found the boat.", "The cartographer watched Mara."],
    );

    let scan = fixture
        .service
        .with_session(|session| session.scan_entity_mentions())
        .expect("scan");
    assert_eq!(scan.documents_scanned, 1);
    assert_eq!(scan.blocks_scanned, 2);
    assert_eq!(scan.mentions_created, 3);
    assert_eq!(scan.mentions_unresolved, 0);

    let listed = list(&fixture, default_list());
    assert_eq!(listed.total, 3);
    assert_eq!(listed.counts.candidate, 3);
    assert_eq!(listed.items[0].status, MentionStatus::Candidate);
    assert_eq!(listed.items[0].document_title, "Chapter One");

    let confirmed = resolve(
        &fixture,
        &listed.items[0].id,
        MentionResolutionAction::Confirm,
        Some(&mara),
    )
    .expect("confirm");
    assert_eq!(confirmed.status, MentionStatus::Confirmed);
    assert_eq!(
        confirmed.confirmed_entity_id.as_deref(),
        Some(mara.as_str())
    );
    assert!(
        confirmed
            .candidates
            .iter()
            .any(|candidate| candidate.match_kind == MentionMatchKind::Name)
    );

    let rejected = resolve(
        &fixture,
        &listed.items[1].id,
        MentionResolutionAction::Reject,
        None,
    )
    .expect("reject");
    assert_eq!(rejected.status, MentionStatus::Rejected);

    let rescanned = fixture
        .service
        .with_session(|session| session.scan_entity_mentions())
        .expect("second scan");
    assert_eq!(rescanned.mentions_created, 0);
    assert_eq!(rescanned.mentions_updated, 1);
    assert_eq!(rescanned.mentions_removed, 0);

    let confirmed_list = list(
        &fixture,
        ListEntityMentionsInput {
            status: Some(MentionStatus::Confirmed),
            ..default_list()
        },
    );
    assert_eq!(confirmed_list.total, 1);
    assert_eq!(confirmed_list.items[0].status, MentionStatus::Confirmed);
}

#[test]
fn reports_a_shared_surface_as_ambiguous_and_blocks_archived_candidates() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    let mara = entity(&fixture, "Mara");
    let other = entity(&fixture, "Cartographer");
    fixture
        .service
        .with_session(|session| {
            session.add_entity_alias(AddEntityAliasInput {
                entity_id: other.clone(),
                name: "mara".to_string(),
            })
        })
        .expect("alias");
    commit(&fixture, &["Mara."]);

    fixture
        .service
        .with_session(|session| session.scan_entity_mentions())
        .expect("scan");
    let listed = list(&fixture, default_list());
    assert_eq!(listed.items[0].status, MentionStatus::Ambiguous);
    assert_eq!(listed.items[0].candidates.len(), 2);
    assert!(
        listed.items[0]
            .candidates
            .iter()
            .any(|candidate| candidate.match_kind == MentionMatchKind::Alias)
    );

    fixture
        .service
        .with_session(|session| session.archive_entity(&other))
        .expect("archive");
    let after_archive = list(&fixture, default_list());
    let archived_candidate = after_archive.items[0]
        .candidates
        .iter()
        .find(|candidate| candidate.entity_id == other)
        .expect("archived candidate");
    assert!(archived_candidate.entity_archived);

    let blocked = resolve(
        &fixture,
        &listed.items[0].id,
        MentionResolutionAction::Confirm,
        Some(&other),
    );
    assert!(blocked.is_err());
    resolve(
        &fixture,
        &listed.items[0].id,
        MentionResolutionAction::Confirm,
        Some(&mara),
    )
    .expect("active candidate");
}

#[test]
fn paginates_and_rejects_stale_revisions() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    let mara = entity(&fixture, "Mara");
    commit(&fixture, &["Mara."; 101]);
    fixture
        .service
        .with_session(|session| session.scan_entity_mentions())
        .expect("scan");

    let first = list(&fixture, default_list());
    assert_eq!(first.total, 101);
    assert_eq!(first.limit, 50);
    assert_eq!(first.items.len(), 50);
    let second = list(
        &fixture,
        ListEntityMentionsInput {
            limit: Some(200),
            offset: Some(100),
            ..default_list()
        },
    );
    assert_eq!(second.limit, 100);
    assert_eq!(second.items.len(), 1);
    assert_eq!(second.items[0].block_index, 100);

    commit(&fixture, &["A changed chapter."]);
    let stale = resolve(
        &fixture,
        &first.items[0].id,
        MentionResolutionAction::Confirm,
        Some(&mara),
    );
    assert!(stale.is_err());
}

#[test]
fn removes_unreviewed_mentions_that_no_longer_exist() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    entity(&fixture, "Mara");
    commit(&fixture, &["Mara."]);
    fixture
        .service
        .with_session(|session| session.scan_entity_mentions())
        .expect("scan");
    assert_eq!(list(&fixture, default_list()).total, 1);

    commit(&fixture, &["No name here."]);
    let scan = fixture
        .service
        .with_session(|session| session.scan_entity_mentions())
        .expect("rescan");
    assert_eq!(scan.mentions_removed, 1);
    assert_eq!(list(&fixture, default_list()).total, 0);
}

#[test]
fn fails_before_writing_when_a_revision_cannot_be_read() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    entity(&fixture, "Mara");
    commit(&fixture, &["Mara."]);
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
            .with_session(|session| session.scan_entity_mentions())
            .is_err()
    );
    let count: i64 = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                connection
                    .query_row("SELECT COUNT(*) FROM entity_mentions;", [], |row| {
                        row.get(0)
                    })
                    .map_err(CoreError::from)
            })
        })
        .expect("count");
    assert_eq!(count, 0);
}

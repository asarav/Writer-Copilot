use std::path::Path;
use std::time::Instant;

use rusqlite::{OptionalExtension, params};
use serde_json::{Value, json};

use super::*;
use crate::application::project_service::ProjectService;
use crate::domain::search::{SearchLinkedRecord, SearchRevisionScope};
use crate::dto::{
    CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateProjectInput, SaveDraftInput,
    SearchInput,
};

struct Fixture {
    service: ProjectService,
    project_id: String,
    book_id: String,
    first: String,
    second: String,
}

fn setup(directory: &Path) -> Fixture {
    let service = ProjectService::new(directory.join("app-data"), "0.1.0-test").expect("service");
    let project = service
        .create_project(CreateProjectInput {
            parent_directory: directory.display().to_string(),
            name: "Search Tests".to_string(),
        })
        .expect("create project");
    let book = service
        .with_session(|session| {
            session.create_book(CreateBookInput {
                title: "Book One".to_string(),
            })
        })
        .expect("book");
    let first = service
        .with_session(|session| {
            session.create_document(CreateDocumentInput {
                book_id: book.id.clone(),
                parent_id: None,
                kind: "chapter".to_string(),
                title: "The Salt Road".to_string(),
            })
        })
        .expect("first document");
    let second = service
        .with_session(|session| {
            session.create_document(CreateDocumentInput {
                book_id: book.id.clone(),
                parent_id: None,
                kind: "chapter".to_string(),
                title: "A Map of Small Lies".to_string(),
            })
        })
        .expect("second document");
    Fixture {
        service,
        project_id: project.id,
        book_id: book.id,
        first: first.id,
        second: second.id,
    }
}

fn document_json(blocks: &[&str]) -> String {
    let content: Vec<Value> = blocks
        .iter()
        .map(|text| {
            json!({
                "type": "paragraph",
                "content": if text.is_empty() { json!([]) } else { json!([{ "type": "text", "text": text }]) }
            })
        })
        .collect();
    serde_json::to_string(&json!({ "type": "doc", "content": content })).expect("json")
}

fn commit_json(fixture: &Fixture, document_id: &str, content_json: &str) -> String {
    fixture
        .service
        .with_session(|session| {
            let loaded = session.load_document(document_id)?;
            session.commit_revision(CommitRevisionInput {
                document_id: document_id.to_string(),
                content_json: content_json.to_string(),
                base_revision_id: loaded.revision_id,
                reason: "manual".to_string(),
            })
        })
        .expect("commit")
        .id
}

fn commit(fixture: &Fixture, document_id: &str, blocks: &[&str]) -> String {
    commit_json(fixture, document_id, &document_json(blocks))
}

fn input(query: &str) -> SearchInput {
    SearchInput {
        query: query.to_string(),
        book_id: None,
        document_id: None,
        limit: None,
        case_sensitive: false,
        whole_word: false,
        phrase: false,
        revision_scope: SearchRevisionScope::Current,
        linked_to: Vec::new(),
    }
}

fn search(fixture: &Fixture, input: SearchInput) -> SearchResponse {
    fixture
        .service
        .with_session(|session| session.search(input))
        .expect("search")
}

fn only_item(response: &SearchResponse) -> &SearchResultItem {
    assert_eq!(response.groups.len(), 1, "expected one group");
    assert_eq!(response.groups[0].items.len(), 1, "expected one item");
    &response.groups[0].items[0]
}

fn seed_links(fixture: &Fixture, revision_id: &str) {
    let project_id = fixture.project_id.clone();
    let first = fixture.first.clone();
    fixture
        .service
        .with_session(|session| {
            session.database.with_writer(|connection| {
                let transaction = connection.transaction()?;
                let frame: Option<String> = transaction
                    .query_row(
                        "SELECT id FROM narrative_frames
                         WHERE project_id = ?1 AND is_default = 1;",
                        params![project_id],
                        |row| row.get(0),
                    )
                    .optional()?;
                let frame_id = match frame {
                    Some(frame_id) => frame_id,
                    None => {
                        transaction.execute(
                            "INSERT INTO narrative_frames
                                (id, project_id, label, normalized_label, kind, description,
                                 sort_order, is_default, created_at, updated_at)
                             VALUES ('frame-1', ?1, 'Outer frame', 'outer frame', 'objective',
                                     '', 0, 1, 'now', 'now');",
                            params![project_id],
                        )?;
                        "frame-1".to_string()
                    }
                };
                transaction.execute(
                    "INSERT INTO entities
                        (id, project_id, kind, name, description, status, created_at, updated_at)
                     VALUES ('entity-1', ?1, 'character', 'Mara', '', 'active', 'now', 'now');",
                    params![project_id],
                )?;
                transaction.execute(
                    "INSERT INTO entity_mentions
                        (id, project_id, document_id, revision_id, block_index, char_start,
                         char_end, surface, normalized_surface, excerpt, excerpt_start, status,
                         confirmed_entity_id, review_note, created_at, updated_at, reviewed_at)
                     VALUES ('mention-1', ?1, ?2, ?3, 1, 0, 4, 'Mara', 'mara',
                             'Mara carried a lantern through the tide.', 0, 'candidate', NULL, '',
                             'now', 'now', NULL);",
                    params![project_id, first, revision_id],
                )?;
                transaction.execute(
                    "INSERT INTO scenes
                        (id, project_id, document_id, revision_id, start_block, end_block, title,
                         frame_id, created_at, updated_at)
                     VALUES ('scene-1', ?1, ?2, ?3, 1, 2, 'The lantern', ?4, 'now', 'now');",
                    params![project_id, first, revision_id, frame_id],
                )?;
                transaction.execute(
                    "INSERT INTO events
                        (id, project_id, title, frame_id, created_at, updated_at)
                     VALUES ('event-1', ?1, 'The wrong map', ?2, 'now', 'now');",
                    params![project_id, frame_id],
                )?;
                transaction.execute(
                    "INSERT INTO evidence
                        (id, project_id, document_id, revision_id, block_index, excerpt,
                         excerpt_hash, created_at)
                     VALUES ('evidence-event', ?1, ?2, ?3, 2,
                             'Every map was wrong in the same place.', 'hash-event', 'now'),
                            ('evidence-fact', ?1, ?2, ?3, 1,
                             'Mara carried a lantern through the tide.', 'hash-fact', 'now');",
                    params![project_id, first, revision_id],
                )?;
                transaction.execute(
                    "INSERT INTO event_evidence (project_id, event_id, evidence_id, created_at)
                     VALUES (?1, 'event-1', 'evidence-event', 'now');",
                    params![project_id],
                )?;
                transaction.execute(
                    "INSERT INTO narrative_facts
                        (id, project_id, subject_entity_id, predicate, object_value, value_type,
                         created_at, updated_at)
                     VALUES ('fact-1', ?1, 'entity-1', 'carries', 'a lantern', 'text',
                             'now', 'now');",
                    params![project_id],
                )?;
                transaction.execute(
                    "INSERT INTO fact_evidence (project_id, fact_id, evidence_id, created_at)
                     VALUES (?1, 'fact-1', 'evidence-fact', 'now');",
                    params![project_id],
                )?;
                transaction.commit()?;
                Ok(())
            })
        })
        .expect("seed links");
}

#[test]
fn searches_current_revisions_with_exact_offsets_and_grouping() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path());
    let first_revision = commit(
        &fixture,
        &fixture.first,
        &[
            "The harbour was wider at dawn.",
            "Mara carried a lantern through the tide.",
            "Every map was wrong in the same place.",
            "The harbour bell rang twice.",
        ],
    );
    commit(
        &fixture,
        &fixture.second,
        &["A second harbour waited across the bay."],
    );

    let response = search(&fixture, input("harbour"));
    assert_eq!(response.total, 3);
    assert_eq!(response.groups.len(), 2);
    assert_eq!(response.groups[0].document_id, fixture.first);
    assert_eq!(response.groups[0].revision_id, first_revision);
    assert!(response.groups[0].is_current_revision);
    assert_eq!(response.groups[0].current_revision_number, Some(1));
    assert_eq!(response.groups[0].items.len(), 2);
    let first_item = &response.groups[0].items[0];
    assert_eq!(first_item.kind, SearchResultKind::Manuscript);
    assert_eq!(first_item.block_index, Some(0));
    assert_eq!(first_item.block_id.as_deref(), Some("block-0"));
    assert_eq!(first_item.char_start, Some(4));
    assert_eq!(first_item.char_end, Some(11));
    assert_eq!(first_item.surface, "harbour");
    assert_eq!(first_item.excerpt, "The harbour was wider at dawn.");
    assert_eq!(
        first_item.highlights,
        vec![SearchHighlight { start: 4, end: 11 }]
    );
    assert!(!first_item.truncated_before);
    assert!(!first_item.truncated_after);
    assert_eq!(response.groups[0].items[1].block_index, Some(3));
    assert_eq!(response.groups[1].document_id, fixture.second);
    assert_eq!(response.groups[1].items[0].char_start, Some(9));
    assert_eq!(response.groups[1].items[0].surface, "harbour");
}

#[test]
fn supports_literal_terms_phrases_whole_words_and_case() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path());
    commit(
        &fixture,
        &fixture.first,
        &[
            "The Harbour was wider at dawn.",
            "The harbour was wider.",
            "The harbourside café.",
            "The harbour-side café.",
        ],
    );

    let mut mid_word = input("arb");
    assert_eq!(search(&fixture, mid_word.clone()).total, 4);
    mid_word.whole_word = true;
    assert_eq!(search(&fixture, mid_word).total, 0);

    let mut whole = input("harbour");
    assert_eq!(search(&fixture, whole.clone()).total, 4);
    whole.whole_word = true;
    let whole_word = search(&fixture, whole);
    assert_eq!(whole_word.total, 3);
    let matched_blocks: Vec<_> = whole_word.groups[0]
        .items
        .iter()
        .map(|item| item.block_index)
        .collect();
    assert_eq!(matched_blocks, vec![Some(0), Some(1), Some(3)]);

    let mut phrase = input("harbour was wider");
    assert_eq!(search(&fixture, phrase.clone()).total, 2);
    phrase.whole_word = true;
    assert_eq!(search(&fixture, phrase).total, 2);

    let terms = input("wider harbour");
    assert_eq!(search(&fixture, terms).total, 2);

    let mut case = input("Harbour was wider");
    assert_eq!(search(&fixture, case.clone()).total, 2);
    case.case_sensitive = true;
    let sensitive = search(&fixture, case);
    assert_eq!(sensitive.total, 1);
    assert_eq!(sensitive.groups[0].items[0].block_index, Some(0));

    let punctuation = input("harbour-side");
    let found = search(&fixture, punctuation);
    assert_eq!(found.total, 1);
    assert_eq!(found.groups[0].items[0].block_index, Some(3));
    assert_eq!(found.groups[0].items[0].surface, "harbour-side");
}

#[test]
fn validates_limits_short_queries_and_punctuation_only_queries() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path());
    commit(&fixture, &fixture.first, &["The tide went out."]);

    assert_eq!(search(&fixture, input("t")).total, 0);
    assert_eq!(search(&fixture, input("---")).total, 0);

    let mut limited = input("tide");
    limited.limit = Some(1);
    let response = search(&fixture, limited);
    assert_eq!(response.total, 1);
    assert_eq!(response.groups[0].items.len(), 1);
    assert_eq!(response.limit, 1);

    let mut long = input(&"a".repeat(201));
    let error = fixture
        .service
        .with_session(|session| session.search(long.clone()))
        .expect_err("long query");
    assert!(error.to_string().contains("200"));
    long.query =
        "one two three four five six seven eight nine ten eleven twelve thirteen".to_string();
    let error = fixture
        .service
        .with_session(|session| session.search(long))
        .expect_err("too many terms");
    assert!(error.to_string().contains("12"));
}

#[test]
fn splits_current_historical_and_all_scopes_and_marks_stale_groups() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path());
    let first_revision = commit(
        &fixture,
        &fixture.first,
        &["The harbour was wider at dawn.", "The harbour bell rang."],
    );
    commit(&fixture, &fixture.second, &["A harbour across the bay."]);
    let second_revision = commit(
        &fixture,
        &fixture.first,
        &["The inlet changed beside the harbour."],
    );

    let current = search(&fixture, input("harbour"));
    assert_eq!(current.total, 2);
    assert_eq!(current.groups.len(), 2);
    assert_eq!(current.groups[0].document_id, fixture.first);
    assert_eq!(current.groups[0].revision_id, second_revision);
    assert_eq!(current.groups[1].document_id, fixture.second);

    let mut historical_input = input("harbour");
    historical_input.revision_scope = SearchRevisionScope::Historical;
    let historical = search(&fixture, historical_input);
    assert_eq!(historical.total, 2);
    assert_eq!(historical.groups.len(), 1);
    let group = &historical.groups[0];
    assert_eq!(group.document_id, fixture.first);
    assert_eq!(group.revision_id, first_revision);
    assert!(!group.is_current_revision);
    assert_eq!(group.current_revision_number, Some(2));

    let mut all_input = input("harbour");
    all_input.revision_scope = SearchRevisionScope::All;
    let all = search(&fixture, all_input);
    assert_eq!(all.total, 4);
    assert_eq!(all.groups.len(), 3);
    // The later revision sorts first within the document, then earlier revisions.
    assert_eq!(all.groups[0].document_id, fixture.first);
    assert_eq!(all.groups[0].revision_number, 2);
    assert!(all.groups[0].is_current_revision);
    assert_eq!(all.groups[1].revision_id, first_revision);
    assert!(!all.groups[1].is_current_revision);
    assert_eq!(all.groups[2].document_id, fixture.second);

    let current_inlet = search(&fixture, input("inlet"));
    assert_eq!(current_inlet.groups[0].revision_id, second_revision);
    assert!(current_inlet.groups[0].is_current_revision);

    let history_inlet = search(&fixture, {
        let mut entry = input("inlet");
        entry.revision_scope = SearchRevisionScope::Historical;
        entry
    });
    assert_eq!(history_inlet.total, 0);
}

#[test]
fn filters_passages_by_linked_record_kind_and_combines_with_and() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path());
    let revision_id = commit(
        &fixture,
        &fixture.first,
        &[
            "The harbour was wider at dawn.",
            "Mara carried a lantern through the tide.",
            "Every map was wrong in the same place.",
            "The harbour bell rang twice.",
        ],
    );
    seed_links(&fixture, &revision_id);

    let mara = search(&fixture, input("Mara"));
    assert_eq!(mara.total, 1);
    assert_eq!(
        only_item(&mara).linked_records,
        vec![
            SearchLinkedRecord::Mention,
            SearchLinkedRecord::Scene,
            SearchLinkedRecord::Fact
        ]
    );

    let wrong = search(&fixture, input("wrong"));
    assert_eq!(
        only_item(&wrong).linked_records,
        vec![SearchLinkedRecord::Scene, SearchLinkedRecord::Event]
    );

    let bell = search(&fixture, input("bell"));
    assert!(only_item(&bell).linked_records.is_empty());

    let mut mention_filter = input("lantern");
    mention_filter.linked_to = vec![SearchLinkedRecord::Mention];
    assert_eq!(search(&fixture, mention_filter.clone()).total, 1);
    mention_filter.linked_to = vec![SearchLinkedRecord::Mention, SearchLinkedRecord::Scene];
    assert_eq!(search(&fixture, mention_filter.clone()).total, 1);
    mention_filter.linked_to = vec![SearchLinkedRecord::Mention, SearchLinkedRecord::Event];
    assert_eq!(search(&fixture, mention_filter).total, 0);

    let mut scene_filter = input("harbour");
    scene_filter.linked_to = vec![SearchLinkedRecord::Scene];
    assert_eq!(search(&fixture, scene_filter).total, 0);

    let mut event_filter = input("wrong");
    event_filter.linked_to = vec![SearchLinkedRecord::Event];
    assert_eq!(search(&fixture, event_filter.clone()).total, 1);
    event_filter.linked_to = vec![SearchLinkedRecord::Event, SearchLinkedRecord::Fact];
    assert_eq!(search(&fixture, event_filter).total, 0);

    let mut fact_filter = input("lantern");
    fact_filter.linked_to = vec![SearchLinkedRecord::Fact, SearchLinkedRecord::Scene];
    let filtered = search(&fixture, fact_filter.clone());
    assert_eq!(filtered.total, 1);
    assert_eq!(only_item(&filtered).block_index, Some(1));

    // Rejected mentions, archived scenes, and archived events do not count.
    let project_id = fixture.project_id.clone();
    fixture
        .service
        .with_session(|session| {
            session.database.with_writer(|connection| {
                connection.execute(
                    "UPDATE entity_mentions SET status = 'rejected', reviewed_at = 'now'
                     WHERE id = 'mention-1';",
                    [],
                )?;
                connection.execute(
                    "UPDATE scenes SET archived_at = 'now' WHERE id = 'scene-1';",
                    [],
                )?;
                connection.execute(
                    "UPDATE events SET archived_at = 'now' WHERE id = 'event-1';",
                    [],
                )?;
                let _ = &project_id;
                Ok(())
            })
        })
        .expect("archive links");
    assert_eq!(search(&fixture, fact_filter).total, 0);
    let mut only_fact = input("lantern");
    only_fact.linked_to = vec![SearchLinkedRecord::Fact];
    assert_eq!(search(&fixture, only_fact).total, 1);
}

#[test]
fn respects_book_and_document_filters_limit_and_stable_order() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path());
    commit(
        &fixture,
        &fixture.first,
        &["Tide one.", "Tide two.", "Tide three."],
    );
    commit(&fixture, &fixture.second, &["Tide four."]);

    let mut by_book = input("tide");
    by_book.book_id = Some(fixture.book_id.clone());
    assert_eq!(search(&fixture, by_book).total, 4);

    let mut by_document = input("tide");
    by_document.document_id = Some(fixture.second.clone());
    let response = search(&fixture, by_document);
    assert_eq!(response.total, 1);
    assert_eq!(response.groups[0].document_id, fixture.second);

    let mut missing_book = input("tide");
    missing_book.book_id = Some("missing-book".to_string());
    assert_eq!(search(&fixture, missing_book).total, 0);

    let mut limited = input("tide");
    limited.limit = Some(2);
    let response = search(&fixture, limited.clone());
    assert_eq!(response.total, 4);
    let item_count: usize = response.groups.iter().map(|group| group.items.len()).sum();
    assert_eq!(item_count, 2);
    assert_eq!(response.groups[0].items.len(), 2);
    assert_eq!(response.groups[0].items[0].block_index, Some(0));
    assert_eq!(response.groups[0].items[1].block_index, Some(1));

    limited.limit = Some(999);
    assert_eq!(search(&fixture, limited).limit, 100);
}

#[test]
fn excludes_drafts_and_archived_documents_then_reindexes_restores() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path());
    commit(&fixture, &fixture.first, &["The lighthouse waited."]);
    commit(&fixture, &fixture.second, &["A second lighthouse waited."]);

    let loaded = fixture
        .service
        .with_session(|session| session.load_document(&fixture.first))
        .expect("load");
    fixture
        .service
        .with_session(|session| {
            session.save_draft(SaveDraftInput {
                document_id: fixture.first.clone(),
                content_json: document_json(&["A secret ferryman draft."]),
                base_revision_id: loaded.revision_id,
            })
        })
        .expect("draft");
    assert_eq!(search(&fixture, input("ferryman")).total, 0);
    assert_eq!(search(&fixture, input("lighthouse")).total, 2);

    fixture
        .service
        .with_session(|session| session.archive_document(&fixture.first))
        .expect("archive");
    let archived = search(&fixture, input("lighthouse"));
    assert_eq!(archived.total, 1);
    assert_eq!(archived.groups[0].document_id, fixture.second);

    fixture
        .service
        .with_session(|session| session.restore_document(&fixture.first))
        .expect("restore");
    let restored = search(&fixture, input("lighthouse"));
    assert_eq!(restored.total, 2);
    let status = fixture
        .service
        .with_session(|session| session.search_index_status())
        .expect("status");
    assert_eq!(status.indexed_documents, 2);
    assert_eq!(status.indexed_revisions, 2);
}

#[test]
fn recovers_missing_or_damaged_index_blocks_and_indexes_empty_revisions_once() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path());
    let first_revision = commit(&fixture, &fixture.first, &["The lighthouse waited."]);
    let empty_revision = commit_json(&fixture, &fixture.second, &document_json(&[""]));

    fixture
        .service
        .with_session(|session| {
            assert_eq!(session.search_index_lag()?, 0);
            session.ensure_search_index()?;
            assert_eq!(session.search_index_lag()?, 0);
            let status = session.search_index_status()?;
            assert_eq!(status.indexed_documents, 2);
            assert_eq!(status.indexed_revisions, 2);
            assert_eq!(status.indexed_blocks, 1);
            Ok(())
        })
        .expect("initial index");
    assert_eq!(search(&fixture, input("lighthouse")).total, 1);

    fixture
        .service
        .with_session(|session| {
            session.database.with_writer(|connection| {
                connection.execute(
                    "DELETE FROM search_blocks WHERE revision_id = ?1;",
                    params![first_revision],
                )?;
                Ok(())
            })
        })
        .expect("corrupt blocks");
    fixture
        .service
        .with_session(|session| {
            assert_eq!(session.search_index_lag()?, 1);
            Ok(())
        })
        .expect("lag");
    let recovered = search(&fixture, input("lighthouse"));
    assert_eq!(recovered.total, 1);

    fixture
        .service
        .with_session(|session| {
            session.database.with_writer(|connection| {
                connection.execute(
                    "DELETE FROM search_indexed_revisions WHERE revision_id = ?1;",
                    params![empty_revision],
                )?;
                Ok(())
            })
        })
        .expect("corrupt revision row");
    fixture
        .service
        .with_session(|session| {
            assert!(session.search_index_lag()? >= 1);
            session.ensure_search_index()?;
            assert_eq!(session.search_index_lag()?, 0);
            Ok(())
        })
        .expect("ensure empty revision");
    let status = fixture
        .service
        .with_session(|session| session.rebuild_search_index())
        .expect("rebuild");
    assert_eq!(status.indexed_revisions, 2);
    assert_eq!(status.indexed_blocks, 1);
}

#[test]
fn rename_updates_all_indexed_revision_titles() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path());
    commit(&fixture, &fixture.first, &["The harbour was wider."]);
    commit(&fixture, &fixture.first, &["The harbour was quieter."]);

    fixture
        .service
        .with_session(|session| {
            session.rename_document(crate::dto::RenameDocumentInput {
                document_id: fixture.first.clone(),
                title: "A New Harbour".to_string(),
            })
        })
        .expect("rename");

    let mut all = input("harbour");
    all.revision_scope = SearchRevisionScope::All;
    let response = search(&fixture, all);
    assert_eq!(response.total, 2);
    for group in &response.groups {
        assert_eq!(group.document_title, "A New Harbour");
    }
}

#[test]
fn keeps_projects_isolated() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path());
    commit(&fixture, &fixture.first, &["Unique harbour text."]);

    let second_service =
        ProjectService::new(dir.path().join("other-app-data"), "0.1.0-test").expect("service");
    second_service
        .create_project(CreateProjectInput {
            parent_directory: dir.path().join("other").display().to_string(),
            name: "Other Project".to_string(),
        })
        .expect("second project");
    let isolated = second_service
        .with_session(|session| session.search(input("harbour")))
        .expect("isolated search");
    assert_eq!(isolated.total, 0);
    assert_eq!(search(&fixture, input("harbour")).total, 1);
}

fn long_content(chapter: usize) -> String {
    let paragraphs: Vec<Value> = (0..50)
        .map(|paragraph| {
            let text = if chapter == 12 && paragraph == 25 {
                "The needleword waited in the middle of the long manuscript.".to_string()
            } else {
                "the harbour tide salt ".repeat(25)
            };
            json!({
                "type": "paragraph",
                "content": [{ "type": "text", "text": text }]
            })
        })
        .collect();
    json!({ "type": "doc", "content": paragraphs }).to_string()
}

fn large_setup(directory: &Path) -> Fixture {
    let fixture = setup(directory);
    for chapter in 0..26 {
        let document = if chapter == 0 {
            fixture
                .service
                .with_session(|session| session.load_document(&fixture.first))
                .map(|loaded| loaded.document_id)
                .expect("first")
        } else if chapter == 1 {
            fixture.second.clone()
        } else {
            fixture
                .service
                .with_session(|session| {
                    session.create_document(CreateDocumentInput {
                        book_id: fixture.book_id.clone(),
                        parent_id: None,
                        kind: "chapter".to_string(),
                        title: format!("Chapter {}", chapter + 1),
                    })
                })
                .expect("document")
                .id
        };
        commit_json(&fixture, &document, &long_content(chapter));
    }
    fixture
}

#[test]
#[ignore = "manual 130k-word source-grounded search latency baseline"]
fn searches_130k_words_within_budget() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = large_setup(dir.path());

    let indexed = fixture
        .service
        .with_session(|session| {
            let started = Instant::now();
            let status = session.rebuild_search_index()?;
            Ok((status, started.elapsed()))
        })
        .expect("rebuild");

    let mut samples = Vec::new();
    for _ in 0..20 {
        let started = Instant::now();
        let results = search(&fixture, input("needleword"));
        assert_eq!(results.total, 1);
        assert_eq!(results.groups.len(), 1);
        samples.push(started.elapsed().as_secs_f64() * 1000.0);
    }
    samples.sort_by(|left, right| left.total_cmp(right));
    let median = samples[samples.len() / 2];
    println!(
        "130k grounded search: {} documents / {} revisions / {} blocks, rebuild {:.1} ms, query median {:.1} ms, worst {:.1} ms",
        indexed.0.indexed_documents,
        indexed.0.indexed_revisions,
        indexed.0.indexed_blocks,
        indexed.1.as_secs_f64() * 1000.0,
        median,
        samples.last().copied().unwrap_or_default()
    );
    assert!(median < 250.0, "median query latency was {median:.1} ms");
}

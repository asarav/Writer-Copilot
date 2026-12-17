use super::*;
use crate::application::{LocalRunFinish, ProjectService};
use crate::domain::narrative::EntityKind;
use crate::dto::{
    CommitRevisionInput, ContextPackageInput, CreateBookInput, CreateDocumentInput,
    CreateEntityInput, CreateProjectInput, LocalAssistantSettings, StartLocalAssistantRunInput,
};

fn paragraph_doc(paragraphs: &[&str]) -> String {
    serde_json::json!({
        "type": "doc",
        "content": paragraphs.iter().map(|text| serde_json::json!({
            "type": "paragraph",
            "content": [{ "type": "text", "text": text }]
        })).collect::<Vec<_>>()
    })
    .to_string()
}

struct Fixture {
    _dir: tempfile::TempDir,
    service: ProjectService,
    chapter_id: String,
}

fn make_fixture(name: &str, paragraphs: &[&str]) -> Fixture {
    let dir = tempfile::tempdir().expect("temp dir");
    let service = ProjectService::new(dir.path().join("app-data"), "0.1.0-test").expect("service");
    service
        .create_project(CreateProjectInput {
            parent_directory: dir.path().display().to_string(),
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
    let chapter = service
        .with_session(|session| {
            session.create_document(CreateDocumentInput {
                book_id: book.id,
                parent_id: None,
                kind: "chapter".to_string(),
                title: "Chapter One".to_string(),
            })
        })
        .expect("chapter");
    service
        .with_session(|session| {
            session.commit_revision(CommitRevisionInput {
                document_id: chapter.id.clone(),
                content_json: paragraph_doc(paragraphs),
                base_revision_id: None,
                reason: "manual".to_string(),
            })
        })
        .expect("revision");
    Fixture {
        _dir: dir,
        service,
        chapter_id: chapter.id,
    }
}

fn enable(fixture: &Fixture) {
    fixture
        .service
        .save_local_assistant_settings(LocalAssistantSettings {
            enabled: true,
            endpoint: "http://127.0.0.1:11434/v1/chat/completions".to_string(),
            model: "qwen2.5:7b".to_string(),
            ..LocalAssistantSettings::default()
        })
        .expect("save settings");
    fixture
        .service
        .with_session(|session| session.set_project_local_assistant_permission(true))
        .expect("allow project");
}

fn package(fixture: &Fixture, include_entities: bool) -> crate::dto::ContextPackage {
    fixture
        .service
        .with_session(|session| {
            session.get_context_package(ContextPackageInput {
                document_ids: vec![fixture.chapter_id.clone()],
                include_entities,
                ..Default::default()
            })
        })
        .expect("package")
}

fn start_input(fixture: &Fixture, include_entities: bool) -> StartLocalAssistantRunInput {
    let package = package(fixture, include_entities);
    StartLocalAssistantRunInput {
        context_package: ContextPackageInput {
            document_ids: vec![fixture.chapter_id.clone()],
            include_entities,
            ..Default::default()
        },
        template_id: LocalAssistantTemplateId::RevisionQuestions,
        expected_digest: package.digest,
    }
}

fn revision_snapshot(fixture: &Fixture) -> (i64, String, Option<String>) {
    fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                let count: i64 =
                    connection
                        .query_row("SELECT COUNT(*) FROM revisions;", [], |row| row.get(0))?;
                let hash: String = connection.query_row(
                    "SELECT content_hash FROM revisions ORDER BY revision_number DESC LIMIT 1;",
                    [],
                    |row| row.get(0),
                )?;
                let current: Option<String> = connection.query_row(
                    "SELECT current_revision_id FROM documents WHERE id = ?1;",
                    params![fixture.chapter_id],
                    |row| row.get(0),
                )?;
                Ok((count, hash, current))
            })
        })
        .expect("snapshot")
}

#[test]
fn cited_run_creates_anchored_note_and_never_edits_manuscript() {
    let fixture = make_fixture("Cited", &["The harbour was quiet."]);
    enable(&fixture);
    let before = revision_snapshot(&fixture);
    let prepared = fixture
        .service
        .start_local_assistant_run(start_input(&fixture, false))
        .expect("prepared");
    let content = "NOTE: Opening image\nOBSERVATION: The first block shows a quiet harbour [C1].\nSUGGESTION: Ask what the first line promises the reader.\nSOURCES: [C1], [C99]";
    let event = fixture
        .service
        .with_session(|session| {
            session.finish_local_assistant_run_with_catalog(
                &prepared.started.run_id,
                LocalRunFinish::Completed(content.to_string()),
                Some(&prepared.citation_catalog),
            )
        })
        .expect("finish");
    let suggestion = event.suggestion.expect("suggestion");
    assert_eq!(suggestion.advisory_note_count, 1);

    let notes = fixture
        .service
        .with_session(|session| session.list_advisory_notes())
        .expect("notes");
    assert_eq!(notes.notes.len(), 1);
    let note = &notes.notes[0];
    assert_eq!(note.title, "Opening image");
    assert_eq!(note.observation, "The first block shows a quiet harbour.");
    assert_eq!(note.anchors.len(), 1);
    assert_eq!(note.anchors[0].kind, AdvisoryAnchorKind::Manuscript);
    assert_eq!(note.anchors[0].state, AdvisoryAnchorState::Current);
    assert_eq!(note.anchors[0].block_index, Some(0));
    assert_eq!(
        note.anchors[0].document_title.as_deref(),
        Some("Chapter One")
    );
    assert_eq!(note.anchors[0].revision_number, Some(1));
    assert!(
        note.anchors[0]
            .excerpt_hash
            .as_deref()
            .is_some_and(|hash| hash.len() == 64)
    );
    assert_eq!(revision_snapshot(&fixture), before);
}

#[test]
fn new_commit_marks_manuscript_anchor_stale_and_fail_closed() {
    let fixture = make_fixture("Stale", &["The harbour was quiet."]);
    enable(&fixture);
    let prepared = fixture
        .service
        .start_local_assistant_run(start_input(&fixture, false))
        .expect("prepared");
    fixture
        .service
        .with_session(|session| {
            session.finish_local_assistant_run_with_catalog(
                &prepared.started.run_id,
                LocalRunFinish::Completed(
                    "NOTE: Check\nOBSERVATION: One line [C1].\nSUGGESTION: None\nSOURCES: [C1]"
                        .to_string(),
                ),
                Some(&prepared.citation_catalog),
            )
        })
        .expect("finish");
    let (_, _, current) = revision_snapshot(&fixture);
    fixture
        .service
        .with_session(|session| {
            session.commit_revision(CommitRevisionInput {
                document_id: fixture.chapter_id.clone(),
                content_json: paragraph_doc(&["The harbour was busy."]),
                base_revision_id: current,
                reason: "manual".to_string(),
            })
        })
        .expect("second revision");
    let notes = fixture
        .service
        .with_session(|session| session.list_advisory_notes())
        .expect("notes");
    assert_eq!(notes.notes[0].anchors[0].state, AdvisoryAnchorState::Stale);
    assert!(notes.notes[0].anchors[0].stale_reason.is_some());
    assert!(notes.notes[0].anchors[0].excerpt.contains("quiet"));
}

#[test]
fn decisions_persist_and_dismiss_cascades_only_open_notes() {
    let fixture = make_fixture("Decisions", &["She waited."]);
    enable(&fixture);
    let prepared = fixture
        .service
        .start_local_assistant_run(start_input(&fixture, false))
        .expect("prepared");
    let content = "NOTE: First\nOBSERVATION: Point one [C1].\nSUGGESTION: None\nSOURCES: [C1]\n\nNOTE: Second\nOBSERVATION: Point two [C1].\nSUGGESTION: None\nSOURCES: [C1]";
    let suggestion = fixture
        .service
        .with_session(|session| {
            session
                .finish_local_assistant_run_with_catalog(
                    &prepared.started.run_id,
                    LocalRunFinish::Completed(content.to_string()),
                    Some(&prepared.citation_catalog),
                )
                .map(|event| event.suggestion.expect("suggestion"))
        })
        .expect("finish");
    assert_eq!(suggestion.advisory_note_count, 2);
    let notes = fixture
        .service
        .with_session(|session| session.list_advisory_notes())
        .expect("notes");
    let intentional_id = notes.notes[0].id.clone();
    let open_id = notes.notes[1].id.clone();
    let updated = fixture
        .service
        .with_session(|session| {
            session.set_advisory_note_status(&intentional_id, AdvisoryNoteStatus::Intentional)
        })
        .expect("mark intentional");
    assert_eq!(updated.status, AdvisoryNoteStatus::Intentional);
    fixture
        .service
        .with_session(|session| session.dismiss_local_assistant_suggestion(&suggestion.id))
        .expect("dismiss draft");
    let after = fixture
        .service
        .with_session(|session| session.list_advisory_notes())
        .expect("notes");
    let by_id = |id: &str| after.notes.iter().find(|note| note.id == id).expect("note");
    assert_eq!(
        by_id(&intentional_id).status,
        AdvisoryNoteStatus::Intentional
    );
    assert_eq!(by_id(&open_id).status, AdvisoryNoteStatus::Dismissed);
}

#[test]
fn record_anchor_becomes_stale_when_record_is_archived() {
    let fixture = make_fixture("RecordAnchor", &["The harbour was quiet."]);
    enable(&fixture);
    let entity = fixture
        .service
        .with_session(|session| {
            session.create_entity(CreateEntityInput {
                kind: EntityKind::Character,
                name: "Mara".to_string(),
                description: None,
            })
        })
        .expect("entity");
    let prepared = fixture
        .service
        .start_local_assistant_run(start_input(&fixture, true))
        .expect("prepared");
    let content = "NOTE: Character check\nOBSERVATION: Mara appears in the entity list [C2].\nSUGGESTION: None\nSOURCES: [C2]";
    fixture
        .service
        .with_session(|session| {
            session.finish_local_assistant_run_with_catalog(
                &prepared.started.run_id,
                LocalRunFinish::Completed(content.to_string()),
                Some(&prepared.citation_catalog),
            )
        })
        .expect("finish");
    let notes = fixture
        .service
        .with_session(|session| session.list_advisory_notes())
        .expect("notes");
    assert_eq!(notes.notes[0].anchors[0].kind, AdvisoryAnchorKind::Record);
    assert_eq!(
        notes.notes[0].anchors[0].state,
        AdvisoryAnchorState::Current
    );
    fixture
        .service
        .with_session(|session| {
            session.database.with_writer(|connection| {
                connection.execute(
                    "UPDATE entities SET status = 'archived', archived_at = 'now' WHERE id = ?1;",
                    params![entity.id],
                )?;
                Ok(())
            })
        })
        .expect("archive");
    let after = fixture
        .service
        .with_session(|session| session.list_advisory_notes())
        .expect("notes");
    assert_eq!(after.notes[0].anchors[0].state, AdvisoryAnchorState::Stale);
}

#[test]
fn uncited_or_non_anchorable_notes_are_not_stored() {
    let fixture = make_fixture("Uncited", &["A line."]);
    enable(&fixture);
    let prepared = fixture
        .service
        .start_local_assistant_run(start_input(&fixture, false))
        .expect("prepared");
    let event = fixture
        .service
        .with_session(|session| {
            session.finish_local_assistant_run_with_catalog(
                &prepared.started.run_id,
                LocalRunFinish::Completed(
                    "NOTE: General\nOBSERVATION: No source label here.\nSUGGESTION: None\nSOURCES: none"
                        .to_string(),
                ),
                Some(&prepared.citation_catalog),
            )
        })
        .expect("finish");
    assert_eq!(event.suggestion.expect("suggestion").advisory_note_count, 0);
    let notes = fixture
        .service
        .with_session(|session| session.list_advisory_notes())
        .expect("notes");
    assert!(notes.notes.is_empty());
}

#[test]
fn creative_templates_store_bounded_fields_defaults_and_never_edit_manuscript() {
    let fixture = make_fixture("Creative", &["The harbour was quiet."]);
    enable(&fixture);
    let before = revision_snapshot(&fixture);
    let long = "b".repeat(1500);
    for (template_id, content) in [
        (
            LocalAssistantTemplateId::ExploreCreativeAngles,
            "NOTE: Lantern quay\nDIMENSION: Creative combinations [C1]\nOBSERVATION: The quay joins familiar lanterns with a tidal map. [C1]\nSUGGESTION: Ask which detail could be made stranger. [C1]\nALTERNATIVES: Keep the warm quay; or make the lanterns a warning. [C1]\nUNCERTAINTY: Limited to the selected chapter. [C1]\nSOURCES: [C1]",
        ),
        (
            LocalAssistantTemplateId::SuggestStoryDirections,
            &format!(
                "NOTE: Directions\nOBSERVATION: The harbour scene currently sets a quiet mood. [C1]\nSUGGESTION: Compare these directions.\nALTERNATIVES: {long} [C1]\nSOURCES: [C1]"
            ),
        ),
    ] {
        let package = package(&fixture, false);
        let prepared = fixture
            .service
            .start_local_assistant_run(StartLocalAssistantRunInput {
                context_package: ContextPackageInput {
                    document_ids: vec![fixture.chapter_id.clone()],
                    ..Default::default()
                },
                template_id,
                expected_digest: package.digest,
            })
            .expect("prepared");
        fixture
            .service
            .with_session(|session| {
                session.finish_local_assistant_run_with_catalog(
                    &prepared.started.run_id,
                    LocalRunFinish::Completed(content.to_string()),
                    Some(&prepared.citation_catalog),
                )
            })
            .expect("finish");
    }
    let notes = fixture
        .service
        .with_session(|session| session.list_advisory_notes())
        .expect("notes");
    assert_eq!(notes.notes.len(), 2);
    let angles = notes
        .notes
        .iter()
        .find(|note| note.template_id == LocalAssistantTemplateId::ExploreCreativeAngles)
        .expect("angles note");
    assert_eq!(angles.dimension.as_deref(), Some("Creative combinations"));
    assert!(
        angles
            .alternatives
            .as_deref()
            .is_some_and(|value| value.contains("Keep the warm quay"))
    );
    assert_eq!(
        angles.uncertainty.as_deref(),
        Some("Limited to the selected chapter.")
    );
    let directions = notes
        .notes
        .iter()
        .find(|note| note.template_id == LocalAssistantTemplateId::SuggestStoryDirections)
        .expect("directions note");
    assert_eq!(
        directions.dimension.as_deref(),
        Some(crate::domain::advisory_notes::ADVISORY_NOT_STATED)
    );
    assert_eq!(
        directions.uncertainty.as_deref(),
        Some(crate::domain::advisory_notes::ADVISORY_NOT_STATED)
    );
    assert!(
        directions
            .alternatives
            .as_ref()
            .is_some_and(|value| value.chars().count() <= 1200)
    );
    assert_eq!(revision_snapshot(&fixture), before);
}

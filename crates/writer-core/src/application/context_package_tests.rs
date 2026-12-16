use super::{CONTEXT_MAX_TOKENS, CONTEXT_WARNING_TOKENS};
use crate::application::project_service::ProjectService;
use crate::domain::narrative::{EntityKind, FactFrame, FactReviewStatus, FactValueType};
use crate::domain::narrative_structure::TimelineKind;
use crate::domain::style_profile::{NarrativeDistance, NarrativeTense, PointOfView};
use crate::dto::{
    CommitRevisionInput, ContextBudgetStatus, ContextPackageInput, ContextSectionKind,
    ContextSelectionInput, CreateBookInput, CreateDocumentInput, CreateEntityInput,
    CreateEventInput, CreateFactInput, CreateNarrativeTimelineInput, CreateProjectInput,
    CreateSceneInput, EditorialResolutionAction, NarrativeOrder, ResolveEditorialSignalInput,
    ReviewFactInput, SaveReaderRevealInput, UpdateProjectStyleProfileInput,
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

fn empty_order() -> NarrativeOrder {
    NarrativeOrder {
        story_order: None,
        reveal_order: None,
        manuscript_order: None,
    }
}

struct Fixture {
    _dir: tempfile::TempDir,
    service: ProjectService,
    chapter_id: String,
    revision_id: String,
    frame_id: String,
}

fn fixture(name: &str, paragraphs: &[&str]) -> Fixture {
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
    let revision = service
        .with_session(|session| {
            session.commit_revision(CommitRevisionInput {
                document_id: chapter.id.clone(),
                content_json: paragraph_doc(paragraphs),
                base_revision_id: None,
                reason: "manual".to_string(),
            })
        })
        .expect("revision");
    let frame_id = service
        .with_session(|session| session.get_narrative_structure())
        .expect("structure")
        .default_frame_id;
    Fixture {
        _dir: dir,
        service,
        chapter_id: chapter.id,
        revision_id: revision.id,
        frame_id,
    }
}

fn read_only_input(chapter_id: &str) -> ContextPackageInput {
    ContextPackageInput {
        document_ids: vec![chapter_id.to_string()],
        ..Default::default()
    }
}

#[test]
fn preview_is_deterministic_read_only_and_ordered() {
    let fixture = fixture(
        "Context Determinism",
        &[
            "She waited. The harbour was very quiet.",
            "“Come back,” she said. “Now.”",
        ],
    );
    fixture
        .service
        .with_session(|session| {
            session.update_project_style_profile(UpdateProjectStyleProfileInput {
                audience: "Adult literary readers".to_string(),
                genres: vec!["Speculative".to_string()],
                point_of_view: PointOfView::ThirdLimited,
                tense: NarrativeTense::Past,
                narrative_distance: NarrativeDistance::Close,
                voice_notes: "Spare and concrete.".to_string(),
                style_preferences: String::new(),
                avoid_list: "Purple prose".to_string(),
                content_boundaries: String::new(),
            })
        })
        .expect("style profile");
    let entity = fixture
        .service
        .with_session(|session| {
            session.create_entity(CreateEntityInput {
                name: "Harbour".to_string(),
                kind: EntityKind::Location,
                description: Some("A quiet port.".to_string()),
            })
        })
        .expect("entity");
    fixture
        .service
        .with_session(|session| {
            session.create_fact(CreateFactInput {
                subject_entity_id: entity.id.clone(),
                predicate: "keeps".to_string(),
                object_entity_id: None,
                object_value: Some("the coast records".to_string()),
                value_type: FactValueType::Text,
                frame: FactFrame::Objective,
                timeline: None,
                valid_from: None,
                valid_to: None,
                temporal_note: None,
                confidence: None,
            })
        })
        .expect("fact");

    let input = ContextPackageInput {
        document_ids: vec![fixture.chapter_id.clone()],
        frame_id: Some(fixture.frame_id.clone()),
        include_style_profile: true,
        include_brief_metrics: true,
        include_entities: true,
        include_facts: true,
        ..Default::default()
    };
    let audit_before: i64 = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                Ok(connection
                    .query_row("SELECT COUNT(*) FROM audit_events;", [], |row| row.get(0))?)
            })
        })
        .expect("audit before");
    let first = fixture
        .service
        .with_session(|session| session.get_context_package(input.clone()))
        .expect("first preview");
    let second = fixture
        .service
        .with_session(|session| session.get_context_package(input))
        .expect("second preview");
    let audit_after: i64 = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                Ok(connection
                    .query_row("SELECT COUNT(*) FROM audit_events;", [], |row| row.get(0))?)
            })
        })
        .expect("audit after");

    assert_eq!(audit_before, audit_after);
    assert_eq!(first.digest, second.digest);
    assert_eq!(first.sections.len(), second.sections.len());
    assert_eq!(first.entry_count, 6);
    assert_eq!(first.scope.revision_policy, "committed");
    assert_eq!(first.scope.documents.len(), 1);
    assert_eq!(first.scope.documents[0].revision_id, fixture.revision_id);
    assert_eq!(
        first
            .sections
            .iter()
            .map(|section| section.kind)
            .collect::<Vec<_>>(),
        vec![
            ContextSectionKind::Manuscript,
            ContextSectionKind::StyleProfile,
            ContextSectionKind::BriefMetrics,
            ContextSectionKind::Entities,
            ContextSectionKind::Facts,
        ]
    );
    let manuscript = &first.sections[0];
    assert_eq!(manuscript.entries.len(), 2);
    assert_eq!(manuscript.entries[0].source.block_index, Some(0));
    assert_eq!(manuscript.entries[0].title, "Chapter One · Block 1");
    assert_eq!(manuscript.entries[1].source.block_index, Some(1));
    assert!(
        first.sections[1].entries[0]
            .content
            .contains("Audience: Adult literary readers")
    );
    assert!(
        first.sections[4].entries[0]
            .content
            .contains("Subject: Harbour")
    );
    assert!(
        first.sections[4].entries[0]
            .content
            .contains("Object: the coast records")
    );
    assert_eq!(first.budget_status, ContextBudgetStatus::Ok);
    assert!(first.warnings.is_empty());
    assert_eq!(first.max_tokens, CONTEXT_MAX_TOKENS);
    assert_eq!(first.warning_threshold_tokens, CONTEXT_WARNING_TOKENS);
    assert_eq!(
        first.estimated_tokens,
        first
            .sections
            .iter()
            .map(|section| section.estimated_tokens)
            .sum::<u32>()
    );
    assert!(first.estimated_tokens >= first.character_count.div_ceil(4));
}

#[test]
fn selection_is_limited_to_committed_blocks_and_valid_scope() {
    let fixture = fixture(
        "Context Selection",
        &["First paragraph.", "Second paragraph.", "Third paragraph."],
    );
    let book_id = fixture
        .service
        .with_session(|session| {
            let workspace = session.workspace()?;
            Ok(workspace.books[0].id.clone())
        })
        .expect("book id");
    let _other = fixture
        .service
        .with_session(|session| {
            session.create_document(CreateDocumentInput {
                book_id: book_id.clone(),
                parent_id: None,
                kind: "chapter".to_string(),
                title: "Chapter Two".to_string(),
            })
        })
        .expect("other chapter");
    let archived = fixture
        .service
        .with_session(|session| {
            session.create_document(CreateDocumentInput {
                book_id: book_id.clone(),
                parent_id: None,
                kind: "chapter".to_string(),
                title: "Archived Chapter".to_string(),
            })
        })
        .expect("archived chapter");
    fixture
        .service
        .with_session(|session| session.archive_document(&archived.id))
        .expect("archive");
    let uncommitted = fixture
        .service
        .with_session(|session| {
            session.create_document(CreateDocumentInput {
                book_id,
                parent_id: None,
                kind: "chapter".to_string(),
                title: "Empty Chapter".to_string(),
            })
        })
        .expect("empty chapter");

    let selection = ContextPackageInput {
        selection: Some(ContextSelectionInput {
            document_id: fixture.chapter_id.clone(),
            start_block: 1,
            end_block: 1,
        }),
        include_style_profile: true,
        include_brief_metrics: true,
        ..Default::default()
    };
    let package = fixture
        .service
        .with_session(|session| session.get_context_package(selection))
        .expect("selection preview");
    assert_eq!(package.scope.documents[0].block_start, Some(1));
    assert_eq!(package.scope.documents[0].block_end, Some(1));
    let manuscript = &package.sections[0];
    assert_eq!(manuscript.entries.len(), 1);
    assert_eq!(manuscript.entries[0].source.block_index, Some(1));
    assert_eq!(manuscript.entries[0].content, "Second paragraph.");
    assert_eq!(manuscript.entries[0].source.char_start, Some(0));
    assert!(
        package
            .exclusions
            .iter()
            .any(|item| item.label == "Blocks outside the passage" && item.count == 2)
    );
    assert!(
        package
            .exclusions
            .iter()
            .any(|item| item.label == "Chapters not selected" && item.count == 2)
    );
    assert!(
        package
            .exclusions
            .iter()
            .any(|item| item.label == "Archived chapters" && item.count == 1)
    );
    assert!(package.exclusions.iter().any(
        |item| item.category == "style_profile" && item.reason == "No style profile is saved."
    ));

    let selection_error = |input: ContextPackageInput| {
        fixture
            .service
            .with_session(|session| session.get_context_package(input))
            .expect_err("expected validation error")
            .to_string()
    };
    let both = selection_error(ContextPackageInput {
        document_ids: vec![fixture.chapter_id.clone()],
        selection: Some(ContextSelectionInput {
            document_id: fixture.chapter_id.clone(),
            start_block: 0,
            end_block: 0,
        }),
        ..Default::default()
    });
    assert!(both.contains("not both"));
    let empty = selection_error(ContextPackageInput::default());
    assert!(empty.contains("Choose at least one chapter"));
    let reversed = selection_error(ContextPackageInput {
        selection: Some(ContextSelectionInput {
            document_id: fixture.chapter_id.clone(),
            start_block: 2,
            end_block: 1,
        }),
        ..Default::default()
    });
    assert!(reversed.contains("start block"));
    let outside = selection_error(ContextPackageInput {
        selection: Some(ContextSelectionInput {
            document_id: fixture.chapter_id.clone(),
            start_block: 0,
            end_block: 3,
        }),
        ..Default::default()
    });
    assert!(outside.contains("outside the committed chapter"));
    let archived_error = selection_error(read_only_input(&archived.id));
    assert!(archived_error.contains("archived"));
    let missing = selection_error(read_only_input(&uncommitted.id));
    assert!(missing.contains("no committed revision"));
    let foreign = selection_error(read_only_input("other-project-document"));
    assert!(foreign.contains("not part of this project"));
}

#[test]
fn filters_exclude_rejected_records_and_out_of_scope_rows() {
    let long_text = "word ".repeat(300);
    let fixture = fixture("Context Filters", &[long_text.as_str()]);
    fixture
        .service
        .with_session(|session| session.scan_editorial_signals())
        .expect("scan signals");
    let signals = fixture
        .service
        .with_session(|session| session.list_editorial_signals(Default::default()))
        .expect("signals");
    assert!(signals.items.len() >= 2);
    let dismissed_id = signals
        .items
        .iter()
        .find(|signal| signal.block_id != "summary")
        .expect("block signal")
        .id
        .clone();
    fixture
        .service
        .with_session(|session| {
            session.resolve_editorial_signal(ResolveEditorialSignalInput {
                signal_id: dismissed_id,
                action: EditorialResolutionAction::Dismissed,
            })
        })
        .expect("dismiss signal");

    let entity = fixture
        .service
        .with_session(|session| {
            session.create_entity(CreateEntityInput {
                name: "Harbour".to_string(),
                kind: EntityKind::Location,
                description: None,
            })
        })
        .expect("entity");
    let rejected_fact = fixture
        .service
        .with_session(|session| {
            session.create_fact(CreateFactInput {
                subject_entity_id: entity.id.clone(),
                predicate: "is".to_string(),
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
        .expect("fact");
    fixture
        .service
        .with_session(|session| {
            session.review_fact(ReviewFactInput {
                fact_id: rejected_fact.id,
                status: FactReviewStatus::Rejected,
                note: None,
            })
        })
        .expect("reject fact");
    let active_fact = fixture
        .service
        .with_session(|session| {
            session.create_fact(CreateFactInput {
                subject_entity_id: entity.id.clone(),
                predicate: "hosts".to_string(),
                object_entity_id: None,
                object_value: Some("boats".to_string()),
                value_type: FactValueType::Text,
                frame: FactFrame::Objective,
                timeline: None,
                valid_from: None,
                valid_to: None,
                temporal_note: None,
                confidence: None,
            })
        })
        .expect("active fact");
    let timeline = fixture
        .service
        .with_session(|session| {
            session.create_narrative_timeline(CreateNarrativeTimelineInput {
                parent_id: None,
                label: "Present".to_string(),
                kind: TimelineKind::Story,
                description: None,
            })
        })
        .expect("timeline");
    let _scene_other_timeline = fixture
        .service
        .with_session(|session| {
            session.create_scene(CreateSceneInput {
                document_id: fixture.chapter_id.clone(),
                revision_id: fixture.revision_id.clone(),
                start_block: 0,
                end_block: 0,
                title: "Untimed".to_string(),
                summary: Some("No timeline.".to_string()),
                frame_id: fixture.frame_id.clone(),
                timeline_id: None,
                location_entity_id: None,
                order: NarrativeOrder {
                    story_order: None,
                    reveal_order: Some(1),
                    manuscript_order: None,
                },
            })
        })
        .expect("scene");
    let scene_included = fixture
        .service
        .with_session(|session| {
            session.create_scene(CreateSceneInput {
                document_id: fixture.chapter_id.clone(),
                revision_id: fixture.revision_id.clone(),
                start_block: 0,
                end_block: 0,
                title: "Included scene".to_string(),
                summary: Some("Fits the filter.".to_string()),
                frame_id: fixture.frame_id.clone(),
                timeline_id: Some(timeline.id.clone()),
                location_entity_id: None,
                order: NarrativeOrder {
                    story_order: None,
                    reveal_order: Some(1),
                    manuscript_order: None,
                },
            })
        })
        .expect("scene");
    let _scene_reveal = fixture
        .service
        .with_session(|session| {
            session.create_scene(CreateSceneInput {
                document_id: fixture.chapter_id.clone(),
                revision_id: fixture.revision_id.clone(),
                start_block: 0,
                end_block: 0,
                title: "Later scene".to_string(),
                summary: Some("Above the limit.".to_string()),
                frame_id: fixture.frame_id.clone(),
                timeline_id: Some(timeline.id.clone()),
                location_entity_id: None,
                order: NarrativeOrder {
                    story_order: None,
                    reveal_order: Some(5),
                    manuscript_order: None,
                },
            })
        })
        .expect("scene");
    fixture
        .service
        .with_session(|session| {
            session.create_event(CreateEventInput {
                title: "The quiet return".to_string(),
                summary: Some("No reveal order.".to_string()),
                frame_id: fixture.frame_id.clone(),
                timeline_id: Some(timeline.id.clone()),
                location_entity_id: None,
                time_label: None,
                valid_from: None,
                valid_to: None,
                order: empty_order(),
            })
        })
        .expect("event");
    let other_chapter = fixture
        .service
        .with_session(|session| {
            let workspace = session.workspace()?;
            let book_id = workspace.books[0].id.clone();
            let chapter = session.create_document(CreateDocumentInput {
                book_id,
                parent_id: None,
                kind: "chapter".to_string(),
                title: "Chapter Two".to_string(),
            })?;
            let revision = session.commit_revision(CommitRevisionInput {
                document_id: chapter.id.clone(),
                content_json: paragraph_doc(&["Another chapter."]),
                base_revision_id: None,
                reason: "manual".to_string(),
            })?;
            Ok((chapter.id, revision.id))
        })
        .expect("other chapter");
    fixture
        .service
        .with_session(|session| {
            session.save_reader_reveal(SaveReaderRevealInput {
                reveal_id: None,
                claim: "The other chapter's secret.".to_string(),
                document_id: other_chapter.0.clone(),
                revision_id: other_chapter.1.clone(),
                block_index: 0,
                char_start: Some(0),
                char_end: Some(8),
            })
        })
        .expect("other reveal");

    let package = fixture
        .service
        .with_session(|session| {
            session.get_context_package(ContextPackageInput {
                document_ids: vec![fixture.chapter_id.clone()],
                timeline_id: Some(timeline.id.clone()),
                reveal_limit: Some(2),
                include_style_profile: true,
                include_facts: true,
                include_scenes: true,
                include_events: true,
                include_knowledge_boundaries: true,
                include_signals: true,
                ..Default::default()
            })
        })
        .expect("preview");
    let section = |kind: ContextSectionKind| {
        package
            .sections
            .iter()
            .find(|section| section.kind == kind)
            .expect("section")
    };
    let facts = section(ContextSectionKind::Facts);
    assert_eq!(facts.entries.len(), 1);
    assert_eq!(
        facts.entries[0].source.record_id.as_deref(),
        Some(active_fact.id.as_str())
    );
    assert!(package.exclusions.iter().any(|item| {
        item.category == "facts" && item.label == "Rejected or superseded facts" && item.count == 1
    }));
    assert!(package.exclusions.iter().any(
        |item| item.category == "style_profile" && item.reason == "No style profile is saved."
    ));
    let scenes = section(ContextSectionKind::Scenes);
    assert_eq!(scenes.entries.len(), 1);
    assert_eq!(
        scenes.entries[0].source.record_id.as_deref(),
        Some(scene_included.id.as_str())
    );
    assert!(package.exclusions.iter().any(|item| {
        item.category == "scenes" && item.label == "Scenes outside the timeline" && item.count == 1
    }));
    assert!(package.exclusions.iter().any(|item| {
        item.category == "scenes"
            && item.label == "Scenes above the reveal limit"
            && item.count == 1
    }));
    let events = section(ContextSectionKind::Events);
    assert!(events.entries.is_empty());
    assert!(package.exclusions.iter().any(|item| {
        item.category == "events"
            && item.label == "Events above the reveal limit"
            && item.count == 1
    }));
    let knowledge = section(ContextSectionKind::KnowledgeBoundaries);
    assert!(knowledge.entries.is_empty());
    assert!(package.exclusions.iter().any(|item| {
        item.category == "knowledge_boundaries"
            && item.label == "Reader reveals outside the selected chapters"
            && item.count == 1
    }));
    let signals_section = section(ContextSectionKind::EditorialSignals);
    assert!(!signals_section.entries.is_empty());
    assert!(
        signals_section
            .entries
            .iter()
            .all(|entry| entry.kind == "editorial_signal")
    );
    assert!(package.exclusions.iter().any(|item| {
        item.category == "editorial_signals" && item.label == "Decided signals" && item.count == 1
    }));
    assert!(package.exclusions.iter().any(|item| {
        item.category == "entities" && item.count == 1 && item.reason == "Not included by scope."
    }));
}

#[test]
fn oversized_scope_is_rejected_and_large_scope_warns() {
    let large = "a".repeat(10_000);
    let budget_fixture = fixture("Context Budget", &[large.as_str()]);
    let warning = budget_fixture
        .service
        .with_session(|session| {
            session.get_context_package(ContextPackageInput {
                document_ids: vec![budget_fixture.chapter_id.clone()],
                ..Default::default()
            })
        })
        .expect("warning preview");
    assert_eq!(warning.estimated_tokens, 2_500);
    assert_eq!(warning.budget_status, ContextBudgetStatus::Warning);
    assert_eq!(
        warning.warnings[0],
        "This preview is large: about 2500 tokens. Check the target model's context limit before sending."
    );

    let huge = "a".repeat(50_000);
    let oversized = fixture("Context Oversized", &[huge.as_str()]);
    let error = oversized
        .service
        .with_session(|session| {
            session.get_context_package(ContextPackageInput {
                document_ids: vec![oversized.chapter_id.clone()],
                ..Default::default()
            })
        })
        .expect_err("oversized scope should fail");
    let message = error.to_string();
    assert!(message.contains("too large"), "{message}");
    assert!(message.contains("12500"), "{message}");
    assert!(message.contains("12000"), "{message}");
}

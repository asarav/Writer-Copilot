use std::path::Path;

use crate::application::project_service::ProjectService;
use crate::domain::narrative::{AnchorStatus, EntityKind, FactReviewStatus};
use crate::domain::narrative_structure::TimelineKind;
use crate::dto::{
    CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateEntityInput, CreateEventInput,
    CreateNarrativeTimelineInput, CreateProjectInput, NarrativeOrder,
};

use super::*;

struct Fixture {
    service: ProjectService,
    document_id: String,
    revision_id: String,
    character_id: String,
    location_id: String,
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
                content_json: block_json("The harbour guild keeps the coast road."),
                base_revision_id: None,
                reason: "manual".to_string(),
            })
        })
        .expect("revision");
    let character_id = create_entity(&service, "Mara", EntityKind::Character);
    let location_id = create_entity(&service, "Harbour", EntityKind::Location);
    let frame_id = service
        .with_session(|session| session.get_narrative_structure())
        .expect("structure")
        .default_frame_id;
    let timeline = service
        .with_session(|session| {
            session.create_narrative_timeline(CreateNarrativeTimelineInput {
                parent_id: None,
                label: "Main line".to_string(),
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
                location_entity_id: Some(location_id.clone()),
                time_label: Some("Night".to_string()),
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
        character_id,
        location_id,
        frame_id,
        timeline_id: timeline.id,
        event_id: event.id,
    }
}

fn block_json(text: &str) -> String {
    serde_json::json!({
        "type": "doc",
        "content": [
            { "type": "paragraph", "content": [{ "type": "text", "text": text }] }
        ]
    })
    .to_string()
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

fn knowledge_input(fixture: &Fixture, claim: &str) -> SaveCharacterKnowledgeInput {
    SaveCharacterKnowledgeInput {
        knowledge_id: None,
        entity_id: fixture.character_id.clone(),
        claim: claim.to_string(),
        stance: CharacterKnowledgeStance::Knows,
        accuracy: CharacterKnowledgeAccuracy::Accurate,
        frame_id: fixture.frame_id.clone(),
        timeline_id: Some(fixture.timeline_id.clone()),
        event_id: None,
        time_label: Some("Morning".to_string()),
        valid_from: None,
        valid_to: None,
    }
}

fn reveal_input(fixture: &Fixture, claim: &str) -> SaveReaderRevealInput {
    SaveReaderRevealInput {
        reveal_id: None,
        claim: claim.to_string(),
        document_id: fixture.document_id.clone(),
        revision_id: fixture.revision_id.clone(),
        block_index: 0,
        char_start: None,
        char_end: None,
    }
}

#[test]
fn lists_knowledge_by_valid_time_and_matches_exact_normalized_claims() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "Knowledge Matching");
    let (early, later, reveal) = fixture
        .service
        .with_session(|session| {
            let mut first = knowledge_input(&fixture, "  Mara   KNOWS the gate!  ");
            first.valid_from = Some("2024-01-10".to_string());
            let early = session.save_character_knowledge(first)?;
            let mut second = knowledge_input(&fixture, "Mara knows the gate!");
            second.stance = CharacterKnowledgeStance::Believes;
            second.accuracy = CharacterKnowledgeAccuracy::Unknown;
            second.valid_from = Some("2024-02-01".to_string());
            let later = session.save_character_knowledge(second)?;
            let wrong_punctuation = knowledge_input(&fixture, "Mara knows the gate");
            session.save_character_knowledge(wrong_punctuation)?;
            let reveal =
                session.save_reader_reveal(reveal_input(&fixture, "mara knows   THE gate!"))?;
            Ok((early, later, reveal))
        })
        .expect("knowledge records");
    assert_eq!(early.claim, "Mara   KNOWS the gate!");
    assert_eq!(early.normalized_claim, "mara knows the gate!");
    assert_eq!(early.character_name, "Mara");
    assert_eq!(early.frame_label, "Outer frame");
    assert_eq!(early.timeline_label.as_deref(), Some("Main line"));

    let (listed, reveals) = fixture
        .service
        .with_session(|session| {
            Ok((
                session.list_character_knowledge(&fixture.character_id)?,
                session.list_reader_reveals()?,
            ))
        })
        .expect("lists");
    assert_eq!(listed.len(), 3);
    assert_eq!(listed[0].id, early.id);
    assert_eq!(listed[1].id, later.id);
    assert_eq!(listed.len(), 3);
    assert_eq!(listed[0].matching_reveals.len(), 1);
    assert_eq!(listed[0].matching_reveals[0].id, reveal.id);
    assert_eq!(listed[0].matching_reveals[0].status, AnchorStatus::Current);
    assert_eq!(listed[2].matching_reveals.len(), 0);
    assert_eq!(reveals.len(), 1);
    assert_eq!(reveals[0].status, AnchorStatus::Current);
    assert_eq!(reveals[0].matching_knowledge.len(), 2);
    assert_eq!(reveals[0].matching_knowledge[0].character_name, "Mara");
    assert_eq!(
        reveals[0].excerpt,
        "The harbour guild keeps the coast road."
    );
}

#[test]
fn save_review_supersede_and_archive_rules_hold() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "Knowledge Lifecycle");
    let created = fixture
        .service
        .with_session(|session| {
            session.save_character_knowledge(knowledge_input(&fixture, "Mara knows the gate."))
        })
        .expect("created");
    assert_eq!(created.review_status, FactReviewStatus::Unreviewed);
    let reviewed = fixture
        .service
        .with_session(|session| {
            session.review_character_knowledge(ReviewCharacterKnowledgeInput {
                knowledge_id: created.id.clone(),
                status: FactReviewStatus::Confirmed,
                note: Some("Checked the scene.".to_string()),
            })
        })
        .expect("review");
    assert_eq!(reviewed.review_status, FactReviewStatus::Confirmed);
    assert_eq!(reviewed.review_note, "Checked the scene.");
    assert!(reviewed.reviewed_at.is_some());

    let edited = fixture
        .service
        .with_session(|session| {
            let mut input = knowledge_input(&fixture, "Mara knows the gate.");
            input.knowledge_id = Some(created.id.clone());
            input.stance = CharacterKnowledgeStance::Suspects;
            session.save_character_knowledge(input)
        })
        .expect("edit");
    assert_eq!(edited.review_status, FactReviewStatus::Unreviewed);
    assert_eq!(edited.review_note, "");
    assert!(edited.reviewed_at.is_none());
    assert_eq!(edited.stance, CharacterKnowledgeStance::Suspects);

    let superseded = fixture
        .service
        .with_session(|session| {
            session.review_character_knowledge(ReviewCharacterKnowledgeInput {
                knowledge_id: created.id.clone(),
                status: FactReviewStatus::Superseded,
                note: Some("Replaced.".to_string()),
            })
        })
        .expect("supersede");
    assert_eq!(superseded.review_status, FactReviewStatus::Superseded);
    let edit_superseded = fixture.service.with_session(|session| {
        let mut input = knowledge_input(&fixture, "Changed.");
        input.knowledge_id = Some(created.id.clone());
        session.save_character_knowledge(input)
    });
    assert!(edit_superseded.is_err());
    let review_superseded = fixture.service.with_session(|session| {
        session.review_character_knowledge(ReviewCharacterKnowledgeInput {
            knowledge_id: created.id.clone(),
            status: FactReviewStatus::Confirmed,
            note: None,
        })
    });
    assert!(review_superseded.is_err());
    let link_superseded = fixture.service.with_session(|session| {
        session.link_character_knowledge_evidence(LinkCharacterKnowledgeEvidenceInput {
            knowledge_id: created.id.clone(),
            document_id: fixture.document_id.clone(),
            revision_id: fixture.revision_id.clone(),
            block_index: 0,
            char_start: None,
            char_end: None,
        })
    });
    assert!(link_superseded.is_err());

    let archived = fixture
        .service
        .with_session(|session| {
            session.save_character_knowledge(knowledge_input(&fixture, "Archived claim."))
        })
        .expect("second");
    fixture
        .service
        .with_session(|session| session.archive_character_knowledge(&archived.id))
        .expect("archive");
    let listed = fixture
        .service
        .with_session(|session| session.list_character_knowledge(&fixture.character_id))
        .expect("list");
    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0].id, created.id);
    for result in [
        fixture.service.with_session(|session| {
            let mut input = knowledge_input(&fixture, "Edited archive.");
            input.knowledge_id = Some(archived.id.clone());
            session.save_character_knowledge(input).map(|_| ())
        }),
        fixture.service.with_session(|session| {
            session
                .review_character_knowledge(ReviewCharacterKnowledgeInput {
                    knowledge_id: archived.id.clone(),
                    status: FactReviewStatus::Rejected,
                    note: None,
                })
                .map(|_| ())
        }),
        fixture
            .service
            .with_session(|session| session.archive_character_knowledge(&archived.id)),
    ] {
        assert!(result.is_err());
    }
}

#[test]
fn evidence_links_reject_duplicates_and_clean_up_on_unlink() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "Knowledge Evidence");
    let first = fixture
        .service
        .with_session(|session| {
            session.save_character_knowledge(knowledge_input(&fixture, "First claim."))
        })
        .expect("first");
    let second = fixture
        .service
        .with_session(|session| {
            session.save_character_knowledge(knowledge_input(&fixture, "Second claim."))
        })
        .expect("second");
    let linked = fixture
        .service
        .with_session(|session| {
            session.link_character_knowledge_evidence(LinkCharacterKnowledgeEvidenceInput {
                knowledge_id: first.id.clone(),
                document_id: fixture.document_id.clone(),
                revision_id: fixture.revision_id.clone(),
                block_index: 0,
                char_start: Some(4),
                char_end: Some(11),
            })
        })
        .expect("link");
    assert_eq!(linked.evidence.len(), 1);
    assert_eq!(linked.evidence[0].excerpt, "harbour");
    let duplicate = fixture.service.with_session(|session| {
        session.link_character_knowledge_evidence(LinkCharacterKnowledgeEvidenceInput {
            knowledge_id: first.id.clone(),
            document_id: fixture.document_id.clone(),
            revision_id: fixture.revision_id.clone(),
            block_index: 0,
            char_start: Some(4),
            char_end: Some(11),
        })
    });
    assert!(duplicate.is_err());

    let other = fixture
        .service
        .with_session(|session| {
            session.link_character_knowledge_evidence(LinkCharacterKnowledgeEvidenceInput {
                knowledge_id: second.id.clone(),
                document_id: fixture.document_id.clone(),
                revision_id: fixture.revision_id.clone(),
                block_index: 0,
                char_start: Some(4),
                char_end: Some(11),
            })
        })
        .expect("other link");
    let evidence_id = linked.evidence[0].id.clone();
    let unlinked = fixture
        .service
        .with_session(|session| {
            session.unlink_character_knowledge_evidence(&first.id, &evidence_id)
        })
        .expect("unlink");
    assert!(unlinked.evidence.is_empty());
    let remaining_evidence: i64 = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                let count = connection.query_row(
                    "SELECT COUNT(*) FROM evidence WHERE id = ?1;",
                    params![evidence_id],
                    |row| row.get(0),
                )?;
                Ok(count)
            })
        })
        .expect("count");
    assert_eq!(remaining_evidence, 0);
    assert_eq!(other.evidence.len(), 1);

    let new_revision = fixture
        .service
        .with_session(|session| {
            session.commit_revision(CommitRevisionInput {
                document_id: fixture.document_id.clone(),
                content_json: block_json("A completely new sentence."),
                base_revision_id: Some(fixture.revision_id.clone()),
                reason: "manual".to_string(),
            })
        })
        .expect("new revision");
    let stale = fixture
        .service
        .with_session(|session| session.load_character_knowledge(&second.id))
        .expect("stale knowledge");
    assert_eq!(stale.evidence.len(), 1);
    assert_eq!(stale.evidence[0].status, AnchorStatus::Stale);
    assert_eq!(stale.evidence[0].excerpt, "harbour");
    assert_eq!(stale.evidence[0].revision_id, fixture.revision_id);
    assert!(!stale.evidence[0].is_current_revision);
    assert_ne!(new_revision.id, fixture.revision_id);
}

#[test]
fn conflicts_stay_visible_until_author_resolves_them_individually() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "Knowledge Conflicts");
    let (knows_accurate, knows_inaccurate, other_timeline, other_frame, misunderstands) = fixture
        .service
        .with_session(|session| {
            let mut accurate = knowledge_input(&fixture, "The gate is open.");
            accurate.stance = CharacterKnowledgeStance::Knows;
            accurate.accuracy = CharacterKnowledgeAccuracy::Accurate;
            let accurate = session.save_character_knowledge(accurate)?;
            let mut inaccurate = knowledge_input(&fixture, "The gate is open.");
            inaccurate.stance = CharacterKnowledgeStance::Knows;
            inaccurate.accuracy = CharacterKnowledgeAccuracy::Inaccurate;
            let inaccurate = session.save_character_knowledge(inaccurate)?;
            let mut timeline = knowledge_input(&fixture, "The gate is open.");
            timeline.timeline_id = None;
            let timeline = session.save_character_knowledge(timeline)?;
            let other_frame =
                session.create_narrative_frame(crate::dto::CreateNarrativeFrameInput {
                    parent_id: None,
                    label: "Legend".to_string(),
                    kind: crate::domain::narrative::FactFrame::Legend,
                    description: None,
                })?;
            let mut frame = knowledge_input(&fixture, "The gate is open.");
            frame.frame_id = other_frame.id;
            let frame = session.save_character_knowledge(frame)?;
            let mut mis = knowledge_input(&fixture, "The gate is open.");
            mis.stance = CharacterKnowledgeStance::Misunderstands;
            mis.accuracy = CharacterKnowledgeAccuracy::Unknown;
            let mis = session.save_character_knowledge(mis)?;
            Ok((accurate, inaccurate, timeline, frame, mis))
        })
        .expect("conflict records");
    let listed = fixture
        .service
        .with_session(|session| session.list_character_knowledge(&fixture.character_id))
        .expect("list");
    let by_id = |id: &str| listed.iter().find(|entry| entry.id == id).expect("record");
    assert_eq!(
        by_id(&knows_accurate.id).conflict_ids,
        vec![knows_inaccurate.id.clone(), misunderstands.id.clone()]
    );
    assert_eq!(by_id(&knows_inaccurate.id).conflict_ids.len(), 2);
    assert!(by_id(&other_timeline.id).conflict_ids.is_empty());
    assert!(by_id(&other_frame.id).conflict_ids.is_empty());
    assert_eq!(
        by_id(&misunderstands.id).conflict_ids,
        vec![knows_accurate.id.clone(), knows_inaccurate.id.clone()]
    );

    let rejected = fixture
        .service
        .with_session(|session| {
            session.review_character_knowledge(ReviewCharacterKnowledgeInput {
                knowledge_id: knows_inaccurate.id.clone(),
                status: FactReviewStatus::Rejected,
                note: Some("Wrong reading.".to_string()),
            })
        })
        .expect("reject");
    assert!(rejected.conflict_ids.is_empty());
    let listed = fixture
        .service
        .with_session(|session| session.list_character_knowledge(&fixture.character_id))
        .expect("list after reject");
    let after_reject = listed
        .iter()
        .find(|entry| entry.id == knows_accurate.id)
        .expect("accurate");
    assert_eq!(after_reject.conflict_ids, vec![misunderstands.id.clone()]);

    fixture
        .service
        .with_session(|session| {
            session.review_character_knowledge(ReviewCharacterKnowledgeInput {
                knowledge_id: misunderstands.id.clone(),
                status: FactReviewStatus::Superseded,
                note: None,
            })
        })
        .expect("supersede");
    let resolved = fixture
        .service
        .with_session(|session| session.load_character_knowledge(&knows_accurate.id))
        .expect("resolved");
    assert!(resolved.conflict_ids.is_empty());
    let still_visible = fixture
        .service
        .with_session(|session| session.list_character_knowledge(&fixture.character_id))
        .expect("all still visible");
    assert!(
        still_visible
            .iter()
            .any(|entry| entry.id == knows_inaccurate.id)
    );
    assert!(
        still_visible
            .iter()
            .any(|entry| entry.id == misunderstands.id)
    );
}

#[test]
fn reveals_go_stale_without_reanchoring_and_can_be_edited_or_archived() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "Reveal Anchors");
    let knowledge = fixture
        .service
        .with_session(|session| {
            session.save_character_knowledge(knowledge_input(&fixture, "The tide turns."))
        })
        .expect("knowledge");
    let reveal = fixture
        .service
        .with_session(|session| {
            session.save_reader_reveal(reveal_input(&fixture, "The tide turns."))
        })
        .expect("reveal");
    assert_eq!(reveal.status, AnchorStatus::Current);

    let new_revision = fixture
        .service
        .with_session(|session| {
            session.commit_revision(CommitRevisionInput {
                document_id: fixture.document_id.clone(),
                content_json: block_json("The harbour guild keeps the coast road at dusk."),
                base_revision_id: Some(fixture.revision_id.clone()),
                reason: "manual".to_string(),
            })
        })
        .expect("revision");
    let stale_list = fixture
        .service
        .with_session(|session| session.list_reader_reveals())
        .expect("stale reveals");
    assert_eq!(stale_list.len(), 1);
    assert_eq!(stale_list[0].status, AnchorStatus::Stale);
    assert_eq!(
        stale_list[0].excerpt,
        "The harbour guild keeps the coast road."
    );
    assert_eq!(stale_list[0].revision_id, fixture.revision_id);
    assert!(!stale_list[0].is_current_revision);
    assert!(stale_list[0].stale_reason.is_some());
    assert_eq!(stale_list[0].matching_knowledge.len(), 1);
    let stale_knowledge = fixture
        .service
        .with_session(|session| session.load_character_knowledge(&knowledge.id))
        .expect("stale knowledge");
    assert_eq!(stale_knowledge.matching_reveals.len(), 1);
    assert_eq!(
        stale_knowledge.matching_reveals[0].status,
        AnchorStatus::Stale
    );

    let edited = fixture
        .service
        .with_session(|session| {
            let mut input = reveal_input(&fixture, "The tide turns.");
            input.reveal_id = Some(reveal.id.clone());
            input.revision_id = new_revision.id.clone();
            session.save_reader_reveal(input)
        })
        .expect("reanchor deliberately");
    assert_eq!(edited.status, AnchorStatus::Current);
    assert_eq!(edited.revision_id, new_revision.id);
    assert_eq!(
        edited.excerpt,
        "The harbour guild keeps the coast road at dusk."
    );

    fixture
        .service
        .with_session(|session| session.archive_reader_reveal(&reveal.id))
        .expect("archive reveal");
    let empty = fixture
        .service
        .with_session(|session| session.list_reader_reveals())
        .expect("empty");
    assert!(empty.is_empty());
    let after = fixture
        .service
        .with_session(|session| session.load_character_knowledge(&knowledge.id))
        .expect("no matching reveals");
    assert!(after.matching_reveals.is_empty());
    for result in [
        fixture.service.with_session(|session| {
            let mut input = reveal_input(&fixture, "Edited archive.");
            input.reveal_id = Some(reveal.id.clone());
            input.revision_id = new_revision.id.clone();
            session.save_reader_reveal(input).map(|_| ())
        }),
        fixture
            .service
            .with_session(|session| session.archive_reader_reveal(&reveal.id)),
    ] {
        assert!(result.is_err());
    }
}

#[test]
fn validates_claims_targets_ownership_and_audits_writes() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path(), "Knowledge Validation");
    let mut wrong_kind = knowledge_input(&fixture, "Claim");
    wrong_kind.entity_id = fixture.location_id.clone();
    assert!(
        fixture
            .service
            .with_session(|session| session.save_character_knowledge(wrong_kind))
            .is_err()
    );
    for claim in [
        "   ".to_string(),
        "bad\u{0007}claim".to_string(),
        "x".repeat(4_001),
    ] {
        let mut input = knowledge_input(&fixture, &claim);
        input.claim = claim;
        assert!(
            fixture
                .service
                .with_session(|session| session.save_character_knowledge(input))
                .is_err()
        );
    }
    let mut missing_frame = knowledge_input(&fixture, "Claim");
    missing_frame.frame_id = "missing".to_string();
    assert!(
        fixture
            .service
            .with_session(|session| session.save_character_knowledge(missing_frame))
            .is_err()
    );
    let archived_frame_id = fixture
        .service
        .with_session(|session| {
            let created =
                session.create_narrative_frame(crate::dto::CreateNarrativeFrameInput {
                    parent_id: None,
                    label: "Archived frame".to_string(),
                    kind: crate::domain::narrative::FactFrame::Legend,
                    description: None,
                })?;
            session.archive_narrative_frame(&created.id)?;
            Ok(created.id)
        })
        .expect("archived frame");
    let mut archived_frame = knowledge_input(&fixture, "Claim");
    archived_frame.frame_id = archived_frame_id;
    assert!(
        fixture
            .service
            .with_session(|session| session.save_character_knowledge(archived_frame))
            .is_err()
    );
    let mut bad_time = knowledge_input(&fixture, "Claim");
    bad_time.time_label = Some("Night\u{0007}".to_string());
    assert!(
        fixture
            .service
            .with_session(|session| session.save_character_knowledge(bad_time))
            .is_err()
    );
    let mut bad_valid = knowledge_input(&fixture, "Claim");
    bad_valid.valid_from = Some("x".repeat(500));
    assert!(
        fixture
            .service
            .with_session(|session| session.save_character_knowledge(bad_valid))
            .is_err()
    );

    let created = fixture
        .service
        .with_session(|session| {
            let mut input = knowledge_input(&fixture, "Stored claim.");
            input.event_id = Some(fixture.event_id.clone());
            session.save_character_knowledge(input)
        })
        .expect("create");
    assert_eq!(created.event_title.as_deref(), Some("The storm"));

    let other_directory = tempfile::tempdir().expect("other temp dir");
    let other = setup(other_directory.path(), "Other Project");
    for result in [
        other.service.with_session(|session| {
            session
                .review_character_knowledge(ReviewCharacterKnowledgeInput {
                    knowledge_id: created.id.clone(),
                    status: FactReviewStatus::Confirmed,
                    note: None,
                })
                .map(|_| ())
        }),
        other
            .service
            .with_session(|session| session.archive_character_knowledge(&created.id)),
        other.service.with_session(|session| {
            session
                .link_character_knowledge_evidence(LinkCharacterKnowledgeEvidenceInput {
                    knowledge_id: created.id.clone(),
                    document_id: other.document_id.clone(),
                    revision_id: other.revision_id.clone(),
                    block_index: 0,
                    char_start: None,
                    char_end: None,
                })
                .map(|_| ())
        }),
        other.service.with_session(|session| {
            let mut input = knowledge_input(&other, "Stolen.");
            input.knowledge_id = Some(created.id.clone());
            session.save_character_knowledge(input).map(|_| ())
        }),
    ] {
        assert!(result.is_err());
    }

    let actions: Vec<String> = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                let mut statement = connection.prepare(
                    "SELECT event_type FROM audit_events
                     WHERE event_type LIKE 'character_knowledge.%'
                        OR event_type LIKE 'reader_reveal.%'
                     ORDER BY event_type;",
                )?;
                let rows = statement
                    .query_map([], |row| row.get(0))?
                    .collect::<Result<Vec<String>, _>>()?;
                Ok(rows)
            })
        })
        .expect("audit events");
    assert_eq!(actions, vec!["character_knowledge.created".to_string()]);
}

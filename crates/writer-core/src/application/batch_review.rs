//! Batch review resolution. Each item runs through the same single-record
//! service and transaction as an individual decision, so one failure never
//! rolls back the other decisions.

use crate::application::project_service::ProjectSession;
use crate::domain::continuity::ContinuityResolutionAction;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::narrative::validate_review_note;
use crate::domain::scene_extraction::SceneEventProposalStatus;
use crate::dto::{
    BatchResolveContinuityFindingsInput, BatchResolveReviewItemsInput, BatchReviewItemInput,
    BatchReviewOutcome, BatchReviewOutcomeStatus, BatchReviewResult, DialogueResolutionAction,
    ListContinuityFindingsInput, MentionResolutionAction, ResolveContinuityFindingInput,
    ResolveDialogueAttributionInput, ResolveEntityMentionInput, ResolveEventProposalInput,
    ResolveSceneProposalInput, ReviewQueueInput, ReviewQueueItem, ReviewQueueKind,
    ReviewQueueStatus, SceneEventProposalAction,
};

impl ProjectSession {
    pub fn batch_resolve_review_items(
        &self,
        input: BatchResolveReviewItemsInput,
    ) -> CoreResult<BatchReviewResult> {
        if input.items.len() > 200 {
            return Err(CoreError::Validation(
                "Choose 200 review items or fewer for one batch.".to_string(),
            ));
        }
        let note = validate_review_note(input.note.as_deref())?;
        let note_option = (!note.is_empty()).then_some(note);
        let queue = self.list_review_queue(ReviewQueueInput::default())?;
        let mut outcomes = Vec::with_capacity(input.items.len());
        for item in input.items {
            let outcome = self.batch_one(&queue.items, item, input.action, note_option.as_deref());
            outcomes.push(outcome);
        }
        let result = summarize(outcomes);
        let _ = self.record_audit(
            "review.batch_resolved",
            Some("review_queue"),
            None,
            serde_json::json!({
                "action": match input.action {
                    SceneEventProposalAction::Confirm => "confirm",
                    SceneEventProposalAction::Reject => "reject",
                },
                "updated": result.updated,
                "skipped": result.skipped,
                "failed": result.failed,
                "outcomes": result.outcomes.iter().map(|outcome| serde_json::json!({
                    "kind": outcome.kind,
                    "id": outcome.id,
                    "status": outcome.status,
                    "reason": outcome.reason,
                })).collect::<Vec<_>>(),
            }),
        );
        Ok(result)
    }

    fn batch_one(
        &self,
        queue: &[ReviewQueueItem],
        input: BatchReviewItemInput,
        action: SceneEventProposalAction,
        note: Option<&str>,
    ) -> BatchReviewOutcome {
        let base = |status: BatchReviewOutcomeStatus, reason: Option<String>| BatchReviewOutcome {
            kind: input.kind.as_str().to_string(),
            id: input.id.clone(),
            status,
            reason,
        };
        let Some(item) = queue
            .iter()
            .find(|entry| entry.kind == input.kind && entry.id == input.id)
        else {
            return base(
                BatchReviewOutcomeStatus::Failed,
                Some("The item no longer exists in this project.".to_string()),
            );
        };
        let terminal = match input.kind {
            ReviewQueueKind::Mention | ReviewQueueKind::Dialogue => matches!(
                item.status,
                ReviewQueueStatus::Confirmed | ReviewQueueStatus::Rejected
            ),
            ReviewQueueKind::Scene | ReviewQueueKind::Event => item
                .proposal
                .as_ref()
                .is_some_and(|proposal| proposal.status != SceneEventProposalStatus::Unreviewed),
        };
        if terminal {
            return base(
                BatchReviewOutcomeStatus::Skipped,
                Some("Already decided.".to_string()),
            );
        }
        let resolution = match (input.kind, action) {
            (ReviewQueueKind::Mention, SceneEventProposalAction::Confirm) => {
                let Some(mention) = item.mention.as_ref() else {
                    return base(
                        BatchReviewOutcomeStatus::Skipped,
                        Some("Mention details are unavailable.".to_string()),
                    );
                };
                if item.status == ReviewQueueStatus::Ambiguous
                    || mention.candidates.len() != 1
                    || mention.candidates[0].entity_archived
                {
                    return base(
                        BatchReviewOutcomeStatus::Skipped,
                        Some("Needs a manual entity choice.".to_string()),
                    );
                }
                self.resolve_entity_mention(ResolveEntityMentionInput {
                    mention_id: mention.id.clone(),
                    action: MentionResolutionAction::Confirm,
                    entity_id: Some(mention.candidates[0].entity_id.clone()),
                    note: note.map(str::to_string),
                })
                .map(|_| ())
            }
            (ReviewQueueKind::Mention, SceneEventProposalAction::Reject) => {
                let Some(mention) = item.mention.as_ref() else {
                    return base(
                        BatchReviewOutcomeStatus::Skipped,
                        Some("Mention details are unavailable.".to_string()),
                    );
                };
                self.resolve_entity_mention(ResolveEntityMentionInput {
                    mention_id: mention.id.clone(),
                    action: MentionResolutionAction::Reject,
                    entity_id: None,
                    note: note.map(str::to_string),
                })
                .map(|_| ())
            }
            (ReviewQueueKind::Dialogue, SceneEventProposalAction::Confirm) => {
                let Some(dialogue) = item.dialogue.as_ref() else {
                    return base(
                        BatchReviewOutcomeStatus::Skipped,
                        Some("Dialogue details are unavailable.".to_string()),
                    );
                };
                if dialogue.status.as_str() != "candidate"
                    || dialogue.candidates.len() != 1
                    || dialogue.candidates[0].entity_archived
                {
                    return base(
                        BatchReviewOutcomeStatus::Skipped,
                        Some("Needs a manual speaker choice.".to_string()),
                    );
                }
                self.resolve_dialogue_attribution(ResolveDialogueAttributionInput {
                    attribution_id: dialogue.id.clone(),
                    action: DialogueResolutionAction::Confirm,
                    speaker_entity_id: Some(dialogue.candidates[0].entity_id.clone()),
                    addressee_entity_id: None,
                    note: note.map(str::to_string),
                })
                .map(|_| ())
            }
            (ReviewQueueKind::Dialogue, SceneEventProposalAction::Reject) => {
                let Some(dialogue) = item.dialogue.as_ref() else {
                    return base(
                        BatchReviewOutcomeStatus::Skipped,
                        Some("Dialogue details are unavailable.".to_string()),
                    );
                };
                self.resolve_dialogue_attribution(ResolveDialogueAttributionInput {
                    attribution_id: dialogue.id.clone(),
                    action: DialogueResolutionAction::Reject,
                    speaker_entity_id: None,
                    addressee_entity_id: None,
                    note: note.map(str::to_string),
                })
                .map(|_| ())
            }
            (ReviewQueueKind::Scene, action) => {
                let Some(proposal) = item.proposal.as_ref() else {
                    return base(
                        BatchReviewOutcomeStatus::Skipped,
                        Some("Proposal details are unavailable.".to_string()),
                    );
                };
                self.resolve_scene_proposal(ResolveSceneProposalInput {
                    proposal_id: proposal.id.clone(),
                    action,
                    title: None,
                    summary: None,
                    frame_id: None,
                    note: note.map(str::to_string),
                })
                .map(|_| ())
            }
            (ReviewQueueKind::Event, action) => {
                let Some(proposal) = item.proposal.as_ref() else {
                    return base(
                        BatchReviewOutcomeStatus::Skipped,
                        Some("Proposal details are unavailable.".to_string()),
                    );
                };
                self.resolve_event_proposal(ResolveEventProposalInput {
                    proposal_id: proposal.id.clone(),
                    action,
                    title: None,
                    summary: None,
                    frame_id: None,
                    note: note.map(str::to_string),
                })
                .map(|_| ())
            }
        };
        match resolution {
            Ok(()) => base(BatchReviewOutcomeStatus::Updated, None),
            Err(error) => base(BatchReviewOutcomeStatus::Failed, Some(error.to_string())),
        }
    }

    pub fn batch_resolve_continuity_findings(
        &self,
        input: BatchResolveContinuityFindingsInput,
    ) -> CoreResult<BatchReviewResult> {
        if input.finding_ids.len() > 200 {
            return Err(CoreError::Validation(
                "Choose 200 continuity findings or fewer for one batch.".to_string(),
            ));
        }
        let note = validate_review_note(input.note.as_deref())?;
        let note_option = (!note.is_empty()).then_some(note);
        let list = self.list_continuity_findings(ListContinuityFindingsInput::default())?;
        let mut outcomes = Vec::with_capacity(input.finding_ids.len());
        for finding_id in input.finding_ids {
            let base =
                |status: BatchReviewOutcomeStatus, reason: Option<String>| BatchReviewOutcome {
                    kind: "continuity".to_string(),
                    id: finding_id.clone(),
                    status,
                    reason,
                };
            let Some(finding) = list.items.iter().find(|entry| entry.id == finding_id) else {
                outcomes.push(base(
                    BatchReviewOutcomeStatus::Failed,
                    Some("The finding no longer exists in this project.".to_string()),
                ));
                continue;
            };
            if !finding.status.is_open() {
                outcomes.push(base(
                    BatchReviewOutcomeStatus::Skipped,
                    Some("Already decided.".to_string()),
                ));
                continue;
            }
            if finding.is_stale {
                outcomes.push(base(
                    BatchReviewOutcomeStatus::Skipped,
                    Some("The finding is stale. Scan continuity again.".to_string()),
                ));
                continue;
            }
            match self.resolve_continuity_finding(ResolveContinuityFindingInput {
                finding_id: finding_id.clone(),
                action: input.action,
                note: note_option.clone(),
            }) {
                Ok(_) => outcomes.push(base(BatchReviewOutcomeStatus::Updated, None)),
                Err(error) => outcomes.push(base(
                    BatchReviewOutcomeStatus::Failed,
                    Some(error.to_string()),
                )),
            }
        }
        let result = summarize(outcomes);
        let _ = self.record_audit(
            "review.batch_resolved",
            Some("continuity"),
            None,
            serde_json::json!({
                "action": match input.action {
                    ContinuityResolutionAction::Confirm => "confirm",
                    ContinuityResolutionAction::Dismiss => "dismiss",
                },
                "updated": result.updated,
                "skipped": result.skipped,
                "failed": result.failed,
                "outcomes": result.outcomes.iter().map(|outcome| serde_json::json!({
                    "kind": outcome.kind,
                    "id": outcome.id,
                    "status": outcome.status,
                    "reason": outcome.reason,
                })).collect::<Vec<_>>(),
            }),
        );
        Ok(result)
    }
}

fn summarize(outcomes: Vec<BatchReviewOutcome>) -> BatchReviewResult {
    let mut updated = 0u32;
    let mut skipped = 0u32;
    let mut failed = 0u32;
    for outcome in &outcomes {
        match outcome.status {
            BatchReviewOutcomeStatus::Updated => updated += 1,
            BatchReviewOutcomeStatus::Skipped => skipped += 1,
            BatchReviewOutcomeStatus::Failed => failed += 1,
        }
    }
    BatchReviewResult {
        outcomes,
        updated,
        skipped,
        failed,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::application::project_service::ProjectService;
    use crate::domain::narrative::EntityKind;
    use crate::dto::{
        BatchResolveReviewItemsInput, BatchReviewItemInput, CommitRevisionInput, CreateBookInput,
        CreateDocumentInput, CreateEntityInput, CreateProjectInput, ListEntityMentionsInput,
        SceneEventProposalAction,
    };

    #[test]
    fn batch_review_confirms_eligible_and_skips_terminal_with_partial_outcomes() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service =
            ProjectService::new(dir.path().join("app-data"), "0.1.0-test").expect("service");
        service
            .create_project(CreateProjectInput {
                parent_directory: dir.path().display().to_string(),
                name: "Batch Test".to_string(),
            })
            .expect("project");
        let book = service
            .with_session(|session| {
                session.create_book(CreateBookInput {
                    title: "Book".into(),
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
        let content = serde_json::json!({
            "type": "doc",
            "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Mara walked to the harbour." }] }]
        })
        .to_string();
        service
            .with_session(|session| {
                session.create_entity(CreateEntityInput {
                    name: "Mara".to_string(),
                    kind: EntityKind::Character,
                    description: None,
                })?;
                let loaded = session.load_document(&document.id)?;
                session.commit_revision(CommitRevisionInput {
                    document_id: document.id.clone(),
                    content_json: content,
                    base_revision_id: loaded.revision_id,
                    reason: "manual".to_string(),
                })?;
                session.scan_entity_mentions()?;
                let mentions = session.list_entity_mentions(ListEntityMentionsInput {
                    status: None,
                    document_id: None,
                    limit: None,
                    offset: None,
                })?;
                assert_eq!(mentions.items.len(), 1);
                assert_eq!(mentions.items[0].candidates.len(), 1);
                Ok(mentions.items[0].id.clone())
            })
            .expect("mention");
        let mention_id = service
            .with_session(|session| {
                Ok(session
                    .list_entity_mentions(ListEntityMentionsInput {
                        status: None,
                        document_id: None,
                        limit: None,
                        offset: None,
                    })?
                    .items[0]
                    .id
                    .clone())
            })
            .expect("mention id");
        let item = BatchReviewItemInput {
            kind: ReviewQueueKind::Mention,
            id: mention_id.clone(),
        };
        let first = service
            .with_session(|session| {
                session.batch_resolve_review_items(BatchResolveReviewItemsInput {
                    items: vec![item.clone()],
                    action: SceneEventProposalAction::Confirm,
                    note: Some("Batch note".to_string()),
                })
            })
            .expect("batch confirm");
        assert_eq!((first.updated, first.skipped, first.failed), (1, 0, 0));
        let second = service
            .with_session(|session| {
                session.batch_resolve_review_items(BatchResolveReviewItemsInput {
                    items: vec![item],
                    action: SceneEventProposalAction::Confirm,
                    note: None,
                })
            })
            .expect("batch skip");
        assert_eq!((second.updated, second.skipped, second.failed), (0, 1, 0));
        assert!(
            second.outcomes[0]
                .reason
                .as_deref()
                .unwrap_or("")
                .contains("Already decided")
        );
        let audit_count: i64 = service
            .with_session(|session| {
                session.database.with_reader(|connection| {
                    Ok(connection.query_row(
                        "SELECT COUNT(*) FROM audit_events WHERE event_type = 'review.batch_resolved';",
                        [],
                        |row| row.get(0),
                    )?)
                })
            })
            .expect("audit");
        assert_eq!(audit_count, 2);
        service.close_project().expect("close");
        service
            .create_project(CreateProjectInput {
                parent_directory: dir.path().display().to_string(),
                name: "Isolated Batch".to_string(),
            })
            .expect("second project");
        let isolated = service
            .with_session(|session| {
                session.batch_resolve_continuity_findings(BatchResolveContinuityFindingsInput {
                    finding_ids: vec!["missing-finding".to_string()],
                    action: ContinuityResolutionAction::Dismiss,
                    note: None,
                })
            })
            .expect("continuity batch");
        assert_eq!(
            (isolated.updated, isolated.skipped, isolated.failed),
            (0, 0, 1)
        );
    }
}

//! Deterministic, offline context package preview.
//!
//! The preview shows exactly which committed passages and saved records could
//! be shared with a future editorial provider. It never calls a model or
//! network service, never writes files or audit events, and never changes
//! manuscript or canon data.

use std::collections::{HashMap, HashSet};

use rusqlite::params;
use serde_json::Value;
use sha2::{Digest, Sha256};

use crate::application::project_service::ProjectSession;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::narrative::{
    EntityKind, FactReviewStatus, RelationshipReviewStatus, committed_blocks,
};
use crate::dto::{
    CharacterKnowledge, CharacterProfile, CharacterState, ContextBudgetStatus, ContextPackage,
    ContextPackageEntry, ContextPackageExclusion, ContextPackageInput, ContextPackageScope,
    ContextPackageSection, ContextPackageSource, ContextScopeDocument, ContextSectionKind,
    ContinuityFinding, ContinuityStatusFilter, EditorialBrief, EditorialSignal,
    EditorialSignalRule, EditorialSignalStatus, EntityFact, EntityRelationship,
    ListContinuityFindingsInput, ListEditorialSignalsInput, MeaningRecord, NarrativeEvent,
    ProjectStyleProfile, ReaderReveal, Scene,
};
use crate::infrastructure::revision_store::{draft_path, read_revision};

/// Fixed, disclosed character-to-token estimate used by the preview.
pub(crate) const CONTEXT_TOKEN_CHARACTERS: u32 = 4;
/// Fixed warning threshold for a large preview.
pub(crate) const CONTEXT_WARNING_TOKENS: u32 = 2_000;
/// Fixed maximum preview size. Larger scopes are rejected, never truncated.
pub(crate) const CONTEXT_MAX_TOKENS: u32 = 12_000;

struct DocumentRow {
    id: String,
    title: String,
    status: String,
    revision_id: Option<String>,
    storage_path: Option<String>,
}

#[derive(Default)]
struct ExclusionList {
    items: Vec<ContextPackageExclusion>,
}

impl ExclusionList {
    fn push(&mut self, category: &str, label: &str, count: usize, reason: &str) {
        if count == 0 {
            return;
        }
        self.items.push(ContextPackageExclusion {
            category: category.to_string(),
            label: label.to_string(),
            count: count_u32(count),
            reason: reason.to_string(),
        });
    }

    fn push_always(&mut self, category: &str, label: &str, count: usize, reason: &str) {
        self.items.push(ContextPackageExclusion {
            category: category.to_string(),
            label: label.to_string(),
            count: count_u32(count),
            reason: reason.to_string(),
        });
    }
}

fn count_u32(value: usize) -> u32 {
    u32::try_from(value).unwrap_or(u32::MAX)
}

fn tokens_for_chars(chars: u32) -> u32 {
    chars.div_ceil(CONTEXT_TOKEN_CHARACTERS)
}

fn make_entry(
    id: String,
    kind: &str,
    title: String,
    content: String,
    source: ContextPackageSource,
) -> ContextPackageEntry {
    let character_count = count_u32(content.chars().count());
    ContextPackageEntry {
        id,
        kind: kind.to_string(),
        title,
        content,
        source,
        character_count,
        estimated_tokens: tokens_for_chars(character_count),
    }
}

fn make_section(
    kind: ContextSectionKind,
    title: &str,
    entries: Vec<ContextPackageEntry>,
) -> ContextPackageSection {
    let character_count = entries
        .iter()
        .map(|entry| entry.character_count)
        .fold(0u32, u32::saturating_add);
    let estimated_tokens = entries
        .iter()
        .map(|entry| entry.estimated_tokens)
        .fold(0u32, u32::saturating_add);
    ContextPackageSection {
        kind,
        title: title.to_string(),
        entries,
        character_count,
        estimated_tokens,
    }
}

fn push_line(lines: &mut Vec<String>, label: &str, value: &str) {
    let value = value.trim();
    if !value.is_empty() {
        lines.push(format!("{label}: {value}"));
    }
}

fn push_optional_line(lines: &mut Vec<String>, label: &str, value: Option<&str>) {
    if let Some(value) = value {
        push_line(lines, label, value);
    }
}

fn validity_text(valid_from: Option<&str>, valid_to: Option<&str>) -> Option<String> {
    let from = valid_from.map(str::trim).filter(|value| !value.is_empty());
    let to = valid_to.map(str::trim).filter(|value| !value.is_empty());
    match (from, to) {
        (Some(from), Some(to)) => Some(format!("{from} to {to}")),
        (Some(from), None) => Some(format!("from {from}")),
        (None, Some(to)) => Some(format!("until {to}")),
        (None, None) => None,
    }
}

fn style_profile_content(profile: &ProjectStyleProfile) -> String {
    let mut lines = Vec::new();
    push_line(&mut lines, "Audience", &profile.audience);
    if !profile.genres.is_empty() {
        lines.push(format!("Genres: {}", profile.genres.join(", ")));
    }
    lines.push(format!("Point of view: {}", profile.point_of_view.as_str()));
    lines.push(format!("Tense: {}", profile.tense.as_str()));
    lines.push(format!(
        "Narrative distance: {}",
        profile.narrative_distance.as_str()
    ));
    push_line(&mut lines, "Voice notes", &profile.voice_notes);
    push_line(&mut lines, "Style preferences", &profile.style_preferences);
    push_line(&mut lines, "Avoid list", &profile.avoid_list);
    push_line(
        &mut lines,
        "Content boundaries",
        &profile.content_boundaries,
    );
    if lines.is_empty() {
        "No style details are saved.".to_string()
    } else {
        lines.join("\n")
    }
}

fn brief_content(brief: &EditorialBrief) -> String {
    [
        format!("Chapters: {}", brief.chapter_count),
        format!("Words: {}", brief.total_word_count),
        format!("Reading time (minutes): {}", brief.total_reading_minutes),
        format!("Scenes: {}", brief.total_scene_count),
        format!("Events: {}", brief.total_event_count),
        format!("Open signals: {}", brief.open_signal_count),
        format!("Open review items: {}", brief.open_review_count),
        format!("Open continuity findings: {}", brief.open_continuity_count),
        format!("Unreviewed canon records: {}", brief.unreviewed_canon_count),
        format!("Deferred canon records: {}", brief.deferred_canon_count),
        format!("Stale evidence links: {}", brief.stale_evidence_count),
        format!("Knowledge conflicts: {}", brief.knowledge_conflict_count),
    ]
    .join("\n")
}

fn entity_content(detail: &crate::dto::EntityDetail) -> String {
    let mut lines = vec![format!(
        "{}: {}",
        detail.entity.kind.as_str(),
        detail.entity.name
    )];
    if !detail.entity.description.trim().is_empty() {
        lines.push(detail.entity.description.trim().to_string());
    }
    let aliases = detail
        .aliases
        .iter()
        .filter(|alias| !alias.is_primary)
        .map(|alias| alias.name.as_str())
        .collect::<Vec<_>>()
        .join(", ");
    if !aliases.is_empty() {
        lines.push(format!("Also known as: {aliases}"));
    }
    lines.join("\n")
}

fn fact_content(subject_name: &str, fact: &EntityFact) -> String {
    let object = fact
        .object_entity_name
        .as_deref()
        .or(fact.object_value.as_deref())
        .unwrap_or("—");
    let mut lines = vec![
        format!("Subject: {subject_name}"),
        format!("Predicate: {}", fact.predicate),
        format!("Object: {object}"),
        format!("Frame: {}", fact.frame.as_str()),
    ];
    push_optional_line(&mut lines, "Timeline", fact.timeline.as_deref());
    if let Some(validity) = validity_text(fact.valid_from.as_deref(), fact.valid_to.as_deref()) {
        lines.push(format!("Valid: {validity}"));
    }
    lines.push(format!("Review: {}", fact.review_status.as_str()));
    lines.join("\n")
}

fn relationship_content(relationship: &EntityRelationship) -> String {
    let mut lines = vec![
        format!("Source: {}", relationship.source.name),
        format!("Relationship: {}", relationship.label),
        format!("Target: {}", relationship.target.name),
        format!("Direction: {}", relationship.direction.as_str()),
        format!("Frame: {}", relationship.frame.as_str()),
    ];
    push_optional_line(&mut lines, "Timeline", relationship.timeline.as_deref());
    if let Some(validity) = validity_text(
        relationship.valid_from.as_deref(),
        relationship.valid_to.as_deref(),
    ) {
        lines.push(format!("Valid: {validity}"));
    }
    lines.push(format!("Review: {}", relationship.review_status.as_str()));
    lines.join("\n")
}

fn scene_content(
    scene: &Scene,
    frame_labels: &HashMap<&str, &str>,
    timeline_labels: &HashMap<&str, &str>,
) -> String {
    let mut lines = Vec::new();
    push_line(&mut lines, "Summary", &scene.summary);
    if let Some(location) = &scene.location {
        lines.push(format!("Location: {}", location.name));
    }
    if !scene.participants.is_empty() {
        let names = scene
            .participants
            .iter()
            .map(|participant| participant.name.as_str())
            .collect::<Vec<_>>()
            .join(", ");
        lines.push(format!("Participants: {names}"));
    }
    if !scene.events.is_empty() {
        let titles = scene
            .events
            .iter()
            .map(|event| event.title.as_str())
            .collect::<Vec<_>>()
            .join(", ");
        lines.push(format!("Events: {titles}"));
    }
    lines.push(format!(
        "Frame: {}",
        frame_labels
            .get(scene.frame_id.as_str())
            .copied()
            .unwrap_or(scene.frame_id.as_str())
    ));
    if let Some(timeline_id) = &scene.timeline_id {
        lines.push(format!(
            "Timeline: {}",
            timeline_labels
                .get(timeline_id.as_str())
                .copied()
                .unwrap_or(timeline_id.as_str())
        ));
    }
    if let Some(reveal_order) = scene.order.reveal_order {
        lines.push(format!("Reveal order: {reveal_order}"));
    }
    lines.push(format!("Review: {}", scene.review_status.as_str()));
    lines.join("\n")
}

fn event_content(
    event: &NarrativeEvent,
    frame_labels: &HashMap<&str, &str>,
    timeline_labels: &HashMap<&str, &str>,
) -> String {
    let mut lines = Vec::new();
    push_line(&mut lines, "Summary", &event.summary);
    push_optional_line(&mut lines, "Time", event.time_label.as_deref());
    if let Some(validity) = validity_text(event.valid_from.as_deref(), event.valid_to.as_deref()) {
        lines.push(format!("Valid: {validity}"));
    }
    if let Some(location) = &event.location {
        lines.push(format!("Location: {}", location.name));
    }
    if !event.participants.is_empty() {
        let names = event
            .participants
            .iter()
            .map(|participant| participant.name.as_str())
            .collect::<Vec<_>>()
            .join(", ");
        lines.push(format!("Participants: {names}"));
    }
    if !event.scenes.is_empty() {
        let titles = event
            .scenes
            .iter()
            .map(|scene| scene.title.as_str())
            .collect::<Vec<_>>()
            .join(", ");
        lines.push(format!("Scenes: {titles}"));
    }
    lines.push(format!(
        "Frame: {}",
        frame_labels
            .get(event.frame_id.as_str())
            .copied()
            .unwrap_or(event.frame_id.as_str())
    ));
    if let Some(timeline_id) = &event.timeline_id {
        lines.push(format!(
            "Timeline: {}",
            timeline_labels
                .get(timeline_id.as_str())
                .copied()
                .unwrap_or(timeline_id.as_str())
        ));
    }
    if let Some(reveal_order) = event.order.reveal_order {
        lines.push(format!("Reveal order: {reveal_order}"));
    }
    lines.push(format!("Review: {}", event.review_status.as_str()));
    lines.join("\n")
}

fn character_profile_content(profile: &CharacterProfile) -> String {
    let mut lines = Vec::new();
    push_line(&mut lines, "Summary", &profile.summary);
    push_line(&mut lines, "Temperament", &profile.temperament);
    push_line(&mut lines, "Values", &profile.values_notes);
    push_line(&mut lines, "Motivations", &profile.motivations);
    push_line(&mut lines, "Fears", &profile.fears);
    push_line(&mut lines, "Strengths", &profile.strengths);
    push_line(&mut lines, "Weaknesses", &profile.weaknesses);
    push_line(&mut lines, "Behavior patterns", &profile.behavior_patterns);
    push_line(&mut lines, "Speech profile", &profile.speech_profile);
    push_line(
        &mut lines,
        "Physical expression",
        &profile.physical_expression,
    );
    push_line(&mut lines, "Social behavior", &profile.social_behavior);
    if lines.is_empty() {
        "No profile details are saved.".to_string()
    } else {
        lines.join("\n")
    }
}

fn character_state_content(character_name: &str, state: &CharacterState) -> String {
    let mut lines = vec![
        format!("Character: {character_name}"),
        format!("Kind: {}", state.kind.as_str()),
        format!("Label: {}", state.label),
    ];
    push_line(&mut lines, "Details", &state.details);
    lines.push(format!("Frame: {}", state.frame_label));
    push_optional_line(&mut lines, "Timeline", state.timeline_label.as_deref());
    push_optional_line(&mut lines, "Event", state.event_title.as_deref());
    push_optional_line(&mut lines, "Time", state.time_label.as_deref());
    if let Some(validity) = validity_text(state.valid_from.as_deref(), state.valid_to.as_deref()) {
        lines.push(format!("Valid: {validity}"));
    }
    lines.join("\n")
}

fn knowledge_content(knowledge: &CharacterKnowledge) -> String {
    let mut lines = vec![
        format!("Character: {}", knowledge.character_name),
        format!("Claim: {}", knowledge.claim),
        format!("Stance: {}", knowledge.stance.as_str()),
        format!("Accuracy: {}", knowledge.accuracy.as_str()),
        format!("Frame: {}", knowledge.frame_label),
    ];
    push_optional_line(&mut lines, "Timeline", knowledge.timeline_label.as_deref());
    push_optional_line(&mut lines, "Event", knowledge.event_title.as_deref());
    push_optional_line(&mut lines, "Time", knowledge.time_label.as_deref());
    if let Some(validity) = validity_text(
        knowledge.valid_from.as_deref(),
        knowledge.valid_to.as_deref(),
    ) {
        lines.push(format!("Valid: {validity}"));
    }
    lines.push(format!("Review: {}", knowledge.review_status.as_str()));
    lines.join("\n")
}

fn reveal_content(reveal: &ReaderReveal) -> String {
    [
        format!("Claim: {}", reveal.claim),
        format!("Excerpt: {}", reveal.excerpt),
        format!("Document: {}", reveal.document_title),
        format!("Revision: {}", reveal.revision_number),
        format!("Block: {}", reveal.block_index.saturating_add(1)),
    ]
    .join("\n")
}

fn continuity_content(finding: &ContinuityFinding) -> String {
    [
        format!("Status: {}", finding.status.label()),
        format!("Explanation: {}", finding.explanation),
    ]
    .join("\n")
}

fn meaning_content(record: &MeaningRecord) -> String {
    let mut lines = vec![
        format!("Kind: {}", record.kind.as_str()),
        format!("Statement: {}", record.statement),
    ];
    if !record.labels.is_empty() {
        lines.push(format!("Labels: {}", record.labels.join(", ")));
    }
    lines.push(format!("Frame: {}", record.frame_label));
    push_optional_line(&mut lines, "Timeline", record.timeline_label.as_deref());
    if let Some(validity) = validity_text(record.valid_from.as_deref(), record.valid_to.as_deref())
    {
        lines.push(format!("Valid: {validity}"));
    }
    lines.push(format!("Certainty: {}", record.certainty.as_str()));
    lines.push(format!("Review: {}", record.review_status.as_str()));
    lines.join("\n")
}

fn signal_rule_label(rule: EditorialSignalRule) -> &'static str {
    match rule {
        EditorialSignalRule::LongParagraph => "Long paragraph",
        EditorialSignalRule::LongSentence => "Long sentence",
        EditorialSignalRule::RepeatedOpening => "Repeated opening",
        EditorialSignalRule::FillerPhrase => "Possible filler phrase",
        EditorialSignalRule::ClichePhrase => "Possible cliché phrase",
        EditorialSignalRule::RepeatedPhrase => "Repeated phrase",
        EditorialSignalRule::ChapterMetrics => "Chapter metrics",
    }
}

fn signal_content(signal: &EditorialSignal) -> String {
    [
        format!("Rule: {}", signal_rule_label(signal.rule)),
        format!("Detail: {}", signal.detail),
        format!("Excerpt: {}", signal.excerpt),
    ]
    .join("\n")
}

fn feed(hasher: &mut Sha256, value: &str) {
    hasher.update((value.len() as u64).to_le_bytes());
    hasher.update(value.as_bytes());
}

fn feed_optional(hasher: &mut Sha256, value: Option<&str>) {
    match value {
        Some(value) => {
            feed(hasher, "some");
            feed(hasher, value);
        }
        None => feed(hasher, "none"),
    }
}

fn feed_optional_u32(hasher: &mut Sha256, value: Option<u32>) {
    match value {
        Some(value) => {
            feed(hasher, "some");
            feed(hasher, &value.to_string());
        }
        None => feed(hasher, "none"),
    }
}

fn compute_digest(
    project_id: &str,
    scope: &ContextPackageScope,
    sections: &[ContextPackageSection],
    exclusions: &[ContextPackageExclusion],
    warnings: &[String],
) -> String {
    let mut hasher = Sha256::new();
    feed(&mut hasher, project_id);
    feed(&mut hasher, &scope.frame_id);
    feed(&mut hasher, &scope.frame_label);
    feed_optional(&mut hasher, scope.timeline_id.as_deref());
    feed_optional(&mut hasher, scope.timeline_label.as_deref());
    feed_optional_u32(&mut hasher, scope.reveal_limit);
    feed(&mut hasher, &scope.revision_policy);
    for document in &scope.documents {
        feed(&mut hasher, &document.document_id);
        feed(&mut hasher, &document.title);
        feed(&mut hasher, &document.revision_id);
        feed(&mut hasher, &document.revision_number.to_string());
        feed_optional_u32(&mut hasher, document.block_start);
        feed_optional_u32(&mut hasher, document.block_end);
    }
    for section in sections {
        feed(&mut hasher, section.kind.as_str());
        feed(&mut hasher, &section.title);
        for entry in &section.entries {
            feed(&mut hasher, &entry.id);
            feed(&mut hasher, &entry.kind);
            feed(&mut hasher, &entry.title);
            feed(&mut hasher, &entry.content);
            feed_optional(&mut hasher, entry.source.document_id.as_deref());
            feed_optional(&mut hasher, entry.source.document_title.as_deref());
            feed_optional(&mut hasher, entry.source.revision_id.as_deref());
            feed_optional_u32(&mut hasher, entry.source.revision_number);
            feed_optional_u32(&mut hasher, entry.source.block_index);
            feed_optional_u32(&mut hasher, entry.source.block_start);
            feed_optional_u32(&mut hasher, entry.source.block_end);
            feed_optional_u32(&mut hasher, entry.source.char_start);
            feed_optional_u32(&mut hasher, entry.source.char_end);
            feed_optional(&mut hasher, entry.source.record_id.as_deref());
            feed_optional(&mut hasher, entry.source.record_kind.as_deref());
        }
    }
    for exclusion in exclusions {
        feed(&mut hasher, &exclusion.category);
        feed(&mut hasher, &exclusion.label);
        feed(&mut hasher, &exclusion.count.to_string());
        feed(&mut hasher, &exclusion.reason);
    }
    for warning in warnings {
        feed(&mut hasher, warning);
    }
    hex::encode(hasher.finalize())
}

impl ProjectSession {
    pub fn get_context_package(&self, input: ContextPackageInput) -> CoreResult<ContextPackage> {
        let project_id = self.manifest.project_id.to_string();
        let documents = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT d.id, d.title, d.status, d.current_revision_id, r.storage_path
                 FROM documents d
                 LEFT JOIN books b ON b.id = d.book_id AND b.project_id = d.project_id
                 LEFT JOIN revisions r
                   ON r.id = d.current_revision_id AND r.project_id = d.project_id
                 LEFT JOIN documents parent
                   ON parent.id = d.parent_id AND parent.project_id = d.project_id
                 WHERE d.project_id = ?1
                 ORDER BY COALESCE(b.position, 0) ASC,
                          COALESCE(parent.position, d.position) ASC,
                          CASE WHEN d.parent_id IS NULL THEN 0 ELSE 1 END ASC,
                          d.position ASC, d.title ASC, d.id ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| {
                    Ok(DocumentRow {
                        id: row.get(0)?,
                        title: row.get(1)?,
                        status: row.get(2)?,
                        revision_id: row.get(3)?,
                        storage_path: row.get(4)?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;

        let selection = input.selection.as_ref();
        if selection.is_some() && !input.document_ids.is_empty() {
            return Err(CoreError::Validation(
                "Choose chapters or a passage, not both.".to_string(),
            ));
        }
        if selection.is_none() && input.document_ids.is_empty() {
            return Err(CoreError::Validation(
                "Choose at least one chapter or a passage.".to_string(),
            ));
        }

        let mut selected_ids: Vec<String> = Vec::new();
        if let Some(selection) = selection {
            if selection.start_block > selection.end_block {
                return Err(CoreError::Validation(
                    "The passage start block must be before the end block.".to_string(),
                ));
            }
            selected_ids.push(selection.document_id.trim().to_string());
        } else {
            let mut seen = HashSet::new();
            for id in &input.document_ids {
                let id = id.trim();
                if id.is_empty() {
                    continue;
                }
                if seen.insert(id.to_string()) {
                    selected_ids.push(id.to_string());
                }
            }
            if selected_ids.is_empty() {
                return Err(CoreError::Validation(
                    "Choose at least one chapter or a passage.".to_string(),
                ));
            }
        }

        for id in &selected_ids {
            let Some(document) = documents.iter().find(|document| &document.id == id) else {
                return Err(CoreError::Validation(
                    "That chapter is not part of this project.".to_string(),
                ));
            };
            if document.status != "active" {
                return Err(CoreError::Validation(
                    "That chapter is archived. Restore it before including it in a preview."
                        .to_string(),
                ));
            }
            if document.revision_id.is_none() || document.storage_path.is_none() {
                return Err(CoreError::Validation(format!(
                    "Chapter “{}” has no committed revision. Save a revision before previewing it.",
                    document.title
                )));
            }
        }

        let selected_set: HashSet<&str> = selected_ids.iter().map(String::as_str).collect();
        let ordered_selected: Vec<&DocumentRow> = documents
            .iter()
            .filter(|document| {
                document.status == "active" && selected_set.contains(document.id.as_str())
            })
            .collect();
        let active_document_count = documents
            .iter()
            .filter(|document| document.status == "active")
            .count();
        let archived_document_count = documents.len().saturating_sub(active_document_count);

        let mut exclusions = ExclusionList::default();
        exclusions.push(
            "manuscript",
            "Chapters not selected",
            active_document_count.saturating_sub(ordered_selected.len()),
            "Only the selected chapters are included.",
        );
        exclusions.push(
            "manuscript",
            "Archived chapters",
            archived_document_count,
            "Archived chapters are never included.",
        );

        let mut manuscript_entries = Vec::new();
        let mut scope_documents = Vec::new();
        let mut draft_count = 0usize;
        let mut blocks_outside_count = 0usize;
        for document in &ordered_selected {
            let storage_path = document
                .storage_path
                .as_deref()
                .expect("validated committed storage path");
            let envelope =
                read_revision(&self.paths, storage_path, &document.id).map_err(|_| {
                    CoreError::Validation(format!(
                        "Could not read the committed revision for “{}”.",
                        document.title
                    ))
                })?;
            let blocks = committed_blocks(&envelope.content);
            let top_level_count = envelope
                .content
                .get("content")
                .and_then(Value::as_array)
                .map(Vec::len)
                .unwrap_or(0);
            let (included_blocks, block_start, block_end) = if let Some(selection) = selection {
                if blocks.is_empty() {
                    return Err(CoreError::Validation(
                        "That passage has no committed text.".to_string(),
                    ));
                }
                if selection.start_block as usize >= top_level_count
                    || selection.end_block as usize >= top_level_count
                {
                    return Err(CoreError::Validation(
                        "That block range is outside the committed chapter.".to_string(),
                    ));
                }
                let included: Vec<_> = blocks
                    .iter()
                    .filter(|block| {
                        block.index >= selection.start_block as usize
                            && block.index <= selection.end_block as usize
                    })
                    .cloned()
                    .collect();
                blocks_outside_count += blocks.len().saturating_sub(included.len());
                if included.is_empty() {
                    return Err(CoreError::Validation(
                        "That passage has no committed text.".to_string(),
                    ));
                }
                (
                    included,
                    Some(selection.start_block),
                    Some(selection.end_block),
                )
            } else {
                if blocks.is_empty() {
                    return Err(CoreError::Validation(format!(
                        "Chapter “{}” has no committed text. Save a revision before previewing it.",
                        document.title
                    )));
                }
                (blocks, None, None)
            };
            if draft_path(&self.paths, &document.id).exists() {
                draft_count += 1;
            }
            scope_documents.push(ContextScopeDocument {
                document_id: document.id.clone(),
                title: document.title.clone(),
                revision_id: envelope.revision_id.clone(),
                revision_number: envelope.revision_number,
                block_start,
                block_end,
            });
            for block in included_blocks {
                let chars = count_u32(block.text.chars().count());
                let source = ContextPackageSource {
                    document_id: Some(document.id.clone()),
                    document_title: Some(document.title.clone()),
                    revision_id: Some(envelope.revision_id.clone()),
                    revision_number: Some(envelope.revision_number),
                    block_index: Some(count_u32(block.index)),
                    char_start: Some(0),
                    char_end: Some(chars),
                    ..Default::default()
                };
                manuscript_entries.push(make_entry(
                    format!(
                        "manuscript:{}:{}:{}",
                        document.id, envelope.revision_id, block.index
                    ),
                    "manuscript_block",
                    format!("{} · Block {}", document.title, block.index + 1),
                    block.text,
                    source,
                ));
            }
        }
        exclusions.push(
            "manuscript",
            "Recovery drafts",
            draft_count,
            "Unsaved recovery drafts are never included.",
        );
        exclusions.push(
            "manuscript",
            "Blocks outside the passage",
            blocks_outside_count,
            "Only the selected block range is included.",
        );

        let story_map = self.get_story_map()?;
        let frame = match input.frame_id.as_deref() {
            Some(frame_id) => story_map
                .frames
                .iter()
                .find(|frame| frame.id == frame_id)
                .ok_or_else(|| {
                    CoreError::Validation(
                        "Choose an active narrative frame from this project.".to_string(),
                    )
                })?,
            None => story_map
                .frames
                .iter()
                .find(|frame| frame.id == story_map.default_frame_id)
                .ok_or_else(|| {
                    CoreError::Validation("This project has no active default frame.".to_string())
                })?,
        };
        let timeline = match input.timeline_id.as_deref() {
            Some(timeline_id) => Some(
                story_map
                    .timelines
                    .iter()
                    .find(|timeline| timeline.id == timeline_id)
                    .ok_or_else(|| {
                        CoreError::Validation(
                            "Choose an active narrative timeline from this project.".to_string(),
                        )
                    })?,
            ),
            None => None,
        };
        let scope = ContextPackageScope {
            documents: scope_documents,
            frame_id: frame.id.clone(),
            frame_label: frame.label.clone(),
            timeline_id: timeline.map(|timeline| timeline.id.clone()),
            timeline_label: timeline.map(|timeline| timeline.label.clone()),
            reveal_limit: input.reveal_limit,
            revision_policy: "committed".to_string(),
        };

        let style_profile = self.get_project_style_profile()?;
        let brief = self.get_editorial_brief()?;
        let mut entity_details = Vec::with_capacity(story_map.entities.len());
        for entity in &story_map.entities {
            entity_details.push(self.get_entity(&entity.id)?);
        }
        let mut character_profiles = Vec::new();
        let mut character_states = Vec::new();
        let mut character_knowledge = Vec::new();
        for entity in &story_map.entities {
            if entity.kind == EntityKind::Character {
                if let Some(profile) = self.get_character_profile(&entity.id)? {
                    character_profiles.push(profile);
                }
                character_states.extend(self.list_character_states(&entity.id)?);
                character_knowledge.extend(self.list_character_knowledge(&entity.id)?);
            }
        }
        let reader_reveals = self.list_reader_reveals()?;
        let meaning_records = self.list_meaning_records()?;
        let mut open_findings = Vec::new();
        let mut offset = 0u32;
        loop {
            let page = self.list_continuity_findings(ListContinuityFindingsInput {
                status: Some(ContinuityStatusFilter::Open),
                limit: Some(100),
                offset: Some(offset),
                ..Default::default()
            })?;
            let fetched = count_u32(page.items.len());
            open_findings.extend(page.items);
            if fetched == 0 || offset.saturating_add(fetched) >= page.total {
                break;
            }
            offset = offset.saturating_add(fetched);
        }
        let continuity_all = self.list_continuity_findings(ListContinuityFindingsInput {
            limit: Some(1),
            ..Default::default()
        })?;
        let signal_list = self.list_editorial_signals(ListEditorialSignalsInput::default())?;

        let frame_labels: HashMap<&str, &str> = story_map
            .frames
            .iter()
            .map(|frame| (frame.id.as_str(), frame.label.as_str()))
            .collect();
        let timeline_labels: HashMap<&str, &str> = story_map
            .timelines
            .iter()
            .map(|timeline| (timeline.id.as_str(), timeline.label.as_str()))
            .collect();
        let entity_names: HashMap<&str, &str> = story_map
            .entities
            .iter()
            .map(|entity| (entity.id.as_str(), entity.name.as_str()))
            .collect();

        let active_entity_count = story_map.entities.len();
        let total_fact_count: usize = entity_details.iter().map(|detail| detail.facts.len()).sum();
        let active_relationship_count = story_map.relationships.len();
        let active_scene_count = story_map.scenes.len();
        let active_event_count = story_map.events.len();
        let character_profile_state_count = character_profiles.len() + character_states.len();
        let knowledge_reveal_count = character_knowledge.len() + reader_reveals.len();
        let open_continuity_count = open_findings.len();
        let active_meaning_count = meaning_records.len();
        let open_current_signal_count = signal_list
            .items
            .iter()
            .filter(|signal| signal.status == EditorialSignalStatus::Open && !signal.is_stale)
            .count();

        let mut sections = Vec::new();
        sections.push(make_section(
            ContextSectionKind::Manuscript,
            "Manuscript passages",
            manuscript_entries,
        ));

        let mut style_entries = Vec::new();
        if input.include_style_profile {
            if let Some(profile) = &style_profile {
                style_entries.push(make_entry(
                    "style-profile".to_string(),
                    "style_profile",
                    "Style profile".to_string(),
                    style_profile_content(profile),
                    ContextPackageSource {
                        record_id: Some(profile.project_id.clone()),
                        record_kind: Some("style_profile".to_string()),
                        ..Default::default()
                    },
                ));
            } else {
                exclusions.push_always(
                    "style_profile",
                    "Style profile",
                    0,
                    "No style profile is saved.",
                );
            }
            sections.push(make_section(
                ContextSectionKind::StyleProfile,
                "Style profile",
                style_entries,
            ));
        } else {
            exclusions.push(
                "style_profile",
                "Style profile",
                usize::from(style_profile.is_some()),
                "Not included by scope.",
            );
        }

        if input.include_brief_metrics {
            let entries = vec![make_entry(
                "editorial-brief".to_string(),
                "editorial_brief",
                "Editorial brief".to_string(),
                brief_content(&brief),
                ContextPackageSource {
                    record_id: Some("editorial-brief".to_string()),
                    record_kind: Some("editorial_brief".to_string()),
                    ..Default::default()
                },
            )];
            sections.push(make_section(
                ContextSectionKind::BriefMetrics,
                "Editorial brief",
                entries,
            ));
        } else {
            exclusions.push(
                "brief_metrics",
                "Editorial brief",
                usize::from(brief.chapter_count > 0),
                "Not included by scope.",
            );
        }

        if input.include_entities {
            let entries = entity_details
                .iter()
                .map(|detail| {
                    make_entry(
                        format!("entity:{}", detail.entity.id),
                        "entity",
                        detail.entity.name.clone(),
                        entity_content(detail),
                        ContextPackageSource {
                            record_id: Some(detail.entity.id.clone()),
                            record_kind: Some("entity".to_string()),
                            ..Default::default()
                        },
                    )
                })
                .collect();
            sections.push(make_section(
                ContextSectionKind::Entities,
                "Entities",
                entries,
            ));
        } else {
            exclusions.push(
                "entities",
                "Entities",
                active_entity_count,
                "Not included by scope.",
            );
        }

        if input.include_facts {
            let mut entries = Vec::new();
            let mut rejected_count = 0usize;
            for detail in &entity_details {
                for fact in &detail.facts {
                    if matches!(
                        fact.review_status,
                        FactReviewStatus::Rejected | FactReviewStatus::Superseded
                    ) {
                        rejected_count += 1;
                        continue;
                    }
                    entries.push(make_entry(
                        format!("fact:{}", fact.id),
                        "fact",
                        format!("{} · {}", detail.entity.name, fact.predicate),
                        fact_content(&detail.entity.name, fact),
                        ContextPackageSource {
                            record_id: Some(fact.id.clone()),
                            record_kind: Some("fact".to_string()),
                            ..Default::default()
                        },
                    ));
                }
            }
            exclusions.push(
                "facts",
                "Rejected or superseded facts",
                rejected_count,
                "Rejected or superseded records are not included.",
            );
            sections.push(make_section(ContextSectionKind::Facts, "Facts", entries));
        } else {
            exclusions.push("facts", "Facts", total_fact_count, "Not included by scope.");
        }

        if input.include_relationships {
            let mut entries = Vec::new();
            let mut rejected_count = 0usize;
            for relationship in &story_map.relationships {
                if matches!(
                    relationship.review_status,
                    RelationshipReviewStatus::Rejected | RelationshipReviewStatus::Superseded
                ) {
                    rejected_count += 1;
                    continue;
                }
                entries.push(make_entry(
                    format!("relationship:{}", relationship.id),
                    "relationship",
                    relationship.label.clone(),
                    relationship_content(relationship),
                    ContextPackageSource {
                        record_id: Some(relationship.id.clone()),
                        record_kind: Some("relationship".to_string()),
                        ..Default::default()
                    },
                ));
            }
            exclusions.push(
                "relationships",
                "Rejected or superseded relationships",
                rejected_count,
                "Rejected or superseded records are not included.",
            );
            sections.push(make_section(
                ContextSectionKind::Relationships,
                "Relationships",
                entries,
            ));
        } else {
            exclusions.push(
                "relationships",
                "Relationships",
                active_relationship_count,
                "Not included by scope.",
            );
        }

        if input.include_scenes {
            let mut entries = Vec::new();
            let mut rejected_count = 0usize;
            let mut frame_count = 0usize;
            let mut timeline_count = 0usize;
            let mut reveal_count = 0usize;
            for scene in &story_map.scenes {
                if matches!(
                    scene.review_status,
                    FactReviewStatus::Rejected | FactReviewStatus::Superseded
                ) {
                    rejected_count += 1;
                    continue;
                }
                if scene.frame_id != frame.id {
                    frame_count += 1;
                    continue;
                }
                if let Some(timeline) = timeline
                    && scene.timeline_id.as_deref() != Some(timeline.id.as_str())
                {
                    timeline_count += 1;
                    continue;
                }
                if let Some(limit) = input.reveal_limit {
                    match scene.order.reveal_order {
                        Some(order) if order <= limit => {}
                        _ => {
                            reveal_count += 1;
                            continue;
                        }
                    }
                }
                entries.push(make_entry(
                    format!("scene:{}", scene.id),
                    "scene",
                    scene.title.clone(),
                    scene_content(scene, &frame_labels, &timeline_labels),
                    ContextPackageSource {
                        document_id: Some(scene.document_id.clone()),
                        document_title: Some(scene.document_title.clone()),
                        revision_id: Some(scene.revision_id.clone()),
                        revision_number: Some(scene.revision_number),
                        block_start: Some(scene.start_block),
                        block_end: Some(scene.end_block),
                        record_id: Some(scene.id.clone()),
                        record_kind: Some("scene".to_string()),
                        ..Default::default()
                    },
                ));
            }
            exclusions.push(
                "scenes",
                "Rejected or superseded scenes",
                rejected_count,
                "Rejected or superseded records are not included.",
            );
            exclusions.push(
                "scenes",
                "Scenes outside the frame",
                frame_count,
                "Outside the selected narrative frame.",
            );
            exclusions.push(
                "scenes",
                "Scenes outside the timeline",
                timeline_count,
                "Outside the selected timeline.",
            );
            exclusions.push(
                "scenes",
                "Scenes above the reveal limit",
                reveal_count,
                "Above the reveal limit or with no reveal order.",
            );
            sections.push(make_section(ContextSectionKind::Scenes, "Scenes", entries));
        } else {
            exclusions.push(
                "scenes",
                "Scenes",
                active_scene_count,
                "Not included by scope.",
            );
        }

        if input.include_events {
            let mut entries = Vec::new();
            let mut rejected_count = 0usize;
            let mut frame_count = 0usize;
            let mut timeline_count = 0usize;
            let mut reveal_count = 0usize;
            for event in &story_map.events {
                if matches!(
                    event.review_status,
                    FactReviewStatus::Rejected | FactReviewStatus::Superseded
                ) {
                    rejected_count += 1;
                    continue;
                }
                if event.frame_id != frame.id {
                    frame_count += 1;
                    continue;
                }
                if let Some(timeline) = timeline
                    && event.timeline_id.as_deref() != Some(timeline.id.as_str())
                {
                    timeline_count += 1;
                    continue;
                }
                if let Some(limit) = input.reveal_limit {
                    match event.order.reveal_order {
                        Some(order) if order <= limit => {}
                        _ => {
                            reveal_count += 1;
                            continue;
                        }
                    }
                }
                entries.push(make_entry(
                    format!("event:{}", event.id),
                    "event",
                    event.title.clone(),
                    event_content(event, &frame_labels, &timeline_labels),
                    ContextPackageSource {
                        record_id: Some(event.id.clone()),
                        record_kind: Some("event".to_string()),
                        ..Default::default()
                    },
                ));
            }
            exclusions.push(
                "events",
                "Rejected or superseded events",
                rejected_count,
                "Rejected or superseded records are not included.",
            );
            exclusions.push(
                "events",
                "Events outside the frame",
                frame_count,
                "Outside the selected narrative frame.",
            );
            exclusions.push(
                "events",
                "Events outside the timeline",
                timeline_count,
                "Outside the selected timeline.",
            );
            exclusions.push(
                "events",
                "Events above the reveal limit",
                reveal_count,
                "Above the reveal limit or with no reveal order.",
            );
            sections.push(make_section(ContextSectionKind::Events, "Events", entries));
        } else {
            exclusions.push(
                "events",
                "Events",
                active_event_count,
                "Not included by scope.",
            );
        }

        if input.include_character_states {
            let mut entries = Vec::new();
            for profile in &character_profiles {
                entries.push(make_entry(
                    format!("character-profile:{}", profile.id),
                    "character_profile",
                    format!("{} profile", profile.entity.name),
                    character_profile_content(profile),
                    ContextPackageSource {
                        record_id: Some(profile.id.clone()),
                        record_kind: Some("character_profile".to_string()),
                        ..Default::default()
                    },
                ));
            }
            let mut frame_count = 0usize;
            let mut timeline_count = 0usize;
            for state in &character_states {
                if state.frame_id != frame.id {
                    frame_count += 1;
                    continue;
                }
                if let Some(timeline) = timeline
                    && state.timeline_id.as_deref() != Some(timeline.id.as_str())
                {
                    timeline_count += 1;
                    continue;
                }
                let character_name = entity_names
                    .get(state.character_entity_id.as_str())
                    .copied()
                    .unwrap_or("Character");
                entries.push(make_entry(
                    format!("character-state:{}", state.id),
                    "character_state",
                    format!("{character_name} · {}", state.label),
                    character_state_content(character_name, state),
                    ContextPackageSource {
                        record_id: Some(state.id.clone()),
                        record_kind: Some("character_state".to_string()),
                        ..Default::default()
                    },
                ));
            }
            exclusions.push(
                "character_states",
                "Character states outside the frame",
                frame_count,
                "Outside the selected narrative frame.",
            );
            exclusions.push(
                "character_states",
                "Character states outside the timeline",
                timeline_count,
                "Outside the selected timeline.",
            );
            sections.push(make_section(
                ContextSectionKind::CharacterStates,
                "Character profiles and states",
                entries,
            ));
        } else {
            exclusions.push(
                "character_states",
                "Character profiles and states",
                character_profile_state_count,
                "Not included by scope.",
            );
        }

        if input.include_knowledge_boundaries {
            let mut entries = Vec::new();
            let mut rejected_count = 0usize;
            let mut frame_count = 0usize;
            let mut timeline_count = 0usize;
            for knowledge in &character_knowledge {
                if matches!(
                    knowledge.review_status,
                    FactReviewStatus::Rejected | FactReviewStatus::Superseded
                ) {
                    rejected_count += 1;
                    continue;
                }
                if knowledge.frame_id != frame.id {
                    frame_count += 1;
                    continue;
                }
                if let Some(timeline) = timeline
                    && knowledge.timeline_id.as_deref() != Some(timeline.id.as_str())
                {
                    timeline_count += 1;
                    continue;
                }
                entries.push(make_entry(
                    format!("character-knowledge:{}", knowledge.id),
                    "character_knowledge",
                    format!("{} · {}", knowledge.character_name, knowledge.claim),
                    knowledge_content(knowledge),
                    ContextPackageSource {
                        record_id: Some(knowledge.id.clone()),
                        record_kind: Some("character_knowledge".to_string()),
                        ..Default::default()
                    },
                ));
            }
            let mut outside_reveal_count = 0usize;
            for reveal in &reader_reveals {
                let in_document = selected_set.contains(reveal.document_id.as_str());
                let in_range = selection.is_none_or(|selection| {
                    reveal.block_index >= selection.start_block
                        && reveal.block_index <= selection.end_block
                });
                if !in_document || !in_range {
                    outside_reveal_count += 1;
                    continue;
                }
                entries.push(make_entry(
                    format!("reader-reveal:{}", reveal.id),
                    "reader_reveal",
                    format!("{} · {}", reveal.document_title, reveal.claim),
                    reveal_content(reveal),
                    ContextPackageSource {
                        document_id: Some(reveal.document_id.clone()),
                        document_title: Some(reveal.document_title.clone()),
                        revision_id: Some(reveal.revision_id.clone()),
                        revision_number: Some(reveal.revision_number),
                        block_index: Some(reveal.block_index),
                        char_start: reveal.char_start,
                        char_end: reveal.char_end,
                        record_id: Some(reveal.id.clone()),
                        record_kind: Some("reader_reveal".to_string()),
                        ..Default::default()
                    },
                ));
            }
            exclusions.push(
                "knowledge_boundaries",
                "Rejected or superseded knowledge",
                rejected_count,
                "Rejected or superseded records are not included.",
            );
            exclusions.push(
                "knowledge_boundaries",
                "Knowledge outside the frame",
                frame_count,
                "Outside the selected narrative frame.",
            );
            exclusions.push(
                "knowledge_boundaries",
                "Knowledge outside the timeline",
                timeline_count,
                "Outside the selected timeline.",
            );
            exclusions.push(
                "knowledge_boundaries",
                "Reader reveals outside the selected chapters",
                outside_reveal_count,
                "Reader reveals are included only for the selected chapters and passage.",
            );
            sections.push(make_section(
                ContextSectionKind::KnowledgeBoundaries,
                "Knowledge and reveals",
                entries,
            ));
        } else {
            exclusions.push(
                "knowledge_boundaries",
                "Knowledge and reveals",
                knowledge_reveal_count,
                "Not included by scope.",
            );
        }

        if input.include_continuity {
            let mut entries = Vec::new();
            let mut stale_count = 0usize;
            for finding in &open_findings {
                if finding.is_stale {
                    stale_count += 1;
                    continue;
                }
                entries.push(make_entry(
                    format!("continuity:{}", finding.id),
                    "continuity_finding",
                    finding.title.clone(),
                    continuity_content(finding),
                    ContextPackageSource {
                        record_id: Some(finding.id.clone()),
                        record_kind: Some("continuity_finding".to_string()),
                        ..Default::default()
                    },
                ));
            }
            let resolved_count = continuity_all
                .counts
                .confirmed
                .saturating_add(continuity_all.counts.dismissed)
                as usize;
            exclusions.push(
                "continuity",
                "Resolved continuity findings",
                resolved_count,
                "Only open continuity findings are included.",
            );
            exclusions.push(
                "continuity",
                "Stale continuity findings",
                stale_count,
                "Findings with stale sources are not included.",
            );
            sections.push(make_section(
                ContextSectionKind::Continuity,
                "Continuity findings",
                entries,
            ));
        } else {
            exclusions.push(
                "continuity",
                "Continuity findings",
                open_continuity_count,
                "Not included by scope.",
            );
        }

        if input.include_meaning_records {
            let mut entries = Vec::new();
            let mut rejected_count = 0usize;
            let mut frame_count = 0usize;
            let mut timeline_count = 0usize;
            for record in &meaning_records {
                if matches!(
                    record.review_status,
                    FactReviewStatus::Rejected | FactReviewStatus::Superseded
                ) {
                    rejected_count += 1;
                    continue;
                }
                if record.frame_id != frame.id {
                    frame_count += 1;
                    continue;
                }
                if let Some(timeline) = timeline
                    && record.timeline_id.as_deref() != Some(timeline.id.as_str())
                {
                    timeline_count += 1;
                    continue;
                }
                entries.push(make_entry(
                    format!("meaning:{}", record.id),
                    "meaning_record",
                    record.title.clone(),
                    meaning_content(record),
                    ContextPackageSource {
                        record_id: Some(record.id.clone()),
                        record_kind: Some("meaning_record".to_string()),
                        ..Default::default()
                    },
                ));
            }
            exclusions.push(
                "meaning_records",
                "Rejected or superseded meaning records",
                rejected_count,
                "Rejected or superseded records are not included.",
            );
            exclusions.push(
                "meaning_records",
                "Meaning records outside the frame",
                frame_count,
                "Outside the selected narrative frame.",
            );
            exclusions.push(
                "meaning_records",
                "Meaning records outside the timeline",
                timeline_count,
                "Outside the selected timeline.",
            );
            sections.push(make_section(
                ContextSectionKind::MeaningRecords,
                "Meaning records",
                entries,
            ));
        } else {
            exclusions.push(
                "meaning_records",
                "Meaning records",
                active_meaning_count,
                "Not included by scope.",
            );
        }

        if input.include_signals {
            let mut entries = Vec::new();
            let mut decided_count = 0usize;
            let mut stale_count = 0usize;
            let mut outside_count = 0usize;
            for signal in &signal_list.items {
                if signal.status != EditorialSignalStatus::Open {
                    decided_count += 1;
                    continue;
                }
                if signal.is_stale {
                    stale_count += 1;
                    continue;
                }
                let in_document = selected_set.contains(signal.document_id.as_str());
                let in_range = selection.is_none_or(|selection| {
                    signal.block_id == "summary"
                        || (signal.block_index >= selection.start_block
                            && signal.block_index <= selection.end_block)
                });
                if !in_document || !in_range {
                    outside_count += 1;
                    continue;
                }
                entries.push(make_entry(
                    format!("editorial-signal:{}", signal.id),
                    "editorial_signal",
                    format!(
                        "{} · {}",
                        signal.document_title,
                        signal_rule_label(signal.rule)
                    ),
                    signal_content(signal),
                    ContextPackageSource {
                        document_id: Some(signal.document_id.clone()),
                        document_title: Some(signal.document_title.clone()),
                        revision_id: Some(signal.revision_id.clone()),
                        revision_number: Some(signal.revision_number),
                        block_index: Some(signal.block_index),
                        char_start: Some(signal.char_start),
                        char_end: Some(signal.char_end),
                        record_id: Some(signal.id.clone()),
                        record_kind: Some("editorial_signal".to_string()),
                        ..Default::default()
                    },
                ));
            }
            exclusions.push(
                "editorial_signals",
                "Decided signals",
                decided_count,
                "Only open signals are included.",
            );
            exclusions.push(
                "editorial_signals",
                "Stale signals",
                stale_count,
                "Signals on older revisions are not included.",
            );
            exclusions.push(
                "editorial_signals",
                "Signals outside the selected chapters",
                outside_count,
                "Signals are included only for the selected chapters and passage.",
            );
            sections.push(make_section(
                ContextSectionKind::EditorialSignals,
                "Editorial signals",
                entries,
            ));
        } else {
            exclusions.push(
                "editorial_signals",
                "Editorial signals",
                open_current_signal_count,
                "Not included by scope.",
            );
        }

        let entry_count = sections
            .iter()
            .map(|section| count_u32(section.entries.len()))
            .fold(0u32, u32::saturating_add);
        let character_count = sections
            .iter()
            .map(|section| section.character_count)
            .fold(0u32, u32::saturating_add);
        let estimated_tokens = sections
            .iter()
            .map(|section| section.estimated_tokens)
            .fold(0u32, u32::saturating_add);
        if estimated_tokens > CONTEXT_MAX_TOKENS {
            return Err(CoreError::Validation(format!(
                "This scope is too large: about {estimated_tokens} tokens. The preview limit is {CONTEXT_MAX_TOKENS} tokens. Select fewer chapters or a passage."
            )));
        }
        let mut warnings = Vec::new();
        let budget_status = if estimated_tokens > CONTEXT_WARNING_TOKENS {
            warnings.push(format!(
                "This preview is large: about {estimated_tokens} tokens. Check the target model's context limit before sending."
            ));
            ContextBudgetStatus::Warning
        } else {
            ContextBudgetStatus::Ok
        };
        let digest = compute_digest(&project_id, &scope, &sections, &exclusions.items, &warnings);
        Ok(ContextPackage {
            project_id,
            digest,
            scope,
            sections,
            exclusions: exclusions.items,
            warnings,
            entry_count,
            character_count,
            estimated_tokens,
            token_character_ratio: CONTEXT_TOKEN_CHARACTERS,
            warning_threshold_tokens: CONTEXT_WARNING_TOKENS,
            max_tokens: CONTEXT_MAX_TOKENS,
            budget_status,
        })
    }
}

#[cfg(test)]
#[path = "context_package_tests.rs"]
mod tests;

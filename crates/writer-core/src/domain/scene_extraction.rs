//! Deterministic scene and event proposals.
//!
//! Extraction reads raw top-level block text and never changes manuscript data.
//! Scene ranges use block indexes; event anchors use Unicode scalar offsets.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

use crate::domain::entity_mentions::{MAX_EXCERPT_CHARS, excerpt_for_mention, raw_block_text_at};

const MAX_EVENT_CHARS: usize = 240;
const MIN_EVENT_CHARS: usize = 12;
const MAX_EVENT_TITLE_CHARS: usize = 120;
const MAX_SCENE_TITLE_CHARS: usize = 200;
const MAX_OPENING_TITLE_CHARS: usize = 120;
const TEMPORAL_HEAD_CHARS: usize = 48;

const EVENT_VERBS: &[&str] = &[
    "arrived",
    "departed",
    "left",
    "died",
    "killed",
    "married",
    "buried",
    "found",
    "lost",
    "stole",
    "gave",
    "took",
    "opened",
    "closed",
    "began",
    "ended",
    "returned",
    "escaped",
    "rescued",
    "attacked",
    "surrendered",
    "agreed",
    "refused",
    "promised",
    "betrayed",
    "met",
    "fought",
    "won",
    "built",
    "burned",
    "destroyed",
    "moved",
    "sold",
    "bought",
];

const MONTHS: &[&str] = &[
    "january",
    "february",
    "march",
    "april",
    "may",
    "june",
    "july",
    "august",
    "september",
    "october",
    "november",
    "december",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum SceneEventProposalKind {
    Scene,
    Event,
}

impl SceneEventProposalKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Scene => "scene",
            Self::Event => "event",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum SceneEventProposalStatus {
    Unreviewed,
    Confirmed,
    Rejected,
}

impl SceneEventProposalStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Unreviewed => "unreviewed",
            Self::Confirmed => "confirmed",
            Self::Rejected => "rejected",
        }
    }

    pub fn is_reviewed(self) -> bool {
        matches!(self, Self::Confirmed | Self::Rejected)
    }

    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "unreviewed" => Some(Self::Unreviewed),
            "confirmed" => Some(Self::Confirmed),
            "rejected" => Some(Self::Rejected),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum ProposalTitleBasis {
    Heading,
    OpeningSentence,
    ChapterTitle,
    Sentence,
}

impl ProposalTitleBasis {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Heading => "heading",
            Self::OpeningSentence => "opening_sentence",
            Self::ChapterTitle => "chapter_title",
            Self::Sentence => "sentence",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Heading => "heading",
            Self::OpeningSentence => "opening sentence",
            Self::ChapterTitle => "chapter title",
            Self::Sentence => "source sentence",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "heading" => Some(Self::Heading),
            "opening_sentence" => Some(Self::OpeningSentence),
            "chapter_title" => Some(Self::ChapterTitle),
            "sentence" => Some(Self::Sentence),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SceneProposalDraft {
    pub document_id: String,
    pub revision_id: String,
    pub start_block: u32,
    pub end_block: u32,
    pub title: String,
    pub summary: String,
    pub title_basis: ProposalTitleBasis,
    pub explanation: String,
    pub excerpt: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EventProposalDraft {
    pub document_id: String,
    pub revision_id: String,
    pub block_index: u32,
    pub char_start: u32,
    pub char_end: u32,
    pub title: String,
    pub summary: String,
    pub title_basis: ProposalTitleBasis,
    pub explanation: String,
    pub excerpt: String,
    pub excerpt_start: u32,
}

struct SceneSection {
    start: usize,
    end: usize,
    marker: &'static str,
    marker_block: Option<usize>,
}

pub fn extract_scene_proposals(
    document: &Value,
    document_id: &str,
    revision_id: &str,
    chapter_title: &str,
) -> Vec<SceneProposalDraft> {
    let count = block_count(document);
    if count == 0 {
        return Vec::new();
    }
    let sections = scene_sections(document, count);
    sections
        .into_iter()
        .filter_map(|section| {
            let (first_prose, first_text) =
                first_prose_block(document, section.start, section.end)?;
            let heading = first_heading(document, section.start, section.end);
            let (title, title_basis) = scene_title(
                document,
                section.start,
                section.end,
                heading.as_deref(),
                chapter_title,
            )?;
            let excerpt: String = first_text.chars().take(MAX_EXCERPT_CHARS).collect();
            let marker = match (section.marker, section.marker_block) {
                ("heading", Some(index)) => {
                    format!("Section starts at the heading in block {index}.")
                }
                ("horizontal_rule", Some(index)) => {
                    format!("Section follows the scene break in block {index}.")
                }
                ("divider", Some(index)) => {
                    format!("Section follows the divider in block {index}.")
                }
                _ => "Whole chapter; no section marker was found.".to_string(),
            };
            Some(SceneProposalDraft {
                document_id: document_id.to_string(),
                revision_id: revision_id.to_string(),
                start_block: u32::try_from(section.start).unwrap_or(u32::MAX),
                end_block: u32::try_from(section.end).unwrap_or(u32::MAX),
                title,
                summary: String::new(),
                title_basis,
                explanation: format!(
                    "{marker} Title from the {}. First prose is in block {first_prose}.",
                    title_basis.label()
                ),
                excerpt,
            })
        })
        .collect()
}

pub fn extract_event_proposals(
    document: &Value,
    document_id: &str,
    revision_id: &str,
) -> Vec<EventProposalDraft> {
    let mut proposals = Vec::new();
    for index in 0..block_count(document) {
        if !is_prose_node(document, index) {
            continue;
        }
        let Some(text) = raw_block_text_at(document, index) else {
            continue;
        };
        for (start, end) in sentence_ranges(&text) {
            let chars: Vec<char> = text.chars().collect();
            let sentence: String = chars[start..end].iter().collect();
            let Some((cue, verb)) = event_language(&sentence) else {
                continue;
            };
            let Some(title) = event_title(&sentence) else {
                continue;
            };
            let Ok(excerpt) = excerpt_for_mention(
                &text,
                u32::try_from(start).unwrap_or(u32::MAX),
                u32::try_from(end).unwrap_or(u32::MAX),
            ) else {
                continue;
            };
            proposals.push(EventProposalDraft {
                document_id: document_id.to_string(),
                revision_id: revision_id.to_string(),
                block_index: u32::try_from(index).unwrap_or(u32::MAX),
                char_start: u32::try_from(start).unwrap_or(u32::MAX),
                char_end: u32::try_from(end).unwrap_or(u32::MAX),
                title,
                summary: sentence.trim().to_string(),
                title_basis: ProposalTitleBasis::Sentence,
                explanation: format!(
                    "Temporal cue “{cue}” and explicit change verb “{verb}” in block {index}."
                ),
                excerpt: excerpt.text,
                excerpt_start: excerpt.surface_start,
            });
        }
    }
    proposals
}

fn block_count(document: &Value) -> usize {
    document
        .get("content")
        .and_then(Value::as_array)
        .map(Vec::len)
        .unwrap_or(0)
}

fn node_type(document: &Value, index: usize) -> Option<&str> {
    document
        .get("content")
        .and_then(Value::as_array)
        .and_then(|children| children.get(index))
        .and_then(|node| node.get("type"))
        .and_then(Value::as_str)
}

fn is_heading(document: &Value, index: usize) -> bool {
    node_type(document, index) == Some("heading")
}

fn is_horizontal_rule(document: &Value, index: usize) -> bool {
    matches!(
        node_type(document, index),
        Some("horizontalRule") | Some("horizontal_rule")
    )
}

fn is_divider(document: &Value, index: usize) -> bool {
    if node_type(document, index) != Some("paragraph") {
        return false;
    }
    let Some(text) = raw_block_text_at(document, index) else {
        return false;
    };
    matches!(
        text.split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
            .as_str(),
        "***" | "* * *" | "---" | "# # #"
    )
}

fn is_prose_node(document: &Value, index: usize) -> bool {
    !is_heading(document, index)
        && !is_horizontal_rule(document, index)
        && !is_divider(document, index)
}

fn scene_sections(document: &Value, count: usize) -> Vec<SceneSection> {
    let mut starts: Vec<(usize, &'static str, Option<usize>)> = vec![(0, "chapter", None)];
    for index in 0..count {
        if is_heading(document, index) {
            starts.push((index, "heading", Some(index)));
        } else if is_horizontal_rule(document, index) {
            starts.push((index + 1, "horizontal_rule", Some(index)));
        } else if is_divider(document, index) {
            starts.push((index + 1, "divider", Some(index)));
        }
    }
    starts.sort_by_key(|(start, _, _)| *start);
    starts.dedup_by_key(|(start, _, _)| *start);
    starts.retain(|(start, _, _)| *start < count);
    if starts.is_empty() {
        return Vec::new();
    }
    let internal_markers = starts.len() > 1;
    let mut sections = Vec::new();
    for (position, (start, marker, marker_block)) in starts.iter().enumerate() {
        let next = starts
            .get(position + 1)
            .map(|(next, _, _)| *next)
            .unwrap_or(count);
        if *start >= next {
            continue;
        }
        let mut end = next.saturating_sub(1);
        while end >= *start {
            if is_prose_node(document, end)
                && raw_block_text_at(document, end).is_some_and(|text| !text.trim().is_empty())
            {
                break;
            }
            if end == 0 {
                break;
            }
            end -= 1;
        }
        if end < *start {
            continue;
        }
        sections.push(SceneSection {
            start: *start,
            end,
            marker: if internal_markers { marker } else { "chapter" },
            marker_block: *marker_block,
        });
    }
    sections
}

fn first_prose_block(document: &Value, start: usize, end: usize) -> Option<(usize, String)> {
    for index in start..=end {
        if !is_prose_node(document, index) {
            continue;
        }
        let Some(text) = raw_block_text_at(document, index) else {
            continue;
        };
        let text = text.trim();
        if !text.is_empty() {
            return Some((index, text.to_string()));
        }
    }
    None
}

fn first_heading(document: &Value, start: usize, end: usize) -> Option<String> {
    for index in start..=end {
        if !is_heading(document, index) {
            continue;
        }
        let text = raw_block_text_at(document, index)?;
        let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
        if !text.is_empty() {
            return Some(text);
        }
    }
    None
}

fn scene_title(
    document: &Value,
    start: usize,
    end: usize,
    heading: Option<&str>,
    chapter_title: &str,
) -> Option<(String, ProposalTitleBasis)> {
    if let Some(heading) = heading {
        return Some((
            truncate_chars(heading, MAX_SCENE_TITLE_CHARS),
            ProposalTitleBasis::Heading,
        ));
    }
    for index in start..=end {
        if !is_prose_node(document, index) {
            continue;
        }
        let Some(text) = raw_block_text_at(document, index) else {
            continue;
        };
        for sentence in prose_sentences(&text) {
            if let Some(title) = opening_title(&sentence) {
                return Some((title, ProposalTitleBasis::OpeningSentence));
            }
        }
        break;
    }
    let chapter = chapter_title
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    if chapter.is_empty() {
        None
    } else {
        Some((
            truncate_chars(&chapter, MAX_SCENE_TITLE_CHARS),
            ProposalTitleBasis::ChapterTitle,
        ))
    }
}

fn opening_title(sentence: &str) -> Option<String> {
    let sentence = sentence.trim();
    if sentence.starts_with(['"', '“', '‘', '\'']) {
        return None;
    }
    let title = sentence
        .trim_end_matches(['.', '!', '?', '”', '’', '"', '\''])
        .trim();
    if title.split_whitespace().count() < 3 {
        return None;
    }
    if title.chars().count() > MAX_OPENING_TITLE_CHARS {
        return None;
    }
    Some(title.to_string())
}

fn prose_sentences(text: &str) -> Vec<String> {
    sentence_ranges(text)
        .into_iter()
        .map(|(start, end)| {
            text.chars()
                .skip(start)
                .take(end.saturating_sub(start))
                .collect::<String>()
        })
        .collect()
}

fn sentence_ranges(text: &str) -> Vec<(usize, usize)> {
    let chars: Vec<char> = text.chars().collect();
    let mut ranges = Vec::new();
    let mut start = 0usize;
    let mut index = 0usize;
    while index < chars.len() {
        let character = chars[index];
        if matches!(character, '.' | '!' | '?') {
            let mut end = index + 1;
            while end < chars.len() && matches!(chars[end], '"' | '”' | '’' | '\'') {
                end += 1;
            }
            let boundary = end == chars.len() || chars[end].is_whitespace();
            if boundary {
                push_sentence_range(&chars, start, end, &mut ranges);
                start = end;
                index = end;
                continue;
            }
        }
        index += 1;
    }
    push_sentence_range(&chars, start, chars.len(), &mut ranges);
    ranges
}

fn push_sentence_range(
    chars: &[char],
    mut start: usize,
    mut end: usize,
    ranges: &mut Vec<(usize, usize)>,
) {
    while start < end && chars[start].is_whitespace() {
        start += 1;
    }
    while end > start && chars[end - 1].is_whitespace() {
        end -= 1;
    }
    if end > start {
        ranges.push((start, end));
    }
}

fn event_language(sentence: &str) -> Option<(String, String)> {
    let sentence = sentence.trim();
    let count = sentence.chars().count();
    if !(MIN_EVENT_CHARS..=MAX_EVENT_CHARS).contains(&count) || sentence.ends_with('?') {
        return None;
    }
    if is_only_dialogue(sentence) {
        return None;
    }
    let lower = sentence.to_lowercase();
    let cue = temporal_cue(&lower)?;
    let words: Vec<String> = lower
        .split_whitespace()
        .map(|word| {
            word.trim_matches(|character: char| !character.is_alphanumeric() && character != '\'')
                .to_string()
        })
        .collect();
    for (index, word) in words.iter().enumerate() {
        if !EVENT_VERBS.contains(&word.as_str()) {
            continue;
        }
        let negated = index > 0
            && (words[index - 1] == "not"
                || words[index - 1] == "never"
                || words[index - 1].ends_with("n't"));
        if !negated {
            return Some((cue, word.clone()));
        }
    }
    None
}

fn temporal_cue(lower: &str) -> Option<String> {
    let head: String = lower.chars().take(TEMPORAL_HEAD_CHARS).collect();
    for prefix in [
        "on ",
        "in ",
        "at ",
        "after ",
        "before ",
        "when ",
        "then ",
        "later ",
        "that night",
        "that morning",
        "the next",
    ] {
        if head.starts_with(prefix) {
            let cue = head
                .split_whitespace()
                .take(3)
                .collect::<Vec<_>>()
                .join(" ");
            return Some(cue);
        }
    }
    for month in MONTHS {
        if head.contains(month) {
            return Some((*month).to_string());
        }
    }
    let chars: Vec<char> = head.chars().collect();
    for window in chars.windows(4) {
        if window.iter().all(char::is_ascii_digit) {
            let value: String = window.iter().collect();
            if value
                .parse::<u32>()
                .is_ok_and(|year| (1000..=2999).contains(&year))
            {
                return Some(value);
            }
        }
    }
    None
}

fn is_only_dialogue(sentence: &str) -> bool {
    let trimmed = sentence.trim().trim_end_matches(['.', '!', '?']);
    trimmed.starts_with(['"', '“', '‘']) && trimmed.ends_with(['"', '”', '’'])
}

fn event_title(sentence: &str) -> Option<String> {
    let title = sentence
        .trim()
        .trim_end_matches(['.', '!', '?', '”', '’', '"', '\''])
        .trim();
    if title.is_empty() {
        None
    } else {
        Some(truncate_chars(title, MAX_EVENT_TITLE_CHARS))
    }
}

fn truncate_chars(value: &str, limit: usize) -> String {
    value
        .chars()
        .take(limit)
        .collect::<String>()
        .trim()
        .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn paragraph(text: &str) -> Value {
        if text == "***" {
            return json!({ "type": "horizontalRule" });
        }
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

    fn document(blocks: Vec<Value>) -> Value {
        json!({ "type": "doc", "content": blocks })
    }

    fn prose(blocks: &[&str]) -> Value {
        document(blocks.iter().map(|text| paragraph(text)).collect())
    }

    #[test]
    fn splits_scenes_at_headings_and_dividers() {
        let doc = document(vec![
            paragraph("Mara found the boat."),
            heading("The road"),
            paragraph("The road climbed away from the harbour."),
            paragraph("* * *"),
            paragraph("By evening the wind had turned."),
        ]);
        let proposals = extract_scene_proposals(&doc, "doc", "rev", "The Salt Road");
        assert_eq!(proposals.len(), 3);
        assert_eq!(proposals[0].start_block, 0);
        assert_eq!(proposals[0].end_block, 0);
        assert_eq!(proposals[1].title, "The road");
        assert_eq!(proposals[1].title_basis, ProposalTitleBasis::Heading);
        assert_eq!(proposals[2].start_block, 4);
        assert!(proposals[2].explanation.contains("divider"));
    }

    #[test]
    fn proposes_one_scene_when_there_is_no_marker() {
        let doc = prose(&["Mara found the boat.", "The tide went out."]);
        let proposals = extract_scene_proposals(&doc, "doc", "rev", "The Salt Road");
        assert_eq!(proposals.len(), 1);
        assert_eq!(proposals[0].title, "Mara found the boat");
        assert_eq!(
            proposals[0].title_basis,
            ProposalTitleBasis::OpeningSentence
        );
        assert!(proposals[0].explanation.contains("Whole chapter"));
    }

    #[test]
    fn skips_dialogue_for_the_opening_title() {
        let doc = prose(&["“Where are you going?” she asked.", "The road waited."]);
        let proposals = extract_scene_proposals(&doc, "doc", "rev", "Chapter Two");
        assert_eq!(proposals[0].title, "Chapter Two");
        assert_eq!(proposals[0].title_basis, ProposalTitleBasis::ChapterTitle);
    }

    #[test]
    fn skips_heading_only_sections() {
        let doc = document(vec![
            heading("Empty"),
            heading("Also empty"),
            paragraph("Real prose begins here."),
        ]);
        let proposals = extract_scene_proposals(&doc, "doc", "rev", "Chapter");
        assert_eq!(proposals.len(), 1);
        assert_eq!(proposals[0].start_block, 1);
        assert_eq!(proposals[0].title, "Also empty");
    }

    #[test]
    fn finds_events_with_a_cue_and_change_verb() {
        let doc = prose(&[
            "On the third day, Mara arrived at the harbour.",
            "The weather was cold.",
        ]);
        let proposals = extract_event_proposals(&doc, "doc", "rev");
        assert_eq!(proposals.len(), 1);
        assert_eq!(proposals[0].block_index, 0);
        assert_eq!(
            proposals[0].title,
            "On the third day, Mara arrived at the harbour"
        );
        assert!(proposals[0].explanation.contains("arrived"));
        assert_eq!(
            proposals[0]
                .summary
                .chars()
                .skip(proposals[0].char_start as usize)
                .take((proposals[0].char_end - proposals[0].char_start) as usize)
                .collect::<String>(),
            "On the third day, Mara arrived at the harbour."
        );
    }

    #[test]
    fn rejects_negated_questions_and_unmarked_sentences() {
        let doc = prose(&[
            "On the third day, Mara did not arrive at the harbour.",
            "On the third day, did Mara arrive?",
            "Mara arrived at the harbour.",
            "That night, the lamp burned.",
        ]);
        let proposals = extract_event_proposals(&doc, "doc", "rev");
        assert_eq!(proposals.len(), 1);
        assert!(proposals[0].summary.contains("lamp burned"));
    }

    #[test]
    fn keeps_unicode_offsets_and_excerpts() {
        let text = "At dawn, Élodie arrived with 🧭 and a smile.";
        let doc = prose(&[text]);
        let proposals = extract_event_proposals(&doc, "doc", "rev");
        assert_eq!(proposals.len(), 1);
        let chars: Vec<char> = text.chars().collect();
        let surface: String = chars
            [proposals[0].char_start as usize..proposals[0].char_end as usize]
            .iter()
            .collect();
        assert_eq!(surface, text);
        assert_eq!(
            proposals[0]
                .excerpt
                .chars()
                .skip(proposals[0].excerpt_start as usize)
                .take(surface.chars().count())
                .collect::<String>(),
            text
        );
    }

    #[test]
    fn matches_public_domain_prose() {
        let text = include_str!("../../tests/fixtures/public_domain/pride_and_prejudice.txt");
        let doc = document(
            text.split("\n\n")
                .filter(|passage| !passage.trim().is_empty())
                .skip(1)
                .map(paragraph)
                .collect(),
        );
        let proposals = extract_scene_proposals(&doc, "doc", "rev", "Pride and Prejudice");
        assert_eq!(proposals.len(), 1);
        assert_eq!(
            proposals[0].title,
            "It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife"
        );
        assert!(
            proposals[0]
                .excerpt
                .contains("truth universally acknowledged")
        );
    }
}

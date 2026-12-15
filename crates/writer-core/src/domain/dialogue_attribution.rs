//! Deterministic dialogue attribution suggestions.
//!
//! Quotes and tags are read from raw top-level block text. Offsets are Unicode
//! scalar offsets so the editor can convert them only at the selection edge.
//! This module never edits manuscript text and never guesses alternating speakers.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

use crate::domain::entity_mentions::{
    MentionCandidateMatch, MentionMatchKind, MentionPattern, find_mentions, raw_block_text_at,
};

pub const MAX_QUOTE_CHARS: usize = 500;
const MAX_EXCERPT_CHARS: usize = 500;
const EXCERPT_CONTEXT_CHARS: usize = 120;
const TAG_WINDOW_CHARS: usize = 160;
const TAG_NAME_DISTANCE: usize = 40;
const TAG_CLAUSE_DISTANCE: usize = 80;

const SPEECH_VERBS: &[&str] = &[
    "said",
    "says",
    "asked",
    "asks",
    "replied",
    "answers",
    "answered",
    "whispered",
    "shouted",
    "murmured",
    "called",
    "cried",
    "added",
    "continued",
    "told",
    "muttered",
    "exclaimed",
    "explained",
    "insisted",
    "admitted",
    "agreed",
    "argued",
    "begged",
    "demanded",
    "gasped",
    "laughed",
    "lied",
    "noted",
    "promised",
    "repeated",
    "responded",
    "suggested",
    "warned",
    "wondered",
];

const PRONOUNS: &[&str] = &[
    "he", "she", "they", "him", "her", "them", "i", "we", "you", "it",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum DialogueStatus {
    Unattributed,
    Candidate,
    Ambiguous,
    Confirmed,
    Rejected,
}

impl DialogueStatus {
    pub const ALL: [Self; 5] = [
        Self::Unattributed,
        Self::Candidate,
        Self::Ambiguous,
        Self::Confirmed,
        Self::Rejected,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Unattributed => "unattributed",
            Self::Candidate => "candidate",
            Self::Ambiguous => "ambiguous",
            Self::Confirmed => "confirmed",
            Self::Rejected => "rejected",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        Self::ALL
            .into_iter()
            .find(|status| status.as_str() == value)
    }

    pub fn is_reviewed(self) -> bool {
        matches!(self, Self::Confirmed | Self::Rejected)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum DialogueTagPosition {
    Before,
    After,
    None,
}

impl DialogueTagPosition {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Before => "before",
            Self::After => "after",
            Self::None => "none",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "before" => Some(Self::Before),
            "after" => Some(Self::After),
            "none" => Some(Self::None),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum DialogueBasis {
    ExplicitTag,
    PronounTag,
    NoTag,
    AmbiguousTag,
}

impl DialogueBasis {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::ExplicitTag => "explicit_tag",
            Self::PronounTag => "pronoun_tag",
            Self::NoTag => "no_tag",
            Self::AmbiguousTag => "ambiguous_tag",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "explicit_tag" => Some(Self::ExplicitTag),
            "pronoun_tag" => Some(Self::PronounTag),
            "no_tag" => Some(Self::NoTag),
            "ambiguous_tag" => Some(Self::AmbiguousTag),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DialogueAttributionDraft {
    pub block_index: u32,
    pub quote_char_start: u32,
    pub quote_char_end: u32,
    pub quote_text: String,
    pub excerpt: String,
    pub excerpt_start: u32,
    pub status: DialogueStatus,
    pub speaker_candidates: Vec<MentionCandidateMatch>,
    pub addressee_entity_id: Option<String>,
    pub tag_verb: String,
    pub tag_position: DialogueTagPosition,
    pub basis: DialogueBasis,
    pub explanation: String,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct DialogueExtraction {
    pub drafts: Vec<DialogueAttributionDraft>,
    pub unclosed_quotes: u32,
    pub long_quotes: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct QuoteSpan {
    start: usize,
    end: usize,
}

struct MatchInfo {
    start: usize,
    end: usize,
    surface: String,
    candidates: Vec<MentionCandidateMatch>,
}

struct TagMatch {
    verb: String,
    position: DialogueTagPosition,
    speaker_candidates: Vec<MentionCandidateMatch>,
    speaker_surface: Option<String>,
    addressee_entity_id: Option<String>,
    addressee_surface: Option<String>,
    addressee_ambiguous: bool,
    pronoun: bool,
}

pub fn extract_dialogue_attributions(
    document: &Value,
    patterns: &[MentionPattern],
) -> DialogueExtraction {
    let mut extraction = DialogueExtraction::default();
    let count = document
        .get("content")
        .and_then(Value::as_array)
        .map(Vec::len)
        .unwrap_or(0);
    for index in 0..count {
        let Some(text) = raw_block_text_at(document, index) else {
            continue;
        };
        if text.trim().is_empty() {
            continue;
        }
        let block = extract_block(&text, patterns);
        extraction.unclosed_quotes += block.unclosed_quotes;
        extraction.long_quotes += block.long_quotes;
        for mut draft in block.drafts {
            draft.block_index = u32::try_from(index).unwrap_or(u32::MAX);
            extraction.drafts.push(draft);
        }
    }
    extraction
}

fn extract_block(text: &str, patterns: &[MentionPattern]) -> DialogueExtraction {
    let chars: Vec<char> = text.chars().collect();
    let (quotes, unclosed_quotes, long_quotes) = find_quotes(&chars);
    let mut drafts = Vec::new();
    for quote in quotes {
        let quote_text: String = chars[quote.start..quote.end].iter().collect();
        let (excerpt, excerpt_start) = excerpt_for_quote(&chars, quote.start, quote.end);
        let tag = find_tag(&chars, quote.start, quote.end, patterns);
        let (status, basis, explanation) = classify(&tag);
        let (addressee_entity_id, addressee_surface, addressee_ambiguous) = match &tag {
            Some(tag) => (
                tag.addressee_entity_id.clone(),
                tag.addressee_surface.clone(),
                tag.addressee_ambiguous,
            ),
            None => (None, None, false),
        };
        let mut explanation = explanation;
        if let Some(surface) = addressee_surface {
            explanation.push_str(&format!(" Addressee: “{surface}”."));
        } else if addressee_ambiguous {
            explanation.push_str(" The addressee is ambiguous.");
        }
        drafts.push(DialogueAttributionDraft {
            block_index: 0,
            quote_char_start: u32::try_from(quote.start).unwrap_or(u32::MAX),
            quote_char_end: u32::try_from(quote.end).unwrap_or(u32::MAX),
            quote_text,
            excerpt,
            excerpt_start,
            status,
            speaker_candidates: tag
                .as_ref()
                .map(|tag| tag.speaker_candidates.clone())
                .unwrap_or_default(),
            addressee_entity_id,
            tag_verb: tag.as_ref().map(|tag| tag.verb.clone()).unwrap_or_default(),
            tag_position: tag
                .as_ref()
                .map(|tag| tag.position)
                .unwrap_or(DialogueTagPosition::None),
            basis,
            explanation,
        });
    }
    DialogueExtraction {
        drafts,
        unclosed_quotes,
        long_quotes,
    }
}

fn classify(tag: &Option<TagMatch>) -> (DialogueStatus, DialogueBasis, String) {
    let Some(tag) = tag else {
        return (
            DialogueStatus::Unattributed,
            DialogueBasis::NoTag,
            "No explicit speech tag in this block; alternating speakers are not inferred."
                .to_string(),
        );
    };
    if tag.speaker_candidates.len() > 1 {
        return (
            DialogueStatus::Ambiguous,
            DialogueBasis::AmbiguousTag,
            format!(
                "The {} speech tag “{}” matches {} character candidates.",
                tag.position.as_str(),
                tag.verb,
                tag.speaker_candidates.len()
            ),
        );
    }
    if let Some(surface) = &tag.speaker_surface {
        return (
            DialogueStatus::Candidate,
            DialogueBasis::ExplicitTag,
            format!(
                "The {} speech tag “{}” names “{}”.",
                tag.position.as_str(),
                tag.verb,
                surface
            ),
        );
    }
    if tag.pronoun {
        return (
            DialogueStatus::Unattributed,
            DialogueBasis::PronounTag,
            format!(
                "The {} tag “{}” uses a pronoun; the speaker is not resolved.",
                tag.position.as_str(),
                tag.verb
            ),
        );
    }
    (
        DialogueStatus::Unattributed,
        DialogueBasis::ExplicitTag,
        format!(
            "The {} speech tag “{}” has no matching active character.",
            tag.position.as_str(),
            tag.verb
        ),
    )
}

fn find_quotes(chars: &[char]) -> (Vec<QuoteSpan>, u32, u32) {
    let mut quotes = Vec::new();
    let mut unclosed = 0u32;
    let mut long = 0u32;
    let mut index = 0usize;
    while index < chars.len() {
        let character = chars[index];
        let close = match character {
            '"' => '"',
            '“' => '”',
            '‘' => '’',
            _ => {
                index += 1;
                continue;
            }
        };
        if character == '‘'
            && index > 0
            && (chars[index - 1].is_alphanumeric() || chars[index - 1] == '\'')
        {
            index += 1;
            continue;
        }
        let mut cursor = index + 1;
        let mut closing = None;
        while cursor < chars.len() {
            if chars[cursor] == close {
                if character == '‘'
                    && cursor + 1 < chars.len()
                    && chars[cursor + 1].is_alphanumeric()
                {
                    cursor += 1;
                    continue;
                }
                closing = Some(cursor);
                break;
            }
            cursor += 1;
        }
        let Some(closing) = closing else {
            unclosed += 1;
            break;
        };
        let end = closing + 1;
        let quote_length = end - index;
        if quote_length > MAX_QUOTE_CHARS {
            long += 1;
            index = end;
            continue;
        }
        let has_letter = chars[index + 1..closing]
            .iter()
            .any(|character| character.is_alphabetic());
        if has_letter {
            quotes.push(QuoteSpan { start: index, end });
        }
        index = end;
    }
    (quotes, unclosed, long)
}

fn excerpt_for_quote(chars: &[char], start: usize, end: usize) -> (String, u32) {
    let length = end - start;
    if length > 480 {
        return (
            chars[start..end].iter().collect(),
            u32::try_from(0).unwrap_or(0),
        );
    }
    let budget = MAX_EXCERPT_CHARS.saturating_sub(length + 2);
    let context = (budget / 2).min(EXCERPT_CONTEXT_CHARS);
    let mut context_start = start.saturating_sub(context);
    let mut context_end = (end + context).min(chars.len());
    while context_start < start && chars[context_start].is_whitespace() {
        context_start += 1;
    }
    while context_end > end && chars[context_end - 1].is_whitespace() {
        context_end -= 1;
    }
    let prefix = if context_start > 0 { "…" } else { "" };
    let suffix = if context_end < chars.len() { "…" } else { "" };
    let text = format!(
        "{prefix}{}{suffix}",
        chars[context_start..context_end].iter().collect::<String>()
    );
    let excerpt_start =
        u32::try_from(prefix.chars().count() + (start - context_start)).unwrap_or(u32::MAX);
    (text, excerpt_start)
}

fn find_tag(
    chars: &[char],
    quote_start: usize,
    quote_end: usize,
    patterns: &[MentionPattern],
) -> Option<TagMatch> {
    if patterns.is_empty() {
        return find_tag_without_patterns(chars, quote_start, quote_end);
    }
    let before_start = quote_start.saturating_sub(TAG_WINDOW_CHARS);
    let before_verb = find_before_verb(chars, before_start, quote_start);
    let after_window_end = (quote_end + TAG_WINDOW_CHARS).min(chars.len());
    let after_verb = find_after_verb(chars, quote_end, after_window_end);
    let chosen = match (before_verb, after_verb) {
        (Some((verb, start, end)), Some((after, after_start, after_verb_end))) => {
            let before_gap = quote_start.saturating_sub(end);
            let after_gap = after_start.saturating_sub(quote_end);
            if before_gap <= after_gap {
                Some((
                    verb,
                    start,
                    end,
                    DialogueTagPosition::Before,
                    before_start,
                    quote_start,
                ))
            } else {
                Some((
                    after,
                    after_start,
                    after_verb_end,
                    DialogueTagPosition::After,
                    quote_end,
                    after_window_end.max(after_verb_end),
                ))
            }
        }
        (Some((verb, start, end)), None) => Some((
            verb,
            start,
            end,
            DialogueTagPosition::Before,
            before_start,
            quote_start,
        )),
        (None, Some((verb, start, end))) => Some((
            verb,
            start,
            end,
            DialogueTagPosition::After,
            quote_end,
            after_window_end.max(end),
        )),
        (None, None) => None,
    };
    chosen.map(
        |(verb, verb_start, verb_end, position, search_start, search_end)| {
            build_tag(
                chars,
                verb,
                verb_start,
                verb_end,
                position,
                (search_start, search_end.max(verb_end)),
                patterns,
            )
        },
    )
}

fn find_tag_without_patterns(
    chars: &[char],
    quote_start: usize,
    quote_end: usize,
) -> Option<TagMatch> {
    let before_start = quote_start.saturating_sub(TAG_WINDOW_CHARS);
    let after_end = (quote_end + TAG_WINDOW_CHARS).min(chars.len());
    let before_verb = find_before_verb(chars, before_start, quote_start);
    let after_verb = find_after_verb(chars, quote_end, after_end);
    let (verb, verb_start, verb_end, position, _, _) = match (before_verb, after_verb) {
        (Some((verb, start, end)), Some((after, after_start, after_end))) => {
            if quote_start.saturating_sub(end) <= after_start.saturating_sub(quote_end) {
                (
                    verb,
                    start,
                    end,
                    DialogueTagPosition::Before,
                    before_start,
                    quote_start,
                )
            } else {
                (
                    after,
                    after_start,
                    after_end,
                    DialogueTagPosition::After,
                    quote_end,
                    after_end,
                )
            }
        }
        (Some((verb, start, end)), None) => (
            verb,
            start,
            end,
            DialogueTagPosition::Before,
            before_start,
            quote_start,
        ),
        (None, Some((verb, start, end))) => (
            verb,
            start,
            end,
            DialogueTagPosition::After,
            quote_end,
            after_end,
        ),
        (None, None) => return None,
    };
    let pronoun = has_pronoun_near(chars, verb_start, verb_end);
    Some(TagMatch {
        verb,
        position,
        speaker_candidates: Vec::new(),
        speaker_surface: None,
        addressee_entity_id: None,
        addressee_surface: None,
        addressee_ambiguous: false,
        pronoun,
    })
}

fn find_before_verb(chars: &[char], start: usize, end: usize) -> Option<(String, usize, usize)> {
    let words = word_ranges(chars, start, end);
    for (word, word_start, word_end) in words.into_iter().rev() {
        if !SPEECH_VERBS.contains(&word.as_str()) {
            continue;
        }
        let gap = &chars[word_end..end];
        if gap.len() <= TAG_CLAUSE_DISTANCE && !contains_sentence_boundary(gap) {
            return Some((word, word_start, word_end));
        }
    }
    None
}

fn find_after_verb(chars: &[char], start: usize, end: usize) -> Option<(String, usize, usize)> {
    let words = word_ranges(chars, start, end);
    for (word, word_start, word_end) in words {
        if !SPEECH_VERBS.contains(&word.as_str()) {
            continue;
        }
        let gap = &chars[start..word_start];
        if gap.len() <= TAG_CLAUSE_DISTANCE && !contains_sentence_boundary(gap) {
            return Some((word, word_start, word_end));
        }
    }
    None
}

fn build_tag(
    chars: &[char],
    verb: String,
    verb_start: usize,
    verb_end: usize,
    position: DialogueTagPosition,
    (search_start, search_end): (usize, usize),
    patterns: &[MentionPattern],
) -> TagMatch {
    let window: String = chars[search_start..search_end].iter().collect();
    let matches = find_mentions(&window, patterns)
        .into_iter()
        .map(|matched| MatchInfo {
            start: search_start + matched.char_start as usize,
            end: search_start + matched.char_end as usize,
            surface: matched.surface,
            candidates: matched.candidates,
        })
        .collect::<Vec<_>>();

    let (addressee_range, addressee_candidates) =
        find_addressee(chars, &verb, verb_start, verb_end, search_end, &matches);

    let before_side = matches
        .iter()
        .filter(|entry| {
            entry.end <= verb_start
                && verb_start - entry.end <= TAG_NAME_DISTANCE
                && !inside_range(entry, addressee_range)
        })
        .collect::<Vec<_>>();
    let after_side = matches
        .iter()
        .filter(|entry| {
            entry.start >= verb_end
                && entry.start - verb_end <= TAG_NAME_DISTANCE
                && !inside_range(entry, addressee_range)
        })
        .collect::<Vec<_>>();

    let speaker_matches: Vec<&MatchInfo> = if verb == "told" {
        before_side
    } else if position == DialogueTagPosition::Before {
        if before_side.is_empty() {
            after_side
        } else {
            before_side
        }
    } else if after_side.is_empty() {
        before_side
    } else {
        after_side
    };

    let mut speaker_candidates = merge_candidates(&speaker_matches);
    speaker_candidates.sort_by(|left, right| left.entity_id.cmp(&right.entity_id));
    let speaker_surface = if speaker_matches.len() == 1 {
        Some(speaker_matches[0].surface.clone())
    } else {
        None
    };

    let (addressee_entity_id, addressee_surface, addressee_ambiguous) =
        match addressee_candidates.first() {
            Some(entry) if entry.candidates.len() == 1 => (
                Some(entry.candidates[0].entity_id.clone()),
                Some(entry.surface.clone()),
                false,
            ),
            Some(_) => (None, None, true),
            None => (None, None, false),
        };

    let pronoun = speaker_candidates.is_empty() && has_pronoun_near(chars, verb_start, verb_end);
    TagMatch {
        verb,
        position,
        speaker_candidates,
        speaker_surface,
        addressee_entity_id,
        addressee_surface,
        addressee_ambiguous,
        pronoun,
    }
}

fn find_addressee<'a>(
    chars: &[char],
    verb: &str,
    _verb_start: usize,
    verb_end: usize,
    search_end: usize,
    matches: &'a [MatchInfo],
) -> (Option<(usize, usize)>, Vec<&'a MatchInfo>) {
    let mut range = None;
    if verb == "told" {
        range = Some((verb_end, search_end));
    } else {
        let words = word_ranges(chars, verb_end, search_end);
        if let Some((_, _, to_end)) = words.into_iter().find(|(word, _, _)| word == "to") {
            range = Some((to_end, (to_end + TAG_NAME_DISTANCE).min(search_end)));
        }
    }
    let Some((range_start, range_end)) = range else {
        return (None, Vec::new());
    };
    let candidates = matches
        .iter()
        .filter(|entry| entry.start >= range_start && entry.start <= range_end)
        .collect::<Vec<_>>();
    (Some((range_start, range_end)), candidates)
}

fn inside_range(entry: &MatchInfo, range: Option<(usize, usize)>) -> bool {
    range.is_some_and(|(start, end)| entry.start >= start && entry.end <= end)
}

fn merge_candidates(matches: &[&MatchInfo]) -> Vec<MentionCandidateMatch> {
    let mut by_entity: HashMap<String, MentionMatchKind> = HashMap::new();
    for entry in matches {
        for candidate in &entry.candidates {
            match by_entity.get(&candidate.entity_id) {
                Some(MentionMatchKind::Name) => {}
                Some(MentionMatchKind::Alias) if candidate.match_kind == MentionMatchKind::Name => {
                    by_entity.insert(candidate.entity_id.clone(), MentionMatchKind::Name);
                }
                None => {
                    by_entity.insert(candidate.entity_id.clone(), candidate.match_kind);
                }
                _ => {}
            }
        }
    }
    by_entity
        .into_iter()
        .map(|(entity_id, match_kind)| MentionCandidateMatch {
            entity_id,
            match_kind,
        })
        .collect()
}

fn has_pronoun_near(chars: &[char], verb_start: usize, verb_end: usize) -> bool {
    let start = verb_start.saturating_sub(TAG_NAME_DISTANCE);
    let end = (verb_end + TAG_NAME_DISTANCE).min(chars.len());
    word_ranges(chars, start, end)
        .into_iter()
        .any(|(word, _, _)| PRONOUNS.contains(&word.as_str()))
}

fn word_ranges(chars: &[char], start: usize, end: usize) -> Vec<(String, usize, usize)> {
    let mut words = Vec::new();
    let mut index = start;
    while index < end {
        while index < end && !chars[index].is_alphanumeric() {
            index += 1;
        }
        let word_start = index;
        while index < end && (chars[index].is_alphanumeric() || chars[index] == '\'') {
            index += 1;
        }
        if index > word_start {
            let word = chars[word_start..index]
                .iter()
                .collect::<String>()
                .to_lowercase();
            words.push((word, word_start, index));
        }
    }
    words
}

fn contains_sentence_boundary(chars: &[char]) -> bool {
    const TITLE_ABBREVIATIONS: &[&str] = &[
        "mr", "mrs", "ms", "dr", "prof", "sr", "jr", "st", "mt", "capt", "col", "gen", "lt", "rev",
        "hon", "mme", "mlle", "vs", "etc",
    ];
    for (index, character) in chars.iter().enumerate() {
        match character {
            '!' | '?' | '…' => return true,
            '.' => {
                let mut word_start = index;
                while word_start > 0
                    && (chars[word_start - 1].is_alphanumeric() || chars[word_start - 1] == '\'')
                {
                    word_start -= 1;
                }
                let word = chars[word_start..index]
                    .iter()
                    .collect::<String>()
                    .to_lowercase();
                if !TITLE_ABBREVIATIONS.contains(&word.as_str()) {
                    return true;
                }
            }
            _ => {}
        }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn paragraph(text: &str) -> Value {
        json!({
            "type": "paragraph",
            "content": [{ "type": "text", "text": text }]
        })
    }

    fn characters() -> Vec<MentionPattern> {
        vec![
            MentionPattern::new("mara", "Mara", MentionMatchKind::Name).expect("pattern"),
            MentionPattern::new("elin", "Elin", MentionMatchKind::Name).expect("pattern"),
            MentionPattern::new("elin", "the keeper", MentionMatchKind::Alias).expect("pattern"),
            MentionPattern::new("mr-bennet", "Mr. Bennet", MentionMatchKind::Name)
                .expect("pattern"),
            MentionPattern::new("mrs-bennet", "Mrs. Bennet", MentionMatchKind::Name)
                .expect("pattern"),
        ]
    }

    fn extract(text: &str) -> DialogueExtraction {
        extract_dialogue_attributions(
            &json!({ "type": "doc", "content": [paragraph(text)] }),
            &characters(),
        )
    }

    #[test]
    fn finds_straight_and_curly_quotes() {
        let extraction = extract("“Hello,” said Mara. \"Goodbye,\" Elin replied.");
        assert_eq!(extraction.drafts.len(), 2);
        assert_eq!(extraction.drafts[0].quote_text, "“Hello,”");
        assert_eq!(extraction.drafts[1].quote_text, "\"Goodbye,\"");
    }

    #[test]
    fn keeps_curly_apostrophes_inside_single_quotes() {
        let extraction = extract("‘I don’t know,’ said Mara.");
        assert_eq!(extraction.drafts.len(), 1);
        assert_eq!(extraction.drafts[0].quote_text, "‘I don’t know,’");
    }

    #[test]
    fn attributes_a_tag_before_the_quote() {
        let extraction = extract("Mara said, “Wait.”");
        let draft = &extraction.drafts[0];
        assert_eq!(draft.status, DialogueStatus::Candidate);
        assert_eq!(draft.basis, DialogueBasis::ExplicitTag);
        assert_eq!(draft.tag_position, DialogueTagPosition::Before);
        assert_eq!(draft.tag_verb, "said");
        assert_eq!(draft.speaker_candidates[0].entity_id, "mara");
        assert!(draft.explanation.contains("Mara"));
    }

    #[test]
    fn attributes_a_tag_after_the_quote_and_alias() {
        let extraction = extract("“Wait.” the keeper replied.");
        let draft = &extraction.drafts[0];
        assert_eq!(draft.status, DialogueStatus::Candidate);
        assert_eq!(draft.speaker_candidates[0].entity_id, "elin");
        assert_eq!(
            draft.speaker_candidates[0].match_kind,
            MentionMatchKind::Alias
        );
        assert_eq!(draft.tag_position, DialogueTagPosition::After);
    }

    #[test]
    fn preserves_shared_name_ambiguity() {
        let patterns = vec![
            MentionPattern::new("mara-one", "Mara", MentionMatchKind::Name).expect("pattern"),
            MentionPattern::new("mara-two", "Mara", MentionMatchKind::Alias).expect("pattern"),
        ];
        let extraction = extract_dialogue_attributions(
            &json!({ "type": "doc", "content": [paragraph("Mara said, “Wait.”")] }),
            &patterns,
        );
        assert_eq!(extraction.drafts[0].status, DialogueStatus::Ambiguous);
        assert_eq!(extraction.drafts[0].basis, DialogueBasis::AmbiguousTag);
        assert_eq!(extraction.drafts[0].speaker_candidates.len(), 2);
    }

    #[test]
    fn keeps_pronoun_and_missing_tags_unattributed() {
        let pronoun = extract("She said, “Wait.”");
        assert_eq!(pronoun.drafts[0].status, DialogueStatus::Unattributed);
        assert_eq!(pronoun.drafts[0].basis, DialogueBasis::PronounTag);
        let missing = extract("“Wait.” “Come back.”");
        assert_eq!(missing.drafts[0].status, DialogueStatus::Unattributed);
        assert_eq!(missing.drafts[0].basis, DialogueBasis::NoTag);
        assert!(missing.drafts[0].explanation.contains("not inferred"));
    }

    #[test]
    fn keeps_title_abbreviations_inside_a_tag_clause() {
        let extraction = extract(
            "The sea had other plans. Mrs. Bennet said to Mr. Bennet, “Netherfield is let.”",
        );
        let draft = &extraction.drafts[0];
        assert_eq!(draft.status, DialogueStatus::Candidate);
        assert_eq!(draft.speaker_candidates[0].entity_id, "mrs-bennet");
        assert_eq!(draft.addressee_entity_id.as_deref(), Some("mr-bennet"));
    }

    #[test]
    fn finds_an_explicit_addressee() {
        let extraction = extract("Mara said to Elin, “Wait.”");
        let draft = &extraction.drafts[0];
        assert_eq!(draft.status, DialogueStatus::Candidate);
        assert_eq!(draft.speaker_candidates[0].entity_id, "mara");
        assert_eq!(draft.addressee_entity_id.as_deref(), Some("elin"));
        assert!(draft.explanation.contains("Addressee"));
    }

    #[test]
    fn finds_an_addressee_for_told() {
        let extraction = extract("“Wait.” Mara told Elin.");
        let draft = &extraction.drafts[0];
        assert_eq!(draft.speaker_candidates[0].entity_id, "mara");
        assert_eq!(draft.addressee_entity_id.as_deref(), Some("elin"));
    }

    #[test]
    fn skips_unclosed_and_long_quotes() {
        let unclosed = extract("“Wait for me.");
        assert_eq!(unclosed.drafts.len(), 0);
        assert_eq!(unclosed.unclosed_quotes, 1);
        let long_text = format!("“{}”", "a".repeat(MAX_QUOTE_CHARS));
        let long = extract(&long_text);
        assert_eq!(long.drafts.len(), 0);
        assert_eq!(long.long_quotes, 1);
    }

    #[test]
    fn preserves_unicode_scalar_offsets_and_excerpts() {
        let text = "🌊 The fog rose. “Café?” Mara asked.";
        let extraction = extract(text);
        let draft = &extraction.drafts[0];
        let chars: Vec<char> = text.chars().collect();
        let quote: String = chars[draft.quote_char_start as usize..draft.quote_char_end as usize]
            .iter()
            .collect();
        assert_eq!(quote, "“Café?”");
        assert_eq!(
            draft
                .excerpt
                .chars()
                .skip(draft.excerpt_start as usize)
                .take(quote.chars().count())
                .collect::<String>(),
            quote
        );
    }

    #[test]
    fn matches_public_domain_dialogue() {
        let text = include_str!("../../tests/fixtures/public_domain/pride_and_prejudice.txt");
        let patterns = vec![
            MentionPattern::new("mr-bennet", "Mr. Bennet", MentionMatchKind::Name)
                .expect("pattern"),
            MentionPattern::new("mrs-bennet", "Mrs. Bennet", MentionMatchKind::Name)
                .expect("pattern"),
        ];
        let doc = json!({
            "type": "doc",
            "content": text
                .split("\n\n")
                .filter(|passage| !passage.trim().is_empty())
                .map(paragraph)
                .collect::<Vec<_>>()
        });
        let extraction = extract_dialogue_attributions(&doc, &patterns);
        assert!(!extraction.drafts.is_empty());
        assert!(
            extraction
                .drafts
                .iter()
                .any(|draft| draft.status == DialogueStatus::Candidate)
        );
    }
}

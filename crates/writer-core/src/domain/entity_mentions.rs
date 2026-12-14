//! Deterministic entity mention matching.
//!
//! This module works on raw top-level block text. Offsets are Unicode scalar
//! offsets so the editor can convert them to UTF-16 only at the selection edge.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

use crate::domain::document_formats::node_text;
use crate::domain::error::{CoreError, CoreResult};

pub const MAX_SURFACE_CHARS: usize = 200;
pub const MAX_NORMALIZED_SURFACE_CHARS: usize = 800;
pub const MAX_EXCERPT_CHARS: usize = 500;
const EXCERPT_CONTEXT_CHARS: usize = 120;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum MentionStatus {
    Unresolved,
    Candidate,
    Ambiguous,
    Confirmed,
    Rejected,
}

impl MentionStatus {
    pub const ALL: [Self; 5] = [
        Self::Unresolved,
        Self::Candidate,
        Self::Ambiguous,
        Self::Confirmed,
        Self::Rejected,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Unresolved => "unresolved",
            Self::Candidate => "candidate",
            Self::Ambiguous => "ambiguous",
            Self::Confirmed => "confirmed",
            Self::Rejected => "rejected",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|status| status.as_str() == value)
            .ok_or_else(|| CoreError::Validation("Choose a valid mention status.".to_string()))
    }

    pub fn is_reviewed(self) -> bool {
        matches!(self, Self::Confirmed | Self::Rejected)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum MentionMatchKind {
    Name,
    Alias,
}

impl MentionMatchKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Name => "name",
            Self::Alias => "alias",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "name" => Ok(Self::Name),
            "alias" => Ok(Self::Alias),
            _ => Err(CoreError::Validation(
                "Choose a valid mention match kind.".to_string(),
            )),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MentionPattern {
    pub entity_id: String,
    pub normalized_text: String,
    pub match_kind: MentionMatchKind,
}

impl MentionPattern {
    pub fn new(
        entity_id: impl Into<String>,
        text: &str,
        match_kind: MentionMatchKind,
    ) -> CoreResult<Self> {
        let normalized = NormalizedText::new(text);
        let body = normalized.text.trim();
        if body.is_empty() {
            return Err(CoreError::Validation(
                "Mention patterns must contain a name.".to_string(),
            ));
        }
        if body.chars().count() > MAX_NORMALIZED_SURFACE_CHARS {
            return Err(CoreError::Validation(
                "Mention patterns are too long.".to_string(),
            ));
        }
        Ok(Self {
            entity_id: entity_id.into(),
            normalized_text: body.to_string(),
            match_kind,
        })
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MentionCandidateMatch {
    pub entity_id: String,
    pub match_kind: MentionMatchKind,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MentionMatch {
    pub candidates: Vec<MentionCandidateMatch>,
    pub char_start: u32,
    pub char_end: u32,
    pub surface: String,
    pub normalized_surface: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MentionExcerpt {
    pub text: String,
    pub surface_start: u32,
}

pub fn raw_block_text_at(document: &Value, index: usize) -> Option<String> {
    document
        .get("content")
        .and_then(Value::as_array)
        .and_then(|children| children.get(index))
        .map(node_text)
}

struct NormalizedText {
    text: String,
    char_map: Vec<usize>,
    original_len: usize,
}

impl NormalizedText {
    fn new(value: &str) -> Self {
        let chars: Vec<char> = value.chars().collect();
        let mut text = String::new();
        let mut char_map = Vec::new();
        let mut last_was_space = false;
        for (index, character) in chars.iter().enumerate() {
            if character.is_whitespace() {
                if !text.is_empty() && !last_was_space {
                    text.push(' ');
                    char_map.push(index);
                    last_was_space = true;
                }
                continue;
            }
            for lower in character.to_lowercase() {
                text.push(lower);
                char_map.push(index);
            }
            last_was_space = false;
        }
        char_map.push(chars.len());
        Self {
            text,
            char_map,
            original_len: chars.len(),
        }
    }
}

/// Find all longest, boundary-safe name and alias matches. A shared surface
/// keeps one candidate per entity; a name wins if the same entity also has an
/// alias with the same normalized text.
pub fn find_mentions(text: &str, patterns: &[MentionPattern]) -> Vec<MentionMatch> {
    if patterns.is_empty() {
        return Vec::new();
    }
    let normalized = NormalizedText::new(text);
    let normalized_chars: Vec<char> = normalized.text.chars().collect();
    let original_chars: Vec<char> = text.chars().collect();
    let mut by_first: HashMap<char, Vec<&MentionPattern>> = HashMap::new();
    for pattern in patterns {
        let Some(first) = pattern.normalized_text.chars().next() else {
            continue;
        };
        by_first.entry(first).or_default().push(pattern);
    }
    for candidates in by_first.values_mut() {
        candidates.sort_by(|left, right| {
            right
                .normalized_text
                .chars()
                .count()
                .cmp(&left.normalized_text.chars().count())
                .then_with(|| left.entity_id.cmp(&right.entity_id))
        });
    }

    let mut matches = Vec::new();
    let mut index = 0;
    while index < normalized_chars.len() {
        let Some(candidates) = by_first.get(&normalized_chars[index]) else {
            index += 1;
            continue;
        };
        let mut matched_length = None;
        for pattern in candidates {
            let length = pattern.normalized_text.chars().count();
            if index + length > normalized_chars.len() {
                continue;
            }
            if normalized_chars[index..index + length]
                .iter()
                .collect::<String>()
                != pattern.normalized_text
            {
                continue;
            }
            if !is_whole_source_range(&normalized, index, length) {
                continue;
            }
            let start = normalized.char_map[index];
            let end = normalized.char_map[index + length - 1] + 1;
            if !boundary_is_safe(&original_chars, start, end) {
                continue;
            }
            matched_length = Some(length);
            break;
        }

        let Some(length) = matched_length else {
            index += 1;
            continue;
        };
        let normalized_surface = normalized_chars[index..index + length]
            .iter()
            .collect::<String>();
        let mut by_entity: HashMap<String, MentionMatchKind> = HashMap::new();
        for pattern in candidates {
            if pattern.normalized_text.chars().count() != length
                || normalized_chars[index..index + length]
                    .iter()
                    .collect::<String>()
                    != pattern.normalized_text
            {
                continue;
            }
            if !is_whole_source_range(&normalized, index, length) {
                continue;
            }
            let start = normalized.char_map[index];
            let end = normalized.char_map[index + length - 1] + 1;
            if !boundary_is_safe(&original_chars, start, end) {
                continue;
            }
            match by_entity.get(&pattern.entity_id) {
                Some(MentionMatchKind::Name) => {}
                Some(MentionMatchKind::Alias) if pattern.match_kind == MentionMatchKind::Name => {
                    by_entity.insert(pattern.entity_id.clone(), MentionMatchKind::Name);
                }
                None => {
                    by_entity.insert(pattern.entity_id.clone(), pattern.match_kind);
                }
                _ => {}
            }
        }

        let start = normalized.char_map[index];
        let end = normalized.char_map[index + length - 1] + 1;
        let surface: String = original_chars[start..end].iter().collect();
        if !surface.trim().is_empty()
            && surface.chars().count() <= MAX_SURFACE_CHARS
            && normalized_surface.chars().count() <= MAX_NORMALIZED_SURFACE_CHARS
        {
            let mut candidates: Vec<MentionCandidateMatch> = by_entity
                .into_iter()
                .map(|(entity_id, match_kind)| MentionCandidateMatch {
                    entity_id,
                    match_kind,
                })
                .collect();
            candidates.sort_by(|left, right| left.entity_id.cmp(&right.entity_id));
            if !candidates.is_empty() {
                matches.push(MentionMatch {
                    candidates,
                    char_start: u32::try_from(start).unwrap_or(u32::MAX),
                    char_end: u32::try_from(end).unwrap_or(u32::MAX),
                    surface,
                    normalized_surface,
                });
            }
        }
        index += length;
    }
    matches
}

fn is_whole_source_range(normalized: &NormalizedText, start: usize, length: usize) -> bool {
    let end = start + length;
    if start > 0 && normalized.char_map[start] == normalized.char_map[start - 1] {
        return false;
    }
    if end < normalized.text.chars().count()
        && normalized.char_map[end] == normalized.char_map[end - 1]
    {
        return false;
    }
    if normalized.char_map[start] >= normalized.original_len {
        return false;
    }
    true
}

fn boundary_is_safe(chars: &[char], start: usize, end: usize) -> bool {
    if start > 0 && chars[start - 1].is_alphanumeric() {
        return false;
    }
    if end < chars.len() && chars[end].is_alphanumeric() {
        return false;
    }
    true
}

pub fn excerpt_for_mention(
    block: &str,
    char_start: u32,
    char_end: u32,
) -> CoreResult<MentionExcerpt> {
    let chars: Vec<char> = block.chars().collect();
    let start = char_start as usize;
    let end = char_end as usize;
    if start >= end || end > chars.len() {
        return Err(CoreError::Validation(
            "The mention range is outside the block.".to_string(),
        ));
    }
    let surface: String = chars[start..end].iter().collect();
    if surface.chars().count() > MAX_SURFACE_CHARS {
        return Err(CoreError::Validation(
            "The mention surface is too long.".to_string(),
        ));
    }
    let mut context_start = start.saturating_sub(EXCERPT_CONTEXT_CHARS);
    let mut context_end = (end + EXCERPT_CONTEXT_CHARS).min(chars.len());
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
    if text.chars().count() > MAX_EXCERPT_CHARS {
        return Err(CoreError::Validation(
            "The mention excerpt is too long.".to_string(),
        ));
    }
    let surface_start =
        u32::try_from(prefix.chars().count() + (start - context_start)).unwrap_or(u32::MAX);
    Ok(MentionExcerpt {
        text,
        surface_start,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pattern(entity: &str, text: &str, kind: MentionMatchKind) -> MentionPattern {
        MentionPattern::new(entity, text, kind).expect("pattern")
    }

    fn surfaces(matches: &[MentionMatch]) -> Vec<&str> {
        matches.iter().map(|entry| entry.surface.as_str()).collect()
    }

    #[test]
    fn matches_names_and_aliases_case_insensitively() {
        let patterns = vec![
            pattern("mara", "Mara", MentionMatchKind::Name),
            pattern("boat", "the boat", MentionMatchKind::Alias),
        ];
        let matches = find_mentions("MARA found THE BOAT.", &patterns);
        assert_eq!(surfaces(&matches), vec!["MARA", "THE BOAT"]);
        assert_eq!(matches[1].candidates[0].match_kind, MentionMatchKind::Alias);
    }

    #[test]
    fn shares_a_surface_between_name_and_alias_candidates() {
        let patterns = vec![
            pattern("first", "Mara", MentionMatchKind::Name),
            pattern("second", "mara", MentionMatchKind::Alias),
        ];
        let matches = find_mentions("Mara", &patterns);
        assert_eq!(matches.len(), 1);
        assert_eq!(matches[0].candidates.len(), 2);
        assert_eq!(matches[0].candidates[0].entity_id, "first");
        assert_eq!(matches[0].candidates[0].match_kind, MentionMatchKind::Name);
        assert_eq!(matches[0].candidates[1].match_kind, MentionMatchKind::Alias);
    }

    #[test]
    fn prefers_a_name_when_one_entity_has_both() {
        let patterns = vec![
            pattern("mara", "Mara", MentionMatchKind::Alias),
            pattern("mara", "Mara", MentionMatchKind::Name),
        ];
        let matches = find_mentions("Mara", &patterns);
        assert_eq!(matches[0].candidates.len(), 1);
        assert_eq!(matches[0].candidates[0].match_kind, MentionMatchKind::Name);
    }

    #[test]
    fn longest_valid_match_wins() {
        let patterns = vec![
            pattern("short", "New", MentionMatchKind::Name),
            pattern("long", "New York", MentionMatchKind::Name),
        ];
        assert_eq!(
            surfaces(&find_mentions("New York", &patterns)),
            vec!["New York"]
        );
        assert_eq!(
            surfaces(&find_mentions("New Yorker", &patterns)),
            vec!["New"]
        );
    }

    #[test]
    fn rejects_inside_word_boundaries() {
        let patterns = vec![pattern("mara", "Mara", MentionMatchKind::Name)];
        assert!(find_mentions("Marathon", &patterns).is_empty());
        assert_eq!(
            surfaces(&find_mentions("Mara's boat", &patterns)),
            vec!["Mara"]
        );
    }

    #[test]
    fn handles_unicode_expansion_without_partial_matches() {
        let patterns = vec![pattern("istanbul", "İ", MentionMatchKind::Name)];
        let matches = find_mentions("İ.", &patterns);
        assert_eq!(surfaces(&matches), vec!["İ"]);
        assert_eq!(matches[0].char_end, 1);
        assert!(find_mentions("İstanbul", &patterns).is_empty());
    }

    #[test]
    fn preserves_scalar_offsets_before_emoji_and_accents() {
        let patterns = vec![pattern("mara", "Mara", MentionMatchKind::Name)];
        let matches = find_mentions("🌊 café Mara", &patterns);
        assert_eq!(matches[0].char_start, 7);
        assert_eq!(matches[0].char_end, 11);
    }

    #[test]
    fn collapses_whitespace_and_keeps_original_surface() {
        let patterns = vec![pattern("boat", "the   boat", MentionMatchKind::Name)];
        let matches = find_mentions("the \n boat", &patterns);
        assert_eq!(matches[0].surface, "the \n boat");
        assert_eq!(matches[0].normalized_surface, "the boat");
    }

    #[test]
    fn excerpt_keeps_internal_spacing_and_moves_the_start() {
        let block = "a".repeat(130) + "  Mara  " + &"b".repeat(130);
        let excerpt = excerpt_for_mention(&block, 132, 136).expect("excerpt");
        assert!(excerpt.text.starts_with('…'));
        assert!(excerpt.text.contains("  Mara  "));
        assert_eq!(
            excerpt.text.chars().nth(excerpt.surface_start as usize),
            Some('M')
        );
    }

    #[test]
    fn excerpt_rejects_an_outside_range() {
        assert!(excerpt_for_mention("short", 0, 99).is_err());
    }

    #[test]
    fn matches_names_and_aliases_in_public_domain_prose() {
        let passages = include_str!("../../tests/fixtures/public_domain/pride_and_prejudice.txt");
        let patterns = vec![
            pattern("mr-bennet", "Mr. Bennet", MentionMatchKind::Name),
            pattern("mrs-bennet", "his lady", MentionMatchKind::Alias),
            pattern("netherfield", "Netherfield Park", MentionMatchKind::Name),
        ];
        let matches = passages
            .split("\n\n")
            .flat_map(|passage| find_mentions(passage, &patterns))
            .collect::<Vec<_>>();

        assert_eq!(
            surfaces(&matches),
            vec!["Mr. Bennet", "his lady", "Netherfield Park", "Mr. Bennet"]
        );
        assert_eq!(matches[0].candidates[0].entity_id, "mr-bennet");
        assert_eq!(matches[1].candidates[0].match_kind, MentionMatchKind::Alias);
        assert_eq!(matches[2].candidates[0].entity_id, "netherfield");
    }
}

//! Deterministic literal search over raw top-level manuscript blocks.
//!
//! Offsets are Unicode scalar offsets against raw block text, matching the
//! editor and the narrative anchor rules.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

use crate::domain::document_formats::node_text;
use crate::domain::error::{CoreError, CoreResult};

pub const MAX_SEARCH_QUERY_CHARS: usize = 200;
pub const MAX_SEARCH_TERMS: usize = 12;
pub const MAX_SEARCH_EXCERPT_CHARS: usize = 500;
const EXCERPT_CONTEXT_CHARS: usize = 90;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum SearchRevisionScope {
    #[default]
    Current,
    Historical,
    All,
}

impl SearchRevisionScope {
    pub const ALL: [Self; 3] = [Self::Current, Self::Historical, Self::All];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Current => "current",
            Self::Historical => "historical",
            Self::All => "all",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum SearchLinkedRecord {
    Mention,
    Scene,
    Event,
    Fact,
}

impl SearchLinkedRecord {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Mention => "mention",
            Self::Scene => "scene",
            Self::Event => "event",
            Self::Fact => "fact",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct SearchOptions {
    pub phrase: bool,
    pub case_sensitive: bool,
    pub whole_word: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SearchBlock {
    pub index: u32,
    pub text: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SearchHit {
    pub char_start: u32,
    pub char_end: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct HighlightRange {
    pub start: u32,
    pub end: u32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BlockSearchMatch {
    pub primary: SearchHit,
    pub excerpt: String,
    pub excerpt_start: u32,
    pub highlights: Vec<HighlightRange>,
    pub truncated_before: bool,
    pub truncated_after: bool,
}

/// Validate a query before a search runs. Short queries are handled by the
/// service as an empty result rather than an error.
pub fn validate_search_query(query: &str) -> CoreResult<String> {
    let trimmed = query.trim();
    let length = trimmed.chars().count();
    if length < 2 {
        return Err(CoreError::Validation(
            "Search for at least two characters.".to_string(),
        ));
    }
    if length > MAX_SEARCH_QUERY_CHARS {
        return Err(CoreError::Validation(format!(
            "Search queries must be {MAX_SEARCH_QUERY_CHARS} characters or fewer."
        )));
    }
    if trimmed
        .chars()
        .any(|character| character.is_control() && !character.is_whitespace())
    {
        return Err(CoreError::Validation(
            "The search query contains unsupported control characters.".to_string(),
        ));
    }
    Ok(trimmed.to_string())
}

/// Split a validated query into literal term or phrase matchers.
pub fn parse_search_terms(trimmed: &str, phrase: bool) -> CoreResult<Vec<String>> {
    if phrase {
        return Ok(vec![trimmed.to_string()]);
    }
    let terms: Vec<String> = trimmed.split_whitespace().map(str::to_string).collect();
    if terms.len() > MAX_SEARCH_TERMS {
        return Err(CoreError::Validation(format!(
            "Use {MAX_SEARCH_TERMS} search terms or fewer."
        )));
    }
    Ok(terms)
}

pub fn searchable_blocks(document: &Value) -> Vec<SearchBlock> {
    document
        .get("content")
        .and_then(Value::as_array)
        .map(|children| {
            children
                .iter()
                .enumerate()
                .filter_map(|(index, node)| {
                    let text = node_text(node);
                    if text.trim().is_empty() {
                        None
                    } else {
                        Some(SearchBlock {
                            index: u32::try_from(index).unwrap_or(u32::MAX),
                            text,
                        })
                    }
                })
                .collect()
        })
        .unwrap_or_default()
}

pub fn block_search_surface(block: &str, start: u32, end: u32) -> String {
    let start = start as usize;
    let length = (end as usize).saturating_sub(start);
    block.chars().skip(start).take(length).collect()
}

pub fn locate_search_hits(block: &str, terms: &[String], options: SearchOptions) -> Vec<SearchHit> {
    if block.is_empty() || terms.is_empty() {
        return Vec::new();
    }
    let original: Vec<char> = block.chars().collect();
    let mut hits: Vec<SearchHit> = Vec::new();
    for term in terms {
        let mut term_hits = find_occurrences(&original, term, options.case_sensitive);
        if options.whole_word {
            term_hits.retain(|hit| {
                is_word_boundary(&original, hit.char_start as usize, hit.char_end as usize)
            });
        }
        if term_hits.is_empty() {
            return Vec::new();
        }
        hits.extend(term_hits);
    }
    hits.sort_by_key(|hit| (hit.char_start, hit.char_end));
    hits.dedup();
    hits
}

pub fn build_block_match(block: &str, hits: &[SearchHit]) -> Option<BlockSearchMatch> {
    let primary = *hits.first()?;
    let chars: Vec<char> = block.chars().collect();
    let total = chars.len();
    let primary_start = primary.char_start as usize;
    let primary_end = primary.char_end as usize;
    if primary_start > primary_end || primary_end > total {
        return None;
    }
    let raw_start = primary_start.saturating_sub(EXCERPT_CONTEXT_CHARS);
    let mut end = total.min(
        primary_end
            .saturating_add(EXCERPT_CONTEXT_CHARS)
            .max(raw_start.saturating_add(1)),
    );
    if end - raw_start > MAX_SEARCH_EXCERPT_CHARS {
        end = raw_start + MAX_SEARCH_EXCERPT_CHARS;
    }
    let start = align_excerpt_start(&chars, raw_start, primary_start);
    let end = align_excerpt_end(&chars, end, primary_end);
    let excerpt: String = chars[start..end].iter().collect();
    let mut relative = Vec::new();
    for hit in hits {
        let hit_start = hit.char_start as usize;
        let hit_end = hit.char_end as usize;
        if hit_start >= start && hit_end <= end && hit_end > hit_start {
            relative.push(HighlightRange {
                start: u32::try_from(hit_start - start).unwrap_or(u32::MAX),
                end: u32::try_from(hit_end - start).unwrap_or(u32::MAX),
            });
        }
    }
    Some(BlockSearchMatch {
        primary,
        excerpt,
        excerpt_start: u32::try_from(start).unwrap_or(u32::MAX),
        highlights: merge_highlights(relative),
        truncated_before: start > 0,
        truncated_after: end < total,
    })
}

const EXCERPT_ALIGN_WINDOW: usize = 32;

fn align_excerpt_start(chars: &[char], start: usize, primary_start: usize) -> usize {
    if start == 0 || start >= primary_start {
        return start;
    }
    let limit = start
        .saturating_add(EXCERPT_ALIGN_WINDOW)
        .min(primary_start);
    if limit <= start {
        return start;
    }
    if let Some(offset) = chars[start..limit]
        .iter()
        .position(|character| character.is_whitespace())
    {
        let mut aligned = start + offset;
        while aligned < primary_start && chars[aligned].is_whitespace() {
            aligned += 1;
        }
        if aligned <= primary_start {
            return aligned;
        }
    }
    start
}

fn align_excerpt_end(chars: &[char], end: usize, primary_end: usize) -> usize {
    if end >= chars.len() || end <= primary_end {
        return end;
    }
    let floor = end.saturating_sub(EXCERPT_ALIGN_WINDOW).max(primary_end);
    if floor >= end {
        return end;
    }
    if let Some(offset) = chars[floor..end]
        .iter()
        .rposition(|character| character.is_whitespace())
    {
        let aligned = floor + offset;
        if aligned >= primary_end && aligned > 0 {
            return aligned;
        }
    }
    end
}

fn merge_highlights(mut ranges: Vec<HighlightRange>) -> Vec<HighlightRange> {
    ranges.sort_by_key(|range| (range.start, range.end));
    let mut merged: Vec<HighlightRange> = Vec::new();
    for range in ranges {
        if let Some(last) = merged.last_mut()
            && range.start <= last.end
        {
            last.end = last.end.max(range.end);
            continue;
        }
        merged.push(range);
    }
    merged
}

fn find_occurrences(original: &[char], needle: &str, case_sensitive: bool) -> Vec<SearchHit> {
    if needle.is_empty() {
        return Vec::new();
    }
    if case_sensitive {
        let needle_chars: Vec<char> = needle.chars().collect();
        if needle_chars.len() > original.len() {
            return Vec::new();
        }
        let mut hits = Vec::new();
        let mut index = 0;
        while index + needle_chars.len() <= original.len() {
            if original[index..index + needle_chars.len()] == needle_chars[..] {
                hits.push(SearchHit {
                    char_start: u32::try_from(index).unwrap_or(u32::MAX),
                    char_end: u32::try_from(index + needle_chars.len()).unwrap_or(u32::MAX),
                });
                index += needle_chars.len();
            } else {
                index += 1;
            }
        }
        hits
    } else {
        let mut normalized: Vec<char> = Vec::new();
        let mut char_map: Vec<usize> = Vec::new();
        for (index, character) in original.iter().enumerate() {
            for lower in character.to_lowercase() {
                normalized.push(lower);
                char_map.push(index);
            }
        }
        let needle_chars: Vec<char> = needle.chars().flat_map(char::to_lowercase).collect();
        if needle_chars.len() > normalized.len() {
            return Vec::new();
        }
        let mut hits = Vec::new();
        let mut index = 0;
        while index + needle_chars.len() <= normalized.len() {
            if normalized[index..index + needle_chars.len()] == needle_chars[..] {
                let start = char_map[index];
                let end = char_map[index + needle_chars.len() - 1] + 1;
                let starts_whole = index == 0 || char_map[index] != char_map[index - 1];
                let ends_whole = index + needle_chars.len() == normalized.len()
                    || char_map[index + needle_chars.len()]
                        != char_map[index + needle_chars.len() - 1];
                if starts_whole && ends_whole {
                    hits.push(SearchHit {
                        char_start: u32::try_from(start).unwrap_or(u32::MAX),
                        char_end: u32::try_from(end).unwrap_or(u32::MAX),
                    });
                }
                index += needle_chars.len();
            } else {
                index += 1;
            }
        }
        hits
    }
}

fn is_word_boundary(chars: &[char], start: usize, end: usize) -> bool {
    let before = start.checked_sub(1).and_then(|index| chars.get(index));
    let after = chars.get(end);
    !before.is_some_and(|character| character.is_alphanumeric())
        && !after.is_some_and(|character| character.is_alphanumeric())
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn options(phrase: bool, case_sensitive: bool, whole_word: bool) -> SearchOptions {
        SearchOptions {
            phrase,
            case_sensitive,
            whole_word,
        }
    }

    fn terms(query: &str, phrase: bool) -> Vec<String> {
        parse_search_terms(&validate_search_query(query).expect("query"), phrase).expect("terms")
    }

    #[test]
    fn matches_terms_case_insensitively_and_requires_all_terms() {
        let block = "The harbour was wider than the map.";
        let hits = locate_search_hits(
            block,
            &terms("HARBOUR wider", false),
            options(false, false, false),
        );
        assert_eq!(
            hits,
            vec![
                SearchHit {
                    char_start: 4,
                    char_end: 11
                },
                SearchHit {
                    char_start: 16,
                    char_end: 21
                }
            ]
        );
        assert!(
            locate_search_hits(
                block,
                &terms("harbour missing", false),
                options(false, false, false)
            )
            .is_empty()
        );
    }

    #[test]
    fn matches_exact_phrase_and_case_sensitively() {
        let block = "The Harbour was wider.";
        assert_eq!(
            locate_search_hits(
                block,
                &terms("harbour was", true),
                options(true, false, false)
            ),
            vec![SearchHit {
                char_start: 4,
                char_end: 15
            }]
        );
        assert!(
            locate_search_hits(
                block,
                &terms("harbour was", true),
                options(true, true, false)
            )
            .is_empty()
        );
        assert_eq!(
            locate_search_hits(
                "The harbour was wider.",
                &terms("harbour was", true),
                options(true, true, false)
            ),
            vec![SearchHit {
                char_start: 4,
                char_end: 15
            }]
        );
    }

    #[test]
    fn whole_word_checks_unicode_letter_boundaries() {
        let block = "The harbour and the harbourside café.";
        let hits = locate_search_hits(block, &terms("harbour", false), options(false, false, true));
        assert_eq!(
            hits,
            vec![SearchHit {
                char_start: 4,
                char_end: 11
            }]
        );
        assert!(
            locate_search_hits("café", &terms("cafe", false), options(false, false, true))
                .is_empty()
        );
        assert_eq!(
            locate_search_hits(
                "A café opens.",
                &terms("café", false),
                options(false, false, true)
            ),
            vec![SearchHit {
                char_start: 2,
                char_end: 6
            }]
        );
    }

    #[test]
    fn keeps_scalar_offsets_and_repeated_matches() {
        let block = "Élan: tide, tide.";
        let hits = locate_search_hits(block, &terms("tide", false), options(false, false, false));
        assert_eq!(
            hits,
            vec![
                SearchHit {
                    char_start: 6,
                    char_end: 10
                },
                SearchHit {
                    char_start: 12,
                    char_end: 16
                }
            ]
        );
    }

    #[test]
    fn rejects_partial_matches_inside_expanded_lowercase_characters() {
        let block = "İstanbul";
        let hits = locate_search_hits(block, &["i".to_string()], options(false, false, false));
        assert!(hits.is_empty());
        let hits = locate_search_hits(
            block,
            &["i\u{307}stan".to_string()],
            options(false, false, false),
        );
        assert_eq!(
            hits,
            vec![SearchHit {
                char_start: 0,
                char_end: 5
            }]
        );
    }

    #[test]
    fn builds_bounded_excerpts_and_merges_overlapping_highlights() {
        let block = format!("{}needle needle{}", "a".repeat(120), "b".repeat(120));
        let hits = locate_search_hits(
            &block,
            &terms("needle", false),
            options(false, false, false),
        );
        let found = build_block_match(&block, &hits).expect("match");
        assert!(found.truncated_before);
        assert!(found.truncated_after);
        assert!(found.excerpt.chars().count() <= MAX_SEARCH_EXCERPT_CHARS);
        assert_eq!(found.highlights.len(), 2);
        assert_eq!(found.excerpt_start, 30);
        assert_eq!(
            &found.excerpt[found.highlights[0].start as usize..found.highlights[0].end as usize],
            "needle"
        );
        assert!(build_block_match(&block, &[]).is_none());
    }

    #[test]
    fn aligns_prose_excerpts_to_word_boundaries() {
        let block = format!(
            "{}needle{}",
            "alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima mike "
                .repeat(2),
            " november oscar papa quebec romeo sierra tango uniform victor whiskey ".repeat(2)
        );
        let hits = locate_search_hits(
            &block,
            &terms("needle", false),
            options(false, false, false),
        );
        let found = build_block_match(&block, &hits).expect("match");
        let chars: Vec<char> = block.chars().collect();
        let start = found.excerpt_start as usize;
        let end = start + found.excerpt.chars().count();
        assert!(found.truncated_before);
        assert!(found.truncated_after);
        assert!(chars[start - 1].is_whitespace());
        assert!(!chars[start].is_whitespace());
        assert!(chars[end].is_whitespace());
        assert!(chars[end - 1].is_alphanumeric());
        assert!(found.excerpt.contains("needle"));
    }

    #[test]
    fn keeps_real_top_level_indices_and_skips_empty_blocks() {
        let document = json!({
            "type": "doc",
            "content": [
                { "type": "paragraph" },
                { "type": "paragraph", "content": [{ "type": "text", "text": "  " }] },
                { "type": "paragraph", "content": [{ "type": "text", "text": "  The tide  " }] }
            ]
        });
        let blocks = searchable_blocks(&document);
        assert_eq!(blocks.len(), 1);
        assert_eq!(blocks[0].index, 2);
        assert_eq!(blocks[0].text, "  The tide  ");
    }

    #[test]
    fn validates_queries_and_term_counts() {
        assert!(validate_search_query(" a ").is_err());
        assert!(validate_search_query(&"a".repeat(201)).is_err());
        assert_eq!(validate_search_query("  tide  ").expect("query"), "tide");
        assert!(validate_search_query("tide\u{0007}").is_err());
        let many = (0..13)
            .map(|index| format!("word{index}"))
            .collect::<Vec<_>>()
            .join(" ");
        assert!(parse_search_terms(&many, false).is_err());
        assert!(parse_search_terms(&many, true).is_ok());
    }
}

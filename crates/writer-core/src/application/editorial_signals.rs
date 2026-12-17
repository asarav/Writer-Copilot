//! Deterministic, offline editorial signals.
//!
//! These checks are advisory. They never edit manuscript text, never call a
//! model or network service, and never compute a literary quality score.

use std::collections::{BTreeMap, BTreeSet, HashSet};

use rusqlite::params;

use crate::application::project_service::ProjectSession;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::narrative::committed_blocks;
use crate::domain::project::now_rfc3339;
use crate::dto::{
    EditorialResolutionAction, EditorialSignal, EditorialSignalCounts, EditorialSignalList,
    EditorialSignalRule, EditorialSignalStatus, ListEditorialSignalsInput,
    ResolveEditorialSignalInput, ScanEditorialSignalsResult,
};
use crate::infrastructure::revision_store::read_revision;

/// Fixed threshold set version. Bump when any rule threshold changes.
pub(crate) const EDITORIAL_RULESET_VERSION: u32 = 2;
const LONG_PARAGRAPH_WORDS: usize = 180;
const LONG_SENTENCE_WORDS: usize = 45;
const FILLER_PHRASES: [&str; 7] = [
    "very ",
    "really ",
    "just ",
    "began to ",
    "seemed to ",
    "in order to ",
    "could see that ",
];
const CLICHE_PHRASES: [&str; 24] = [
    "at the end of the day",
    "in the nick of time",
    "a chill ran down",
    "heart skipped a beat",
    "time stood still",
    "as luck would have it",
    "calm before the storm",
    "light as a feather",
    "like a ton of bricks",
    "every fiber of",
    "little did they know",
    "only time will tell",
    "a testament to",
    "in the blink of an eye",
    "without a shadow of a doubt",
    "at a loss for words",
    "cold as ice",
    "as old as time",
    "a sigh of relief",
    "sent shivers down",
    "blood ran cold",
    "heart pounded in",
    "the air was thick with tension",
    "a single tear rolled down",
];
const REPEATED_PHRASE_WORDS: usize = 4;
const REPEATED_PHRASE_MIN_PARAGRAPHS: usize = 3;
const REPEATED_PHRASE_LIMIT: usize = 8;

struct Candidate {
    block_id: String,
    block_index: u32,
    char_start: u32,
    char_end: u32,
    rule: EditorialSignalRule,
    detail: String,
    excerpt: String,
}

impl ProjectSession {
    pub fn scan_editorial_signals(&self) -> CoreResult<ScanEditorialSignalsResult> {
        let project_id = self.manifest.project_id.to_string();
        let documents = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT d.id, d.current_revision_id, d.status, r.storage_path, r.revision_number
                 FROM documents d
                 LEFT JOIN revisions r
                   ON r.id = d.current_revision_id AND r.project_id = d.project_id
                 WHERE d.project_id = ?1
                 ORDER BY d.position ASC, d.title ASC, d.id ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, Option<String>>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, Option<String>>(3)?,
                        row.get::<_, Option<i64>>(4)?,
                    ))
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;

        let previous_open: HashSet<String> = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT id FROM editorial_signals WHERE project_id = ?1 AND status = 'open';",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| row.get::<_, String>(0))?
                .collect::<Result<HashSet<_>, _>>()?;
            Ok(rows)
        })?;

        let active_docs: HashSet<String> = documents
            .iter()
            .filter(|(_, _, status, _, _)| status == "active")
            .map(|(id, _, _, _, _)| id.clone())
            .collect();
        let mut candidates: Vec<(String, String, String, String, Candidate)> = Vec::new();
        let mut skipped_documents = 0u32;
        for (document_id, current_revision_id, status, storage_path, _revision_number) in &documents
        {
            if status != "active" {
                continue;
            }
            let (Some(revision_id), Some(storage_path)) = (current_revision_id, storage_path)
            else {
                continue;
            };
            let envelope = match read_revision(&self.paths, storage_path, document_id) {
                Ok(envelope) => envelope,
                Err(_) => {
                    skipped_documents = skipped_documents.saturating_add(1);
                    continue;
                }
            };
            let blocks = committed_blocks(&envelope.content);
            let mut words_total = 0usize;
            let mut sentences_total = 0usize;
            let mut dialogue_chars = 0usize;
            let mut text_chars = 0usize;
            for block in &blocks {
                let chars: Vec<char> = block.text.chars().collect();
                let word_count = block.text.split_whitespace().count();
                words_total += word_count;
                text_chars += chars.len();
                if chars.iter().any(|c| *c == '"' || *c == '“' || *c == '”') {
                    dialogue_chars += chars.len();
                }
                if word_count > LONG_PARAGRAPH_WORDS {
                    candidates.push((
                        document_id.clone(),
                        revision_id.clone(),
                        block_label(block.index),
                        block.text.clone(),
                        Candidate {
                            block_id: block_label(block.index),
                            block_index: block.index as u32,
                            char_start: 0,
                            char_end: chars.len().min(u32::MAX as usize) as u32,
                            rule: EditorialSignalRule::LongParagraph,
                            detail: format!(
                                "This paragraph has {word_count} words. The fixed threshold is {LONG_PARAGRAPH_WORDS}."
                            ),
                            excerpt: excerpt(&chars, 0, chars.len()),
                        },
                    ));
                }
                let sentences = sentence_ranges(&block.text);
                sentences_total += sentences.len();
                let mut openings: Vec<(String, usize, usize)> = Vec::new();
                for (start, end) in &sentences {
                    let sentence: String = chars[*start..*end].iter().collect();
                    let sentence_words = sentence.split_whitespace().count();
                    if sentence_words > LONG_SENTENCE_WORDS {
                        candidates.push((
                            document_id.clone(),
                            revision_id.clone(),
                            block_label(block.index),
                            block.text.clone(),
                            Candidate {
                                block_id: block_label(block.index),
                                block_index: block.index as u32,
                                char_start: *start as u32,
                                char_end: *end as u32,
                                rule: EditorialSignalRule::LongSentence,
                                detail: format!(
                                    "This sentence has {sentence_words} words. The fixed threshold is {LONG_SENTENCE_WORDS}."
                                ),
                                excerpt: excerpt(&chars, *start, *end),
                            },
                        ));
                    }
                    if let Some(open) = first_word(&sentence) {
                        let last = openings.last();
                        if last.is_some_and(|(word, _, _)| *word == open) {
                            let (_, run_start_char, _) = last.expect("checked above");
                            let run_start_char = *run_start_char;
                            if openings
                                .iter()
                                .rev()
                                .take_while(|(word, _, _)| *word == open)
                                .count()
                                == 2
                            {
                                candidates.push((
                                    document_id.clone(),
                                    revision_id.clone(),
                                    block_label(block.index),
                                    block.text.clone(),
                                    Candidate {
                                        block_id: block_label(block.index),
                                        block_index: block.index as u32,
                                        char_start: run_start_char as u32,
                                        char_end: *end as u32,
                                        rule: EditorialSignalRule::RepeatedOpening,
                                        detail: format!(
                                            "Three sentences in a row start with “{open}”."
                                        ),
                                        excerpt: excerpt(&chars, run_start_char, *end),
                                    },
                                ));
                            }
                        }
                        openings.push((open, *start, *end));
                    }
                }
                for phrase in FILLER_PHRASES {
                    let lower = block.text.to_lowercase();
                    if let Some(byte_index) = lower.find(phrase) {
                        let char_start = lower[..byte_index].chars().count();
                        let char_end = (char_start + phrase.chars().count()).min(chars.len());
                        candidates.push((
                            document_id.clone(),
                            revision_id.clone(),
                            block_label(block.index),
                            block.text.clone(),
                            Candidate {
                                block_id: block_label(block.index),
                                block_index: block.index as u32,
                                char_start: char_start as u32,
                                char_end: char_end as u32,
                                rule: EditorialSignalRule::FillerPhrase,
                                detail: format!(
                                    "Possible filler phrase “{}”. Keep it only if it is intentional.",
                                    phrase.trim()
                                ),
                                excerpt: excerpt(&chars, char_start, char_end),
                            },
                        ));
                    }
                }
                for phrase in CLICHE_PHRASES {
                    if let Some((char_start, char_end)) = find_phrase_match(&block.text, phrase) {
                        candidates.push((
                            document_id.clone(),
                            revision_id.clone(),
                            block_label(block.index),
                            block.text.clone(),
                            Candidate {
                                block_id: block_label(block.index),
                                block_index: block.index as u32,
                                char_start: char_start as u32,
                                char_end: char_end as u32,
                                rule: EditorialSignalRule::ClichePhrase,
                                detail: format!(
                                    "Possible cliché phrase “{phrase}”. Keep it if it serves the voice; this is an observation, not a defect."
                                ),
                                excerpt: excerpt(&chars, char_start, char_end),
                            },
                        ));
                    }
                }
            }
            for (block_index, char_start, char_end, phrase, paragraphs, first_excerpt) in
                repeated_phrases(&blocks)
            {
                candidates.push((
                    document_id.clone(),
                    revision_id.clone(),
                    block_label(block_index),
                    "Repeated phrase".to_string(),
                    Candidate {
                        block_id: block_label(block_index),
                        block_index: block_index as u32,
                        char_start: char_start as u32,
                        char_end: char_end as u32,
                        rule: EditorialSignalRule::RepeatedPhrase,
                        detail: format!(
                            "The phrase “{phrase}” appears in {paragraphs} paragraphs. Check whether the repetition is intentional."
                        ),
                        excerpt: first_excerpt,
                    },
                ));
            }
            if sentences_total > 0 {
                let average = words_total as f64 / sentences_total as f64;
                let share = if text_chars > 0 {
                    (dialogue_chars as f64 * 100.0 / text_chars as f64).round()
                } else {
                    0.0
                };
                candidates.push((
                    document_id.clone(),
                    revision_id.clone(),
                    "summary".to_string(),
                    "Chapter metrics".to_string(),
                    Candidate {
                        block_id: "summary".to_string(),
                        block_index: 0,
                        char_start: 0,
                        char_end: 0,
                        rule: EditorialSignalRule::ChapterMetrics,
                        detail: format!(
                            "{words_total} words, {sentences_total} sentences, average sentence length {average:.1} words, dialogue share {share:.0}%."
                        ),
                        excerpt: "Chapter reading metrics".to_string(),
                    },
                ));
            }
        }

        let now = now_rfc3339();
        let project_id_for_db = project_id.clone();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            transaction.execute(
                "DELETE FROM editorial_signals WHERE project_id = ?1 AND status = 'open';",
                params![project_id_for_db],
            )?;
            for (document_id, revision_id, _block, _text, candidate) in &candidates {
                transaction.execute(
                    "INSERT INTO editorial_signals
                        (id, project_id, document_id, revision_id, block_id, block_index,
                         char_start, char_end, rule, detail, excerpt, status, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 'open', ?12, ?12)
                     ON CONFLICT(project_id, document_id, revision_id, block_id, rule, char_start, char_end)
                     DO UPDATE SET detail = excluded.detail, excerpt = excluded.excerpt, updated_at = excluded.updated_at
                     WHERE editorial_signals.status = 'open';",
                    params![
                        crate::domain::ids::EventId::new().to_string(),
                        project_id_for_db,
                        document_id,
                        revision_id,
                        candidate.block_id,
                        candidate.block_index,
                        candidate.char_start,
                        candidate.char_end,
                        candidate.rule.as_str(),
                        candidate.detail,
                        candidate.excerpt,
                        now,
                    ],
                )?;
            }
            // Remove open rows for documents that are no longer active or whose anchor vanished.
            let active_ids: Vec<String> = active_docs.iter().cloned().collect();
            let mut removed = 0usize;
            let current_ids: BTreeSet<String> = transaction
                .prepare("SELECT id FROM editorial_signals WHERE project_id = ?1;")?
                .query_map(params![project_id_for_db], |row| row.get::<_, String>(0))?
                .collect::<Result<BTreeSet<_>, _>>()?;
            for id in &previous_open {
                if !current_ids.contains(id) {
                    removed += 1;
                }
            }
            let _ = removed;
            let _ = active_ids;
            transaction.commit()?;
            Ok(())
        })?;

        let list = self.list_editorial_signals(ListEditorialSignalsInput::default())?;
        let new_open_ids: HashSet<String> = list
            .items
            .iter()
            .filter(|item| item.status == EditorialSignalStatus::Open)
            .map(|item| item.id.clone())
            .collect();
        let created = new_open_ids
            .iter()
            .filter(|id| !previous_open.contains(*id))
            .count() as u32;
        let retained = previous_open
            .iter()
            .filter(|id| new_open_ids.contains(*id))
            .count() as u32;
        let updated = retained;
        let removed = previous_open
            .iter()
            .filter(|id| !new_open_ids.contains(*id))
            .count() as u32;
        let _ = self.record_audit(
            "editorial_signals.scanned",
            Some("editorial_signal"),
            None,
            serde_json::json!({
                "ruleSetVersion": EDITORIAL_RULESET_VERSION,
                "open": list.counts.open,
                "created": created,
                "updated": updated,
                "removed": removed,
                "skippedDocuments": skipped_documents,
            }),
        );
        Ok(ScanEditorialSignalsResult {
            open: list.counts.open,
            created,
            updated,
            removed,
            skipped_documents,
        })
    }

    pub fn list_editorial_signals(
        &self,
        input: ListEditorialSignalsInput,
    ) -> CoreResult<EditorialSignalList> {
        let project_id = self.manifest.project_id.to_string();
        let rows = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT s.id, s.document_id, d.title, d.status, d.current_revision_id,
                        s.revision_id, COALESCE(r.revision_number, 0), s.block_id, s.block_index,
                        s.char_start, s.char_end, s.rule, s.detail, s.excerpt, s.status,
                        s.created_at, s.updated_at, s.reviewed_at
                 FROM editorial_signals s
                 JOIN documents d ON d.id = s.document_id AND d.project_id = s.project_id
                 LEFT JOIN revisions r ON r.id = s.revision_id AND r.project_id = s.project_id
                 WHERE s.project_id = ?1
                 ORDER BY d.position ASC, d.title ASC, s.block_index ASC, s.rule ASC, s.char_start ASC, s.id ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, String>(3)?,
                        row.get::<_, Option<String>>(4)?,
                        row.get::<_, String>(5)?,
                        row.get::<_, i64>(6)?,
                        row.get::<_, String>(7)?,
                        row.get::<_, i64>(8)?,
                        row.get::<_, i64>(9)?,
                        row.get::<_, i64>(10)?,
                        row.get::<_, String>(11)?,
                        row.get::<_, String>(12)?,
                        row.get::<_, String>(13)?,
                        row.get::<_, String>(14)?,
                        row.get::<_, String>(15)?,
                        row.get::<_, String>(16)?,
                        row.get::<_, Option<String>>(17)?,
                    ))
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;

        let mut counts = EditorialSignalCounts::default();
        let mut items = Vec::new();
        for row in rows {
            let status = EditorialSignalStatus::parse(&row.14).ok_or_else(|| {
                CoreError::InvalidProject("unknown editorial signal status".to_string())
            })?;
            match status {
                EditorialSignalStatus::Open => counts.open += 1,
                EditorialSignalStatus::Intentional => counts.intentional += 1,
                EditorialSignalStatus::Dismissed => counts.dismissed += 1,
            }
            let current_revision = row.4.clone();
            let is_current_revision = current_revision.as_deref() == Some(row.5.as_str());
            let document_active = row.3 == "active";
            let stale_reason = if !document_active {
                Some("The document is archived.".to_string())
            } else if !is_current_revision {
                Some("The document has a newer revision.".to_string())
            } else {
                None
            };
            let item = EditorialSignal {
                id: row.0,
                document_id: row.1,
                document_title: row.2,
                revision_id: row.5,
                revision_number: u32::try_from(row.6).unwrap_or(0),
                block_id: row.7,
                block_index: u32::try_from(row.8).unwrap_or(0),
                char_start: u32::try_from(row.9).unwrap_or(0),
                char_end: u32::try_from(row.10).unwrap_or(0),
                rule: EditorialSignalRule::parse(&row.11).ok_or_else(|| {
                    CoreError::InvalidProject("unknown editorial signal rule".to_string())
                })?,
                detail: row.12,
                excerpt: row.13,
                status,
                is_current_revision,
                is_stale: stale_reason.is_some(),
                stale_reason,
                created_at: row.15,
                updated_at: row.16,
                reviewed_at: row.17,
            };
            if input.rule.is_some_and(|rule| rule != item.rule)
                || input.status.is_some_and(|status| status != item.status)
                || input
                    .document_id
                    .as_ref()
                    .is_some_and(|document_id| document_id != &item.document_id)
            {
                continue;
            }
            items.push(item);
        }
        let total = u32::try_from(items.len()).unwrap_or(u32::MAX);
        Ok(EditorialSignalList {
            items,
            total,
            counts,
        })
    }

    pub fn resolve_editorial_signal(
        &self,
        input: ResolveEditorialSignalInput,
    ) -> CoreResult<EditorialSignal> {
        let project_id = self.manifest.project_id.to_string();
        let signal_id = input.signal_id.trim().to_string();
        let status = match input.action {
            EditorialResolutionAction::Intentional => EditorialSignalStatus::Intentional,
            EditorialResolutionAction::Dismissed => EditorialSignalStatus::Dismissed,
        };
        let list = self.list_editorial_signals(ListEditorialSignalsInput::default())?;
        let existing = list
            .items
            .into_iter()
            .find(|item| item.id == signal_id)
            .ok_or_else(|| {
                CoreError::Validation("That editorial signal no longer exists.".to_string())
            })?;
        if existing.status != EditorialSignalStatus::Open {
            return Err(CoreError::Validation(
                "That editorial signal is already decided.".to_string(),
            ));
        }
        if existing.is_stale {
            return Err(CoreError::Validation(
                "That signal's source changed. Scan again before deciding.".to_string(),
            ));
        }
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let changed = connection.execute(
                "UPDATE editorial_signals
                 SET status = ?1, reviewed_at = ?2, updated_at = ?2
                 WHERE id = ?3 AND project_id = ?4 AND status = 'open';",
                params![status.as_str(), now, signal_id, project_id],
            )?;
            if changed == 0 {
                return Err(CoreError::Validation(
                    "That editorial signal is no longer open.".to_string(),
                ));
            }
            Ok(())
        })?;
        let _ = self.record_audit(
            "editorial_signal.resolved",
            Some("editorial_signal"),
            Some(&signal_id),
            serde_json::json!({ "status": status.as_str() }),
        );
        self.list_editorial_signals(ListEditorialSignalsInput::default())?
            .items
            .into_iter()
            .find(|item| item.id == signal_id)
            .ok_or_else(|| {
                CoreError::Validation("That editorial signal no longer exists.".to_string())
            })
    }
}

fn block_label(index: usize) -> String {
    format!("block-{index}")
}

pub(super) fn sentence_ranges(text: &str) -> Vec<(usize, usize)> {
    let chars: Vec<char> = text.chars().collect();
    let mut ranges = Vec::new();
    let mut start = 0usize;
    for (index, character) in chars.iter().enumerate() {
        if matches!(character, '.' | '!' | '?') {
            let mut end = index + 1;
            while end < chars.len() && matches!(chars[end], '"' | '”' | '’' | '\'') {
                end += 1;
            }
            if chars[start..end].iter().any(|c| !c.is_whitespace()) {
                ranges.push((start, end));
            }
            start = end;
        }
    }
    if start < chars.len() && chars[start..].iter().any(|c| !c.is_whitespace()) {
        ranges.push((start, chars.len()));
    }
    if ranges.is_empty() && chars.iter().any(|c| !c.is_whitespace()) {
        ranges.push((0, chars.len()));
    }
    ranges
}

fn first_word(sentence: &str) -> Option<String> {
    sentence
        .split_whitespace()
        .next()
        .map(|word| {
            word.trim_matches(|c: char| !c.is_alphanumeric())
                .to_lowercase()
        })
        .filter(|word| !word.is_empty())
}

fn excerpt(chars: &[char], start: usize, end: usize) -> String {
    let end = end.min(chars.len());
    let start = start.min(end);
    let text: String = chars[start..end].iter().take(240).collect();
    if end.saturating_sub(start) > 240 {
        format!("{text}…")
    } else {
        text
    }
}

fn find_phrase_match(text: &str, phrase: &str) -> Option<(usize, usize)> {
    let chars: Vec<char> = text.chars().collect();
    let phrase_chars: Vec<char> = phrase.chars().flat_map(char::to_lowercase).collect();
    if phrase_chars.is_empty() || chars.len() < phrase_chars.len() {
        return None;
    }
    for start in 0..=chars.len() - phrase_chars.len() {
        if start > 0 && chars[start - 1].is_alphanumeric() {
            continue;
        }
        let end = start + phrase_chars.len();
        if end < chars.len() && chars[end].is_alphanumeric() {
            continue;
        }
        if chars[start..end]
            .iter()
            .zip(&phrase_chars)
            .all(|(character, expected)| character.to_lowercase().eq(std::iter::once(*expected)))
        {
            return Some((start, end));
        }
    }
    None
}

fn word_tokens(text: &str) -> Vec<(String, usize, usize)> {
    let chars: Vec<char> = text.chars().collect();
    let mut tokens = Vec::new();
    let mut start = None;
    for (index, character) in chars.iter().enumerate() {
        if character.is_alphanumeric() || matches!(character, '\'' | '’') {
            if start.is_none() {
                start = Some(index);
            }
        } else if let Some(token_start) = start.take() {
            let word: String = chars[token_start..index].iter().collect();
            let normalized = word
                .trim_matches(|character: char| matches!(character, '\'' | '’'))
                .to_lowercase();
            if !normalized.is_empty() {
                tokens.push((normalized, token_start, index));
            }
        }
    }
    if let Some(token_start) = start {
        let word: String = chars[token_start..].iter().collect();
        let normalized = word
            .trim_matches(|character: char| matches!(character, '\'' | '’'))
            .to_lowercase();
        if !normalized.is_empty() {
            tokens.push((normalized, token_start, chars.len()));
        }
    }
    tokens
}

struct RepeatedPhrase {
    paragraphs: BTreeSet<usize>,
    first_block_index: usize,
    first_start: usize,
    first_end: usize,
    first_excerpt: String,
}

fn repeated_phrases(
    blocks: &[crate::domain::narrative::CommittedBlock],
) -> Vec<(usize, usize, usize, String, usize, String)> {
    let mut phrases: BTreeMap<String, RepeatedPhrase> = BTreeMap::new();
    for block in blocks {
        let chars: Vec<char> = block.text.chars().collect();
        let tokens = word_tokens(&block.text);
        let mut seen_in_block = HashSet::new();
        for window in tokens.windows(REPEATED_PHRASE_WORDS) {
            if !window.iter().any(|token| token.0.chars().count() >= 4) {
                continue;
            }
            let phrase = window
                .iter()
                .map(|token| token.0.as_str())
                .collect::<Vec<_>>()
                .join(" ");
            if !seen_in_block.insert(phrase.clone()) {
                continue;
            }
            let start = window[0].1;
            let end = window[REPEATED_PHRASE_WORDS - 1].2;
            let entry = phrases.entry(phrase).or_insert_with(|| RepeatedPhrase {
                paragraphs: BTreeSet::new(),
                first_block_index: block.index,
                first_start: start,
                first_end: end,
                first_excerpt: excerpt(&chars, start, end),
            });
            entry.paragraphs.insert(block.index);
        }
    }
    let mut repeated: Vec<(String, RepeatedPhrase)> = phrases
        .into_iter()
        .filter(|(_, entry)| entry.paragraphs.len() >= REPEATED_PHRASE_MIN_PARAGRAPHS)
        .collect();
    repeated.sort_by(|(left_phrase, left), (right_phrase, right)| {
        right
            .paragraphs
            .len()
            .cmp(&left.paragraphs.len())
            .then_with(|| left.first_block_index.cmp(&right.first_block_index))
            .then_with(|| left.first_start.cmp(&right.first_start))
            .then_with(|| left_phrase.cmp(right_phrase))
    });
    repeated
        .into_iter()
        .take(REPEATED_PHRASE_LIMIT)
        .map(|(phrase, entry)| {
            (
                entry.first_block_index,
                entry.first_start,
                entry.first_end,
                phrase,
                entry.paragraphs.len(),
                entry.first_excerpt,
            )
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::application::project_service::ProjectService;
    use crate::dto::{
        CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateProjectInput,
        EditorialResolutionAction, ListEditorialSignalsInput,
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

    #[test]
    fn scans_deterministic_signals_and_keeps_decisions_across_rescans() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service =
            ProjectService::new(dir.path().join("app-data"), "0.1.0-test").expect("service");
        service
            .create_project(CreateProjectInput {
                parent_directory: dir.path().display().to_string(),
                name: "Signals Test".to_string(),
            })
            .expect("create project");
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
        let long_sentence = "The cartographer walked through the very quiet harbour while the tide turned and every bell on the old quay began to ring across the water in a long steady rhythm that would not stop until morning came and the boats returned home again to rest before the harbour master counted every lantern along the eastern pier and wrote the last entry in his ledger for that cold winter night";
        let content = paragraph_doc(&[
            long_sentence,
            "He walked. He walked. He walked to the door. The lanterns glowed along the old quay.",
            "The sea was very cold. The lanterns glowed along the old quay.",
            "At the end of the day, the lanterns glowed along the old quay.",
        ]);
        let revision = service
            .with_session(|session| {
                let loaded = session.load_document(&document.id)?;
                session.commit_revision(CommitRevisionInput {
                    document_id: document.id.clone(),
                    content_json: content,
                    base_revision_id: loaded.revision_id,
                    reason: "manual".to_string(),
                })
            })
            .expect("commit");
        let scan = service
            .with_session(|session| session.scan_editorial_signals())
            .expect("scan");
        assert!(scan.open > 0);
        let list = service
            .with_session(|session| {
                session.list_editorial_signals(ListEditorialSignalsInput::default())
            })
            .expect("list");
        assert!(
            list.items
                .iter()
                .any(|item| item.rule == EditorialSignalRule::LongSentence)
        );
        assert!(
            list.items
                .iter()
                .any(|item| item.rule == EditorialSignalRule::FillerPhrase)
        );
        assert!(
            list.items
                .iter()
                .any(|item| item.rule == EditorialSignalRule::RepeatedOpening)
        );
        let cliche = list
            .items
            .iter()
            .find(|item| item.rule == EditorialSignalRule::ClichePhrase)
            .expect("cliche signal");
        assert!(cliche.detail.contains("not a defect"));
        assert!(
            cliche
                .excerpt
                .to_lowercase()
                .contains("at the end of the day")
        );
        let repeated = list
            .items
            .iter()
            .find(|item| item.rule == EditorialSignalRule::RepeatedPhrase)
            .expect("repeated phrase signal");
        assert!(repeated.detail.contains("3 paragraphs"));
        assert!(
            list.items
                .iter()
                .any(|item| item.rule == EditorialSignalRule::ChapterMetrics)
        );
        let filler = list
            .items
            .iter()
            .find(|item| item.rule == EditorialSignalRule::FillerPhrase)
            .expect("filler signal")
            .clone();
        let resolved = service
            .with_session(|session| {
                session.resolve_editorial_signal(ResolveEditorialSignalInput {
                    signal_id: filler.id.clone(),
                    action: EditorialResolutionAction::Intentional,
                })
            })
            .expect("resolve");
        assert_eq!(resolved.status, EditorialSignalStatus::Intentional);
        let rescanned = service
            .with_session(|session| session.scan_editorial_signals())
            .expect("rescan");
        assert_eq!(rescanned.open, scan.open - 1);
        let after = service
            .with_session(|session| {
                session.list_editorial_signals(ListEditorialSignalsInput {
                    rule: None,
                    status: Some(EditorialSignalStatus::Intentional),
                    document_id: None,
                })
            })
            .expect("list intentional");
        assert_eq!(after.items.len(), 1);
        assert_eq!(after.items[0].id, resolved.id);
        let revised = paragraph_doc(&["A short new paragraph."]);
        service
            .with_session(|session| {
                session.commit_revision(CommitRevisionInput {
                    document_id: document.id.clone(),
                    content_json: revised,
                    base_revision_id: Some(revision.id),
                    reason: "manual".to_string(),
                })
            })
            .expect("revise");
        service
            .with_session(|session| session.scan_editorial_signals())
            .expect("rescan revised");
        let stale = service
            .with_session(|session| {
                session.list_editorial_signals(ListEditorialSignalsInput {
                    rule: None,
                    status: Some(EditorialSignalStatus::Intentional),
                    document_id: None,
                })
            })
            .expect("list stale");
        assert_eq!(stale.items.len(), 1);
        assert!(stale.items[0].is_stale);
        assert!(stale.items[0].stale_reason.is_some());
        let audit_count: i64 = service
            .with_session(|session| {
                session.database.with_reader(|connection| {
                    Ok(connection.query_row(
                        "SELECT COUNT(*) FROM audit_events WHERE event_type IN ('editorial_signals.scanned', 'editorial_signal.resolved');",
                        [],
                        |row| row.get(0),
                    )?)
                })
            })
            .expect("audit");
        assert_eq!(audit_count, 4);
    }
}

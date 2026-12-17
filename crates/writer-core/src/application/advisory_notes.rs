//! Cited advisory notes: prompt labeling catalog, transactional extraction,
//! author decisions, and fail-closed source freshness.
//!
//! Notes are derived from untrusted local drafts. Nothing here edits the
//! manuscript, revisions, canon, or review decisions. Audit payloads contain
//! identifiers and status values only, never model text or source excerpts.

use std::collections::{BTreeMap, HashMap};

use rusqlite::{Connection, OptionalExtension, params};
use uuid::Uuid;

use crate::application::project_service::ProjectSession;
use crate::domain::advisory_notes::{
    ADVISORY_MAX_ANCHORS_PER_NOTE, ADVISORY_MAX_EXCERPT_CHARS, ParsedAdvisoryNote,
    parse_advisory_notes,
};
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::local_assistant::{LocalAssistantTemplateId, escape_context_data, template};
use crate::domain::narrative::committed_blocks;
use crate::domain::project::now_rfc3339;
use crate::dto::{
    AdvisoryAnchorKind, AdvisoryAnchorState, AdvisoryNote, AdvisoryNoteAnchor, AdvisoryNoteList,
    AdvisoryNoteStatus, ContextPackage, ContextPackageSource,
};
use crate::infrastructure::filesystem::sha256_hex;
use crate::infrastructure::revision_store::read_revision;

const LIST_LIMIT: i64 = 100;
const MANUSCRIPT_CHANGED: &str = "The chapter changed since this note was made.";
const MANUSCRIPT_MISSING: &str = "This passage is no longer in the committed chapter.";
const MANUSCRIPT_UNCHECKED: &str =
    "This chapter could not be checked. Treat this source as changed.";
const RECORD_CHANGED: &str = "This record is no longer active in the project.";

#[derive(Debug, Clone)]
pub struct CitationEntry {
    pub kind: String,
    pub title: String,
    pub content: String,
    pub source: ContextPackageSource,
}

#[derive(Debug, Clone, Default)]
pub struct CitationCatalog {
    entries: BTreeMap<String, CitationEntry>,
}

impl CitationCatalog {
    pub fn len(&self) -> usize {
        self.entries.len()
    }

    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }

    fn get(&self, label: &str) -> Option<&CitationEntry> {
        self.entries.get(label)
    }
}

/// Build the delimited prompt data and a deterministic `[C#]` catalog.
pub fn label_context_package(package: &ContextPackage) -> (String, CitationCatalog) {
    let mut lines = Vec::new();
    let mut catalog = CitationCatalog::default();
    let mut number = 0usize;
    for section in &package.sections {
        lines.push(format!("## {}", escape_context_data(&section.title)));
        for entry in &section.entries {
            number += 1;
            let label = format!("C{number}");
            catalog.entries.insert(
                label.clone(),
                CitationEntry {
                    kind: entry.kind.clone(),
                    title: entry.title.clone(),
                    content: entry.content.clone(),
                    source: entry.source.clone(),
                },
            );
            lines.push(format!(
                "### [{label}] {}",
                escape_context_data(&entry.title)
            ));
            let mut provenance = Vec::new();
            if let Some(title) = &entry.source.document_title {
                provenance.push(format!("document: {title}"));
            }
            if let Some(revision) = entry.source.revision_number {
                provenance.push(format!("revision: {revision}"));
            }
            if let Some(index) = entry.source.block_index {
                provenance.push(format!("block: {}", index + 1));
            }
            if let Some(kind) = &entry.source.record_kind
                && kind != "manuscript_block"
            {
                provenance.push(format!("record: {kind}"));
            }
            if !provenance.is_empty() {
                lines.push(format!(
                    "source: {}",
                    escape_context_data(&provenance.join("; "))
                ));
            }
            lines.push(escape_context_data(&entry.content));
        }
    }
    let data = if lines.is_empty() {
        "(No passages or records are included in this scope.)".to_string()
    } else {
        lines.join("\n\n")
    };
    (data, catalog)
}

fn truncate_excerpt(value: &str) -> String {
    let chars: Vec<char> = value.trim().chars().collect();
    if chars.len() <= ADVISORY_MAX_EXCERPT_CHARS {
        return chars.into_iter().collect();
    }
    let mut cut: String = chars
        .into_iter()
        .take(ADVISORY_MAX_EXCERPT_CHARS - 1)
        .collect();
    cut.push('…');
    cut
}

fn is_citable_record_kind(kind: &str) -> bool {
    matches!(
        kind,
        "entity"
            | "fact"
            | "relationship"
            | "scene"
            | "event"
            | "character_profile"
            | "character_state"
            | "character_knowledge"
            | "reader_reveal"
            | "continuity_finding"
            | "meaning_record"
            | "editorial_signal"
    )
}

#[derive(Debug, Clone)]
pub struct PreparedAnchor {
    pub kind: AdvisoryAnchorKind,
    pub document_id: Option<String>,
    pub document_title: Option<String>,
    pub revision_id: Option<String>,
    pub revision_number: Option<u32>,
    pub block_index: Option<u32>,
    pub char_start: Option<u32>,
    pub char_end: Option<u32>,
    pub record_id: Option<String>,
    pub record_kind: Option<String>,
    pub record_label: Option<String>,
    pub excerpt: String,
    pub excerpt_hash: Option<String>,
}

#[derive(Debug, Clone)]
pub struct PreparedNote {
    pub title: String,
    pub observation: String,
    pub suggestion: String,
    pub dimension: Option<String>,
    pub alternatives: Option<String>,
    pub uncertainty: Option<String>,
    pub anchors: Vec<PreparedAnchor>,
}

fn anchor_for_entry(label: &str, entry: &CitationEntry) -> Option<PreparedAnchor> {
    let source = &entry.source;
    if entry.kind == "manuscript_block" && source.record_kind.is_none() {
        let document_id = source.document_id.clone()?;
        let document_title = source.document_title.clone()?;
        let revision_id = source.revision_id.clone()?;
        let revision_number = source.revision_number?;
        let block_index = source.block_index?;
        let char_start = source.char_start.unwrap_or(0);
        let char_end = source
            .char_end
            .unwrap_or_else(|| entry.content.chars().count() as u32);
        if char_end < char_start {
            return None;
        }
        return Some(PreparedAnchor {
            kind: AdvisoryAnchorKind::Manuscript,
            document_id: Some(document_id),
            document_title: Some(document_title),
            revision_id: Some(revision_id),
            revision_number: Some(revision_number),
            block_index: Some(block_index),
            char_start: Some(char_start),
            char_end: Some(char_end),
            record_id: None,
            record_kind: None,
            record_label: None,
            excerpt: truncate_excerpt(&entry.content),
            excerpt_hash: Some(sha256_hex(entry.content.as_bytes())),
        });
    }
    let record_kind = source.record_kind.clone()?;
    if !is_citable_record_kind(&record_kind) {
        return None;
    }
    let record_id = source.record_id.clone()?;
    if record_id.trim().is_empty() {
        return None;
    }
    let _ = label;
    Some(PreparedAnchor {
        kind: AdvisoryAnchorKind::Record,
        document_id: None,
        document_title: None,
        revision_id: None,
        revision_number: None,
        block_index: None,
        char_start: None,
        char_end: None,
        record_id: Some(record_id),
        record_kind: Some(record_kind),
        record_label: Some(truncate_excerpt(&entry.title)),
        excerpt: truncate_excerpt(&entry.content),
        excerpt_hash: None,
    })
}

/// Parse draft text and keep only notes with at least one valid anchor.
pub fn extract_notes(
    content: &str,
    template_id: LocalAssistantTemplateId,
    catalog: &CitationCatalog,
) -> Vec<PreparedNote> {
    let fallback_title = template(template_id).title;
    let parsed: Vec<ParsedAdvisoryNote> =
        parse_advisory_notes(content, template_id, fallback_title);
    let mut notes = Vec::new();
    for note in parsed {
        let mut anchors = Vec::new();
        let mut seen: Vec<String> = Vec::new();
        for label in &note.labels {
            let Some(entry) = catalog.get(label) else {
                continue;
            };
            let Some(anchor) = anchor_for_entry(label, entry) else {
                continue;
            };
            let key = format!(
                "{}|{}|{}|{}|{}",
                anchor.kind.as_str(),
                anchor.document_id.as_deref().unwrap_or(""),
                anchor.revision_id.as_deref().unwrap_or(""),
                anchor
                    .block_index
                    .map(|value| value.to_string())
                    .unwrap_or_default(),
                anchor.record_id.as_deref().unwrap_or("")
            );
            if seen.contains(&key) {
                continue;
            }
            seen.push(key);
            anchors.push(anchor);
            if anchors.len() >= ADVISORY_MAX_ANCHORS_PER_NOTE {
                break;
            }
        }
        if anchors.is_empty() {
            continue;
        }
        notes.push(PreparedNote {
            title: note.title,
            observation: note.observation,
            suggestion: note.suggestion,
            dimension: note.dimension,
            alternatives: note.alternatives,
            uncertainty: note.uncertainty,
            anchors,
        });
    }
    notes
}

#[allow(clippy::too_many_arguments)]
pub(crate) fn insert_advisory_notes(
    connection: &Connection,
    project_id: &str,
    run_id: &str,
    suggestion_id: &str,
    template_id: LocalAssistantTemplateId,
    template_version: u32,
    now: &str,
    notes: &[PreparedNote],
) -> CoreResult<u32> {
    let mut stored = 0u32;
    for note in notes {
        let note_id = Uuid::now_v7().to_string();
        connection.execute(
            "INSERT INTO advisory_notes
                (id, project_id, run_id, suggestion_id, template_id, template_version,
                 title, observation, suggestion, dimension, alternatives, uncertainty,
                 status, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 'open', ?13, ?13);",
            params![
                note_id,
                project_id,
                run_id,
                suggestion_id,
                template_id.as_str(),
                template_version,
                note.title,
                note.observation,
                note.suggestion,
                note.dimension,
                note.alternatives,
                note.uncertainty,
                now,
            ],
        )?;
        for (ordinal, anchor) in note.anchors.iter().enumerate() {
            connection.execute(
                "INSERT INTO advisory_note_anchors
                    (id, project_id, note_id, ordinal, kind, document_id, document_title,
                     revision_id, revision_number, block_index, char_start, char_end,
                     record_id, record_kind, record_label, excerpt, excerpt_hash)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17);",
                params![
                    Uuid::now_v7().to_string(),
                    project_id,
                    note_id,
                    ordinal as i64,
                    anchor.kind.as_str(),
                    anchor.document_id,
                    anchor.document_title,
                    anchor.revision_id,
                    anchor.revision_number,
                    anchor.block_index,
                    anchor.char_start,
                    anchor.char_end,
                    anchor.record_id,
                    anchor.record_kind,
                    anchor.record_label,
                    anchor.excerpt,
                    anchor.excerpt_hash,
                ],
            )?;
        }
        stored += 1;
    }
    Ok(stored)
}

fn template_id_from_db(value: &str) -> LocalAssistantTemplateId {
    LocalAssistantTemplateId::ALL
        .into_iter()
        .find(|id| id.as_str() == value)
        .unwrap_or(LocalAssistantTemplateId::SummarizeScope)
}

const NOTE_COLUMNS: &str = "id, project_id, run_id, suggestion_id, template_id, template_version,
    title, observation, suggestion, dimension, alternatives, uncertainty, status, created_at,
    updated_at, decided_at";

fn note_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<AdvisoryNote> {
    let template_id: String = row.get(4)?;
    let status: String = row.get(12)?;
    Ok(AdvisoryNote {
        id: row.get(0)?,
        project_id: row.get(1)?,
        run_id: row.get(2)?,
        suggestion_id: row.get(3)?,
        template_id: template_id_from_db(&template_id),
        template_version: row.get(5)?,
        title: row.get(6)?,
        observation: row.get(7)?,
        suggestion: row.get(8)?,
        dimension: row.get(9)?,
        alternatives: row.get(10)?,
        uncertainty: row.get(11)?,
        status: AdvisoryNoteStatus::parse(&status).unwrap_or(AdvisoryNoteStatus::Open),
        created_at: row.get(13)?,
        updated_at: row.get(14)?,
        decided_at: row.get(15)?,
        anchors: Vec::new(),
    })
}

const ANCHOR_COLUMNS: &str = "id, kind, ordinal, document_id, document_title, revision_id,
    revision_number, block_index, char_start, char_end, record_id, record_kind, record_label,
    excerpt, excerpt_hash";

fn anchor_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<AdvisoryNoteAnchor> {
    let kind: String = row.get(1)?;
    Ok(AdvisoryNoteAnchor {
        id: row.get(0)?,
        kind: AdvisoryAnchorKind::parse(&kind),
        ordinal: row.get(2)?,
        document_id: row.get(3)?,
        document_title: row.get(4)?,
        revision_id: row.get(5)?,
        revision_number: row.get(6)?,
        block_index: row.get(7)?,
        char_start: row.get(8)?,
        char_end: row.get(9)?,
        record_id: row.get(10)?,
        record_kind: row.get(11)?,
        record_label: row.get(12)?,
        excerpt: row.get(13)?,
        excerpt_hash: row.get(14)?,
        state: AdvisoryAnchorState::Current,
        stale_reason: None,
    })
}

#[derive(Clone)]
struct DocumentSnapshot {
    active: bool,
    current_revision_id: Option<String>,
    blocks: Option<Vec<(u32, String)>>,
}

impl ProjectSession {
    fn load_raw_notes(
        &self,
        project_id: &str,
        only_id: Option<&str>,
    ) -> CoreResult<Vec<AdvisoryNote>> {
        self.database.with_reader(|connection| {
            let mut notes: Vec<AdvisoryNote> = Vec::new();
            if let Some(note_id) = only_id {
                let note = connection
                    .query_row(
                        &format!(
                            "SELECT {NOTE_COLUMNS} FROM advisory_notes
                             WHERE id = ?1 AND project_id = ?2;"
                        ),
                        params![note_id, project_id],
                        note_from_row,
                    )
                    .optional()?;
                if let Some(note) = note {
                    notes.push(note);
                }
            } else {
                let mut statement = connection.prepare(&format!(
                    "SELECT {NOTE_COLUMNS} FROM advisory_notes
                     WHERE project_id = ?1 ORDER BY created_at DESC, id DESC LIMIT ?2;"
                ))?;
                let rows = statement.query_map(params![project_id, LIST_LIMIT], note_from_row)?;
                for note in rows {
                    notes.push(note?);
                }
            }
            let mut anchor_statement = connection.prepare(&format!(
                "SELECT {ANCHOR_COLUMNS} FROM advisory_note_anchors
                 WHERE project_id = ?1 AND note_id = ?2 ORDER BY ordinal ASC;"
            ))?;
            for note in &mut notes {
                let anchors = anchor_statement
                    .query_map(params![project_id, note.id], anchor_from_row)?
                    .collect::<Result<Vec<_>, _>>()?;
                note.anchors = anchors;
            }
            Ok(notes)
        })
    }

    fn document_snapshot(&self, project_id: &str, document_id: &str) -> Option<DocumentSnapshot> {
        let (status, current_revision_id): (String, Option<String>) = self
            .database
            .with_reader(|connection| {
                Ok(connection
                    .query_row(
                        "SELECT status, current_revision_id FROM documents
                         WHERE id = ?1 AND project_id = ?2;",
                        params![document_id, project_id],
                        |row| Ok((row.get(0)?, row.get(1)?)),
                    )
                    .optional()?)
            })
            .ok()
            .flatten()?;
        let mut blocks = None;
        if status == "active"
            && let Some(revision_id) = current_revision_id.as_deref()
        {
            let storage_path: Option<String> = self
                .database
                .with_reader(|connection| {
                    Ok(connection
                        .query_row(
                            "SELECT storage_path FROM revisions
                             WHERE id = ?1 AND project_id = ?2 AND document_id = ?3;",
                            params![revision_id, project_id, document_id],
                            |row| row.get(0),
                        )
                        .optional()?)
                })
                .ok()
                .flatten();
            if let Some(storage_path) = storage_path
                && let Ok(envelope) = read_revision(&self.paths, &storage_path, document_id)
            {
                let parsed = committed_blocks(&envelope.content)
                    .into_iter()
                    .map(|block| (block.index as u32, block.text))
                    .collect();
                blocks = Some(parsed);
            }
        }
        Some(DocumentSnapshot {
            active: status == "active",
            current_revision_id,
            blocks,
        })
    }

    fn record_anchor_active(&self, project_id: &str, kind: &str, record_id: &str) -> bool {
        let sql = match kind {
            "entity" => {
                "SELECT EXISTS(SELECT 1 FROM entities WHERE id = ?1 AND project_id = ?2 AND status = 'active')"
            }
            "fact" => {
                "SELECT EXISTS(SELECT 1 FROM narrative_facts WHERE id = ?1 AND project_id = ?2 AND review_status NOT IN ('rejected', 'superseded'))"
            }
            "relationship" => {
                "SELECT EXISTS(SELECT 1 FROM relationships WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL AND review_status NOT IN ('rejected', 'superseded'))"
            }
            "scene" => {
                "SELECT EXISTS(SELECT 1 FROM scenes WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL AND review_status NOT IN ('rejected', 'superseded'))"
            }
            "event" => {
                "SELECT EXISTS(SELECT 1 FROM events WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL AND review_status NOT IN ('rejected', 'superseded'))"
            }
            "character_profile" => {
                "SELECT EXISTS(SELECT 1 FROM character_profiles WHERE id = ?1 AND project_id = ?2)"
            }
            "character_state" => {
                "SELECT EXISTS(SELECT 1 FROM character_states WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL)"
            }
            "character_knowledge" => {
                "SELECT EXISTS(SELECT 1 FROM character_knowledge WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL AND review_status NOT IN ('rejected', 'superseded'))"
            }
            "reader_reveal" => {
                "SELECT EXISTS(SELECT 1 FROM reader_reveals WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL)"
            }
            "continuity_finding" => {
                "SELECT EXISTS(SELECT 1 FROM continuity_findings WHERE id = ?1 AND project_id = ?2 AND status IN ('possible', 'likely'))"
            }
            "meaning_record" => {
                "SELECT EXISTS(SELECT 1 FROM meaning_records WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL AND review_status NOT IN ('rejected', 'superseded'))"
            }
            "editorial_signal" => {
                "SELECT EXISTS(SELECT 1 FROM editorial_signals WHERE id = ?1 AND project_id = ?2 AND status = 'open')"
            }
            _ => return false,
        };
        self.database
            .with_reader(|connection| {
                Ok(
                    connection.query_row(sql, params![record_id, project_id], |row| {
                        row.get::<_, i64>(0)
                    })?,
                )
            })
            .map(|value| value == 1)
            .unwrap_or(false)
    }

    fn enrich_anchor_states(&self, project_id: &str, notes: &mut [AdvisoryNote]) {
        let mut documents: HashMap<String, Option<DocumentSnapshot>> = HashMap::new();
        let mut records: HashMap<(String, String), bool> = HashMap::new();
        for note in notes {
            for anchor in &mut note.anchors {
                match anchor.kind {
                    AdvisoryAnchorKind::Manuscript => {
                        let (Some(document_id), Some(revision_id), Some(block_index)) = (
                            anchor.document_id.as_deref(),
                            anchor.revision_id.as_deref(),
                            anchor.block_index,
                        ) else {
                            anchor.state = AdvisoryAnchorState::Stale;
                            anchor.stale_reason = Some(MANUSCRIPT_MISSING.to_string());
                            continue;
                        };
                        let snapshot = documents
                            .entry(document_id.to_string())
                            .or_insert_with(|| self.document_snapshot(project_id, document_id));
                        let Some(snapshot) = snapshot.as_ref() else {
                            anchor.state = AdvisoryAnchorState::Stale;
                            anchor.stale_reason = Some(MANUSCRIPT_CHANGED.to_string());
                            continue;
                        };
                        if !snapshot.active
                            || snapshot.current_revision_id.as_deref() != Some(revision_id)
                        {
                            anchor.state = AdvisoryAnchorState::Stale;
                            anchor.stale_reason = Some(MANUSCRIPT_CHANGED.to_string());
                            continue;
                        }
                        match snapshot.blocks.as_ref() {
                            None => {
                                anchor.state = AdvisoryAnchorState::Stale;
                                anchor.stale_reason = Some(MANUSCRIPT_UNCHECKED.to_string());
                            }
                            Some(blocks) => {
                                let expected = anchor.excerpt_hash.as_deref().unwrap_or_default();
                                let matches = blocks.iter().any(|(index, text)| {
                                    *index == block_index && sha256_hex(text.as_bytes()) == expected
                                });
                                if matches {
                                    anchor.state = AdvisoryAnchorState::Current;
                                    anchor.stale_reason = None;
                                } else {
                                    anchor.state = AdvisoryAnchorState::Stale;
                                    anchor.stale_reason = Some(MANUSCRIPT_MISSING.to_string());
                                }
                            }
                        }
                    }
                    AdvisoryAnchorKind::Record => {
                        let (Some(kind), Some(record_id)) =
                            (anchor.record_kind.as_deref(), anchor.record_id.as_deref())
                        else {
                            anchor.state = AdvisoryAnchorState::Stale;
                            anchor.stale_reason = Some(RECORD_CHANGED.to_string());
                            continue;
                        };
                        let key = (kind.to_string(), record_id.to_string());
                        let active = *records.entry(key).or_insert_with(|| {
                            self.record_anchor_active(project_id, kind, record_id)
                        });
                        if active {
                            anchor.state = AdvisoryAnchorState::Current;
                            anchor.stale_reason = None;
                        } else {
                            anchor.state = AdvisoryAnchorState::Stale;
                            anchor.stale_reason = Some(RECORD_CHANGED.to_string());
                        }
                    }
                }
            }
        }
    }

    fn load_advisory_notes_with_state(
        &self,
        project_id: &str,
        only_id: Option<&str>,
    ) -> CoreResult<Vec<AdvisoryNote>> {
        let mut notes = self.load_raw_notes(project_id, only_id)?;
        self.enrich_anchor_states(project_id, &mut notes);
        Ok(notes)
    }

    pub fn list_advisory_notes(&self) -> CoreResult<AdvisoryNoteList> {
        let project_id = self.manifest.project_id.to_string();
        let notes = self.load_advisory_notes_with_state(&project_id, None)?;
        Ok(AdvisoryNoteList { notes })
    }

    pub fn set_advisory_note_status(
        &self,
        note_id: &str,
        status: AdvisoryNoteStatus,
    ) -> CoreResult<AdvisoryNote> {
        let project_id = self.manifest.project_id.to_string();
        let existing = self
            .load_raw_notes(&project_id, Some(note_id))?
            .into_iter()
            .next()
            .ok_or_else(|| {
                CoreError::Validation(
                    "That advisory note is not available in this project.".to_string(),
                )
            })?;
        if existing.status == status {
            let mut notes = vec![existing];
            self.enrich_anchor_states(&project_id, &mut notes);
            return Ok(notes.remove(0));
        }
        let now = now_rfc3339();
        let decided_at = if status == AdvisoryNoteStatus::Open {
            None
        } else {
            Some(now.clone())
        };
        self.database.with_writer(|connection| {
            connection.execute(
                "UPDATE advisory_notes
                 SET status = ?3, updated_at = ?4, decided_at = ?5
                 WHERE id = ?1 AND project_id = ?2;",
                params![note_id, project_id, status.as_str(), now, decided_at],
            )?;
            Ok(())
        })?;
        self.record_audit(
            "advisory_note.status_changed",
            Some("advisory_note"),
            Some(note_id),
            serde_json::json!({
                "previousStatus": existing.status.as_str(),
                "status": status.as_str(),
            }),
        )?;
        let mut notes = self.load_advisory_notes_with_state(&project_id, Some(note_id))?;
        notes.pop().ok_or_else(|| {
            CoreError::Validation(
                "That advisory note is not available in this project.".to_string(),
            )
        })
    }
}

#[cfg(test)]
#[path = "advisory_notes_tests.rs"]
mod tests;

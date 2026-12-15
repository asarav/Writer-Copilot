//! Shared read model over the derived review queues.
//!
//! The queue never writes review state. It normalizes the existing mention,
//! proposal, and dialogue tables, then loads the full record for the existing
//! type-specific review dialogs.

use rusqlite::{Connection, Row, params};
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

use crate::application::project_service::ProjectSession;
use crate::domain::error::{CoreError, CoreResult};
use crate::dto::{
    ReviewQueueCounts, ReviewQueueInput, ReviewQueueItem, ReviewQueueKind, ReviewQueueResponse,
    ReviewQueueStatus,
};

const DEFAULT_LIMIT: u32 = 50;
const MAX_LIMIT: u32 = 100;
const MAX_AGE_DAYS: u32 = 3650;

struct QueueRow {
    kind: String,
    id: String,
    document_id: String,
    document_title: String,
    revision_id: String,
    revision_number: u32,
    block_index: u32,
    char_start: Option<u32>,
    char_end: Option<u32>,
    surface: String,
    excerpt: String,
    review_note: String,
    created_at: String,
    reviewed_at: Option<String>,
    status: String,
}

impl ProjectSession {
    pub fn list_review_queue(&self, input: ReviewQueueInput) -> CoreResult<ReviewQueueResponse> {
        let project_id = self.manifest.project_id.to_string();
        let limit = input.limit.unwrap_or(DEFAULT_LIMIT).clamp(1, MAX_LIMIT);
        let offset = input.offset.unwrap_or(0);
        let document_id = input.document_id.filter(|value| !value.trim().is_empty());
        let status = input.status;
        let status_text = status.map(ReviewQueueStatus::as_str);
        let cutoff = match input.older_than_days {
            Some(days) if days > MAX_AGE_DAYS => {
                return Err(CoreError::Validation(
                    "The age filter must be 3650 days or less.".to_string(),
                ));
            }
            Some(days) => Some(
                (OffsetDateTime::now_utc() - time::Duration::days(i64::from(days)))
                    .format(&Rfc3339)
                    .map_err(|_| {
                        CoreError::Validation("Could not build the age filter.".to_string())
                    })?,
            ),
            None => None,
        };

        let (include_mentions, include_scenes, include_events, include_dialogue) =
            kind_flags(&input.kinds);

        let (rows, total, counts) = self.database.with_reader(|connection| {
            let counts = read_counts(
                connection,
                &project_id,
                include_mentions,
                include_scenes,
                include_events,
                include_dialogue,
                document_id.as_deref(),
                cutoff.as_deref(),
            )?;
            let total = read_total(
                connection,
                &project_id,
                include_mentions,
                include_scenes,
                include_events,
                include_dialogue,
                document_id.as_deref(),
                cutoff.as_deref(),
                status_text,
            )?;
            let rows = read_page(
                connection,
                &project_id,
                include_mentions,
                include_scenes,
                include_events,
                include_dialogue,
                document_id.as_deref(),
                cutoff.as_deref(),
                status_text,
                limit,
                offset,
            )?;
            Ok((rows, total, counts))
        })?;

        let mut items = Vec::with_capacity(rows.len());
        for row in rows {
            let kind = parse_kind(&row.kind)?;
            let status = parse_status(&row.status)?;
            let mention = if kind == ReviewQueueKind::Mention {
                Some(self.get_entity_mention(&row.id)?)
            } else {
                None
            };
            let proposal = if matches!(kind, ReviewQueueKind::Scene | ReviewQueueKind::Event) {
                Some(self.get_scene_event_proposal(&row.id)?)
            } else {
                None
            };
            let dialogue = if kind == ReviewQueueKind::Dialogue {
                Some(self.get_dialogue_attribution(&row.id)?)
            } else {
                None
            };
            items.push(ReviewQueueItem {
                kind,
                status,
                id: row.id,
                document_id: row.document_id,
                document_title: row.document_title,
                revision_id: row.revision_id,
                revision_number: row.revision_number,
                block_index: row.block_index,
                char_start: row.char_start,
                char_end: row.char_end,
                surface: row.surface,
                excerpt: row.excerpt,
                review_note: row.review_note,
                created_at: row.created_at,
                reviewed_at: row.reviewed_at,
                mention,
                proposal,
                dialogue,
            });
        }

        Ok(ReviewQueueResponse {
            items,
            total,
            limit,
            offset,
            counts,
        })
    }
}

fn kind_flags(kinds: &[ReviewQueueKind]) -> (bool, bool, bool, bool) {
    if kinds.is_empty() {
        return (true, true, true, true);
    }
    (
        kinds.contains(&ReviewQueueKind::Mention),
        kinds.contains(&ReviewQueueKind::Scene),
        kinds.contains(&ReviewQueueKind::Event),
        kinds.contains(&ReviewQueueKind::Dialogue),
    )
}

fn normalized_rows() -> &'static str {
    "SELECT 'mention' AS kind, m.id, m.document_id, d.title AS document_title,
            m.revision_id, r.revision_number, m.block_index, m.char_start, m.char_end,
            m.surface, m.excerpt, m.review_note, m.created_at, m.reviewed_at,
            CASE m.status
              WHEN 'confirmed' THEN 'confirmed'
              WHEN 'rejected' THEN 'rejected'
              WHEN 'ambiguous' THEN 'ambiguous'
              ELSE 'needs_review'
            END AS status,
            d.position AS document_position
     FROM entity_mentions m
     JOIN documents d ON d.id = m.document_id AND d.project_id = m.project_id
     JOIN revisions r ON r.id = m.revision_id AND r.project_id = m.project_id
     WHERE m.project_id = ?1 AND d.status = 'active'
       AND m.revision_id = d.current_revision_id
     UNION ALL
     SELECT 'scene', s.id, s.document_id, d.title, s.revision_id, r.revision_number,
            s.start_block, NULL, NULL, s.title, s.excerpt, s.review_note,
            s.created_at, s.reviewed_at,
            CASE s.status
              WHEN 'confirmed' THEN 'confirmed'
              WHEN 'rejected' THEN 'rejected'
              ELSE 'needs_review'
            END,
            d.position
     FROM scene_proposals s
     JOIN documents d ON d.id = s.document_id AND d.project_id = s.project_id
     JOIN revisions r ON r.id = s.revision_id AND r.project_id = s.project_id
     WHERE s.project_id = ?1 AND d.status = 'active'
       AND s.revision_id = d.current_revision_id
     UNION ALL
     SELECT 'event', e.id, e.document_id, d.title, e.revision_id, r.revision_number,
            e.block_index, e.char_start, e.char_end, e.title, e.excerpt, e.review_note,
            e.created_at, e.reviewed_at,
            CASE e.status
              WHEN 'confirmed' THEN 'confirmed'
              WHEN 'rejected' THEN 'rejected'
              ELSE 'needs_review'
            END,
            d.position
     FROM event_proposals e
     JOIN documents d ON d.id = e.document_id AND d.project_id = e.project_id
     JOIN revisions r ON r.id = e.revision_id AND r.project_id = e.project_id
     WHERE e.project_id = ?1 AND d.status = 'active'
       AND e.revision_id = d.current_revision_id
     UNION ALL
     SELECT 'dialogue', a.id, a.document_id, d.title, a.revision_id, r.revision_number,
            a.block_index, a.quote_char_start, a.quote_char_end, a.quote_text, a.excerpt,
            a.review_note, a.created_at, a.reviewed_at,
            CASE a.status
              WHEN 'confirmed' THEN 'confirmed'
              WHEN 'rejected' THEN 'rejected'
              WHEN 'ambiguous' THEN 'ambiguous'
              ELSE 'needs_review'
            END,
            d.position
     FROM dialogue_attributions a
     JOIN documents d ON d.id = a.document_id AND d.project_id = a.project_id
     JOIN revisions r ON r.id = a.revision_id AND r.project_id = a.project_id
     WHERE a.project_id = ?1 AND d.status = 'active'
       AND a.revision_id = d.current_revision_id"
}

fn filter_sql() -> &'static str {
    "WHERE (?2 = 1 OR q.kind <> 'mention')
       AND (?3 = 1 OR q.kind <> 'scene')
       AND (?4 = 1 OR q.kind <> 'event')
       AND (?5 = 1 OR q.kind <> 'dialogue')
       AND (?6 IS NULL OR q.document_id = ?6)
       AND (?7 IS NULL OR q.created_at <= ?7)"
}

fn status_sql() -> &'static str {
    "AND (
       ?8 IS NULL
       OR (?8 = 'needs_review' AND q.status IN ('needs_review', 'ambiguous'))
       OR q.status = ?8
     )"
}

#[allow(clippy::too_many_arguments)]
fn read_counts(
    connection: &Connection,
    project_id: &str,
    include_mentions: bool,
    include_scenes: bool,
    include_events: bool,
    include_dialogue: bool,
    document_id: Option<&str>,
    cutoff: Option<&str>,
) -> CoreResult<ReviewQueueCounts> {
    let sql = format!(
        "SELECT q.status, COUNT(*) FROM ({}) q {} GROUP BY q.status;",
        normalized_rows(),
        filter_sql()
    );
    let mut statement = connection.prepare(&sql)?;
    let rows = statement.query_map(
        params![
            project_id,
            include_mentions,
            include_scenes,
            include_events,
            include_dialogue,
            document_id,
            cutoff
        ],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?)),
    )?;
    let mut counts = ReviewQueueCounts::default();
    for row in rows {
        let (status, count) = row?;
        let count = u32::try_from(count).unwrap_or(u32::MAX);
        match status.as_str() {
            "needs_review" => counts.needs_review += count,
            "ambiguous" => {
                counts.ambiguous += count;
                counts.needs_review += count;
            }
            "confirmed" => counts.confirmed += count,
            "rejected" => counts.rejected += count,
            _ => {}
        }
    }
    Ok(counts)
}

#[allow(clippy::too_many_arguments)]
fn read_total(
    connection: &Connection,
    project_id: &str,
    include_mentions: bool,
    include_scenes: bool,
    include_events: bool,
    include_dialogue: bool,
    document_id: Option<&str>,
    cutoff: Option<&str>,
    status: Option<&str>,
) -> CoreResult<u32> {
    let sql = format!(
        "SELECT COUNT(*) FROM ({}) q {} {};",
        normalized_rows(),
        filter_sql(),
        status_sql()
    );
    let total: i64 = connection.query_row(
        &sql,
        params![
            project_id,
            include_mentions,
            include_scenes,
            include_events,
            include_dialogue,
            document_id,
            cutoff,
            status
        ],
        |row| row.get(0),
    )?;
    Ok(u32::try_from(total).unwrap_or(u32::MAX))
}

#[allow(clippy::too_many_arguments)]
fn read_page(
    connection: &Connection,
    project_id: &str,
    include_mentions: bool,
    include_scenes: bool,
    include_events: bool,
    include_dialogue: bool,
    document_id: Option<&str>,
    cutoff: Option<&str>,
    status: Option<&str>,
    limit: u32,
    offset: u32,
) -> CoreResult<Vec<QueueRow>> {
    let sql = format!(
        "SELECT q.kind, q.id, q.document_id, q.document_title, q.revision_id,
                q.revision_number, q.block_index, q.char_start, q.char_end, q.surface,
                q.excerpt, q.review_note, q.created_at, q.reviewed_at, q.status
         FROM ({}) q {} {}
         ORDER BY q.document_position, q.block_index, COALESCE(q.char_start, 0), q.kind, q.id
         LIMIT ?9 OFFSET ?10;",
        normalized_rows(),
        filter_sql(),
        status_sql()
    );
    let mut statement = connection.prepare(&sql)?;
    let rows = statement
        .query_map(
            params![
                project_id,
                include_mentions,
                include_scenes,
                include_events,
                include_dialogue,
                document_id,
                cutoff,
                status,
                limit,
                offset
            ],
            read_row,
        )?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

fn read_row(row: &Row<'_>) -> rusqlite::Result<QueueRow> {
    Ok(QueueRow {
        kind: row.get(0)?,
        id: row.get(1)?,
        document_id: row.get(2)?,
        document_title: row.get(3)?,
        revision_id: row.get(4)?,
        revision_number: count_u32(row, 5)?,
        block_index: count_u32(row, 6)?,
        char_start: optional_u32(row, 7)?,
        char_end: optional_u32(row, 8)?,
        surface: row.get(9)?,
        excerpt: row.get(10)?,
        review_note: row.get(11)?,
        created_at: row.get(12)?,
        reviewed_at: row.get(13)?,
        status: row.get(14)?,
    })
}

fn count_u32(row: &Row<'_>, index: usize) -> rusqlite::Result<u32> {
    let value: i64 = row.get(index)?;
    Ok(u32::try_from(value).unwrap_or(u32::MAX))
}

fn optional_u32(row: &Row<'_>, index: usize) -> rusqlite::Result<Option<u32>> {
    let value: Option<i64> = row.get(index)?;
    Ok(value.map(|value| u32::try_from(value).unwrap_or(u32::MAX)))
}

fn parse_kind(value: &str) -> CoreResult<ReviewQueueKind> {
    match value {
        "mention" => Ok(ReviewQueueKind::Mention),
        "scene" => Ok(ReviewQueueKind::Scene),
        "event" => Ok(ReviewQueueKind::Event),
        "dialogue" => Ok(ReviewQueueKind::Dialogue),
        _ => Err(CoreError::Validation(
            "The review queue contains an unknown record kind.".to_string(),
        )),
    }
}

fn parse_status(value: &str) -> CoreResult<ReviewQueueStatus> {
    match value {
        "needs_review" => Ok(ReviewQueueStatus::NeedsReview),
        "ambiguous" => Ok(ReviewQueueStatus::Ambiguous),
        "confirmed" => Ok(ReviewQueueStatus::Confirmed),
        "rejected" => Ok(ReviewQueueStatus::Rejected),
        _ => Err(CoreError::Validation(
            "The review queue contains an unknown status.".to_string(),
        )),
    }
}

#[cfg(test)]
mod tests;

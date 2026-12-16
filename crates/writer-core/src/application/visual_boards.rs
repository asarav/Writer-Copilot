//! Author-curated visual canon boards and mood boards.

use rusqlite::{Connection, OptionalExtension, Row, Transaction, params};

use crate::application::project_service::ProjectSession;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::{VisualBoardId, VisualBoardItemId};
use crate::domain::project::now_rfc3339;
use crate::domain::visual_assets::{
    VisualAssetLifecycleStatus, VisualAssetPublicationStatus, VisualAssetType,
};
use crate::domain::visual_boards::{
    MAX_BOARD_ITEMS, VisualBoardItemSize, VisualBoardItemType, VisualBoardKind,
    validate_board_description, validate_board_group_label, validate_board_item_note,
    validate_board_title,
};
use crate::dto::{
    AddVisualBoardItemInput, CreateVisualBoardInput, MoveVisualBoardItemInput,
    UpdateVisualBoardInput, UpdateVisualBoardItemInput, VisualBoard, VisualBoardAssetRef,
    VisualBoardItem,
};

struct BoardRow {
    id: String,
    title: String,
    description: String,
    board_kind: String,
    created_at: String,
    updated_at: String,
}

struct BoardItemRow {
    id: String,
    item_type: String,
    target_id: String,
    size: String,
    group_label: Option<String>,
    note: String,
    sort_order: i64,
}

struct ResolvedTarget {
    title: String,
    excerpt: String,
    archived: bool,
    unavailable: bool,
    asset: Option<VisualBoardAssetRef>,
}

fn read_board_row(row: &Row<'_>) -> rusqlite::Result<BoardRow> {
    Ok(BoardRow {
        id: row.get(0)?,
        title: row.get(1)?,
        description: row.get(2)?,
        board_kind: row.get(3)?,
        created_at: row.get(4)?,
        updated_at: row.get(5)?,
    })
}

fn excerpt_from(value: &str) -> String {
    let normalized = value.split_whitespace().collect::<Vec<_>>().join(" ");
    if normalized.chars().count() <= 240 {
        return normalized;
    }
    let mut shortened: String = normalized.chars().take(239).collect();
    shortened.push('…');
    shortened
}

fn missing_target() -> ResolvedTarget {
    ResolvedTarget {
        title: "Unavailable record".to_string(),
        excerpt: "This record is no longer available in the project.".to_string(),
        archived: false,
        unavailable: true,
        asset: None,
    }
}

fn resolve_target(
    connection: &Connection,
    project_id: &str,
    item_type: VisualBoardItemType,
    target_id: &str,
    project_root: &std::path::Path,
) -> CoreResult<ResolvedTarget> {
    match item_type {
        VisualBoardItemType::VisualAsset => {
            let row = connection
                .query_row(
                    "SELECT title, asset_type, lifecycle_status, publication_status,
                            description, alt_text, file_path
                     FROM visual_assets
                     WHERE id = ?1 AND project_id = ?2;",
                    params![target_id, project_id],
                    |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, String>(2)?,
                            row.get::<_, String>(3)?,
                            row.get::<_, String>(4)?,
                            row.get::<_, Option<String>>(5)?,
                            row.get::<_, String>(6)?,
                        ))
                    },
                )
                .optional()?;
            let Some((title, asset_type, lifecycle, publication, description, alt_text, file_path)) =
                row
            else {
                return Ok(missing_target());
            };
            Ok(ResolvedTarget {
                title,
                excerpt: excerpt_from(&description),
                archived: false,
                unavailable: false,
                asset: Some(VisualBoardAssetRef {
                    asset_type: VisualAssetType::parse(&asset_type)?,
                    lifecycle_status: VisualAssetLifecycleStatus::parse(&lifecycle)?,
                    publication_status: VisualAssetPublicationStatus::parse(&publication)?,
                    file_available: project_root.join(file_path).is_file(),
                    alt_text,
                }),
            })
        }
        VisualBoardItemType::Entity => {
            let row = connection
                .query_row(
                    "SELECT name, description, status FROM entities
                     WHERE id = ?1 AND project_id = ?2;",
                    params![target_id, project_id],
                    |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, String>(2)?,
                        ))
                    },
                )
                .optional()?;
            let Some((title, description, status)) = row else {
                return Ok(missing_target());
            };
            Ok(ResolvedTarget {
                title,
                excerpt: excerpt_from(&description),
                archived: status != "active",
                unavailable: false,
                asset: None,
            })
        }
        VisualBoardItemType::Scene => {
            let row = connection
                .query_row(
                    "SELECT title, summary, archived_at FROM scenes
                     WHERE id = ?1 AND project_id = ?2;",
                    params![target_id, project_id],
                    |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, Option<String>>(2)?,
                        ))
                    },
                )
                .optional()?;
            let Some((title, summary, archived_at)) = row else {
                return Ok(missing_target());
            };
            Ok(ResolvedTarget {
                title,
                excerpt: excerpt_from(&summary),
                archived: archived_at.is_some(),
                unavailable: false,
                asset: None,
            })
        }
        VisualBoardItemType::Event => {
            let row = connection
                .query_row(
                    "SELECT title, summary, archived_at FROM events
                     WHERE id = ?1 AND project_id = ?2;",
                    params![target_id, project_id],
                    |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, Option<String>>(2)?,
                        ))
                    },
                )
                .optional()?;
            let Some((title, summary, archived_at)) = row else {
                return Ok(missing_target());
            };
            Ok(ResolvedTarget {
                title,
                excerpt: excerpt_from(&summary),
                archived: archived_at.is_some(),
                unavailable: false,
                asset: None,
            })
        }
        VisualBoardItemType::MeaningRecord => {
            let row = connection
                .query_row(
                    "SELECT title, statement, archived_at FROM meaning_records
                     WHERE id = ?1 AND project_id = ?2;",
                    params![target_id, project_id],
                    |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, Option<String>>(2)?,
                        ))
                    },
                )
                .optional()?;
            let Some((title, statement, archived_at)) = row else {
                return Ok(missing_target());
            };
            Ok(ResolvedTarget {
                title,
                excerpt: excerpt_from(&statement),
                archived: archived_at.is_some(),
                unavailable: false,
                asset: None,
            })
        }
    }
}

fn board_exists(
    transaction: &Transaction<'_>,
    project_id: &str,
    board_id: &str,
) -> CoreResult<String> {
    let kind = transaction
        .query_row(
            "SELECT board_kind FROM visual_boards WHERE id = ?1 AND project_id = ?2;",
            params![board_id, project_id],
            |row| row.get::<_, String>(0),
        )
        .optional()?;
    kind.ok_or_else(|| {
        CoreError::Validation("That board no longer exists in this project.".to_string())
    })
}

fn validate_target(
    transaction: &Transaction<'_>,
    project_id: &str,
    board_kind: &str,
    item_type: VisualBoardItemType,
    target_id: &str,
) -> CoreResult<()> {
    if target_id.trim().is_empty() {
        return Err(CoreError::Validation(
            "Choose an item before adding it to the board.".to_string(),
        ));
    }
    match item_type {
        VisualBoardItemType::VisualAsset => {
            let row = transaction
                .query_row(
                    "SELECT lifecycle_status FROM visual_assets
                     WHERE id = ?1 AND project_id = ?2;",
                    params![target_id, project_id],
                    |row| row.get::<_, String>(0),
                )
                .optional()?;
            let Some(lifecycle) = row else {
                return Err(CoreError::Validation(
                    "Choose a visual asset from this project.".to_string(),
                ));
            };
            let lifecycle = VisualAssetLifecycleStatus::parse(&lifecycle)?;
            if lifecycle.is_superseded() {
                return Err(CoreError::Validation(
                    "Superseded visual assets cannot be added to a board.".to_string(),
                ));
            }
            if board_kind == VisualBoardKind::Canon.as_str() && !lifecycle.is_approved() {
                return Err(CoreError::Validation(
                    "Only canon-approved visual assets can be added to a visual canon board."
                        .to_string(),
                ));
            }
        }
        VisualBoardItemType::Entity => {
            let row = transaction
                .query_row(
                    "SELECT status FROM entities WHERE id = ?1 AND project_id = ?2;",
                    params![target_id, project_id],
                    |row| row.get::<_, String>(0),
                )
                .optional()?;
            let Some(status) = row else {
                return Err(CoreError::Validation(
                    "Choose a story entity from this project.".to_string(),
                ));
            };
            if status != "active" {
                return Err(CoreError::Validation(
                    "Archived records cannot be added to a board.".to_string(),
                ));
            }
        }
        VisualBoardItemType::Scene => {
            let row = transaction
                .query_row(
                    "SELECT archived_at FROM scenes WHERE id = ?1 AND project_id = ?2;",
                    params![target_id, project_id],
                    |row| row.get::<_, Option<String>>(0),
                )
                .optional()?;
            let Some(archived_at) = row else {
                return Err(CoreError::Validation(
                    "Choose a scene from this project.".to_string(),
                ));
            };
            if archived_at.is_some() {
                return Err(CoreError::Validation(
                    "Archived records cannot be added to a board.".to_string(),
                ));
            }
        }
        VisualBoardItemType::Event => {
            let row = transaction
                .query_row(
                    "SELECT archived_at FROM events WHERE id = ?1 AND project_id = ?2;",
                    params![target_id, project_id],
                    |row| row.get::<_, Option<String>>(0),
                )
                .optional()?;
            let Some(archived_at) = row else {
                return Err(CoreError::Validation(
                    "Choose an event from this project.".to_string(),
                ));
            };
            if archived_at.is_some() {
                return Err(CoreError::Validation(
                    "Archived records cannot be added to a board.".to_string(),
                ));
            }
        }
        VisualBoardItemType::MeaningRecord => {
            let row = transaction
                .query_row(
                    "SELECT archived_at FROM meaning_records WHERE id = ?1 AND project_id = ?2;",
                    params![target_id, project_id],
                    |row| row.get::<_, Option<String>>(0),
                )
                .optional()?;
            let Some(archived_at) = row else {
                return Err(CoreError::Validation(
                    "Choose a meaning record from this project.".to_string(),
                ));
            };
            if archived_at.is_some() {
                return Err(CoreError::Validation(
                    "Archived records cannot be added to a board.".to_string(),
                ));
            }
        }
    }
    Ok(())
}

impl ProjectSession {
    fn load_boards(&self, filter_id: Option<&str>) -> CoreResult<Vec<VisualBoard>> {
        let project_id = self.manifest.project_id.to_string();
        let project_root = &self.paths.root;
        self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT id, title, description, board_kind, created_at, updated_at
                 FROM visual_boards
                 WHERE project_id = ?1
                 ORDER BY title COLLATE NOCASE ASC, created_at ASC, id ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id], read_board_row)?
                .collect::<Result<Vec<_>, _>>()?;
            let mut boards = Vec::new();
            for row in rows {
                if filter_id.is_some_and(|wanted| wanted != row.id) {
                    continue;
                }
                let mut item_statement = connection.prepare(
                    "SELECT id, item_type, target_id, size, group_label, note, sort_order
                     FROM visual_board_items
                     WHERE project_id = ?1 AND board_id = ?2
                     ORDER BY sort_order ASC, created_at ASC, id ASC;",
                )?;
                let item_rows = item_statement
                    .query_map(params![project_id, row.id], |item_row| {
                        Ok(BoardItemRow {
                            id: item_row.get(0)?,
                            item_type: item_row.get(1)?,
                            target_id: item_row.get(2)?,
                            size: item_row.get(3)?,
                            group_label: item_row.get(4)?,
                            note: item_row.get(5)?,
                            sort_order: item_row.get(6)?,
                        })
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                let mut items = Vec::with_capacity(item_rows.len());
                for item_row in item_rows {
                    let item_type = VisualBoardItemType::parse(&item_row.item_type)?;
                    let target = resolve_target(
                        connection,
                        &project_id,
                        item_type,
                        &item_row.target_id,
                        project_root,
                    )?;
                    items.push(VisualBoardItem {
                        id: item_row.id,
                        item_type,
                        target_id: item_row.target_id,
                        title: target.title,
                        excerpt: target.excerpt,
                        archived: target.archived,
                        unavailable: target.unavailable,
                        asset: target.asset,
                        size: VisualBoardItemSize::parse(&item_row.size)?,
                        group_label: item_row.group_label,
                        note: item_row.note,
                        sort_order: u32::try_from(item_row.sort_order).unwrap_or(0),
                    });
                }
                boards.push(VisualBoard {
                    id: row.id,
                    title: row.title,
                    description: row.description,
                    board_kind: VisualBoardKind::parse(&row.board_kind)?,
                    items,
                    created_at: row.created_at,
                    updated_at: row.updated_at,
                });
            }
            Ok(boards)
        })
    }

    pub fn list_visual_boards(&self) -> CoreResult<Vec<VisualBoard>> {
        self.load_boards(None)
    }

    fn load_board(&self, board_id: &str) -> CoreResult<VisualBoard> {
        self.load_boards(Some(board_id))?
            .into_iter()
            .next()
            .ok_or_else(|| {
                CoreError::Validation("That board no longer exists in this project.".to_string())
            })
    }

    pub fn create_visual_board(&self, input: CreateVisualBoardInput) -> CoreResult<VisualBoard> {
        let title = validate_board_title(&input.title)?;
        let description = validate_board_description(&input.description)?;
        let board_id = VisualBoardId::new().to_string();
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            transaction.execute(
                "INSERT INTO visual_boards
                    (id, project_id, title, description, board_kind, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6);",
                params![
                    board_id,
                    project_id,
                    title,
                    description,
                    input.board_kind.as_str(),
                    now
                ],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "visual_board.created",
            Some("visual_board"),
            Some(&board_id),
            serde_json::json!({
                "boardKind": input.board_kind.as_str(),
                "title": title
            }),
        );
        self.load_board(&board_id)
    }

    pub fn update_visual_board(&self, input: UpdateVisualBoardInput) -> CoreResult<VisualBoard> {
        let title = validate_board_title(&input.title)?;
        let description = validate_board_description(&input.description)?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let changed = transaction.execute(
                "UPDATE visual_boards
                 SET title = ?1, description = ?2, updated_at = ?3
                 WHERE id = ?4 AND project_id = ?5;",
                params![title, description, now, input.board_id, project_id],
            )?;
            if changed == 0 {
                return Err(CoreError::Validation(
                    "That board no longer exists in this project.".to_string(),
                ));
            }
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "visual_board.updated",
            Some("visual_board"),
            Some(&input.board_id),
            serde_json::json!({ "title": title }),
        );
        self.load_board(&input.board_id)
    }

    pub fn delete_visual_board(&self, board_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let title: String = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let title = transaction
                .query_row(
                    "SELECT title FROM visual_boards WHERE id = ?1 AND project_id = ?2;",
                    params![board_id, project_id],
                    |row| row.get(0),
                )
                .optional()?;
            let Some(title) = title else {
                return Err(CoreError::Validation(
                    "That board no longer exists in this project.".to_string(),
                ));
            };
            transaction.execute(
                "DELETE FROM visual_boards WHERE id = ?1 AND project_id = ?2;",
                params![board_id, project_id],
            )?;
            transaction.commit()?;
            Ok(title)
        })?;
        let _ = self.record_audit(
            "visual_board.deleted",
            Some("visual_board"),
            Some(board_id),
            serde_json::json!({ "title": title }),
        );
        Ok(())
    }

    pub fn add_visual_board_item(&self, input: AddVisualBoardItemInput) -> CoreResult<VisualBoard> {
        let target_id = input.target_id.trim().to_string();
        let group_label = validate_board_group_label(input.group_label.as_deref())?;
        let note = validate_board_item_note(&input.note)?;
        let item_id = VisualBoardItemId::new().to_string();
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let board_kind = board_exists(&transaction, &project_id, &input.board_id)?;
            validate_target(
                &transaction,
                &project_id,
                &board_kind,
                input.item_type,
                &target_id,
            )?;
            let item_count: i64 = transaction.query_row(
                "SELECT COUNT(*) FROM visual_board_items
                 WHERE board_id = ?1 AND project_id = ?2;",
                params![input.board_id, project_id],
                |row| row.get(0),
            )?;
            if item_count >= MAX_BOARD_ITEMS as i64 {
                return Err(CoreError::Validation(format!(
                    "A board can hold up to {MAX_BOARD_ITEMS} items."
                )));
            }
            let duplicate: Option<i64> = transaction
                .query_row(
                    "SELECT 1 FROM visual_board_items
                     WHERE board_id = ?1 AND project_id = ?2
                       AND item_type = ?3 AND target_id = ?4;",
                    params![
                        input.board_id,
                        project_id,
                        input.item_type.as_str(),
                        target_id
                    ],
                    |row| row.get(0),
                )
                .optional()?;
            if duplicate.is_some() {
                return Err(CoreError::Validation(
                    "That item is already on this board.".to_string(),
                ));
            }
            let next_order: i64 = transaction.query_row(
                "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM visual_board_items
                 WHERE board_id = ?1 AND project_id = ?2;",
                params![input.board_id, project_id],
                |row| row.get(0),
            )?;
            transaction.execute(
                "INSERT INTO visual_board_items
                    (id, project_id, board_id, item_type, target_id, size, group_label,
                     note, sort_order, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10);",
                params![
                    item_id,
                    project_id,
                    input.board_id,
                    input.item_type.as_str(),
                    target_id,
                    input.size.as_str(),
                    group_label,
                    note,
                    next_order,
                    now
                ],
            )?;
            transaction.execute(
                "UPDATE visual_boards SET updated_at = ?1 WHERE id = ?2 AND project_id = ?3;",
                params![now, input.board_id, project_id],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "visual_board.item_added",
            Some("visual_board"),
            Some(&input.board_id),
            serde_json::json!({
                "itemId": item_id,
                "itemType": input.item_type.as_str(),
                "targetId": target_id,
                "size": input.size.as_str()
            }),
        );
        self.load_board(&input.board_id)
    }

    pub fn update_visual_board_item(
        &self,
        input: UpdateVisualBoardItemInput,
    ) -> CoreResult<VisualBoard> {
        let group_label = validate_board_group_label(input.group_label.as_deref())?;
        let note = validate_board_item_note(&input.note)?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let board_id: String = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let board_id = transaction
                .query_row(
                    "SELECT board_id FROM visual_board_items
                     WHERE id = ?1 AND project_id = ?2;",
                    params![input.item_id, project_id],
                    |row| row.get::<_, String>(0),
                )
                .optional()?;
            let Some(board_id) = board_id else {
                return Err(CoreError::Validation(
                    "That board item no longer exists in this project.".to_string(),
                ));
            };
            transaction.execute(
                "UPDATE visual_board_items
                 SET size = ?1, group_label = ?2, note = ?3, updated_at = ?4
                 WHERE id = ?5 AND project_id = ?6;",
                params![
                    input.size.as_str(),
                    group_label,
                    note,
                    now,
                    input.item_id,
                    project_id
                ],
            )?;
            transaction.execute(
                "UPDATE visual_boards SET updated_at = ?1 WHERE id = ?2 AND project_id = ?3;",
                params![now, board_id, project_id],
            )?;
            transaction.commit()?;
            Ok(board_id)
        })?;
        let _ = self.record_audit(
            "visual_board.item_updated",
            Some("visual_board"),
            Some(&board_id),
            serde_json::json!({
                "itemId": input.item_id,
                "size": input.size.as_str()
            }),
        );
        self.load_board(&board_id)
    }

    pub fn move_visual_board_item(
        &self,
        input: MoveVisualBoardItemInput,
    ) -> CoreResult<VisualBoard> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let board_id: String = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let current = transaction
                .query_row(
                    "SELECT board_id, group_label, sort_order FROM visual_board_items
                     WHERE id = ?1 AND project_id = ?2;",
                    params![input.item_id, project_id],
                    |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, Option<String>>(1)?,
                            row.get::<_, i64>(2)?,
                        ))
                    },
                )
                .optional()?;
            let Some((board_id, group_label, sort_order)) = current else {
                return Err(CoreError::Validation(
                    "That board item no longer exists in this project.".to_string(),
                ));
            };
            let mut statement = if group_label.is_some() {
                transaction.prepare(
                    "SELECT id, sort_order FROM visual_board_items
                     WHERE board_id = ?1 AND project_id = ?2 AND group_label = ?3
                     ORDER BY sort_order ASC, created_at ASC, id ASC;",
                )?
            } else {
                transaction.prepare(
                    "SELECT id, sort_order FROM visual_board_items
                     WHERE board_id = ?1 AND project_id = ?2 AND group_label IS NULL
                     ORDER BY sort_order ASC, created_at ASC, id ASC;",
                )?
            };
            let entries = if let Some(label) = group_label.as_deref() {
                statement
                    .query_map(params![board_id, project_id, label], |row| {
                        Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
                    })?
                    .collect::<Result<Vec<_>, _>>()?
            } else {
                statement
                    .query_map(params![board_id, project_id], |row| {
                        Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
                    })?
                    .collect::<Result<Vec<_>, _>>()?
            };
            drop(statement);
            let index = entries
                .iter()
                .position(|(entry_id, _)| entry_id == &input.item_id)
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That board item no longer exists in this project.".to_string(),
                    )
                })?;
            let neighbor = match input.direction {
                crate::domain::visual_boards::VisualBoardMoveDirection::Earlier => {
                    if index == 0 {
                        return Err(CoreError::Validation(
                            "This item is already first in its group.".to_string(),
                        ));
                    }
                    &entries[index - 1]
                }
                crate::domain::visual_boards::VisualBoardMoveDirection::Later => {
                    if index + 1 >= entries.len() {
                        return Err(CoreError::Validation(
                            "This item is already last in its group.".to_string(),
                        ));
                    }
                    &entries[index + 1]
                }
            };
            transaction.execute(
                "UPDATE visual_board_items SET sort_order = ?1, updated_at = ?2
                 WHERE id = ?3 AND project_id = ?4;",
                params![neighbor.1, now, input.item_id, project_id],
            )?;
            transaction.execute(
                "UPDATE visual_board_items SET sort_order = ?1, updated_at = ?2
                 WHERE id = ?3 AND project_id = ?4;",
                params![sort_order, now, neighbor.0, project_id],
            )?;
            transaction.execute(
                "UPDATE visual_boards SET updated_at = ?1 WHERE id = ?2 AND project_id = ?3;",
                params![now, board_id, project_id],
            )?;
            transaction.commit()?;
            Ok(board_id)
        })?;
        let _ = self.record_audit(
            "visual_board.item_moved",
            Some("visual_board"),
            Some(&board_id),
            serde_json::json!({
                "itemId": input.item_id,
                "direction": input.direction.as_str()
            }),
        );
        self.load_board(&board_id)
    }

    pub fn remove_visual_board_item(&self, item_id: &str) -> CoreResult<VisualBoard> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let board_id: String = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let board_id = transaction
                .query_row(
                    "SELECT board_id FROM visual_board_items
                     WHERE id = ?1 AND project_id = ?2;",
                    params![item_id, project_id],
                    |row| row.get::<_, String>(0),
                )
                .optional()?;
            let Some(board_id) = board_id else {
                return Err(CoreError::Validation(
                    "That board item no longer exists in this project.".to_string(),
                ));
            };
            transaction.execute(
                "DELETE FROM visual_board_items WHERE id = ?1 AND project_id = ?2;",
                params![item_id, project_id],
            )?;
            transaction.execute(
                "UPDATE visual_boards SET updated_at = ?1 WHERE id = ?2 AND project_id = ?3;",
                params![now, board_id, project_id],
            )?;
            transaction.commit()?;
            Ok(board_id)
        })?;
        let _ = self.record_audit(
            "visual_board.item_removed",
            Some("visual_board"),
            Some(&board_id),
            serde_json::json!({ "itemId": item_id }),
        );
        self.load_board(&board_id)
    }
}
#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::Path;

    use rusqlite::params;

    use crate::application::ProjectService;
    use crate::domain::error::CoreError;
    use crate::domain::meaning::{MeaningRecordKind, MeaningTargetKind};
    use crate::domain::narrative::EntityKind;
    use crate::domain::visual_assets::{
        VisualAssetLifecycleStatus, VisualAssetPublicationStatus, VisualAssetType,
    };
    use crate::domain::visual_boards::{
        VisualBoardItemSize as DtoSize, VisualBoardItemType as DtoItemType, VisualBoardKind,
        VisualBoardMoveDirection,
    };
    use crate::domain::world_rules::WorldRuleCertainty;
    use crate::dto::{
        AddVisualBoardItemInput as AddInput, CommitRevisionInput, CreateBookInput,
        CreateDocumentInput, CreateEntityInput, CreateEventInput, CreateProjectInput,
        CreateSceneInput, CreateVisualBoardInput, ImportVisualAssetInput, MoveVisualBoardItemInput,
        NarrativeOrder, ReviewVisualAssetPublicationInput, SaveMeaningRecordInput,
        SaveMeaningTargetInput, SetVisualAssetLifecycleInput, UpdateVisualBoardInput,
        UpdateVisualBoardItemInput, VisualBoard,
    };

    struct BoardFixture {
        service: ProjectService,
        document_id: String,
        entity_id: String,
        second_entity_id: String,
        scene_id: String,
        event_id: String,
        meaning_id: String,
        approved_asset_id: String,
        production_asset_id: String,
        reference_asset_id: String,
        superseded_asset_id: String,
        project_path: String,
    }

    fn write_png(path: &Path) {
        fs::write(
            path,
            [
                0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D,
            ],
        )
        .expect("png fixture");
    }

    fn setup(directory: &Path, name: &str) -> BoardFixture {
        let service =
            ProjectService::new(directory.join("app-data"), "0.1.0-test").expect("service");
        let project = service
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
                    content_json: serde_json::json!({
                        "type": "doc",
                        "content": [
                            { "type": "paragraph", "content": [{ "type": "text", "text": "The tide went out." }] }
                        ]
                    })
                    .to_string(),
                    base_revision_id: None,
                    reason: "manual".to_string(),
                })
            })
            .expect("revision");
        let structure = service
            .with_session(|session| session.get_narrative_structure())
            .expect("structure");
        let frame_id = structure.default_frame_id;
        let entity = service
            .with_session(|session| {
                session.create_entity(CreateEntityInput {
                    name: "Saltmere".to_string(),
                    kind: EntityKind::Location,
                    description: Some("The harbour village.".to_string()),
                })
            })
            .expect("entity");
        let second_entity = service
            .with_session(|session| {
                session.create_entity(CreateEntityInput {
                    name: "Ivo Marrow".to_string(),
                    kind: EntityKind::Character,
                    description: Some("A mapmaker.".to_string()),
                })
            })
            .expect("second entity");
        let scene = service
            .with_session(|session| {
                session.create_scene(CreateSceneInput {
                    document_id: document.id.clone(),
                    revision_id: revision.id.clone(),
                    start_block: 0,
                    end_block: 0,
                    title: "The return".to_string(),
                    summary: Some("Mara comes home.".to_string()),
                    frame_id: frame_id.clone(),
                    timeline_id: None,
                    location_entity_id: Some(entity.id.clone()),
                    order: NarrativeOrder {
                        story_order: Some(1),
                        reveal_order: Some(1),
                        manuscript_order: Some(1),
                    },
                })
            })
            .expect("scene");
        let event = service
            .with_session(|session| {
                session.create_event(CreateEventInput {
                    title: "The boat returns".to_string(),
                    summary: Some("The sea gives back the boat.".to_string()),
                    frame_id: frame_id.clone(),
                    timeline_id: None,
                    location_entity_id: Some(entity.id.clone()),
                    time_label: Some("Dawn".to_string()),
                    valid_from: None,
                    valid_to: None,
                    order: NarrativeOrder {
                        story_order: Some(1),
                        reveal_order: Some(1),
                        manuscript_order: Some(1),
                    },
                })
            })
            .expect("event");
        let meaning = service
            .with_session(|session| {
                session.save_meaning_record(SaveMeaningRecordInput {
                    meaning_record_id: None,
                    kind: MeaningRecordKind::Theme,
                    title: "Homecoming".to_string(),
                    statement: "Return changes what home means.".to_string(),
                    labels: vec![],
                    frame_id: frame_id.clone(),
                    timeline_id: None,
                    valid_from: None,
                    valid_to: None,
                    certainty: WorldRuleCertainty::Likely,
                    targets: vec![SaveMeaningTargetInput {
                        kind: MeaningTargetKind::Scene,
                        id: scene.id.clone(),
                    }],
                })
            })
            .expect("meaning");
        let png = directory.join("sample.png");
        write_png(&png);
        let import = |title: &str, asset_type: VisualAssetType| {
            service
                .with_session(|session| {
                    session.import_visual_asset(ImportVisualAssetInput {
                        path: png.display().to_string(),
                        title: title.to_string(),
                        asset_type,
                        description: format!("{title} description."),
                        alt_text: Some(format!("{title} alt text.")),
                        source_url: None,
                        creator: None,
                        attribution: None,
                        license: None,
                        restrictions: None,
                        entity_ids: vec![],
                    })
                })
                .expect("asset")
                .id
        };
        let approved_asset_id = import("Approved plate", VisualAssetType::Character);
        let production_asset_id = import("Production plate", VisualAssetType::Location);
        let reference_asset_id = import("Reference plate", VisualAssetType::Map);
        let superseded_asset_id = import("Superseded plate", VisualAssetType::Object);
        service
            .with_session(|session| {
                session.set_visual_asset_lifecycle(SetVisualAssetLifecycleInput {
                    asset_id: approved_asset_id.clone(),
                    status: VisualAssetLifecycleStatus::Approved,
                })?;
                session.set_visual_asset_lifecycle(SetVisualAssetLifecycleInput {
                    asset_id: production_asset_id.clone(),
                    status: VisualAssetLifecycleStatus::Approved,
                })?;
                session.set_visual_asset_lifecycle(SetVisualAssetLifecycleInput {
                    asset_id: production_asset_id.clone(),
                    status: VisualAssetLifecycleStatus::ProductionReady,
                })?;
                session.set_visual_asset_lifecycle(SetVisualAssetLifecycleInput {
                    asset_id: superseded_asset_id.clone(),
                    status: VisualAssetLifecycleStatus::Approved,
                })?;
                session.review_visual_asset_publication(ReviewVisualAssetPublicationInput {
                    asset_id: superseded_asset_id.clone(),
                    status: VisualAssetPublicationStatus::Approved,
                    note: None,
                })?;
                session.set_visual_asset_lifecycle(SetVisualAssetLifecycleInput {
                    asset_id: superseded_asset_id.clone(),
                    status: VisualAssetLifecycleStatus::Published,
                })?;
                session.set_visual_asset_lifecycle(SetVisualAssetLifecycleInput {
                    asset_id: superseded_asset_id.clone(),
                    status: VisualAssetLifecycleStatus::Superseded,
                })?;
                Ok(())
            })
            .expect("lifecycle setup");
        BoardFixture {
            service,
            document_id: document.id.clone(),
            entity_id: entity.id,
            second_entity_id: second_entity.id,
            scene_id: scene.id,
            event_id: event.id,
            meaning_id: meaning.id,
            approved_asset_id,
            production_asset_id,
            reference_asset_id,
            superseded_asset_id,
            project_path: project.path,
        }
    }

    fn board_audit_events(fixture: &BoardFixture) -> Vec<String> {
        fixture
            .service
            .with_session(|session| {
                session.database.with_reader(|connection| {
                    let mut statement = connection.prepare(
                        "SELECT event_type FROM audit_events
                         WHERE entity_type = 'visual_board'
                         ORDER BY rowid ASC;",
                    )?;
                    let rows = statement
                        .query_map([], |row| row.get(0))?
                        .collect::<Result<Vec<String>, _>>()?;
                    Ok(rows)
                })
            })
            .expect("board audit events")
    }

    fn create_board(fixture: &BoardFixture, title: &str, kind: VisualBoardKind) -> VisualBoard {
        fixture
            .service
            .with_session(|session| {
                session.create_visual_board(CreateVisualBoardInput {
                    title: title.to_string(),
                    description: format!("{title} notes."),
                    board_kind: kind,
                })
            })
            .expect("create board")
    }

    fn add_item(
        fixture: &BoardFixture,
        board_id: &str,
        item_type: DtoItemType,
        target_id: &str,
        size: DtoSize,
        group: Option<&str>,
        note: &str,
    ) -> crate::domain::error::CoreResult<VisualBoard> {
        fixture.service.with_session(|session| {
            session.add_visual_board_item(AddInput {
                board_id: board_id.to_string(),
                item_type,
                target_id: target_id.to_string(),
                size,
                group_label: group.map(str::to_string),
                note: note.to_string(),
            })
        })
    }

    #[test]
    fn creates_lists_updates_deletes_and_isolates_boards() {
        let dir = tempfile::tempdir().expect("temp");
        let fixture = setup(dir.path(), "Board CRUD");
        let first = create_board(&fixture, "Zeta board", VisualBoardKind::Mood);
        let second = create_board(&fixture, "Alpha board", VisualBoardKind::Canon);

        let boards = fixture
            .service
            .with_session(|session| session.list_visual_boards())
            .expect("list");
        assert_eq!(
            boards
                .iter()
                .map(|board| board.title.as_str())
                .collect::<Vec<_>>(),
            vec!["Alpha board", "Zeta board"]
        );
        assert_eq!(boards[0].board_kind, VisualBoardKind::Canon);
        assert_eq!(boards[1].board_kind, VisualBoardKind::Mood);
        assert!(boards[0].items.is_empty());

        let blank = fixture.service.with_session(|session| {
            session.create_visual_board(CreateVisualBoardInput {
                title: "   ".to_string(),
                description: String::new(),
                board_kind: VisualBoardKind::Mood,
            })
        });
        assert!(
            matches!(blank, Err(CoreError::Validation(message)) if message == "Enter a board title before saving.")
        );

        let updated = fixture
            .service
            .with_session(|session| {
                session.update_visual_board(UpdateVisualBoardInput {
                    board_id: first.id.clone(),
                    title: "Renamed board".to_string(),
                    description: "Updated notes.".to_string(),
                })
            })
            .expect("update");
        assert_eq!(updated.title, "Renamed board");
        assert_eq!(updated.description, "Updated notes.");

        fixture
            .service
            .with_session(|session| session.delete_visual_board(&second.id))
            .expect("delete");
        let remaining = fixture
            .service
            .with_session(|session| session.list_visual_boards())
            .expect("list remaining");
        assert_eq!(remaining.len(), 1);
        assert_eq!(remaining[0].id, first.id);

        fixture
            .service
            .close_project()
            .expect("close first project");
        let other = fixture
            .service
            .create_project(CreateProjectInput {
                parent_directory: dir.path().display().to_string(),
                name: "Other project".to_string(),
            })
            .expect("other project");
        assert_ne!(other.path, fixture.project_path);
        let other_boards = fixture
            .service
            .with_session(|session| session.list_visual_boards())
            .expect("other boards");
        assert!(other_boards.is_empty());
        let other_board = create_board(&fixture, "Other board", VisualBoardKind::Mood);
        let cross_project_target = add_item(
            &fixture,
            &other_board.id,
            DtoItemType::Entity,
            &fixture.entity_id,
            DtoSize::Standard,
            None,
            "",
        );
        assert!(
            matches!(cross_project_target, Err(CoreError::Validation(message)) if message == "Choose a story entity from this project.")
        );
        let missing = fixture.service.with_session(|session| {
            session.update_visual_board(UpdateVisualBoardInput {
                board_id: first.id.clone(),
                title: "Cross project".to_string(),
                description: String::new(),
            })
        });
        assert!(
            matches!(missing, Err(CoreError::Validation(message)) if message == "That board no longer exists in this project.")
        );
        fixture
            .service
            .close_project()
            .expect("close other project");
        fixture
            .service
            .open_project(&fixture.project_path)
            .expect("reopen");
        let restored = fixture
            .service
            .with_session(|session| session.list_visual_boards())
            .expect("restored boards");
        assert_eq!(restored.len(), 1);
        assert_eq!(restored[0].id, first.id);
        assert_eq!(restored[0].title, "Renamed board");
        assert_eq!(
            board_audit_events(&fixture),
            vec![
                "visual_board.created",
                "visual_board.created",
                "visual_board.updated",
                "visual_board.deleted"
            ]
        );
    }

    #[test]
    fn adds_resolves_all_item_types_and_enforces_asset_and_archive_rules() {
        let dir = tempfile::tempdir().expect("temp");
        let fixture = setup(dir.path(), "Board items");
        let canon = create_board(&fixture, "Canon board", VisualBoardKind::Canon);
        let mood = create_board(&fixture, "Mood board", VisualBoardKind::Mood);

        let non_approved = add_item(
            &fixture,
            &canon.id,
            DtoItemType::VisualAsset,
            &fixture.reference_asset_id,
            DtoSize::Standard,
            None,
            "",
        );
        assert!(matches!(
            non_approved,
            Err(CoreError::Validation(message)) if message == "Only canon-approved visual assets can be added to a visual canon board."
        ));
        let superseded = add_item(
            &fixture,
            &mood.id,
            DtoItemType::VisualAsset,
            &fixture.superseded_asset_id,
            DtoSize::Standard,
            None,
            "",
        );
        assert!(
            matches!(superseded, Err(CoreError::Validation(message)) if message == "Superseded visual assets cannot be added to a board.")
        );

        let canon = add_item(
            &fixture,
            &canon.id,
            DtoItemType::VisualAsset,
            &fixture.approved_asset_id,
            DtoSize::Wide,
            Some("People"),
            "Approved reference.",
        )
        .expect("approved asset");
        let canon = add_item(
            &fixture,
            &canon.id,
            DtoItemType::VisualAsset,
            &fixture.production_asset_id,
            DtoSize::Standard,
            Some("Places"),
            "",
        )
        .expect("production asset");
        assert_eq!(canon.items.len(), 2);
        let asset_item = &canon.items[0];
        assert_eq!(asset_item.title, "Approved plate");
        assert_eq!(asset_item.excerpt, "Approved plate description.");
        assert_eq!(asset_item.size, DtoSize::Wide);
        assert_eq!(asset_item.group_label.as_deref(), Some("People"));
        assert_eq!(asset_item.note, "Approved reference.");
        let asset = asset_item.asset.as_ref().expect("asset ref");
        assert_eq!(asset.asset_type, VisualAssetType::Character);
        assert_eq!(asset.lifecycle_status, VisualAssetLifecycleStatus::Approved);
        assert_eq!(
            asset.publication_status,
            VisualAssetPublicationStatus::Unreviewed
        );
        assert!(asset.file_available);
        assert_eq!(asset.alt_text.as_deref(), Some("Approved plate alt text."));

        let mood = add_item(
            &fixture,
            &mood.id,
            DtoItemType::VisualAsset,
            &fixture.reference_asset_id,
            DtoSize::Standard,
            None,
            "",
        )
        .expect("exploratory asset");
        let exploratory = mood.items[0].asset.as_ref().expect("asset ref");
        assert_eq!(
            exploratory.lifecycle_status,
            VisualAssetLifecycleStatus::Reference
        );

        let mood = add_item(
            &fixture,
            &mood.id,
            DtoItemType::Entity,
            &fixture.entity_id,
            DtoSize::Standard,
            Some("Places"),
            "",
        )
        .expect("entity");
        assert_eq!(mood.items[1].title, "Saltmere");
        assert_eq!(mood.items[1].excerpt, "The harbour village.");
        assert!(mood.items[1].asset.is_none());

        let mood = add_item(
            &fixture,
            &mood.id,
            DtoItemType::Scene,
            &fixture.scene_id,
            DtoSize::Tall,
            Some("Story beats"),
            "",
        )
        .expect("scene");
        assert_eq!(mood.items[2].title, "The return");
        assert_eq!(mood.items[2].excerpt, "Mara comes home.");

        let mood = add_item(
            &fixture,
            &mood.id,
            DtoItemType::Event,
            &fixture.event_id,
            DtoSize::Standard,
            Some("Story beats"),
            "",
        )
        .expect("event");
        assert_eq!(mood.items[3].title, "The boat returns");

        let mood = add_item(
            &fixture,
            &mood.id,
            DtoItemType::MeaningRecord,
            &fixture.meaning_id,
            DtoSize::Standard,
            Some("Story beats"),
            "",
        )
        .expect("meaning");
        assert_eq!(mood.items[4].title, "Homecoming");
        assert_eq!(mood.items[4].excerpt, "Return changes what home means.");

        let duplicate = add_item(
            &fixture,
            &mood.id,
            DtoItemType::Scene,
            &fixture.scene_id,
            DtoSize::Standard,
            None,
            "",
        );
        assert!(
            matches!(duplicate, Err(CoreError::Validation(message)) if message == "That item is already on this board.")
        );

        let empty = add_item(
            &fixture,
            &mood.id,
            DtoItemType::Entity,
            "   ",
            DtoSize::Standard,
            None,
            "",
        );
        assert!(
            matches!(empty, Err(CoreError::Validation(message)) if message == "Choose an item before adding it to the board.")
        );
        let missing = add_item(
            &fixture,
            &mood.id,
            DtoItemType::Entity,
            "missing-target",
            DtoSize::Standard,
            None,
            "",
        );
        assert!(
            matches!(missing, Err(CoreError::Validation(message)) if message == "Choose a story entity from this project.")
        );

        fixture
            .service
            .with_session(|session| session.archive_entity(&fixture.second_entity_id))
            .expect("archive entity");
        let archived_add = add_item(
            &fixture,
            &mood.id,
            DtoItemType::Entity,
            &fixture.second_entity_id,
            DtoSize::Standard,
            None,
            "",
        );
        assert!(
            matches!(archived_add, Err(CoreError::Validation(message)) if message == "Archived records cannot be added to a board.")
        );

        let archived_mood = create_board(&fixture, "Archived reads", VisualBoardKind::Mood);
        let show = add_item(
            &fixture,
            &archived_mood.id,
            DtoItemType::Scene,
            &fixture.scene_id,
            DtoSize::Standard,
            None,
            "",
        )
        .expect("scene before archive");
        assert!(!show.items[0].archived);
        fixture
            .service
            .with_session(|session| session.archive_scene(&fixture.scene_id))
            .expect("archive scene");
        let after_archive = fixture
            .service
            .with_session(|session| session.list_visual_boards())
            .expect("list after archive");
        let archived_board = after_archive
            .iter()
            .find(|board| board.id == archived_mood.id)
            .expect("archived board");
        assert!(archived_board.items[0].archived);
        add_item(
            &fixture,
            &archived_mood.id,
            DtoItemType::Event,
            &fixture.event_id,
            DtoSize::Standard,
            None,
            "",
        )
        .expect("event before archive");
        add_item(
            &fixture,
            &archived_mood.id,
            DtoItemType::MeaningRecord,
            &fixture.meaning_id,
            DtoSize::Standard,
            None,
            "",
        )
        .expect("meaning before archive");
        fixture
            .service
            .with_session(|session| {
                session.archive_event(&fixture.event_id)?;
                session.archive_meaning_record(&fixture.meaning_id)
            })
            .expect("archive event and meaning");
        for (item_type, target_id) in [
            (DtoItemType::Event, fixture.event_id.as_str()),
            (DtoItemType::MeaningRecord, fixture.meaning_id.as_str()),
        ] {
            let rejected = add_item(
                &fixture,
                &archived_mood.id,
                item_type,
                target_id,
                DtoSize::Standard,
                None,
                "",
            );
            assert!(
                matches!(rejected, Err(CoreError::Validation(message)) if message == "Archived records cannot be added to a board.")
            );
        }
        let archived_read = fixture
            .service
            .with_session(|session| session.list_visual_boards())
            .expect("archived reads")
            .into_iter()
            .find(|board| board.id == archived_mood.id)
            .expect("board after archives");
        assert_eq!(archived_read.items.len(), 3);
        assert!(archived_read.items.iter().all(|item| item.archived));

        let missing_entity = fixture
            .service
            .with_session(|session| {
                session.create_entity(CreateEntityInput {
                    name: "Temporary".to_string(),
                    kind: EntityKind::Object,
                    description: None,
                })
            })
            .expect("temp entity");
        let before_delete = add_item(
            &fixture,
            &archived_board.id,
            DtoItemType::Entity,
            &missing_entity.id,
            DtoSize::Standard,
            None,
            "",
        )
        .expect("temp entity item");
        assert_eq!(before_delete.items.len(), 4);
        fixture
            .service
            .with_session(|session| {
                session.database.with_writer(|connection| {
                    connection.execute(
                        "DELETE FROM entities WHERE id = ?1 AND project_id = ?2;",
                        params![missing_entity.id, session.manifest.project_id.to_string()],
                    )?;
                    Ok(())
                })
            })
            .expect("delete target");
        let after_missing = fixture
            .service
            .with_session(|session| session.list_visual_boards())
            .expect("list after missing");
        let board = after_missing
            .iter()
            .find(|board| board.id == archived_board.id)
            .expect("board");
        let missing_item = board
            .items
            .iter()
            .find(|item| item.target_id == missing_entity.id)
            .expect("missing item");
        assert!(missing_item.unavailable);
        assert_eq!(missing_item.title, "Unavailable record");
        assert_eq!(
            missing_item.excerpt,
            "This record is no longer available in the project."
        );
    }

    #[test]
    fn updates_moves_removes_and_deletes_without_touching_targets() {
        let dir = tempfile::tempdir().expect("temp");
        let fixture = setup(dir.path(), "Board layout");
        let revisions_before = fixture
            .service
            .with_session(|session| {
                Ok(session
                    .list_revisions(&fixture.document_id)?
                    .into_iter()
                    .map(|revision| revision.id)
                    .collect::<Vec<_>>())
            })
            .expect("revisions before");
        let board = create_board(&fixture, "Layout board", VisualBoardKind::Mood);
        let board = add_item(
            &fixture,
            &board.id,
            DtoItemType::Entity,
            &fixture.entity_id,
            DtoSize::Standard,
            Some("People"),
            "",
        )
        .expect("first");
        let first_item_id = board.items[0].id.clone();
        let board = add_item(
            &fixture,
            &board.id,
            DtoItemType::Entity,
            &fixture.second_entity_id,
            DtoSize::Standard,
            Some("People"),
            "",
        )
        .expect("second");
        let second_item_id = board.items[1].id.clone();
        let board = add_item(
            &fixture,
            &board.id,
            DtoItemType::Scene,
            &fixture.scene_id,
            DtoSize::Standard,
            Some("Places"),
            "",
        )
        .expect("third");
        let third_item_id = board.items[2].id.clone();

        let updated = fixture
            .service
            .with_session(|session| {
                session.update_visual_board_item(UpdateVisualBoardItemInput {
                    item_id: first_item_id.clone(),
                    size: DtoSize::Tall,
                    group_label: Some("People".to_string()),
                    note: "Keep this note.".to_string(),
                })
            })
            .expect("update item");
        assert_eq!(updated.items[0].size, DtoSize::Tall);
        assert_eq!(updated.items[0].note, "Keep this note.");

        let moved = fixture
            .service
            .with_session(|session| {
                session.move_visual_board_item(MoveVisualBoardItemInput {
                    item_id: second_item_id.clone(),
                    direction: VisualBoardMoveDirection::Earlier,
                })
            })
            .expect("move earlier");
        assert_eq!(
            moved
                .items
                .iter()
                .map(|item| item.id.as_str())
                .collect::<Vec<_>>(),
            vec![
                second_item_id.as_str(),
                first_item_id.as_str(),
                third_item_id.as_str()
            ]
        );
        let boundary = fixture.service.with_session(|session| {
            session.move_visual_board_item(MoveVisualBoardItemInput {
                item_id: second_item_id.clone(),
                direction: VisualBoardMoveDirection::Earlier,
            })
        });
        assert!(
            matches!(boundary, Err(CoreError::Validation(message)) if message == "This item is already first in its group.")
        );
        let group_boundary = fixture.service.with_session(|session| {
            session.move_visual_board_item(MoveVisualBoardItemInput {
                item_id: third_item_id.clone(),
                direction: VisualBoardMoveDirection::Earlier,
            })
        });
        assert!(
            matches!(group_boundary, Err(CoreError::Validation(message)) if message == "This item is already first in its group.")
        );
        let later = fixture
            .service
            .with_session(|session| {
                session.move_visual_board_item(MoveVisualBoardItemInput {
                    item_id: second_item_id.clone(),
                    direction: VisualBoardMoveDirection::Later,
                })
            })
            .expect("move later");
        assert_eq!(
            later
                .items
                .iter()
                .map(|item| item.id.as_str())
                .collect::<Vec<_>>(),
            vec![
                first_item_id.as_str(),
                second_item_id.as_str(),
                third_item_id.as_str()
            ]
        );
        let end = fixture.service.with_session(|session| {
            session.move_visual_board_item(MoveVisualBoardItemInput {
                item_id: second_item_id.clone(),
                direction: VisualBoardMoveDirection::Later,
            })
        });
        assert!(
            matches!(end, Err(CoreError::Validation(message)) if message == "This item is already last in its group.")
        );

        let count_before = fixture
            .service
            .with_session(|session| {
                Ok((
                    session.list_visual_assets()?.len(),
                    session
                        .list_entities(crate::dto::EntityFilter {
                            query: None,
                            kind: None,
                        })?
                        .len(),
                    session.list_scenes(None)?.len(),
                    session.list_events()?.len(),
                    session.list_meaning_records()?.len(),
                ))
            })
            .expect("counts");
        let removed = fixture
            .service
            .with_session(|session| session.remove_visual_board_item(&third_item_id))
            .expect("remove item");
        assert_eq!(removed.items.len(), 2);
        fixture
            .service
            .with_session(|session| session.delete_visual_board(&board.id))
            .expect("delete board");
        let boards = fixture
            .service
            .with_session(|session| session.list_visual_boards())
            .expect("boards");
        assert!(boards.is_empty());
        let count_after = fixture
            .service
            .with_session(|session| {
                Ok((
                    session.list_visual_assets()?.len(),
                    session
                        .list_entities(crate::dto::EntityFilter {
                            query: None,
                            kind: None,
                        })?
                        .len(),
                    session.list_scenes(None)?.len(),
                    session.list_events()?.len(),
                    session.list_meaning_records()?.len(),
                ))
            })
            .expect("counts after");
        assert_eq!(count_before, count_after);
        let orphan_count: i64 = fixture
            .service
            .with_session(|session| {
                session.database.with_reader(|connection| {
                    Ok(connection.query_row(
                        "SELECT COUNT(*) FROM visual_board_items WHERE board_id = ?1;",
                        params![board.id],
                        |row| row.get(0),
                    )?)
                })
            })
            .expect("orphan count");
        assert_eq!(orphan_count, 0);
        let revisions_after = fixture
            .service
            .with_session(|session| {
                Ok(session
                    .list_revisions(&fixture.document_id)?
                    .into_iter()
                    .map(|revision| revision.id)
                    .collect::<Vec<_>>())
            })
            .expect("revisions after");
        assert_eq!(revisions_before, revisions_after);
        assert_eq!(
            board_audit_events(&fixture),
            vec![
                "visual_board.created",
                "visual_board.item_added",
                "visual_board.item_added",
                "visual_board.item_added",
                "visual_board.item_updated",
                "visual_board.item_moved",
                "visual_board.item_moved",
                "visual_board.item_removed",
                "visual_board.deleted"
            ]
        );
    }

    #[test]
    fn caps_items_and_handles_edit_validation() {
        let dir = tempfile::tempdir().expect("temp");
        let fixture = setup(dir.path(), "Board cap");
        let board = create_board(&fixture, "Capped", VisualBoardKind::Mood);
        let board = add_item(
            &fixture,
            &board.id,
            DtoItemType::Entity,
            &fixture.entity_id,
            DtoSize::Standard,
            None,
            "",
        )
        .expect("first item");
        let project_id = fixture
            .service
            .with_session(|session| Ok(session.manifest.project_id.to_string()))
            .expect("project id");
        fixture
            .service
            .with_session(|session| {
                session.database.with_writer(|connection| {
                    let transaction = connection.transaction()?;
                    for index in 1..100 {
                        transaction.execute(
                            "INSERT INTO visual_board_items
                                (id, project_id, board_id, item_type, target_id, size,
                                 group_label, note, sort_order, created_at, updated_at)
                             VALUES (?1, ?2, ?3, 'entity', ?4, 'standard', NULL, '', ?5,
                                     'now', 'now');",
                            params![
                                format!("seed-item-{index}"),
                                project_id,
                                board.id,
                                format!("seed-target-{index}"),
                                index as i64
                            ],
                        )?;
                    }
                    transaction.commit()?;
                    Ok(())
                })
            })
            .expect("seed cap items");
        let capped = add_item(
            &fixture,
            &board.id,
            DtoItemType::Entity,
            &fixture.second_entity_id,
            DtoSize::Standard,
            None,
            "",
        );
        assert!(
            matches!(capped, Err(CoreError::Validation(message)) if message == "A board can hold up to 100 items.")
        );

        let bad_group = fixture.service.with_session(|session| {
            session.update_visual_board_item(UpdateVisualBoardItemInput {
                item_id: board.items[0].id.clone(),
                size: DtoSize::Wide,
                group_label: Some("x".repeat(81)),
                note: String::new(),
            })
        });
        assert!(
            matches!(bad_group, Err(CoreError::Validation(message)) if message == "Group label must be 80 characters or fewer.")
        );
        let missing_item = fixture.service.with_session(|session| {
            session.update_visual_board_item(UpdateVisualBoardItemInput {
                item_id: "missing-item".to_string(),
                size: DtoSize::Wide,
                group_label: None,
                note: String::new(),
            })
        });
        assert!(
            matches!(missing_item, Err(CoreError::Validation(message)) if message == "That board item no longer exists in this project.")
        );
        let _ = &fixture.second_entity_id;
    }
}

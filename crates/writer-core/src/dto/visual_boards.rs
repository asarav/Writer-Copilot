use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::visual_assets::{
    VisualAssetLifecycleStatus, VisualAssetPublicationStatus, VisualAssetType,
};
use crate::domain::visual_boards::{
    VisualBoardItemSize, VisualBoardItemType, VisualBoardKind, VisualBoardMoveDirection,
};

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct VisualBoardAssetRef {
    pub asset_type: VisualAssetType,
    pub lifecycle_status: VisualAssetLifecycleStatus,
    pub publication_status: VisualAssetPublicationStatus,
    pub file_available: bool,
    pub alt_text: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct VisualBoardItem {
    pub id: String,
    pub item_type: VisualBoardItemType,
    pub target_id: String,
    pub title: String,
    pub excerpt: String,
    pub archived: bool,
    pub unavailable: bool,
    pub asset: Option<VisualBoardAssetRef>,
    pub size: VisualBoardItemSize,
    pub group_label: Option<String>,
    pub note: String,
    pub sort_order: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct VisualBoard {
    pub id: String,
    pub title: String,
    pub description: String,
    pub board_kind: VisualBoardKind,
    pub items: Vec<VisualBoardItem>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct CreateVisualBoardInput {
    pub title: String,
    pub description: String,
    pub board_kind: VisualBoardKind,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct UpdateVisualBoardInput {
    pub board_id: String,
    pub title: String,
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct AddVisualBoardItemInput {
    pub board_id: String,
    pub item_type: VisualBoardItemType,
    pub target_id: String,
    pub size: VisualBoardItemSize,
    pub group_label: Option<String>,
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct UpdateVisualBoardItemInput {
    pub item_id: String,
    pub size: VisualBoardItemSize,
    pub group_label: Option<String>,
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct MoveVisualBoardItemInput {
    pub item_id: String,
    pub direction: VisualBoardMoveDirection,
}

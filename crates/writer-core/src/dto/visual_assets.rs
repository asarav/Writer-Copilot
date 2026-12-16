use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::narrative::EntityKind;
use crate::domain::visual_assets::{
    VisualAssetLifecycleStatus, VisualAssetOrigin, VisualAssetPublicationStatus, VisualAssetType,
};

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct VisualAssetEntityLink {
    pub entity_id: String,
    pub name: String,
    pub kind: EntityKind,
    pub archived: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct VisualAsset {
    pub id: String,
    pub title: String,
    pub asset_type: VisualAssetType,
    pub origin: VisualAssetOrigin,
    pub lifecycle_status: VisualAssetLifecycleStatus,
    pub publication_status: VisualAssetPublicationStatus,
    pub publication_note: String,
    pub publication_reviewed_at: Option<String>,
    pub description: String,
    pub alt_text: Option<String>,
    pub file_path: String,
    pub original_file_name: String,
    pub content_hash: String,
    pub mime_type: String,
    pub byte_size: u32,
    pub file_available: bool,
    pub source_url: Option<String>,
    pub creator: Option<String>,
    pub attribution: Option<String>,
    pub license: Option<String>,
    pub restrictions: Option<String>,
    pub provider: Option<String>,
    pub model: Option<String>,
    pub prompt: Option<String>,
    pub generation_settings: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub linked_entities: Vec<VisualAssetEntityLink>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ImportVisualAssetInput {
    pub path: String,
    pub title: String,
    pub asset_type: VisualAssetType,
    pub description: String,
    pub alt_text: Option<String>,
    pub source_url: Option<String>,
    pub creator: Option<String>,
    pub attribution: Option<String>,
    pub license: Option<String>,
    pub restrictions: Option<String>,
    pub entity_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct UpdateVisualAssetInput {
    pub asset_id: String,
    pub title: String,
    pub asset_type: VisualAssetType,
    pub description: String,
    pub alt_text: Option<String>,
    pub source_url: Option<String>,
    pub creator: Option<String>,
    pub attribution: Option<String>,
    pub license: Option<String>,
    pub restrictions: Option<String>,
    pub entity_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SetVisualAssetLifecycleInput {
    pub asset_id: String,
    pub status: VisualAssetLifecycleStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ReviewVisualAssetPublicationInput {
    pub asset_id: String,
    pub status: VisualAssetPublicationStatus,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct VisualAssetContent {
    pub mime_type: String,
    pub data_base64: String,
}

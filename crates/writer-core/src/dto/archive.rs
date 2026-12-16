use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::dto::ProjectSummary;

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ProjectArchiveExportResult {
    pub path: String,
    pub entry_count: u32,
    #[ts(type = "number")]
    pub total_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ProjectArchivePreview {
    pub format: String,
    pub archive_version: u32,
    pub project_id: String,
    pub name: String,
    pub schema_version: u32,
    pub database_schema_version: u32,
    pub compatible: bool,
    pub document_count: u32,
    pub entity_count: u32,
    pub asset_count: u32,
    pub entry_count: u32,
    #[ts(type = "number")]
    pub total_bytes: u64,
    pub missing_assets: Vec<String>,
    pub missing_required_files: Vec<String>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ImportProjectArchiveInput {
    pub archive_path: String,
    pub destination_parent: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ProjectArchiveImportResult {
    pub project: ProjectSummary,
    pub warnings: Vec<String>,
    pub missing_assets: Vec<String>,
}

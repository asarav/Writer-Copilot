use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::publication::TrimSize;
use crate::dto::HealthStatus;

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct PublicationSettings {
    pub title: String,
    pub author: String,
    pub language: String,
    pub publisher: String,
    pub rights: String,
    pub trim_size: TrimSize,
    pub body_font_size: u32,
    pub line_height: u32,
    pub dedication: String,
    pub acknowledgments: String,
    pub about_author: String,
    pub include_table_of_contents: bool,
    /// Empty when the project still uses defaults and nothing was saved yet.
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SavePublicationSettingsInput {
    pub title: String,
    pub author: String,
    pub language: String,
    pub publisher: String,
    pub rights: String,
    pub trim_size: TrimSize,
    pub body_font_size: u32,
    pub line_height: u32,
    pub dedication: String,
    pub acknowledgments: String,
    pub about_author: String,
    pub include_table_of_contents: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct PublicationPreflightCheck {
    pub id: String,
    pub label: String,
    pub status: HealthStatus,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct PublicationPreflight {
    pub checks: Vec<PublicationPreflightCheck>,
    pub chapter_count: u32,
    pub word_count: u32,
    pub estimated_pages: u32,
    pub warning_count: u32,
    pub error_count: u32,
    pub can_export: bool,
}

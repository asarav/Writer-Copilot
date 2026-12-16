use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::local_assistant::{
    LOCAL_ASSISTANT_CONTEXT_LIMIT_DEFAULT, LOCAL_ASSISTANT_OUTPUT_TOKENS_DEFAULT,
    LOCAL_ASSISTANT_TIMEOUT_DEFAULT, LocalAssistantTemplateId,
};
use crate::dto::ContextPackageInput;

fn default_context_limit_tokens() -> u32 {
    LOCAL_ASSISTANT_CONTEXT_LIMIT_DEFAULT
}

fn default_timeout_seconds() -> u32 {
    LOCAL_ASSISTANT_TIMEOUT_DEFAULT
}

fn default_max_output_tokens() -> u32 {
    LOCAL_ASSISTANT_OUTPUT_TOKENS_DEFAULT
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LocalAssistantSettings {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub endpoint: String,
    #[serde(default)]
    pub model: String,
    #[serde(default = "default_context_limit_tokens")]
    pub context_limit_tokens: u32,
    #[serde(default = "default_timeout_seconds")]
    pub timeout_seconds: u32,
    #[serde(default = "default_max_output_tokens")]
    pub max_output_tokens: u32,
}

impl Default for LocalAssistantSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            endpoint: String::new(),
            model: String::new(),
            context_limit_tokens: LOCAL_ASSISTANT_CONTEXT_LIMIT_DEFAULT,
            timeout_seconds: LOCAL_ASSISTANT_TIMEOUT_DEFAULT,
            max_output_tokens: LOCAL_ASSISTANT_OUTPUT_TOKENS_DEFAULT,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct ProjectLocalAssistantPermission {
    pub allowed: bool,
    pub updated_at: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LocalAssistantTemplateSummary {
    pub id: LocalAssistantTemplateId,
    pub version: u32,
    pub title: String,
    pub description: String,
    pub instructions: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LocalAssistantTemplateList {
    pub templates: Vec<LocalAssistantTemplateSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct StartLocalAssistantRunInput {
    pub context_package: ContextPackageInput,
    pub template_id: LocalAssistantTemplateId,
    pub expected_digest: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LocalAssistantStarted {
    pub run_id: String,
    pub template_id: LocalAssistantTemplateId,
    pub template_version: u32,
    pub scope_digest: String,
    pub model: String,
    pub endpoint_origin: String,
    pub estimated_tokens: u32,
    pub max_output_tokens: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum LocalAssistantRunStatus {
    Running,
    Completed,
    Cancelled,
    Failed,
}

impl LocalAssistantRunStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Running => "running",
            Self::Completed => "completed",
            Self::Cancelled => "cancelled",
            Self::Failed => "failed",
        }
    }

    pub fn parse(value: &str) -> Self {
        match value {
            "completed" => Self::Completed,
            "cancelled" => Self::Cancelled,
            "failed" => Self::Failed,
            _ => Self::Running,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LocalAssistantRun {
    pub id: String,
    pub project_id: String,
    pub template_id: LocalAssistantTemplateId,
    pub template_version: u32,
    pub status: LocalAssistantRunStatus,
    pub scope_digest: String,
    pub model: String,
    pub endpoint_origin: String,
    pub context_tokens: u32,
    pub max_output_tokens: u32,
    pub timeout_seconds: u32,
    pub error_code: Option<String>,
    pub error_message: Option<String>,
    pub created_at: String,
    pub completed_at: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LocalAssistantRunList {
    pub runs: Vec<LocalAssistantRun>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum LocalAssistantSuggestionStatus {
    Ready,
    Dismissed,
}

impl LocalAssistantSuggestionStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Ready => "ready",
            Self::Dismissed => "dismissed",
        }
    }

    pub fn parse(value: &str) -> Self {
        match value {
            "dismissed" => Self::Dismissed,
            _ => Self::Ready,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LocalAssistantSuggestion {
    pub id: String,
    pub project_id: String,
    pub run_id: String,
    pub template_id: LocalAssistantTemplateId,
    pub content: String,
    pub status: LocalAssistantSuggestionStatus,
    pub created_at: String,
    pub dismissed_at: Option<String>,
    pub advisory_note_count: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LocalAssistantSuggestionList {
    pub suggestions: Vec<LocalAssistantSuggestion>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LocalAssistantChunkEvent {
    pub run_id: String,
    pub delta: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LocalAssistantRunEvent {
    pub run_id: String,
    pub status: LocalAssistantRunStatus,
    pub suggestion: Option<LocalAssistantSuggestion>,
    pub error_code: Option<String>,
    pub error_message: Option<String>,
}

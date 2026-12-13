use std::path::PathBuf;

#[derive(Debug, thiserror::Error)]
pub enum CoreError {
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),

    #[error("database error: {0}")]
    Database(#[from] rusqlite::Error),

    #[error("database connection pool error: {0}")]
    Pool(#[from] r2d2::Error),

    #[error("database migration error: {0}")]
    Migration(#[from] rusqlite_migration::Error),

    #[error("invalid project: {0}")]
    InvalidProject(String),

    #[error("unsupported project schema: found {found}, this build supports up to {supported}")]
    UnsupportedSchema { found: u32, supported: u32 },

    #[error("project schema upgrade required: found {found}, current {current}")]
    MigrationRequired { found: u32, current: u32 },

    #[error("project is already open in another window or process: {path}")]
    ProjectLocked { path: String, owner: Option<String> },

    #[error("this document changed since you opened it")]
    RevisionConflict {
        expected: Option<String>,
        actual: Option<String>,
    },

    #[error("another project is already open in this window")]
    ProjectAlreadyOpen,

    #[error("no project is currently open")]
    NoProjectOpen,

    #[error("project not found at {0}")]
    ProjectNotFound(PathBuf),

    #[error("validation failed: {0}")]
    Validation(String),

    #[error("data serialization error: {0}")]
    Json(#[from] serde_json::Error),

    #[error("internal error: {0}")]
    Internal(String),
}

pub type CoreResult<T> = Result<T, CoreError>;

impl CoreError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::Io(_) => "io_error",
            Self::Database(_) | Self::Pool(_) | Self::Migration(_) => "database_error",
            Self::InvalidProject(_) => "invalid_project",
            Self::UnsupportedSchema { .. } => "unsupported_schema",
            Self::MigrationRequired { .. } => "migration_required",
            Self::ProjectLocked { .. } => "project_locked",
            Self::RevisionConflict { .. } => "revision_conflict",
            Self::ProjectAlreadyOpen => "project_already_open",
            Self::NoProjectOpen => "no_project_open",
            Self::ProjectNotFound(_) => "project_not_found",
            Self::Validation(_) => "validation_error",
            Self::Json(_) => "serialization_error",
            Self::Internal(_) => "internal_error",
        }
    }

    pub fn details(&self) -> Option<String> {
        match self {
            Self::ProjectLocked { owner, .. } => owner.clone(),
            Self::RevisionConflict { expected, actual } => Some(format!(
                "expected base revision {}, current revision {}",
                expected.as_deref().unwrap_or("none"),
                actual.as_deref().unwrap_or("none")
            )),
            Self::UnsupportedSchema { .. }
            | Self::MigrationRequired { .. }
            | Self::InvalidProject(_)
            | Self::Validation(_) => Some(self.to_string()),
            _ => None,
        }
    }
}

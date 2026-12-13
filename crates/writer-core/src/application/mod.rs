mod global_store;
mod manuscript_service;
mod project_service;

pub use global_store::{GlobalStore, RecentProjectRecord};
pub use project_service::{ProjectService, ProjectSession};

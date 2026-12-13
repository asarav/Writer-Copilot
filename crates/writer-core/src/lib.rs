//! Writer Copilot domain and application core.
//!
//! This crate deliberately does not depend on Tauri. The desktop adapter is a
//! thin translation layer over the application services defined here.

pub mod application;
pub mod domain;
pub mod dto;
pub mod infrastructure;

pub use domain::error::{CoreError, CoreResult};

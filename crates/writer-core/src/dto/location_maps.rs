use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::dto::{EntityReference, EventReference, WorldProfile, WorldTransition};

/// One saved author region placement for an active location.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LocationMapPlacement {
    pub entity_id: String,
    pub region_label: String,
    pub created_at: String,
    pub updated_at: String,
}

/// Active scene reference attached directly to a location.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LocationMapSceneReference {
    pub id: String,
    pub title: String,
    pub document_id: String,
}

/// One active location with derived map facts and optional saved placement.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LocationMapLocation {
    pub entity: EntityReference,
    pub profile: Option<WorldProfile>,
    pub parent: Option<EntityReference>,
    pub explicit_region: Option<String>,
    pub effective_region: Option<String>,
    pub depth: u32,
    pub path: Vec<EntityReference>,
    pub children: Vec<EntityReference>,
    pub organizations: Vec<EntityReference>,
    pub scenes: Vec<LocationMapSceneReference>,
    pub events: Vec<EventReference>,
    pub transitions: Vec<WorldTransition>,
}

/// Read-only structured-data map snapshot for the open project.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct LocationMap {
    pub locations: Vec<LocationMapLocation>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub struct SaveLocationMapPlacementInput {
    pub entity_id: String,
    pub region_label: String,
}

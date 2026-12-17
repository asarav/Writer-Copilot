//! Project-scoped structured-data location maps.
//!
//! The map is derived on read from active locations, active world profiles,
//! seated organizations, active scenes and events, and active world
//! transitions. The only stored map data is an optional author region label
//! per active location. No coordinates, drag layout, geocoding, or external
//! requests exist.

use std::collections::{HashMap, HashSet};

use rusqlite::{OptionalExtension, params};

use crate::application::project_service::ProjectSession;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::location_maps::validate_region_label;
use crate::domain::narrative::EntityKind;
use crate::domain::project::now_rfc3339;
use crate::dto::{
    EntityReference, EventReference, LocationMap, LocationMapLocation, LocationMapPlacement,
    LocationMapSceneReference, SaveLocationMapPlacementInput, WorldProfile,
};

struct LocationSeed {
    entity: EntityReference,
}

struct ResolvedRegion {
    effective: Option<String>,
    depth: u32,
    path: Vec<EntityReference>,
}

impl ProjectSession {
    /// Return the active location map snapshot in deterministic order.
    pub fn get_location_map(&self) -> CoreResult<LocationMap> {
        let project_id = self.manifest.project_id.to_string();
        let seeds = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT id, name, kind
                 FROM entities
                 WHERE project_id = ?1 AND kind = 'location' AND status = 'active'
                 ORDER BY name COLLATE NOCASE ASC, id ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                    ))
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        let mut locations: Vec<LocationSeed> = Vec::with_capacity(seeds.len());
        for (id, name, kind) in seeds {
            locations.push(LocationSeed {
                entity: EntityReference {
                    id,
                    name,
                    kind: EntityKind::parse(&kind)?,
                },
            });
        }
        let active_ids: HashSet<String> = locations
            .iter()
            .map(|seed| seed.entity.id.clone())
            .collect();
        let names: HashMap<String, String> = locations
            .iter()
            .map(|seed| (seed.entity.id.clone(), seed.entity.name.clone()))
            .collect();

        let placements = self.load_placements(&project_id)?;
        let mut profiles: HashMap<String, Option<WorldProfile>> = HashMap::new();
        let mut parents: HashMap<String, Option<String>> = HashMap::new();
        for seed in &locations {
            let profile = self.get_world_profile(&seed.entity.id)?;
            let parent = profile
                .as_ref()
                .and_then(|entry| entry.parent.as_ref())
                .map(|entry| entry.id.clone())
                .filter(|parent_id| active_ids.contains(parent_id));
            parents.insert(seed.entity.id.clone(), parent);
            profiles.insert(seed.entity.id.clone(), profile);
        }

        let mut resolved: HashMap<String, ResolvedRegion> = HashMap::new();
        for seed in &locations {
            resolve_region(
                &seed.entity.id,
                &names,
                &placements,
                &parents,
                &mut resolved,
                &mut HashSet::new(),
            );
        }

        let mut children: HashMap<String, Vec<EntityReference>> = HashMap::new();
        for seed in &locations {
            if let Some(parent_id) = parents
                .get(&seed.entity.id)
                .and_then(|value| value.as_ref())
            {
                children
                    .entry(parent_id.clone())
                    .or_default()
                    .push(seed.entity.clone());
            }
        }
        for entries in children.values_mut() {
            entries.sort_by(|left, right| {
                left.name
                    .to_lowercase()
                    .cmp(&right.name.to_lowercase())
                    .then_with(|| left.id.cmp(&right.id))
            });
        }

        let scenes = self.list_scenes(None)?;
        let events = self.list_events()?;

        let entity_by_id: HashMap<String, EntityReference> = locations
            .iter()
            .map(|seed| (seed.entity.id.clone(), seed.entity.clone()))
            .collect();
        let mut result = Vec::with_capacity(locations.len());
        for seed in locations {
            let id = seed.entity.id.clone();
            let profile = profiles.remove(&id).flatten();
            let parent = parents
                .get(&id)
                .and_then(|value| value.as_ref())
                .and_then(|parent_id| entity_by_id.get(parent_id).cloned());
            let region = resolved.get(&id).expect("resolved region");
            let organizations = self.location_organizations(&project_id, &id)?;
            let location_scenes = scenes
                .iter()
                .filter(|scene| {
                    scene
                        .location
                        .as_ref()
                        .is_some_and(|location| location.id == id)
                })
                .map(|scene| LocationMapSceneReference {
                    id: scene.id.clone(),
                    title: scene.title.clone(),
                    document_id: scene.document_id.clone(),
                })
                .collect();
            let location_events = events
                .iter()
                .filter(|event| {
                    event
                        .location
                        .as_ref()
                        .is_some_and(|location| location.id == id)
                })
                .map(|event| EventReference {
                    id: event.id.clone(),
                    title: event.title.clone(),
                })
                .collect();
            let transitions = self.list_world_transitions(Some(&id), None)?;
            result.push(LocationMapLocation {
                entity: seed.entity,
                profile,
                parent,
                explicit_region: placements.get(&id).cloned(),
                effective_region: region.effective.clone(),
                depth: region.depth,
                path: region.path.clone(),
                children: children.remove(&id).unwrap_or_default(),
                organizations,
                scenes: location_scenes,
                events: location_events,
                transitions,
            });
        }

        result.sort_by(|left, right| {
            let left_region = left
                .effective_region
                .as_deref()
                .map(str::to_lowercase)
                .unwrap_or_default();
            let right_region = right
                .effective_region
                .as_deref()
                .map(str::to_lowercase)
                .unwrap_or_default();
            left.effective_region
                .is_none()
                .cmp(&right.effective_region.is_none())
                .then_with(|| left_region.cmp(&right_region))
                .then_with(|| left.depth.cmp(&right.depth))
                .then_with(|| {
                    left.entity
                        .name
                        .to_lowercase()
                        .cmp(&right.entity.name.to_lowercase())
                })
                .then_with(|| left.entity.id.cmp(&right.entity.id))
        });

        Ok(LocationMap { locations: result })
    }

    pub fn save_location_map_placement(
        &self,
        input: SaveLocationMapPlacementInput,
    ) -> CoreResult<LocationMapPlacement> {
        let region_label = validate_region_label(&input.region_label)?;
        let entity_id = input.entity_id.trim().to_string();
        let project_id = self.manifest.project_id.to_string();
        self.ensure_active_location(&project_id, &entity_id)?;
        let now = now_rfc3339();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            transaction.execute(
                "INSERT INTO location_map_placements
                    (project_id, entity_id, region_label, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?4)
                 ON CONFLICT(project_id, entity_id) DO UPDATE SET
                    region_label = excluded.region_label,
                    updated_at = excluded.updated_at;",
                params![project_id, entity_id, region_label, now],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "location_map.placement_saved",
            Some("location_map_placement"),
            Some(&entity_id),
            serde_json::json!({
                "entityId": entity_id,
                "regionLabel": region_label
            }),
        );
        self.load_placement(&project_id, &entity_id)
    }

    pub fn clear_location_map_placement(&self, entity_id: &str) -> CoreResult<()> {
        let entity_id = entity_id.trim().to_string();
        let project_id = self.manifest.project_id.to_string();
        self.ensure_active_location(&project_id, &entity_id)?;
        let removed = self.database.with_writer(|connection| {
            let removed = connection.execute(
                "DELETE FROM location_map_placements
                 WHERE project_id = ?1 AND entity_id = ?2;",
                params![project_id, entity_id],
            )?;
            Ok(removed)
        })?;
        if removed == 0 {
            return Err(CoreError::Validation(
                "This location has no saved region to clear.".to_string(),
            ));
        }
        let _ = self.record_audit(
            "location_map.placement_cleared",
            Some("location_map_placement"),
            Some(&entity_id),
            serde_json::json!({ "entityId": entity_id }),
        );
        Ok(())
    }

    fn ensure_active_location(&self, project_id: &str, entity_id: &str) -> CoreResult<()> {
        let row: Option<(String, String)> = self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT status, kind FROM entities
                     WHERE id = ?1 AND project_id = ?2;",
                    params![entity_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?;
            Ok(row)
        })?;
        let Some((status, kind)) = row else {
            return Err(CoreError::Validation(
                "That location no longer exists in this project.".to_string(),
            ));
        };
        if status != "active" || kind != EntityKind::Location.as_str() {
            return Err(CoreError::Validation(
                "Choose an active location from this project.".to_string(),
            ));
        }
        Ok(())
    }

    fn load_placements(&self, project_id: &str) -> CoreResult<HashMap<String, String>> {
        let rows = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT entity_id, region_label
                 FROM location_map_placements
                 WHERE project_id = ?1;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| {
                    Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        Ok(rows.into_iter().collect())
    }

    fn load_placement(
        &self,
        project_id: &str,
        entity_id: &str,
    ) -> CoreResult<LocationMapPlacement> {
        let row = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT entity_id, region_label, created_at, updated_at
                     FROM location_map_placements
                     WHERE project_id = ?1 AND entity_id = ?2;",
                    params![project_id, entity_id],
                    |row| {
                        Ok(LocationMapPlacement {
                            entity_id: row.get(0)?,
                            region_label: row.get(1)?,
                            created_at: row.get(2)?,
                            updated_at: row.get(3)?,
                        })
                    },
                )
                .optional()
                .map_err(CoreError::from)
        })?;
        row.ok_or_else(|| {
            CoreError::Validation(
                "That location placement no longer exists in this project.".to_string(),
            )
        })
    }

    fn location_organizations(
        &self,
        project_id: &str,
        location_id: &str,
    ) -> CoreResult<Vec<EntityReference>> {
        let rows = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT e.id, e.name, e.kind
                 FROM entities e
                 JOIN world_profiles p
                   ON p.entity_id = e.id
                  AND p.project_id = e.project_id
                  AND p.archived_at IS NULL
                 WHERE e.project_id = ?1
                   AND e.kind = 'organization'
                   AND e.status = 'active'
                   AND p.seat_entity_id = ?2
                 ORDER BY e.name COLLATE NOCASE ASC, e.id ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id, location_id], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                    ))
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        rows.into_iter()
            .map(|(id, name, kind)| {
                Ok(EntityReference {
                    id,
                    name,
                    kind: EntityKind::parse(&kind)?,
                })
            })
            .collect()
    }
}

fn resolve_region(
    entity_id: &str,
    names: &HashMap<String, String>,
    placements: &HashMap<String, String>,
    parents: &HashMap<String, Option<String>>,
    resolved: &mut HashMap<String, ResolvedRegion>,
    visiting: &mut HashSet<String>,
) -> ResolvedRegion {
    if let Some(existing) = resolved.get(entity_id) {
        return ResolvedRegion {
            effective: existing.effective.clone(),
            depth: existing.depth,
            path: existing.path.clone(),
        };
    }
    let name = names.get(entity_id).cloned().unwrap_or_default();
    let entity = EntityReference {
        id: entity_id.to_string(),
        name: name.clone(),
        kind: EntityKind::Location,
    };
    let parent_id = parents
        .get(entity_id)
        .and_then(|value| value.as_ref())
        .filter(|parent_id| !visiting.contains(*parent_id));
    let (effective, depth, mut path) = if let Some(parent_id) = parent_id {
        visiting.insert(entity_id.to_string());
        let parent = resolve_region(parent_id, names, placements, parents, resolved, visiting);
        visiting.remove(entity_id);
        let effective = placements.get(entity_id).cloned().or(parent.effective);
        (effective, parent.depth + 1, parent.path)
    } else {
        let effective = placements
            .get(entity_id)
            .cloned()
            .or_else(|| Some(name.clone()));
        (effective, 0, Vec::new())
    };
    path.push(entity);
    let result = ResolvedRegion {
        effective,
        depth,
        path,
    };
    resolved.insert(
        entity_id.to_string(),
        ResolvedRegion {
            effective: result.effective.clone(),
            depth: result.depth,
            path: result.path.clone(),
        },
    );
    result
}

#[cfg(test)]
mod tests;

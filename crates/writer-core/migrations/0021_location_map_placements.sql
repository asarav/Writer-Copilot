-- Writer Copilot project database, schema version 21.
-- Phase 5.4 stores optional author region placement for active locations.
-- Placements never change entities, world profiles, scenes, events,
-- transitions, or manuscript text.

CREATE TABLE IF NOT EXISTS location_map_placements (
    project_id TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    region_label TEXT NOT NULL CHECK (length(trim(region_label)) > 0 AND length(region_label) <= 80),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (project_id, entity_id),
    FOREIGN KEY (entity_id) REFERENCES entities(id) ON DELETE RESTRICT
);

-- Placements are read per project and grouped by region label.
CREATE INDEX IF NOT EXISTS idx_location_map_placements_project_region
    ON location_map_placements(project_id, region_label COLLATE NOCASE);

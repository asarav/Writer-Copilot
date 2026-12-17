# ADR 0033: Structured-Data Location Maps with Author Region Overrides

- **Status:** accepted
- **Date:** 2026-12-16
- **Requirements:** VZ-003, VZ-001, PR-002, PR-004
- **Specification:** [Location maps](../components/location-maps.md)
- **Plan:** [Phase 5.4](../planning/phase-5.4-plan.md)

## Pressure

Phase 5.2 delivered a read-only story graph and timeline derived from saved records, and Phase 5.3
delivered author-curated visual boards. The remaining part of VZ-003 is a readable location map
built from the existing location hierarchy and world profiles.

Authors already record parent locations, seats, summaries, evidence, scenes, events, and world
transitions. They need a schematic that groups places into regions, shows hierarchy and linked
records, and lets them override a derived region when the hierarchy is not enough. The map must
stay local-first, keyboard-accessible, and deterministic. It must not imply real-world geography,
fetch map tiles, geocode, or edit the records it reads.

## Decision

1. **Schema version 21 stores optional region overrides separately from referenced records.**
   - `location_map_placements` stores id, project_id, entity_id, required `region_label` (≤80
     characters), created_at, and updated_at. A unique `(project_id, entity_id)` pair allows one
     override per location. The entity foreign key uses `ON DELETE RESTRICT`, and an index covers
     project lookup.
   - A placement row exists only when the author saves an explicit region. Clearing the override
     deletes the row and restores derivation.
   - Placement writes never change entities, world profiles, scenes, events, world transitions, or
     the manuscript.

2. **Effective region derives from the location hierarchy unless overridden.**
   - The effective region is the location's explicit region, else the nearest ancestor's effective
     region, else the root location's name.
   - Descendants inherit an ancestor's override unless they save their own. Clearing an override
     restores derivation from the parent or the location name.
   - Locations with no effective region are grouped under **No region**, sorted last. Regions and
     locations use deterministic case-insensitive ordering with stable id tie-breakers.
   - Only active locations in the open project are included. Archived locations, archived
     profiles, and cross-project records are excluded.

3. **Three typed commands own all access.**
   `get_location_map`, `save_location_map_placement`, and `clear_location_map_placement`.
   `get_location_map` returns active locations with entity reference, active world profile (parent,
   summary, details, review, evidence), explicit and effective region, depth and path, active child
   locations, seated active organizations, active scenes and events at that location, and active
   transitions affecting it. Only direct saved links are used.
   `save_location_map_placement` accepts an active same-project location and a trimmed, non-empty
   region label of at most 80 characters with no disallowed control characters.
   `clear_location_map_placement` rejects a location with no saved override. Writes are
   transactional, project-isolated, and audited as `location_map.placement_saved` or
   `location_map.placement_cleared`.

4. **The map is the fourth Narrative structure section.**
   The Project desk keeps the existing tabs unchanged. **Narrative structure** adds **Map** beside **Story graph**
   (default), **Timeline**, and **Frames & timelines**. The view states: “Schematic from parent
   locations and regions; not real-world geography.”
   - Regions are grouped sections. Locations are focusable buttons with roving arrow/Home/End
     focus and Enter selection. SVG connectors appear only between a parent and child in the same
     region; cross-region parent links are shown in the inspector and table.
   - Filters cover search (`/`), Region, and profile/review status, with counts, reset, and
     no-match states.
   - The inspector shows region and region source (yours or derived), parent and children, profile
     review, summary and details, seated organizations, scenes, events, transitions, and evidence
     source jumps. Actions are **Edit region**, **Open location**, **Open scene**, and **Open
     event**.
   - A table view lists all location facts. The region dialog offers existing-region suggestions,
     explains that an empty field derives the region, validates inline, saves with
     `Ctrl/Cmd+Enter`, closes with Escape, and returns focus.
   - Source jumps return to **Map**; **Open location** opens the Entities drawer focused on the
     location. The layout is list-first at 760×900 with no horizontal overflow.

5. **The browser mock mirrors the rules and seeds the demo.**
   `apps/desktop/src/lib/mock/location-map.ts` owns parity validation, internal schema 20→21
   migration, and demo seeding: world profiles for Saltmere, The Harbour Office (seated at
   Saltmere), and the added child location **The Inland Road**. The mock router stays thin.

## Alternatives rejected

- **Store x/y coordinates or freeform drag placement.** Rejected because pointer-only placement is
  not keyboard accessible and adds collision, zoom, and coordinate-editing complexity. Region
  grouping plus parent hierarchy covers the author need for a schematic.
- **Store the effective region on every location.** Rejected because derived values would become
  stale when a parent or profile changes. Only explicit overrides are stored; effective regions
  are computed on read.
- **Use external map tiles, geocoding, or coordinates.** Rejected because the map is a schematic
  of story structure, not real-world geography, and the product stays offline by default.
- **Add an eleventh Project tab for maps.** Rejected because the Project desk already has ten
  tabs; **Map** belongs with the other derived narrative views.
- **Allow placement writes to update profiles or hierarchy.** Rejected because the map is a view
  over existing records. Authors edit profiles in Entities and regions in the map dialog.

## Consequences

- Schema migration 21 has a pre-migration backup and v20→v21 upgrade coverage, plus constraints on
  non-empty bounded region labels, unique project/entity placement, and restrictive entity delete.
  All schema-version assertions move to 21; the manifest schema version remains 1.
- New Rust domain, DTO, and application modules plus three Tauri commands; regenerated contracts
  include 246 exported types.
- The browser mock has parity validation, internal schema 20→21 migration, and demo seed data.
  The demo adds **The Inland Road** and changes **The Harbour Office** to an organization so it can
  hold a seated organization profile.
- Project archive/export (WS-007) must include placement rows. Editable graph layouts, freeform
  board coordinates, external map tiles, geocoding, and route generation remain deferred.
- Tests cover Rust migration/service rules, mock parity, RTL model/view/dialog/focus/keyboard/
  navigation, Playwright author flows and reload persistence, and axe scans at 1440×1000,
  1280×800, and 760×900 with no console errors, external requests, or horizontal overflow.
- Phase 5.4 is delivered on 2026-12-16 and completes VZ-003. Phase 5.5 retrieved image providers
  remains deferred.

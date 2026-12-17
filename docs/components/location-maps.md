# Component Specification: Location Maps

Status: Phase 5.4 implemented (schema 21, ADR 0033). VZ-003 completes with this slice. Retrieved
images and image generation remain later slices of Phase 5.

## Responsibility

Let an author read the project's locations as a schematic grouped by region, inspect the location
hierarchy and linked records, and override a derived region when the hierarchy is not enough. The
map is derived from structured data. It never fetches map tiles, geocodes, or edits entities,
world profiles, scenes, events, transitions, or the manuscript.

## Map model

- **Locations:** active entities of kind `location` in the open project. Archived locations and
  cross-project records are excluded.
- **Profiles:** the active world profile for each location, with parent location, summary,
  details, review status, and evidence. Archived profiles are excluded.
- **Regions:** the effective region is the location's explicit region, else the nearest
  ancestor's effective region, else the root location's name. Descendants inherit an ancestor's
  override unless they save their own. Clearing an override restores derivation. Locations with
  no effective region are grouped under **No region**, sorted last.
- **Hierarchy:** depth and path derive from active parent links. Active child locations are listed
  per location.
- **Linked records:** seated active organizations (organization entities with an active profile
  whose seat is this location), active scenes and events whose location is this location, and
  active world transitions affecting this location. Only direct saved links are used.
- **Ordering:** regions and locations use deterministic case-insensitive ordering with stable id
  tie-breakers. Reads are deterministic and project-isolated.

## Storage, commands, and audit

Schema version 21 adds `location_map_placements`: id, project_id, entity_id, required
`region_label` (≤80 characters), created_at, and updated_at. A unique `(project_id, entity_id)`
pair allows one override per location. The entity foreign key uses `ON DELETE RESTRICT`, and an
index covers project lookup. A row exists only while an explicit region is saved.

Three commands own access:

- `get_location_map` returns the active locations with entity, profile, parent, explicit and
  effective region, depth, path, children, organizations, scenes, events, and transitions.
- `save_location_map_placement` accepts an active same-project location and a trimmed, non-empty
  region label of at most 80 characters with no disallowed control characters.
- `clear_location_map_placement` removes an explicit region and rejects a location with no saved
  override.

Writes are transactional, project-isolated, and audited as `location_map.placement_saved` or
`location_map.placement_cleared`. They never change entities, world profiles, scenes, events,
world transitions, or the manuscript. The browser mock mirrors the rules, migrates internal
schema 20→21, and seeds demo profiles for Saltmere, The Harbour Office (seated at Saltmere), and
the added child location **The Inland Road**.

## UI

**Map** is the fourth section of the **Narrative structure** Project tab, beside **Story graph**
(default), **Timeline**, and **Frames & timelines**. The Project desk keeps eleven tabs. The view
states: “Schematic from parent locations and regions; not real-world geography.”

- **Schematic:** regions are grouped sections. Each location is a focusable button with region
  source and profile review labels. Arrow keys, Home, and End move roving focus; Enter selects.
  SVG connectors appear only between a parent and child in the same region. Cross-region parent
  links are shown in the inspector and table.
- **Filters:** search with `/`, Region, and profile/review status, with counts, reset, and
  no-match states. Search covers location names, regions, profile text, path, children,
  organizations, scenes, events, and transitions.
- **Inspector:** region and region source (yours or derived), parent and children, profile review,
  summary and details, seated organizations, scenes, events, transitions, and evidence source
  jumps. Actions are **Edit region**, **Open location**, **Open scene**, and **Open event**.
  Stale evidence stays disabled with an explanation.
- **Table view:** lists location, region, source, parent, profile review, and linked-record counts
  for every filtered location. Selecting a row updates the inspector.
- **Region dialog:** Region field with existing-region suggestions, help explaining that an empty
  field derives the region, inline validation, **Save region**, **Clear saved region** when an
  override exists, `Ctrl/Cmd+Enter`, Escape, and focus return. Saving an empty field clears an
  existing override; saving an empty field with no override shows “Enter a region name before
  saving.”
- **Navigation:** **Open location** closes the Project dialog and focuses the location in the
  Entities drawer. **Open scene** and **Open event** focus the record in the Scenes & events
  drawer. Evidence source jumps open the existing source view with **Back to map**, which reopens
  **Narrative structure → Map**.
- **States:** loading, error with Retry, empty state pointing to Entities, and no-match state.

## Accessibility and sizing

Keyboard access is complete without pointer dragging. All actions are visible buttons, focus is
visible, and `prefers-reduced-motion` is respected. Text stays at 10 px minimum. The layout is
list-first below the `lg` breakpoint and fits 1440×1000, 1280×800, and 760×900 with no horizontal
overflow or clipped actions. The table region is focusable and scrolls horizontally inside its
own container.

## Acceptance criteria

- An author can read active locations grouped by region, move between locations with the
  keyboard, inspect hierarchy and linked records, and open the location, scene, event, or evidence
  source.
- Saving a region overrides the derived region for that location and its descendants; clearing
  restores derivation; changes persist across reload.
- The map never edits source records and never makes external requests.
- Rust, mock parity, RTL, Playwright, and axe coverage verify rules, focus, keyboard, persistence,
  viewport fit, and no console errors or external requests.

## Deferred

- Stored x/y coordinates, drag placement, freeform layout, zoom, and map tiles.
- Geocoding, route generation, and real-world geography validation.
- Project archive inclusion and reconciliation (WS-007).
- Editable story graph layout, causal edges, and plotline models (TP-004/TP-005).
- Retrieved image providers and generation (Phase 5.5).

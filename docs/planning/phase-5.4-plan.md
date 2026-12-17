# Phase 5.4 Plan: Structured-Data Location Maps

- **Status:** delivered; region-based location maps, schema 21, three commands, mock parity,
  **Map** Narrative structure section, accessible schematic/table/inspector/dialog, tests, and docs
- **Date:** 2026-12-16
- **Requirements:** VZ-003 (completes), VZ-001, PR-002, PR-004
- **Decision:** [ADR 0033](../adr/0033-location-maps.md)
- **Specifications:** [Location maps](../components/location-maps.md),
  [Narrative structure](../components/narrative-structure.md),
  [Visualization studio](../modules/visualization-studio.md)
- **Schema:** version 21 (`0021_location_map_placements.sql`)

## Goal

Turn the existing location hierarchy and world profiles into a readable, keyboard-accessible
schematic map without external tiles, geocoding, or automatic changes to story records. Authors
can group locations into regions, override a derived region, inspect linked records and evidence,
and fall back to a complete table view.

## Scope delivered

- **Schema 21** adds `location_map_placements` with project id, entity id, required region label
  (≤80 characters), timestamps, unique `(project_id, entity_id)`, and an entity foreign key with
  `ON DELETE RESTRICT`. `LATEST_SCHEMA_VERSION` is 21. The manifest schema stays 1.
- **Rust domain, DTO, and application modules** validate region labels and enforce:
  - effective region = explicit region, else nearest ancestor effective region, else root location
    name; descendants inherit unless they override; clearing restores derivation;
  - **No region** sorts last; regions and locations use deterministic case-insensitive order with
    stable id tie-breakers;
  - active same-project locations only; archived locations, archived profiles, and cross-project
    records are excluded;
  - `get_location_map` returns entity, active world profile (parent, summary, details, review,
    evidence), explicit/effective region, depth/path, active children, seated active
    organizations, active scenes and events at the location, and active transitions affecting it;
  - `save_location_map_placement` rejects empty, overlong, or control-character region labels;
    `clear_location_map_placement` rejects locations with no explicit region;
  - writes are transactional, project-isolated, audited as `location_map.placement_saved` or
    `location_map.placement_cleared`, and never edit entities, profiles, scenes, events,
    transitions, or the manuscript.
- **Three commands:** `get_location_map`, `save_location_map_placement`, and
  `clear_location_map_placement`, wired through Tauri, regenerated contracts (246 types), typed
  `CommandMap`, query keys, and invalidations.
- **Browser mock parity** in `apps/desktop/src/lib/mock/location-map.ts` with rules, internal
  schema 20→21 migration, and demo seed: profiles for Saltmere, The Harbour Office (seated at
  Saltmere), and the added child location **The Inland Road**. Router wiring stays thin inside
  `mock-backend.ts`.
- **UI:** **Map** is the fourth **Narrative structure** section beside **Story graph** (default),
  **Timeline**, and **Frames & timelines**, keeping the existing Project tabs. The view includes:
  - the note “Schematic from parent locations and regions; not real-world geography.”;
  - region-grouped sections with focusable location buttons, roving arrow/Home/End focus, Enter
    selection, and SVG connectors only within a region; cross-region parent links appear in the
    inspector and table;
  - search with `/`, Region and profile/review filters, counts, reset, and no-match states;
  - inspector with region source (yours/derived), parent/children, profile review, summary/details,
    seated organizations, scenes, events, transitions, evidence source jumps, **Edit region**,
    **Open location**, **Open scene**, and **Open event**;
  - table view listing all location facts;
  - region dialog with existing-region suggestions, empty-means-derived help, inline validation,
    `Ctrl/Cmd+Enter`, Escape, and focus return;
  - empty state pointing to Entities, loading state, and error with Retry;
  - source return reopens **Map**; **Open location** opens the Entities drawer focused on the
    location; list-first layout at 760×900 with no horizontal overflow.

## Non-goals and deferrals

- No x/y coordinates, drag placement, freeform layout, zoom, or stored map tiles.
- No geocoding, external map requests, route generation, or real-world geography claims.
- No automatic changes to location profiles, hierarchy, scenes, events, transitions, or manuscript.
- No editable story graph layout, causal edges, or plotline models (TP-004/TP-005 remain deferred).
- Phase 5.5 retrieved image providers and VZ-004/VZ-005 remain deferred.

## Verification

- Rust: domain validation; migration 21 fresh/backup and v20→v21 upgrade preserving existing
  records; placement constraints and restrictive entity delete; service tests for region
  inheritance, override/clear, validation, active/project isolation, linked records and evidence,
  audit events, unchanged records, and deterministic reads.
- Mock parity: `src/lib/mock/location-map.test.ts` for seed, inheritance, override/clear,
  validation, project isolation, unchanged records, and schema 20→21 migration.
- RTL: `location-map-model.test.ts` for filters, grouping, options, and layout;
  `location-map-view.test.tsx` for schematic, inspector, keyboard navigation, filters, table,
  region dialog validation/save/clear/focus return, empty state, and loading/error Retry.
- Playwright: `location-map.spec.ts` for demo map, keyboard navigation, region override/clear with
  reload persistence, new location flow, location/scene/event navigation, source return to Map,
  table view, empty new project, and 760 layout; existing specs updated for four sections and five
  demo entities.
- Axe: map, table, and region dialog at 1440×1000, 1280×800, and 760×900.
- Final full-gate results and browser audit notes are recorded in `WORKLOG.md`.

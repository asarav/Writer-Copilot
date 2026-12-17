# Phase 5 Rest — Visualization Foundation Outline

Phase 5 turns the structured story records from Phases 2–4 into author-curated visual
understanding: a local visual library, derived graphs and timelines, curated boards, structured
maps, and eventually consent-gated image retrieval. Every slice stays local-first and
author-controlled. No slice silently selects, generates, or publishes an asset, and no slice sends
manuscript or asset data to an external service without a later ADR and explicit consent.

Each slice needs its own execution plan, ADR, schema migration when it stores new data, and Rust,
mock, Vitest, Playwright, and accessibility coverage. Phase 5.1 is delivered in
[`phase-5.1-plan.md`](phase-5.1-plan.md) with [ADR 0030](../adr/0030-visual-assets-and-publication-rights.md),
schema version 19, and the updated
[visual asset lifecycle specification](../components/visual-asset-lifecycle.md). Phase 5.2 is
delivered in [`phase-5.2-plan.md`](phase-5.2-plan.md) with
[ADR 0031](../adr/0031-derived-story-graph-and-timeline.md), a read-only `get_story_map` snapshot,
and no schema change (still version 19). Phase 5.3 is delivered in
[`phase-5.3-plan.md`](phase-5.3-plan.md) with [ADR 0032](../adr/0032-visual-boards.md), schema
version 20, and the **Visuals** Library/Boards studio. Phase 5.4 is delivered in
[`phase-5.4-plan.md`](phase-5.4-plan.md) with [ADR 0033](../adr/0033-location-maps.md), schema
version 21, and the **Narrative structure** **Map** section.

| Slice | Outcome                                                                                                             | Requirements                          | Decision    | Schema              | Depends on          |
| ----- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ----------- | ------------------- | ------------------- |
| 5.1   | Local visual library: imported images, provenance, lifecycle, separate publication rights, entity links, gallery UI | VZ-001, VZ-002                        | ADR 0030    | 0019                | Phase 2.1           |
| 5.2   | Native story graph and timeline derived from existing records, with accessible table fallback                       | VZ-003 starts; TP-004/TP-005 prepared | ADR 0031    | derived / read-only | 5.1, Phases 2.3–2.4 |
| 5.3   | Author-curated visual canon boards and mood boards from assets and record cards; explicit exploratory markers       | VZ-002                                | ADR 0032    | 0020                | 5.1                 |
| 5.4   | Location maps derived from location hierarchy and world profiles, with optional author region overrides             | VZ-003 completes                      | ADR 0033    | 0021                | 5.1, Phase 2.5      |
| 5.5   | Retrieved image providers behind consent, license review, and rights attribution                                    | VZ-004, VZ-005                        | ADR pending | pending             | 5.1, ADR 0007       |

## 5.1 Visual library foundation

Delivered on 2026-12-16. Detailed scope, schema, commands, validation, UI, tests, and delivery
verification live in [`phase-5.1-plan.md`](phase-5.1-plan.md). Delivers VZ-001 (common asset model
and provenance) and VZ-002 (visual canon requires author approval).

- Local PNG, JPEG, and WebP imports copied atomically under `assets/images/<asset-id>/`; SVG and
  other active formats are rejected by magic-byte checks.
- Schema 19 `visual_assets` and `visual_asset_entities` with provenance, lifecycle, independent
  publication-rights review, and entity links.
- Six typed commands, Tauri handlers, generated contracts, and browser-mock parity.
- **Visuals** Project tab with gallery, type and canon-status filters with counts, detail, import,
  edit, entity picker, lifecycle and publication controls, supersede confirmation, missing-file
  handling, and read-only superseded state.
- No network access, external provider, image generation, retrieved images, boards, graphs, or
  automatic approval.

## 5.2 Native story graph and timeline (delivered)

Delivered on 2026-12-16. Detailed scope, contract, rules, UI, tests, and verification live in
[`phase-5.2-plan.md`](phase-5.2-plan.md). VZ-003 starts here and completes in 5.4; TP-004 and
TP-005 remain prepared, not delivered.

- Read-only `get_story_map` derives one active, project-isolated snapshot from existing entities,
  relationships, scenes, events, narrative frames, and timelines. No migration; schema stays 19.
- **Narrative structure** has a segmented switcher: **Story graph** (default), **Timeline**, and
  **Frames & timelines** (existing management unchanged).
- Story graph draws only saved relationships (not chronology as cause) with deterministic layout,
  keyboard nodes and Enter selection, connection buttons, relationship table fallback, search,
  entity/relationship kind, frame and timeline filters, counts, reset, inspector, record
  navigation, and evidence source jumps.
- Timeline shows story, reveal, and manuscript order with frame/timeline/scope filters, search,
  ordered rows, an explicit **No order set** group, scene/event table fallbacks, and status badges.
- Empty/error/no-match states point to Entities or Scenes & events; `/` focuses search; layout is
  list-first at 760×900 with no horizontal overflow; Rust, mock, RTL, Playwright, and axe tests
  cover the slice.

Out of scope: editable graph layout, stored node coordinates, automatic causal inference,
plotline generation, simulation, graph editing, timeline dragging, and schema changes for stored
coordinates.

## 5.3 Visual canon boards and mood boards (delivered)

Delivered on 2026-12-16. Detailed scope, rules, commands, UI, tests, and verification live in
[`phase-5.3-plan.md`](phase-5.3-plan.md), [ADR 0032](../adr/0032-visual-boards.md), and the
[visual boards specification](../components/visual-boards.md).

- Author-curated visual canon boards and mood boards made from visual assets, entity cards, scene
  or event cards, and meaning records.
- Schema 20 `visual_boards` and `visual_board_items` store ordered slots inside optional named
  groups, three size presets (Standard, Wide, Tall), and item notes separately from referenced
  records. Board writes never edit assets, entities, scenes, events, or meaning records.
- Visual canon boards accept only canon-approved assets. Mood boards accept active non-superseded
  assets and mark non-approved assets **Exploratory · Not canon approved**. Existing canon-board
  assets that lose approval keep an explicit warning. Archived/missing targets resolve with
  labels; duplicates, archived/superseded targets, and more than 100 items are rejected.
- **Visuals** uses segmented **Library** (default) and **Boards** views, keeping the existing Project tabs.
  Board cards expose Move earlier, Move later, Edit item, Remove, and View asset actions. Board
  deletion is confirmed and audited and cascades board items only. No automatic selection,
  composition, approval, retrieval, or generation exists.

Deferred: freeform drag placement and stored x/y coordinates, board image/PDF export until the
Phase 8 export pipeline, collaborative boards, generative boards, and automatic image retrieval.

## 5.4 Maps from structured data (delivered)

Delivered on 2026-12-16. Detailed scope, rules, commands, UI, tests, and verification live in
[`phase-5.4-plan.md`](phase-5.4-plan.md), [ADR 0033](../adr/0033-location-maps.md), and the
[location maps specification](../components/location-maps.md). VZ-003 completes.

- Schema 21 `location_map_placements` stores optional author region overrides per active location.
  Effective region derives from the explicit region, else the nearest ancestor effective region,
  else the root location name; descendants inherit unless they override, and clearing restores
  derivation. **No region** sorts last.
- Three typed commands (`get_location_map`, `save_location_map_placement`,
  `clear_location_map_placement`) return active locations with profiles, hierarchy, seated
  organizations, scenes, events, transitions, and evidence; writes are validated,
  project-isolated, audited, and never edit source records.
- **Map** is the fourth **Narrative structure** section with region-grouped schematic, roving
  keyboard focus, within-region SVG connectors, inspector, table fallback, region dialog with
  existing-region suggestions, source return to Map, and list-first 760×900 layout.
- No external map tiles, geocoding, network fetches, x/y coordinates, drag placement, or
  automatic changes to location profiles or hierarchy.

Out of scope: GIS import, live map tiles, latitude/longitude validation against real geography,
automatic route generation, and model-generated maps.

## 5.5 Retrieved image providers (deferred)

Goal: consider external image retrieval only after a provider and license review exists.

- Consent-gated provider interface behind an explicit author action and a future ADR.
- Rights review before any retrieved image can enter the library and before any use can be
  approved; retain source URL, creator, attribution, license, restrictions, provider, model,
  prompt, and generation settings.
- VZ-004 stays deferred until a provider and license review is approved; VZ-005 stays deferred
  until a model/provider capability ADR (ADR 0007) and explicit consent-gated generation are
  approved.
- No provider selection, API keys, network calls, image generation, or retrieval exist in 5.1–5.4.

Triggers: approve a license-reviewed provider contract and consent-gated command boundary, add a
local credential flow, and add rights-review UI and tests before enabling any network capability.

## Cross-cutting constraints

- Visual assets and derived views are project-isolated, audited on write, and never mutate the
  manuscript or unrelated records.
- Binaries live under project asset directories; SQLite stores metadata and relationships. Do not
  place large image binaries in relational tables.
- Store the real exportable path in metadata; project archive/export (WS-007) must preserve
  assets and references when that work lands.
- All visual UI keeps the editorial paper/ink/vermilion language, visible focus, keyboard access,
  `Ctrl/Cmd+Enter` save, first-field focus, inline errors, dialog fit at 760×900, and 10 px minimum
  text.
- Accessibility coverage runs at 1440×1000, 1280×800, and 760×900. No console/page errors,
  external requests, horizontal overflow, or clipped actions.

## Verification per slice

Each slice must cover Rust migration/backup/upgrade/constraints and domain rules, mock parity,
RTL interactions and focus, Playwright author flow and reload persistence, axe scans at the three
supported desktop sizes, no external requests, and updated specification, data model, ADR index,
roadmap, traceability, deferred work, handoff, README, AGENTS, CHANGELOG, and WORKLOG.

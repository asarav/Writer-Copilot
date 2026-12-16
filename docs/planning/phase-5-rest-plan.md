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
and no schema change (still version 19).

| Slice | Outcome                                                                                                             | Requirements                          | Decision    | Schema              | Depends on          |
| ----- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ----------- | ------------------- | ------------------- |
| 5.1   | Local visual library: imported images, provenance, lifecycle, separate publication rights, entity links, gallery UI | VZ-001, VZ-002                        | ADR 0030    | 0019                | Phase 2.1           |
| 5.2   | Native story graph and timeline derived from existing records, with accessible table fallback                       | VZ-003 starts; TP-004/TP-005 prepared | ADR 0031    | derived / read-only | 5.1, Phases 2.3–2.4 |
| 5.3   | Visual canon boards and mood boards curated by the author from approved assets and record cards                     | VZ-002                                | ADR pending | pending             | 5.1                 |
| 5.4   | Maps derived from location hierarchy and world profiles, with optional author placement metadata                    | VZ-003                                | ADR pending | pending             | 5.1, Phase 2.5      |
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

## 5.3 Visual canon boards and mood boards (planned)

Goal: let the author arrange approved context into an intentional visual reference board.

- Author-curated boards made from visual assets already in the library, entity cards, scene or
  event cards, and meaning cards.
- Board layout metadata (positions, sizes, grouping, notes) stored separately from the referenced
  records; board changes never edit assets, entities, scenes, events, or meaning records.
- Only assets marked canon approved are offered by default; unapproved assets may be shown only
  with an explicit exploratory marker if a board is marked as a mood board, and the UI must say
  which assets are not canon approved.
- No automatic board composition, automatic selection, or publication approval changes.
- Export and board deletion follow the same audit, project-isolation, and accessibility rules as
  other authored records. A dedicated ADR and schema migration are required before implementation.

Out of scope: collaborative boards, freehand drawing tools, generative mood boards, and automatic
image retrieval.

## 5.4 Maps from structured data (planned)

Goal: turn the existing location hierarchy and world profiles into a readable map without forcing
an author to trace geography by hand.

- Derive location maps from the existing location hierarchy and world profiles, with optional
  author placement metadata for coordinates or regions when a derived layout is not enough.
- No external map tiles, geocoding, or network fetches. Geography is an author-facing schematic,
  not a claim about real-world coordinates.
- Show location status, hierarchy, and linked events or world transitions using existing records.
- Accessible table fallback for every derived map, keyboard navigation, and source links to
  location profiles and evidence.
- VZ-003 continues here. No automatic changes to location profiles or hierarchy.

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

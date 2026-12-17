# Phase 5.2 Plan: Native Story Graph and Timeline

- **Status:** delivered; read-only derived snapshot, `get_story_map`, **Narrative structure**
  sections, tests, accessibility, and delivery docs
- **Date:** 2026-12-16
- **Requirements:** VZ-003 starts; visualizes TP-001, TP-002, TP-003; TP-004 and TP-005 remain
  prepared, not delivered
- **Decision:** [ADR 0031](../adr/0031-derived-story-graph-and-timeline.md)
- **Components:** [Narrative structure](../components/narrative-structure.md),
  [Timeline and causality graph](../components/timeline-and-causality-graph.md),
  [Scenes and events](../components/scenes-and-events.md)
- **Schema:** unchanged at version 19; read model only

## Goal

Let an author see how their saved entities and relationships connect and how their scenes and
events line up on the story, reveal, and manuscript axes. The view is derived on demand from
existing authoritative records. It never stores a second copy, never invents causal edges, and
never hides information behind an inaccessible canvas.

## Scope

- Read-only `get_story_map` command in `crates/coauthor-core/src/application/story_map.rs`
  returning `StoryMap { frames, timelines, defaultFrameId, entities, relationships, scenes,
events }` with existing DTOs and active records only.
- Project isolation; stable deterministic order; active relationships only when both endpoints
  are active; archived records excluded; relationship evidence preserved; no synthetic causal
  edges; no schema migration or new tables.
- Tauri command registration, regenerated contracts (229 exported types), typed `CommandMap`
  entry, query key, browser mock handler and author-useful seeded story graph.
- **Narrative structure** segmented switcher: **Story graph** (default), **Timeline**, and
  **Frames & timelines** (existing management preserved). No eleventh Project tab.
- Story graph: deterministic layout, focusable node buttons with roving arrow/Home/End keys and
  Enter selection, accessible connection buttons, relationship table fallback, search, filters
  for entity kind, relationship kind, frame, and timeline, legend, counts, reset, and the note
  “Only saved relationships are drawn; chronology is not treated as cause.”
- Inspector for entity, relationship, scene, and event details, status, frame/timeline/order
  fields, connections, **Open entity**, **Open scene**, **Open event**, and current evidence
  source jumps. Opening a record closes the Project dialog and focuses the entity or scene/event
  in its existing drawer. Source jumps use the existing source-open contract with **Back to story
  map**.
- Timeline: story/reveal/manuscript axis buttons, item scope (scenes and events, scenes only,
  events only), frame and timeline filters, search, ordered rows, explicit **No order set**
  group with edit guidance, status badges, and scenes/events table fallbacks.
- Empty states pointing to Entities or Scenes & events, loading state, error state with Retry,
  no-match states with reset, `/` search focus, list-first 760×900 layout, and no horizontal page
  overflow.
- Focused UI modules `story-map-model.ts`, `story-map-view.tsx`, `story-map-graph.tsx`,
  `story-map-timeline.tsx`, `story-map-tables.tsx`, and `story-map-inspector.tsx`.

## Non-goals

No schema migration, stored layout or coordinates, drag-and-drop node movement, graph editing,
author-entered causal edges, automatic causal or plotline inference, graph simulation, timeline
dragging, boards, mood boards, maps, external requests, image generation, or model calls.
Frames and timelines are not rewritten. VZ-003 completes later with 5.4 maps; TP-004 (causality)
and TP-005 (plotlines) stay deferred.

## Backend and contracts

`ProjectSession::get_story_map` builds the snapshot from the session's active project:

- active frames and timelines in existing deterministic tree order plus `defaultFrameId`;
- active entities in stable name/id order;
- active relationships in stable kind/label/id order, filtered to those whose source and target
  are both active, with their evidence intact;
- active scenes and active events with existing links, order axes, review state, and evidence;
- no row changes, audit write, or synthetic relationship.

The command is registered in Tauri and the typed bridge. `StoryMap` is generated from the Rust
DTO; there is no new schema table or migration.

## Browser mock parity

`mock-backend.ts` implements `get_story_map` over the same active-record rules and preserves
relationship evidence. The demo project seeds four entities (Ivo Marrow, The Salt Boat,
Saltmere, The Harbour Office), four relationships (`built`, `moored at`, `oversees`,
`employed`), and Saltmere as the location on the existing scene and event. The seeded names do
not collide with demo prose or existing mention fixtures. Mock tests cover deterministic output,
empty new project, project isolation, archived exclusion, evidence preservation, and no invented
edges.

## Verification

- Rust: `application/story_map.rs` tests for empty state, active/evidence/archived/deterministic
  behavior, and project isolation.
- Mock: `src/lib/mock/story-map.test.ts`.
- RTL: `src/features/workspace/story-map-view.test.tsx` covers subview switching, filters,
  search and `/`, reset, keyboard node focus and Enter selection, connections, table fallbacks,
  timeline axes and scope, **No order set**, record callbacks, evidence source, empty states, and
  the error retry state; `story-map-model.test.ts` covers deterministic grid bounds and shared
  row counts; Visual tests cover Visuals search, rights counts, required Title hint, Save note,
  and preview error retry.
- Playwright: `e2e/story-map.spec.ts` author flow creates an entity, relationship, scene, and
  event; filters and navigates the graph; opens the focused entity record; checks timeline axes,
  unplaced groups, table fallback, and 760×900 layout. Narrative, nested-dialog, keyboard,
  character-profile, and accessibility specs reflect the default graph section.
- Axe: story graph, timeline, relationships table, and 760px graph added to accessibility
  coverage.
- Full command results and browser audit notes are recorded in `WORKLOG.md`.

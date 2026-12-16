# Narrative structure

- **Status:** frames and timelines implemented in Phase 2.3; derived story graph and timeline
  implemented in Phase 5.2; structured-data location maps implemented in Phase 5.4
- **Requirements:** NI-005, TP-001, TP-002, TP-003, VZ-003 (completes in 5.4)
- **Decisions:** [ADR 0015](../adr/0015-narrative-frames-and-time.md),
  [ADR 0031](../adr/0031-derived-story-graph-and-timeline.md),
  [ADR 0033](../adr/0033-location-maps.md)
- **Schema:** narrative tables migration 0005; location map placements migration 0021; current
  schema version 21; Phase 5.2 adds no migration or stored layout

## What it does

The Project dialog has a **Narrative structure** tab with a segmented switcher: **Story graph**
(new default), **Timeline**, **Frames & timelines**, and **Map**. **Frames & timelines** shows
the frame tree and the timeline tree; authors create, edit, set the default, and archive frames
and timelines. **Story graph** and **Timeline** are read-only derived views of the active
narrative records. They store no layout and infer no causal edges. **Map** derives a schematic
from active locations and world profiles, with optional author region overrides stored in
`location_map_placements` (schema 21).

## Frames

Frames are project-scoped records in a tree. A frame has a label, a kind, an optional description,
an optional parent, and a sort order.

- The kinds match the fact frame values: `objective`, `narrator`, `character`, `legend`, `dream`,
  `vision`, `hypothetical`, `forged`, `embedded`, `readerInference`, and `unresolved`.
- One active default frame exists per project. It is an `objective` root.
- Sibling labels are unique within one parent, ignoring case. The same label may exist under
  different parents.
- Parent frames must be active and in the same project. Cycles are rejected.
- A frame with active children cannot be archived.
- The default frame cannot be archived. Set another active objective root as default first.
- Archive hides the frame from the active structure and keeps its row and audit history.

## Timelines

Timelines are project-scoped records in a tree. A timeline has a label, kind, optional
description, optional parent, and sort order.

- Multiple root `story` timelines are allowed.
- A `branch` must have a parent timeline. The parent may be a story or another branch.
- Parent timelines must be active and in the same project. Cycles are rejected.
- Sibling labels are unique within one parent, ignoring case.
- A timeline with active child branches cannot be archived.
- There is no default timeline. An unassigned timeline is valid.

## Existing facts and relationships

Phase 2.3 does not rewrite the frame enum or timeline text on facts and relationships. On project
open the service seeds:

- the default objective frame;
- one child frame for each frame kind already used by a fact or relationship;
- one root story timeline for each distinct non-empty timeline label.

The seed is idempotent and runs once per project through `narrative_seed_v1`. Stored facts and
relationships keep their current values and meaning. Phase 2.4 adds frame and timeline IDs to the
new scene and event rows.

## Order contract

The shared order fields are `storyOrder`, `revealOrder`, and `manuscriptOrder`. They are
independent axes. The same value may appear on different axes. Phase 2.3 provides the DTO and the
validator. Phase 2.4 adds the columns and unique indexes per timeline and axis.

## Derived story graph and timeline (Phase 5.2)

`get_story_map` returns `StoryMap { frames, timelines, defaultFrameId, entities, relationships,
scenes, events }` from active project records only. It reuses existing DTOs and loaders, keeps
relationship evidence, excludes archived entities/relationships/scenes/events, includes a
relationship only when both endpoints are active, and orders output deterministically. It is
read-only and project-isolated; there is no schema change or stored coordinate.

- **Story graph** draws only saved relationships. Nodes and connection buttons are HTML controls
  with a deterministic grid; SVG lines are decorative and hidden from assistive technology.
  Nodes support roving arrow/Home/End focus and Enter selection. Search covers entity labels;
  filters cover entity kind, relationship kind, frame, and timeline; counts, reset, legend, a
  relationship table fallback, and `/` search focus are available. The view states: “Only saved
  relationships are drawn; chronology is not treated as cause.”
- **Timeline** switches story, reveal, and manuscript order; filters by scope (scenes and events,
  scenes only, events only), frame, timeline, and search; lists ordered rows with status badges;
  and keeps missing values under an explicit **No order set** group with edit guidance. Scenes and
  events have table fallbacks. `/` focuses timeline search.
- **Inspector** shows the selected entity, relationship, scene, or event with status,
  frame/timeline/order fields, and connections. **Open entity** closes the Project dialog and
  focuses that entity in the Entities drawer; **Open scene** and **Open event** focus the record
  in the Scenes & events drawer. Current relationship and event evidence can open the existing
  source jump with **Back to story map**; stale evidence stays disabled.
- Empty states point to Entities or Scenes & events. Loading, error with Retry, and no-match states
  are explicit. The layout is list-first at 760×900 with no page horizontal overflow.

## API

| Command                       | Purpose                                                            |
| ----------------------------- | ------------------------------------------------------------------ |
| `get_narrative_structure`     | Return active frames, active timelines, and the default frame ID.  |
| `get_story_map`               | Return the derived read-only active story graph and timeline data. |
| `create_narrative_frame`      | Add a root or child frame.                                         |
| `update_narrative_frame`      | Edit a frame or move it under another parent.                      |
| `set_default_narrative_frame` | Set an active objective root as default.                           |
| `archive_narrative_frame`     | Hide a non-default frame with no active children.                  |
| `create_narrative_timeline`   | Add a story timeline or a branch.                                  |
| `update_narrative_timeline`   | Edit a timeline or move a branch.                                  |
| `archive_narrative_timeline`  | Hide a timeline with no active child branches.                     |

Every create, update, archive, and default change writes an audit event.

## Tests

- Rust: schema v4→v5, v4 backup, default frame, legacy seeding, frame cycles, sibling labels,
  default and archive rules, timeline parent/kind/cycle/archive rules, project isolation, audit,
  and independent order axes.
- Mock: the same commands and failure rules.
- RTL: nested frame, default change, frame archive, story timeline, and branch.
- Playwright: full frame and timeline flows.
- Axe: narrative structure view, frame dialog, timeline dialog, and archive confirmation.

## Limitations

- No restore for archived frames or timelines.
- No drag-and-drop or ordering controls. New records append to the end of the sibling list.
- Story graph layout is deterministic and read-only: no stored node coordinates, dragging, graph
  editing, inferred causality, or plotline model. Causal and plotline requirements TP-004 and
  TP-005 remain deferred.
- Timeline has no drag reordering; edit order on the scene or event record. Missing order stays
  visible under **No order set**.
- Existing fact and relationship frame/timeline values are not linked by foreign key in the
  frame-management slice.
- World rules, exceptions, and social responses require active frames and optional active timelines;
  archiving a frame/timeline preserves existing history, and new authoring requires an active
  choice. See [world-rules-and-social-response.md](world-rules-and-social-response.md).
- Scenes and events are delivered in Phase 2.4 and visualized read-only here.
- **Map** is schematic only: no x/y coordinates, drag placement, map tiles, geocoding, or
  real-world geography. Region overrides are stored per location; effective regions derive from
  the hierarchy unless overridden. See [location-maps.md](location-maps.md).

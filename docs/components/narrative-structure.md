# Narrative structure

- **Status:** implemented in Phase 2.3
- **Requirements:** NI-005, TP-001, TP-002, TP-003
- **Decision:** [ADR 0015](../adr/0015-narrative-frames-and-time.md)
- **Schema:** version 5, `narrative_frames` and `narrative_timelines`

## What it does

The Project dialog has a **Narrative structure** view. It shows the frame tree and the timeline
tree. Authors create, edit, set the default, and archive frames and timelines. There is no graph
and no timeline canvas.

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

## API

| Command                       | Purpose                                                           |
| ----------------------------- | ----------------------------------------------------------------- |
| `get_narrative_structure`     | Return active frames, active timelines, and the default frame ID. |
| `create_narrative_frame`      | Add a root or child frame.                                        |
| `update_narrative_frame`      | Edit a frame or move it under another parent.                     |
| `set_default_narrative_frame` | Set an active objective root as default.                          |
| `archive_narrative_frame`     | Hide a non-default frame with no active children.                 |
| `create_narrative_timeline`   | Add a story timeline or a branch.                                 |
| `update_narrative_timeline`   | Edit a timeline or move a branch.                                 |
| `archive_narrative_timeline`  | Hide a timeline with no active child branches.                    |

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
- No graph or timeline visualization.
- Existing fact and relationship frame/timeline values are not linked by foreign key in this slice.
- World rules, exceptions, and social responses require active frames and optional active timelines;
  archiving a frame/timeline preserves existing history, and new authoring requires an active
  choice. See [world-rules-and-social-response.md](world-rules-and-social-response.md).
- Scenes and events remain Phase 2.4 work.

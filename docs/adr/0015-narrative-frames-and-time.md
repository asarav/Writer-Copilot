# ADR 0015: Narrative frames and time structure

- **Date:** 2026-12-14
- **Status:** accepted
- **Requirements:** NI-005, TP-001, TP-002, TP-003
- **Related:** ADR 0005, ADR 0013, ADR 0014

## Context

Phase 2.1 and 2.2 store facts and relationships with a frame enum and a free-text timeline
label. That is enough for a single flat story, but not for nested accounts, legends inside
legends, parallel timelines, or separate story, reveal, and manuscript order.

Scenes and events in Phase 2.4 need stable frame and timeline IDs. If they define their own
strings first, those rows would need a later migration. This ADR settles the structure first.

## Decision

### Frames

Frames are project-scoped records in a tree. A frame stores:

- UUIDv7 frame ID and project ID;
- optional parent frame ID;
- label and normalized label;
- kind from the existing frame values: `objective`, `narrator`, `character`, `legend`, `dream`,
  `vision`, `hypothetical`, `forged`, `embedded`, `reader_inference`, or `unresolved`;
- optional description;
- sort order;
- default flag, created and updated timestamps, and archive time.

Rules:

- Each project has one active default outer frame. It has kind `objective` and no parent.
- A parent must be an active frame in the same project. Cycles are rejected.
- Sibling labels are unique within one parent, ignoring case. The same label can exist under
  different parents.
- A frame with active children cannot be archived.
- The default frame cannot be archived. Set another active root frame as default first.
- Archive keeps the row and its history. It is not a hard delete.

### Timelines

Timelines are project-scoped records in a tree. A timeline stores:

- UUIDv7 timeline ID and project ID;
- optional parent timeline ID;
- label and normalized label;
- kind: `story` or `branch`;
- optional description;
- sort order, created and updated timestamps, and archive time.

Rules:

- Multiple root `story` timelines are allowed. This supports parallel worlds.
- A `branch` must have a parent timeline. The parent can be a story or another branch.
- A parent must be active and in the same project. Cycles are rejected.
- Sibling labels are unique within one parent, ignoring case.
- A timeline with active child branches cannot be archived.
- There is no default timeline. An unassigned timeline is valid.

### Existing facts and relationships

Phase 2.3 does not rewrite existing fact or relationship `frame` and `timeline` values and does
not add foreign keys to those tables. The service seeds:

- the default objective frame;
- one child frame for each frame kind already used by a fact or relationship;
- one root story timeline for each distinct non-empty timeline label already stored.

These seeded records are a readable structure view. Stored claims keep their current meaning.
Phase 2.4 will add frame and timeline foreign keys to the new scene and event rows. Existing fact
and relationship rows can gain links in a later compatibility migration.

### Order

The shared order fields are:

- `storyOrder`;
- `revealOrder`;
- `manuscriptOrder`.

The three axes are independent. The same position value may appear on different axes. Phase 2.3
defines the DTO and a validator with a bounded non-negative position. Phase 2.4 adds the columns
and unique indexes per timeline and axis.

## Alternatives considered

- **Keep only the frame enum and free-text timeline.** It cannot identify two different character
  accounts or two parallel timelines. Phase 2.4 would need to replace it later.
- **Use a flat frame list without parents.** It cannot represent nested stories or accounts.
- **Create one global default timeline.** Many stories have parallel or unassigned time. A default
  timeline would invent a structure the author did not choose.
- **Add foreign keys to facts and relationships now.** It expands this slice into a data rewrite
  of accepted Phase 2.1 and 2.2 rows. Seed matching records now and link records when scenes and
  events need the shared IDs.
- **Add a position table now.** Scenes and events need per-record positions. A separate table would
  duplicate the planned columns and create two sources of truth.

## Consequences

- Migration `0005_narrative_structure.sql` raises the schema to version 5.
- The default frame is created by the Rust service on project create and open. Migrations run
  before a fresh project has a project identity, so SQL alone cannot create it safely.
- Every frame and timeline create, update, archive, and default change writes an audit event.
- The Project dialog gains a Narrative structure view. It is desktop-only and has no graph or
  timeline canvas.
- Scenes, events, extraction, inference, and graph visualization remain out of scope for Phase
  2.3. Phase 5.2 later adds a read-only derived story graph and timeline without changing these
  tables; see [ADR 0031](0031-derived-story-graph-and-timeline.md).
- ADR 0006's temporal-model topic is resolved by this ADR. Do not write a separate ADR 0006.

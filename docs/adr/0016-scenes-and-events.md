# ADR 0016: Scenes and events

- **Date:** 2026-12-14
- **Status:** accepted
- **Requirements:** NI-004, NI-005, TP-001, TP-003
- **Related:** ADR 0003, ADR 0005, ADR 0013, ADR 0014, ADR 0015

## Context

Phase 2.1–2.3 provide entities, facts, relationships, frames, and timelines. Scene and event
records are the next shared narrative foundation. They must point at committed manuscript source,
carry author-entered narrative context, and preserve review and archive history.

A scene is a unit inside one manuscript document. An event is a story-world unit that can stand
alone or connect to scenes. They need different fields and different source anchors. One shared
record would make the document link and block range optional in ways that weaken both concepts.

## Decision

### Scenes

A scene belongs to one project and one manuscript document. A scene stores:

- UUIDv7 ID and project ID;
- document ID, committed revision ID, and a top-level block range;
- title, summary, frame ID, optional timeline ID, and optional location entity;
- story, reveal, and manuscript order values;
- review state, review note, created, updated, reviewed, and archived times.

The revision must belong to the document and project. The block range must exist in that committed
revision. Draft text is never used. A newer current revision makes the scene anchor stale. The app
shows the stale state and never re-anchors the scene silently. Archiving the document also makes
the anchor stale.

### Events

An event belongs to one project. An event stores:

- UUIDv7 ID and project ID;
- title, summary, frame ID, optional timeline ID, and optional location entity;
- optional time label and valid-from and valid-to labels;
- story, reveal, and manuscript order values;
- review state, review note, created, updated, reviewed, and archived times.

An event has no document link. An event can exist without a scene. A `scene_events` join connects
one event to zero or more scenes.

### Shared rules

- `scene_participants` and `event_participants` link active project entities. A location must be an
  active entity of kind `location`. Same-name entities remain separate by ID.
- Frames and timelines must be active and in the same project.
- Order uniqueness applies per table, per timeline, and per axis. A scene and an event may share a
  position. Use partial unique indexes for active rows and treat a missing timeline as one bucket.
- Events use the shared `evidence` table through `event_evidence`. Scenes use their committed block
  range as their source anchor.
- Editing a reviewed scene or event resets it to `unreviewed`. `superseded` is terminal.
- Archive keeps rows, links, and evidence. There is no restore in this slice.
- Every create, edit, review, link, unlink, archive, and supersede writes an audit event.

## Alternatives considered

- **One polymorphic narrative record.** A single table would make the document anchor, block range,
  and time labels optional for both concepts. The rules would be weaker and queries less clear.
- **Put scenes inside the manuscript JSON.** Scenes are author-entered metadata with review history
  and links. Manuscript revisions stay the authoritative text and should not carry mutable metadata.
- **Use only a document and block without a revision.** The blocks could drift when the document
  changes. A committed revision makes staleness observable.
- **Require every event to link to a scene.** Events can exist before their scene is written. Force a
  link would make the author invent a scene or leave the event out.
- **Reuse one order table for scenes and events.** ADR 0015 rejected a position table because the
  scene and event rows own their positions. Separate partial indexes keep one source of truth.

## Consequences

- Migration `0006_scenes_and_events.sql` raises the schema to version 6.
- Existing migrations and Phase 2.1–2.3 data stay unchanged.
- The workspace gains a Scenes & events drawer with separate scene and event views.
- No extraction, inference, automatic ordering, graph, timeline canvas, or restore is added.
- NI-004 scene and event records become implemented; NI-005 and TP-001/TP-003 gain scene and event
  consumers.

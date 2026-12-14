# Scenes and Events

- **Status:** implemented in Phase 2.4
- **Requirements:** NI-004, NI-005, TP-001, TP-003
- **Decision:** [ADR 0016](../adr/0016-scenes-and-events.md)
- **Schema:** version 6, migration `0006_scenes_and_events.sql`

## Contract

A scene is one authored unit inside one manuscript document. An event is a story-world unit that
can stand alone or link to scenes. The rows are separate because their source anchors differ: a
scene points at a committed block range, while an event can gather evidence from several blocks.

Both records carry:

- a UUIDv7 ID and `project_id`;
- title and optional summary;
- frame ID and optional timeline ID;
- optional location entity;
- independent `storyOrder`, `revealOrder`, and `manuscriptOrder` values;
- review state, review note, review time, and archive time.

A scene also carries `document_id`, `revision_id`, `start_block`, and `end_block`. The revision must
be committed and belong to the document. The block range must exist in that revision.

## Links

| Join table           | Links                             | Rule                                         |
| -------------------- | --------------------------------- | -------------------------------------------- |
| `scene_events`       | one event to zero or more scenes  | both rows must be active in the same project |
| `scene_participants` | one scene to active entities      | duplicate links are rejected                 |
| `event_participants` | one event to active entities      | duplicate links are rejected                 |
| `event_evidence`     | one event to shared evidence rows | anchors use committed revisions              |

A location must be an active entity of kind `location`. Same-name entities stay separate by ID.
Frames and timelines must be active and project-scoped.

## Order rules

Order is unique per table, timeline, and axis. A null timeline is one bucket. A scene and an event
may share a position because their tables and indexes are separate. Values are non-negative and
bounded at 1,000,000. All three axes are independent; a missing value does not participate in the
unique index.

## Source staleness

A scene compares its stored revision with the document's current committed revision. The anchor is
stale when the document is archived or missing, the revision is missing, a newer revision is
current, or the block range no longer exists. The stored revision and block indexes never change
on their own. Editing a scene can deliberately choose the current revision and blocks.

Event evidence follows the shared evidence contract. Each anchor stores the document, revision,
block index, optional character range, excerpt, and SHA-256 hash. A newer document revision or a
missing block marks the evidence stale. The excerpt stays visible.

## Review and archive

- New and edited records are `unreviewed`.
- Editing a reviewed record resets it to `unreviewed` and clears the note and review time.
- `superseded` is terminal. A superseded record cannot be edited or reviewed again.
- Archive hides the row from active lists but keeps all joins and evidence.
- There is no restore for archived scenes or events.
- Every create, update, review, link, unlink, archive, and supersede writes an audit event.

## Commands

| Command                    | Result             | Purpose                                 |
| -------------------------- | ------------------ | --------------------------------------- |
| `list_scenes`              | `Scene[]`          | List scenes for the project or document |
| `create_scene`             | `Scene`            | Add an unreviewed scene                 |
| `update_scene`             | `Scene`            | Edit a scene and reset review           |
| `review_scene`             | `Scene`            | Confirm, reject, defer, or supersede    |
| `archive_scene`            | `null`             | Archive a scene                         |
| `link_scene_participant`   | `Scene`            | Add an active entity participant        |
| `unlink_scene_participant` | `Scene`            | Remove a participant                    |
| `list_events`              | `NarrativeEvent[]` | List active events                      |
| `create_event`             | `NarrativeEvent`   | Add an unreviewed event                 |
| `update_event`             | `NarrativeEvent`   | Edit an event and reset review          |
| `review_event`             | `NarrativeEvent`   | Confirm, reject, defer, or supersede    |
| `archive_event`            | `null`             | Archive an event                        |
| `link_event_scene`         | `NarrativeEvent`   | Connect an event to a scene             |
| `unlink_event_scene`       | `NarrativeEvent`   | Remove a scene link                     |
| `link_event_participant`   | `NarrativeEvent`   | Add an active entity participant        |
| `unlink_event_participant` | `NarrativeEvent`   | Remove a participant                    |
| `link_event_evidence`      | `NarrativeEvent`   | Attach a committed source block         |
| `unlink_event_evidence`    | `NarrativeEvent`   | Remove an evidence anchor               |

## UI

The workspace toolbar opens a **Scenes & events** drawer. It has Scenes and Events views.

- Scene list: filter by active document, then order by document title and manuscript order.
- Scene detail: document, revision, and block range; frame, timeline, location, order, linked
  events, participants, review badge, source jump, stale warning, review actions, and archive.
- Event list: order by manuscript order and creation time.
- Event detail: frame, timeline, time labels, location, order, linked scenes, participants,
  evidence cards, source jump, stale warning, review actions, and archive.
- Create and edit dialogs include all fields, block selection from committed revisions, and
  participant and scene checkboxes.
- Confirmation dialogs guard archive and terminal supersede.

There is no graph, timeline canvas, drag-and-drop, automatic ordering, extraction, or mobile
layout. The drawer is checked at 1440×1000 and 760×900.

# World Records

- **Status:** implemented in Phase 2.5
- **Requirements:** WW-001, WW-002 static foundation
- **Decision:** [ADR 0017](../adr/0017-world-records.md)
- **Schema:** version 7, migration `0007_world_profiles.sql`

## Contract

A world profile is the static, author-entered record for one location or organization entity. It
does not change event outcomes or simulate world state.

A profile stores:

- a UUIDv7 ID and `project_id`;
- one entity ID and the derived profile kind, `location` or `organization`;
- an optional parent entity and an optional seat entity;
- summary and details;
- founded and dissolved labels;
- review state, review note, review time, and archive time.

The profile kind always matches the entity kind. The entity kind cannot change while an active
profile exists. Archive the profile first.

## Structure rules

| Rule             | Location                                      | Organization                                  |
| ---------------- | --------------------------------------------- | --------------------------------------------- |
| Parent           | active location in the same project           | active organization in the same project       |
| Seat             | not allowed                                   | active location in the same project           |
| Self-parent      | rejected                                      | rejected                                      |
| Cycles           | rejected                                      | rejected                                      |
| Active profiles  | at most one per entity                        | at most one per entity                        |
| Archived profile | stays as history; does not block a new active | stays as history; does not block a new active |

Same-name entities stay separate by ID. The parent picker uses entity IDs, not names.

## Evidence

`world_profile_evidence` links a profile to the shared `evidence` table. An anchor stores the
document, committed revision, block index, optional character range, excerpt, and SHA-256 hash.

A newer revision, a missing block, or changed text marks the evidence stale. The excerpt stays
visible and the stored anchor never changes silently. Attaching the same document, revision, block,
and range twice is rejected.

## Review and archive

- New and edited profiles are `unreviewed`.
- Editing a reviewed profile resets it to `unreviewed` and clears the note and review time.
- `superseded` is terminal. A superseded profile cannot be edited or reviewed again.
- Archive hides the active profile but keeps the row and evidence links as history.
- There is no restore for archived profiles.
- Every create, update, review, archive, evidence link, and unlink writes an audit event.

## Commands

| Command                         | Result          | Purpose                                |
| ------------------------------- | --------------- | -------------------------------------- |
| `get_world_profile`             | `WorldProfile?` | Read the active profile for one entity |
| `create_world_profile`          | `WorldProfile`  | Add an unreviewed profile              |
| `update_world_profile`          | `WorldProfile`  | Edit and reset review                  |
| `review_world_profile`          | `WorldProfile`  | Confirm, reject, defer, or supersede   |
| `archive_world_profile`         | `null`          | Archive the active profile             |
| `link_world_profile_evidence`   | `WorldProfile`  | Attach a committed source block        |
| `unlink_world_profile_evidence` | `WorldProfile`  | Remove an evidence anchor              |

## UI

The Entities drawer shows a **World profile** section for location and organization entities.

- Empty state with a Create profile action.
- Create and edit dialog with parent, seat, summary, details, founded label, and dissolved label.
- Metadata line with profile kind, parent, seat, and review badge.
- Evidence cards with source jump, stale warning, and removal.
- Confirm, reject, defer, supersede, and archive actions.
- Confirmation dialogs for terminal supersede and archive.
- Loading, empty, error, and success states.

Organization, location, group, and institution records also show read-only **Social responses**
where the entity is the responder or parent entity, with **Add response** for active records
(Phase 4.4; see [world-rules-and-social-response.md](world-rules-and-social-response.md)).
Archived entities keep that history readable but read-only.

There is no map, graph, canvas, drag-and-drop, dynamic state, or mobile layout. The section is
checked at 1440×1000 and 760×900.

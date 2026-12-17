# Phase 2.4 plan: scenes and events

- **Status:** proposed; no code until ADR 0016 is accepted
- **Requirements:** NI-004, NI-005, TP-001, TP-003
- **Depends on:** Phase 2.2, Phase 2.3, schema version 5
- **Decision gate:** ADR 0016
- **Schema:** version 6
- **Platform:** desktop-only power-user UI

## Goal

Let the author record scenes and events that point at the manuscript and the narrative structure.
This is author-entered data. The app does not extract or infer it.

A scene is a unit inside a manuscript document. An event is a story-world unit. An event may link
to zero or more scenes.

## ADR 0016 decisions to accept

1. `scenes` and `events` are separate tables. A scene belongs to one manuscript document. An event
   can stand alone or link to scenes.
2. A scene stores `document_id`, `revision_id`, `start_block`, and `end_block`. The revision must be
   a committed revision of that document. The block range must exist in that revision. A newer
   revision makes the anchor stale. The app never re-anchors it silently.
3. Both records store a frame ID, timeline ID, optional location entity, three independent order
   values, review state, and archive time.
4. Order uniqueness applies per table, per timeline, and per axis. A scene and an event may share
   the same position. Use partial unique indexes for active rows.
5. Scene and event participants link active project entities. A location must be an active entity
   of kind `location`.
6. Events use the shared `evidence` table through `event_evidence`. Scenes use their committed
   block range as their source anchor.
7. Editing a reviewed record resets it to `unreviewed`. `superseded` is terminal. Archive keeps
   links and evidence.

## Schema 0006

Add these tables:

- `scenes`: project, document, revision, start and end block, title, summary, frame, timeline,
  location entity, order values, review fields, created/updated/reviewed/archived times.
- `events`: project, title, summary, frame, timeline, location entity, time label, valid-from and
  valid-to labels, order values, review fields, archive time. An event has no document link.
- `scene_events`: project, scene, event, created time. Unique scene/event pair.
- `scene_participants`: project, scene, entity, created time. Unique scene/entity pair.
- `event_participants`: project, event, entity, created time. Unique event/entity pair.
- `event_evidence`: project, event, evidence, created time. Unique event/evidence pair.

Add indexes for project, document, frame, timeline, review state, archive state, and join lookups.
Add partial unique indexes for active `storyOrder`, `revealOrder`, and `manuscriptOrder` values on
scenes and on events. Use `COALESCE(timeline_id, '')` so unassigned timelines also have one position
per axis.

Keep migrations 0001–0005 unchanged. Raise the schema version to 6. Back up a version 5 database
before upgrade.

## Rust domain and service

Use UUIDv7 scene and event IDs. Reuse `NarrativeOrder`, `FactFrame`, review states, and the shared
evidence anchor.

Add `application/scenes_and_events.rs` with methods to:

- list scenes for the project or one document;
- list events for the project;
- create, update, review, and archive a scene;
- create, update, review, and archive an event;
- link and unlink scene participants;
- link and unlink event scenes, participants, and evidence.

Validate:

- project scope for every row and link;
- active documents and committed revisions;
- block range order and block existence;
- active frames and timelines in the same project;
- active location entity of kind `location`;
- active participant entities in the same project;
- duplicate links;
- order bounds and uniqueness;
- review reset and terminal supersede;
- archive rules and stale anchors.

Write an audit event for every create, edit, review, link, unlink, archive, and supersede.

## IPC and contracts

Add these commands and register them in `commands.rs` and `lib.rs`:

- `list_scenes`
- `create_scene`
- `update_scene`
- `review_scene`
- `archive_scene`
- `link_scene_participant`
- `unlink_scene_participant`
- `list_events`
- `create_event`
- `update_event`
- `review_event`
- `archive_event`
- `link_event_scene`
- `unlink_event_scene`
- `link_event_participant`
- `unlink_event_participant`
- `link_event_evidence`
- `unlink_event_evidence`

Add DTOs, query keys, command-map entries, and full browser-mock parity. Reuse
`list_committed_blocks` for block selection. Run `pnpm contracts:generate`.

## UI

Add a **Scenes & events** drawer to the workspace. Open it from the top toolbar. Use two views:
**Scenes** and **Events**.

Scene view:

- list scenes by document and order;
- create and edit dialog with title, summary, document, committed block range, frame, timeline,
  location, participants, and order values;
- source jump and stale warning;
- review actions and archive confirmation.

Event view:

- list events by order and timeline;
- create and edit dialog with title, summary, frame, timeline, time label, valid-from/to labels,
  location, linked scenes, participants, evidence, and order values;
- evidence attach/remove, source jump, and stale warning;
- review actions, terminal supersede confirmation, and archive confirmation.

Keep the editorial visual language. Do not add a graph, timeline canvas, drag-and-drop, automatic
ordering, or mobile layout. Check 1440×1000 and 760×900.

## Tests

- Rust: schema v5→v6, v5 backup, project isolation, document and block validation, stale anchors,
  frame and timeline scope, location kind, participants, duplicate links, order rules, review reset,
  terminal supersede, archive history, and audit events.
- Mock: parity for every command and failure.
- RTL: create a scene, add an event, link a participant, and supersede.
- Playwright: full scene/event flow and stale evidence after a new revision.
- Axe: scene dialog, event dialog, evidence dialog, and confirmations.
- Screenshots at 1440×1000 and 760×900.

## Documentation

Add:

- `docs/adr/0016-scenes-and-events.md`;
- `docs/components/scenes-and-events.md`.

Update:

- ADR index;
- data model;
- narrative intelligence and temporal/plot modules;
- requirements traceability for NI-004, NI-005, TP-001, and TP-003;
- roadmap, Phase 2 rest plan, deferred work, and handoff;
- `WORKLOG.md`, `CHANGELOG.md`, README, and `spec-index.json`.

## Work order

1. Write and accept ADR 0016.
2. Add schema 0006, domain types, service methods, and Rust tests.
3. Add DTOs, commands, contracts, and mock parity.
4. Build the Scenes & events drawer and RTL tests.
5. Add Playwright and axe coverage.
6. Update documentation and run all gates.

## Gates

- `cargo test -p coauthor-core`
- `cargo clippy -p coauthor-core --all-targets -- -D warnings`
- `pnpm contracts:generate`
- `pnpm contracts:check`
- desktop tests and typecheck
- `pnpm test:e2e`
- `pnpm test:a11y`
- desktop build
- `pnpm check`
- `git diff --check`

## Out of scope

- Extraction, AI, inference, automatic ordering, and merge.
- Graph or timeline visualization.
- Restore for archived scenes or events.
- Mobile layouts.
- Commit, push, pull request, or merge without explicit approval.

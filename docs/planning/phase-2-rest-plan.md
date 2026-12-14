# Phase 2 remaining plan: relationships through style foundations

- **Status:** 2.2–2.6 delivered; Phase 2 complete
- **Scope:** Phase 2.2–2.6
- **Depends on:** Phase 2.1, ADR 0013, schema version 8
- **Platform:** desktop-only for power-user writers
- **Decision gates:** ADR 0014–0018, one per slice

## Goal

Finish the shared narrative data foundation with author-entered records. The Phase 2 slices add
relationships, narrative frames and time, scenes and events, static world profiles, and project
style foundations.

Every slice keeps provenance, review, archive, and stable identity. No slice extracts data from
the manuscript, calls a model, merges entities automatically, or draws a graph.

## Current position

Phase 2.1 is delivered. It provides entities, aliases, facts, review states, and
revision-anchored evidence. ADR 0013 and schema version 3 define that foundation.

Phase 2.2 is delivered. It adds author-entered directed and symmetric relationships, a dedicated
evidence join table, review and archive states, and a Relationships section in the Entities
drawer. ADR 0014 and schema version 4 define that slice. See
[`phase-2.2-plan.md`](phase-2.2-plan.md) and
[`docs/components/entity-relationships.md`](../components/entity-relationships.md).

Phase 2.3 is delivered. It adds project-scoped frame and timeline trees, a default objective
frame, legacy seed records, the shared order contract, and the Narrative structure view. ADR 0015
and schema version 5 define that slice. See [`phase-2.3-plan.md`](phase-2.3-plan.md) and
[`docs/components/narrative-structure.md`](../components/narrative-structure.md).

Phase 2.4 is delivered. It adds author-entered scenes and events with committed scene anchors,
participant, scene, and evidence links, review and archive states, independent order axes, and the
Scenes & events drawer. ADR 0016 and schema version 6 define that slice. See
[`phase-2.4-plan.md`](phase-2.4-plan.md) and
[`docs/components/scenes-and-events.md`](../components/scenes-and-events.md).

Phase 2.5 is delivered. It adds static world profiles for locations and organizations, same-kind
parent hierarchy, organization seat locations, review, evidence, and archive. ADR 0017 and schema
version 7 define that slice. See [`phase-2.5-plan.md`](phase-2.5-plan.md) and
[`docs/components/world-records.md`](../components/world-records.md).

Phase 2.6 is delivered. It adds one local project style profile with audience, genres, point of
view, tense, narrative distance, voice notes, style preferences, an avoid list, and content
boundaries. ADR 0018 and schema version 8 define that slice. See
[`phase-2.6-plan.md`](phase-2.6-plan.md) and
[`docs/components/authorial-style-profile.md`](../components/authorial-style-profile.md).

Phase 2 is complete. Extraction and resolution candidates are Phase 3 work.

## Common rules

- Every row carries `project_id`. A command can only read or change rows in the open project.
- Use UUIDv7 IDs. Display names and file names are not identifiers.
- A relationship, scene, event, or world record is archived, never hard deleted.
- Evidence points at a committed revision, top-level block, optional character range, excerpt,
  and SHA-256 hash. A stale anchor is shown as stale and is never re-anchored silently.
- Review states are `unreviewed`, `confirmed`, `rejected`, `deferred`, and `superseded`.
  `superseded` is terminal.
- Every create, edit, review, archive, evidence link, and unlink writes an audit event.
- Migrations are append-only. Add schema version 8; do not edit migrations 0001–0007. Back up the
  database before an upgrade and test fresh and upgrade paths.
- Rust owns validation and persistence. Add DTOs, Tauri commands, contracts, the typed bridge,
  and the browser mock together.
- The UI targets a desktop window. Check 1440×1000 and 760×900. Mobile layouts, touch-first UI,
  and mobile runtimes are out of scope and are not defects.
- No extraction, AI, automatic entity resolution, automatic merge/split, graph view, or silent
  canon changes.

## Delivery order

| Slice | Outcome                                         | Requirements                   | ADR      | Schema | Depends on |
| ----- | ----------------------------------------------- | ------------------------------ | -------- | ------ | ---------- |
| 2.2   | Directed and symmetric entity relationships     | NI-004, CH-003                 | ADR 0014 | 0004   | Phase 2.1  |
| 2.3   | Nested frames, timelines, branches, order       | NI-005, TP-001–003             | ADR 0015 | 0005   | Phase 2.1  |
| 2.4   | Scene and event records with links and evidence | NI-004, NI-005, TP-001, TP-003 | ADR 0016 | 0006   | 2.2, 2.3   |
| 2.5   | Static location and organization profiles       | Static WW foundation           | ADR 0017 | 0007   | 2.2        |
| 2.6   | Project style profile foundations — delivered   | PS-001, PS-002                 | ADR 0018 | 0008   | Phase 2.1  |

2.6 was independent of 2.2–2.5. It stayed last so the project kept one implementation focus.

## Why 2.3 comes before 2.4

Scenes and events need a frame, a timeline, and an explicit order. If 2.4 defined its own frame or
timeline strings first, 2.3 would have to migrate those rows. 2.3 establishes the frame tree,
timeline and branch records, and the order contract. 2.4 applies that contract to scenes and
events.

This changes the roadmap's bullet order, not its scope.

## 2.2 — Relationships (delivered)

### Goal

Let the author record typed, directed links between existing entities. Examples are kinship,
loyalty, rivalry, mentorship, ownership, influence, alliance, and hostility.

The full slice plan is [`phase-2.2-plan.md`](phase-2.2-plan.md).

### Data and rules

- `relationships` stores source, target, relation kind, display label, optional inverse label,
  direction (directed or symmetric), frame, timeline label, validity window, confidence, origin,
  review state, review note, timestamps, and archive time.
- Source and target must be active entities in the same project.
- A relationship can link to evidence through a dedicated join table or a shared evidence-link
  table. ADR 0014 decides. Do not copy the excerpt or revision into the relationship row.
- Editing a reviewed relationship resets it to `unreviewed` and keeps the prior state in audit.
- Supersede needs a confirmation and is terminal.

### Service and IPC

List incoming and outgoing relationships for one entity, create, update, archive, review, link
evidence, and unlink evidence. Reuse the Phase 2.1 committed-block command for the evidence
picker.

### UI

Add a Relationships section to the entity detail pane. Show direction, kind, target, and review
state. The target picker shows kind and description so same-name entities stay distinct. Include
evidence, source jump, stale warning, archive confirmation, and terminal supersede confirmation.

### Tests

Rust: schema upgrade, project isolation, source/target validation, self-link rule, same-name
targets, review reset, terminal supersede, archive history, and stale evidence. Mock: command
parity and failure cases. RTL: create, same-name target, evidence, and supersede. Playwright: full
author flow and stale evidence. Axe: relationship dialog and supersede confirmation.

### Acceptance

An author can record a directed or symmetric relationship, choose a same-name target, attach
committed evidence, review it, and archive it. A superseded relationship cannot be edited or
reviewed again.

**Delivered.** Schema 0004, the Rust service, IPC, contracts, mock, UI, tests, and component
specification are in place.

## 2.3 — Narrative frames and time (delivered)

### Goal

Make narrative frames and timelines first-class, project-scoped records. Define how story order,
reveal order, and manuscript order stay separate.

### Requirements and gate

NI-005, TP-001, TP-002, and TP-003. Write ADR 0015 before schema 0005. The ADR decides frame
nesting, timeline and branch identity, default frame behavior, and the order constraints.

### Data and rules

- `narrative_frames` stores project, optional parent frame, label, kind, description, sort order,
  and archive time. Frames can nest. A cycle is rejected.
- `narrative_timelines` stores project, optional parent timeline, label, kind (story or branch),
  description, sort order, and archive time. A cycle is rejected.
- Each project has one default outer frame. A record with no explicit frame uses it.
- The order contract uses separate `story_order`, `reveal_order`, and `manuscript_order` values.
  It rejects duplicate positions within one timeline and one order type. 2.3 defines the field
  names and constraints. 2.4 stores them on scene and event rows and reuses the same validator.
- Existing fact frame values stay readable. A migration maps them to the default frame or a
  matching frame without changing the stored fact meaning.

### Service and IPC

List, create, update, and archive frames and timelines. Set the default frame. Validate nesting,
parent scope, and order. Audit every change.

### UI

Add a Narrative structure panel in project settings. Show the frame tree, timeline list, default
frame, and archive state. Use dialogs for create and edit. Do not add a graph or timeline canvas.

### Tests

Rust: frame and timeline cycles, project isolation, default frame, order validation, archive,
schema upgrade, and fact-frame compatibility. Mock: parity. RTL: create a nested frame and a
branch. Playwright: author flow. Axe: frame and timeline dialogs.

### Acceptance

An author can define nested frames and timelines, set a default frame, and archive a frame or
timeline without deleting history. No graph or visualization is added.

**Delivered.** Schema 0005, the Rust service, IPC, contracts, mock, Narrative structure view,
tests, and component specification are in place.

## 2.4 — Scenes and events (delivered)

### Goal

Let the author record scenes and events that point at the manuscript and the narrative structure.
This is author-entered data, not extraction.

### Requirements and gate

NI-004, NI-005, TP-001, and TP-003. Write ADR 0016 before schema 0006. The ADR decides the scene
and event boundary, the scene-to-document link, participant links, and evidence joins.

### Data and rules

- `scenes` stores project, document, title, summary, start and end block, frame, timeline,
  location entity, story/reveal/manuscript order, review state, and archive time.
- `events` stores project, title, summary, frame, timeline, location entity, time label,
  valid-from and valid-to labels, story/reveal/manuscript order, review state, and archive time.
- `scene_events` links one event to one or more scenes.
- `scene_participants` and `event_participants` link entities. A participant can be a character,
  group, organization, or other active entity.
- Evidence uses the shared anchor contract. A scene can point at a committed block range; an
  event can point at one or more evidence rows.
- Editing a reviewed record resets it to `unreviewed`. Supersede is terminal.
- Archiving a scene or event keeps links and evidence for history.

### Service and IPC

List scenes and events for a book or document. Create, update, archive, review, link and unlink
participants, set location, and link evidence. Reuse committed-block lookup. Audit every change.

### UI

Add a Scenes and events section to the workspace. Create and edit dialogs include title, summary,
document and block link, frame, timeline, location, participants, order, and evidence. Show stale
warnings, source jump, archive confirmation, and terminal supersede confirmation.

### Tests

Rust: project isolation, document and block validation, frame and timeline scope, participant
links, same-name entities, order rules, review reset, terminal supersede, archive history, and
stale evidence. Mock: parity. RTL: create a scene, add an event, link a participant, and supersede.
Playwright: full flow and stale evidence. Axe: scene/event dialogs and supersede confirmation.

### Acceptance

An author can create a scene and an event, link them to a committed chapter block, assign a frame
and timeline, add participants and a location, attach evidence, review them, and archive them.
No text is extracted or inferred.

**Delivered.** Schema 0006, ADR 0016, the Rust service, IPC, contracts, browser mock, Scenes &
events drawer, tests, and component specification are in place.

## 2.5 — World records (delivered)

### Goal

Add static profiles for locations and organizations. This gives the world a durable place to
store structure without building a dynamic world-state engine.

### Requirements and gate

This is a foundation for WW-001 and WW-002. Dynamic state, consequences, and social response stay
in Phase 4. Write ADR 0017 before schema 0007.

### Data and rules

- `world_profiles` stores project, entity, profile kind (location or organization), optional
  parent entity, optional seat entity, summary, details, founded label, dissolved label, and
  archive time.
- The entity kind must match the profile kind. A location parent must be a location; an
  organization parent must be an organization.
- Hierarchy cycles are rejected.
- Same-name entities stay separate. A profile points at one stable entity ID.
- Evidence and review use the shared contract. Archive keeps history.

### Service and IPC

Get, create, update, and archive a world profile. Validate kind, parent, seat, and project scope.
Audit every change.

### UI

Add a World profile section to location and organization entity details. Include parent, seat,
summary, details, dates, evidence, review, and archive. Use desktop dialogs.

### Tests

Rust: project isolation, kind checks, hierarchy cycles, same-name entities, archive, evidence,
and schema upgrade. Mock: parity. RTL: create a location hierarchy and an organization profile.
Playwright: author flow. Axe: world profile dialog.

### Acceptance

An author can record a location hierarchy and an organization profile with evidence. The app does
not simulate world state, politics, or consequences.

**Delivered.** Schema 0007, ADR 0017, the Rust service, IPC, contracts, browser mock, World profile
section, tests, and component specification are in place.

## 2.6 — Style profile foundations

### Goal

Let the author record the project's intended style. The profile is local data for later analysis;
it does not call a model in this slice.

### Requirements and gate

PS-001 and PS-002 foundations. Full prose and style analysis stays in Phase 6. Write ADR 0018
before schema 0008.

### Data and rules

- `project_style_profiles` stores one row per project: audience, genres, point of view, tense,
  narrative distance, voice notes, style preferences, avoid list, content boundaries, and update
  time.
- The profile is project-scoped and editable. It is not a manuscript record and does not change
  text.
- Validation rejects empty required fields and values outside the allowed lists.
- Every update writes an audit event. No network call is allowed.

### Service and IPC

Get and update the project profile. Validate and audit. Return a typed DTO.

### UI

Add a Style profile section in project settings. Use a desktop form with clear labels, help text,
and save state. Do not add AI feedback or a score.

### Tests

Rust: persistence, project isolation, validation, and audit. Mock: parity. RTL: edit and reload.
Playwright: save and reopen. Axe: style form. A test asserts that no network or model path runs.

### Acceptance

An author can edit and persist a project style profile. No analysis, score, or model output is
produced.

## Dependency and gate sequence

1. Accept the slice ADR.
2. Add the migration and test fresh creation, upgrade, backup, and rollback behavior.
3. Add Rust domain rules, application service, and tests.
4. Add DTOs, Tauri commands, `CommandMap`, generated contracts, and mock parity.
5. Add the UI, RTL tests, and axe checks.
6. Add Playwright flows, including stale evidence where the slice uses evidence.
7. Run `pnpm check`, `pnpm contracts:check`, `pnpm test:e2e`, `pnpm test:a11y`, and the desktop
   build.
8. Push and confirm all four CI jobs.

## Shared acceptance

- Every record is project-scoped and uses a stable ID.
- Same-name entities stay separate. No automatic merge.
- Evidence shows current or stale state and never re-anchors silently.
- Review changes are audited. Supersede is terminal.
- Archive keeps history and hides active rows.
- Dialogs and drawers work in a small desktop window.
- No extraction, AI, graph view, or mobile work is added.

## Deferred and out of scope

- Extraction, entity-resolution candidates, dialogue attribution, and continuity analysis: Phase 3.
- AI model calls, automatic merge/split, and model-written canon: later phases.
- Relationship graph, timeline canvas, and map views: Phase 5.
- Dynamic world state, social response, and consequences: Phase 4.
- Character knowledge and reveal boundaries: Phase 4.
- Full style and prose analysis, scores, and feedback: Phase 6.
- Mobile layouts, mobile runtime support, and touch-first UI: rejected across all phases.
- Restore for archived entities, relationships, scenes, events, and world records: later slice.
- Character-range evidence selection: later slice.

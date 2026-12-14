# Phase 2.2 plan: author-entered relationships

- **Status:** delivered
- **Requirement slice:** NI-004, CH-003
- **Depends on:** ADR 0013, schema version 3, the Entities drawer
- **Decision:** [ADR 0014](../adr/0014-author-entered-relationships.md) accepted; schema 0004
  delivered.

## Goal

Let the author record typed, directed links between existing entities. Examples are kinship,
loyalty, rivalry, mentorship, ownership, influence, alliance, and hostility. Each link must keep
its source evidence, narrative frame, validity window, and review state.

This slice stays author-entered. It does not extract relationships, infer them with a model, merge
entities, or build a graph visualization.

## Platform scope

Writer Copilot is desktop-only for power-user writers. The relationship UI targets a desktop
window. Mobile and phone-width layouts, touch-first or phone-specific UI, and mobile runtime
support are out of scope and are not defects. A 760×900 check is a small desktop window check,
not a mobile target.

## Delivery result

Phase 2.2 is implemented. The delivered surface is schema version 4, the Rust relationship
service, typed IPC contracts, full browser-mock parity, the Relationships section and dialog, a
dedicated evidence flow, terminal Supersede, tests, and the component specification at
[`docs/components/entity-relationships.md`](../components/entity-relationships.md).

The approved decisions are recorded in ADR 0014. Self-links are rejected, `relation_kind` is a
validated slug, symmetric links are stored once, and review states match facts. Phase 2.3 is the
next planned slice.

## Why relationships next

- Relationships build directly on stable entity identity, aliases, facts, and evidence.
- They satisfy part of NI-004 and support CH-003 (time-varying relationships).
- They do not need extraction, AI, or a scene model.
- Direction and inverse labels do not fit cleanly into the current fact shape, so this needs a
  first-class record and an ADR.

Scenes and events remain the following slice. An entity-resolution candidate queue belongs with
extraction in Phase 3. Automatic merge stays out of scope.

## Proposed model for ADR 0014

A relationship is a first-class, project-scoped row. Recommended fields:

- stable relationship ID (UUIDv7);
- project ID;
- source entity ID and target entity ID;
- relation kind and display label;
- optional inverse label, for example “parent of” and “child of”;
- direction: directed or symmetric;
- narrative frame, reusing the fact frame values;
- timeline label and valid-from/valid-to boundaries;
- optional confidence;
- origin: `author` in Phase 2.2;
- review state: `unreviewed`, `confirmed`, `rejected`, `deferred`, or `superseded`;
- optional review note;
- created, updated, and reviewed timestamps;
- archived timestamp, never a hard delete.

Rules:

- Source and target must be active entities in the same project.
- A self-link is allowed only for kinds that make sense, or rejected by validation. Decide in the
  ADR.
- Display names are not identifiers. Two same-name entities remain separate targets.
- Editing a reviewed relationship resets it to `unreviewed` and records the prior state in audit.
- `superseded` is terminal, as with facts.
- Archiving an entity keeps its relationship rows for history but hides them from active views.

## Evidence

Relationships need the same provenance as facts. Recommend a `relationship_evidence` join table
that points at the existing `evidence` rows. Do not copy excerpt and revision fields into the
relationship row.

The ADR must choose between:

1. a dedicated join table, or
2. a generalized evidence-link table that covers facts and relationships.

The dedicated table is smaller for Phase 2.2. The generalized table avoids a third link table later
for scenes and events. Decide before schema work.

## Storage

Add migration `0004_relationships.sql`; do not edit `0003`.

- `relationships` with project-scoped indexes on source, target, kind, and review state.
- `relationship_evidence` if the ADR chooses a dedicated join table.
- Foreign keys to entities and evidence. No cascade that erases provenance.
- Raise `LATEST_SCHEMA_VERSION` to 4.
- Test fresh creation and upgrades from schema 3, including backup behavior.

## Service and IPC

Add project-scoped use cases:

- list active relationships for one entity, with incoming and outgoing groups;
- create, update, and archive; restore is out of scope for this slice;
- review, with the same terminal rule as facts;
- link and unlink evidence;
- list committed blocks for the evidence picker, reusing the Phase 2.1 command.

Add typed DTOs, Tauri commands, `CommandMap` entries, generated contracts, and full browser-mock
behavior. Audit every create, edit, review, archive, link, and unlink.

## UI

Add a Relationships section to the entity detail pane:

- incoming and outgoing lists with kind, target name, and review state;
- create and edit dialog with target picker, kind, labels, direction, frame, validity window,
  confidence, and review note;
- target picker shows kind and description so same-name entities stay distinct;
- evidence attach and source jump, reusing the Phase 2.1 evidence dialog;
- stale-evidence warnings that never re-anchor silently;
- archive action with confirmation;
- terminal Supersede action with confirmation;
- empty, loading, error, and small desktop-window states (for example 760×900; not a mobile
  target).

Do not add a graph view in this slice.

## Tests

- Rust: schema upgrade, project isolation, source/target validation, self-link rule, same-name
  targets, edit resets review, terminal supersede, archive hides but keeps history, evidence stale
  after a new revision.
- Mock: parity for all commands and failure cases.
- RTL: create a relationship, target a same-name entity, attach evidence, supersede it.
- Playwright: full author flow and stale evidence after a new revision.
- Axe: relationship dialog and Supersede confirmation.
- Desktop-window checks only. Do not add phone viewports or mobile-specific tests.
- Run `pnpm check`, `pnpm contracts:check`, `pnpm test:e2e`, `pnpm test:a11y`, and the production
  build.

## Documentation

- ADR 0014: relationship direction, labels, evidence join, archive, and terminal review.
- Update the narrative module and component specifications, traceability for NI-004 and CH-003,
  roadmap, handoff, changelog, and worklog.
- Record the evidence-join decision explicitly.

## Out of scope

- Extraction, AI, automatic relationship inference, or entity merge/split.
- Scene and event records.
- Relationship graph visualization.
- Restore for archived relationships or entities.
- Character knowledge and reveal boundaries.
- Full timeline or branch model.
- Mobile layouts, mobile runtime support, and touch-first or phone-specific UI. These are outside
  the desktop product and are not defects.

## Acceptance criteria

- An author can record a directed or symmetric relationship between two active entities.
- A same-name target can be chosen without merging entities.
- Every relationship can show its committed source evidence and stale state.
- Editing a reviewed relationship resets review and preserves an audit trail.
- A superseded relationship cannot be edited or reviewed again.
- All commands are project-scoped and all rows survive archive.

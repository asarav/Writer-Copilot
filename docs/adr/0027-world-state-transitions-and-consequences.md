# ADR 0027: World state transitions and event consequences

- **Status:** accepted
- **Date:** 2026-12-15
- **Requirements:** WW-001, WW-002
- **Related:** [ADR 0013](0013-narrative-entity-and-evidence.md),
  [ADR 0015](0015-narrative-frames-and-time.md),
  [ADR 0017](0017-world-records.md), [ADR 0026](0026-character-knowledge-and-reveal-boundaries.md)

## Context

Phase 2.5 stores static world profiles for locations and organizations: what a place or
institution is, where it sits, when it existed, and who holds a seat. WW-001 asks how the world
changes because of story events, including immediate and delayed consequences. The Phase 4.3
outline requires an event to cite several consequences, review states for proposed consequences,
and explicit author control over canon.

A static profile cannot hold a history of changes without losing the baseline. Automatic
simulation, cascading writes, and model inference are not acceptable in Phase 4: every record is
author-entered canon, must stay local and deterministic, must be auditable, and must never change
manuscript text or other records as a side effect.

## Decision

Add schema version 16 with `world_transitions` and `world_transition_evidence`, plus six
author-entered commands and UI in the Entities drawer and Event record. Static world profiles
stay unchanged; transitions are separate history records.

### World transitions

`world_transitions` stores one authored change:

- `id`, `project_id`;
- required active `affected_entity_id` (location or organization);
- required active `event_id`, required active `frame_id`, optional active `timeline_id`;
- required `prior_state` and `new_state`, trimmed up to 4,000 characters;
- `timing`: `immediate` or `delayed`;
- `consequence_category`: `physical`, `environmental`, `demographic`, `social`, `cultural`,
  `political`, `military`, `economic`, `institutional`, or `symbolic_thematic`;
- `directness`: `direct` or `indirect`;
- `basis`: `explicit`, `deterministic`, or `hypothesis`;
- `certainty`: `certain`, `likely`, `possible`, or `speculative`;
- optional `valid_from` and `valid_to` labels;
- `review_status`: `unreviewed`, `confirmed`, `rejected`, `deferred`, or `superseded`;
- `review_note`, `reviewed_at`, `archived_at`, `created_at`, `updated_at`.

Checks cover enum values, non-empty states, and valid label lengths. Foreign keys use
`ON DELETE RESTRICT` so a transition cannot orphan its entity, event, frame, or timeline.
Indexes cover project/entity/archive, event, category, and frame.

Editing resets review to `unreviewed` and clears the note and review time. `superseded` is
terminal for edit, review, and evidence changes. Archived rows leave active lists and cannot
change. Every write validates same-project active targets, audits, and never writes manuscript or
other narrative records.

`world_transition_evidence` joins shared evidence anchors with a unique transition/evidence pair,
cascading cleanup on either parent, an evidence index, duplicate-anchor rejection, and orphaned
evidence cleanup across all join tables. Stale anchors fail closed and never re-anchor.

### Ordering and review

Lists by entity or event return active rows in deterministic historical order: dated `valid_from`
first, then `valid_from` ascending, then immediate before delayed, then creation time, then id.
An event can hold multiple immediate and delayed consequences. Confirmed rows are author canon
only; nothing is scanned, inferred, or cascaded automatically in Phase 4.3. Basis labels stay
visually distinct: **Explicitly stated**, **Rule-based**, and **Hypothesis**.

### Commands and UI

Commands are `list_world_transitions`, `save_world_transition`, `review_world_transition`,
`archive_world_transition`, `link_world_transition_evidence`, and
`unlink_world_transition_evidence`. DTOs live in `dto/world_transitions.rs`, rules in
`domain/world_transitions.rs`, and service logic in `application/world_transitions.rs`. The
browser mock lives in `lib/mock/world-transitions.ts` and is wired into the router without growing
the router with logic.

The Entities drawer adds **World state history** after World profile for location and
organization entities only. Cards show **Prior state → New state**, timing, direct/indirect,
category, basis, certainty, review status, frame/timeline/valid labels, triggering event,
author provenance, evidence with stale warnings and source jumps, and Edit, Confirm, Reject,
Defer, Supersede confirmation, and Archive confirmation.

The Scenes & events drawer adds **World consequences** to the Event record. It lists transitions
caused by the event, grouped and labelled immediate and delayed, and **Add consequence** preselects
the event. The seven Project tabs stay unchanged; no eighth tab is added.

### Boundaries

No world profile, fact, relationship, scene, event, frame, timeline, knowledge record, manuscript
text, or other record is modified by transition commands. No dependent-entity linking, rule
exceptions, social or faction responses, maps, graphs, simulations, automatic cascading, external
requests, or model calls are added. Those remain Phase 4.4 or later work.

## Alternatives considered

- **Store transitions on the world profile.** Rejected: it would overwrite static baselines and
  make history ordering and multiple consequences per event ambiguous.
- **Use generic facts for consequences.** Rejected: prior/new state, timing, category, directness,
  basis, certainty, and review are consequence-specific fields.
- **Derive consequences automatically from rules or a model.** Rejected in Phase 4.3: author
  review and deterministic, local records are required first; rule evaluation waits for Phase 4.4.
- **Add a Project tab for transitions.** Rejected: consequences belong with the triggering event
  and with the affected location or organization, and seven tabs already fit the narrow layout.

## Consequences

- Schema version becomes 16 with migration `0016_world_transitions.sql`; earlier migrations stay
  unchanged. Upgrade and backup tests cover version 15 to 16.
- Shared evidence cleanup and the evidence loader include `world_transition_evidence`.
- Event and entity drawers gain linked views over the same records without a new Project tab.
- Later Phase 4.4 can build scoped rules, exceptions, and social responses on these records
  without changing their meaning or confirmed canon.

# Phase 4.3 Plan: World State Transitions and Consequences

- **Status:** delivered; schema version 16, ADR 0027, six commands, World state history, World consequences, tests, accessibility, and delivery docs
- **Date:** 2026-12-15
- **Requirements:** WW-001, WW-002
- **Decision:** [ADR 0027](../adr/0027-world-state-transitions-and-consequences.md)
- **Component:** [World-state transition and consequence analysis](../components/world-state-transition.md)

## Goal

Let the author record changes to locations and organizations caused by story events, with prior
and new state, immediate or delayed timing, category, directness, basis, certainty, optional
valid-time labels, review, and evidence. One event can cite multiple immediate and delayed
consequences; the same records appear in the affected entity's history. Static world profiles
stay unchanged.

## Scope

- Schema version 16: `world_transitions`, `world_transition_evidence`, constraints, foreign keys
  with restriction, indexes, and a v15→v16 upgrade with backup and invalid-row coverage.
- Rust domain rules, DTOs, service methods, six commands, audit events, project isolation, and
  shared evidence cleanup.
- Browser mock module `lib/mock/world-transitions.ts` with parity tests.
- Entities drawer **World state history** for active location and organization entities.
- Scenes & events drawer Event record **World consequences**, grouped by immediate and delayed.
- Plain author wording: **World state history**, **Record a world change**, **Triggered by event**,
  **Basis**, **Certainty**.
- Explicit, deterministic, rule-based, and hypothesis labels stay distinct; helper copy states
  that nothing cascades automatically.
- Full tests, accessibility, and documentation; seven Project tabs stay unchanged.

## Data contract

`world_transitions`: `id`, `project_id`, `affected_entity_id`, `event_id`, `frame_id`,
`timeline_id`, `prior_state`, `new_state`, `timing`, `consequence_category`, `directness`, `basis`,
`certainty`, `valid_from`, `valid_to`, `review_status`, `review_note`, `reviewed_at`,
`archived_at`, `created_at`, `updated_at`.

Values:

- timing: `immediate`, `delayed`;
- consequence category: `physical`, `environmental`, `demographic`, `social`, `cultural`,
  `political`, `military`, `economic`, `institutional`, `symbolic_thematic`;
- directness: `direct`, `indirect`;
- basis: `explicit`, `deterministic`, `hypothesis`;
- certainty: `certain`, `likely`, `possible`, `speculative`;
- review status: `unreviewed`, `confirmed`, `rejected`, `deferred`, `superseded`.

`world_transition_evidence`: `project_id`, `transition_id`, `evidence_id`, `created_at`, unique
pair, cascading cleanup, evidence index.

## Validation and ordering

- Affected entity must be an active location or organization in the same project.
- Event and frame must be active in the same project; timeline is optional and active when set.
- Prior and new states are required, trimmed, bounded at 4,000 characters, and reject control
  characters except line breaks and tabs.
- Optional labels are bounded and trimmed; review note follows the shared review-note rules.
- Editing resets review to `unreviewed` and clears the note and review time; `superseded` is
  terminal; archived rows cannot change.
- Evidence links validate committed anchors, reject duplicate anchors, and clean orphaned evidence
  when no join table references it.
- Lists require an entity or event target and return active rows ordered by: dated `valid_from`
  first, `valid_from` ascending, immediate before delayed, creation time, id.
- Every write is audited and project-scoped. No command changes any other record or manuscript
  text. No scan, simulation, model call, or automatic cascade exists in 4.3.

## Commands

- `list_world_transitions` `{ entityId?: string | null, eventId?: string | null }` →
  `WorldTransition[]`
- `save_world_transition` `{ input: SaveWorldTransitionInput }` → `WorldTransition`
- `review_world_transition` `{ input: ReviewWorldTransitionInput }` → `WorldTransition`
- `archive_world_transition` `{ transitionId: string }` → `null`
- `link_world_transition_evidence` `{ input: LinkWorldTransitionEvidenceInput }` →
  `WorldTransition`
- `unlink_world_transition_evidence` `{ transitionId: string, evidenceId: string }` →
  `WorldTransition`

## UI

### Entities drawer

Add **World state history** after World profile for location and organization entities only.
Header includes **Record a world change**. Cards show **Prior state → New state**, timing,
direct/indirect, category, basis, certainty, review badge, frame/timeline/valid labels,
**Triggered by event**, author provenance, evidence with stale warnings and source jumps, and
Edit, Confirm, Reject, Defer, Supersede confirmation, and Archive confirmation. Review actions
keep focus on the card; cancel and archive restore focus sensibly.

### Event record

Add **World consequences** to the Event record in the Scenes & events drawer. List transitions
caused by the event, grouped and labelled immediate and delayed. **Add consequence** preselects the
event. The list links to the same records shown in entity history.

### Dialog

Shared `world-transition-model.ts`, `world-transitions-section.tsx`, and
`world-transition-dialog.tsx`. The dialog defaults frame and timeline from the event, focuses the
first field, shows inline `role="alert"` errors, supports `Ctrl/Cmd+Enter`, and restores focus
after save, cancel, archive, or supersede. Basis is visually distinct with helper copy that
nothing cascades automatically. Entity selector includes active locations/organizations only.
Event selector includes active events only. Archived current links show an explicit `(archived)`
suffix only after data resolves.

## Tests

- Rust migration, backup, constraint, upgrader, domain, and service tests: ordering; immediate and
  delayed on one event; multiple consequences; review reset and terminal supersede; archive lock;
  evidence duplicate/stale/unlink cleanup; project isolation; audits; no unrelated mutation.
- Contracts check and mock parity tests in `world-transitions.test.ts`.
- RTL: dialog defaults, submit, errors, keyboard; entity history cards, conflict-free review
  focus, evidence; event consequences grouping and preselected event.
- Playwright `world-transitions.spec.ts`: event→multiple immediate/delayed consequences, entity
  history, evidence stale and source jump, review/supersede/archive, three desktop sizes, errors,
  and external-request checks.
- Axe: entity section, event section, and dialogs at 1440×1000, 1280×800, and 760×900.

## Documentation

Update data model, world-state module/component spec, writing studio, roadmap, traceability
(WW-001/WW-002 progress), deferred work, handoff, README, CHANGELOG, WORKLOG, `AGENTS.md` + sync,
and the Phase 4 plan status. ADR index updated.

## Commit slices

1. `docs(world): plan world state transitions and consequences`
2. `feat(world): persist world state transitions and consequences`
3. `feat(world): add world state history and event consequences UI`
4. `test(world): cover world transitions and accessibility`
5. `docs(world): deliver Phase 4.3 world transitions`

## Out of scope

Dependent-entity linking beyond the affected location/organization, automatic rule evaluation or
exceptions, social/faction responses, maps or graphs, simulations, automatic canon writes, model
calls, and changes to static world profiles.

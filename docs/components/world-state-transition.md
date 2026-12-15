# Component Specification: World-State Transition and Consequence Analysis

- **Requirements:** WW-001, WW-002
- **Decision:** [ADR 0027](../adr/0027-world-state-transitions-and-consequences.md)
- **Plan:** [Phase 4.3](../planning/phase-4.3-plan.md)
- **Status:** delivered; schema version 16

## Responsibility

Represent author-entered changes to active locations and organizations caused by story events.
Phase 4.3 stores explicit transitions with review and evidence; it does not simulate, infer,
cascade, or modify static world profiles.

## Transition model

Schema version 16 adds `world_transitions` and `world_transition_evidence`.

Each transition records:

- `id`, `project_id`;
- required active `affected_entity_id` (location or organization), `event_id`, and `frame_id`;
- optional active `timeline_id`;
- required `prior_state` and `new_state` (trimmed, up to 4,000 characters);
- `timing`: `immediate` or `delayed`;
- `consequence_category`: `physical`, `environmental`, `demographic`, `social`, `cultural`,
  `political`, `military`, `economic`, `institutional`, or `symbolic_thematic`;
- `directness`: `direct` or `indirect`;
- `basis`: `explicit`, `deterministic`, or `hypothesis`;
- `certainty`: `certain`, `likely`, `possible`, or `speculative`;
- optional `valid_from` and `valid_to` labels;
- `review_status`: `unreviewed`, `confirmed`, `rejected`, `deferred`, or `superseded`;
- `review_note`, `reviewed_at`, `archived_at`, `created_at`, `updated_at`.

`world_transition_evidence` stores `project_id`, `transition_id`, `evidence_id`, and `created_at`
with a unique pair, cascading cleanup, and an evidence index. Shared evidence cleanup checks every
join table, including this one, before deleting orphaned evidence.

## Rules

- The affected entity must be an active location or organization in the same project.
- Event and frame must be active in the same project; timeline is optional and active when set.
- Prior and new states are required, trimmed, bounded, and reject control characters except line
  breaks and tabs. Labels follow the bounded optional-label rule; the review note uses the shared
  review-note rule.
- Editing resets review to `unreviewed` and clears the note and review time. `superseded` is
  terminal for edit, review, and evidence changes. Archived rows leave active lists and cannot
  change.
- Evidence links validate committed anchors, reject duplicate anchors, fail closed when stale,
  and never re-anchor.
- Lists by entity or event require a target and return active rows ordered by: dated `valid_from`
  first, `valid_from` ascending, immediate before delayed, creation time, id.
- Every write audits, checks project ownership, and leaves manuscript text and every other record
  unchanged. There is no scan, simulation, automatic cascade, or model call.

## Consequence categories

Physical, environmental, demographic, social, cultural, political, military, economic,
institutional, and symbolic/thematic. Basis labels stay distinct in the UI: **Explicitly stated**,
**Rule-based**, and **Hypothesis**. The dialog explains that nothing cascades automatically, and
confirmed rows are author canon only.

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

Rust rules live in `domain/world_transitions.rs`, DTOs in `dto/world_transitions.rs`, and service
logic in `application/world_transitions.rs`. Browser mock parity lives in
`apps/desktop/src/lib/mock/world-transitions.ts`.

## UI

The Entities drawer adds **World state history** after World profile for active location and
organization entities only. **Record a world change** opens the shared dialog. Cards show
**Prior state → New state**, timing, direct/indirect, category, basis, certainty, review badge,
frame/timeline/valid labels, **Triggered by event**, author provenance, evidence with stale
warnings and source jumps, and Edit, Confirm, Reject, Defer, Supersede confirmation, and Archive
confirmation. Review actions keep focus on the card; Cancel restores focus to Edit; Archive moves
focus to the add action when the card leaves the list.

The Scenes & events drawer Event record adds **World consequences**. It lists transitions caused
by the event, grouped and labelled immediate and delayed, with **Add consequence** preselecting the
event. The shared dialog defaults frame and timeline from the event, focuses the first field,
shows inline `role="alert"` errors, supports `Ctrl/Cmd+Enter`, and restores focus after save,
cancel, archive, or supersede. Only active locations/organizations and events are selectable;
existing archived links show `(archived)` only after data resolves.

The seven Project tabs stay unchanged. All surfaces keep visible focus, labelled controls,
keyboard access, and layouts usable at 1440×1000, 1280×800, and 760×900.

## Acceptance criteria

An event can cite multiple immediate and delayed state transitions, and the author can inspect,
accept, reject, defer, supersede, revise, or archive each proposed consequence. Historical state
for an entity at a story time can be listed without changing static profiles.

## Out of scope

Dependent-entity linking beyond the affected location/organization, automatic rule evaluation and
maps and graphs, simulations, automatic rule evaluation, automatic canon writes, model calls, and
changes to static world profiles. Scoped world rules, exceptions, and faction or social responses
are delivered as author-entered records in Phase 4.4 (schema 17); rule notes on rule-based
changes stay advisory and never mutate records.

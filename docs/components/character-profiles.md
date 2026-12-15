# Character Profiles and States

- **Status:** implemented in Phase 4.1
- **Requirements:** CH-001, CH-002, CH-003 foundation
- **Decision:** [ADR 0025](../adr/0025-character-profiles-and-states.md)
- **Schema:** version 14, migration `0014_character_profiles_and_states.sql`
- **Platform:** desktop-only power-user UI

## Responsibility

Keep an author-entered character profile separate from time-varying character states, and tie
behavior, speech, and state changes to evidence, events, frames, and timelines. This component
does not infer, generate, or simulate character behavior.

## Enduring profile

One profile may exist per active character entity. A profile stores:

- summary;
- temperament;
- values notes;
- motivations;
- fears;
- strengths and weaknesses;
- behavior patterns;
- speech profile;
- physical expression;
- social behavior.

All fields are optional free text with bounded length and control-character validation. Saving
creates or replaces the single profile for the character and records an audit event. Profiles
have no review state or archive in this slice.

## Temporary states

A character may have many active states. Each state stores:

- kind: `emotional`, `physical`, `social`, `goal`, `belief`, or `other`;
- a required short label and optional details;
- a required active narrative frame and optional active timeline;
- an optional active event link;
- optional time label, valid-from label, and valid-to label;
- evidence anchors and timestamps.

Editing a state is allowed until it is archived. Archiving removes the state from active lists
and keeps it in the project record. States list with records that have a valid-from label first,
then by label and creation time.

## Evidence

Profiles and states attach shared `evidence` anchors through `character_profile_evidence` and
`character_state_evidence`. A duplicate anchor on the same record is rejected. Unlinking removes
the join and deletes the evidence row only when no other record references it. Anchors follow the
shared staleness rules: missing or archived documents, newer revisions, missing blocks, or changed
excerpts are stale, stay visible, and disable source jumps. They are never re-anchored silently.

## Commands

- `get_character_profile`
- `save_character_profile`
- `link_character_profile_evidence`
- `unlink_character_profile_evidence`
- `list_character_states`
- `save_character_state`
- `archive_character_state`
- `link_character_state_evidence`
- `unlink_character_state_evidence`

The Rust service is `application/character_profiles.rs` with rules in
`domain/character_profiles.rs`, DTOs in `dto/character.rs`, and browser mock parity in
`apps/desktop/src/lib/mock/mock-backend.ts`.

## UI

Character entities show **Character profile** and **States over time** sections in the Entities
drawer after names and aliases. The profile dialog edits enduring fields. The state dialog edits
kind, label, details, frame, timeline, event, time label, and valid-time labels. Evidence uses the
shared attach dialog and evidence cards; source jumps use the shared source opener and return to
the drawer.

The UI keeps the editorial visual language, visible focus, labelled controls, inline errors,
capped dialog height with a scrolling body and visible actions, and usable layout at 1440×1000,
1280×800, and 760×900.

## Out of scope

- character arcs as first-class records and development analysis;
- knowledge tracking, beliefs about claims, and reader reveal boundaries;
- automatic state changes from events or world consequences;
- model inference, speech generation, and continuity rules over character states;
- restore for archived states and profile history snapshots.

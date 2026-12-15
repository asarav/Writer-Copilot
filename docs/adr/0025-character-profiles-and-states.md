# ADR 0025: Character profiles and time-varying states

- **Status:** accepted
- **Date:** 2026-12-15
- **Requirements:** CH-001, CH-002, CH-003 foundation
- **Related:** [ADR 0013](0013-narrative-entity-and-evidence.md),
  [ADR 0015](0015-narrative-frames-and-time.md),
  [ADR 0016](0016-scenes-and-events.md), [ADR 0017](0017-world-records.md)

## Context

Phases 2 and 3 give the author stable character entities, evidence anchors, frames and timelines,
events, and review workflows. CH-001 requires enduring personality to stay distinct from
temporary state. CH-002 requires behavior and speech profiles with evidence. CH-003 already has
time-varying relationships, but character development also needs a record of temporary
emotional, physical, social, goal, or belief states at a story point.

Putting everything into generic facts makes a character profile hard to author and review: the
author would have to invent predicates and string values for consistent facets. A single
profile row with mutable state would lose history and story context. A derived or model-driven
profile is not acceptable in this phase because character data is canon and must be authored,
reviewable, local, and free of model inference.

## Decision

Add schema version 14 with character profiles, character states, and their evidence join tables,
plus author-entered commands and an Entities drawer section.

### Data model

`character_profiles` stores one author-editable profile per character entity, unique by
`(project_id, entity_id)`. It contains summary, temperament, values notes, motivations, fears,
strengths, weaknesses, behavior patterns, speech profile, physical expression, and social
behavior. Profiles are author-entered canon with timestamps and audit records. They have no
review state or archive in this slice; editing replaces fields and records an audit event.

`character_profile_evidence` links shared `evidence` anchors to one profile with a unique pair and
cascading cleanup. `character_states` stores multiple time-varying records per character entity:
kind (`emotional`, `physical`, `social`, `goal`, `belief`, `other`), required label, optional
details, required active narrative frame, optional active timeline and event, optional time label,
valid-from and valid-to labels, timestamps, and an archive timestamp. Archived states remain in
the project record and cannot be edited or archived again. `character_state_evidence` uses the
same shared evidence pattern.

Character profiles belong only to active character entities. States require an active character
entity, an active frame, and an optional active timeline and event from the same project. All
text has bounded length and control-character checks. States list in stable time order: records
with a valid-from label first, then by label and creation time.

### Evidence and staleness

Profiles and states reuse shared `evidence` anchors and the existing staleness rules. Duplicate
anchors on one record are rejected. Unlinking removes the join and removes the evidence row only
when no fact, relationship, event, world profile, character profile, or character state still
references it. Source jumps use the shared source opener and fail closed on stale anchors.

### Commands and contracts

Add commands `get_character_profile`, `save_character_profile`,
`link_character_profile_evidence`, `unlink_character_profile_evidence`,
`list_character_states`, `save_character_state`, `archive_character_state`,
`link_character_state_evidence`, and `unlink_character_state_evidence`. DTOs live in
`dto/character.rs`, exported to generated contracts and mirrored with full validation parity in
the browser mock.

### UI

For character entities only, the Entities drawer shows a **Character profile** section and a
**States over time** section after names and aliases. The profile dialog edits all enduring
fields; the state dialog edits kind, label, details, frame, timeline, event, time label, and
valid-time labels. Existing `EvidenceDialog` and `EvidenceCard` handle profile and state
evidence. Profile and state writes invalidate the relevant query keys; actions use inline errors
and toast feedback only after mutations, not covering scan or evidence progress.

### Boundaries

No scan, save, archive, or evidence command changes manuscript text, facts, relationships,
scenes, events, world profiles, frames, or timelines. No model is used. Automatic state changes
from events, character arcs as first-class records, knowledge tracking, speech generation,
continuity rules over states, and world transitions are later slices.

## Alternatives considered

- **Store profile facets as generic facts.** Rejected: it forces authors to invent predicates,
  loses the distinction between enduring traits and temporary state, and makes the profile hard
  to display and validate.
- **Store one profile row with current-state columns.** Rejected: it overwrites history and
  cannot express multiple states across story time, frames, or timelines.
- **Use one generic timeline-entry table for character and world state.** Rejected for this
  slice: character state has character-specific kinds and event links; a shared transition model
  belongs with Phase 4.3 world transitions and can be introduced later without changing this
  record's data.
- **Let model extraction propose profiles or states now.** Rejected: Phase 4.1 is author-entered
  canon; model features wait for Phase 6 and must never write canon automatically.
- **Add review states to profile and state rows.** Rejected for this slice: the author enters
  every field directly, like the project style profile. If extraction later proposes character
  records, proposals get their own review queue instead of overloading author-entered rows.

## Consequences

- Schema version becomes 14 with migration `0014_character_profiles_and_states.sql`. Existing
  migrations do not change.
- Migrations from version 13 and pre-migration backups are covered by database tests.
- The Entities drawer gains character-only profile and state authoring without adding a new tab.
- Shared evidence cleanup counts include the new join tables so unlink never deletes evidence
  still used by a character record.
- Later knowledge, arc, and world-transition slices can reuse the frame/timeline/evidence
  conventions and add their own ADRs and schemas.

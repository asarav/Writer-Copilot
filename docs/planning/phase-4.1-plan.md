# Phase 4.1 plan: character profiles and states

- **Status:** delivered
- **Requirements:** CH-001, CH-002, CH-003 foundation
- **Depends on:** Phase 2.4 scenes/events, Phase 2.5 world profiles, schema version 13
- **Decision:** [ADR 0025](../adr/0025-character-profiles-and-states.md)
- **Component:** [character profiles](../components/character-profiles.md)
- **Schema:** version 14, migration `0014_character_profiles_and_states.sql`
- **Platform:** desktop-only power-user UI

## Goal

Separate who a character is from what a character is going through at a story point. The author
writes one enduring profile per character and any number of temporary states linked to events,
frames, timelines, story-time labels, and manuscript evidence. Nothing is inferred or applied to
canon automatically.

## Data and rules

### Schema 14

Add `0014_character_profiles_and_states.sql`:

- `character_profiles`: id, project, entity, summary, temperament, values notes, motivations,
  fears, strengths, weaknesses, behavior patterns, speech profile, physical expression, social
  behavior, created/updated timestamps. Unique `(project_id, entity_id)`.
- `character_profile_evidence`: project, profile, evidence, created time; unique pair; cascading
  cleanup.
- `character_states`: id, project, character entity, kind, label, details, required frame,
  optional timeline, optional event, time label, valid-from/valid-to labels, timestamps, archived
  time. Foreign keys restrict deletion; archive is soft removal.
- `character_state_evidence`: project, state, evidence, created time; unique pair; cascading
  cleanup.

Indexes cover profile-by-entity, evidence joins, state-by-character with archive, frame, event,
and state-evidence. Add a version 13 to 14 upgrade test, pre-migration backup test, and row
constraint checks.

### Domain validation

- Profile fields trim, allow newlines and tabs, reject other control characters, and cap at
  4,000 characters for summary and 20,000 for narrative fields.
- State kind must be one of `emotional`, `physical`, `social`, `goal`, `belief`, `other`.
- State label is required, trimmed, capped at 200 characters, and rejects control characters.
- State details cap at 20,000 characters; time labels cap at 200 characters and reject control
  characters.
- State requires an active character entity, active frame, and optional active timeline and
  event from the same project.
- A character profile requires an active character entity.

### Service

Add `application/character_profiles.rs`:

- `get_character_profile` returns the profile for an active character or none.
- `save_character_profile` creates or replaces the profile in one transaction and audits
  `created` or `updated`.
- `link_character_profile_evidence` and `unlink_character_profile_evidence` reuse shared evidence
  preparation and staleness evaluation. Duplicate anchors on one profile are rejected. Unlink
  deletes orphaned evidence only after counting all evidence joins, including both new tables.
- `list_character_states` returns active states in stable order with frame/timeline labels, event
  title, and evidence.
- `save_character_state` creates or edits an active state and audits `created` or `updated`.
- `archive_character_state` sets the archive time and audits `archived`; archived states cannot be
  edited.
- `link_character_state_evidence` and `unlink_character_state_evidence` follow the profile
  evidence rules.
- All writes leave manuscript text, facts, relationships, scenes, events, world profiles, frames,
  and timelines unchanged.

### Contracts and commands

Add DTOs in `dto/character.rs`:

- `CharacterStateKind`, `CharacterProfile`, `CharacterState`;
- `SaveCharacterProfileInput`, `SaveCharacterStateInput`;
- `LinkCharacterProfileEvidenceInput`, `LinkCharacterStateEvidenceInput`.

Add commands to the service, Tauri adapter and handler list, generated contracts, `CommandMap`,
query keys, and the browser mock:

- `get_character_profile`
- `save_character_profile`
- `link_character_profile_evidence`
- `unlink_character_profile_evidence`
- `list_character_states`
- `save_character_state`
- `archive_character_state`
- `link_character_state_evidence`
- `unlink_character_state_evidence`

The mock mirrors validation, evidence duplicate protection, stale evaluation, ordering, audit
side effects, and error codes. Seed project state stays empty for character profiles and states.

## UI

Add files:

- `character-model.ts` for state-kind labels and profile field metadata;
- `character-profile-section.tsx` for profile display, states list, archive confirmation, and
  evidence actions;
- `character-dialogs.tsx` for profile and state forms. Both dialogs cap height, scroll the body,
  keep a visible footer, show inline validation errors, and focus the first field.

Integrate the sections in `EntityRecord` only for character entities, after names and aliases,
before relationships and facts. Pass `documents` from the Entities drawer for the shared evidence
dialog. Actions invalidate `character-profile`, `character-states`, `entity`, and `entities`
queries. Profile fields display only when present; state cards show kind, label, details, frame,
timeline, event, time labels, valid-time labels, evidence cards with stale warnings, source
jumps, edit, and archive. Use existing primitives and editorial styling; text is 10 px or larger.

## Tests

- Rust: migration 13 to 14 upgrade, backup, invalid rows; domain validation edges; service
  create/update, kind and active-target validation, event/frame/timeline links, stable ordering,
  archive/edit lock, evidence duplicate/stale/unlink cleanup, project isolation, audit events.
- Mock: parity tests for validation, CRUD, ordering, archive, evidence cleanup, and errors.
- Vitest: profile section rendering, profile save, state create/edit/archive, evidence attach,
  and source return.
- Playwright: create a character, write a profile, add a state linked to an event and timeline,
  attach evidence, edit, archive, reload persistence, stale evidence behavior, and window sizes
  1440×1000, 1280×800, 760×900 with no console errors, page errors, external requests, overflow,
  or sub-10 px visible text.
- Axe: character profile section, profile dialog, state dialog, and archived/stale state.

## Documentation

Update ADR index, data model, roadmap, traceability for CH-001/CH-002/CH-003, deferred-work
register, handoff, README, `AGENTS.md` with `pnpm agents:sync`, spec index, CHANGELOG, and WORKLOG.
Mark 4.1 delivered in this plan and in `phase-4-rest-plan.md`.

## Gates

`cargo test --workspace`, workspace clippy with `-D warnings`, `pnpm check`,
`pnpm contracts:check`, `pnpm build`, `pnpm test:e2e`, `pnpm test:a11y`, `git diff --check`, and
a browser audit at all three window sizes. No pull request or merge.

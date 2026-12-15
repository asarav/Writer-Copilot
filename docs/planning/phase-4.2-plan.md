# Phase 4.2 plan: character knowledge and reader reveal boundaries

- **Status:** in progress
- **Requirements:** NI-006, CH-001
- **Depends on:** Phase 4.1 profiles and states, Phase 2.3 frames and timelines, Phase 3.4 anchors
- **Decision:** [ADR 0026](../adr/0026-character-knowledge-and-reveal-boundaries.md)
- **Schema:** version 15, migration `0015_character_knowledge_and_reveals.sql`
- **Platform:** desktop-only power-user UI

## Goal

Let the author record what each character knows, believes, suspects, misunderstands, or conceals
at a story point, and what the reader has been shown at a committed manuscript position. Keep
conflicting knowledge visible for author review and never infer or propagate canon.

## Scope

- author-entered knowledge records with knower, claim, stance, accuracy, required frame, optional
  timeline, event, time, and validity labels;
- review actions (`unreviewed`, `confirmed`, `rejected`, `deferred`, `superseded`), archive, edit,
  and evidence links with duplicate protection, stale warnings, and safe cleanup;
- deterministic conflict warnings for same-character, same-claim, same-frame, same-timeline
  records with incompatible accuracy or `knows` versus `misunderstands`; both stay visible;
- reader reveal records anchored to committed blocks with snapshot excerpt/hash and fail-closed
  staleness; exact normalized-claim matching to character knowledge is shown as a transparent aid;
- Entities drawer **Knowledge and beliefs** section and Project dialog **Reveals** tab;
- browser mock extraction and full parity.

Out of scope: model extraction, semantic claim matching, spoiler scoring, automatic propagation,
knowledge graphs, narrator/author availability layers, character arcs, world transitions, and
manuscript or other-record mutation.

## Data and rules

### Schema 15

Add `0015_character_knowledge_and_reveals.sql`:

- `character_knowledge`: id, project, character entity, claim, normalized claim, checked stance
  and accuracy, required frame, optional timeline/event, time/valid labels, checked review status,
  review note/time, archive time, timestamps. Index project/character/archived,
  project/normalized claim, project/frame, and project/event.
- `character_knowledge_evidence`: project, knowledge, evidence, created time; unique pair;
  cascading cleanup; evidence index.
- `reader_reveals`: id, project, claim, normalized claim, document, revision, block index, optional
  character offsets, excerpt, excerpt hash, timestamps, archive time. Index project/document and
  project/normalized claim.

Add v14→v15 upgrade, backup, and row-constraint tests.

### Validation

- Claim is required after trim, at most 4,000 characters, and rejects control characters except
  tabs/newlines. Normalized claim is Unicode lowercase with collapsed whitespace; punctuation stays.
- Knower is an active character entity. Frame is required and active; optional timeline and event
  are active and in the same project.
- Review status uses the existing five values. Save creates or resets `unreviewed` and clears note
  and review time. `superseded` is terminal for edit, review, and evidence changes. Archived rows
  cannot change.
- Reader reveal anchor uses the shared committed-revision/block/range rules and stores a snapshot
  excerpt and hash. Editing validates the new anchor explicitly; reads never re-anchor.
- Every write checks project ownership and records audit events.

### Conflicts

Conflict is computed deterministically on active, non-archived, non-rejected, non-superseded rows
with the same character, normalized claim, frame, and timeline when non-unknown accuracy differs
or stances are `knows` and `misunderstands`. Both rows remain visible and reviewable. No record is
auto-resolved or hidden.

### Commands and DTOs

Add `domain/knowledge.rs`, `dto/knowledge.rs`, and `application/character_knowledge.rs`:

- `list_character_knowledge {entityId}` returns active rows with evidence, conflict IDs, and
  matching reveal references;
- `save_character_knowledge`, `review_character_knowledge`, `archive_character_knowledge`;
- `link_character_knowledge_evidence`, `unlink_character_knowledge_evidence`;
- `list_reader_reveals` returns active rows in manuscript/document/block order with stale fields
  and matching knowledge references;
- `save_reader_reveal`, `archive_reader_reveal`.

Register Tauri commands and handlers, regenerate contracts, add `CommandMap` entries and query
keys, and extend orphan-evidence cleanup.

## Browser mock

First extract existing Phase 4.1 character profile/state mock state, helpers, and handlers from
`mock-backend.ts` into `lib/mock/characters.ts` with behavior-preserving tests. Then add Phase 4.2
logic in `lib/mock/knowledge.ts` with focused parity tests for ordering, review, conflicts, stale
reveals, validation, anchors, and evidence cleanup.

## UI

### Entities drawer

Add **Knowledge and beliefs** after States over time for character entities only. Cards show
stance, accuracy, review and conflict badges, claim, author provenance, frame/timeline/event/time
and valid labels, matching reader reveal with source jump or “No matching reader reveal,”
evidence cards, and the review/action row mirroring World profile (Confirm, Reject, Defer,
Supersede confirmation, Archive confirmation, Edit). The dialog groups claim/stance/accuracy and
story context fields, shows inline `role="alert"` errors, focuses claim, supports
`Ctrl/Cmd+Enter`, and restores focus after save, archive, and cancel.

### Project dialog

Add **Reveals** after Narrative in `TAB_ORDER` and all tab counts/tests. `ReaderRevealsView` has a
document filter, cards with claim, committed excerpt and anchor, stale warning, source jump only
when current, Edit, Archive confirmation, and matching knowledge chips (matched by exact
normalized wording, explained in UI). Add/Edit dialog mirrors `EvidenceDialog` block selection plus
claim. Knowledge mutations invalidate character knowledge and reader reveals; reveal mutations
invalidate both directions.

Keep the editorial visual language, visible focus, labelled controls, keyboard navigation, and
usable layouts at 1440×1000, 1280×800, and 760×900. No icon-only control lacks a name.

## Tests

- Rust: migration/backup/constraints; validation and project isolation; ordering; review reset,
  terminal supersede, archive; evidence duplicate/stale/unlink cleanup; reveal anchors, stale
  fail-closed, explicit re-anchor; conflict matrix; matching refs; audit events; no unrelated
  mutation.
- Contract: generated types current.
- Mock parity: `knowledge.test.ts` and `characters.test.ts`.
- Vitest/RTL: dialogs, section, conflict/stale display, keyboard submit, reveals view.
- Playwright: `knowledge-reveals.spec.ts` author flow, source jumps, conflict visibility, stale
  reveal, archive, keyboard, three window sizes, errors/external requests.
- Axe: knowledge section, dialogs, reveals tab/list/dialog at supported sizes.

## Documentation

Update data model, character/narrative intelligence modules, writing studio and shortcuts, ADR and
spec indexes, roadmap, traceability, deferred work, handoff, README, CHANGELOG, WORKLOG, and
AGENTS only if needed then run `pnpm agents:sync`.

## Commit slices

1. `docs(knowledge): plan character knowledge and reader reveals`
2. `refactor(desktop): extract character mock handlers`
3. `feat(knowledge): persist character knowledge and reader reveals`
4. `feat(desktop): add character knowledge and reader reveals UI`
5. `test(knowledge): cover knowledge, reveals, conflicts, and accessibility`
6. `docs(knowledge): mark character knowledge and reveals delivered`

## Gates

`pnpm check`, `pnpm contracts:check`, `pnpm build`, `cargo test --workspace`, `pnpm test:web`,
`pnpm test:e2e`, `pnpm test:a11y`, `git diff --check`, and CI all five jobs. No pull request or
merge.

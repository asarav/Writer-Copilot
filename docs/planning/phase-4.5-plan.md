# Phase 4.5 Plan: Meaning, Emotion, and Canon Workflows

- **Status:** delivered; schema version 18, ADR 0029, eight commands, Themes & tone tab, Canon overview, tests, accessibility, and delivery docs
- **Date:** 2026-12-15
- **Requirements:** SM-001, SM-002, SM-003, NI-008
- **Decision:** [ADR 0029](../adr/0029-meaning-and-canon.md)
- **Component:** [Meaning and canon](../components/meaning-and-canon.md)

## Goal

Let the author record themes, motifs, thematic statements, tonal intent, and emotional beats with
explicit uncertainty, manuscript targets, and evidence. Give the author a read-only canon overview
over existing narrative records so unreviewed, deferred, stale, continuity-conflicting, and
knowledge-conflicting items are visible in one place without creating a second write path.

Everything is local, deterministic, author-entered, reviewed, and audited. No model interpretation,
automatic theme detection, generated meaning, score, or automatic canon change exists.

## Scope

- Schema version 18: `meaning_records`, `meaning_record_targets`, and
  `meaning_record_evidence`, with v17→v18 backup, upgrade, constraint, and migration tests.
- Rust domain, DTO, and application rules and tests for meaning records, targets, evidence, and
  the read-only canon review summary and item list; eight Tauri commands; regenerated contracts.
- Browser mock modules `lib/mock/meaning.ts` and `lib/mock/canon.ts`, schema 17 load migration,
  router wiring in separate command groups, query keys, invalidation, and parity tests.
- Project dialog **Themes & tone** tab after World rules, accessible single-row scrollable tablist,
  and **Canon overview** inside the existing Review tab.
- RTL, Playwright, and axe coverage, docs, delivery, commits, push, and five green CI jobs.

## Non-goals

No model interpretation, automatic theme or motif detection, semantic similarity, theme scoring,
generated prose, canon automation, a second edit or review path, cross-project sharing, restore for
archived records, targets outside chapters/scenes/events, or changes to manuscript text and earlier
records.

## Data model

`meaning_records`: `id`, `project_id`, `kind` (`theme`, `motif`, `thematic_statement`,
`tonal_intent`, `emotional_beat`), `title` (≤200), `statement` (≤4000), `labels` (validated JSON
array, at most 20 labels of ≤200 characters), required active `frame_id`, optional active
`timeline_id`, optional `valid_from`/`valid_to` labels (≤200), `certainty` (`certain`, `likely`,
`possible`, `speculative`, `disputed`), `review_status`, `review_note`, `reviewed_at`,
`archived_at`, `created_at`, `updated_at`.

`meaning_record_targets`: `id`, `project_id`, `meaning_record_id`, `target_kind` (`document`,
`scene`, `event`), `target_id`, `created_at`; unique pair per record and target; cascading record
delete. SQLite cannot enforce a polymorphic foreign key, so Rust validates active same-project
targets for writes and resolves same-project archived targets on read with explicit archived labels.

`meaning_record_evidence`: `project_id`, `meaning_record_id`, `evidence_id`, `created_at`; unique
evidence pair, cascading cleanup, and evidence index. Restrictive foreign keys protect records and
evidence. Indexes cover project/kind/review/archive, record/target, target lookup, frame/timeline,
and evidence cleanup.

Canon review is derived on read and never stored.

## Validation and state rules

- Trim text; bound title, statement, labels, and validity labels; reject control characters except
  line breaks and tabs; review notes follow the shared review-note rule.
- Enforce enums, required title/statement, active same-project frame and optional timeline, bounded
  labels, target kinds, and duplicate target rejection.
- Saving a record replaces targets atomically in one transaction. Editing resets review to
  `unreviewed` and clears note/time. `superseded` is terminal for edit, review, targets, and
  evidence changes. Archived records leave active lists and lock.
- Stable list order: dated `valid_from` first, `valid_from` ascending, frame label/id, timeline
  label/id, title, creation time, id.
- Every write audits, isolates projects, and leaves manuscript text and all unrelated records
  unchanged.

## Canon read model

`get_canon_review_summary` aggregates five issue types across the project:

- `unreviewed` and `deferred` across facts, relationships, scenes, events, world profiles,
  character states, character knowledge, world transitions, world rules, social responses, and
  meaning records;
- `stale_evidence` using existing fail-closed stale-anchor checks;
- `open_continuity` from existing continuity findings in `possible` or `likely`;
- `knowledge_conflict` from existing deterministic character knowledge conflicts.

`list_canon_review_items { filter, category, limit?, offset? }` returns the stable, bounded list
behind those counts. Each item includes record kind/id/title, category, issue, review state when
relevant, reason text, evidence/source summary, and navigation data. `filter` accepts `all` or one
issue; `category` accepts `all` or one category. Limits default to 50 and clamp to 1–100; `total`
and `hasMore` support load more. Existing continuity, knowledge-conflict, staleness, and evidence
logic is reused so counts match their surfaces. No writes and no audit events occur.

## Commands

Meaning records:

- `list_meaning_records` → `MeaningRecord[]`
- `save_meaning_record { input }` → `MeaningRecord`
- `review_meaning_record { input }` → `MeaningRecord`
- `archive_meaning_record { meaningRecordId }` → `null`
- `link_meaning_record_evidence { input }` → `MeaningRecord`
- `unlink_meaning_record_evidence { meaningRecordId, evidenceId }` → `MeaningRecord`

Canon review:

- `get_canon_review_summary` → `CanonReviewSummary`
- `list_canon_review_items { filter?, category?, limit?, offset? }` → `CanonReviewItemList`

Key DTO concepts: `MeaningRecordKind`, `MeaningTargetKind`, `MeaningTarget`, `SaveMeaningTarget`,
`MeaningRecord` (with resolved targets and evidence), `SaveMeaningRecordInput`,
`ReviewMeaningRecordInput`, `LinkMeaningRecordEvidenceInput`, `CanonReviewIssue`,
`CanonReviewCategory`, `CanonReviewCounts`, `CanonReviewCategoryCount`,
`CanonReviewCategoryCounts`, `CanonReviewSummary`, `CanonReviewSource`, `CanonReviewNavigation`,
`CanonReviewItem`, `CanonReviewItemList`. Counts use `u32`. Reasons and provenance summaries are
plain language. Evidence cards use `EntityEvidence`; source data includes document/revision/block
and optional character range plus excerpt for jumps.

## UI

### Project dialog navigation

Replace the wrapping tab strip with an accessible single-row scrollable tablist. On focus and
selection, scroll the active tab into view. Keep roving Arrow/Home/End focus, `aria-controls`,
linked tab panels, and visible focus. Verify at 1440×1000, 1280×800, and 760×900; the ninth tab
must not add a second row or hide content below.

### Themes & tone tab

Add **Themes & tone** after World rules. It contains **Add meaning**, kind and review-status filter
chips with independent counts and a reset empty state, and cards showing kind, title, statement,
certainty, frame, optional timeline and validity labels, optional labels, linked targets,
author provenance, review badge, evidence with stale warnings and source jumps, and review/edit/
supersede/archive actions. Archived and superseded records are read-only with clear copy. Reuse the
shared review buttons, confirmations, and focus-return rules.

The meaning dialog has kind, title, statement, frame, optional timeline, valid from/to, certainty,
optional labels, and a grouped target picker for chapters, scenes, and events with a filter field
and selected chips. Only active targets are selectable; existing archived targets appear labelled
when editing. Use `staleTime: 0`, selects disabled until options load, first-field focus,
`Ctrl/Cmd+Enter`, inline `role="alert"` errors, focus return on cancel/Escape, and scrolling at
760×900 and 1280×800.

### Canon overview in Review

Add a **Canon overview** section at the top of the existing Review tab. Show summary counts with
filter chips for all issues, unreviewed, deferred, stale evidence, open continuity, and knowledge
conflicts, plus category filters. Group items by category with issue badge, title, reason,
provenance/evidence summary, and a primary action:

- open the existing record surface (Entities drawer, Scenes & events, World rules tab, Themes &
  tone tab, Continuity tab, or Review record) with focus on the record;
- jump to a source passage through the existing source handler, with a **Back to canon** toast that
  reopens the Project dialog on Review with the canon overview visible.

Show loading, error, empty, and no-filter-match states, and **Load more** when `hasMore`. Do not
duplicate edit or review dialogs and do not add a write command.

## Tests and verification

- Rust migration, backup, upgrade, constraint, validation, labels, frame/timeline, target rules,
  atomic target replacement, review reset, terminal supersede, archive locks, evidence cleanup,
  ordering, canon aggregation, isolation, audit, and no-unrelated-mutation tests.
- Contract freshness and mock parity in `meaning.test.ts` and `canon.test.ts` with schema 17 load
  migration.
- RTL for meaning CRUD, kind/status filters, counts, reset, targets, evidence, archived/superseded
  locks, focus return, canon summary/items/filters/load more, and navigation callbacks.
- Playwright `meaning.spec.ts` and `canon-review.spec.ts`; extend tab, keyboard, world-rules,
  social-response, and accessibility specs. Axe scans for the Themes & tone tab, meaning dialog,
  Canon overview, and source/action states at 1440×1000, 1280×800, and 760×900.
- No console/page errors, external requests, horizontal overflow, text below 10 px, or new axe
  violations. Browser author audit rerun and screenshots viewed.

## Documentation and delivery

Update data model, meaning/canon component spec, roadmap, traceability (SM-001, SM-002, SM-003,
NI-008), deferred-work, handoff, README, CHANGELOG, WORKLOG, and `AGENTS.md`; run `pnpm agents:sync`.
Run `pnpm format`, `pnpm check`, `pnpm contracts:check`, `pnpm build`, `cargo test --workspace`,
`pnpm test:web`, `pnpm test:e2e`, `pnpm test:a11y`, and `git diff --check`. Commit slices, push
`main`, verify five CI jobs green, and delete temporary audit files. No PR or merge.

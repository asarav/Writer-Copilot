# Component Specification: Meaning Records and Canon Review

- **Requirements:** SM-001, SM-002, SM-003, NI-008
- **Decision:** [ADR 0029](../adr/0029-meaning-and-canon.md)
- **Plan:** [Phase 4.5](../planning/phase-4.5-plan.md)
- **Status:** delivered; schema version 18

## Responsibility

Store author-entered themes, motifs, thematic statements, tonal intent, and emotional beats with
explicit uncertainty, manuscript targets, and evidence. Show a read-only canon overview over
existing records. Phase 4.5 does not interpret prose, detect themes automatically, score meaning,
or add a second write path for canon.

## Meaning record model

Schema version 18 adds:

- `meaning_records` — `id`, `project_id`, `kind` (`theme`, `motif`, `thematic_statement`,
  `tonal_intent`, `emotional_beat`), trimmed `title` ≤200, trimmed `statement` ≤4000, validated
  JSON `labels` (≤20 items, each ≤200 characters), required active `frame_id`, optional active
  `timeline_id`, optional `valid_from`/`valid_to` labels ≤200, `certainty` (`certain`, `likely`,
  `possible`, `speculative`, `disputed`), `review_status`, `review_note`, `reviewed_at`,
  `archived_at`, `created_at`, `updated_at`.
- `meaning_record_targets` — `id`, `project_id`, `meaning_record_id`, `target_kind` (`document`,
  `scene`, `event`), `target_id`, `created_at`; unique record/target pair, cascading record delete,
  indexes for record and target lookup.
- `meaning_record_evidence` — `project_id`, `meaning_record_id`, `evidence_id`, `created_at`;
  unique evidence pair, cascading cleanup, evidence index. Shared orphan-evidence cleanup and
  loaders include this join.

Restrictive foreign keys protect meaning records and evidence where a direct foreign key exists.
SQLite cannot enforce a polymorphic target foreign key across documents, scenes, and events, so
Rust validates active same-project targets on writes. Reads resolve same-project archived targets
with an archived label instead of hiding history.

## Rules

- Trim and bound text, labels, and validity labels; reject control characters except line breaks
  and tabs. Review notes use the shared review-note rule.
- Validate enums, required title/statement, active same-project frame and optional timeline,
  label count/length, target kinds, duplicate targets, and project ownership.
- Saving a record replaces targets atomically in one transaction. Editing resets review to
  `unreviewed` and clears note/time. `superseded` is terminal for edit, review, target, and
  evidence changes. Archived rows leave active lists and cannot change.
- Lists order by: dated `valid_from` first, `valid_from` ascending, frame label/id, timeline
  label/id, title, creation time, id.
- Evidence links validate committed anchors, reject duplicate anchors, fail closed when stale,
  and never re-anchor.
- Every write audits, isolates projects, and leaves manuscript text and every other record
  unchanged. There is no scan, model call, automatic detection, or automatic canon change.

## Canon review read model

Canon review is computed on read and never stored. Existing conflict, continuity, stale-anchor,
and evidence helpers are reused.

`get_canon_review_summary` returns total and per-category counts for:

- `unreviewed` — active rows with review status `unreviewed`;
- `deferred` — active rows with review status `deferred`;
- `stale_evidence` — active rows with at least one stale evidence anchor;
- `open_continuity` — continuity findings in `possible` or `likely`;
- `knowledge_conflict` — existing deterministic character knowledge conflicts.

Categories: facts, relationships, scenes, events, world profiles, character states, character
knowledge, world transitions, world rules, social responses, meaning records, and continuity.

`list_canon_review_items { filter, category, limit?, offset? }` returns `{ items, total, hasMore,
limit, offset }`. `filter` accepts `all` or one issue; `category` accepts `all` or one category.
`limit` defaults to 50 and clamps to 1–100. Items order stably by issue, category, title, and id.
Each item contains:

- stable item id, record kind and id, title, category, issue, and review status when relevant;
- a plain-language reason;
- provenance text and an evidence/source summary, including source anchors suitable for jumps;
- navigation data for the existing record surface.

Continuity items reuse finding sides and source passages. Knowledge conflicts reuse deterministic
conflict pairing. Records without evidence say they are author-entered without a source passage.
Canon review commands never write records or emit audit events.

## Commands and DTOs

Meaning records:

- `list_meaning_records` → `MeaningRecord[]`
- `save_meaning_record { input: SaveMeaningRecordInput }` → `MeaningRecord`
- `review_meaning_record { input: ReviewMeaningRecordInput }` → `MeaningRecord`
- `archive_meaning_record { meaningRecordId }` → `null`
- `link_meaning_record_evidence { input: LinkMeaningRecordEvidenceInput }` → `MeaningRecord`
- `unlink_meaning_record_evidence { meaningRecordId, evidenceId }` → `MeaningRecord`

Canon review:

- `get_canon_review_summary` → `CanonReviewSummary`
- `list_canon_review_items { filter?, category?, limit?, offset? }` → `CanonReviewItemList`

DTOs: meaning kinds, target kinds, resolved targets, record, inputs, canon issue/category/count/
summary/source/navigation/item/list types. Counts use `u32`. Evidence uses the shared
`EntityEvidence` shape.

Rust modules: `domain/meaning.rs`, `dto/meaning.rs`, `application/meaning.rs` and
`application/canon_review.rs` (or equivalent split). Browser mock modules:
`lib/mock/meaning.ts` and `lib/mock/canon.ts`, wired as separate command groups with schema 17
load migration.

## UI

### Project dialog navigation

The Project dialog uses an accessible single-row scrollable tablist. The active tab scrolls into
view on focus and selection. Roving Arrow/Home/End focus, `aria-controls`, linked panels, and
visible focus remain. The ninth tab must not wrap into a second row at 1440×1000, 1280×800, or
760×900.

### Themes & tone tab

**Themes & tone** sits after **World rules**. It contains:

- **Add meaning** and kind/review-status filter chips with independent counts;
- a reset empty state when a filter has no matches;
- cards showing kind, title, statement, certainty, frame, optional timeline, validity labels,
  optional labels, linked targets (with archived labels when relevant), review badge, author
  provenance, evidence with stale warnings/source jumps/removal, and edit, confirm, reject, defer,
  supersede, and archive actions;
- read-only explanations for archived and superseded records; archived rows omit archived lists
  where appropriate.

The dialog includes kind, title, statement, frame, optional timeline, valid from/to, certainty,
labels, and a grouped target picker for chapters, scenes, and events with a filter field and
selected chips. Only active targets are selectable; existing archived targets show an archived
label only after data resolves. The dialog uses `staleTime: 0`, selects disabled until ready,
first-field focus, `Ctrl/Cmd+Enter`, inline `role="alert"` errors, focus return on cancel/Escape,
archive/supersede confirmations, and scrolling at 760×900 and 1280×800.

### Canon overview in Review

The existing **Review** tab gains a **Canon overview** section at the top:

- summary counts with filter chips for all issues plus unreviewed, deferred, stale evidence, open
  continuity, and knowledge conflicts;
- category filters;
- items grouped by category with issue badge, title, reason, provenance/evidence summary, and a
  primary action;
- primary action opens the existing record surface with focus on the record, or jumps to a source
  passage through the existing source handler;
- after a source jump, a **Back to canon** toast action reopens the Project dialog on Review with
  Canon overview visible;
- loading, inline error, empty, and no-filter-match states;
- **Load more** when `hasMore`.

No duplicate edit or review dialogs and no new write command exist. Unresolved conflicts stay
visible until resolved on their owning surfaces.

## States and accessibility

- Loading lines use `aria-live`/busy text; errors use `role="alert"`; empty states give a plain
  next step; filter-empty states offer a reset; archived/superseded records explain why they are
  read-only.
- Every control has a label or accessible name. Tab strip supports roving focus and scroll into
  view. Archive/supersede confirmations trap focus, Escape closes the top dialog, and focus returns
  to the originating action or card.
- Layouts fit 1440×1000, 1280×800, and 760×900 without horizontal overflow. Text stays at or above
  10 px and colors meet WCAG AA.

## Acceptance criteria and tests

- Meaning records can be created, filtered, reviewed, edited, superseded, archived, targeted, and
  linked to evidence; target replacement is atomic; archived/superseded records lock.
- Cards show targets, evidence, provenance, and clear read-only states; archived target history
  stays readable.
- Canon overview counts agree with existing surfaces and include stale evidence, open continuity,
  and unresolved knowledge conflicts without writing any record.
- Every canon item opens its owning surface or source passage; Back to canon restores the Review
  tab view.
- Rust migration/backup/upgrade/constraint/validation/lock/evidence/canon/isolation/audit tests,
  mock parity, RTL, Playwright (`meaning.spec.ts`, `canon-review.spec.ts`), and axe scans at three
  sizes pass with no console errors, external requests, overflow, or sub-10 px text.

## Out of scope

Model interpretation, automatic theme or motif detection, semantic matching, theme scores,
generative prose, automatic canon writes, a second review queue or write path, batch review,
cross-project records, restore for archived records, targets outside chapters/scenes/events, and
manuscript edits.

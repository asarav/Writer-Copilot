# ADR 0029: Author-entered meaning records and read-only canon review

- **Status:** accepted
- **Date:** 2026-12-15
- **Requirements:** SM-001, SM-002, SM-003, NI-008
- **Related:** [ADR 0013](0013-narrative-entity-and-evidence.md),
  [ADR 0015](0015-narrative-frames-and-time.md),
  [ADR 0023](0023-shared-review-queue.md),
  [ADR 0024](0024-continuity-analysis.md),
  [ADR 0026](0026-character-knowledge-and-reveal-boundaries.md),
  [ADR 0028](0028-world-rules-and-social-responses.md)

## Context

Phases 4.1–4.4 let the author record characters, knowledge, reader reveals, world transitions,
world rules, and social responses. Phase 4.5 covers themes, motifs, thematic statements, tonal
intent, and emotional beats, plus a canon review view across the growing set of narrative records.
SM-001, SM-002, and SM-003 ask for author intent about meaning, tone, and emotional architecture.
NI-008 asks for review, correction, and canon visibility across records.

The product stays local, deterministic, and author-led. Theme and tone interpretation belongs to
the author until a later model phase; Phase 4.5 must not add model interpretation, automatic theme
detection, or a second write path for canon. Existing records already carry review states,
evidence, stale anchors, continuity findings, and knowledge conflicts. A canon overview should
read those records and point the author to existing surfaces and source passages, not duplicate
their edit or review dialogs.

## Decision

Add schema version 18 with three tables and eight IPC commands. Meaning records are authored,
reviewed, archived, and evidenced like other narrative records. Canon review is a read-only
aggregation over existing project records.

### Meaning records

`meaning_records` stores:

- `id`, `project_id`;
- `kind`: `theme`, `motif`, `thematic_statement`, `tonal_intent`, or `emotional_beat`;
- required `title` trimmed up to 200 characters and `statement` trimmed up to 4,000 characters;
- optional bounded `labels` stored as validated JSON, at most 20 labels of up to 200 characters;
- required active `frame_id`, optional active `timeline_id`;
- optional `valid_from` and `valid_to` labels up to 200 characters;
- `certainty`: `certain`, `likely`, `possible`, `speculative`, or `disputed`;
- `review_status`, `review_note`, `reviewed_at`, `archived_at`, `created_at`, `updated_at`.

Evolution over the manuscript stays explicit through frame, timeline, validity labels, review,
superseding, and archive. Editing resets review to `unreviewed`. `superseded` is terminal for edit,
review, target, and evidence changes. Archived rows leave active lists and cannot change.

`meaning_record_targets` links a record to a chapter (`document`), scene, or event:

- `id`, `project_id`, `meaning_record_id`, `target_kind` (`document`, `scene`, `event`),
  `target_id`, `created_at`;
- unique target pair per record and cascading delete when a meaning record is removed;
- writes validate that every target is active and in the same project; reads allow same-project
  archived targets and label them as archived so history stays readable.

Saving a record replaces its target list atomically in one transaction. For document targets,
`target_id` names a document in the same project; scene and event targets name rows in their
project tables. Rust validates the polymorphic target because SQLite cannot enforce one foreign key
across three target tables.

`meaning_record_evidence` joins shared evidence anchors to records with a unique pair, cascading
cleanup, and an evidence index. Shared orphan-evidence cleanup and evidence loaders include the
new join table.

### Canon review read model

Canon review is calculated on read and never stored. `get_canon_review_summary` returns counts for
five issues across record categories:

- `unreviewed` and `deferred` review states;
- `stale_evidence` from existing fail-closed anchor checks;
- `open_continuity` from existing continuity findings that are `possible` or `likely`;
- `knowledge_conflict` from existing deterministic character knowledge conflicts.

`list_canon_review_items { filter?, category?, limit?, offset? }` returns a stable, bounded list of
items. Each item carries record kind and id, title, category, issue, review state when relevant,
a plain-language reason, evidence/source summary, and navigation data for the existing surface.
The list caps at 100 items per page, defaults to 50, and reports `total` and `hasMore`. Existing
conflict, continuity, staleness, and evidence helpers are reused so the summary agrees with the
surfaces it summarizes. Canon review commands write no records and emit no audit events.

### Commands

- `list_meaning_records`
- `save_meaning_record`
- `review_meaning_record`
- `archive_meaning_record`
- `link_meaning_record_evidence`
- `unlink_meaning_record_evidence`
- `get_canon_review_summary`
- `list_canon_review_items`

Rust owns validation, transactions, review resets, archive/terminal locks, ownership checks, and
audit events for meaning record writes. Every write isolates projects and leaves manuscript text
and unrelated records unchanged.

### UI consequences

- The Project dialog adds **Themes & tone** after **World rules**. The ninth tab requires an
  accessible single-row scrollable tablist that scrolls the selected tab into view, keeps roving
  Arrow/Home/End focus, and does not consume vertical space at 1440, 1280, or 760 widths.
- **Themes & tone** has kind and status filters with counts and a reset empty state, Add meaning,
  cards with targets and evidence, review/edit/supersede/archive actions, and a dialog with a
  grouped target picker. Archived and superseded records stay read-only.
- The existing **Review** tab gains a **Canon overview** section with summary counts, issue and
  category filters, grouped items, and actions that open the existing record surface or jump to a
  source passage with a **Back to canon** toast. No duplicate edit or review dialogs exist.

## Alternatives

- **Extend world rules or style profile instead of a meaning record table.** Rejected: meaning
  records have different kinds, targets, and evolution rules; overloading another table would
  weaken constraints and confuse the author.
- **Store one table per meaning kind.** Rejected: five almost-identical tables duplicate schemas,
  commands, and UI for no constraint benefit; one checked `kind` column keeps validation simple.
- **Store canon summary or issue state in a new table.** Rejected: the summary is derived from
  existing records and must not become a second canon write path or drift from its sources.
- **Add model-generated themes or tone scores.** Rejected for Phase 4.5; meaning is author intent
  and any future model suggestion belongs to a later, consent-gated phase with advisory output.

## Consequences and migration

The migration `0018_meaning_and_canon.sql` adds the three tables, checks, restrictive foreign keys,
cascading evidence cleanup, and indexes. Tests cover fresh schema 18 plus a v17→v18 backup, upgrade,
and invalid-row checks. Browser mocks use separate `meaning.ts` and `canon.ts` modules with schema
17 load migration and parity tests.

Out of scope: model interpretation, automatic motif or theme detection, semantic search, theme
scores, automatic canon changes, a second review queue, cross-project meaning, restore for archived
records, and manuscript edits.

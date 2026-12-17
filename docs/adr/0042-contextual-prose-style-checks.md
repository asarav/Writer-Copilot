# ADR 0042: Contextual Prose and Style Checks

- **Date:** 2026-12-17
- **Status:** accepted
- **Requirements:** PS-003, CI-002, PR-009, PR-011; Phase 6.6 in
  [`phase-6-rest-plan.md`](../planning/phase-6-rest-plan.md)

## Context

Phase 6.5 stores cited advisory notes from local drafts. Authors still need help with familiar
phrasing, repetition across paragraphs, and voice or point-of-view drift. Deterministic checks
must stay offline and explainable. Model notes must stay optional, cited, and advisory. A trope
or cliché is never a defect by itself, and no check may produce an objective quality score.

## Decision

1. **Deterministic checks come first.** Schema 25 extends the existing `editorial_signals` rule
   set with `cliche_phrase` and `repeated_phrase`. Both are fixed, versioned rules over committed
   revisions. They are observations, not defects. `cliche_phrase` matches a fixed local list of
   familiar phrases. `repeated_phrase` finds a four-word phrase repeated in at least three
   paragraphs of one chapter and reports the first occurrence. The ruleset version becomes 2.
2. **A fifth local template adds contextual prose guidance.** `check_prose_style` is version 3
   with the other templates. It asks the local model to review the selected passages and the
   included style profile for possible clichés, voice/POV/tense/distance drift, and repeated
   phrasing. It must cite supplied `[C#]` labels, separate observation from suggestion, treat
   every point as an observation rather than a defect, and never score or rewrite. Output uses
   the existing Phase 6.5 note format, so results become cited **Review → Advisory notes**.
3. **Schema 25 widens stored template ids and signal rules.** The migration rebuilds
   `editorial_signals`, `intelligence_runs`, `intelligence_suggestions`, and `advisory_notes`
   with the new allowed values while preserving existing rows and indexes. Migrations run with
   foreign keys disabled and re-enable them with a foreign-key check before the database is
   used. The project manifest stays schema 1.
4. **No new provider or automatic edit.** The loopback-only runtime, explicit opt-in, project
   permission, context preview, and untrusted draft boundary of ADR 0040 stay unchanged. No
   external provider, API key, telemetry, or automatic manuscript/canon edit is added.
5. **UI stays in existing surfaces.** New deterministic rules appear in **Review → Editorial
   signals** with the same filters, source jump, and intentional/dismissed decisions. The new
   template appears in **Review → Context preview → Local draft** with its description shown
   below the template picker. Cited results appear in **Review → Advisory notes**. No Project
   desk tab is added.

## Alternatives

- Add only a model template: rejected because deterministic, offline checks should come first
  and remain useful without a local model.
- Add a quality score or automatic trope defect: rejected by CI-002 and PR-009.
- Add a new table for prose checks: rejected; the existing signal table already has anchors,
  staleness, decisions, and audit.
- Add a new Project desk tab: rejected; Review already holds signals, context preview, and
  advisory notes.

## Consequences

- Schema 24 projects upgrade to schema 25 with a pre-migration backup. Existing signals, runs,
  suggestions, notes, and anchors are preserved.
- Mock parity mirrors the new rules, template, and schema migration.
- Deterministic cliché and repetition checks can produce false positives; the UI copy and
  decisions keep them advisory and dismissible. Contextual voice/POV guidance stays opt-in and
  requires a local model.

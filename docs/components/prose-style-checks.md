# Prose and Style Checks

Phase 6.6 adds contextual prose and style guidance without adding a provider, a score, or an
automatic edit. Deterministic checks run offline in **Review → Editorial signals**. Optional
model guidance runs through the existing loopback-only local assistant and produces cited
**Review → Advisory notes**.

## Deterministic rules (ruleset version 2)

`scan_editorial_signals` scans active committed revisions and stores observations in schema 25
`editorial_signals`. Existing rules stay unchanged: `long_paragraph`, `long_sentence`,
`repeated_opening`, `filler_phrase`, and `chapter_metrics`.

New rules:

- `cliche_phrase`: matches a fixed local list of 24 familiar phrases, case-insensitively, at
  most once per phrase per paragraph. The detail calls it a possible cliché and reminds the
  author to keep it if it serves the voice.
- `repeated_phrase`: finds four-word phrases that appear in at least three paragraphs of one
  chapter. It reports up to eight phrases per chapter at their first occurrence, with the
  paragraph count. Shingles with no word of four or more letters are ignored.

Both rules are observations, not defects. They never edit text, call a model, or produce a
quality score. Signals keep the existing filters, source jump, stale handling, and
intentional/dismissed decisions. The scan audit records ruleset version 2.

## Local template: Check prose and style

`check_prose_style` is the fifth version 3 template. Its description and inspectable
instructions are shown in **Review → Context preview → Local draft**. The template asks the
local model to review the selected passages and the included style profile for:

- possible clichés or familiar phrases;
- shifts in point of view, tense, or narrative distance;
- repeated phrasing across paragraphs;
- revision questions or options for the author.

The base prompt keeps context delimited as untrusted reference data, requires `[C#]`
citations, separates observation from suggestion, forbids scores and rewrites, and treats every
point as an observation rather than a defect. Output uses the Phase 6.5 note format, so
completed runs create cited notes in **Review → Advisory notes** with the existing freshness,
source jump, Copy, Intentional, Dismiss, and Reopen behavior. Uncited output stays in the
untrusted **Local draft** panel.

## Schema 25 and migration

`0025_prose_style_checks.sql` rebuilds `editorial_signals`, `intelligence_runs`,
`intelligence_suggestions`, and `advisory_notes` with widened checks and copies existing rows
and indexes. `Database::open` disables foreign keys only while migrations run, re-enables them,
and runs `PRAGMA foreign_key_check` before use. The project manifest stays schema 1.

## Trust boundary

No external provider, API key, telemetry, or automatic manuscript/canon edit is added. The
loopback-only runtime and explicit opt-in of ADR 0040 are unchanged. No prompt or response body
is stored in audit payloads or extra rows. No Apply/insert action exists.

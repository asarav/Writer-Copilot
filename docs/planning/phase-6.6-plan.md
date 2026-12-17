# Phase 6.6 Plan: Contextual Prose and Style Checks

- **Date:** 2026-12-17
- **Status:** delivered
- **Decisions:** ADR 0042, ADR 0041, ADR 0040, ADR 0035, ADR 0007
- **Schema:** 25 (`0025_prose_style_checks.sql`); project manifest stays 1
- **Surfaces:** **Review** → **Editorial signals**; **Review** → **Context preview** → **Local
  draft**; **Review** → **Advisory notes**

## Scope and acceptance criteria

1. Deterministic rules stay offline and versioned. Ruleset version 2 adds:
   - `cliche_phrase`: a fixed local list of familiar phrases, reported as a possible cliché
     observation with the exact excerpt and a reminder that it may be intentional;
   - `repeated_phrase`: a four-word phrase that appears in at least three paragraphs of one
     chapter, reported once at its first occurrence with the paragraph count.
     Neither rule labels a trope as a defect, edits text, or produces a score.
2. A fifth local template `check_prose_style` ("Check prose and style") is version 3 with the
   other templates. Its inspectable instructions ask for possible clichés, voice/POV/tense/
   distance drift, and repeated phrasing using the selected scope and included style profile.
   It requires `[C#]` citations, separates observation from suggestion, treats every point as
   an observation rather than a defect, and forbids scores and rewrites.
3. The template uses the existing Phase 6.5 `NOTE / OBSERVATION / SUGGESTION / SOURCES` format.
   Completed runs produce cited notes in **Review → Advisory notes** with the existing
   freshness, source jump, Copy, Intentional, Dismiss, and Reopen behavior. Uncited output stays
   as an untrusted raw draft.
4. Schema 25 widens the allowed signal rules and template ids while preserving existing rows,
   indexes, and foreign keys. Migrations run with foreign keys disabled, then re-enable them
   and run `PRAGMA foreign_key_check` before use. Existing schema 24 projects upgrade with a
   pre-migration backup.
5. **Editorial signals** shows the new rule labels and keeps its existing filters, source jump,
   and decisions. Its copy states that cliché and repetition checks are observations, not
   defects. **Local draft** shows the selected template description below the picker so authors
   can choose without opening the disclosure.
6. No external provider, network call, secret, prompt/response body in audit, automatic edit,
   or new Project desk tab is added. No Apply/insert action exists.
7. Rust, mock parity, RTL, Playwright, and axe tests cover the new rules, template, migration,
   and author flow. The five gates stay green.

## Schema 25

`0025_prose_style_checks.sql` rebuilds four tables with widened checks and copies all rows:

- `editorial_signals`: adds `cliche_phrase` and `repeated_phrase` to the rule check.
- `intelligence_runs` and `intelligence_suggestions`: add `check_prose_style` to the template
  id check.
- `advisory_notes`: adds `check_prose_style` to the template id check.

All existing indexes are recreated. `Database::open` disables foreign keys only while
migrations run, re-enables them, and fails if `PRAGMA foreign_key_check` returns any row.

## Rules and prompt boundary

- Cliché matching is case-insensitive over a fixed list of 24 familiar phrases. Each phrase is
  reported at most once per paragraph with character offsets and a bounded excerpt.
- Repeated-phrase matching tokenizes words, builds four-word shingles per paragraph, ignores
  shingles with no word of four or more letters, and reports up to eight phrases per chapter
  that appear in at least three paragraphs. Detail includes the paragraph count.
- The new template is listed by `list_local_assistant_templates` with title, description, and
  inspectable instructions. The base prompt already delimits context as untrusted data and
  requires citations. The style profile is included when the author keeps it in the context
  preview.
- No prompt or response body is stored in audit payloads or extra rows.

## Verification

- Rust: cliché and repeated-phrase signals with offsets/excerpts and decisions; ruleset version
  2; template list count 5 and version 3; new template prompt includes style guidance and
  citation rules; schema 24→25 migration preserves signals, runs, suggestions, notes, and
  anchors and accepts the new values; foreign-key check; fresh schema 25.
- Mock: scan parity for cliché and repeated phrase; template list and deterministic draft for
  `check_prose_style`; schema 24→25 migration; advisory note extraction for the new template.
- RTL: Editorial signals shows new rule labels and observation copy; Local draft shows the
  selected template description and new option; Advisory notes labels the new template.
- Playwright: scan committed text and see cliché/repetition signals; select **Check prose and
  style**, run a local draft, open **Advisory notes**, and confirm cited notes; no external
  requests, console errors, or apply/insert.
- axe: Editorial signals, Local draft, and Advisory notes at three desktop sizes.
- Gates: `pnpm check`, `pnpm contracts:check`, `pnpm build`, `pnpm test:e2e`, `pnpm test:a11y`.

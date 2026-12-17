# ADR 0043: Context-Grounded Creative Analysis

- **Date:** 2026-12-17
- **Status:** accepted
- **Requirements:** CI-001, CI-003, CI-002, PR-009; Phase 6.7 in
  [`phase-6-rest-plan.md`](../planning/phase-6-rest-plan.md)

## Context

Phases 6.3, 6.5, and 6.6 give authors opt-in local drafts, cited advisory notes, and contextual prose
checks. Authors still need exploratory help with creative choices: what is distinctive or familiar
in the selected scope, which conventions are being used, and which materially different directions
could work next. A local model is weak at judging originality across all fiction, so any output must
stay an interpretation grounded in cited project context, not a verdict or ranking.

## Decision

1. **Reuse the local runtime and Review → Advisory notes.** No new Project desk tab, provider,
   command, or external originality database is added. Two local templates join the existing set,
   and all seven templates move to version 4.
2. **Add two local templates.**
   - `explore_creative_angles` (\"Explore creative angles\") looks at conceptual and execution
     originality, worldbuilding, interest, surprise, distinctiveness, creative combinations,
     convention use, and internal repetition. It compares only within the selected project scope.
   - `suggest_story_directions` (\"Suggest story directions\") offers materially different
     directions for the selected scene, idea, or conflict, naming the current function, implications,
     risks, and tradeoffs of each direction.
3. **Creative output uses explicit fields with defaults.** Creative templates request
   `NOTE / DIMENSION / OBSERVATION / SUGGESTION / ALTERNATIVES / UNCERTAINTY / SOURCES`. Schema 26
   adds nullable bounded columns `dimension` (80 characters), `alternatives` (1200), and
   `uncertainty` (600) to `advisory_notes`. Old notes keep null values. For creative templates the
   parser fills a missing field with \"Not stated by the model\", so uncertainty and alternatives are
   never silently implied. The tolerant parser strips citation tokens from all fields, bounds text,
   and stores a note only with at least one valid anchor.
4. **Schema 26 widens stored template ids.** Migration `0026_creative_analysis.sql` rebuilds
   `intelligence_runs`, `intelligence_suggestions`, and `advisory_notes` to accept the two new
   template ids and adds the three nullable creative columns. Existing rows and indexes are
   preserved. Migrations run with foreign keys disabled, then re-enable them and run
   `PRAGMA foreign_key_check` before use. The project manifest stays schema 1.
5. **Guardrails stay explicit in prompt, storage, copy, and tests.** No universal creativity score
   or ranking; no defect label for tropes; no claim that text is wholly original or copied; no
   external provider or upload; no automatic manuscript or canon edit; and no Apply/insert action.
   Every creative observation carries a dimension, cited evidence, uncertainty or limits, and at
   least one alternative or default text.
6. **UI stays in existing surfaces.** **Review → Context preview → Local draft** lists seven
   templates with a description and inspectable instructions, and states that creative templates
   are exploratory interpretations. **Review → Advisory notes** shows compact **Dimension**,
   **Alternatives**, and **Uncertainty** blocks when present, keeps decisions in the card header,
   and keeps cited excerpts visible.

## Alternatives

- Add a creativity score or originality ranking: rejected by CI-002 and PR-009. Local models cannot
  support universal originality judgments.
- Compare against an external corpus or originality database: rejected; it would upload manuscript
  context and exceed the local-only boundary.
- Store a new table for creative notes: rejected; the existing advisory note table already carries
  provenance, anchors, freshness, decisions, and audit.
- Add a new Project desk tab: rejected; **Review → Advisory notes** already holds cited notes and
  decisions.

## Consequences

- Schema 25 projects upgrade to schema 26 with a pre-migration backup. Existing runs, suggestions,
  notes, anchors, and indexes are preserved.
- Generated contracts and mock parity include the three optional fields and two new template ids.
- Creative notes are exploratory and fallible. The explicit uncertainty and alternatives fields,
  defaults, and advisory-only UI keep the author in control. Creative output requires an opt-in
  loopback model; deterministic offline behavior is unchanged.

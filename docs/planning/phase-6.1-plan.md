# Phase 6.1 Plan: Deterministic Editorial Brief

- **Date:** 2026-12-16
- **Status:** delivered
- **Decisions:** ADR 0038, ADR 0007 boundary
- **Scope:** Read-only overview of committed chapter metrics and open review work. No schema
  change, no provider calls, no manuscript writes.

## Why this slice

The product-gap slices added signals, continuity findings, canon review, batch review, archive
export/import, DOCX export, record search, and lifecycle actions. Authors still lacked one
place that answered "where does the manuscript stand right now?" and pointed to the next useful
surface. Phase 6 asks for editorial intelligence, but ADR 0007 forbids a provider by default
and ADR 0035 requires honest offline copy. A deterministic brief closes the gap without
weakening the offline core.

## Delivered scope

1. **Read model — `get_editorial_brief`**
   - One typed command returns `EditorialBrief` with project totals and reading-order
     `EditorialChapterBrief` rows.
   - Metrics: words, paragraphs, sentences, average sentence length (one decimal), dialogue
     share percent, reading time at a disclosed 200 words/minute, latest revision number, and
     update time from current committed revisions only.
   - Open work: current-revision open signals, shared review queue unresolved count (including
     ambiguous), per-chapter current unresolved mentions/proposals/dialogue, open continuity
     findings, canon unreviewed/deferred/stale-evidence/knowledge-conflict counts, active scene
     and event counts, plus empty and unscened chapter counts.
   - No schema change (schema remains 22; manifest remains 1), no audit write, no model or
     network call. Reuses the signal sentence helper and existing review/canon/continuity read
     models instead of duplicating their rules.

2. **Project desk Overview — `EditorialBriefSection`**
   - Placed after the Start here card. Shows "No AI is used, and nothing is rewritten", four
     summary metrics, conditional next-step actions, chapter rows with plain metrics and
     attention badges, and **Open chapter**.
   - Next-step actions navigate to existing surfaces: **Review queue**, **Editorial signals**,
     **Canon overview** (with breakdown), and **Continuity**. ProjectDialog owns the internal
     review-section fallback so the brief works without a parent-provided section state.
   - **Open chapter** closes the Project desk and calls the workspace save-before-switch path
     (`handleSelect`). Empty, loading, error-with-retry, and no-open-work states are explicit.
   - Action copy and target derivation live in `editorial-brief-model.ts` for focused tests.

3. **Contract and mock parity**
   - Two DTOs add `EditorialBrief` and `EditorialChapterBrief` to generated contracts (276
     types). The Tauri command is registered in `apps/desktop/src-tauri/src/lib.rs`; the typed
     API bridge and query key are scoped by project id.
   - `apps/desktop/src/lib/mock/editorial-brief.ts` mirrors reading order, metric rounding,
     dialogue share, reading time, current-revision filtering, scene/event counts, and review
     counts. The mock router delegates `get_editorial_brief`; canon counts reuse the mock canon
     summary. The module extraction keeps the command router slimmer.

4. **Cleanup and docs**
   - Added the missing ADR 0007 (provider boundary) so architecture references no longer point
     at a nonexistent record; updated the ADR index, deferred triggers, roadmap, assessment,
     traceability, component docs, handoff, AGENTS guidance, README, CHANGELOG, and WORKLOG.
   - No new dependency, no provider code, no secrets, no external request.

## Tests and verification

- Rust: empty project; committed metrics (12 words, 2 paragraphs, 4 sentences, average 3.0,
  dialogue share 43%, reading time 1 minute), scene and event counts, signals, review items,
  canon unreviewed count, empty chapter count, and audit count unchanged by the brief.
- Mock parity: demo totals and order, read-only content after brief, stale signal exclusion
  after a newer revision, and per-chapter review counts.
- RTL: metrics/copy/chapter opening, action navigation, action singular/plural wording, and
  empty-project guidance.
- Playwright: Overview brief opens another chapter; a new committed filler signal appears in
  the refreshed brief and **Open signals** returns to Review → Editorial signals.
- Axe: Overview brief at 1440×1000, 1024×768, and 760×900.
- Full gates, counts, and build sizes are recorded in `WORKLOG.md` and
  `requirements-traceability.md`.

## Non-goals and next triggers

- No model/provider runtime, context package preview, streaming, prompt UI, embeddings, or
  generative suggestions. See [`phase-6-rest-plan.md`](phase-6-rest-plan.md) and ADR 0007.
- No PDF/EPUB, freeform board layout, or native Windows smoke/performance CI; those remain in
  [`deferred-work.md`](deferred-work.md) with their triggers.
- No persisted brief cache. Revisit only if read-model timing becomes a measured problem.

# ADR 0038: Deterministic Editorial Brief and Read-Only Context Read Model

- **Status:** accepted
- **Date:** 2026-12-16
- **Requirements:** PS-004, PS-005, NI-008, PR-002, PR-009, PG-006
- **Related:** ADR 0007, ADR 0023, ADR 0024, ADR 0035, ADR 0005
- **Specification:** [Editorial brief](../components/editorial-brief.md)

## Context

The product-gap slices added deterministic editorial signals in the Review tab, continuity
findings, canon review, and batch review. Authors still had to visit several tabs to answer
practical questions: how long are my chapters, how much dialogue do they contain, which chapters
have no scenes or no committed text, and which review, signal, continuity, or canon items are
open? Phase 6 begins with editorial intelligence, but ADR 0007 forbids adding a provider now,
and the offline writing core must stay safe and deterministic.

A read-only brief can join existing committed-text metrics and saved review state without
changing schema, calling a model, transmitting content, or editing the manuscript.

## Decision

1. **One derived read model via one typed command.**
   `get_editorial_brief` returns `EditorialBrief` with project totals and an ordered list of
   `EditorialChapterBrief` rows. There is no new table, no migration, and no manifest change
   (schema remains 22, manifest schema remains 1). Like other read models, it is rebuildable
   from the current committed revisions and saved records and writes no audit event.

2. **Committed-text metrics are fixed and disclosed.**
   - Documents are active records in reading order: book position, parent document position,
     chapter before its nested documents, document position, title, and stable id.
   - Metrics read the current committed revision through the normal verified revision reader.
     Unsaved recovery drafts and archived documents are excluded.
   - Word count splits trimmed top-level block text on whitespace. Paragraph count counts
     non-empty top-level committed blocks.
   - Sentence count and average sentence length use the same `sentence_ranges` helper as
     editorial signal rules. Average sentence length is rounded to one decimal place.
   - Dialogue share is the rounded integer percentage of non-empty block characters in blocks
     that contain a straight or curly double quote; it is a reading aid, not a dialogue-tag
     classifier.
   - Reading time uses a fixed, disclosed 200 words per minute, rounded up per chapter and for
     the project total.
   - Each chapter row includes the latest committed revision number and update timestamp.

3. **Open-work counts join existing review read models.**
   - Open signals count `open` signal rows on active documents whose revision equals the
     current revision; stale signals on older revisions are excluded until a rescan.
   - Open review items reuse the shared review queue's unresolved counts (including ambiguous
     items) at project level and current-revision unresolved mentions, proposals, and dialogue
     per chapter.
   - Continuity counts reuse the continuity finding list's open counts; canon counts reuse the
     canon review summary's unreviewed, deferred, stale-evidence, and knowledge-conflict counts.
   - Scene and event counts use active records. Events count once per chapter when linked by
     active scene links or by evidence in that chapter. Project totals count distinct active
     scenes and events.
   - Empty chapters have zero committed words; unscened chapters have committed words but zero
     active scenes. The brief reports counts only and never creates records.

4. **The Overview surface turns the brief into author actions.**
   The **Editorial brief** section appears in the **Project desk** **Overview** after the
   Start here card. It shows honest copy ("No AI is used, and nothing is rewritten"), four
   summary metrics, derived next steps, and chapter rows with an **Open chapter** action.
   Next steps open the existing **Review queue**, **Editorial signals**, **Canon overview**, or
   **Continuity** surfaces instead of duplicating review UIs. Opening a chapter closes the
   Project desk and switches the manuscript editor to that chapter through the normal
   save-before-switch path. Loading, error with retry, empty-project guidance, and narrow
   desktop layouts are explicit. No eleventh Project tab is added.

5. **Browser-mock parity lives in its own module.**
   `apps/desktop/src/lib/mock/editorial-brief.ts` mirrors ordering, formatting, rounding,
   current-revision filtering, counts, and empty behaviour. The mock router delegates the
   command and reuses the canon summary. The Rust service remains the source of truth for
   contract types.

## Alternatives rejected

- **Persist a brief table or materialized summary.** Rejected because the brief is derived,
  would become stale on every revision or review change, and would add migration and
  invalidation work without user value. Recompute on read; revisit only if measurement shows a
  performance problem.
- **Generate the summary with a model.** Rejected now: no provider exists, ADR 0007 requires
  explicit consent and scope, and a deterministic brief offers more trustworthy answers to
  quantitative questions. Model commentary can be a later, separately cited layer.
- **Compose the brief in the frontend from existing queries.** Rejected because it would need
  several round trips, duplicate ordering and rounding rules, and risk disagreement with Review
  counts. One backend read model keeps parity and testability.
- **Add another Project desk tab.** Rejected because the desk already has its full Project tab
  set and
  Overview is the natural dashboard; the brief also reuses the existing Review sections.
- **Show a composite quality score.** Rejected by PR-009: length, dialogue share, and open-item
  counts are descriptive metrics, not judgments of literary quality.

## Consequences

- No schema migration; schema remains 22 and the project archive format is unchanged.
- New DTOs `EditorialBrief` and `EditorialChapterBrief` add two generated contract types (276
  total). The Tauri command, typed API bridge, and browser mock stay in sync.
- Rust tests cover empty projects and committed metrics, signal/review/canon counts, assets
  and events, and read-only behaviour (no audit writes). Mock, RTL, Playwright, and axe tests
  cover parity, chapter opening, Review navigation, and three desktop sizes.
- Phase 6.2 can reuse `get_editorial_brief` as the conservative default context source when
  building a scoped, citation-backed context package. Any model or external provider work
  still requires the ADR 0007 consent boundary and explicit author scope.
- Standards for future intelligence work: measurable observations stay separate from
  subjective judgment (PS-004); feedback cites passages and never silently rewrites (PS-005).

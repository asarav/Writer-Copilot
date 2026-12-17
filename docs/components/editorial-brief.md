# Editorial Brief

The editorial brief is a read-only, deterministic overview of committed chapter metrics and open
review work. It does not add schema, call a model, transmit content, compute a quality score, or
edit the manuscript or canon.

## Command and contracts

- Rust command: `get_editorial_brief` (`crates/coauthor-core/src/application/editorial_brief.rs`).
- DTOs: `EditorialBrief` and `EditorialChapterBrief` in
  `crates/coauthor-core/src/dto/editorial_brief.rs`; generated bindings add two contract types.
- No new database table or migration. Schema stays 22; manifest schema stays 1.
- The command is a pure read: it records no audit event and changes no files.

## Project totals

`chapterCount`, `totalWordCount`, `totalReadingMinutes`, `totalSceneCount`, `totalEventCount`,
`openSignalCount`, `openReviewCount`, `openContinuityCount`, `unreviewedCanonCount`,
`deferredCanonCount`, `staleEvidenceCount`, `knowledgeConflictCount`, `emptyChapterCount`,
`unscenedChapterCount`, and `chapters`.

- **Reading time:** fixed 200 words per minute, rounded up per chapter and for the total.
- **Open signals:** `open` signals on current revisions of active documents. Stale signals on
  older revisions are excluded until a rescan.
- **Open review items:** unresolved items in the shared review queue (including ambiguous
  items); per chapter, current-revision unresolved mentions, scene proposals, event proposals,
  and dialogue attributions.
- **Continuity and canon:** open continuity findings from the continuity read model; unreviewed,
  deferred, stale-evidence, and knowledge-conflict counts from the canon review summary.
- **Scenes and events:** active records only. An event counts for a chapter when it has an
  active scene link to that chapter or evidence in that chapter. Project totals are distinct
  active scenes and events.
- **Empty chapters:** zero committed words. **Unscened chapters:** committed words with zero
  active scenes.

## Chapter rows

`documentId`, `title`, `bookTitle`, `wordCount`, `paragraphCount`, `sentenceCount`,
`averageSentenceLength`, `dialogueSharePercent`, `estimatedReadingMinutes`, `sceneCount`,
`eventCount`, `openSignalCount`, `openReviewCount`, `latestRevisionNumber`, and `updatedAt`.

Rows follow reading order: book position, parent document position, chapter before nested
documents, document position, title, and stable id. Metrics come only from the current committed
revision through the verified revision reader; recovery drafts and archived documents are
excluded.

- Word count splits trimmed top-level block text on whitespace; paragraph count counts non-empty
  top-level blocks.
- Sentence splitting reuses the editorial signal helper. Average sentence length is rounded to
  one decimal.
- Dialogue share is the rounded integer percentage of non-empty block characters in blocks that
  contain a straight or curly double quote.
- Latest revision number and update time come from the document/current-revision metadata.

## Overview surface

`EditorialBriefSection` appears in the Project desk **Overview** after the Start here card.

- Header: "At a glance", **Editorial brief**, and the honest copy "Computed locally from
  committed revisions and saved records. No AI is used, and nothing is rewritten."
- Summary metrics: words, reading time, scenes, and events.
- **Next steps:** review queue, editorial signals, continuity, and canon overview actions appear
  only when their counts are above zero. Details use plain counts and open the existing Review
  section or Continuity tab; the section never duplicates review dialogs.
- **Chapters:** title, book, metrics line, attention badges (no scenes yet, open signals, review
  items), and **Open chapter**. Opening a chapter closes the Project desk and switches the
  manuscript editor through its normal save-before-switch path.
- **States:** loading status, error alert with retry, empty-project guidance, and no-open-work
  guidance. At narrow desktop widths the layout wraps without horizontal overflow.

## Accessibility and testing

- The section uses a labelled section heading, `<dl>/<dt>/<dd>` metrics, list semantics, and
  buttons with explicit accessible names (`Open chapter <title>`). It adds no modal or focus
  trap and wraps at 760×900.
- Rust tests cover an empty project and a project with committed text, signals, a mention, a
  fact, a scene, and an event, including dialogue share, sentence length, reading time,
  per-chapter counts, and zero audit writes.
- Browser-mock tests mirror ordering, rounding, current-revision filtering, stale signal
  exclusion, and review counts. RTL tests cover metrics, chapter opening callback, action
  navigation, empty guidance, and action wording. Playwright covers opening a chapter and
  navigating from a refreshed brief to Review. Axe scans the Overview at 1440×1000, 1024×768,
  and 760×900.

## Provider and advisory boundary

Brief metrics are deterministic derived context. `editorial_brief` entries can appear in labelled
context prompts as reference data but are not anchorable sources for Phase 6.5
[advisory notes](advisory-notes.md), so no note can cite the brief itself as evidence.

## Non-goals

No model summarization, prose rewriting, quality score, auto-created scenes or records,
persisted brief cache, new Project desk tab, or external request. Context preview is delivered
in Phase 6.2 (ADR 0039); the opt-in local draft runtime is delivered in Phase 6.3 (ADR 0040),
and optional external providers remain Phase 6.4+ under ADR 0007.

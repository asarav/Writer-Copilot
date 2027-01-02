# ADR 0047: Publication Book Matter and Generated Contents

- **Date:** 2027-01-02
- **Status:** accepted
- **Supersedes:** nothing; extends ADR 0045
- **Requirements:** PB-003, PB-004, WS-007; Phase 8.2 in
  [`phase-8.2-plan.md`](../planning/phase-8.2-plan.md)

## Context

Phase 8.1 exports committed chapters as a title page, chapter pages, and metadata. The 2027-01-02
product assessment and browser audit found that a book still exports without the front and back
matter readers expect, and the PDF has no contents page. Publication Studio slice 2 was
recommended: author-editable book matter, a generated table of contents from the reading order,
and author-reviewed blurb/synopsis drafting.

Those items do not have equal risk. Dedication, acknowledgments, and an author note are bounded
author-entered text that fits the existing publication profile and deterministic writers. A
generated contents page must stay accurate to the committed reading order in PDF and EPUB.
Blurbs and synopses need separate evidence, spoiler, and drafting rules; they should not be mixed
into this slice. The same browser audit also found success toasts covering sticky dialog footer
actions in Publication Studio.

This ADR decides only book matter and generated contents. It adds no provider, network request,
model call, image, or automatic manuscript edit.

## Decision

1. **Schema 29 adds book matter to the publication profile.** Migration
   `0029_publication_matter.sql` adds bounded `dedication` (1000 characters), `acknowledgments`
   (4000), `about_author` (2000), and `include_table_of_contents` (boolean stored as 0/1, default
   true) to `publication_settings`. Existing schema 28 rows receive empty matter and contents on.
   The project manifest stays schema 1. Matter is stored only in SQLite, is trimmed, normalizes
   line endings, allows newlines and tabs, rejects other control characters, and never changes
   manuscript revisions, drafts, or committed chapter order.
2. **Reading order is fixed in this slice.** PDF and EPUB place matter in one deterministic
   order: title page, dedication (when set), contents (when enabled), acknowledgments (when set),
   chapters in reading order, about the author (when set). Authors can set text and turn the
   contents page on or off; custom ordering is deferred until the module needs it.
3. **Contents is generated from the current committed reading order.** The PDF contents page
   lists dedication, acknowledgments, each book group with its chapters, and about the author,
   with page numbers that match the printed page numbers. Long lists continue onto more contents
   pages, and long titles wrap without overlapping page numbers. EPUB already requires a
   navigation document; when contents is enabled that document is also placed in the spine as a
   visible contents page, and its links include the matter documents. EPUB readers always keep
   their navigation menu. Nothing is stored as a separate TOC document, so it cannot drift from
   reading order.
4. **PDF and EPUB include the matter deterministically.** PDF renders the dedication centered in
   italic, and acknowledgments/about the author as a heading plus wrapped body text. Matter is
   included in PDF WinAnsi character warnings. EPUB writes `dedication.xhtml`,
   `acknowledgments.xhtml`, and `about-author.xhtml` with semantic `epub:type` values, a small
   stylesheet for matter, and no scripts, images, fonts, or timestamps. Same inputs still produce
   the same bytes; EPUB `dcterms:modified` still follows the newest committed revision.
5. **Preflight reports contents and matter without blocking.** A new `contents` check describes
   whether contents is enabled and which matter is included. Missing optional matter is not a
   warning. Estimated pages include the title, contents page, and set matter pages. All existing
   warnings and the one blocking error (no committed chapters) are unchanged.
6. **Publication Studio edits matter and confirms in place.** The metadata form adds a **Front
   and back matter** section with **Include table of contents** (with a hint that EPUB readers
   keep navigation), **Dedication**, **Acknowledgments**, and **About the author** textareas,
   each with a visible character count. Success toasts are removed from the studio; successful
   **Save settings** shows an inline `Settings saved.` status (`role="status"`) in the right
   column that clears when a field changes, the dialog closes, or an export finishes. **Export
   PDF** and **Export EPUB** still save the visible fields first and show the **Export ready**
   card.
7. **Contracts, mock, and tests stay in parity.** `PublicationSettings` and
   `SavePublicationSettingsInput` gain the four fields; the browser mock defaults, migrates old
   stored settings, validates the same messages, estimates pages with matter, and returns the same
   `contents` check detail. Rust, mock, RTL, Playwright, and axe coverage are extended. No new
   command is needed: the existing get/save/preflight commands carry the new fields.

## Alternatives

- **Store matter as manuscript documents or chapters.** Rejected: it pollutes reading order,
  revision history, search, word counts, and export of committed chapters. Matter is publication
  metadata, not manuscript prose.
- **Generate a TOC once and store it.** Rejected: stored contents drifts after chapter renames,
  reordering, or new books. Generating from the current committed reading order is simpler and
  always accurate.
- **Always include contents in PDF and EPUB.** Rejected: some authors do not want a contents
  page. The profile keeps an explicit opt-out, while EPUB navigation remains for reader
  accessibility.
- **Add blurb, synopsis, logline, glossary, and AI drafting in the same slice.** Rejected: each
  needs its own review, evidence, and spoiler rules. They stay planned in
  [`phase-8.2-plan.md`](../planning/phase-8.2-plan.md) for a later slice.
- **Keep toasts and move the global toast stack.** Rejected for this defect: the studio already
  has an inline result region, so an inline status keeps confirmation visible, does not cover
  footer actions, and avoids changing toast behavior elsewhere.

## Consequences

- Schema 29 projects are readable by this build; older builds refuse them. Schema 28 projects
  upgrade with a pre-migration backup and keep existing profile values.
- PDF output gains a contents page by default for schema 28+ profiles with at least one chapter,
  and includes matter text when set. EPUB output gains a visible contents spine item when
  enabled and matter documents when set; nav links include the matter.
- Audit payloads for `publication.settings_updated` record presence flags and the contents flag
  only, never the matter text.
- Preflight detail strings and estimated page counts change for profiles with contents enabled;
  Rust and the browser mock match.
- Blurbs, synopses, loglines, glossaries, custom matter ordering, cover composition, images,
  embedded fonts, print profiles, and export history remain deferred.

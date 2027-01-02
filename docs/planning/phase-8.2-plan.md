# Phase 8.2 Plan: Book Matter, Generated Contents, and the Next Edition Steps

- **Date:** 2027-01-02
- **Status:** delivered for book matter and generated contents (slice 2); follow-on slices planned
- **Decisions:** ADR 0047, ADR 0045, ADR 0007
- **Schema:** 29 (`0029_publication_matter.sql`); project manifest stays 1
- **Surface:** **Project desk → Overview → Publication studio**; header **Export** dialog; PDF and
  EPUB writers

## Context

Phase 8.1 delivered one publication profile, a read-only preflight, and deterministic local PDF
and EPUB 3 export from committed chapters. The product assessment recommended Publication Studio
slice 2 next because the export pipeline existed but a book still exported without front and back
matter or a contents page.

A fresh author walkthrough in the browser before this slice confirmed the main export flows
worked, including keyboard save, search, Go to, history, preflight, and 760 px layouts. It found
one visible UI defect: success toasts (`PDF exported.`, `Publication settings saved.`) sat
bottom-right on top of dialog footer actions and stayed across the screen. This slice fixes that
defect and delivers book matter and generated contents. Blurb/synopsis drafting, cover
composition, images, print profiles, and export history stay planned below with explicit
triggers.

## Part A — Browser audit fix

1. Remove success toasts from `publication-studio-dialog.tsx`.
2. Show `Settings saved.` inline in the right column with `role="status"` after **Save
   settings**. Clear it when a field changes, the dialog closes, or export starts. Export keeps
   its **Export ready** card and error alerts unchanged.
3. Keep the dialog's sticky header/footer behavior so **Close**, **Save settings**, **Export
   EPUB**, and **Export PDF** stay reachable at 760 × 800 with the longer form.
4. Re-run the author walkthrough in the browser and review screenshots at desktop and 760 px.

## Part B — Schema 29, domain, and commands

1. **Schema 29.** Migration `0029_publication_matter.sql` adds `dedication` (≤1000),
   `acknowledgments` (≤4000), `about_author` (≤2000), and `include_table_of_contents` (0/1,
   default 1) to `publication_settings`. Update `LATEST_SCHEMA_VERSION` to 29 and add a 28→29
   backup/upgrade test with defaults and constraints.
2. **Domain validators.** `validate_publication_dedication`,
   `validate_publication_acknowledgments`, and `validate_publication_about_author` trim text,
   normalize `\r\n`/`\r` to `\n`, allow newlines and tabs, reject other control characters, and
   enforce bounds. Single-line metadata validators stay unchanged.
3. **DTOs and contracts.** `PublicationSettings` and `SavePublicationSettingsInput` add
   `dedication`, `acknowledgments`, `about_author`, and `include_table_of_contents`
   (`includeTableOfContents` in TypeScript). Run `pnpm contracts:generate`; no new command is
   required.
4. **Application persistence.** `get_publication_settings` returns the new fields or defaults
   (empty matter, contents on). `save_publication_settings` validates, upserts, and returns them.
   The `publication.settings_updated` audit payload adds `hasDedication`,
   `hasAcknowledgments`, `hasAboutAuthor`, and `includeTableOfContents`, never matter text.
5. **Preflight.** Estimated pages add one page for contents when enabled and one for each set
   matter section. Add a `contents` check with detail
   `Table of contents will list N committed chapters in reading order. Included: …` or
   `Table of contents is turned off. No dedication, acknowledgments, or about the author page set.`
   Warnings and the sole blocking error stay unchanged.

## Part C — PDF writer

1. **Reading order.** Title page, dedication (when set), contents (when enabled and there is
   matter or at least one chapter), acknowledgments (when set), chapters in committed reading
   order, about the author (when set). Each section starts on a new page.
2. **Dedication.** Centered italic text in the upper part of the page; long dedications flow to
   the next page. No printed heading, matching common book layout.
3. **Contents.** Generated from the same rows that will render: dedication, acknowledgments,
   each book group heading, each chapter title, and about the author. Page numbers match the
   printed footer page numbers. Long titles wrap with a reserved page-number column; long lists
   continue on new contents pages. Disabling contents removes only the contents page.
4. **Acknowledgments and about the author.** Centered bold headings with wrapped body text and
   paragraph breaks.
5. **Warnings and determinism.** Matter text is scanned for characters outside WinAnsi and adds
   the existing PDF character warning. Output stays deterministic and chapter pages are rendered
   once.

## Part D — EPUB writer

1. Add `dedication.xhtml` (`epub:type="dedication"`), `acknowledgments.xhtml`
   (`epub:type="acknowledgments"`), and `about-author.xhtml` (`epub:type="colophon"`) when the
   fields are set, with XML escaping and newlines as `<br/>`.
2. Nav lists dedication, acknowledgments, book-grouped chapters, and about the author. When
   contents is enabled, place the existing nav document in the spine after the title page and
   dedication as the visible contents page; when disabled, keep it manifest-only for reader
   navigation.
3. Spine order: title page, dedication, contents (if enabled), acknowledgments, chapters, about
   the author. Add matter CSS rules. No scripts, images, fonts, or authoring timestamps.

## Part E — Browser mock, UI, and tests

1. **Mock parity.** Defaults add empty matter and contents on; old stored profiles migrate with
   missing fields filled. Validation messages, trimming, line-ending normalization, bounds,
   control-character rules, estimated pages, and `contents` preflight detail match Rust. Mock
   schema version updates to 29 and test assertions follow.
2. **Publication Studio UI.** Add a **Front and back matter** section with the contents checkbox
   and hint, and three counted textareas: **Dedication**, **Acknowledgments**, **About the
   author**. Extend the form state, save/export payloads, and reset behavior. Add the inline
   saved status from Part A.
3. **Tests.**
   - Rust: validators; schema 28→29 upgrade with backup and checks; settings round-trip and audit
     flags; preflight page estimate and contents check; PDF contents page numbers, matter,
     opt-out, warnings, determinism; EPUB manifest/spine/nav/matter escaping and opt-out.
   - Mock: defaults/validation/round-trip for the new fields; preflight detail and page estimate.
   - RTL: fill and save matter, toggle contents, verify saved values, inline status appears and
     clears, preflight detail updates.
   - Playwright: edit/save/export with matter and verify the status replaces the toast; keep the
     header Export flow and 760 × 800 footer checks green.
   - Axe: Publication Studio at desktop and 760 px remains accessible.
4. **Docs.** ADR 0047, this plan, publication module/component specs, roadmap, deferred work,
   product assessment, traceability, handoff, `AGENTS.md`, `WORKLOG.md`, and `CHANGELOG.md`.

## Acceptance criteria for this slice

- An author can add or clear dedication, acknowledgments, and about the author, turn the
  contents page on or off, save, see inline confirmation, run preflight, and export PDF/EPUB.
- PDF includes matter in reading order and a generated contents page with printed page numbers
  when enabled; EPUB includes matter documents and a visible contents page in the spine when
  enabled while keeping reader navigation.
- Matter is bounded, validation matches Rust and the mock, audit payloads hold flags only, and
  schema 28 projects upgrade with a backup.
- Exports remain local, deterministic, and based on committed chapters only.
- The studio no longer places success toasts over its sticky footer at desktop or 760 px.

## Follow-on slices (planned, not implemented)

1. **8.3 Blurb, synopsis, and back-cover copy.** Add author-entered spoiler-free blurb and full
   synopsis to the publication profile (bounded text, audit flags, export to back cover or
   back-matter page, preflight length hints). Add evidence-grounded local drafting only through
   the opt-in loopback assistant with cited suggestions, explicit inserts, and no automatic
   manuscript edits. External providers remain under ADR 0007 and Phase 6.4. Open question:
   whether blurb/synopsis belong in schema 30 with back-cover layout metadata.
2. **8.4 Cover and spine composition.** Separate artwork from text layout, reuse approved visual
   assets with rights status, compute spine width from page count and a configurable print
   profile, and add cover/back-cover/spine export. Requires an ADR for cover layout and print
   profile data.
3. **8.5 Interior images and print profiles.** Add image placement with captions, resolution and
   rights preflight, margins/gutter/font choice, embedded fonts, and versioned printer profiles
   with source and verification date. Requires font licensing and image-resolution decisions.
4. **8.6 Export history and re-export.** Store export records with profile snapshot, format,
   path, warnings, and content hash; add previous-export browsing and re-export from a snapshot.
5. **Custom matter ordering and extra matter types.** Glossary, dramatis personae, timeline,
   maps/appendices, and ordered front/back matter if author demand justifies the complexity.

## Verification

Final gate results and browser screenshots are recorded in `WORKLOG.md`. Native Tauri PDF/EPUB
export and the Windows native smoke path remain unrun in this environment; browser checks use the
mock backend.

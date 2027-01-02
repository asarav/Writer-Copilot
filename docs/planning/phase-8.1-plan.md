# Phase 8.1 Plan: Publication Export and Preflight

- **Date:** 2027-01-02
- **Status:** delivered
- **Decisions:** ADR 0045, ADR 0044, ADR 0007
- **Schema:** 28 (`0028_publication_studio.sql`); project manifest stays 1
- **Surface:** **Project desk → Overview → Publication studio**; header **Export** dialog; Research
  workspace polish from the same browser audit

## Context

The 2027-01-02 browser audit of the delivered app found the writing, Project desk, and Research
flows working. It also found UI friction: Save and Cancel sat below the fold in both Research
dialogs with no visible `Ctrl/Cmd+Enter` hint, certainty badges read `Possible certainty`, note
source jumps read `Open source: …`, `/` did not focus the Research search field even though the
shortcut guide promised it, and the workspace header crushed the chapter title at 1600 px.

The product assessment recommended a Publication Studio export slice next: PDF/EPUB with explicit
layout, font, and preflight limits. This plan delivers that slice, fixes the audit findings, and
keeps the deferred list and evaluation honest about what remains.

## Part A — Research workspace and layout polish

1. Both Research dialogs use a flex column with a scrollable body and a sticky footer, show
   `Press Ctrl/Cmd+Enter to save. Esc closes.` beside the buttons, and keep Save/Cancel always
   reachable. The save button stays clickable when validation fails so the alert is visible.
2. Note cards show **Certainty: {label}** instead of `{label} certainty`.
3. Note source jump buttons read **Show source: {title}**. Other `Open source` buttons outside
   Research are unchanged.
4. `/` focuses the Research search field through the shared `useSlashShortcut` hook.
5. The workspace header shows the project label only from 1800 px, moves Search/Entities/Import/
   Export labels to 1500 px and Scenes & events to 1700 px, so the chapter title stays readable at
   1440–1600 px. The sidebar project title wraps to two lines instead of truncating.

## Part B — Publication Studio slice 1

1. **Schema 28.** Add `publication_settings` with bounded text checks, language length, trim enum,
   font size 9–14, line height 120–180, and timestamps. Update `LATEST_SCHEMA_VERSION` to 28 and
   add a 27→28 upgrade test with pre-migration backup and constraint checks.
2. **Domain and DTOs.** Add `domain/publication.rs` (`TrimSize`, validators, WinAnsi mapping,
   shared warning collection, empty-document check), `dto/publication.rs`
   (`PublicationSettings`, `SavePublicationSettingsInput`, `PublicationPreflightCheck`,
   `PublicationPreflight`), and `application/publication.rs` (settings read/save, preflight).
3. **PDF writer.** `infrastructure/pdf_writer.rs`: deterministic PDF 1.4 with title page, chapter
   pages, book/chapter headings, wrapped paragraphs with bold/italic, headings, block quotes,
   bullet/numbered lists, scene breaks, code blocks as plain text, page numbers, and built-in Times
   fonts with WinAnsi encoding. Unsupported marks/blocks and unmappable characters produce
   warnings. No embedded fonts, images, timestamps, network, or model calls.
4. **EPUB writer.** `infrastructure/epub_writer.rs`: deterministic EPUB 3 ZIP with stored
   `mimetype` first, container, OPF metadata (title, author, language, publisher, rights, stable
   project URN, revision-derived `dcterms:modified`), nav grouped by book, title page, per-chapter
   XHTML, and reflowable CSS using saved text size and line spacing. Supported constructs:
   paragraphs, bold/italic, headings, block quotes, lists, scene breaks, code blocks as plain
   text. Unsupported marks/blocks produce warnings.
5. **Export integration.** `export_project` accepts `markdown`, `text`, `docx`, `pdf`, `epub`;
   error text names all five. PDF/EPUB use committed revisions in reading order, saved settings
   (or defaults), deterministic output, atomic write to `exports/`, and the existing
   `project.exported` audit event with path, format, counts, content hash, and revision ids.
6. **Commands and contracts.** Add `get_publication_settings`, `save_publication_settings`, and
   `get_publication_preflight` to Tauri commands, `lib.rs`, `CommandMap`, and `queryKeys`; run
   `pnpm contracts:generate`.
7. **Browser mock parity.** Add `lib/mock/publication.ts` with matching defaults, validation
   messages, warning rules, preflight checks, length estimate, and export behavior. Mock schema
   normalizes to 28 and stores `publicationSettings`. Update parity tests.
8. **UI.** Add `publication-studio-dialog.tsx` opened from **Publication studio** in Project desk
   Overview. Fields: title, author, language, publisher, rights, trim size, body text, line
   spacing. Right column: validation or preflight load alerts, the **Export ready** result card
   with path and warnings, then the preflight summary and checks. Sticky footer: **Close**,
   **Save settings**, **Export EPUB**, **Export PDF**. Save and export share the same validation;
   export saves the fields on screen first. Add PDF and EPUB options to the header Export dialog;
   for both, show the saved **Publication setup** summary, warn when no author is set, and offer
   **Publication studio…** to open the studio in Project desk Overview. Dialogs keep sticky headers
   and footers.
9. **Preflight.** Checks: committed chapters (error when none), chapter text, uncommitted
   chapters, unsaved recovery drafts, author metadata, publication metadata, page setup,
   formatting support, estimated length. Warnings do not block export; errors do. Preflight is
   read-only and never touches drafts or revisions.

## Acceptance criteria

- An author can open Project desk → Overview, open Publication studio, see defaults from the
  project, fix validation errors in place, save metadata and layout, see preflight warnings
  update, and export a PDF and an EPUB 3 from committed chapters only.
- PDF output has a valid header/xref/trailer, title page, chapter pages, wrapped text, and page
  numbers; EPUB output has `mimetype` first, container, OPF, nav, XHTML chapters, and metadata.
- Both writers are deterministic (same inputs, same bytes) and report unsupported formatting.
- No external requests, model calls, automatic manuscript edits, or hidden timestamp writes.
- Existing Research, Project desk, Export, and accessibility flows stay green; the audit fixes
  are covered by RTL and Playwright.

## Out of scope and deferred

Front/back matter authoring, generated TOC, glossary, summaries, logline, blurb, synopsis, cover
composition, interior images/illustrations, embedded fonts, print profiles, bleed/gutter/spine
calculations, board image/PDF export, and export-history browser UI. External providers remain
gated under ADR 0007.

## Verification

- Rust: `domain::publication`, `pdf_writer`, `epub_writer`, `application::publication`,
  `database` schema 28 migration and constraints; 644 core tests pass and 1 is ignored. Preflight
  length estimates and the PDF writer share `domain::publication::page_metrics`.
- Contracts: 324 types current, including `PublicationSettings`, `SavePublicationSettingsInput`,
  `TrimSize`, `PublicationPreflight`, and `PublicationPreflightCheck`.
- Web: 269 Vitest tests pass (mock parity incl. invalid trim size, RTL Publication studio
  validation incl. empty title, auto-save before export, preflight updates, result paths, header
  Export dialog summary/link/stale-result clearing, updated Research assertions).
- Audit follow-up (2027-01-02): header Export dialog shows the saved **Publication setup**
  summary, missing-author warning, and **Publication studio…** link; preflight load errors offer
  **Try again**; the studio form sets `noValidate` so inline validation always shows; mock trim
  validation, EPUB timestamp safety, stale-result clearing, and pluralization fixed; docs synced.
- Browser: manual check at 1600×900 covered the Publication studio dialog and Research fixes.
  Export actions and validation alerts were moved into the sticky footer or top of the panel after
  the check showed them below the fold at 900 px height. Playwright also covers 760 × 800 fit and
  the header Export → Publication studio path.
- Playwright: 128 passed, 1 skipped; accessibility spec 39 passed (including the header PDF setup
  and Publication studio dialog at 1440 × 1000 and 760 × 800).
- Gates: `pnpm check`, `pnpm contracts:check`, `pnpm build`, `pnpm test:e2e`,
  `pnpm test:a11y` all pass.
- Not covered: the native Tauri PDF/EPUB write path was not run; browser checks used the mock
  backend.

# ADR 0045: Publication Export and Preflight

- **Date:** 2027-01-02
- **Status:** accepted
- **Requirements:** WS-007, PB-003, PB-004, PR-007; Phase 8 Publication Studio slice 1 in
  [`phase-8.1-plan.md`](../planning/phase-8.1-plan.md)

## Context

Coauthor exports the committed manuscript as Markdown, TXT, and deterministic DOCX, plus the
portable `.coauthorarchive`. Authors who want a reading copy or an ebook still need a separate
tool. The Publication Studio module expects metadata, a layout profile, preflight checks, PDF, and
EPUB 3, but full publication production (front/back matter, TOC, glossary, summaries, cover
composition, images, print profiles, embedded fonts) is much larger than one milestone.

The export slice must stay local-first, deterministic, and honest about limits. It must reuse the
existing committed-revision reader, ZIP/XML stack, audit trail, generated contracts, browser mock,
and editorial UI conventions. It must not add network access, model calls, image generation,
external providers, or automatic manuscript edits.

## Decision

1. **Schema 28 stores one publication profile per project.** Migration
   `0028_publication_studio.sql` adds `publication_settings` keyed by `project_id` with bounded
   title (200), author (200), language code (2–35, validated as `en` or `en-GB` shape), publisher
   (200), rights notice (500), trim size (`a5`, `trade`, `letter`, `a4`), body font size (9–14 pt),
   line height (120–180%), and `updated_at`. The project manifest stays schema 1. Schema 27
   projects upgrade with a pre-migration backup.
2. **Commands are explicit and audited.** `get_publication_settings` returns saved values or
   deterministic defaults (title from the project manifest name, language `en`, trade trim, 11 pt,
   150%, empty `updated_at`). `save_publication_settings` validates and upserts the profile; the
   audit event `publication.settings_updated` stores layout enums, language, and presence flags
   only, never the title, author, publisher, or rights text. `get_publication_preflight` returns a
   read-only report. `export_project` extends its formats to `pdf` and `epub`.
3. **PDF export is deterministic and local.** `infrastructure/pdf_writer.rs` writes PDF 1.4
   directly: title page, one page per chapter with book and chapter titles, wrapped paragraphs
   with bold/italic, headings, block quotes, bullet and numbered lists, scene breaks, and code
   blocks as plain text. It uses the built-in PDF Times fonts (Times-Roman, Times-Bold,
   Times-Italic, Times-BoldItalic) with WinAnsi encoding, no font embedding, no images, and no
   timestamps. Characters outside WinAnsi are replaced with `?` and reported as a warning.
   Links, underline, strike-through, and inline code are kept as plain text with warnings.
4. **EPUB 3 export is deterministic and local.** `infrastructure/epub_writer.rs` writes a ZIP with
   `mimetype` first and stored, `META-INF/container.xml`, `OEBPS/content.opf`, `nav.xhtml`, a
   title page, one XHTML file per chapter, and a small reflowable stylesheet using the saved body
   text size and line spacing. Metadata includes title, author, language, publisher, rights, a
   stable `urn:coauthor:project:{projectId}` identifier, and `dcterms:modified` from the newest
   committed revision timestamp. The navigation document groups chapters by book. There are no
   embedded images, fonts, or scripts and no authoring timestamps.
5. **Preflight is read-only; warnings do not block export.** Checks cover committed chapters,
   empty chapter text, active documents without committed revisions, unsaved recovery drafts,
   author metadata, publication metadata, page setup, formatting support, and estimated length.
   Missing committed chapters is the only error and blocks export; all other findings are
   warnings. Exports never include drafts or change revisions.
6. **Publication studio lives in Project desk Overview.** **Open Publication studio…** opens a
   dialog with metadata and layout fields, the preflight list, and sticky-footer **Save
   settings** / **Export PDF** / **Export EPUB** actions. Export saves the fields on screen first,
   so the file always matches the visible profile. The header Export dialog also offers PDF and
   EPUB; for both it shows the saved **Publication setup** summary, warns when no author is set,
   and links **Publication studio…** to the same workspace-level studio dialog. Validation
   messages match between Rust and the browser mock, and preflight estimates use the same page
   margins as the PDF writer (`domain::publication::page_metrics`).
7. **Research workspace polish from the same browser audit.** Research dialogs use a scrollable
   body with a sticky footer and a visible `Ctrl/Cmd+Enter` hint; certainty badges read
   **Certainty: …**; note source jumps read **Show source: …**; `/` focuses the Research search
   field; the workspace header keeps the chapter title visible longer by hiding the project label
   and tool text until wider breakpoints, and the sidebar project title wraps to two lines.

## Alternatives

- Generate PDF through a headless browser or external binary (for example LaTeX, Pandoc, or
  Chromium): rejected; it adds a large toolchain, non-deterministic output, and platform risk.
- Embed a font file in the PDF: rejected for this slice; it adds font licensing and file-size
  questions. Built-in PDF fonts are disclosed in the UI, preflight, and warnings.
- Implement the full Publication Studio at once: rejected; front/back matter, TOC/blurb/synopsis
  generation, covers, images, print profiles, and printer-specific checks each need their own
  review rules and ADR.
- Allow export with conversion warnings hidden: rejected; warnings are shown in the export result
  and preflight report, and PDF character loss is reported explicitly.
- Store publication settings in the manifest: rejected; project schema 1 stays stable, and SQLite
  already holds per-project records with migrations, backups, and archive support.

## Consequences

- Schema 28 projects are readable by this build; older builds refuse them and schema 27 projects
  upgrade with a backup.
- Generated contracts (`PublicationSettings`, `SavePublicationSettingsInput`, `TrimSize`,
  `PublicationPreflight`, `PublicationPreflightCheck`), the typed bridge, browser mock, Rust,
  mock, RTL, Playwright, and axe tests include the new commands and dialog.
- PDF and EPUB remain local and deterministic: same project, settings, and committed revisions
  produce the same bytes. EPUB `dcterms:modified` follows the newest committed revision.
- Publication Studio remains incomplete. Front/back matter, generated TOC, glossary, summaries,
  logline, blurb, synopsis, cover composition, interior images, embedded fonts, print profiles,
  spine/bleed checks, board image/PDF export, and previous-export browser history stay deferred in
  [`deferred-work.md`](../planning/deferred-work.md).
- Phase 6.4 external providers remain gated under ADR 0007. Phase 8 slice 1 adds no provider,
  network request, model call, or automatic edit.

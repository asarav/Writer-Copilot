# Component Specification: Publication Export and Preflight

## Status

Phase 8.1 slice 1 is delivered with ADR 0045 and
[`phase-8.1-plan.md`](../planning/phase-8.1-plan.md). It covers one publication profile per
project, a read-only preflight report, and deterministic PDF and EPUB 3 export from committed
chapters. The broader publication-production items below remain planned.

## Responsibility

Transform the selected manuscript revision and approved publication assets into validated output
packages. Slice 1 transforms committed chapters only; drafts, front/back matter, covers, and
images are not included.

## Implemented surface

**Project desk → Overview → Publication studio**, or **Export → PDF/EPUB → Publication
studio…**, opens a dialog with:

- **Metadata and layout:** book title (defaults to the project name), author, language (for
  example `en` or `en-GB`), publisher, rights notice, trim size (`trade`, `a5`, `letter`, `a4`),
  body text (9–14 pt), and line spacing (120–180%).
- **Preflight:** read-only checks for committed chapters (the only blocking error when none
  exist), empty chapter text, uncommitted documents, unsaved recovery drafts, author metadata,
  publication metadata, page setup, formatting support, and estimated length in words and pages.
  Warnings do not block export. Formatting notes cover links/underline/strike-through/inline code
  kept as plain text, code blocks exported as plain text, unsupported blocks as plain text, and
  (for PDF) characters outside WinAnsi replaced with `?`.
- **Export actions:** sticky footer with **Export PDF** and **Export EPUB** (plus **Save
  settings** and **Close**) so the primary actions stay visible at 760 × 800 and 1600 × 900.
  Export saves the fields on screen first so the file matches the visible profile, then writes to
  `exports/` and shows the relative path, chapter/word counts, and warnings in an **Export
  ready** card at the top of the right column. Validation and preflight load errors show at the
  top of the same column; failed preflight loads offer **Try again**.
- **Header Export dialog:** PDF and EPUB formats show a **Publication setup** summary (title,
  author or **No author set**, trim, body text, line spacing), warn when no author is set, and
  offer **Publication studio…**, which closes Export and opens the studio in Project desk
  Overview. Switching format clears the previous export result.

## Output targets

- **PDF 1.4 (implemented):** deterministic local writer with title page, one page per chapter
  with book/chapter headings, wrapped paragraphs with bold/italic, headings, block quotes, bullet
  and numbered lists, scene breaks (`* * *`), code blocks as plain text, and page numbers. Uses
  built-in PDF Times fonts with WinAnsi encoding; no font embedding, images, timestamps, network,
  or model calls. Same inputs produce the same bytes.
- **EPUB 3 (implemented):** deterministic local ZIP with `mimetype` first (stored),
  `META-INF/container.xml`, `OEBPS/content.opf`, `nav.xhtml` (grouped by book), title page, one
  XHTML file per chapter, and reflowable CSS using saved text size and line spacing. Metadata:
  title, author, language, publisher, rights, `urn:coauthor:project:{projectId}` identifier, and
  `dcterms:modified` from the newest committed revision timestamp. No images, embedded fonts,
  scripts, or authoring timestamps.
- **Markdown, TXT, DOCX, `.coauthorarchive` (existing):** unchanged.
- **Print-specific packages and embedded fonts:** planned; printer specifications change, so
  never hardcode one provider's current requirements as universal. Show profile source and last
  verification date.

## Preflight checks

Slice 1 checks committed chapters, empty chapter text, uncommitted documents, unsaved recovery
drafts, author metadata, publication metadata, page setup, formatting support, and estimated
length. Planned checks from the full specification:

- missing chapters or unexpected order (beyond the current committed-chapter check)
- TOC mismatch
- missing front/back matter
- broken internal links
- unresolved placeholders
- image resolution/dimensions
- image rights/attribution status
- font availability/embedding (beyond disclosing built-in Times fonts)
- page size, margins, gutter, bleed
- cover dimensions and spine calculation
- EPUB navigation and semantic structure (basic nav/OPF exist; accessibility audit is planned)
- metadata completeness (beyond author warning)
- accessibility issues where detectable

## Print profiles

Profiles are configurable and versioned. Printer specifications change; never hardcode one
provider's current requirements as universal. Show profile source and last verification date.

## Export integrity

Exports read committed revisions in reading order and write atomically to the exports folder.
The existing `project.exported` audit event records path, format, document count, word count,
content hash, and source revision ids. Re-export from the same committed revisions, settings, and
exporter version is byte-for-byte reproducible. Export never modifies the manuscript or drafts.

## Acceptance criteria

Slice 1: the user can inspect a preflight report, resolve visible issues or export with explicit
warnings, save metadata/layout once for PDF and EPUB, and export without modifying the source
manuscript. Full specification: explicit warning waivers, front/back matter, TOC, covers, images,
print profiles, and stored export history remain planned.

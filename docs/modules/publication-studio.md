# Publication Studio Specification

## 1. Purpose

Help transform a completed or near-completed manuscript into a reviewed, designed, formatted, and exportable book. Publication capabilities should reuse the manuscript, narrative intelligence, visual assets, and authorial style data.

**Current status (Phase 8.2 slice 2, ADR 0047, ADR 0045):** delivered are one saved publication
profile per project (schema 29), author-entered dedication, acknowledgments, and about the author,
a generated table of contents from committed reading order with PDF page numbers and an EPUB
visible contents page, a read-only preflight report, deterministic local PDF and EPUB 3 export of
committed chapters, and **Publication studio** in Project desk Overview. The sections below
describe the full module vision; blurb/synopsis generation, other book matter, covers, images,
layout presets beyond trim/body size/line spacing, embedded fonts, print profiles, and
print-specific preflight remain planned in [`deferred-work.md`](../planning/deferred-work.md),
[`phase-8.1-plan.md`](../planning/phase-8.1-plan.md), and
[`phase-8.2-plan.md`](../planning/phase-8.2-plan.md).

## 2. Book matter generation

Support generation and editing of:

- table of contents
- chapter and part summaries
- short premise
- logline
- elevator pitch
- short and long descriptions
- spoiler-free back-cover blurb
- full synopsis including ending
- glossary
- dramatis personae
- timeline
- maps and appendices
- author biography
- dedication
- acknowledgments
- notes and other front/back matter

Each artifact must be editable and versioned. The author chooses audience, purpose, length, spoiler policy, tone, and format.

Generated claims must be checked against manuscript evidence. Do not invent events, character traits, or promises.

**Delivered in slice 2:** dedication, acknowledgments, and about the author are bounded,
author-edited text stored in the publication profile. The table of contents is generated from
the committed reading order, includes book groups and included matter, and is not stored as a
separate artifact. Blurbs, synopses, summaries, loglines, glossaries, and local drafting remain
planned for slice 8.3 and later.

## 3. Cover and illustration production

Support:

- front cover
- back cover
- spine
- full wraparound cover
- series-consistent cover concepts
- chapter-opening artwork
- interior illustrations
- maps and regional maps
- diagrams, family trees, and supplementary visual material

Separate artwork generation from typography and final composition. Image models may render text unreliably; use a proper layout/composition layer for title, author name, imprint, and other text.

Track rights, provenance, resolution, color mode, dimensions, bleed, and publication status.

## 4. Layout and typesetting

Support configurable:

- trim size
- margins and gutter
- typography
- font size and line spacing
- paragraph indentation
- chapter headings
- running headers
- page numbers
- scene separators
- drop caps
- image placement and captions
- front/back matter ordering

Provide presets as starting points, not locked templates.

## 5. Print production

Eventually support:

- page dimensions
- bleed
- gutter
- embedded fonts
- image resolution checks
- page count
- spine-width estimate based on printer/profile
- cover wrap dimensions
- blank-page handling
- PDF export
- print preflight report

Printer requirements vary. Use configurable production profiles and validate against current provider specifications.

## 6. Digital production

Support EPUB 3 with:

- navigation and TOC
- semantic chapter structure
- metadata
- embedded images
- reflowable layout where appropriate
- accessibility-conscious structure
- validation and error reporting

Also support PDF and DOCX output.

## 7. Publication QA

Check:

- manuscript completeness and order
- TOC accuracy
- front/back matter
- glossary consistency
- page numbering
- image dimensions/resolution
- font embedding
- cover dimensions
- metadata
- broken links and references
- EPUB validation
- print preflight

A checklist is not a substitute for a human proofread or printer proof.

## 8. Export and portability

Export source documents and publication outputs. Preserve project source and editable layout settings. Do not require direct integration with a retailer or print service in early releases.

## 9. Acceptance criteria

- Generated book matter is editable and evidence-grounded (delivered for dedication,
  acknowledgments, and about the author; evidence-grounded drafting for blurbs/synopses is
  planned).
- The generated table of contents matches committed reading order and PDF page numbers (delivered).
- Spoiler-free and full synopses are distinct (planned).
- Cover text is composed separately from generated artwork.
- Assets retain licensing and provenance.
- Export reports unsupported or invalid content.
- Print profiles are configurable and versioned.

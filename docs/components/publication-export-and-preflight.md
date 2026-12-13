# Component Specification: Publication Export and Preflight

## Responsibility

Transform the selected manuscript revision and approved publication assets into validated output packages.

## Inputs

- selected book and revision
- front/back matter
- TOC configuration
- glossary and supplementary matter
- layout preset or custom layout
- approved artwork
- output target/profile
- metadata

## Output targets

DOCX, PDF, EPUB 3, and later printer-specific packages. Each exporter has explicit feature support and conversion warnings.

## Preflight checks

- missing chapters or unexpected order
- TOC mismatch
- missing front/back matter
- broken internal links
- unresolved placeholders
- image resolution/dimensions
- image rights/attribution status
- font availability/embedding
- page size, margins, gutter, bleed
- cover dimensions and spine calculation
- EPUB navigation and semantic structure
- metadata completeness
- accessibility issues where detectable

## Print profiles

Profiles are configurable and versioned. Printer specifications change; never hardcode one provider's current requirements as universal. Show profile source and last verification date.

## Export integrity

Record source revision, layout settings, exporter version, asset versions, and warnings. Re-export should be reproducible where toolchain versions permit.

## Acceptance criteria

The user can inspect a preflight report, resolve or explicitly waive warnings, and export without modifying the source manuscript.

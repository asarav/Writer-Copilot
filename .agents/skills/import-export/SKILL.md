---
name: import-export
description: Plan and implement manuscript import/export with original-source preservation, round-trip checks, and explicit conversion reporting. M3 work.
---

# Import/export (M3)

This skill is a contract for the next milestone. Do not start M3 implementation while M0–M2 is
still being stabilized without updating the roadmap and worklog.

## Non-negotiable preservation rules

- Keep the original imported file or a lossless source copy under `imports/`; conversions are
  derived artifacts.
- Record source format, file hash, import time, converter version, and warnings in metadata.
- Never silently drop content. Unsupported constructs become explicit warnings and, where
  possible, preserved plain text or a typed placeholder.
- Export is deterministic for the same project state and settings. Report exactly what was
  included and what was omitted.
- Do not upload manuscript text to a converter service. Local conversion only unless the user
  explicitly opts into a transfer.

## Import pipeline

1. Detect format and inspect the source without mutating the project.
2. Copy the source into `imports/<import-id>/`.
3. Parse into an intermediate structure with stable node IDs and source locations.
4. Validate against the ProseMirror schema; reject or quarantine malformed structures with an
   actionable report.
5. Create the book/document tree and an initial revision through the normal application service.
6. Record warnings, counts, and provenance. Never write revision files from the importer directly.

## Export pipeline

1. Build a read-only export plan from committed revisions and metadata.
2. Render to a staging directory.
3. Verify counts, headings, scene breaks, and asset references.
4. Atomically move the finished file into `exports/` and record provenance.
5. Offer a preflight report for unsupported typography, missing assets, and blank pages.

## Round-trip tests

- Import → export → import preserves paragraph order, emphasis, headings, scene breaks, and word
  counts within a declared tolerance.
- Unsupported constructs produce warnings, not silence.
- Failure leaves the original source and project untouched.
- Large documents do not block the editor; conversion runs off the UI thread.

## Before starting

Read `docs/components/publication-export-and-preflight.md`,
`docs/architecture/data-model.md`, and the roadmap. Write an ADR for the converter stack, licence,
and preservation strategy. Update requirements traceability and the worklog.

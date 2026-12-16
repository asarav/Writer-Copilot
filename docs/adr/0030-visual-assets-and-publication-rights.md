# ADR 0030: Local Visual Asset Library and Separate Publication Rights

- **Status:** accepted
- **Date:** 2026-12-16
- **Requirements:** VZ-001, VZ-002, PR-004, PR-005
- **Specification:** [Visual asset lifecycle](../components/visual-asset-lifecycle.md)
- **Plan:** [Phase 5.1](../planning/phase-5.1-plan.md)

## Pressure

Writer Copilot needs a visual library before it can support visual canon boards, mood boards,
maps, or publication illustrations. The foundation must let an author bring local images into a
project, record where each image came from, link it to story entities, and decide whether it is
approved as visual canon. At the same time, the app must not conflate creative approval with the
legal right to publish an image, must not fetch or generate images without consent, and must keep
projects portable and local-first.

The master specification calls for an ADR for visual asset metadata and project-directory storage
(previously noted as open ADR 0008). The implementation also needs to choose accepted image
formats, atomic copy behavior, and the boundary between SQLite metadata and on-disk binaries.

## Decision

1. **Schema version 19 stores metadata and links in SQLite; binaries stay on disk.**
   - `visual_assets` stores title, type, origin, lifecycle, publication status/note/review time,
     description, alt text, project-relative file path, original file name, SHA-256 hash, MIME
     type, byte size, source URL, creator, attribution, license, restrictions, future-origin
     provider/model/prompt/generation fields, and timestamps.
   - `visual_asset_entities` links assets to same-project entities with a composite unique pair,
     cascading asset cleanup, restrictive entity deletion, and a project/entity index.
   - Large image binaries are never stored in SQLite.

2. **Local imports accept PNG, JPEG, and WebP only.** Format is determined by magic bytes, not
   file extension. SVG and other active or unsupported formats are rejected. The size cap is
   12 MiB. Files are copied atomically to
   `assets/images/<asset-id>/<asset-id>.<ext>` with a SHA-256 content hash and basename-only
   original file name. A failed database insert removes the copied directory; a failed file write
   creates no row. Absolute source paths are never stored or exposed.

3. **Lifecycle approval and publication rights are independent.**
   - Lifecycle: `reference`, `exploratory`, `candidate`, `approved`, `production_ready`,
     `published`, `superseded`. `approved` and later are visual canon approval; `superseded` is
     available only from an approved-or-later state and is terminal.
   - Publication: `unreviewed`, `approved`, `not_approved`, with an optional note and review time.
   - Marking `published` requires both approved-or-later lifecycle and `approved` publication
     rights. Changing publication away from approved while published is rejected until the
     lifecycle moves out of Published.
   - Editing provenance (`source_url`, `creator`, `attribution`, `license`, `restrictions`)
     resets publication status to `unreviewed` and clears the note and review time. Provenance
     edits on a published asset are rejected until the lifecycle moves out of Published.

4. **Entity links accept only active same-project entities on write.** Reads resolve archived
   targets with their kind and an explicit archived label. Edits replace links atomically and
   reject duplicates. No automatic linking or extraction exists.

5. **Six typed commands own all access.** `list_visual_assets`, `import_visual_asset`,
   `update_visual_asset`, `set_visual_asset_lifecycle`, `review_visual_asset_publication`, and
   `get_visual_asset_content`. Content reads are read-only, verify project ownership, accept only
   a safe relative path under `assets/images/`, and return base64 bytes with the stored MIME type.
   A missing file returns a clear error without breaking the gallery list.

6. **Every write is transactional, project-isolated, and audited.** Writes emit
   `visual_asset.imported`, `visual_asset.updated`, `visual_asset.lifecycle_changed`, or
   `visual_asset.publication_reviewed` and leave manuscript text and unrelated records unchanged.
   Lists use stable order (`title` case-insensitive, creation time, id).

7. **The UI is an author-curated gallery, not an automation surface.** Add the **Visuals** Project
   tab after **Themes & tone** with separate **Canon:** and **Rights:** badges and separate
   sections in the detail dialog. Import, edit, detail, and supersede confirmation dialogs use
   plain wording, keyboard save, inline errors, and focus return. The browser mock mirrors the
   Rust rules, budget, and seed data and migrates stored state from schema 18 to 19.

## Alternatives rejected

- **Store image blobs in SQLite.** Rejected because binaries would bloat the database, conflict
  with the project-directory asset design, and complicate backups and future project export.
- **Accept SVG or arbitrary image formats.** Rejected because SVG can carry active script or
  external references, and unknown formats complicate magic-byte validation and later rendering.
  PNG, JPEG, and WebP cover the reference and production needs of this slice.
- **One combined review status for canon and publication.** Rejected because creative approval
  does not establish publication rights; a single badge could cause an author to publish an image
  whose license or attribution is unresolved.
- **Automatic approval or automatic canon selection.** Rejected by VZ-002 and PR-002; every canon
  and publication decision remains an explicit author action.
- **Store remote provider URLs and fetch on display.** Rejected for this slice by the local-first
  boundary, PR-004 consent requirements, and the absence of a license-reviewed provider contract.
  Remote retrieval stays deferred to 5.5.
- **Store graph, board, or map layouts with the asset model.** Rejected because visual assets are
  an input to later derived or curated views (5.2–5.4); each later slice needs its own ADR and
  schema decision.

## Consequences

- Schema migration 19 needs pre-migration backup, v18→v19 upgrade tests, and constraint coverage.
  All existing schema-version assertions move to 19; the manifest schema version remains 1.
- Project export/archive (WS-007) must include the assets directory and reconcile missing files;
  content commands must never expose arbitrary paths.
- Missing files are a recoverable state: metadata, links, lifecycle, and rights stay readable while
  cards and detail show an explicit missing-file warning.
- The gallery cannot edit or replace image bytes yet; replacing an image requires a new asset or
  a later ADR. Deletion, boards, graphs, maps, retrieval, and generation are not delivered here.
- Visual canon badges and publication-rights badges must stay visibly distinct in every later
  board, map, or export surface.
- VZ-001 and VZ-002 are implemented. VZ-003 remains planned for slices 5.2 and 5.4. VZ-004 and
  VZ-005 remain deferred behind provider/license review and a consent-gated provider ADR.
- Tests must keep Rust/mock parity on validation messages, lifecycle transitions, provenance
  reset, archived labels, missing files, and ordering, plus RTL, Playwright, and axe coverage at
  1440×1000, 1280×800, and 760×900.

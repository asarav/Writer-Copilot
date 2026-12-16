# Component Specification: Visual Asset Lifecycle

Status: Phase 5.1 implemented (schema 19, ADR 0030); Phase 5.3 visual boards implemented (schema
20, ADR 0032). VZ-001 and VZ-002 are delivered; boards are delivered in
[visual-boards.md](visual-boards.md); maps, retrieved images, and image generation remain later
slices of Phase 5.

## Responsibility

Manage local visual assets and their provenance across creative and publication workflows. An
imported image stays in the project folder, carries structured provenance, links to story
entities, and keeps creative approval (visual canon) separate from publication-rights approval.

## Asset types

Character, location, environment, scene, event, object, map, diagram, mood board, storyboard,
cover, interior illustration, promotional artwork, and other.

## Required metadata

Asset and project IDs, title, type, origin, lifecycle status, publication status with note and
review time, description, alt text, project-relative file path, original file name, SHA-256
content hash, MIME type, byte size, source URL, creator, attribution, license, restrictions,
future-origin provider/model/prompt/generation settings, created/updated timestamps, and linked
entities. Archived linked entities stay readable with their kind and an explicit archived label.

## Lifecycle and publication rights

Lifecycle statuses: **Reference → Exploratory → Candidate → Approved → Production-ready →
Published**, with **Superseded**. Approved, Production ready, and Published are the
canon-approved states. Superseded is available only from an approved-or-later state and is
terminal: superseded assets stay in the gallery as read-only history and cannot be edited,
reviewed, linked, or restored.

Lifecycle movement rules:

- Reference, Exploratory, Candidate, and Approved can be set from any non-superseded status,
  including explicit approval as canon from Reference.
- Production ready requires Approved, Production ready, or Published.
- Published requires Approved or Production ready **and** publication status Approved.
- Superseded requires Approved, Production ready, or Published.

Publication statuses: **Unreviewed**, **Approved** (cleared for publication), **Not approved**.
The author records an optional bounded note and review time. Marking an asset published requires
Approved publication rights; changing publication away from Approved while Published is rejected
until the lifecycle moves out of Published.

Editing provenance fields (`source_url`, `creator`, `attribution`, `license`, `restrictions`)
resets publication status to Unreviewed and clears the note and review time. Editing provenance
on a Published asset is rejected until the lifecycle moves out of Published. Non-provenance
metadata and entity-link edits preserve publication review. Every status change requires explicit
author action and is audited.

## Storage and import safety

- Binaries live under `assets/images/<asset-id>/<asset-id>.<ext>`; metadata and entity links live
  in SQLite schema 19 (`visual_assets`, `visual_asset_entities`). Large image binaries are never
  stored in relational tables.
- Local imports accept only PNG, JPEG, and WebP by magic bytes, never by file extension. SVG, GIF,
  other active formats, empty files, unknown formats, and files over 12 MiB are rejected.
- Imports compute SHA-256, store only the basename as the original file name, and copy atomically
  through a synced sibling temp file. A failed database write removes the copied asset directory;
  a failed file write creates no row. Absolute source paths are never stored or exposed.
- Content reads are read-only, verify same-project ownership and a safe relative path under
  `assets/images/`, return base64 bytes with MIME type, and return a clear missing-file error. They
  never accept arbitrary paths or remote URLs. A missing file does not break listing or metadata.
- The mock browser backend mirrors these rules, migrates internal database schema 18 to 19 on
  load, and seeds deterministic local sample assets.

## Commands and contracts

`list_visual_assets`, `import_visual_asset`, `update_visual_asset`, `set_visual_asset_lifecycle`,
`review_visual_asset_publication`, and `get_visual_asset_content`. Writes are transactional,
project-isolated, audited, and never change manuscript text or unrelated records. Lists use stable
order by case-insensitive title, creation time, and id.

## Rights

Creative reference status does not imply publication rights. Keep provenance and rights records
complete: source URL, creator, attribution, license, and restrictions. Publication review is
independent and shows its own badge and section in the UI so canon approval cannot be mistaken
for clearance to publish. No external request, retrieval, generation, or automatic approval is
part of Phase 5.1. Retrieved images (VZ-004) and generation providers (VZ-005) stay deferred.

## UI

The **Visuals** Project tab after **Themes & tone** provides:

- text search across title, description, provenance, and linked entity names; type,
  publication-rights, and canon-status filters with independent counts, **All** options, result
  summary, reset action, empty project state, and no-match state;
- gallery cards with framed local thumbnails, title, type, separate **Canon:** and **Rights:**
  badges, linked entity chips (including archived labels), missing-file warning, read-only
  superseded state, and a visible preview content error with **Retry preview** when the file
  exists but its content request fails;
- a detail dialog with larger preview, full metadata/provenance, separate **Story canon** and
  **Publication rights** sections, explicit lifecycle and rights actions, standalone **Save
  note** enabled only when the note changed with saved feedback, supersede confirmation, and
  read-only locks;
- import and edit dialogs with desktop PNG/JPEG/WebP picker or browser file/sample chooser,
  metadata, visible required Title hint and `aria-required`, provenance, active-entity picker
  with filter, `Ctrl/Cmd+Enter` save, first-field focus, inline `role="alert"` errors, Escape
  close, and focus return;
- accessible image alternatives using alt text with the title as fallback, 10 px minimum text,
  viewport-fit internal scrolling, and no horizontal overflow at 1440×1000, 1280×800, and
  760×900.

## Acceptance criteria

- An asset can be traced to its origin through stored provenance and a verified content hash, and
  linked to multiple active story entities; archived links stay labelled on read.
- Creative approval (visual canon) and publication rights can be approved independently, and
  Published requires publication clearance.
- Superseded assets are terminal and read-only; missing files degrade cleanly without losing
  metadata.
- No import, edit, review, or content read changes the manuscript or unrelated records, and no
  external request occurs.
- Rust, mock parity, RTL, Playwright, and axe checks cover the lifecycle, storage safety,
  provenance reset, entity links, missing files, and gallery/dialog states.

## Deferred

- Image replacement, deletion, and project archive reconciliation (WS-007).
- Visual canon boards and mood boards are delivered in Phase 5.3; see
  [visual-boards.md](visual-boards.md). Freeform board coordinates and board image/PDF export
  remain deferred.
- Structured-data maps (Phase 5.4), where VZ-003 continues after the Phase 5.2 derived story
  graph and timeline delivered in [ADR 0031](../adr/0031-derived-story-graph-and-timeline.md);
  remains planned.
- Retrieved image providers and generation with consent (Phase 5.5; VZ-004 and VZ-005 deferred).

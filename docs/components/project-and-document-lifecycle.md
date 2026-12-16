# Component Specification: Project and Document Lifecycle

## Responsibility

Own creation, opening, closing, duplication, archiving, relocation, and recovery of local writing projects and their documents.

## Inputs and outputs

Inputs: user commands, filesystem events, project metadata, import requests.
Outputs: project records, document records, lifecycle events, recovery status, exportable project archives.

## Functional requirements

- Create a project in a user-selected location.
- Generate stable project and document IDs.
- Initialize database, document directories, asset directories, and project metadata transactionally.
- Open only projects with a recognized schema; offer migration when required.
- Detect missing or inaccessible project files and explain the impact.
- Support close, rename, duplicate, archive, and relocation.
- Archiving a document hides it and its scenes without deleting revision files. Restoring
  re-adds it at the end of its sibling group. Sibling order is explicit and persists across opens.
  Implemented in M2.1 (ADR 0012). Project rename, duplicate, app-level archive/restore, relocation,
  and chapter split are delivered by ADR 0037.
- Detect duplicate IDs and malformed metadata.
- Provide project health diagnostics.
- Maintain a project manifest with schema version and required asset references.
- Never treat a display name or file name as a stable identifier.

## Project portability

A project archive must include the database, manuscript documents, required assets, and project metadata. It must not include provider secrets, temporary caches, or rebuildable model weights by default. Include a manifest and integrity checksums.

## Document archival and ordering (implemented)

- `documents.status` is `active` or `archived`; `archived_at` records the time. No product path
  hard-deletes a document.
- Archiving a chapter archives its child scenes. Restoring a scene requires an active parent.
- Reordering swaps adjacent active siblings and renumbers them in one transaction. The UI exposes
  keyboard-accessible up/down actions, not drag-only interaction.
- Archived documents are excluded from workspace counts, search, and export.
- See ADR 0012 and migration `0002_archive_and_imports.sql`.

## Project lifecycle and chapter split (implemented)

- Rename updates only the manifest name, recent record, and an audit event. Folder names are not
  identities and do not change.
- Duplicate copies a closed project to a new destination with a new project ID, preserves record
  IDs, history, and links, excludes locks, recovery drafts, exports, and backups, and refuses an
  existing or non-empty destination.
- App-level archive/restore keeps project files in place and moves the project between active
  recents and the archived list.
- Relocation uses an atomic folder rename on the same volume or a staged copy with verification,
  a recovery marker, and rollback; it refuses existing destinations and updates recent paths.
- Chapter split commits pending edits first, splits at a top-level block boundary, appends a new
  revision with the prefix blocks to the source chapter, creates the suffix chapter's first
  revision after it, preserves block IDs and old revisions, rejects an empty side, and audits
  both documents. ADR 0037.

## Failure cases

- disk full
- permission denied
- database locked or corrupt
- missing asset
- interrupted relocation
- unsupported schema version
- duplicate project folder
- interrupted archive creation

Operations that span filesystem and database state need staged writes, transaction boundaries, and recovery markers.

## Acceptance criteria

- A project can be created and reopened offline.
- Relocation preserves IDs and links.
- Interrupted operations can be detected and recovered.
- Export/import round-trip preserves documents, narrative records, and assets.

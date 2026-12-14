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
  Implemented in M2.1; project rename, duplicate, archive, and relocation remain deferred.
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

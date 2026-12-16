# ADR 0037: Project lifecycle operations and chapter split

- **Status:** accepted
- **Date:** 2026-12-16
- **Requirements:** WS-001, WS-005, project lifecycle
- **Related:** ADR 0005, ADR 0012, ADR 0034

## Context

Projects can be created, opened, closed, and removed from recents. Rename, duplicate, archive,
and relocation are deferred, and imports still create one chapter per file. These operations touch
files, SQLite, and recent-project state, so they need explicit recovery and non-destructive rules.

## Decision

- **Rename:** update only the manifest name, recent record, and an audit event. Folder names are
  not identities and do not change.
- **Duplicate:** copy the project into a new destination with a new project ID. Preserve internal
  record IDs, history, and links. Exclude locks, recovery drafts, exports, and backups. Refuse an
  existing or non-empty destination and an open project.
- **Archive:** hide a project from active recents by storing it in the app-level global store's
  archived list. Files stay in place and are untouched. Restoring returns it to recents.
- **Relocation:** require the project to be closed or briefly release the session lock. Use an
  atomic folder rename on the same volume; otherwise copy to a sibling staging folder, verify
  the manifest and database, then swap. Write a recovery marker during the move, roll back on
  failure, update recent paths, and refuse existing destinations.
- **Chapter split:** split at a top-level ProseMirror block boundary. Commit pending edits first.
  Create a new chapter after the source document, append a new revision to the source with the
  prefix blocks, and commit the suffix blocks as the new chapter's first revision. Old revisions
  stay immutable, block IDs are preserved, and an empty side is rejected. Audit both documents.
- No schema change. Commands return updated summaries/documents; contracts, API, mock parity,
  and accessible UI follow.

## Consequences

- Tests cover rename metadata, duplicate new ID with preserved links, archive/restore, relocation
  collision and failure recovery, and chapter split history and evidence safety.
- Freeform board layout and native Windows smoke/performance CI remain deferred.

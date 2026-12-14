# ADR 0012: Document archival and sibling ordering

- **Date:** 2026-12-13
- **Status:** accepted
- **Requirements:** WS-001, WS-004, PR-005
- **Related:** ADR 0003, ADR 0005, ADR 0009

## Context

The M0–M2 foundation could create and rename books and documents but could not remove a
document from the workspace or change chapter order. Importing a manuscript makes both gaps
urgent: an import can create many chapters, and a writer needs to set one aside or move it
without destroying history.

Revisions are immutable files and are the authoritative manuscript record. A hard delete that
removed the row or the files would break provenance, snapshots, and any future evidence links.
Ordering was already represented by `documents.position`, but nothing updated it after creation.

## Decision

Archive, never hard delete, from the product interface.

- `documents.status` moves from `active` to `archived`; `documents.archived_at` records when.
- Archiving a chapter also archives its scenes. Restoring brings back only the requested
  document; archived scenes are restored individually.
- Revision files stay on disk. Snapshots and revision rows are retained.
- The workspace query returns active documents and a separate archived list with the book title.
- Search removes archived document rows from the derived index and re-indexes on restore.
- Reordering swaps a document with its previous or next active sibling, then renumbers all
  siblings from zero in one transaction. Reordering is exposed as `up`/`down`, not an arbitrary
  fractional position.
- Migration `0002_archive_and_imports.sql` adds `archived_at` and a status/position index. The
  SQLite `user_version` moves to 2 and is upgraded automatically after the existing pre-migration
  backup. The project manifest format version stays 1; it describes the project file format, not
  the database schema.

## Alternatives considered

- **Hard delete with cascade.** Simple, but it destroys revision files or leaves orphaned
  history, and it contradicts append-only provenance.
- **Separate tombstone table.** More flexible for audit queries, but duplicates state that the
  existing `status` column already models. A dedicated table can come later if archiving grows
  richer metadata.
- **Arbitrary fractional positions or drag-and-drop ranks.** Better for large moves, but it
  adds ranking and conflict rules before the tree supports scene-level operations. Swapping
  siblings is predictable and keyboard-accessible.

## Consequences

- There is no destructive document deletion in the UI. That is deliberate; a future permanent
  deletion needs a separate recovery and retention decision.
- Archiving a scene from a chapter keeps the chapter active. Restoring a scene under an archived
  chapter is rejected with an actionable message.
- Existing projects upgrade their database automatically. A backup is written before migration.
- Tests must cover upgrade, recursive archival, restore, search removal, and reorder persistence.

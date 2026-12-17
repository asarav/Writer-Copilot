# ADR 0034: Project archive export, import, and asset reconciliation

- **Status:** accepted
- **Date:** 2026-12-16
- **Requirements:** WS-007, PR-007, project lifecycle portability
- **Related:** ADR 0003, ADR 0004, ADR 0010, ADR 0030

## Context

Manuscript export writes reading text only. Authors need a portable snapshot of the whole
project: manifest, SQLite state, revision files, preserved import originals, and visual assets.
An archive must work offline, detect corruption, avoid path attacks, and never overwrite a
project. Restoring older schemas must still use the normal backup and migration path.

## Decision

- **Format:** `.coauthorarchive` is a ZIP container. Root entries are `archive.json`, `project.json`,
  `database.sqlite`, and referenced `documents/`, `imports/`, and `assets/` files. Legacy
  `.wcparchive` files remain accepted on inspect/import.
- **Integrity:** `archive.json` records format `coauthor-archive`, archive version 1,
  export time, app version, project identity, database schema version, and one entry per file
  with SHA-256 hash and byte size.
- **Contents:** the archive copies the manifest, a SQLite `VACUUM INTO` backup, and every file
  referenced by `revisions.storage_path`, `imports.source_path`, and `visual_assets.file_path`.
  Boards, maps, and all narrative records live in SQLite. Locks, recovery drafts, backups,
  exports, and caches are excluded.
- **Export rules:** collect referenced paths first, verify every file exists, then fail with a
  complete missing-file list. Never silently omit a missing file.
- **Import rules:** reject absolute paths, `..` traversal, symlinks, duplicate ZIP entries,
  unsupported archive versions, and archives over the size or entry limits. Validate checksums
  before extraction. Write into a sibling staging folder; run existing database migrations only
  there, with a pre-migration backup. Refuse an existing or non-empty destination. Refuse while
  another project is open or the destination holds a lock. Rename into place only after
  validation. Missing revision or import files block import. Missing visual asset files are
  reported as warnings and remain detectable by project health.
- **Identity:** import restores a copy with the same project identity. Duplicate is a separate
  lifecycle operation (ADR 0037). Legacy `writer-copilot-archive` manifests and
  `writer-copilot-project` project manifests are accepted for compatibility.
- **DOCX export:** reuse the existing ZIP and quick-xml stack to write a minimal deterministic
  Word document from committed revisions in reading order. Preserve headings, paragraphs,
  emphasis, lists, block quotes, and code blocks; report unsupported nodes as warnings. PDF and
  EPUB stay deferred to Publication Studio.

## Consequences

- No schema change.
- Archive export is consistent because revisions and assets are immutable once referenced.
- Import never mutates the source archive or an existing project.
- Project health reports missing visual asset files by relative path.
- Tests cover round-trip, corrupt hashes, traversal, symlinks, duplicate entries, missing files,
  destination collision, lock handling, schema upgrade, and unchanged source records.

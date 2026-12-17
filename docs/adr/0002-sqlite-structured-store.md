# ADR 0002: SQLite for structured project state

- Status: accepted
- Date: 2026-12-13
- Requirements: project lifecycle, document tree, revisions, snapshots, health diagnostics

## Context

A project needs durable structured metadata: books, documents, positions, word counts, revision
indexes, snapshots, health state, and future narrative entities. It also needs transactional
updates, migrations, and fast queries without a server. Manuscript text itself is large,
append-only, and should remain readable outside the application.

## Decision

Use SQLite as the authoritative structured store and keep manuscript revision bodies in
project-managed files.

- `rusqlite` 0.43 with the bundled SQLite build, WAL journaling, foreign keys enabled.
- `rusqlite_migration` 2.9 with append-only SQL migrations under
  `crates/coauthor-core/migrations/`.
- A single write connection pattern through `r2d2`/`r2d2_sqlite`; reads may use the pool.
- SQLite stores project metadata, books, documents, revision indexes, snapshots, and recoverable
  status. Revision JSON files are authoritative for manuscript content.
- A pre-migration backup is written before applying a schema upgrade. Unknown/newer schemas are
  rejected with an actionable error rather than opened optimistically.
- Derived indexes and caches must be rebuildable from authoritative files and metadata.

## Alternatives considered

- **JSON files only.** Simple and transparent, but weak for cross-document queries, ordering,
  migrations, and transactional metadata.
- **Embedded key-value store (sled, redb).** Fast, but requires rebuilding query and migration
  infrastructure that SQLite already provides.
- **Server database.** Violates offline-first and local ownership; adds operational burden.
- **Store revision bodies as SQLite blobs.** Easier transactions, but makes history opaque,
  harder to inspect, back up, diff, or recover without the app.

## Consequences

- Two storage mechanisms must stay consistent: SQLite metadata and revision files. The ordering
  is explicit: write the authoritative file atomically, then update indexes; recovery can rebuild
  indexes.
- Migrations are a compatibility surface. They are append-only and require backup/recovery tests.
- Users can inspect revision files without SQLite, which supports trust and long-term portability.
- Future search can use SQLite FTS5 without introducing a second service.

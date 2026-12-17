---
name: sqlite-schema
description: Change the project SQLite schema, migrations, indexes, or queries while preserving forward compatibility and recovery behavior.
---

# SQLite schema

Use for migrations, tables, indexes, foreign keys, query changes, and database health work.

## Rules

- SQLite is the structured metadata store, not the authoritative manuscript text store.
  Revisions remain immutable JSON files.
- Migrations are append-only. Add `crates/coauthor-core/migrations/000N_*.sql`; never edit a shipped
  migration or change `CURRENT_SCHEMA_VERSION` without a migration and compatibility plan.
- Enable WAL and foreign keys on every connection. Use a single write connection pattern via the
  pool configured in `infrastructure/database.rs`.
- Use parameterized queries. Multi-row state changes belong in a transaction.
- Index for observed queries, not speculation. Record why an index exists in the migration.
- Derived indexes must be rebuildable from authoritative files and metadata.

## Steps

1. Read `docs/architecture/data-model.md` and the affected component spec.
2. Add the migration, bump the schema version, and update the health/schema checks.
3. Add an idempotent backfill or a clear "unsupported until migration" error. Do not guess.
4. Update queries and DTOs.
5. Test on a fresh database and on a database created by the previous schema.
6. Verify pre-migration backup behavior and the case where the app is interrupted mid-upgrade.

## High-risk checks

- foreign key cascades do not delete authoritative history;
- revision numbers remain monotonically increasing per document;
- stale base revision commits fail with `revision_conflict`;
- corrupted draft files are quarantined rather than crashing the project;
- a project from a newer schema is rejected with an actionable error.

## Verify

```sh
cargo test -p coauthor-core
cargo clippy -p coauthor-core --all-targets -- -D warnings
```

Add an `insta` snapshot for schema-facing structured output when the shape changes.

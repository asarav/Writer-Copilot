# coauthor-core — agent guidance

Read the root [`AGENTS.md`](../../AGENTS.md) first. This crate is the domain and persistence core
and must not depend on Tauri.

## Layout

- `src/domain/` — IDs, errors, project manifest, manuscript validation, word counting, hashes.
- `src/application/` — use cases: project lifecycle, manuscript, drafts, revisions, snapshots.
- `src/infrastructure/` — SQLite pool/migrations, atomic filesystem writes, revision store.
- `src/dto/` — serde + ts-rs contracts crossing the IPC boundary.
- `migrations/` — append-only SQL migrations. Never edit a shipped migration.

## Rules

- Validate renderer input in the application service, not only in the Tauri adapter.
- Keep revisions immutable. Restores append a new revision; snapshots reference revisions.
- Use `ProjectService::with_session` for use cases that need the open project. The Tauri layer
  runs calls on `spawn_blocking`; do not hold a session across an await.
- Use parameterized queries and transactions for multi-row writes.
- File paths derived from IDs must pass the traversal guards in `revision_store.rs`.
- New DTOs need `#[derive(TS)]`, camelCase serde, and the export path
  `../../../packages/contracts/src/generated/`.
- Counts exposed to TypeScript are `u32`, not `usize`, to avoid `bigint`.

## Tests

Run `cargo test -p coauthor-core`. Use `tempfile`/`assert_fs` and real SQLite files; do not mock the
database. Add regression tests for stale revisions, malformed editor JSON, drafts, snapshots, and
path traversal. `cargo clippy -p coauthor-core --all-targets -- -D warnings` must pass.

After changing DTOs run `pnpm contracts:generate` from the repository root, then update the typed
bridge and mock in `apps/desktop/src/lib`.

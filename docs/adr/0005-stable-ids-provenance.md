# ADR 0005: Stable IDs, provenance, and rebuildable derived data

- Status: accepted
- Date: 2026-12-13
- Requirements: identity, revisions, provenance, diagnostics, future narrative graph

## Context

Documents, revisions, snapshots, and future narrative entities need identity that survives
renames, moves, restores, exports, and index rebuilds. Display names and file paths are not
stable. Users need to know where a piece of text came from and whether restoring an old state
can destroy newer work.

## Decision

- Generate UUIDv7 identifiers for projects, books, documents, revisions, and snapshots. UUIDv7
  keeps creation order visible while remaining globally unique.
- Hash content with SHA-256. A revision envelope stores the hash of the exact persisted JSON.
- Revision numbers are monotonic per document and are assigned by the core, never by the
  renderer.
- History is append-only. Restores append a new revision that references the restored snapshot.
  Snapshots reference an existing revision; they do not duplicate manuscript text.
- Every consequential derived record carries enough source references to explain its origin.
  Future AI or research artifacts must carry provider/model/time/consent provenance.
- Derived indexes, caches, word-count aggregates, and search tables are rebuildable from
  authoritative files and metadata. If a derived store is lost, no manuscript text is lost.

## Alternatives considered

- **Auto-increment integers.** Compact, but fragile across merges, imports, and future sync.
- **Content hash as identity.** Detects duplicates, but changes whenever text changes; not a
  stable entity ID.
- **Mutable file path as identity.** Breaks on rename/relocation and is unsafe on case-insensitive
  filesystems.
- **Copy-on-restore snapshots.** Simple to display, but duplicates large text and blurs history.

## Consequences

- IDs are opaque in the UI; never parse or display them as meaning.
- Deduplication and integrity checks can compare hashes without trusting paths.
- Rebuild tooling is required and must be tested; a stale index must never be treated as
  authoritative.
- Future graph features can reference stable IDs without rewriting manuscript files.

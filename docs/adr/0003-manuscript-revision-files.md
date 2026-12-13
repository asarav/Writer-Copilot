# ADR 0003: Structured manuscript and immutable revision files

- Status: accepted
- Date: 2026-12-13
- Requirements: writing core, autosave, recovery, revision history, snapshots, restore

## Context

The editor needs a structured document model for headings, emphasis, lists, quotes, and scene
breaks, while the product promises durable history and readable files. Autosave must protect
work without creating a revision on every keystroke. Restoring an older state must not erase the
history that led to the current state.

## Decision

Use ProseMirror JSON (schema v1) as the manuscript document format, persisted as immutable
revision files with a separate recovery-draft channel.

- Revision path: `documents/<document-id>/revisions/<revision-number padded to 6>-<revision-id>.json`.
- Each revision envelope records the document ID, revision ID, revision number, base revision,
  reason, content hash (SHA-256), word count, and timestamp.
- A revision file is written atomically and never modified. Restoring a snapshot appends a new
  revision with reason `restore`.
- Autosave writes a recovery draft under `documents/.recovery/`, not a revision. Drafts are
  validated, written atomically, and quarantined if corrupted.
- A commit carries `baseRevisionId`. If it does not match the current head, the core rejects the
  commit with `revision_conflict`; the renderer must reload or resolve deliberately.
- Commits happen on manual save (Ctrl+S), document switch, project close, snapshot restore, or an
  explicit recovery action. They do not happen on every autosave.
- Word counts and content hashes are computed by the core for persisted content.

## Alternatives considered

- **Markdown/HTML as the source of truth.** Readable, but lossy for structured editing, stable
  node identity, and future semantic annotations.
- **CRDT/automerge document.** Strong concurrent editing story, but unnecessary for one writer
  per window and much harder to inspect, migrate, and reason about.
- **SQLite blobs for revisions.** Transactional but opaque; weakens the file-ownership promise.
- **Commit on every autosave.** Protects text but floods history and makes revision browsing
  useless.

## Consequences

- The ProseMirror schema is a compatibility surface. Additive node/mark changes are preferred;
  breaking changes need a schema migration and an ADR.
- Draft recovery is a first-class UX state, not a hidden cache.
- Revision files are portable and inspectable, but index consistency can lag after a crash; the
  health check and rebuild path must handle that.
- Conflict handling is explicit and testable. Silent last-writer-wins is forbidden.

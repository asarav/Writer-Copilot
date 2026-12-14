# Changelog

All notable changes to Writer Copilot are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses semantic
versioning once public releases begin.

## [Unreleased]

### Added

- Narrative entity and evidence foundation: author-entered characters, places, organizations,
  objects, creatures, concepts, events, groups, institutions, and other entities; aliases that
  preserve ambiguity; contradictory facts with narrative-frame and valid-time fields; review
  states; and source anchors tied to committed revisions and exact excerpt hashes.
- Entities drawer with create/edit, alias management, fact creation, confirm/reject/defer/
  supersede review, evidence attachment from a committed block, stale-anchor warnings, and
  jump-to-source. Superseded facts are terminal and stay as history.
- SQLite schema version 3 with `entities`, `entity_aliases`, `narrative_facts`, `evidence`, and
  `fact_evidence`, including backup and v1/v2 upgrade coverage. The project manifest format stays
  version 1.
- ADR 0013 for narrative entity identity, fact provenance, and evidence anchors.
- Tauri 2 desktop shell with a Rust core and a React 19 / TypeScript strict renderer.
- Local-first project lifecycle: create, open, close, recent projects, project lock, manifest,
  health checks, pre-migration backup, and unsupported-schema diagnostics.
- SQLite metadata store with WAL, foreign keys, migrations, and structured books/documents.
- ProseMirror JSON manuscript schema with validation, word counts, and SHA-256 content hashes.
- Autosave recovery drafts with corruption quarantine and a recover/discard banner.
- Append-only revision history with stale-base conflict detection.
- Named snapshots and restore-as-new-revision.
- Paragraph-level revision comparison, bounded for large documents.
- Document archival and restore without deleting revision files, with keyboard-accessible sibling
  ordering.
- In-editor find and replace with match count, match case, next/previous, replace, and replace all.
- Offline FTS5 search over committed revisions, with snippets, jump-to-passage, a rebuildable
  derived index, and an index health check.
- TXT, Markdown, and DOCX import with original-source preservation, preview, provenance metadata,
  and explicit conversion warnings.
- Deterministic Markdown and TXT export from committed revisions into the project `exports/`
  folder, with audit provenance.
- Lazy-loaded editor and history chunks; the production build no longer warns about a >500 kB
  chunk.
- A repeatable 130k-word Playwright performance baseline and aggregation command.
- Editorial writing workspace: manuscript sidebar, Tiptap editor, toolbar, save indicator,
  rename, history drawer, project health dialog.
- Typed IPC contracts generated from Rust DTOs with `ts-rs`, a typed frontend command bridge, and
  a localStorage browser mock with a seeded demo project.
- Layered tests: Rust core/persistence, Vitest/RTL, Playwright flows, and axe accessibility specs.
- Cross-tool agent harness with canonical `AGENTS.md`, skills, roles, generated adapters for six
  tools, and CI-ready validation.
- ADRs for the stack, SQLite, manuscript revisions, privacy, identity/provenance, modular
  monolith, IPC strategy, local import/export conversion, and document archival/ordering.
- Contributing, security, development handoff, and worklog documentation.

### Known issues

- Windows is the only runtime-tested target; macOS and Linux runtime support is later work.
- DOCX export, PDF, EPUB, project archive, worldbuilding, publication, and AI features are not
  implemented. See `docs/planning/deferred-work.md`.
- Search is lexical only; it does not understand meaning or synonyms.
- Narrative entities and facts are author-entered. There is no extraction, automatic resolution,
  merge, split, relationship graph, scene/event model, or full timeline yet.
- Evidence anchors cover whole top-level blocks in the UI. A new document revision marks earlier
  anchors stale, even when the quoted text did not change.
- Import treats one file as one chapter. Chapter splitting and multi-document import are deferred.
- Native desktop smoke tests are not yet automated; Playwright runs against the browser preview.

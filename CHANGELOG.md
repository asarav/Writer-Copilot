# Changelog

All notable changes to Writer Copilot are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses semantic
versioning once public releases begin.

## [Unreleased]

### Added

- Tauri 2 desktop shell with a Rust core and a React 19 / TypeScript strict renderer.
- Local-first project lifecycle: create, open, close, recent projects, project lock, manifest,
  health checks, pre-migration backup, and unsupported-schema diagnostics.
- SQLite metadata store with WAL, foreign keys, migrations, and structured books/documents.
- ProseMirror JSON manuscript schema with validation, word counts, and SHA-256 content hashes.
- Autosave recovery drafts with corruption quarantine and a recover/discard banner.
- Append-only revision history with stale-base conflict detection.
- Named snapshots and restore-as-new-revision.
- Paragraph-level revision comparison, bounded for large documents.
- Editorial writing workspace: manuscript sidebar, Tiptap editor, toolbar, save indicator,
  rename, history drawer, project health dialog.
- Typed IPC contracts generated from Rust DTOs with `ts-rs`, a typed frontend command bridge, and
  a localStorage browser mock with a seeded demo project.
- Layered tests: Rust core/persistence, Vitest/RTL, Playwright flows, and axe accessibility specs.
- Cross-tool agent harness with canonical `AGENTS.md`, skills, roles, generated adapters for six
  tools, and CI-ready validation.
- ADRs for the stack, SQLite, manuscript revisions, privacy, identity/provenance, modular
  monolith, and IPC strategy.
- Contributing, security, development handoff, and worklog documentation.

### Known issues

- Windows is the only runtime-tested target; macOS and Linux runtime support is later work.
- Import/export, search, worldbuilding, publication, and AI features are not implemented.
- Native desktop smoke tests are not yet automated.

# Worklog

This is the chronological record of work on Writer Copilot. It is written so a different person,
model, or agent can resume without reading a prior conversation. For the portable resume guide,
see [`docs/development/handoff.md`](docs/development/handoff.md).

## 2026-12-13 — Foundation: M0–M2

**Scope:** initial implementation push for engineering foundation (M0), project lifecycle (M1),
and the writing core (M2). M3–M5 remain follow-on work.

**Branch state:** initial documentation commit `b93479b`; implementation files added on top.
No release tag yet. `CHANGELOG.md` tracks unreleased changes.

### Completed

#### Engineering foundation (M0)

- Root scaffold: workspace `package.json`, `pnpm-workspace.yaml`, `Cargo.toml`, Rust toolchain
  pin (1.100.0), Node 22 pin, editor config, git attributes, dual licences.
- Tauri 2 shell with identifier `com.writercopilot.desktop`, CSP, dialog capability, app icons.
- React 19 + TypeScript strict + Vite + Tailwind CSS v4 + Tiptap/ProseMirror frontend.
- Local shadcn-style primitives (button, dialog, input, label), editorial theme, brand mark.
- TanStack Query, Sonner toasts, typed IPC bridge, browser mock backend.
- Testing: Rust tests for domain/persistence, Vitest + RTL for pure client logic and home screen,
  Playwright specs for editor flows, recovery, revisions, and axe accessibility.
- Contract export: `ts-rs` generates TypeScript DTOs into `packages/contracts/src/generated/`;
  `scripts/contracts/generate.mjs` also rewrites the contract barrel and supports `--check`.
- Cross-tool agent harness: canonical root and nested `AGENTS.md`, 9 skills, 4 roles,
  generator/validator, generated adapters for GitHub Copilot, Cline, Cursor, Kilo Code, and
  OpenCode. Freebuff reads the canonical files directly.
- Documentation: ADRs 0001–0005, 0009, 0011; updated ADR index; README status; contributing,
  security, handoff, worklog, changelog.

#### Project lifecycle (M1)

- Project manifest (`project.json`) with format, schema version, UUIDv7 project ID, paths,
  timestamps, required features.
- Directory layout: database, documents, assets, exports, backups, imports.
- Project lock (`.writer-copilot.lock`) with stale-owner diagnostics.
- Global recent-project store with duplicate-path checks and missing-project detection.
- SQLite bootstrap using bundled `rusqlite`, WAL, foreign keys, `rusqlite_migration` v1 schema.
- Pre-migration backup and stale staging cleanup.
- Create, open, close, list recent, remove recent, current project, and health diagnostics.
- Error mapping with stable codes (`project_not_found`, `project_locked`,
  `unsupported_schema`, `migration_required`, `validation_error`, and others).
- Tauri commands are async and offload work through `spawn_blocking` with
  `Arc<ProjectService>`.

#### Writing core (M2)

- ProseMirror JSON validation, empty document, word counting, SHA-256 content hashing.
- Books and documents: create, rename, list; one level of nested documents supported by schema.
- Load document with revision metadata and recovery-draft detection.
- Autosave recovery drafts under `documents/.recovery/`, with corruption quarantine.
- Immutable revision files:
  `documents/<document-id>/revisions/000001-<revision-id>.json`.
- Commit reasons `manual`, `switch`, `close`, `restore`; stale `baseRevisionId` rejected with
  `revision_conflict`.
- Revision listing and content retrieval; append-only semantics.
- Named snapshots referencing revisions; restore creates a new revision and preserves history.
- Health check reports recovery drafts, schema, manifest, and database integrity.
- Frontend:
  - home screen with create/open/recent flows and empty state;
  - manuscript sidebar with book groups and add-chapter flow;
  - Tiptap editor with toolbar, live word count, title rename, save indicator;
  - debounced autosave, Ctrl+S commit, commit on switch/close, recovery banner;
  - history drawer with revision comparison, named snapshots, restore confirmation;
  - project health dialog and close-project flow;
  - browser mock with seeded demo project for design and tests.

### Verification at this checkpoint

- `cargo test -p writer-core`: **42 passed, 0 failed** (includes 22 ts-rs export tests).
- `cargo clippy --workspace --all-targets -- -D warnings`: clean.
- `pnpm --filter @writer-copilot/desktop test`: **18 passed** across `editor-content`,
  `mock-backend`, and `HomeScreen`.
- `pnpm --filter @writer-copilot/desktop typecheck`: passes.
- `pnpm --filter @writer-copilot/desktop build`: passes (Vite bundle warning about chunk size).
- `pnpm contracts:check`: passes for 22 exported types.
- `pnpm agents:check`: passes; 39 generated adapter files are current.
- `pnpm test:e2e`: **6 passed** (open/autosave/commit/history, snapshot restore, recovery across
  reload, and three axe accessibility checks).
- `pnpm test:a11y`: **3 passed**; no automatically detectable WCAG 2 A/AA violations.
- `pnpm check`: passes end to end (format, lint, typecheck, Rust + Vitest, agent validation).
- Manual browser verification at `http://localhost:1420`: opened the demo project, edited text,
  observed autosave, committed with Ctrl+S, compared revisions, created a snapshot, and opened the
  project health dialog.

### Fixes found while running the full gates

- Clippy let-chain and closure simplifications in `writer-core`.
- Removed a duplicate Tiptap `Underline` extension; `StarterKit` already provides it.
- Raised contrast for `ink-faint` text and cream labels on the ink sidebar so every checked
  surface meets WCAG AA.
- Revision buttons now include the revision number in their accessible name.
- Playwright clears `localStorage` once per tab instead of on every navigation, so the recovery
  test actually exercises a reload. Selectors now target the chapter-title field and the real
  editor copy of the word count.

### Decisions recorded

- ADR 0001: Tauri 2 + Rust core + React.
- ADR 0002: SQLite for structured state; revision bodies in files.
- ADR 0003: ProseMirror JSON and immutable revision files; recovery drafts separate.
- ADR 0004: local-first privacy and consent-gated external transfer.
- ADR 0005: UUIDv7, SHA-256, append-only provenance, rebuildable indexes.
- ADR 0009: modular monolith with command boundaries.
- ADR 0011: `ts-rs` plus a typed bridge instead of an RC-stage codegen.

### Known limitations

- Windows is the only runtime-tested desktop target. macOS is build-only; Ubuntu is CI-only.
- No search, import, export, DOCX/PDF, worldbuilding, or AI features yet.
- No document deletion, reordering, drag-and-drop, or scene-level tree operations.
- History diff is paragraph-level and bounded at 1500 compared / 800 rendered paragraphs.
- The browser mock is not durable storage and does not enforce project locks.
- Native desktop smoke tests with WebdriverIO/tauri-driver are not implemented.
- The Vite production bundle currently emits a >500 kB chunk warning; code splitting is pending.
- Playwright browser binaries need a one-time install on a fresh machine (`playwright install`).

### Next actions

1. Commit the M0–M2 foundation as a reviewable change; keep generated outputs committed.
2. Verify the CI workflow matrix on GitHub (Ubuntu, Windows, macOS build-only, nightly e2e).
3. Add a native desktop smoke test path with WebdriverIO/tauri-driver before claiming the desktop
   path is end-to-end covered.
4. Begin M3 (search, import/export) only after the foundation gates are green and an ADR is
   accepted for the import conversion stack.

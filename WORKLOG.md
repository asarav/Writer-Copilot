# Worklog

This is the chronological record of work on Writer Copilot. It is written so a different person,
model, or agent can resume without reading a prior conversation. For the portable resume guide,
see [`docs/development/handoff.md`](docs/development/handoff.md).

## 2026-12-14 — Phase 2.1: entity and evidence foundation

**Scope:** implement the approved Phase 2.1 plan: entities, aliases, facts, evidence anchors,
review states, project ownership, a minimal authoring and review drawer, tests, and documentation.
No extraction, AI, automatic resolution, merge, split, relationships, events, scenes, or full
timeline model.

**Branch state:** `main`, committed as `c907fef` and pushed to `origin/main`. CI run `49191510497`
passed all four jobs. `Nightly UI` still has no runs and remains unverified.

### Completed

- Added ADR 0013 and updated the ADR index. The decision records ten entity kinds, UUIDv7 IDs,
  project ownership, non-unique names, alias ambiguity, fact fields, review transitions, and
  revision-plus-block evidence anchors.
- Added database migration `0003_entities_and_evidence.sql` and raised the SQLite user version to 3. The project manifest format stays version 1.
- Added `entities`, `entity_aliases`, `narrative_facts`, `evidence`, and `fact_evidence`, with
  project-scoped indexes and foreign keys. Archiving keeps facts and aliases instead of deleting
  history.
- Added `EntityId`, `AliasId`, `FactId`, and `EvidenceId`, plus `domain/narrative.rs` validation,
  enums, name normalization, block lookup, character-range excerpts, and SHA-256 hashes.
- Added `application/narrative.rs`: list, detail, create, update, archive, aliases, facts, review,
  evidence linking, stale checks, committed block lookup, project checks, and audit events.
- Added typed DTOs, Tauri commands, generated contracts, the typed bridge, and full browser-mock
  behavior. No command path accepts SQL or writes project files from React.
- Added the Entities drawer: filtering, create/edit, aliases with ambiguity warnings, facts,
  review actions, evidence attachment from a committed block, stale warnings, and source jump.
- Added a confirmed Supersede action. A superseded fact is terminal: Rust and the mock reject
  edits and further review, and the drawer disables Edit and all review buttons.
- Added strict fact-object validation in the form: an entity target or a valid text, number,
  boolean, or date value is required before submit.
- Added `entities.spec.ts` coverage for same-name entities, shared aliases, evidence, source jump,
  and stale evidence after a new revision. Added an entity-drawer RTL test for the terminal
  Supersede state and an accessibility case for its confirmation dialog.
- Fixed a cache bug found by the stale-evidence test: entity queries now refresh when the drawer
  opens. Before, a five-second cache could show a current anchor after the chapter changed.

### Verification at this checkpoint

- `cargo test -p writer-core`: **107 passed, 0 failed, 1 ignored** (the 130k search baseline).
- `pnpm --filter @writer-copilot/desktop test`: **31 passed** across editor content, find/replace,
  mock backend, home screen, and the entity drawer.
- `pnpm --filter @writer-copilot/desktop test:e2e`: **16 passed, 1 skipped** (the opt-in 130k perf
  baseline). The flows create two entities with the same name, share an alias, add and confirm a
  fact, attach evidence, open the source, and show a stale anchor after a new revision.
- `pnpm --filter @writer-copilot/desktop test:a11y`: **7 passed**. This includes the entity drawer,
  its create dialog, and the Supersede confirmation.
- `pnpm --filter @writer-copilot/desktop build`: passed; editor chunk 423.80 kB, no size warning.
- `pnpm contracts:check`: current, 54 types.
- `pnpm check`: passed (format, lint, typecheck, 107 Rust tests, 31 web tests, and agent
  validation).
- Manual browser check: the empty, populated, stale, and superseded states were viewed at
  1440×1000 and 760×900. The stale banner replaced Open source as expected. Escape closed the
  drawer. The drawer stayed inside the viewport with no horizontal overflow.

### Delivery

- Committed as `c907fef` (`Implement Phase 2.1 narrative entities and evidence`) and pushed.
- CI run `49191510497` passed: Web and tooling, Rust core, Windows compile and tests, and macOS
  build-only.
- `Nightly UI` still has 0 runs. `gh` is not installed, so the workflow was not dispatched.

### Decisions recorded

- ADR 0013: author-entered narrative entities, facts, and revision-anchored evidence.
- A stale anchor means the document has a newer revision, the revision or block is missing, or the
  excerpt hash no longer matches. It is never re-anchored silently.
- Evidence is attached to whole top-level blocks in Phase 2.1. The schema keeps optional character
  offsets for a later range-selection workflow.
- Editing a reviewed fact resets it to `unreviewed`; the audit event records the prior state.
- The UI uses the minimum authoring path. Without extraction, a read-only panel would have no way
  to create data.

### Known limitations

- No extraction, automatic entity resolution, merge, split, relationships, scenes, events, or full
  timeline model.
- No bulk entity import or export.
- Evidence offsets are stored but the UI attaches whole blocks.
- A historical anchor becomes stale as soon as the document gets a newer revision, even if the
  quoted text is unchanged.
- Archived entities cannot be restored from the UI yet.
- `Nightly UI` has never run. No CI result is claimed for this uncommitted work.

### Next actions

1. Write ADR 0014 for author-entered relationships. The slice plan is
   [`docs/planning/phase-2.2-plan.md`](docs/planning/phase-2.2-plan.md).
2. Implement relationships only after the ADR is accepted.
3. Trigger `Nightly UI` or wait for its schedule, and record the first real run.

## 2026-12-13 — M2.1 and M3: tree basics, search, import/export

**Scope:** execute the approved next-steps plan: deferred-work register, baseline verification,
130k performance measurement, document archival/ordering, find/replace, offline search, and
manuscript import/export.

**Branch state:** `main`, committed as `87aa948` (CI fix) and `a3b2123` (M2.1/M3), pushed to
`origin/main`. CI run `49184243188` passed for `a3b2123`. No tag or release was made.

### Completed

#### Step 0 — Deferred-work register

- Added `docs/planning/deferred-work.md` with reasons, requirement links, triggers, and status.
- Added it to `spec-index.json` and the README documentation map.
- Recorded the resolved Vite chunk warning and all out-of-scope items, including project
  rename/duplicate/archive/relocation, scene-level tree work, PDF/DOCX/EPUB export, native smoke
  tests, revision retention, cross-platform runtime, multi-window, mock durability, later
  narrative/AI phases, and a performance CI gate.

#### Step 1 — Baseline verification

- `pnpm check` passed before changes: format, lint, typecheck, 42 Rust tests, 18 Vitest tests, and
  agent validation.
- GitHub Actions were checked through the public REST API with `curl` on 2026-12-14. No
  `GITHUB_TOKEN` or `GH_TOKEN` is set; unauthenticated access returned HTTP 200.
  - Baseline `CI` run on `main` before the fix: run `49178159327`, conclusion `failure`, commit
    `4164e694bb198d6c98f66e31b03711ad0e43c047` (2026-12-13T23:21:04Z),
    https://github.com/asarav/Writer-Copilot/actions/runs/49178159327.
  - Failing jobs and steps: `Web and tooling` (step 3), `Rust core` (step 6), `Windows compile and
tests` (step 5), and `macOS build-only` (step 5). Every failure is the step
    `Run pnpm/action-setup@v4`.
  - The check-run annotation gives the cause: “Multiple versions of pnpm specified: version 10 in
    the GitHub Action config” and `pnpm@10.10.0` in `package.json`. The workflows pinned
    `version: 10` while `packageManager` already pins the version.
  - Fix applied: removed the duplicate `version: 10` from `ci.yml` and `nightly.yml`, so the
    action reads `packageManager`. Committed as `87aa948` and pushed.
  - After the push, CI run `49184243188` completed `success` for commit
    `a3b2123fa3f116a2726a1bb87f935f105e35cdb7` (2026-12-14T00:19:32Z),
    https://github.com/asarav/Writer-Copilot/actions/runs/49184243188. All four jobs passed:
    `Web and tooling`, `Rust core`, `Windows compile and tests`, and `macOS build-only`.
  - Workflow `Nightly UI` (id `452785192`): still **0 runs**, on any branch. Its schedule is 04:00
    UTC; it has not run yet. Its status is unverified, not green.
  - Reproduce with:
    `curl -sS https://api.github.com/repos/asarav/Writer-Copilot/actions/runs?branch=main&per_page=100`
    and `curl -sS https://api.github.com/repos/asarav/Writer-Copilot/actions/workflows/452785192/runs`.
  - Current state: the latest observed CI run is **green**. Nightly remains unverified.

#### Step 2 — 130k-word baseline

- Generated the deterministic corpus: 130,000 words, 26 chapters, seed `20261213`, SHA-256
  `38effe8e5d07ef763c935f801bfb2c59e79d7eeeead82e61b744dc8bfb31a0eb`.
- Added `apps/desktop/e2e/perf.spec.ts` (opt-in) and `pnpm perf:aggregate`.
- Ran five times on Windows 10.0.26300, Intel i7-13620H, 32 GB RAM, Vite dev build.

| Metric                                | Median             | Worst               |
| ------------------------------------- | ------------------ | ------------------- |
| Initial project load                  | 1,068 ms           | 1,152 ms            |
| Typing median, chapter start          | 1.8 ms             | 2.3 ms              |
| Typing median, chapter middle         | 1.8 ms             | 2.5 ms              |
| Typing median, chapter end            | 1.6 ms             | 2.1 ms              |
| Worst keystroke, start / middle / end | 7.1 / 3.0 / 4.6 ms | 11.4 / 4.0 / 7.0 ms |
| Autosave to saved status              | 1,447 ms           | 1,477 ms            |
| Chapter switch                        | 187 ms             | 235 ms              |
| History drawer open                   | 128 ms             | 159 ms              |
| Used JS heap                          | 48 MB              | 58 MB               |

Autosave includes the 900 ms debounce. This is the first recorded baseline, so no prior-commit
regression comparison exists yet. The next performance bottleneck is initial load and chapter
switch on the dev build, not typing.

#### Step 3 — M2.1 tree and editor basics

- ADR 0012 accepts archival instead of hard deletion and swaps adjacent sibling positions.
- Migration `0002_archive_and_imports.sql` adds `documents.archived_at`, a status/position index,
  and the `imports` provenance table. SQLite `user_version` is now 2; the pre-migration backup
  path is exercised by an upgrade test.
- Document archival cascades to scenes, restore appends the document at the end of its sibling
  group, and archived rows are excluded from workspace counts, search, and export.
- Keyboard-accessible up/down buttons reorder active siblings. No drag-only interaction.
- In-editor find/replace supports match count, case sensitivity, previous/next, replace, and
  replace all. Matches do not cross inline mark boundaries.
- Editor and history drawer are lazy-loaded. The production build no longer warns about a
  > 500 kB chunk; the editor chunk is 423 kB.

#### Step 4 — M3 search

- FTS5 was already available in the bundled SQLite build and in `search_blocks` from schema 1.
- Added derived indexing of top-level blocks from committed current revisions only. Drafts are
  not indexed; archived documents are removed.
- Index reconciliation runs on project open, after restore, after commit, and on an explicit
  rebuild. Health reports indexed documents, blocks, and stale count.
- Added `search_project` and `rebuild_search_index` with filters for book and document, snippets,
  revision IDs, and block IDs.
- Added the search dialog with keyboard navigation, highlighted snippets, jump to passage, and a
  rebuild action.

#### Step 5 — M3 import/export

- ADR 0010 accepts local TXT/Markdown/DOCX import and Markdown/TXT export. DOCX export, PDF, EPUB,
  and project archive are deferred.
- Import pipeline: detect, copy original to `imports/<id>/source.<ext>`, parse locally, validate,
  create a chapter, and commit its first revision with reason `import`. Failures leave no
  document or source copy.
- DOCX reads `word/document.xml` with `zip` + `quick-xml`; headings, bold, italic, and strike are
  preserved. Tables, numbering, images, links, underline, and deep headings produce warnings.
- Export builds from committed current revisions in book/document order, writes to staging, moves
  atomically into `exports/`, and records a provenance audit event with a content hash and
  revision IDs. Plain text reports lost formatting.
- Import paths are built from a generated import ID, never from the chosen file name;
  `revision_store::rejects_escaping_paths` covers the storage boundary.
- Added import preview/confirm and export dialogs, plus browser-mock implementations and tests.

#### Step 6 — Close-out

- Native WebdriverIO/tauri-driver smoke testing is explicitly deferred in the register and
  roadmap because this milestone has no stable native automation runner.
- Added an ignored native FTS5 latency test, `searches_130k_words_within_budget`. It builds a
  130,000-word, 26-document, 1,300-block corpus and measures the real SQLite index.
- Final five-run baseline. The autosave row now measures typing while the save promise is held
  open, not typing after the save:

| Metric                                    | Previous baseline   | Final baseline     | Change                      |
| ----------------------------------------- | ------------------- | ------------------ | --------------------------- |
| Initial load, median                      | 1,068 ms            | 899 ms             | −169 ms                     |
| Typing start / middle / end median        | 1.8 / 1.8 / 1.6 ms  | 1.6 / 1.6 / 1.4 ms | within 0.2 ms               |
| Worst keystroke, start / middle / end     | 11.4 / 4.0 / 7.0 ms | 6.4 / 2.9 / 5.7 ms | lower                       |
| Typing during in-flight autosave, median  | not measured        | 1.2 ms             | 36 samples per run          |
| Worst keystroke during in-flight autosave | not measured        | 2.5 ms             | 2.3 ms median of run worsts |
| Autosave to saved status (no hold)        | 1,447 ms            | 1,414 ms           | −33 ms                      |
| Chapter switch, median                    | 187 ms              | 175 ms             | −12 ms                      |
| History open, median                      | 128 ms              | 107 ms             | −21 ms                      |
| Heap, median                              | 48 MB               | 51 MB              | +3 MB, within run range     |

- Method for the in-flight sample: the spec waits for `Saving draft…`, collects and discards the
  trigger keystrokes, then types 36 characters while the browser mock holds the `save_draft`
  promise open for 1,500 ms. The mock writes, then delays the promise; the 36 keystrokes overlap
  the pending promise. The hold is a test control, not native disk latency. The standard 1,414 ms
  autosave figure still includes the 900 ms debounce and is measured without the hold.
- Native FTS5 at 130k words: index rebuild 148.9 ms, query median 8.3 ms, worst 10.7 ms
  (20 queries after rebuild). This is the reference for future search changes.
- README, roadmap, traceability, ADR index, component specs, handoff, changelog, and this worklog
  are updated.
- Next milestone is Phase 2 (shared narrative data foundation). First action: write the ADR for
  narrative entity identity, aliases, and evidence/source references before adding tables.

### Verification at this checkpoint

- `cargo test -p writer-core`: **73 passed, 0 failed, 1 ignored** (the 130k search baseline).
- `cargo clippy --workspace --all-targets -- -D warnings`: clean.
- `pnpm --filter @writer-copilot/desktop test`: **25 passed** across `editor-content`,
  `find-replace`, `mock-backend`, and `HomeScreen`.
- `pnpm test:e2e`: **12 passed** (existing flows plus find/replace, search jump, archive/restore,
  and import/export; five axe checks included).
- `pnpm test:a11y`: **5 passed**; no automatically detectable WCAG 2 A/AA violations in the home
  screen, workspace, search dialog, import dialog, or history drawer.
- `pnpm --filter @writer-copilot/desktop build`: passes; editor chunk 423 kB, no size warning.
- `pnpm contracts:check`: current, 32 exported types.
- `pnpm agents:check`: valid; 39 generated adapter files after `pnpm agents:sync`.
- `pnpm check`: passes end to end after the final formatting and lint fixes.
- Native search latency: `cargo test -p writer-core searches_130k_words_within_budget -- --ignored --nocapture` passes; 8.3 ms median.
- CI run `49184243188`: **success** for `a3b2123`; all four jobs passed. Nightly has no run.
- Performance: final five-run baseline above, including in-flight autosave typing (1.2 ms median,
  2.5 ms worst); results in `fixtures/generated/perf-summary.json`.
- Manual browser verification: find/replace, search result jump, archive/restore, reorder,
  import preview/confirm, and export path were exercised by Playwright. I did not separately
  inspect the screenshots.

### Decisions recorded

- ADR 0010: local import/export conversion and original-source preservation.
- ADR 0012: document archival and sibling ordering.
- Revision reason `import` is now accepted for the initial imported revision.
- Search indexes committed text only; the index is derived and rebuildable.
- One import file maps to one chapter in M3.

### Known limitations

- `Nightly UI` has never run. The latest CI run is green, but the scheduled nightly workflow is
  unverified. Native smoke tests remain deferred.
- DOCX export, PDF, EPUB, project archive export, and multi-document import are not implemented.
- DOCX parsing is partial: tables, numbering, images, and underline are warned, not preserved.
- Search is lexical only; no semantic or cross-mark phrase matching.
- Find/replace matches within single text nodes; a phrase split by bold/italic is not found.
- Native desktop smoke tests are not automated.
- Project rename/duplicate/archive/relocation remain deferred.
- The 130k measurement is a dev-build browser-preview baseline, not a packaged desktop release
  measurement.
- Autosave typing is measured against a held mock promise, not a slow native disk write. Import
  runs on the blocking pool, but a native large-file responsiveness test is deferred.

### Next actions

1. Trigger `Nightly UI` manually once, or wait for its 04:00 UTC schedule, and record the first run.
   The workflow has no runs yet.
2. Write ADR 0013 for narrative entity identity, aliases, evidence, and source references. Do not
   add Phase 2 tables before it is accepted.
3. Keep the 130k baseline as the comparison point for editor changes. Re-run it before claiming a
   performance improvement.

### Phase 2.1 next steps (planned, not implemented)

1. **ADR 0013:** decide entity kinds, alias validity, ambiguous identity, fact/claim fields,
   evidence anchors, review states, and frame/time fields. No automatic merge. No extraction or AI
   in this slice.
2. **Migration 0003:** add `entities`, `entity_aliases`, `narrative_facts`, `evidence`, and
   `fact_evidence`. Test a fresh database and a v2-to-v3 upgrade that keeps M3 documents,
   revisions, and imports.
3. **Rust service:** validate names, aliases, fact targets, and anchors; add create/edit/alias,
   link-evidence, and confirm/reject/defer actions. Add DTOs, IPC commands, contracts, and the
   browser mock together.
4. **Minimal UI:** read-only entity and evidence views, review actions, stale-anchor warnings, and
   “Open source” through the existing block-aware jump.
5. **Verification:** test ambiguity, aliases, contradictory facts, stale anchors, and upgrade;
   add Playwright and axe coverage; then run `pnpm check`, `pnpm test:e2e`, and `pnpm test:a11y`.
6. **Documentation:** update the module/component specs, roadmap, traceability (NI-001 to NI-003
   and NI-008), changelog, worklog, and deferred register.

First action after approval: write ADR 0013.

## 2026-12-13 — Foundation: M0–M2

**Scope:** initial implementation push for engineering foundation (M0), project lifecycle (M1),
and the writing core (M2). M3–M5 remain follow-on work.

**Branch state:** `main`, clean after commit `be758ce` (`Implement M0-M2 foundation: local-first
writing desk`). No release tag yet. `CHANGELOG.md` tracks unreleased changes.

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

1. Verify the CI workflow matrix on GitHub (Ubuntu, Windows, macOS build-only, nightly e2e).
2. Add a native desktop smoke test path with WebdriverIO/tauri-driver before claiming the desktop
   path is end-to-end covered.
3. Begin M3 (search, import/export) only after the foundation gates are green and an ADR is
   accepted for the import conversion stack.

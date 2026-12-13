# Development handoff

This guide lets a fresh clone, a different model, or a different agent harness resume work
without the prior conversation. The chronological record lives in [`WORKLOG.md`](../../WORKLOG.md);
decisions live in [`docs/adr`](../adr/README.md).

## Current state

Milestones M0–M2 are implemented:

- engineering foundation (Tauri 2, Rust, React, tooling, agent harness);
- project lifecycle (manifest, lock, SQLite, create/open/close/recent, health, backup);
- writing core (books/documents, Tiptap editor, autosave recovery drafts, append-only revisions,
  snapshots, restore, paragraph diff).

M3 (search, import/export) is next but not started. AI, worldbuilding, visualization, and
publication features are later milestones.

## Prerequisites

- Windows 10/11 for runtime development (primary target).
- Node.js 22 (`.nvmrc`), pnpm 10 (`packageManager` in `package.json`).
- Rust 1.100 (pinned by `rust-toolchain.toml`) with `rustfmt` and `clippy`.
- Tauri 2 platform prerequisites. On Windows: WebView2, MSVC build tools, and Windows SDK.
- Optional: Playwright Chromium for end-to-end and accessibility tests.

## First run

```sh
pnpm install
pnpm dev                 # browser preview; seeded demo project; no Tauri required
pnpm tauri dev           # native desktop; starts with no project open
```

The browser preview is a design and test harness. It uses `localStorage` and a mock backend in
`apps/desktop/src/lib/mock/`. The desktop path uses real Tauri IPC and real project folders.

## Verification

```sh
pnpm check               # format, lint, typecheck, Rust + web tests, agent config
pnpm test:rust           # cargo test --workspace
pnpm test:web            # Vitest
pnpm test:e2e            # Playwright flows (install browser first)
pnpm test:a11y           # Playwright + axe
pnpm contracts:check     # generated DTO freshness
pnpm agents:check        # generated agent adapter freshness and links
```

On Windows PowerShell, cargo writes diagnostics to stderr and the wrapper can report exit code 1
even when tests pass. Read the final test summary.

If Playwright is missing a browser:

```sh
pnpm --filter @writer-copilot/desktop exec playwright install chromium
```

## Where things live

```text
crates/writer-core/
  src/domain/            IDs, errors, manifest, manuscript validation, hashing
  src/application/       project and manuscript use cases
  src/infrastructure/    SQLite pool/migrations, atomic files, revision store
  src/dto/               ts-rs contracts
  migrations/            append-only SQL
packages/contracts/
  src/generated/         exported TypeScript DTOs (do not edit)
  src/index.ts           generated barrel
apps/desktop/src/
  lib/api.ts             typed command map and query keys
  lib/mock/              browser preview backend
  features/projects/     home screen, create-project dialog
  features/workspace/    sidebar, editor, history, project dialog
  components/ui/         local primitives
apps/desktop/src-tauri/  thin Tauri adapter and configuration
apps/desktop/e2e/        Playwright and axe specs
.agents/skills/          canonical task skills
.agents/roles/           canonical agent roles
scripts/agents/          adapter generator/validator
scripts/contracts/       DTO export and barrel generator
docs/                    architecture, components, ADRs, planning
```

## Data flow

```text
React component
  → typed command() in src/lib/api.ts
  → Tauri command (async, spawn_blocking)
  → ProjectService / ManuscriptService in writer-core
  → SQLite metadata + atomic revision/draft files
  → DTO back to React and TanStack Query cache
```

Autosave writes a recovery draft. Ctrl+S, switching, closing, and restore append a committed
revision. A commit with a stale base is rejected. Restoring a snapshot appends a new revision.

## Common tasks

### Add an IPC command

Use the `tauri-contract` skill. Update the Rust service, DTO, Tauri command and handler
registration, regenerate contracts, update `CommandMap`, implement the browser mock, then add
tests.

### Change the database

Use the `sqlite-schema` skill. Add a new migration; never edit a shipped one. Test fresh and
upgrade paths, backup behavior, and failure cases.

### Change editor behavior

Use the `manuscript-editor` skill. Preserve the draft/commit distinction, conflict detection, and
recovery semantics. Verify by editing, reloading, committing, comparing, snapshotting, restoring.

### Change the interface

Use the `react-feature` skill. Keep the editorial visual language. Add loading/empty/error states
and verify with axe, keyboard navigation, and narrow widths.

### Change agent guidance

Use the `agent-config` skill. Edit `AGENTS.md`, `.agents/skills`, or `.agents/roles`, then
`pnpm agents:sync` and `pnpm agents:check`. Never hand-edit generated adapters.

## Cross-tool harness

Canonical sources: `AGENTS.md`, nested `AGENTS.md`, `.agents/skills/*/SKILL.md`,
`.agents/roles/*.md`.

| Tool           | Reads                                                                 |
| -------------- | --------------------------------------------------------------------- |
| OpenCode       | `AGENTS.md`, `.agents/skills`, `.opencode/agents/`                    |
| Freebuff       | `AGENTS.md`, `.agents/skills`                                         |
| GitHub Copilot | `.github/copilot-instructions.md`, `.github/skills`, `.github/agents` |
| Cursor         | `AGENTS.md`, `.agents/skills`, `.cursor/agents/`                      |
| Cline          | `AGENTS.md`, `.cline/skills/`                                         |
| Kilo Code      | `AGENTS.md`, `.agents/skills`, `.kilo/agents/`                        |

Generated files are committed. `pnpm agents:check` fails if they are stale or canonical links are
broken.

## Troubleshooting

- **`ERR_PNPM_NO_MATCHING_VERSION`** — the requested package version may not exist. Check the
  registry and adjust the version deliberately.
- **Vite port in use** — the dev server is strict on port 1420. Stop the other process.
- **Tauri command not found** — check the function is registered in `generate_handler!` and in
  `CommandMap`; regenerate contracts if the DTO changed.
- **Browser preview shows old data** — clear `localStorage` key `writer-copilot.mock.v1`.
- **Project locked** — another process owns `.writer-copilot.lock`. Confirm no Writer Copilot
  window is open before removing a stale lock manually; prefer the health diagnostics.
- **Unsupported schema** — the project is newer than this build. Do not downgrade or edit the
  manifest; use a compatible build or a backup.
- **Playwright cannot start** — ensure Chromium is installed and port 1420 is free; the config
  reuses an existing server locally.
- **PowerShell exit code 1 with passing tests** — cargo writes to stderr; inspect the summary.
- **Generated contract mismatch** — run `pnpm contracts:generate`, commit the result, and verify
  the bridge and mock.

## Definition of a clean handoff

- The working tree state is described, including uncommitted files.
- The last commands run and their results are recorded in `WORKLOG.md`.
- Known failures and deferred work are explicit.
- The next action is concrete and small enough to start without re-reading the whole history.

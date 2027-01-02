# AGENTS.md — Coauthor

This is the canonical guide for every AI agent and human contributor working in this
repository. Tool-specific files under `.github/`, `.cline/`, `.cursor/`, `.kilo/`, and
`.opencode/` are generated from this file and `.agents/`. Edit the canonical sources, then run
`pnpm agents:sync`.

## Project

Coauthor is a local-first, open-source creative environment for fiction writers. The current
implementation covers milestones M0–M3, Phases 2.1–3.6, 4.1–4.5, 5.1–5.4, 6.1–6.3, 6.5–6.8,
and the 2026-12-16 product gap slices: engineering
foundation, project lifecycle, the writing core (editor, recovery drafts, append-only revisions,
snapshots, restore, basic diff), document archival and ordering, in-editor find/replace, offline
search, manuscript import/export, entities and aliases, facts and evidence, relationships,
narrative frames and timelines, scenes and events, static world profiles, the project style
profile, character profiles and states, author-entered character knowledge and reader reveals,
authored world state transitions and event consequences, scoped world rules and social
responses, author-entered meaning records and read-only canon review, the local visual asset
library, derived story graph, timeline, and location map, and author-curated visual canon and
mood boards.
Phase 3.1 is delivered: deterministic entity mentions with a review queue and source jump, ADR
0019, and schema version 9. Phase 3.2 is delivered: deterministic scene and event proposals with a
review queue, ADR 0020, and schema version 10. Phase 3.3 is delivered: deterministic dialogue
attribution, speaker/addressee review, exact source jump, ADR 0021, and schema version 11. Phase
3.4 is delivered: source-grounded literal search, revision scopes, linked-record filters, exact
source jump, a read-only historical viewer, ADR 0022, and schema version 12. Phase 3.5 is
delivered: a shared read-model review queue over mentions, proposals, and dialogue, ADR 0023,
with no schema change. Phase 3.6 is delivered: deterministic continuity analysis over confirmed
facts, scenes, and events with review survival and stale sources, ADR 0024, and schema version 13. Phase 3 is complete. Phase 4.1 is delivered: author-entered character profiles and
time-varying character states with shared evidence, ADR 0025, and schema version 14. Phase 4.2 is
delivered: author-entered character knowledge, deterministic conflict warnings, and reader reveal
anchors with fail-closed staleness, ADR 0026, and schema version 15. Phase 4.3 is delivered:
author-entered world state transitions and event consequences with explicit review, evidence, and
deterministic history ordering, ADR 0027, and schema version 16. Phase 4.4 is delivered:
author-entered scoped world rules, exceptions, interpretations, faction and social responses,
and read-only advisory rule notes with ADR 0028 and schema version 17. Phase 4.5 is delivered:
author-entered meaning records in the **Themes & tone** tab and read-only canon review in the
**Review** tab with ADR 0029 and schema version 18. Phase 4 is complete. Phase 5.1 is delivered:
local PNG/JPEG/WebP visual assets with magic-byte/size/path validation, SHA-256 hashing, atomic
storage under `assets/images/<asset-id>/`, provenance, entity links, lifecycle canon approval,
independent publication-rights review, read-only content reads with missing-file handling, the
**Visuals** Project tab, and browser-mock schema 18→19 migration and sample assets; ADR 0030 and
schema version 19. Phase 5.2 is delivered: read-only `get_story_map` over active entities, saved
relationships, scenes, events, frames, and timelines, plus the **Narrative structure** sections
**Story graph** (default), **Timeline**, and **Frames & timelines** with deterministic keyboard
nodes, filters/search, inspector and record navigation, **No order set** grouping, accessible
table fallbacks, and no stored layout or causal inference; ADR 0031, no schema change (still 19),
and VZ-003 started; TP-004 and TP-005 stay deferred. Phase 5.3 is delivered: author-curated
visual canon boards and mood boards with schema 20 (`visual_boards`, `visual_board_items`), eight
typed commands, browser-mock schema 19→20 migration and seeded demo boards, and the **Visuals**
Library/Boards studio with explicit exploratory markers, ordered group/size layout, item notes,
accessible card actions, and confirmed audited board deletion that never changes referenced
records; ADR 0032 and [`phase-5.3-plan.md`](docs/planning/phase-5.3-plan.md). Phase 5.3 also
replaces the visual library chip filters with compact labeled selects and updates the `/`
shortcut wording. Phase 5.4 is delivered: structured-data location maps with schema 21
(`location_map_placements`), three typed commands, browser-mock schema 20→21 migration and demo
profiles, and **Map** as the fourth **Narrative structure** section with derived or
author-overridden regions, roving keyboard focus, inspector and linked records, table fallback,
region dialog, source return, and list-first 760×900 layout; ADR 0033 and
[`phase-5.4-plan.md`](docs/planning/phase-5.4-plan.md). VZ-003 completes; Phase 5.5 retrieved image
providers remain deferred. The product gap slices are delivered: project archive and deterministic
DOCX export (ADR 0034), offline deterministic editorial signals with schema 22 and no provider
calls (ADR 0035), read-only global record search with Start here and Terms, batch review with
per-item outcomes (ADR 0036), and project rename/duplicate/archive/relocation plus chapter split
(ADR 0037); see [`product-gap-plan.md`](docs/planning/product-gap-plan.md). Phase 6.1 delivers
the deterministic read-only editorial brief in Project desk Overview (ADR 0038, no schema
change, no provider calls). Phase 6.2 delivers the scoped deterministic context preview in
**Review** → **Context preview** (ADR 0039, no schema change, no provider calls). Phase 6.3 is
delivered in [`phase-6.3-plan.md`](docs/planning/phase-6.3-plan.md): opt-in, loopback-only local
model drafts, schema 23 provenance, versioned templates, a **Local assistant** settings dialog,
and an untrusted **Local draft** panel with Copy and Dismiss only; no automatic call or edit
(ADR 0040). Phase 6.5 is delivered in [`phase-6.5-plan.md`](docs/planning/phase-6.5-plan.md):
schema 24 cited advisory notes with fail-closed manuscript/record anchors, structured output,
and **Review → Advisory notes** decisions (ADR 0041). Phase 6.6 is delivered in
[`phase-6.6-plan.md`](docs/planning/phase-6.6-plan.md): schema 25 deterministic cliché and
repeated-phrase signals (ruleset v2) and the version 3 **Check prose and style** template with
cited advisory notes (ADR 0042). Phase 6.7 is delivered in
[`phase-6.7-plan.md`](docs/planning/phase-6.7-plan.md): schema 26 bounded creative fields and
version 4 **Explore creative angles** and **Suggest story directions** templates with citations,
alternatives, and uncertainty in **Review → Advisory notes** (ADR 0043). Phase 6.8 is delivered
in [`phase-6.8-plan.md`](docs/planning/phase-6.8-plan.md): schema 27 offline research sources and
notes with provenance and active record links in the eleventh **Research** tab (ADR 0044).
Phase 8.1 is delivered in [`phase-8.1-plan.md`](docs/planning/phase-8.1-plan.md): schema 28
publication profile, **Publication studio** in Project desk Overview with metadata/layout
fields and a read-only preflight report, deterministic local PDF and EPUB 3 export with
explicit warnings, and PDF/EPUB options in the header Export dialog (ADR 0045).
Phase 8.2 is delivered in [`phase-8.2-plan.md`](docs/planning/phase-8.2-plan.md): schema 29
bounded dedication, acknowledgments, and about the author; contents toggle; generated PDF
contents with printed page numbers; EPUB visible contents and matter documents; preflight
contents check; inline `Settings saved.` status replacing the studio toast (ADR 0047); see
[`publication-export-and-preflight.md`](docs/components/publication-export-and-preflight.md).
ADR 0007 fixes the provider/consent boundary and enables no external provider;
later external provider slices are planned in
[`phase-6-rest-plan.md`](docs/planning/phase-6-rest-plan.md). See
[`docs/planning/roadmap-and-phasing.md`](docs/planning/roadmap-and-phasing.md)
and [`docs/planning/product-assessment.md`](docs/planning/product-assessment.md).
The long-term product vision lives in
[`MASTER-SPEC.md`](MASTER-SPEC.md) and the component specifications in
[`docs/components/`](docs/components/).

The stack is Tauri 2, Rust (edition 2024), React 19, TypeScript strict, Vite, Tailwind CSS v4,
and Tiptap/ProseMirror. The app identifier is `com.coauthor.desktop`. The license is dual
MIT OR Apache-2.0.

## Read before changing code

1. [`MASTER-SPEC.md`](MASTER-SPEC.md) for product boundaries.
2. [`docs/architecture/architecture-overview.md`](docs/architecture/architecture-overview.md) and
   [`docs/architecture/data-model.md`](docs/architecture/data-model.md) for shared contracts.
3. The relevant component specification, for example
   [`docs/components/editor-autosave-revision.md`](docs/components/editor-autosave-revision.md)
   or
   [`docs/components/project-and-document-lifecycle.md`](docs/components/project-and-document-lifecycle.md).
4. [`docs/adr/`](docs/adr/) for accepted decisions and open questions.
5. [`WORKLOG.md`](WORKLOG.md) for the latest state and next actions.
6. [`docs/planning/game-story-toolchain-plan.md`](docs/planning/game-story-toolchain-plan.md)
   for game-script interchange, character arcs and world flags, and bring-your-own-key direction.

## Game-story toolchain rules

Coauthor is also the internal toolchain for story-driven game projects, including Projects 1 and 3.

- Canonical data stays in SQLite records and immutable ProseMirror revision files. Ink, Yarn
  Spinner (`.yarn`), CSV, Markdown, and JSON snapshots are interchange or export formats only,
  never internal storage.
- Add deterministic checks and visualizations before AI features. Plot-hole, timeline, and
  relationship consistency checks run locally in pure code with cited records and explicit
  warnings.
- Re-imported scripts and structured snapshots keep source copies and create new revisions or
  reviewed changes. Never overwrite existing documents, records, or canon silently.
- The local loopback assistant (Ollama-compatible endpoint, ADR 0040) is the zero-cost
  assistant path. External bring-your-own-key providers (for example Google AI Studio or prepaid
  API keys) stay behind ADR 0007 and the Phase 6.4 consent design: capability adapters,
  OS-protected or environment credentials, explicit per-transfer scope consent, no telemetry, and
  no secrets in project data, exports, archives, or logs.

## Non-negotiables

- Rust owns domain rules and persistence. React must never write SQLite, project files, or
  revision files directly. The renderer talks to the core through typed Tauri commands.
- Core writing flows must work offline and without AI. Network and model features are additive,
  consent-gated, and never on the critical path for opening a project or typing.
- Authoritative manuscript revisions are immutable JSON files under
  `documents/<document-id>/revisions/`. SQLite stores metadata, indexes, books, documents, and
  snapshots. Derived data must be rebuildable.
- Autosave writes a recovery draft, not a committed revision. Commits happen on manual save,
  document switch, restore, close, or import. A commit based on a stale revision is rejected with
  `revision_conflict`; never overwrite another writer silently.
- Use UUIDv7 IDs and SHA-256 content hashes. IDs are stable; display names and file names are not
  identifiers.
- All file writes are atomic. Interrupted operations must leave a recovery marker or a readable
  previous state.
- One project per window for v0.1. A project lock prevents two processes from writing the same
  project.
- Preserve provenance: revisions are append-only, restores create new revisions, and snapshots
  point at existing revisions.
- Do not add telemetry, remote storage, auto-upload, or background network calls without an ADR
  and explicit user consent.

## Repository map

| Path                      | Responsibility                                                         |
| ------------------------- | ---------------------------------------------------------------------- |
| `crates/coauthor-core/`   | Domain, application services, SQLite, manuscript files, DTOs.          |
| `packages/contracts/`     | Generated TypeScript DTOs plus the public contract barrel.             |
| `apps/desktop/src/`       | React UI, TanStack Query, Tiptap editor, browser mock backend.         |
| `apps/desktop/src-tauri/` | Tauri shell and command adapters. Thin translation only.               |
| `apps/desktop/e2e/`       | Playwright UI, recovery, revision, and accessibility specs.            |
| `docs/`                   | Architecture, component contracts, ADRs, planning, and handoff notes.  |
| `scripts/`                | Contract export, agent sync/validation, fixtures, and developer tools. |
| `.agents/skills/`         | Canonical task skills mirrored into tool-specific directories.         |
| `.agents/roles/`          | Canonical agent roles used by subagents and reviewers.                 |

## Setup

Requirements: Node 22, pnpm 10, Rust 1.100 (pinned by `rust-toolchain.toml`), and the Tauri
platform prerequisites for Windows. The primary runtime target is Windows; Ubuntu CI and macOS
build-only support are expected to stay green.

```sh
pnpm install
pnpm dev                 # browser preview at http://localhost:1420 with a seeded mock project
pnpm tauri dev           # native desktop app
```

The browser preview uses a localStorage mock backend. It is a development and test aid only. The
desktop app uses the real Tauri IPC bridge and starts with no project open.

## Commands

```sh
pnpm check               # format, lint, typecheck, unit tests, agent config validation
pnpm typecheck           # TypeScript project references
pnpm test                # Rust tests + Vitest
pnpm test:rust           # cargo test --workspace
pnpm test:web            # Vitest
pnpm test:e2e            # Playwright (requires a browser install)
pnpm test:a11y           # Playwright accessibility specs
pnpm lint                # ESLint + rustfmt check + clippy -D warnings
pnpm format              # Prettier + rustfmt write
pnpm contracts:generate  # Re-export ts-rs DTOs and regenerate the contract barrel
pnpm contracts:check     # Verify exported DTOs are current
pnpm agents:sync         # Regenerate GitHub/Cline/Cursor/Kilo/OpenCode adapters
pnpm agents:check        # Validate canonical agent files and generated adapters
```

On Windows, cargo prints diagnostics to stderr; a PowerShell wrapper may report exit code 1 even
when the build or tests pass. Read the actual output.

## Change workflow

1. Load the relevant skill from [`.agents/skills/`](.agents/skills/) and the closest nested
   `AGENTS.md`.
2. Read the component spec and existing tests. If the change alters a contract, data format,
   privacy boundary, or module boundary, write or update an ADR first.
3. Change Rust first: domain types, validation, application service, migrations, tests. Then
   update DTOs and regenerate contracts. Then update the frontend bridge and UI.
4. Add tests at the lowest useful layer. Persistence and revision behavior needs Rust tests;
   pure frontend logic needs Vitest; user-visible flows need Playwright.
5. Run the smallest relevant checks while iterating, then `pnpm check` before handoff.
6. Update [`WORKLOG.md`](WORKLOG.md) with what changed, what passed, what did not, and the next
   concrete action. Update [`CHANGELOG.md`](CHANGELOG.md) for user-visible changes.
7. If you stop mid-task, leave the worklog in a state another agent can resume without reading
   your whole conversation.

## Rust rules

- Keep `coauthor-core` independent of Tauri. Tauri types belong in `apps/desktop/src-tauri`.
- Preserve legacy compatibility for the Coauthor rename: accept `writer-copilot-project`,
  `writer-copilot-revision`, `writer-copilot-recovery-draft`, and `writer-copilot-archive`
  formats plus `.wcparchive` imports; migrate legacy app data and browser storage keys.
- Application services expose use cases; they do not reach into the UI.
- Validate all renderer input at the command boundary and again in the domain where it matters.
- Use parameterized SQL. Never build SQL from user strings.
- Migrations are append-only. Add a new migration; never rewrite a shipped one. Back up the
  database before applying a schema upgrade.
- All filesystem paths derived from user input must be checked for traversal.
- Tests run against real temporary SQLite databases and real project directories. Prefer
  `rstest` cases and `insta` snapshots for structured output.
- `cargo clippy --workspace --all-targets -- -D warnings` is a gate.

## Frontend rules

- TypeScript strict, functional components, no class state. Use the `@/` alias.
- Server state goes through TanStack Query and the typed bridge in `src/lib/api.ts`. Do not call
  `invoke` directly from components.
- Browser mode must not eagerly import Tauri plugins; use the dynamic-import guards in
  `src/lib/platform.ts`.
- The editor owns transient text and autosave state. Query cache owns persisted summaries.
- Preserve keyboard access, visible focus, reduced-motion behavior, and accessible names.
- Keep the editorial visual language: warm paper, ink sidebar, vermilion accents, Newsreader
  serif for prose, IBM Plex Sans for UI. Avoid generic dashboard styling.
- Do not add a state library, router, or component kit without an ADR and a measurable need.

## Contracts and IPC

The contract flow is one-way:

Rust DTOs (`crates/coauthor-core/src/dto`) → `cargo test export_bindings` → generated files in
`packages/contracts/src/generated` → `packages/contracts/src/index.ts` → typed command map in
`apps/desktop/src/lib/api.ts` → browser mock in `apps/desktop/src/lib/mock/mock-backend.ts`.

When adding a command, update all of these together:

1. Rust DTO and application service.
2. Tauri command in `apps/desktop/src-tauri/src/commands.rs` and handler registration.
3. `pnpm contracts:generate`.
4. `CommandMap` in `src/lib/api.ts`.
5. Browser mock implementation and seed data when relevant.
6. Vitest tests and, if user-facing, Playwright coverage.

DTO fields are camelCase on the TypeScript side. Counts use `u32` to avoid `bigint`. Command
failures use the `{ code, message, details? }` shape normalized by `src/lib/errors.ts`.

## Testing expectations

- Every bug fix gets a regression test.
- Revision conflicts, recovery drafts, path traversal, schema mismatch, and interrupted writes
  are high-risk areas; test them explicitly.
- Frontend tests should assert user-visible behavior, not implementation details.
- Playwright specs must reset `localStorage` so the seeded mock state is deterministic.
- Accessibility: run `pnpm test:a11y` when touching dialogs, drawers, the editor shell, or
  navigation. Do not introduce new axe violations.
- Performance: use the deterministic corpus from `pnpm fixtures:manuscript` for 130k-word
  editor work. Record measurements in the worklog.

## Worklog and handoff

[`WORKLOG.md`](WORKLOG.md) is the chronological source of truth for progress. Each entry records
date, scope, changes, verification, decisions, and next actions. A handoff must include:

- the current milestone and branch state;
- files or subsystems in flight;
- commands that passed and any that failed with the actual error;
- known limitations and deliberate deferrals;
- the next concrete step.

See [`docs/development/handoff.md`](docs/development/handoff.md) for the portable resume guide.

## Skills and roles

Use a skill when the task matches its description. Skills are instructions, not suggestions; they
encode repository-specific steps and verification.

- [`spec-change`](.agents/skills/spec-change/SKILL.md): change specifications, ADRs, and
  traceability.
- [`tauri-contract`](.agents/skills/tauri-contract/SKILL.md): add or change an IPC command.
- [`sqlite-schema`](.agents/skills/sqlite-schema/SKILL.md): migrations and persistence changes.
- [`manuscript-editor`](.agents/skills/manuscript-editor/SKILL.md): editor, autosave, revisions,
  recovery, snapshots.
- [`react-feature`](.agents/skills/react-feature/SKILL.md): frontend features and interaction
  design.
- [`test-author`](.agents/skills/test-author/SKILL.md): add or repair tests.
- [`perf-130k`](.agents/skills/perf-130k/SKILL.md): measure large-manuscript performance.
- [`agent-config`](.agents/skills/agent-config/SKILL.md): change AGENTS, skills, roles, or
  adapters.
- [`import-export`](.agents/skills/import-export/SKILL.md): M3 import/export work; read the
  preservation rules before starting.

Roles live in [`.agents/roles/`](.agents/roles/): architect, reviewer, test-engineer, and
docs-scribe. Generated adapters exist for GitHub Copilot, Cline, Cursor, Kilo Code, and OpenCode.
Freebuff reads this file and `.agents/skills` directly.

## Known limitations (current milestone)

- Windows is the only runtime-tested desktop target. Ubuntu CI and macOS build-only support are
  configured but not yet exercised as daily drivers.
- One project per window; no multi-window or multi-project workspace.
- Remaining Publication Studio production (glossary, summaries, blurb, synopsis, covers,
  interior images, embedded fonts, print profiles), character arcs, automatic world rules or
  simulations, freeform board layout, and external model or generative AI features remain
  deferred. ADR 0007 fixes the provider/consent boundary; Phase 6.1's deterministic editorial
  brief, Phase 6.2's scoped context preview, Phase 6.3's opt-in local assistant, Phase 6.5's
  cited advisory notes, Phase 6.6's prose/style checks, Phase 6.7's creative analysis, Phase
  6.8's offline research workspace, Phase 8.1's Publication Studio export and preflight, and
  Phase 8.2's book matter and generated contents are delivered. Phase 6.3 adds only an author-triggered local model runtime
  over loopback plain HTTP (ADR 0040); external providers and automatic model calls do not
  exist. Research URLs are citation text only and are never fetched. No secrets are stored in
  project data or archives.
- The project tree supports books, chapters, and one level of nested documents. Archival,
  restore, chapter split, and keyboard-accessible up/down ordering exist; drag-and-drop and
  multi-level nesting are not implemented. Project rename, duplicate, archive/restore, and
  relocation exist in the Project desk.
- Search indexes committed text only. It is literal lexical search with optional phrase,
  whole-word, and match-case rules, revision scopes, and linked-record filters; it is not
  semantic. Global record search is a separate read-only lookup over active structured records.
- Import supports TXT, Markdown, and DOCX locally; one file becomes one chapter. Export supports
  Markdown, TXT, deterministic DOCX, deterministic PDF with built-in Times fonts, and
  deterministic EPUB 3; `.coauthorarchive` export/import covers local portability. PDF includes
  optional dedication, generated contents with page numbers, acknowledgments, and about the
  author, with built-in Times fonts, but has no embedded fonts, images, or print profiles; EPUB
  includes matching matter, navigation entries, and a visible contents page, with no images,
  embedded fonts, or blurb/synopsis. Multi-document import is not implemented.
- Revision diff is paragraph-level and bounded; it is a comprehension aid, not a merge tool.
- The browser preview mock is not a persistence guarantee. It exists for design work and tests.
- Native desktop smoke tests (WebdriverIO/tauri-driver) are documented but not implemented.

## Definition of done

- The relevant specification and ADR are updated.
- Rust contracts, generated TypeScript, bridge, mock, and UI agree.
- Tests cover the behavior and the high-risk failure mode.
- `pnpm check` passes, and `pnpm test:e2e` passes for user-visible flows when feasible.
- `WORKLOG.md` and `CHANGELOG.md` are current.
- No secrets, local paths, generated junk, or unreviewed network calls are committed.

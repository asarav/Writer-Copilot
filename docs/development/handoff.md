# Development handoff

This guide lets a fresh clone, a different model, or a different agent harness resume work
without the prior conversation. The chronological record lives in [`WORKLOG.md`](../../WORKLOG.md);
decisions live in [`docs/adr`](../adr/README.md).

## Current state

Milestones M0–M3, Phases 2.1–3.6, 4.1–4.5, 5.1–5.4, 6.1–6.3, 6.5–6.8, the 2026-12-16 product
gap slices (ADR 0034–0037, schema 22; ADR 0040, schema 23), Phase 8.1 Publication Studio
export and preflight (ADR 0045, schema 28), and Phase 8.2 book matter and generated contents
(ADR 0047, schema 29) are implemented:

- engineering foundation (Tauri 2, Rust, React, tooling, agent harness);
- project lifecycle (manifest, lock, SQLite, create/open/close/recent, health, backup);
- writing core (books/documents, Tiptap editor, autosave recovery drafts, append-only revisions,
  snapshots, restore, paragraph diff);
- M2.1 tree and editor basics (document archival/restore, keyboard-accessible ordering,
  find/replace);
- M3 import/export and source-grounded search (offline literal search over committed revisions
  with revision scopes and exact source jumps, TXT/Markdown/DOCX import with preserved originals,
  deterministic Markdown/TXT export);
- Phase 2.1 narrative entities and evidence (entity kinds, aliases, ambiguous names, facts,
  review states, revision-anchored evidence, stale warnings, and an Entities drawer);
- Phase 2.2 author-entered relationships (directed and symmetric links, dedicated relationship
  evidence, review reset and terminal supersede, archive, and the Relationships section);
- Phase 2.3 narrative structure (nested frames, default objective frame, story timelines and
  branches, archive rules, legacy seed records, and the Narrative structure view);
- Phase 2.4 scenes and events (committed scene anchors, events, participant and scene links,
  shared evidence, independent order axes, review reset and terminal supersede, archive, and the
  Scenes & events drawer);
- Phase 2.5 static world records (location hierarchy, organization profiles and seat locations,
  summary and details, founded and dissolved labels, shared evidence, review, archive, and the
  World profile section);
- Phase 2.6 authorial style profile (one local author-entered profile with audience, genres, point
  of view, tense, distance, voice notes, preferences, avoid list, and boundaries);
- Phase 3.1 entity mentions (deterministic name and alias matches over committed blocks, review
  queue, exact source jump, and terminal reject);
- Phase 3.2 scene and event proposals (deterministic structural scenes and cue-and-verb events,
  editable review, atomic confirmation, and terminal reject);
- Phase 3.3 dialogue attribution (quoted speech, local speech-tag rules, candidate and ambiguous
  speakers, optional addressee, review with correction, exact quote jump, and stored skipped
  counts);
- Phase 3.4 source-grounded search (literal terms, phrase, whole-word and match-case options;
  current, historical, and all revision scopes; linked-record filters; stable grouped results;
  exact block and scalar-range jump; stale-revision detection; read-only historical viewer);
- Phase 3.5 shared review queue (one read model over mentions, scene and event proposals, and
  dialogue; shared status words; kind, status, chapter, and age filters; independent counts;
  existing review dialogs; exact source jump and return);
- Phase 3.6 continuity analysis (deterministic fact-value, scene/event-location, and
  participant-double-booking findings over confirmed records; both-side passages; terminal
  confirm or dismiss that survives rescans; stale records and passages);
- Phase 4.1 character profiles and states (one author-entered enduring profile per active
  character with summary, temperament, values, motivations, fears, strengths, weaknesses,
  behavior patterns, speech profile, physical expression, and social behavior; multiple
  time-varying states with kind, label, details, active frame, optional active timeline and
  event, time and validity labels, archive, shared evidence, stale warnings, and the Character
  profile and States over time sections);
- Phase 4.2 character knowledge and reader reveals (author-entered knowledge records with active
  character knower, claim, stance, accuracy, required active frame, optional active timeline and
  event, time and validity labels, review reset, terminal supersede, archive, shared evidence,
  deterministic conflict warnings, and exact normalized-claim matching; reader reveals anchored
  to committed blocks with snapshot excerpts, fail-closed staleness, explicit re-anchoring, and the
  Knowledge and beliefs section and Reveals tab);
- Phase 4.3 world state transitions and consequences (author-entered prior and new state changes
  for active locations and organizations triggered by active events, immediate and delayed
  timing, category, directness, basis, certainty, validity labels, review reset, terminal
  supersede, archive, shared evidence, deterministic history ordering, and the World state
  history and World consequences surfaces, schema version 16);
- Phase 4.4 world rules and social responses (author-entered scoped world rules with exceptions,
  interpretations, and shared evidence; the Project dialog **World rules** tab with a sticky
  status filter bar; faction and social responses on Event and
  organization/location/group/institution records; and read-only advisory Rule notes on
  rule-based world changes; ADR 0028, schema version 17);
- Phase 4.5 meaning records and canon review (author-entered themes, motifs, thematic statements,
  tonal intent, and emotional beats with grouped chapter/scene/event targets and shared evidence
  in the **Themes & tone** Project tab; a read-only **Canon overview** at the top of the
  **Review** tab with issue/category filters, grouped items, surface navigation, and source
  jumps with **Back to canon**; ADR 0029, schema version 18);
- Phase 5.1 visual library foundation (local PNG/JPEG/WebP imports with magic-byte, 12 MiB, SHA-256,
  and atomic storage checks under `assets/images/<asset-id>/`; provenance; lifecycle canon
  approval; independent publication-rights review; active-only entity links with archived labels;
  six commands and generated contracts; read-only content with missing-file handling; browser-mock
  schema 18→19 migration and deterministic sample assets; and the **Visuals** Project tab after
  **Themes & tone**, making ten scrollable tabs; ADR 0030, schema version 19);
- Phase 5.2 derived story graph and timeline (read-only `get_story_map` over active entities, saved
  relationships, scenes, events, frames, and timelines with deterministic output and no stored
  layout; **Narrative structure** sections **Story graph** default, **Timeline**, and **Frames &
  timelines** with filters/search, keyboard graph nodes, inspector, record/source navigation,
  explicit **No order set** group, scene/event and relationship table fallbacks; pre-mutation
  Visuals search, publication-rights filtering, required Title hint, standalone Save note, and
  preview error retry; ADR 0031, schema unchanged at 19, VZ-003 in progress);
- Phase 5.3 visual canon boards and mood boards (schema 20 `visual_boards` and `visual_board_items`;
  eight typed commands; mock parity and seeded canon/mood demo boards; **Visuals** Library/Boards
  studio with ordered group sections, Standard/Wide/Tall sizes, item notes, explicit
  **Exploratory · Not canon approved** markers, canon approval warnings, archived/unavailable
  labels, keyboard actions, confirmed deletion, and create/edit/add dialogs; compact Visuals
  filter selects and updated shortcut guide wording; ADR 0032, schema version 20);
- Phase 6.3 opt-in local assistant (schema 23 `project_assistant_settings`, `intelligence_runs`,
  and `intelligence_suggestions`; app-level settings and per-project permission; loopback plain
  HTTP only; bounded streaming runs with cancel/timeout/budget limits; seven versioned templates;
  **Local assistant** settings dialog from Project desk Overview and Context preview; untrusted
  **Local draft** panel with Copy and Dismiss only; mock parity and Rust/mock/RTL/Playwright/axe
  coverage; ADR 0040);
- Phase 5.4 structured-data location maps (schema 21 `location_map_placements` for optional region
  overrides; three typed commands; mock parity, schema 20→21 migration, and seeded profiles for
  Saltmere, The Harbour Office, and the added child location **The Inland Road**; **Map** as the
  fourth **Narrative structure** section with derived or author-overridden regions, roving
  keyboard focus, within-region connectors, inspector with linked organizations, scenes, events,
  transitions, and evidence, table fallback, region dialog, source return to Map, and list-first
  760×900 layout; ADR 0033, VZ-003 completes);

Coauthor is desktop-only for power-user writers. Phone-width layouts, touch-first or
phone-specific UI, and mobile runtime support are out of scope and are not defects. A 760×900
check is a small desktop-window check, not a mobile target. Small desktop windows must still keep
dialogs and drawers usable.

Phase 2.1 is committed as `c907fef`. Phases 2.2 and 2.3 are committed and pushed as `7fa7d26`;
ADR 0014, ADR 0015, schema versions 4 and 5 are in place. Phase 2.4 is delivered with ADR 0016 and
schema version 6. Phase 2.5 is delivered with ADR 0017 and schema version 7. Phase 2.6 is delivered
with ADR 0018 and schema version 8. Phase 3.1 is delivered with ADR 0019 and schema version 9:
deterministic entity mentions with a review queue. Phase 3.2 is delivered with ADR 0020 and schema
version 10: deterministic scene and event proposals with a review queue. Phase 3.3 is delivered
with ADR 0021 and schema version 11: deterministic dialogue attribution with speaker/addressee
review and exact source jump. Phase 3.4 is delivered with ADR 0022 and schema version 12:
source-grounded lexical search with revision scopes, linked-record filters, exact source jump,
and a read-only historical viewer. Phase 3.5 is delivered with ADR 0023 and no schema change: a
shared read-model review queue over mentions, proposals, and dialogue. Phase 3.6 is delivered with
ADR 0024 and schema version 13: deterministic continuity analysis over confirmed facts, scenes,
and events, with reviewed survival and stale sources. Phase 3 is complete. Phase 4.1 is delivered
with ADR 0025 and schema version 14: author-entered character profiles and time-varying states
in the Entities drawer. Phase 4.2 is delivered with ADR 0026 and schema version 15: author-entered
character knowledge, deterministic conflict warnings, and reader reveals anchored to committed
blocks in the Entities drawer and Project dialog. Phase 4.3 is delivered with ADR 0027 and schema
version 16: author-entered world state transitions and event consequences with explicit review,
evidence, and the World state history and World consequences surfaces. Phase 4.4 is delivered with
ADR 0028 and schema version 17: author-entered scoped world rules with exceptions,
interpretations, and evidence; the Project dialog **World rules** tab; faction and social
responses on Event and organization/location/group/institution records; and read-only advisory
rule notes on rule-based world changes. Phase 4.5 is delivered with ADR 0029 and schema version
18: author-entered meaning records in the **Themes & tone** tab and read-only canon review in the
**Review** tab with exact source jumps and surface navigation. Phase 4 is complete; the closed
outline is in [`phase-4-rest-plan.md`](../planning/phase-4-rest-plan.md). Phase 5.1 is delivered
with ADR 0030 and schema version 19: local visual assets, provenance, independent publication
rights, entity links, and the **Visuals** Project tab. Phase 5.2 is delivered with ADR 0031 and
no schema change: read-only `get_story_map`, the **Narrative structure** Story graph/Timeline/
Frames & timelines switcher, accessible tables, and navigation back to existing records; VZ-003
is in progress and TP-004/TP-005 remain deferred. Phase 5.3 is delivered with ADR 0032 and schema
version 20: visual canon and mood boards in the **Visuals** Library/Boards studio, eight commands,
mock parity, explicit exploratory markers, accessible ordered layout, and confirmed audited
deletion. Phase 5.4 is delivered with ADR 0033 and schema version 21: structured-data location
maps in the **Narrative structure** **Map** section, three commands, mock parity and demo seed,
region inheritance and overrides, accessible schematic/table/inspector/dialog, and source return;
VZ-003 completes and Phase 5.5 retrieved image providers remain deferred. The product gap slices
are delivered in [`product-gap-plan.md`](../planning/product-gap-plan.md): `.coauthorarchive`
export/inspect/import with checksums, migration backup, no overwrite, and missing-file handling;
deterministic DOCX export from committed reading order (ADR 0034); deterministic offline
editorial signals in schema 22 with the Review-tab surface and honest no-AI copy (ADR 0035);
read-only global record search in Go to plus the Start here card and Terms glossary; batch review
with per-item outcomes and normal plus batch audit (ADR 0036); and project rename, duplicate,
archive/restore, relocation, and chapter split at a top-level block boundary (ADR 0037). Phase 6.1
delivers the deterministic read-only editorial brief in Project desk Overview (ADR 0038, no
schema change, no provider calls). Phase 6.2 delivers the scoped deterministic context preview
in **Review** → **Context preview** (ADR 0039, no schema change, no provider calls). Phase 6.3 is
delivered in [`phase-6.3-plan.md`](../planning/phase-6.3-plan.md): opt-in loopback-only local
assistant with schema 23 provenance, versioned templates, a **Local assistant** settings
dialog, and an untrusted **Local draft** panel with Copy and Dismiss only (ADR 0040). Phase 6.5 is
delivered in [`phase-6.5-plan.md`](../planning/phase-6.5-plan.md): schema 24 cited advisory notes
with fail-closed manuscript/record anchors, structured output, **Review → Advisory
notes** decisions, and no automatic edits (ADR 0041). Phase 6.6 is delivered in
[`phase-6.6-plan.md`](../planning/phase-6.6-plan.md): schema 25 deterministic cliché and
repeated-phrase signals (ruleset v2) and the version 3 **Check prose and style** template with
cited advisory notes (ADR 0042). Phase 6.7 is delivered in
[`phase-6.7-plan.md`](../planning/phase-6.7-plan.md): schema 26 bounded creative fields and
version 4 **Explore creative angles** and **Suggest story directions** templates with citations,
uncertainty, and alternatives in **Review → Advisory notes** (ADR 0043). Phase 6.8 is delivered
in [`phase-6.8-plan.md`](../planning/phase-6.8-plan.md): schema 27 offline research sources,
notes, source links, and active record links in the eleventh **Research** Project tab with
**Notes** and **Sources** sections, search/filters, Copy note/citation, archive only, and
citation-text-only URLs (ADR 0044). Phase 8.1 is delivered in
[`phase-8.1-plan.md`](../planning/phase-8.1-plan.md): schema 28 publication profile,
**Publication studio** in Project desk Overview with metadata/layout fields and preflight,
deterministic local PDF and EPUB 3 export with explicit warnings, and PDF/EPUB options in the
header Export dialog (ADR 0045); the same-session browser audit fixes cover Research dialog
footers and hints, certainty and **Show source** wording, `/` search focus, and header title
truncation. ADR 0007 fixes the provider/consent boundary and enables no external provider;
later external provider slices are planned in
[`phase-6-rest-plan.md`](../planning/phase-6-rest-plan.md). The game-story toolchain direction
is recorded in [`game-story-toolchain-plan.md`](../planning/game-story-toolchain-plan.md) and
ADR 0046: no runtime change yet; read-only JSON story-graph and AI-ready Markdown exports are the
first planned slice, followed by a schema ADR for arcs, world flags, and life/death rules, then
`.ink`/`.yarn`/CSV interchange with source-preserving re-import and optional BYOK providers
gated by Phase 6.4. Phase 8.2 is delivered in
[`phase-8.2-plan.md`](../planning/phase-8.2-plan.md): schema 29 bounded dedication,
acknowledgments, and about the author; contents toggle; generated PDF contents with printed
page numbers; EPUB visible contents and matter documents; preflight contents check; inline
saved status replacing the studio toast (ADR 0047). Remaining Publication Studio production
(blurb/synopsis, summaries, custom matter ordering, covers, images, embedded fonts, print
profiles, export history), freeform board layout, external model or generative AI, and native
Windows smoke/performance CI remain deferred and are ordered in `phase-8.2-plan.md`. See
[`docs/planning/product-assessment.md`](../planning/product-assessment.md) and
[`docs/planning/deferred-work.md`](../planning/deferred-work.md).

## Next actions

1. Keep the CI browser job and the `Nightly UI` workflow green. Nightly runs start at 04:17 UTC.
2. Keep the delivered product gap slices, Phase 6.1 editorial brief, Phase 6.2 context preview,
   Phase 6.3 opt-in local assistant, Phase 6.5 cited advisory notes, Phase 6.6 prose/style
   checks, Phase 6.7 creative analysis, and Phase 6.8 offline research workspace stable, and
   follow the remaining triggers in [`docs/planning/deferred-work.md`](../planning/deferred-work.md):
   keep external provider work (Phase 6.4) behind a recorded human license/privacy review, ADR
   0007 consent, and a separate plan, keep Publication Studio export/preflight and book matter
   stable and plan slice 8.3 (blurb/synopsis, then covers, print profiles, and export history)
   with its own ADR, defer board image/PDF export to the Publication Studio image pipeline, freeform board
   layout behind a layout ADR, and native Windows smoke/performance CI to a dedicated runner. Keep Phase 5.5 retrieved image providers and VZ-004/VZ-005 deferred until
   their triggers.
3. Keep mention, extraction, dialogue, and continuity scans explicit. They never run on open,
   typing, autosave, or commit.
4. For game-story work, follow [`game-story-toolchain-plan.md`](../planning/game-story-toolchain-plan.md)
   and ADR 0046: keep canonical data in SQLite and revision files, add deterministic checks before
   AI, keep BYOK providers under ADR 0007, and write the mapping or schema ADR before code.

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
pnpm test:rust           # cargo test --workspace (585 pass, 1 ignored)
pnpm test:web            # Vitest (246 tests across 55 files)
pnpm test:e2e            # Playwright flows (113 pass, 1 opt-in perf skip)
pnpm test:a11y           # Playwright + axe (34 checks, reduced motion)
pnpm contracts:check     # generated DTO freshness (302 types)
pnpm agents:check        # generated agent adapter freshness and links
pnpm perf:aggregate      # summarize the last five 130k baseline runs
```

The performance baseline is opt-in:

```sh
pnpm fixtures:manuscript
PERF_BASELINE=1 pnpm --filter @coauthor/desktop exec playwright test e2e/perf.spec.ts
pnpm perf:aggregate
```

## CI status

The latest pushed `main` commit and its five required jobs (Web and tooling, Browser and
accessibility, Rust core, Windows compile and tests, macOS build-only) are recorded in
[`WORKLOG.md`](../../WORKLOG.md). The browser job installs Chromium, runs the full Playwright
suite, and uploads the report on failure. `Nightly UI` remains separate from the five required
jobs. Check with:

```sh
curl -sS "https://api.github.com/repos/asarav/Writer-Copilot/actions/runs?branch=main&per_page=100"
```

On Windows PowerShell, cargo writes diagnostics to stderr and the wrapper can report exit code 1
even when tests pass. Read the final test summary.

If Playwright is missing a browser:

```sh
pnpm --filter @coauthor/desktop exec playwright install chromium
```

## Where things live

```text
crates/coauthor-core/
  src/domain/            IDs, errors, manifest, manuscript validation, hashing,
                         TXT/Markdown parsing and rendering
  src/application/       project, manuscript, tree, search, and import/export use cases
  src/infrastructure/    SQLite pool/migrations, atomic files, revision store, DOCX reader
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
  → ProjectService / ManuscriptService in coauthor-core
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
Find/replace lives in `src/lib/find-replace.ts` and `find-replace-bar.tsx`; it deliberately does
not match across inline mark boundaries.

### Change review

The shared review queue follows ADR 0023. It is a read model over the mention, proposal, and
dialogue tables; do not add a second review table or write path. Keep the shared status mapping,
counts independent of the status filter, and full type-specific payloads in sync. The UI is
`review-queue-view.tsx`; the browser mock is `src/lib/mock/review-queue.ts`.

### Change continuity

Continuity findings follow ADR 0024 and schema 13. Rules live in `domain/continuity.rs`, the
scan/list/resolve service in `application/continuity.rs`, DTOs in `dto/continuity.rs`, and the
browser mock in `src/lib/mock/continuity.ts`. Scans write only open findings, confirmed and
dismissed findings survive rescans, and list reads recompute both sides and fail-closed stale
passages. The UI is `continuity-view.tsx` with `continuity-finding-card.tsx`,
`continuity-review-dialog.tsx`, and `continuity-model.ts`. Never let a scan or review write facts,
scenes, events, or manuscript text.

### Change character profiles and states

Character profiles and states follow ADR 0025 and schema 14. Rules live in
`domain/character_profiles.rs`, the service in `application/character_profiles.rs`, DTOs in
`dto/character.rs`, and the browser mock in `src/lib/mock/characters.ts`. The UI is
`character-profile-section.tsx` with `character-dialogs.tsx` and `character-model.ts`. Profiles
are one per active character and have no review or archive yet. States require an active
character, frame, and optional active timeline and event from the same project, list in stable
time order, and become read-only when archived. Evidence uses the shared evidence table and
fail-closed staleness rules. Writes never change manuscript text, facts, relationships, scenes,
events, world profiles, frames, or timelines.

### Change location maps

Location maps follow ADR 0033 and schema 21. Rules live in `domain/location_maps.rs`, the service
in `application/location_maps.rs`, DTOs in `dto/location_maps.rs`, and the browser mock in
`src/lib/mock/location-map.ts`. `location_map_placements` stores optional region overrides only;
effective regions derive from the explicit override, nearest ancestor, or root location name,
and clearing restores derivation. Reads include active profiles, hierarchy, seated
organizations, scenes, events, transitions, and evidence. Writes never change source records,
fetch map tiles, geocode, or store coordinates. The UI is `location-map-view.tsx` with its
schematic, inspector, table, region dialog, and model under `features/workspace/`. Keep the
**Map** section inside **Narrative structure**; Phase 6.8 later adds the eleventh **Research** tab.

### Change character knowledge and reveals

Character knowledge and reader reveals follow ADR 0026 and schema 15. Rules live in
`domain/knowledge.rs`, the service in `application/character_knowledge.rs`, DTOs in
`dto/knowledge.rs`, and the browser mock in `src/lib/mock/knowledge.ts`. The UI is
`character-knowledge-section.tsx`, `knowledge-dialogs.tsx`, `knowledge-model.ts`, and
`reader-reveals-view.tsx`. Knowledge records require an active character knower and active frame,
with optional active timeline and event; edits reset review, `superseded` is terminal, and
deterministic same-claim conflicts stay visible. Reader reveals anchor to committed blocks with
fail-closed staleness and never re-anchor on read; editing a stale reveal requires explicit
current-block selection. Matching is exact normalized-claim equality only. Writes never change
manuscript text or other narrative records.

### Change search

Search is derived from committed revisions only and follows ADR 0022. Update `domain/search.rs`
and `application/search.rs`, keep `search_blocks` and `search_indexed_revisions` rebuildable,
compute literal matches from raw block text, and test stale-index recovery, archived documents,
revision scopes, and linked-record filters. The UI is `search-panel.tsx` with
`search-historical-dialog.tsx`; the browser mock lives in `src/lib/mock/search.ts` and scans
committed revision content directly.

### Change import or export

Read ADR 0010 first. Import copies the original into `imports/<id>/`, parses locally, and creates
the initial revision through the normal commit service with reason `import`. Export reads
committed revisions only and writes atomically into `exports/`. Keep conversion warnings explicit;
never drop unsupported content silently.

### Change the interface

Use the `react-feature` skill. Keep the editorial visual language. Add loading/empty/error states
and verify with axe, keyboard navigation, and small desktop windows (for example 760×900; not a
mobile target).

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

## Coauthor rename compatibility

The product was renamed from Writer Copilot to Coauthor. Existing local data stays accessible:

- **App data:** the identifier is `com.coauthor.desktop`. On startup, if the new app-data
  directory has no `state.json` and the legacy `com.writercopilot.desktop` directory exists,
  `state.json` (recent projects and local assistant settings) is copied into the new directory.
  The legacy directory is left in place.
- **Project folders:** new projects default to `Documents/Coauthor`. Existing projects stay at
  their original paths and remain available through the migrated recent list or the folder picker.
- **Project files:** new manifests use `coauthor-project`, revisions use `coauthor-revision`, and
  recovery drafts use `coauthor-recovery-draft`. Legacy `writer-copilot-*` formats are accepted;
  manifests normalize to the new format on load. The lock file is `.coauthor.lock`; legacy
  `.writer-copilot.lock` files are ignored.
- **Archives:** new exports use `.coauthorarchive` and `coauthor-archive`. Legacy `.wcparchive`
  archives with `writer-copilot-archive` and legacy project manifests remain inspectable and
  importable; the archive picker lists both extensions.
- **Browser preview and UI storage:** keys moved from `writer-copilot*` to `coauthor*`
  (`coauthor.mock.v1`, `coauthor:last-document:*`, `coauthor:start-here-dismissed:*`,
  `coauthor.visuals-selected-board`, `coauthor.e2e`). `migrateLegacyStorage()` runs at startup
  and on mock load, copies a legacy value when the new key is absent, and removes the legacy key.
- **GitHub repository:** the remote URL remains `asarav/Writer-Copilot` until the repository is
  renamed separately.

## Troubleshooting

- **`ERR_PNPM_NO_MATCHING_VERSION`** — the requested package version may not exist. Check the
  registry and adjust the version deliberately.
- **Vite port in use** — the dev server is strict on port 1420. Stop the other process.
- **Tauri command not found** — check the function is registered in `generate_handler!` and in
  `CommandMap`; regenerate contracts if the DTO changed.
- **Browser preview shows old data** — clear `localStorage` key `coauthor.mock.v1`; legacy
  `writer-copilot.mock.v1` data is migrated automatically on load.
- **Project locked** — another process owns `.coauthor.lock`. Confirm no Coauthor
  window is open before removing a stale lock manually; prefer the health diagnostics. Legacy
  `.writer-copilot.lock` files are ignored.
- **Unsupported schema** — the project is newer than this build. Do not downgrade or edit the
  manifest; use a compatible build or a backup.
- **Playwright cannot start** — ensure Chromium is installed and port 1420 is free; the config
  reuses an existing server locally.
- **PowerShell exit code 1 with passing tests** — cargo writes to stderr; inspect the summary.
- **Generated contract mismatch** — run `pnpm contracts:generate`, commit the result, and verify
  the bridge and mock.
- **Search returns nothing** — the index is derived. Run “Rebuild index” in the search panel, or
  check that the chapter has a committed revision. Drafts are not indexed.
- **Import warning** — warnings are expected for DOCX tables, numbering, images, links, underline,
  and headings below level three. The original source is kept under `imports/`.
- **Import or export denied** — the project folder must be writable. Imports copy into the project;
  exports write into `exports/`.

## Definition of a clean handoff

- The working tree state is described, including uncommitted files.
- The last commands run and their results are recorded in `WORKLOG.md`.
- Known failures and deferred work are explicit.
- The next action is concrete and small enough to start without re-reading the whole history.

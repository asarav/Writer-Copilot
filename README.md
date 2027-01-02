# Coauthor: The Fiction Writer's Creative Environment

A local-first, open-source creative environment for fiction writers. The product supports the complete creative lifecycle: developing an idea, writing and revising a manuscript, understanding and visualizing a fictional world, evaluating creative and literary execution, preparing a book for publication, and eventually supporting marketing and series development.

## Screenshots

Screenshots use the seeded demo project in the browser preview.

| Writing workspace                                                                                                         | Story graph                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| ![Writing workspace with the manuscript sidebar, chapter editor, and save status](docs/screenshots/writing-workspace.png) | ![Story graph in Narrative structure with a selected location and its connections](docs/screenshots/story-graph.png)                          |
| **Timeline**                                                                                                              | **Map**                                                                                                                                       |
| ![Timeline in Narrative structure with ordered rows and selected scene details](docs/screenshots/timeline.png)            | ![Location map grouped by region with a selected location and linked records](docs/screenshots/map.png)                                       |
| **Visuals library**                                                                                                       | **Visual canon board**                                                                                                                        |
| ![Visuals library showing local assets with separate canon and publication-rights states](docs/screenshots/visuals.png)   | ![Visual canon board with grouped cards and a selected asset preview](docs/screenshots/boards.png)                                            |
| **Mood board**                                                                                                            | **Project desk**                                                                                                                              |
| ![Mood board with an exploratory marker and a selected asset preview](docs/screenshots/boards-mood.png)                   | ![Project desk Overview with the Start here card, health check, archive, and lifecycle actions](docs/screenshots/project-desk.png)            |
| **Review and editorial signals**                                                                                          |                                                                                                                                               |
| ![Review tab with the shared review queue and deterministic editorial signals](docs/screenshots/review-tab.png)           | ![Local draft panel with template choice, untrusted cited draft, saved-note handoff, and recent drafts](docs/screenshots/local-assistant.png) |

## Implementation status

The repository currently implements the **M0–M3 foundation, Phases 2.1–3.6, 4.1–4.5, 5.1–5.4,
the 2026-12-16 product gap slices, Phase 6.1 deterministic editorial brief, Phase 6.2 scoped
context preview, Phase 6.3 opt-in local assistant, Phase 6.5 cited advisory notes, Phase 6.6
prose/style checks, Phase 6.7 context-grounded creative analysis, Phase 6.8 offline research
workspace, Phase 8.1 Publication Studio export and preflight, and Phase 8.2 book matter and
generated contents**:

- **Engineering base:** Tauri 2, Rust core, React 19, TypeScript strict, Vite, Tailwind CSS v4,
  Tiptap/ProseMirror, typed IPC contracts, tests, and a cross-tool agent harness.
- **Project lifecycle:** create, open, close, recent projects, project manifest and lock, SQLite
  metadata, migrations, pre-migration backup, and health diagnostics.
- **Writing core:** books and chapters, autosave recovery drafts, append-only revision files,
  stale-revision conflict detection, named snapshots, restore-as-new-revision, and paragraph-level
  comparison.
- **Tree and editor basics:** document archival and restore, keyboard-accessible chapter and
  scene reordering, and in-editor find/replace.
- **Search:** source-grounded, offline literal search over committed revisions with optional
  exact-phrase, whole-word, and match-case rules, current/historical/all revision scopes,
  linked-record filters, stable grouped results, exact block and character-range jumps, a
  read-only historical viewer, and a rebuildable derived index.
- **Import/export and archives:** TXT, Markdown, and DOCX import with original-source
  preservation and explicit conversion warnings; deterministic Markdown, TXT, DOCX, PDF, and
  EPUB 3 export from committed reading order; portable `.coauthorarchive`
  export/inspection/import with SHA-256 checks, staged migration with a pre-migration backup, no
  overwrite, and missing-file reconciliation.
- **Narrative knowledge:** author-entered entities, aliases that preserve ambiguity, facts,
  directed and symmetric relationships, nested frames, story timelines and branches, scenes tied
  to committed manuscript blocks, events, static location and organization world profiles, one
  local project style profile, review states, and evidence anchored to committed revisions.
  Superseded records are terminal and stale anchors stay visible.
- **Narrative extraction:** deterministic entity mentions, scene/event proposals, and dialogue
  attribution over committed chapters, each with a review queue, exact source jump, and explicit
  terminal reject. Dialogue review supports a speaker, optional addressee, correction, and
  ambiguity-preserving candidates. Extraction never overwrites author-entered records, and no
  model call is used.
- **Shared review queue and batch review:** one read-model queue over mentions, scene and event
  proposals, dialogue, and editorial signals, with shared status words, kind/status/chapter/age
  filters, independent counts, existing review dialogs, and source return. The queue and
  Continuity support batch actions with per-item outcomes, skip reasons, and normal plus batch
  audit events.
- **Continuity analysis:** deterministic findings over confirmed facts, linked scenes and events,
  and shared event participants; both sides with source passages; terminal confirm or dismiss
  that survives rescans; stale sources disabled; no model call and no canon edits.
- **Character profiles and states:** one author-entered enduring profile per active character
  (temperament, values, motivations, fears, strengths, weaknesses, behavior patterns, speech,
  physical expression, and social behavior) and multiple time-varying states with kind, details,
  active frame, optional active timeline and event, time and validity labels, archive, shared
  evidence, stale warnings, and exact source jumps.
- **Character knowledge and reader reveals:** author-entered knowledge records with stance,
  accuracy, frame, optional timeline and event, time and validity labels, review states, archive,
  shared evidence, deterministic conflict warnings, and exact normalized-claim matching to reader
  reveals; reveals anchored to committed manuscript blocks with snapshot excerpts, fail-closed
  staleness, explicit re-anchoring, and a Project dialog **Reveals** tab. Knowledge lives in the
  Entities drawer **Knowledge and beliefs** section for character entities only.
- **World state transitions and consequences:** author-entered prior and new state changes for
  active locations and organizations triggered by story events, with immediate or delayed timing,
  category, directness, basis, certainty, validity labels, review, archive, shared evidence,
  deterministic history order, **World state history** in the Entities drawer, and **World
  consequences** on each Event record. Static world profiles stay unchanged and nothing cascades
  automatically.
- **World rules and social responses:** author-entered, local, deterministic scoped rules with
  exceptions, interpretations, shared evidence, review and archive; advisory **Rule note** hints on
  rule-based world changes only; and faction or social responses on Event records and
  organization/location/group/institution records. Rules are never evaluated automatically and
  suggestions never change records. ADR 0028 and schema 17 cover this slice.
- **Meaning records and canon review:** author-entered themes, motifs, thematic statements, tonal
  intent, and emotional beats with kind, statement, certainty, labels, frame/timeline/validity
  context, grouped chapter/scene/event targets, review, archive, and shared evidence in the
  **Themes & tone** Project tab. A read-only **Canon overview** at the top of the **Review** tab
  summarizes unreviewed, deferred, stale-evidence, open-continuity, and knowledge-conflict items
  and opens each item's existing surface or source passage. No model interpretation, automatic
  theme detection, or second canon write path exists. ADR 0029 and schema 18 cover this slice.
- **Visual library foundation:** local PNG/JPEG/WebP imports with magic-byte validation, 12 MiB
  cap, SHA-256 hashing, and atomic storage under `assets/images/<asset-id>/`; provenance and
  entity links; lifecycle visual canon approval kept separate from publication-rights clearance;
  read-only preview content with missing-file handling and preview-error retry; and the
  **Visuals** Project tab with text search across titles/descriptions/provenance/linked entities,
  type/publication-rights/canon filters with counts, gallery cards, detail, standalone **Save
  note**, import, and edit dialogs with visible required Title hints. No external requests,
  retrieval, or generation exist. ADR 0030 and schema 19 cover this slice.
- **Derived story graph and timeline:** a read-only `get_story_map` snapshot over active entities,
  saved relationships, scenes, events, frames, and timelines with deterministic ordering and no
  schema change. **Narrative structure** has **Story graph** (default), **Timeline**, and **Frames
  & timelines** sections: deterministic keyboard-accessible graph nodes, connection buttons, a
  relationship table fallback, entity/relationship/frame/timeline filters and search; timeline
  story/reveal/manuscript axes, scope/frame/timeline/search filters, ordered rows, an explicit
  **No order set** group, and scene/event tables; inspector details with record navigation and
  evidence source jumps. Only saved relationships are drawn; chronology is not treated as cause.
  ADR 0031 covers this slice with schema unchanged at 19.
- **Visual canon and mood boards:** author-curated boards in the **Visuals** studio, which now
  switches between **Library** (default) and **Boards** without adding another Project tab.
  Boards arrange local visual assets and entity, scene, event, or meaning-record cards into
  optional named groups with ordered slots, Standard/Wide/Tall sizes, and item notes. Visual canon
  boards accept only canon-approved assets; mood boards accept exploratory assets and mark every
  non-approved one **Exploratory · Not canon approved**. Archived and missing targets stay labeled,
  card actions are keyboard accessible (Move earlier/later, Edit item, Remove, View asset), and
  board deletion is confirmed and never changes referenced records. Library filters use compact
  **Type**, **Rights**, and **Canon** selects with counts. ADR 0032 and schema 20 cover this slice;
  causal/plotline models and retrieved providers remain later Phase 5 work.
- **Structured-data location maps:** **Map** is the fourth **Narrative structure** section beside
  **Story graph**, **Timeline**, and **Frames & timelines**, keeping eleven Project tabs. Active
  locations are grouped into regions derived from explicit author overrides, nearest ancestor
  regions, or the root location name; descendants inherit unless they override, and clearing an
  override restores derivation. The schematic uses focusable location buttons with roving
  arrow/Home/End focus and Enter selection, within-region parent connectors, search (`/`), Region
  and profile/review filters, an inspector with parent/children, seated organizations, scenes,
  events, transitions, evidence source jumps, **Edit region**, **Open location**, **Open scene**,
  and **Open event**, and a full table fallback. The region dialog offers existing-region
  suggestions, inline validation, `Ctrl/Cmd+Enter`, Escape, and focus return. Source jumps return
  to **Map**. Schema 21 `location_map_placements` stores optional region overrides only; three
  typed commands are audited and never edit entities, profiles, scenes, events, transitions, or
  the manuscript. No map tiles, geocoding, coordinates, drag placement, or external requests
  exist. ADR 0033 and [`phase-5.4-plan.md`](docs/planning/phase-5.4-plan.md) cover this slice.
- **Product gap slices:** deterministic offline editorial signals (long paragraphs, long
  sentences, repeated openings, possible filler phrases, chapter metrics) in the **Review** tab
  with intentional/dismiss decisions, source jumps, and stale detection; read-only global record
  search over active structured records in the **Go to** palette (manuscript prose search stays
  separate); a dismissible **Start here** guide and **Terms** glossary; project rename,
  duplicate, relocate, app-level archive/restore, and chapter split with appended revisions and
  preserved block IDs. No AI, model call, external request, telemetry, or automatic manuscript
  change is added.
- **Editorial brief (Phase 6.1):** Project desk **Overview** shows a read-only brief computed
  locally from committed revisions and saved records: words, reading time (200 wpm), scenes,
  events, open signal/review/continuity/canon counts, next-step actions to existing Review
  sections and Continuity, and chapter rows with metrics, attention badges, and **Open chapter**.
  No schema change, no model or network call, and no manuscript writes; ADR 0038 and
  [`phase-6.1-plan.md`](docs/planning/phase-6.1-plan.md).
- **Context preview (Phase 6.2):** **Review** → **Context preview** shows a read-only,
  deterministic scope of committed passages and saved records a future provider could receive:
  chapter or selection scope, frame/timeline/reveal filters, include flags, ordered sections
  with provenance, exclusions and reasons, token estimate, warning and oversized error, digest,
  and "No content leaves this device." No schema change, no provider or network call, and no
  manuscript writes; ADR 0039 and [`phase-6.2-plan.md`](docs/planning/phase-6.2-plan.md).
- **Local assistant (Phase 6.3, delivered; ADR 0040):** opt-in app settings and per-project
  permission, loopback plain HTTP only, bounded cancellable runs over the reviewed context
  package, seven versioned inspectable templates, schema 23 provenance, a **Local assistant**
  settings dialog in Project desk Overview and **Context preview**, and an untrusted **Local
  draft** panel in **Review** → **Context preview** with Copy and Dismiss only. No external
  provider, automatic call, secret in project data, or automatic edit; see
  [`phase-6.3-plan.md`](docs/planning/phase-6.3-plan.md) and
  [`local-assistant.md`](docs/components/local-assistant.md).
- **Advisory notes (Phase 6.5, delivered; ADR 0041):** version 4 local drafts extract cited
  notes linked to committed manuscript blocks or active records with fail-closed staleness.
  **Review** → **Advisory notes** is a fifth Review section with Open/Intentional/Dismissed
  filters, source cards, Copy, Open passage, Mark intentional, Dismiss, and Reopen. Schema 24;
  no Apply/insert action, external provider, or automatic manuscript/canon edit; see
  [`phase-6.5-plan.md`](docs/planning/phase-6.5-plan.md) and
  [`advisory-notes.md`](docs/components/advisory-notes.md).
- **Prose and style checks (Phase 6.6, delivered; ADR 0042):** schema 25 adds deterministic
  `cliche_phrase` and `repeated_phrase` signals (ruleset v2) to **Review → Editorial signals**,
  and the **Check prose and style** template (version 3 at Phase 6.6; version 4 now) asks the
  opt-in local assistant for possible clichés, voice/POV drift, and repeated phrasing using the
  selected scope and style
  profile. Results are cited advisory notes, never defects or scores; see
  [`phase-6.6-plan.md`](docs/planning/phase-6.6-plan.md) and
  [`prose-style-checks.md`](docs/components/prose-style-checks.md).
- **Creative analysis (Phase 6.7, delivered; ADR 0043):** schema 26 adds bounded `dimension`,
  `alternatives`, and `uncertainty` fields and version 4 templates **Explore creative angles**
  and **Suggest story directions**. They explore creative choices and materially different story
  directions using only the selected project scope, with citations, uncertainty, and guardrails
  against creativity scores, rankings, originality verdicts, or trope defect labels. Results are
  cited **Review → Advisory notes** with compact creative blocks and no Apply/insert action; see
  [`phase-6.7-plan.md`](docs/planning/phase-6.7-plan.md) and
  [`creative-analysis.md`](docs/components/creative-analysis.md).
- **Research workspace (Phase 6.8, delivered; ADR 0044):** schema 27 adds offline, author-entered
  research sources and notes with provenance, source links, and active chapter/entity/scene/
  event links in the eleventh **Research** tab (**Notes** and **Sources**). Search, certainty and
  type filters, Copy note/citation, open linked records, archive only, and Terms entries are
  included. URLs are citation text only; nothing is fetched, opened, or edited automatically.
- **Publication Studio book matter and generated contents (Phase 8.2, delivered; ADR 0047):**
  schema 29 adds bounded dedication, acknowledgments, and about the author text plus a contents
  toggle. PDF exports a dedication page, a generated contents page with printed page numbers,
  acknowledgments, and an about the author page; EPUB exports matching matter documents and
  lists them in the navigation, with the visible contents page in the spine when enabled.
  Preflight adds a contents check, and the studio shows an inline `Settings saved.` status.
- **Publication Studio export and preflight (Phase 8.1, delivered; ADR 0045):** schema 28 adds
  one publication profile per project (title, author, language, publisher, rights, trim size,
  body text, line spacing). **Project desk → Overview → Publication studio** shows metadata and
  layout fields, a read-only preflight report, **Save settings**, and **Export PDF** /
  **Export EPUB**. PDF is a deterministic layout with built-in Times fonts; EPUB 3 includes a
  title page, navigation, metadata, and reflowable chapters. Exports use committed revisions
  only, keep unsupported formatting as plain text with warnings, and never block on warnings.
  The header **Export** dialog also offers PDF and EPUB; see
  [`phase-8.1-plan.md`](docs/planning/phase-8.1-plan.md) and
  [`publication-export-and-preflight.md`](docs/components/publication-export-and-preflight.md).
- **Visual library filter cleanup:** the Visuals library filters are compact labeled Type, Rights,
  and Canon selects with counts, keeping search, reset, and result summary without pushing the
  gallery below the fold.

Phase 4 is complete. Phase 5.1 visual library foundation, Phase 5.2 derived story graph and
timeline, Phase 5.3 visual canon and mood boards, and Phase 5.4 structured-data location maps are
delivered, completing VZ-003. Phase 5.5 retrieved image providers remain deferred in
[`docs/planning/phase-5-rest-plan.md`](docs/planning/phase-5-rest-plan.md). Phase 6.1 delivers
the deterministic editorial brief; Phase 6.2 delivers the scoped deterministic context preview;
Phase 6.3 delivers the opt-in, author-triggered local model runtime over loopback HTTP only
(ADR 0040); Phase 6.5 delivers cited advisory notes (ADR 0041); Phase 6.6 delivers deterministic
prose/style signals and the **Check prose and style** template (ADR 0042); Phase 6.7 delivers
context-grounded creative analysis with version 4 templates (ADR 0043); Phase 6.8 delivers the
offline research workspace with schema 27 (ADR 0044); Phase 8.1 delivers Publication Studio
export and preflight with schema 28 (ADR 0045); Phase 8.2 delivers book matter and generated
contents with schema 29 (ADR 0047). External providers remain planned in
[`docs/planning/phase-6-rest-plan.md`](docs/planning/phase-6-rest-plan.md) under the ADR 0007
consent boundary, and no external provider is implemented. The current product assessment and recommended
next order are in [`docs/planning/product-assessment.md`](docs/planning/product-assessment.md).
Simulations, automatic rule evaluation, remaining publication production (glossary, summaries,
blurb/synopsis generation, covers, interior images, embedded fonts, print profiles), and AI
capabilities are **not implemented yet**. Remaining Publication Studio work and other deferred items are tracked in
[`docs/planning/deferred-work.md`](docs/planning/deferred-work.md). See
[`docs/planning/roadmap-and-phasing.md`](docs/planning/roadmap-and-phasing.md) and
[`WORKLOG.md`](WORKLOG.md) for the current state and next actions.

## Quickstart

Requirements: Node 22, pnpm 10, Rust 1.100, and the Tauri platform prerequisites. Windows is the
primary runtime target.

```sh
pnpm install
pnpm dev          # browser preview at http://localhost:1420 with a seeded demo project
pnpm tauri dev    # native desktop app
```

The browser preview uses a localStorage mock backend for design work and tests. The desktop app
uses real Tauri IPC and stores projects in folders you choose.

```sh
pnpm check        # format, lint, typecheck, Rust + web tests, agent validation
pnpm test:e2e     # Playwright flows
pnpm test:a11y    # axe accessibility checks
```

## Project principles

- Rust owns domain rules and persistence; the React renderer never writes SQLite or project files.
- Core writing flows work offline and without AI.
- Manuscript revisions are immutable, append-only, and inspectable files; SQLite stores metadata
  and indexes. Derived data is rebuildable.
- Every consequential decision is recorded in an ADR.
- The project remains a modular monolith until a real boundary requires more.

## Contributing and handoff

- [`CONTRIBUTING.md`](CONTRIBUTING.md): setup, workflow, gates, and code expectations.
- [`AGENTS.md`](AGENTS.md): canonical guidance for AI agents and contributors.
- [`WORKLOG.md`](WORKLOG.md): chronological progress, verification, and next actions.
- [`docs/development/handoff.md`](docs/development/handoff.md): resume from a fresh clone or a
  different agent harness.
- [`SECURITY.md`](SECURITY.md): vulnerability reporting and the local-first threat model.

## Documentation map

- [`MASTER-SPEC.md`](MASTER-SPEC.md): authoritative product vision, principles, scope, requirements, and system boundaries.
- [`docs/architecture/architecture-overview.md`](docs/architecture/architecture-overview.md): technical architecture and subsystem boundaries.
- [`docs/architecture/data-model.md`](docs/architecture/data-model.md): shared domain model, identity, time, provenance, and persistence principles.
- [`docs/architecture/intelligence-and-agents.md`](docs/architecture/intelligence-and-agents.md): intelligence layers, context assembly, agent contracts, permissions, and model strategy.
- [`docs/components/visual-asset-lifecycle.md`](docs/components/visual-asset-lifecycle.md): asset storage, image provenance, visual canon, and generation providers.
- [`docs/components/visual-boards.md`](docs/components/visual-boards.md): author-curated visual canon and mood boards, layout, rules, and accessibility.
- [`docs/components/location-maps.md`](docs/components/location-maps.md): region-based location maps, inheritance, commands, UI, and accessibility.
- [`docs/planning/product-assessment.md`](docs/planning/product-assessment.md): current strengths, gaps, and recommended next order.
- [`docs/planning/product-gap-plan.md`](docs/planning/product-gap-plan.md): archive/DOCX, editorial signals, record search, batch review, and lifecycle/split plan and verification.
- [`docs/components/project-archive.md`](docs/components/project-archive.md): archive format, import validation, DOCX export, and commands.
- [`docs/components/editorial-signals.md`](docs/components/editorial-signals.md): deterministic rules, schema 25, stale detection, and provider boundary.
- [`docs/components/editorial-brief.md`](docs/components/editorial-brief.md): read-only editorial brief metrics, Overview surface, actions, and accessibility.
- [`docs/planning/phase-6.1-plan.md`](docs/planning/phase-6.1-plan.md): delivered deterministic editorial brief plan and verification.
- [`docs/components/context-preview.md`](docs/components/context-preview.md): scoped deterministic context preview rules, UI, and accessibility.
- [`docs/planning/phase-6.2-plan.md`](docs/planning/phase-6.2-plan.md): delivered scoped context preview plan and verification.
- [`docs/components/local-assistant.md`](docs/components/local-assistant.md): local assistant settings, permissions, loopback runtime, schema 23 provenance, templates, and Local draft panel.
- [`docs/planning/phase-6.3-plan.md`](docs/planning/phase-6.3-plan.md): delivered opt-in local model runtime plan and verification.
- [`docs/components/advisory-notes.md`](docs/components/advisory-notes.md): cited advisory notes, schema 26 anchors and creative fields, staleness, and Review surface.
- [`docs/planning/phase-6.5-plan.md`](docs/planning/phase-6.5-plan.md): delivered revision-aware advisory notes plan and verification.
- [`docs/components/prose-style-checks.md`](docs/components/prose-style-checks.md): deterministic cliché/repetition rules, the **Check prose and style** template, schema 25, and trust boundary.
- [`docs/planning/phase-6.6-plan.md`](docs/planning/phase-6.6-plan.md): delivered contextual prose/style checks plan and verification.
- [`docs/components/creative-analysis.md`](docs/components/creative-analysis.md): creative templates, bounded fields, guardrails, and schema 26.
- [`docs/planning/phase-6.7-plan.md`](docs/planning/phase-6.7-plan.md): delivered context-grounded creative analysis plan and verification.
- [`docs/components/research-workspace.md`](docs/components/research-workspace.md): offline research notes, sources, provenance links, schema 27, and Research tab.
- [`docs/planning/phase-6.8-plan.md`](docs/planning/phase-6.8-plan.md): delivered offline research workspace plan and verification.
- [`docs/planning/phase-6-rest-plan.md`](docs/planning/phase-6-rest-plan.md): delivered Phases 6.5–6.8 and planned Phase 6.4 external provider consent.
- [`docs/components/record-search-and-learning.md`](docs/components/record-search-and-learning.md): record search bounds, Start here card, and Terms glossary.
- [`docs/components/batch-review.md`](docs/components/batch-review.md): batch outcomes, skip reasons, and audit behavior.
- [`docs/modules/writing-studio.md`](docs/modules/writing-studio.md): manuscript editing, project organization, imports, revisions, and exports.
- [`docs/modules/narrative-intelligence.md`](docs/modules/narrative-intelligence.md): evidence-backed narrative representation.
- [`docs/modules/story-meaning.md`](docs/modules/story-meaning.md): themes, message, emotional architecture, tone, and narrative identity.
- [`docs/modules/character-intelligence.md`](docs/modules/character-intelligence.md): personality, behavior, voice, relationships, and character change.
- [`docs/modules/world-state.md`](docs/modules/world-state.md): dynamic settings, societies, organizations, and world consequences.
- [`docs/modules/temporal-and-plot.md`](docs/modules/temporal-and-plot.md): chronology, causal graphs, branches, nested stories, and non-linear narratives.
- [`docs/modules/visualization-studio.md`](docs/modules/visualization-studio.md): maps, diagrams, visual canon, mood boards, and image workflows.
- [`docs/modules/creative-intelligence.md`](docs/modules/creative-intelligence.md): originality, novelty, interestingness, surprise, and creative exploration.
- [`docs/modules/prose-and-style.md`](docs/modules/prose-and-style.md): authorial style profiles, language analysis, flow, voice, and editorial feedback.
- [`docs/modules/agent-and-research-workspace.md`](docs/modules/agent-and-research-workspace.md): shared agent framework, editorial roles, research, and external providers.
- [`docs/modules/publication-studio.md`](docs/modules/publication-studio.md): book matter, summaries, covers, illustrations, typesetting, print, and ebook production.
- [`docs/modules/marketing-and-series.md`](docs/modules/marketing-and-series.md): deferred marketing, sequel ideation, and multi-book continuity.
- [`docs/modules/gamification.md`](docs/modules/gamification.md): optional productivity and game experiences.
- [`docs/architecture/evaluation-and-quality.md`](docs/architecture/evaluation-and-quality.md): narrative, literary, creative, and software quality benchmarks.
- [`docs/planning/roadmap-and-phasing.md`](docs/planning/roadmap-and-phasing.md): staged implementation and dependency-aware delivery.
- [`docs/planning/deferred-work.md`](docs/planning/deferred-work.md): out-of-scope items, reasons, and triggers.
- [`docs/planning/phase-2.2-plan.md`](docs/planning/phase-2.2-plan.md): delivered author-entered relationships.
- [`docs/planning/phase-2.3-plan.md`](docs/planning/phase-2.3-plan.md): delivered narrative frames and timelines.
- [`docs/planning/phase-2.4-plan.md`](docs/planning/phase-2.4-plan.md): delivered scenes and events.
- [`docs/planning/phase-2.5-plan.md`](docs/planning/phase-2.5-plan.md): delivered static world records.
- [`docs/planning/phase-3.1-plan.md`](docs/planning/phase-3.1-plan.md): delivered entity mention discovery and review.
- [`docs/planning/phase-3.2-plan.md`](docs/planning/phase-3.2-plan.md): delivered scene and event extraction proposals.
- [`docs/planning/phase-3.3-plan.md`](docs/planning/phase-3.3-plan.md): delivered dialogue attribution and review.
- [`docs/planning/phase-3.4-plan.md`](docs/planning/phase-3.4-plan.md): delivered source-grounded lexical search, revision scopes, and source history.
- [`docs/planning/phase-3.5-plan.md`](docs/planning/phase-3.5-plan.md): delivered shared review queue over derived records.
- [`docs/planning/phase-3.6-plan.md`](docs/planning/phase-3.6-plan.md): delivered deterministic continuity analysis.
- [`docs/planning/phase-3-rest-plan.md`](docs/planning/phase-3-rest-plan.md): closed outline for the Phase 3 slices.
- [`docs/planning/phase-4-rest-plan.md`](docs/planning/phase-4-rest-plan.md): Phase 4 outline for character, knowledge, and world state slices.
- [`docs/planning/phase-4.1-plan.md`](docs/planning/phase-4.1-plan.md): delivered character profiles and time-varying states.
- [`docs/planning/phase-4.2-plan.md`](docs/planning/phase-4.2-plan.md): delivered character knowledge and reader reveal boundaries.
- [`docs/planning/phase-4.3-plan.md`](docs/planning/phase-4.3-plan.md): delivered world state transitions and event consequences.
- [`docs/planning/phase-5.4-plan.md`](docs/planning/phase-5.4-plan.md): delivered structured-data location maps.
- [`docs/components/character-profiles.md`](docs/components/character-profiles.md): character profile and state model, evidence, and API.
- [`docs/components/character-knowledge-and-reveals.md`](docs/components/character-knowledge-and-reveals.md): character knowledge, conflict rules, reader reveal anchors, and API.
- [`docs/components/entity-relationships.md`](docs/components/entity-relationships.md): relationship model, review rules, evidence, and API.
- [`docs/components/narrative-structure.md`](docs/components/narrative-structure.md): frame and timeline trees, default rules, and archive rules.
- [`docs/components/scenes-and-events.md`](docs/components/scenes-and-events.md): scene and event records, source anchors, order, review, and API.
- [`docs/components/dialogue-attribution.md`](docs/components/dialogue-attribution.md): quoted-speech anchors, local speaker rules, review, and API.
- [`docs/components/source-grounded-search.md`](docs/components/source-grounded-search.md): literal match rules, revision scopes, linked-record filters, source jump, and result contract.
- [`docs/components/continuity-analysis.md`](docs/components/continuity-analysis.md): deterministic conflict rules, review survival, stale sources, and continuity contracts.
- [`docs/components/world-records.md`](docs/components/world-records.md): static location and organization profiles, hierarchy, evidence, review, and API.
- [`docs/components/world-state-transition.md`](docs/components/world-state-transition.md): author-entered world state transitions, event consequences, review, evidence, and API.
- [`docs/planning/requirements-traceability.md`](docs/planning/requirements-traceability.md): requirement IDs and verification expectations.
- [`docs/adr/README.md`](docs/adr/README.md): architecture decision record process and initial decisions to formalize.

- [`docs/components/`](docs/components/): detailed contracts for foundational components including project lifecycle, editor persistence, provenance, entity resolution, temporal graphs, world transitions, agent permissions, style profiles, visual assets, and publication export.

## How to use these specifications

1. Read the master specification before changing product scope.
2. Read the relevant module specification before implementing a feature.
3. Read the architecture and data-model documents before changing shared contracts.
4. Record consequential architectural decisions as ADRs.
5. Update requirement traceability and acceptance criteria when a requirement changes.
6. Treat deferred capabilities as planned requirements, not permission to build incompatible foundations.

## Status and maturity

This is a product/architecture baseline, not a claim that every implementation detail has been settled. Where a choice remains open, the specification labels it as an open decision rather than inventing certainty. Model choices, licenses, provider APIs, print standards, and platform-specific constraints must be verified during implementation.

## Normative language

- **MUST**: required for correctness, safety, or product identity.
- **SHOULD**: strongly recommended; deviations require a reason.
- **MAY**: optional capability.
- **DEFERRED**: part of the long-term product vision but not an early-release commitment.

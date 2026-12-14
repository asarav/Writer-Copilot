# Roadmap and Phasing

This roadmap is dependency-aware, not a promise of fixed dates. Each phase requires validation before the next expands scope.

## Phase 0 — Product and technical validation

- Confirm supported OS targets.
- Prototype Tauri/Rust/React bridge.
- Benchmark editor with a 130k-word manuscript.
- Validate DOCX import fidelity.
- Test SQLite document and metadata strategy.
- Establish project archive and recovery design.
- Verify licenses for selected dependencies and models.

## Phase 1 — Writing foundation

Status at 2026-12-13: delivered except where marked.

- project lifecycle (delivered in M1; project rename/duplicate/archive/relocation deferred)
- book/chapter/document organization (delivered; scene-level operations and drag-and-drop deferred)
- structured editor (delivered; find/replace added in M2.1)
- autosave and recovery (delivered in M2)
- import DOCX/TXT/Markdown (delivered; one file per chapter, splitting deferred)
- revision snapshots and comparison (delivered in M2)
- FTS5 search (delivered in M3)
- DOCX/Markdown/TXT/PDF export (Markdown/TXT delivered; DOCX and PDF deferred)
- local asset storage (folders exist; asset workflows deferred)

Deferred items and their triggers are tracked in [`deferred-work.md`](deferred-work.md). Native
Windows smoke automation is also deferred; the current user-flow gate runs Playwright against the
browser preview.

## Phase 2 — Shared narrative data foundation

Status at 2026-12-14: Phase 2.1 delivered; the rest is planned.

Phase 2.1 added the first shared narrative records. ADR 0013 records the identity, fact, review,
and evidence decisions. Entities, aliases, contradictory facts, revision-anchored evidence, and
review states are implemented with a minimal authoring drawer. There is no extraction or
automatic merge.

Phase 2.2 is planned as author-entered relationships; see
[`phase-2.2-plan.md`](phase-2.2-plan.md). ADR 0014 must be accepted first.

- entities and aliases (delivered in Phase 2.1)
- source references and provenance (delivered in Phase 2.1; whole-block anchors)
- facts and verification (delivered in Phase 2.1; confirm, reject, defer, supersede)
- characters and relationships (characters delivered; relationship edges planned for Phase 2.2)
- scenes and events (entity kind exists; scene/event records after Phase 2.2)
- locations and organizations (entity kinds delivered; world records planned)
- narrative frames (stored on facts; frame navigation and queries planned)
- time and plot structures designed for non-linear stories (planned)
- project style profile foundations (planned)

## Phase 3 — Narrative extraction and retrieval

- entity recognition and resolution candidates
- scene/event extraction
- dialogue attribution
- source-grounded search
- review queues
- narrative evaluation benchmark
- continuity analysis

## Phase 4 — Meaning and world understanding

- character state and behavioral profiles
- world state and consequences
- knowledge tracking
- themes, messages, tone, and emotional architecture
- plot and temporal visualization
- author-confirmed canon workflows

## Phase 5 — Visualization foundation

- asset gallery and metadata
- visual entity links
- visual canon
- mood boards
- native graphs and timelines
- maps from structured data
- retrieved image providers after license review

## Phase 6 — AI and editorial intelligence

- local model registry and runtime adapters
- shared agent framework
- context assembly
- character and continuity analysis
- prose/style analysis
- creative intelligence
- research workflow
- optional external providers with consent

## Phase 7 — Advanced creative and visual workflows

- image generation adapters
- character/environment studios
- scene storyboards
- visual continuity assistance
- advanced originality comparisons
- multi-perspective editorial review

## Phase 8 — Publication Studio

- TOC, summaries, glossary, synopsis, logline, blurb
- front/back matter
- EPUB generation and validation
- layout presets
- cover composition
- interior illustration placement
- maps and appendices
- print profiles and preflight

## Phase 9 — Long-term lifecycle features

- marketing workspace
- audience positioning and launch planning
- series bible
- sequel ideation
- cross-book continuity
- optional gamification

## Cross-phase rule

Do not postpone foundational data decisions merely because their user-facing feature is deferred. In particular, provenance, temporal frames, stable entity IDs, visual asset metadata, revision identity, and project portability must be designed early.

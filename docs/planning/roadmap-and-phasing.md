# Roadmap and Phasing

This roadmap is dependency-aware, not a promise of fixed dates. Each phase requires validation before the next expands scope.

## Phase 0 — Product and technical validation

- Confirm supported OS targets.
- Prototype Tauri/Rust/React bridge.
- Benchmark editor with a 130k-word manuscript.
- Validate DOCX import fidelity.
- Test SQLite document and metadata strategy.
- Establish project archive and recovery design (delivered in `product-gap-plan.md` with ADR 0034).
- Verify licenses for selected dependencies and models.

## Phase 1 — Writing foundation

Status at 2026-12-13: delivered except where marked.

- project lifecycle (delivered in M1; project rename, duplicate, app-level archive/restore, and relocation delivered by ADR 0037)
- book/chapter/document organization (delivered; chapter split delivered by ADR 0037; drag-and-drop and multi-level nesting deferred)
- structured editor (delivered; find/replace added in M2.1)
- autosave and recovery (delivered in M2)
- import DOCX/TXT/Markdown (delivered; one file per chapter; multi-document import deferred)
- revision snapshots and comparison (delivered in M2)
- FTS5 search (delivered in M3)
- DOCX/Markdown/TXT/PDF export (Markdown/TXT/DOCX delivered, deterministic DOCX by ADR 0034; PDF delivered in Phase 8.1 by ADR 0045)
- local asset storage (delivered in Phase 5.1: local PNG/JPEG/WebP imports, provenance, independent publication rights, entity links, and the Visuals gallery; derived story graph and timeline delivered in Phase 5.2; visual canon and mood boards delivered in Phase 5.3; maps remain later)

The post-5.4 product-gap plan is in [`product-gap-plan.md`](product-gap-plan.md): project archive
and DOCX export (ADR 0034), deterministic editorial signals (ADR 0035), global record search and
learning, batch review (ADR 0036), and project lifecycle plus chapter split (ADR 0037).

Deferred items and their triggers are tracked in [`deferred-work.md`](deferred-work.md). Native
Windows smoke automation is also deferred; the current user-flow gate runs Playwright against the
browser preview.

## Phase 2 — Shared narrative data foundation

Status at 2026-12-14: Phase 2.1–2.6 delivered. Phase 2 is complete.

Phase 2 is delivered in slices. Phase 2.1 added the first shared narrative records. ADR 0013
records the identity, fact, review, and evidence decisions. Entities, aliases, contradictory
facts, revision-anchored evidence, and review states are implemented with a minimal authoring
drawer. There is no extraction or automatic merge.

The Phase 2 slices are recorded in
[`phase-2-rest-plan.md`](phase-2-rest-plan.md). Each slice needed its ADR before schema or UI
work.

- 2.1 Entity and evidence foundation — delivered: entities, aliases, facts, review states, and
  revision-anchored evidence.
- 2.2 Relationships — delivered: directed and symmetric links between entities, with a dedicated
  evidence join table, review states, archive, and the Relationships section. ADR 0014 and schema 0004. See [`phase-2.2-plan.md`](phase-2.2-plan.md) and
  [`entity-relationships.md`](../components/entity-relationships.md).
- 2.3 Narrative frames and time — delivered: nested frames, story timelines and branches,
  default frame, archive rules, and the order contract; ADR 0015 and schema 0005. See
  [`phase-2.3-plan.md`](phase-2.3-plan.md) and
  [`narrative-structure.md`](../components/narrative-structure.md).
- 2.4 Scenes and events — delivered: scene and event records linked to committed blocks, frames,
  timelines, participants, locations, and evidence, with review, archive, and stale anchors;
  ADR 0016 and schema 0006. See [`phase-2.4-plan.md`](phase-2.4-plan.md) and
  [`scenes-and-events.md`](../components/scenes-and-events.md).
- 2.5 World records — delivered: static location hierarchy and organization profiles, seat
  locations, review, evidence, and archive; ADR 0017 and schema 0007. See
  [`phase-2.5-plan.md`](phase-2.5-plan.md) and
  [`world-records.md`](../components/world-records.md).
- 2.6 Style profile foundations — delivered: one editable project style profile with audience,
  genres, viewpoint, tense, distance, voice notes, preferences, avoid list, and boundaries; ADR
  0018 and schema 0008. See [`phase-2.6-plan.md`](phase-2.6-plan.md) and
  [`authorial-style-profile.md`](../components/authorial-style-profile.md).

Extraction and automatic merge remain Phase 3. Dynamic world state begins in Phase 4 and is
delivered through Phase 4.5, including scoped world rules, exceptions, interpretations,
social responses, author-entered meaning records, and read-only canon review; Phase 4 is
complete. Phase 5.1 delivers the local visual asset foundation, Phase 5.2 the derived read-only
story graph and timeline, and Phase 5.3 author-curated visual canon and mood boards; maps and
retrieval remain later Phase 5 slices. AI
style analysis is Phase 6.

## Phase 3 — Narrative extraction and retrieval

Phases 3.1–3.6 are delivered, so Phase 3 is complete. Phase 3.1 adds deterministic name and alias
mentions with a review queue, ADR 0019, and schema 9. Phase 3.2 adds deterministic scene and event
proposals, ADR 0020, and schema 10. Phase 3.3 adds deterministic dialogue attribution with a review
queue, ADR 0021, and schema 11. Phase 3.4 adds source-grounded lexical search with revision
scopes, linked-record filters, exact source jumps, and a read-only historical viewer, ADR 0022,
and schema 12. Phase 3.5 adds a shared read-model review queue over mentions, proposals, and
dialogue, ADR 0023, with no schema change. Phase 3.6 adds deterministic continuity analysis over
confirmed facts, scenes, and events, ADR 0024, and schema 13. See
[`phase-3.1-plan.md`](phase-3.1-plan.md),
[`phase-3.2-plan.md`](phase-3.2-plan.md), [`phase-3.3-plan.md`](phase-3.3-plan.md),
[`phase-3.4-plan.md`](phase-3.4-plan.md), [`phase-3.5-plan.md`](phase-3.5-plan.md),
[`phase-3.6-plan.md`](phase-3.6-plan.md), and the closed outline in
[`phase-3-rest-plan.md`](phase-3-rest-plan.md). Phase 4.1 adds author-entered character profiles
and time-varying states, ADR 0025, and schema 14 in
[`phase-4.1-plan.md`](phase-4.1-plan.md). Phase 4.2 adds author-entered character knowledge,
deterministic conflict warnings, and reader reveal boundaries, ADR 0026, and schema 15 in
[`phase-4.2-plan.md`](phase-4.2-plan.md). Phase 4.3 adds author-entered world state transitions
and event consequences, ADR 0027, and schema 16 in
[`phase-4.3-plan.md`](phase-4.3-plan.md). Phase 4.4 is delivered in
[`phase-4.4-plan.md`](phase-4.4-plan.md): scoped world rules, exceptions, interpretations,
faction and social responses, and advisory rule notes with ADR 0028 and schema 17. Phase 4.5 is
delivered in [`phase-4.5-plan.md`](phase-4.5-plan.md): author-entered meaning records, the
**Themes & tone** tab, and read-only canon review with ADR 0029 and schema 18. Phase 4 is
complete. Phase 5.1 is delivered in [`phase-5.1-plan.md`](phase-5.1-plan.md): the local visual
library, provenance, independent publication rights, entity links, and **Visuals** tab with
ADR 0030 and schema 19. Phase 5.2 is delivered in [`phase-5.2-plan.md`](phase-5.2-plan.md): the
read-only derived story graph and timeline in **Narrative structure** with ADR 0031 and no schema
change. Phase 5.3 is delivered in [`phase-5.3-plan.md`](phase-5.3-plan.md): author-curated
visual canon boards and mood boards in the **Visuals** Library/Boards studio with ADR 0032 and
schema 20. Phase 5.4 is delivered in [`phase-5.4-plan.md`](phase-5.4-plan.md): structured-data
location maps in the **Narrative structure** **Map** section with region overrides, ADR 0033,
and schema 21. VZ-003 completes. Phase 5.5 retrieved image providers remains deferred. The
2026-12-16 product gap slices are delivered in
[`product-gap-plan.md`](product-gap-plan.md): project archive and DOCX export (ADR 0034), offline
editorial signals with schema 22 (ADR 0035), record search plus Start here/Terms, batch review
(ADR 0036), and project lifecycle plus chapter split (ADR 0037). Phase 8.1 delivers Publication
Studio export and preflight (ADR 0045, schema 28), and Phase 8.2 adds book matter and generated
contents (ADR 0047, schema 29). Freeform board layout, the remaining Phase 8
production work, model/generative AI, and native Windows smoke/performance CI remain deferred
with updated triggers in [`deferred-work.md`](deferred-work.md).

Historical note: Phase 4.3 was the previous checkpoint (ADR 0027, schema 16).

- entity recognition and resolution candidates — 3.1 delivered: exact name and alias mentions,
  candidate review, and no automatic merge
- scene/event extraction — 3.2 delivered: structural scenes, cue-and-verb events, review queue
- dialogue attribution — 3.3 delivered: quoted speech, explicit speech tags, speaker candidates,
  optional addressee, review queue, and exact source jump
- source-grounded search — 3.4 delivered: literal terms, phrase, whole-word and match-case
  options; current, historical, and all revision scopes; linked-record filters; grouped
  source-grounded results; exact source jump; read-only historical viewer
- review queues — 3.5 delivered: one read-model queue over mentions, scene and event proposals,
  and dialogue; shared status words; kind, status, chapter, and age filters; independent counts;
  existing review dialogs; exact source jump and return
- continuity analysis — 3.6 delivered: deterministic fact-value, scene/event-location, and
  participant-double-booking findings over confirmed records; review survival; stale sources;
  both-side source jumps; no model or canon edits
- narrative evaluation benchmark — ongoing quality gate, not a separate delivery slice

## Phase 4 — Meaning and world understanding

Phases 4.1–4.5 are delivered, so Phase 4 is complete. The closed outline is in
[`phase-4-rest-plan.md`](phase-4-rest-plan.md).

- character profiles and time-varying states — 4.1 delivered: one enduring profile per character,
  time-varying states with frame/event/timeline/time labels, shared evidence, archive, and stale
  warnings; ADR 0025, schema 14
- character knowledge and reader reveal boundaries — 4.2 delivered: author-entered knowledge with
  stance, accuracy, frame/timeline/event/time labels, review, archive, shared evidence, visible
  conflicts, and reader reveals anchored to committed blocks with fail-closed staleness; ADR 0026,
  schema 15
- world state transitions and consequences — 4.3 delivered: author-entered prior and new state
  changes for active locations and organizations triggered by story events, with immediate and
  delayed timing, category, directness, basis, certainty, validity labels, review, archive, shared
  evidence, deterministic history ordering, and World state history and World consequences
  surfaces; ADR 0027, schema 16
- scoped world rules and social response — 4.4 delivered: author-entered scoped rules, exceptions, interpretations, and faction or social responses with shared evidence, review, archive, and advisory rule notes; ADR 0028, schema 17
- author-entered themes, messages, tone, emotional architecture, and canon workflows — 4.5
  delivered: themes, motifs, thematic statements, tonal intent, and emotional beats with targets
  and evidence in the **Themes & tone** tab, plus read-only canon review in the **Review** tab;
  ADR 0029, schema 18
- plot and temporal visualization — Phase 5

## Phase 5 — Visualization foundation

Status at 2026-12-16: Phases 5.1–5.4 delivered; 5.5 deferred.

- 5.1 **Visual library foundation — delivered:** local PNG/JPEG/WebP imports under
  `assets/images/<asset-id>/`, SQLite metadata and entity links, provenance, visual canon
  lifecycle, independent publication-rights review, and the **Visuals** Project tab; ADR 0030,
  schema 19. Delivers VZ-001 and VZ-002; see [`phase-5.1-plan.md`](phase-5.1-plan.md).
- 5.2 **Native story graph and timeline — delivered:** read-only derived snapshot from active
  entities, relationships, scenes, events, frames, and timelines in the **Narrative structure**
  sections **Story graph**, **Timeline**, and **Frames & timelines**; filters, search, keyboard
  nodes, inspector, record navigation, **No order set** group, accessible table fallbacks, no
  stored layout or causal inference; ADR 0031, schema unchanged at 19. Starts VZ-003; prepares
  TP-004/TP-005, which stay deferred. See [`phase-5.2-plan.md`](phase-5.2-plan.md).
- 5.3 **Visual canon boards and mood boards — delivered:** author-curated boards from visual
  assets and entity, scene, event, and meaning-record cards with ordered slots, named groups,
  Standard/Wide/Tall sizes, and item notes; canon boards accept approved assets only, mood boards
  mark non-approved assets **Exploratory · Not canon approved**; explicit archival/unavailable
  labels, confirmation-guarded board deletion, no automatic selection; **Visuals** segmented
  Library/Boards studio, ADR 0032, schema 20. See [`phase-5.3-plan.md`](phase-5.3-plan.md).
- 5.4 **Maps from structured data — delivered:** **Map** as the fourth **Narrative structure**
  section, grouping active locations by derived or author-overridden region with roving keyboard
  focus, within-region SVG connectors, inspector with linked organizations, scenes, events,
  transitions, and evidence, table fallback, region dialog, source return to Map, and list-first
  760×900 layout; schema 21 `location_map_placements`, three typed commands, mock parity and demo
  seed, ADR 0033. Completes VZ-003. See [`phase-5.4-plan.md`](phase-5.4-plan.md).
- 5.5 **Retrieved image providers — deferred:** consent-gated provider interface and rights
  review only after license review and a consent-gated provider contract under ADR 0007; VZ-004
  and VZ-005 stay deferred.

See [`phase-5-rest-plan.md`](phase-5-rest-plan.md) for slice boundaries, non-goals, and triggers.

## Phase 6 — AI and editorial intelligence

Status at 2026-12-17: Phases 6.1–6.3 and 6.5–6.8 delivered; 6.4
planned; no external provider is implemented.

- 6.1 **Deterministic editorial brief — delivered:** read-only `get_editorial_brief` joins
  committed chapter metrics (words, paragraphs, sentences, average sentence length, dialogue
  share, reading time at 200 wpm) with open signals, review queue, continuity, canon, scene, and
  event counts; Project desk Overview shows the brief, next-step actions to existing Review
  sections and Continuity, and chapter rows with **Open chapter**; no schema change (still 22),
  no model or network calls, no manuscript writes; ADR 0038 and
  [`phase-6.1-plan.md`](phase-6.1-plan.md).
- 6.2 **Scoped context preview — delivered:** read-only `get_context_package` with explicit
  chapter or block-range scope, frame/timeline/reveal filters, include flags, ordered sections
  with provenance, exclusions and reasons, fixed 4-characters-per-token estimate, 2,000-token
  warning, 12,000-token oversized error, deterministic SHA-256 scope digest, and no
  schema change (still 22); **Context preview** in **Review** with "No content leaves this
  device.", native controls/disclosures, and no provider or network call; ADR 0039 and
  [`phase-6.2-plan.md`](phase-6.2-plan.md).
- 6.3 **Local model runtime and provider registry — delivered:** opt-in app settings and
  per-project permission, loopback-only streaming runtime with cancel/timeout/budget limits,
  schema 23 provenance tables, versioned inspectable templates, a **Local assistant** settings
  dialog, and an untrusted advisory **Local draft** panel with Copy and Dismiss only; no
  automatic call or edit; ADR 0040 and [`phase-6.3-plan.md`](phase-6.3-plan.md).
- 6.4 **External provider adapters with per-transfer consent — planned:** replaceable adapters
  for optional bring-your-own-key providers, explicit scope and approval, secrets outside project
  folders, no telemetry. The local loopback assistant (Ollama-compatible endpoint) remains the
  zero-cost default.
- 6.5 **Revision-aware advisory notes with citations — delivered:** schema 24 `advisory_notes`
  and `advisory_note_anchors`, template v2 cited output, **Review → Advisory notes**, fail-closed
  manuscript/record freshness, Copy/Intentional/Dismiss/Reopen decisions, dismissal cascade, no
  automatic edits; ADR 0041 and [`phase-6.5-plan.md`](phase-6.5-plan.md).
- 6.6 **Contextual prose/style checks and cliché guidance — delivered:** schema 25 deterministic
  `cliche_phrase` and `repeated_phrase` signals (ruleset v2), the `check_prose_style` template
  (version 3 at Phase 6.6; version 4 now) with style-profile and scope-aware observations, cited
  **Review → Advisory notes**, no automatic
  trope defect or objective quality score; ADR 0042 and [`phase-6.6-plan.md`](phase-6.6-plan.md).
- 6.7 **Context-grounded creative analysis — delivered:** schema 26 adds bounded creative fields
  and version 4 templates `explore_creative_angles` and `suggest_story_directions` for
  multi-dimensional exploration and materially different story directions with citations,
  alternatives, and uncertainty in cited **Review → Advisory notes**; no score, ranking,
  originality verdict, trope defect label, external provider, or automatic edit; ADR 0043 and
  [`phase-6.7-plan.md`](phase-6.7-plan.md).
- 6.8 **Optional research workspace — delivered:** author-entered research notes and sources
  with provenance in schema 27, the eleventh **Research** tab (**Notes** and **Sources**), local
  source and active record links, copy note/citation, archive only, and no web retrieval, URL
  fetch, external provider, or automatic edit. ADR 0044 and
  [`phase-6.8-plan.md`](phase-6.8-plan.md).
- Original planned scope: provenance-backed notes and links, offline by
  default.

ADR 0007 fixes the provider capability and consent boundary and enables no provider. The detailed
remaining slice plan, dependencies, schema expectations, and acceptance criteria are in
[`phase-6-rest-plan.md`](phase-6-rest-plan.md). The local model runtime and local-first slices
are delivered; external providers (6.4) remain
unbuilt until their slices are approved.

## Phase 7 — Advanced creative and visual workflows

- image generation adapters
- character/environment studios
- scene storyboards
- visual continuity assistance
- advanced originality comparisons
- multi-perspective editorial review

## Phase 8 — Publication Studio

Status at 2027-01-02: slice 1 delivered in
[`phase-8.1-plan.md`](phase-8.1-plan.md) with ADR 0045 and schema 28. Book matter and generated
contents (slice 2) delivered in [`phase-8.2-plan.md`](phase-8.2-plan.md) with ADR 0047 and
schema 29; follow-on slices planned there.

- export and preflight slice — delivered: publication profile, read-only preflight with warnings
  and one blocking error (no committed chapters), deterministic local PDF 1.4 with built-in Times
  fonts, deterministic local EPUB 3 with reflowable chapters and navigation, **Publication
  studio** in Project desk Overview, and PDF/EPUB options in the header Export dialog
- book matter and generated contents — delivered: dedication, acknowledgments, about the author,
  contents toggle, generated PDF contents with printed page numbers and EPUB visible contents
  spine page, matter/nav links, preflight contents check, inline saved status (no footer toast)
- blurb, synopsis, logline, summaries, glossary, and local evidence-grounded drafting — planned
  (slice 8.3)
- custom front/back matter ordering and extra matter types — planned (slice 8.6)
- preprint/ebook profile settings beyond trim, body size, and line spacing (margins, gutter,
  headers, indents, font choice) — planned (slice 8.5)
- cover composition and interior illustration or map placement — planned (slice 8.4–8.5); depends
  on visual assets
- embedded fonts, print profiles, bleed/gutter/spine calculations, board image/PDF export —
  planned (slice 8.4–8.5)
- previous-export history and re-export from a stored profile snapshot — planned (slice 8.6)

## Phase 9 — Long-term lifecycle features

- marketing workspace
- audience positioning and launch planning
- series bible
- sequel ideation
- cross-book continuity
- optional gamification

## Game-story toolchain (planned, parallel)

Status at 2027-01-02: direction recorded in
[`game-story-toolchain-plan.md`](game-story-toolchain-plan.md) and ADR 0046; no runtime behavior
changed yet. Coauthor also serves as the internal narrative toolchain for story-driven game
projects, including branching stories for Projects 1 and 3.

- Delivered enablers: canonical SQLite narrative records with revision-anchored evidence;
  entities, relationships, frames, timelines, scenes, events, character profiles and states,
  knowledge and reveals, world transitions and rules, and meaning records; deterministic story
  graph, timeline, and map; continuity analysis, editorial signals and brief; offline Research
  binder; context preview; and opt-in loopback local assistant.
- Planned: read-only JSON story-graph snapshot and AI-ready Markdown exports; character arcs,
  world flags or branch links, life/death state semantics, and deterministic plot-hole checks
  with a schema ADR; `.ink`, Yarn Spinner `.yarn`, and CSV script export plus source-preserving
  re-import as transport formats with explicit lossiness warnings; optional bring-your-own-key
  providers only after Phase 6.4 review. ADR 0046 owns the binding storage and provider rules.

## Cross-phase rule

Do not postpone foundational data decisions merely because their user-facing feature is deferred. In particular, provenance, temporal frames, stable entity IDs, visual asset metadata, revision identity, and project portability must be designed early.

Coauthor is desktop-only for power-user writers. Mobile layouts, mobile runtime support, and touch-first or phone-specific UI are out of scope across every phase.

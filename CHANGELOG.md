# Changelog

All notable changes to Coauthor are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses semantic
versioning once public releases begin.

## [Unreleased]

### Added

- Publication Studio book matter and generated contents (2027-01-02, ADR 0047, schema 29):
  `publication_settings` adds bounded dedication, acknowledgments, and about the author text,
  plus an include-table-of-contents toggle. The PDF export writes dedication, a generated
  contents page with book groups, chapters, and printed page numbers, acknowledgments, and an
  about the author page; the EPUB export writes matching matter documents, lists them in the
  navigation, and includes the visible contents page in the spine only when enabled. Preflight
  adds a contents check and estimates the extra pages. **Publication studio** shows matter
  textareas with character counts, a contents checkbox, and an inline `Settings saved.` status
  that replaces the former success toast. Contracts and browser mock match schema 29.
- Publication Studio export and preflight (2027-01-02, ADR 0045, schema 28):
  `publication_settings` stores one profile per project (title, author, language, publisher,
  rights, trim size, body text, line spacing). New `get_publication_settings`,
  `save_publication_settings`, and `get_publication_preflight` commands, plus `pdf` and `epub`
  formats in `export_project`. Deterministic local PDF 1.4 (title page, chapter pages, built-in
  Times fonts, headings, bold/italic, quotes, lists, scene breaks, page numbers, warnings) and
  deterministic EPUB 3 (metadata, nav, title page, XHTML chapters, reflowable CSS, warnings)
  export committed chapters only. **Project desk → Overview → Publication studio** adds the
  metadata/layout form, read-only preflight, Save settings, and Export PDF/EPUB in a sticky
  footer; Export saves the visible settings before writing and shows the result at the top of the
  panel. The header Export dialog lists PDF and EPUB, shows the saved **Publication setup**
  summary with a missing-author warning, and links to **Publication studio…**. Browser mock,
  contracts, Rust/mock/RTL/Playwright tests include parity.

### Changed

- Interface polish after visual audit (2027-01-02): the Project desk **View** picker moved into the
  dialog header so all eleven tabs wrap cleanly across the full width and the active tab takes
  initial focus; the Export dialog is wider with readable format cards; Narrative structure graph
  filters use a two-column grid; the Go to palette collapses each destination or record-kind group
  under one heading; the New project title placeholder reads **Name your novel** in faint italic;
  and eyebrow labels use tighter letter spacing.
- Research and layout polish (2027-01-02): Research note/source dialogs keep Save/Cancel visible
  in a sticky footer with a `Ctrl/Cmd+Enter` hint; certainty badges read **Certainty: …**; note
  source jumps read **Show source: …**; `/` focuses Research search; the workspace header keeps
  the chapter title visible at 1440–1600 px and the sidebar project title wraps.
- Local assistant default budgets (2026-12-17): raised the default timeout from 30 to 60 seconds
  and the default maximum output from 600 to 1,200 tokens. Thinking-capable local models such as
  `qwen3.5:9b` need the extra room to finish cited notes instead of stopping mid-citation. Both
  values remain configurable in Local assistant settings.
- Full rename from Writer Copilot to Coauthor (2026-12-17): product name, window title, docs,
  npm packages (`@coauthor/desktop`, `@coauthor/contracts`), Rust crates (`coauthor-core`,
  `coauthor-desktop`), app identifier `com.coauthor.desktop`, default project folder
  `Documents/Coauthor`, project/revision/draft/archive formats, `.coauthorarchive` extension,
  lock file `.coauthor.lock`, and browser storage keys (`coauthor.*`). Existing data stays
  accessible: startup copies legacy `com.writercopilot.desktop` app data when new state is
  absent; legacy project manifests, revisions, recovery drafts, `.wcparchive` archives, and
  `writer-copilot*` browser keys are accepted or migrated. The GitHub repository URL is
  unchanged.

### Fixed

- Local assistant Ollama/Qwen probe (2026-12-17): real `qwen3.5:9b` tests showed thinking models
  spent the output budget on hidden reasoning and returned an empty draft with a misleading
  model-name error. Requests now send `reasoning_effort: "none"`, a closing prompt reminder
  requires a `SOURCES:` citation line on every note (fixing uncited output from
  `qwen2.5-coder:7b`), and reasoning-only or output-limit-only replies return clear errors.
  Component spec and mock template descriptions updated for all seven version 4 templates; Rust
  and mock tests cover every template prompt, loopback-only `reasoning_effort`, non-loopback
  rejection, and the distinct empty-reply errors.
- Author audit friction follow-up (2026-12-16, commit `a5fcff4`): completed Local draft output
  scrolls into view so the full draft and cited-note handoff are visible; top-bar icon actions show hover/focus labels
  below 1024px (and History/Project desk below 768px); the redundant new-project toast was removed
  so it cannot cover a dialog at 760px. RTL and Playwright regressions added.
- Author audit and docs cleanup (2026-12-17): re-ran the author browser pass at 1440×1000,
  1280×800, and 760×900 with 0 px overflow, 0 console/page errors, and 0 non-loopback requests;
  no new UI or copy defect was confirmed and the `a5fcff4` friction fixes held. Cleaned stale
  roadmap/deferred/product-assessment status, recorded `a5fcff4`, and listed all five Review
  sections.
- Keyboard shortcuts dialog (2026-12-16): the scrollable shortcut list is now a focusable
  **Shortcut list** region with a visible focus outline, so keyboard users can scroll the hidden
  shortcuts at 1280×800 and 760×900; verified with RTL, Playwright PageDown, and axe at three
  desktop sizes.

### Added

- Phase 6.8 offline research workspace (2026-12-17): schema 27 migration
  `0027_research_workspace.sql` adds `research_sources`, `research_notes`,
  `research_note_sources`, and `research_note_links` with bounded text/enum checks, cascade
  source/note links, unique active target links, and indexes; schema 26 projects upgrade with a
  pre-migration backup and preserved rows/indexes. Six commands (`list_research_notes`,
  `save_research_note`, `archive_research_note`, `list_research_sources`,
  `save_research_source`, `archive_research_source`) validate bounds, enums, cross-project ids,
  active targets, duplicates, and archived records; audit rows store ids only. The eleventh
  **Research** Project tab adds **Notes** (default) and **Sources** sections with seeded demo
  provenance, search and certainty/type filters, Copy note/citation, note-to-source jump, open
  linked chapter/entity/scene/event, Edit/Archive, focus-managed native dialogs with Ctrl/Cmd+Enter and Escape, and
  Terms entries. URLs are citation text only; there is no web retrieval, URL fetch, external
  provider, telemetry, automatic manuscript/canon edit, or automatic external navigation. Mock
  parity lives in `lib/mock/research.ts`; Rust, mock, RTL, Playwright, and axe coverage added,
  plus ADR 0044, `phase-6.8-plan.md`, and `components/research-workspace.md`.
- Phase 6.7 context-grounded creative analysis (2026-12-17): schema 26 migration
  `0026_creative_analysis.sql` widens template id checks and adds nullable bounded
  `dimension`, `alternatives`, and `uncertainty` columns to `advisory_notes` while preserving
  rows and indexes; version 4 templates add **Explore creative angles** and **Suggest story
  directions**, which compare only the selected project scope and carry explicit citations,
  alternatives, uncertainty, and guardrails against scores, rankings, originality verdicts, and
  trope defect labels. Missing creative fields become "Not stated by the model"; old notes keep
  null fields. **Review → Advisory notes** shows compact creative blocks, keeps decisions in
  the header, and keeps cited excerpts visible; **Local draft** lists seven templates with
  exploratory-interpretation copy. Generated contracts, mock parity, Rust/mock/RTL/Playwright/
  axe coverage, ADR 0043, `phase-6.7-plan.md`, and `components/creative-analysis.md`. No
  external provider, upload, automatic edit, or Apply/insert action.
- Phase 6.6 contextual prose and style checks (2026-12-17): schema 25 migration
  `0025_prose_style_checks.sql` widens signal rules and template ids while preserving rows and
  indexes; ruleset v2 adds deterministic `cliche_phrase` and `repeated_phrase` signals in
  **Review → Editorial signals**; version 3 templates add **Check prose and style** for possible
  clichés, voice/POV drift, and repeated phrasing using the selected scope and style profile,
  with cited results in **Review → Advisory notes**. The selected template description now shows
  below the picker. No trope is labelled a defect, no score is produced, and no automatic edit or
  external provider is added.
- Phase 6.5 revision-aware advisory notes (2026-12-16): schema 24 `advisory_notes` and
  `advisory_note_anchors` with cascading provenance and fail-closed manuscript revision/block
  hash or active-record freshness; version 2 local drafts with deterministic `[C#]` citation
  labels and bounded `NOTE/OBSERVATION/SUGGESTION/SOURCES` parsing that ignores uncited or
  non-anchorable output; commands `list_advisory_notes` and `set_advisory_note_status` with
  id/status-only audit, dismissal cascade preserving intentional notes, and no manuscript or canon
  mutation; **Review → Advisory notes** fifth section with Open/Intentional/Dismissed filters,
  source cards, Copy, Open passage/record, Mark intentional, Dismiss, and Reopen; Local draft
  note count/link; mock parity in `lib/mock/advisory-notes.ts`; platform-aware Ctrl/Cmd+Enter
  hints in eight dialogs and clarified Context preview privacy copy. No external provider, no
  automatic edit.
- Phase 6.3 opt-in local assistant (2026-12-16): app-level `localAssistant` settings in
  `state.json` (off by default, loopback plain HTTP only, bounded context/timeout/output limits)
  and per-project allow permission; schema 23 migration `0023_local_assistant.sql` adding
  `project_assistant_settings`, `intelligence_runs`, and `intelligence_suggestions` with
  constraints, cascade, interrupted-run recovery, and v22→v23 backup coverage (manifest stays
  1); loopback-only streaming runtime with cancel, timeout, redirect/non-loopback rejection,
  response caps, four versioned inspectable templates with delimited untrusted data, and safe
  provenance/audit without body content; ten typed commands and `local-assistant-chunk` /
  `local-assistant-complete` events (contracts at 302 types); browser-mock parity in
  `src/lib/mock/local-assistant.ts`; **Local assistant** settings dialog from Project desk
  Overview and **Context preview**; untrusted **Local draft** panel in **Review** → **Context
  preview** with exact scope digest, model, template choice, Run, Cancel, Copy, Dismiss,
  error/retry, digest-change rejection, and recent provenance, with no Apply/insert action and
  no automatic call on open, typing, autosave, commit, or page load; Rust/mock/RTL/Playwright/axe
  coverage. No external provider, API key, secret in project data, telemetry, automatic
  manuscript/canon edit, or network call without explicit app enable and project allow.

- Author browser audit and UX polish (2026-12-16): Project desk adds a native view picker beside
  the ten-tab roving tablist so every view stays directly reachable at desktop sizes; Go to adds
  **New chapter** and **Split current chapter** actions that save pending edits first; editor
  footer, Save revision, and shortcuts guide distinguish a local recovery draft from a committed
  revision and use platform-aware Ctrl/Cmd labels; split-chapter dialog reads the active
  document and no longer opens on a stale editor; primary copy replaces developer jargon with
  plain writer-facing wording while keeping honest local/no-AI/advisory meaning. RTL and
  Playwright regressions plus axe coverage added.

- Phase 6.2 scoped deterministic context preview (2026-12-16): read-only `get_context_package`
  with active chapter or inclusive committed block-range scope, narrative frame/timeline/reveal
  filters, include flags for style profile, brief metrics, and saved record sections, fixed
  section order with provenance, explicit exclusions and reasons, 4-characters-per-token estimate,
  2,000-token warning, 12,000-token oversized error without truncation, and deterministic SHA-256
  scope digest; **Review** → **Context preview** with "No content leaves this device.", native
  controls and disclosure lists, and budget/scope cards; mock parity, Rust/mock/RTL/Playwright/axe
  coverage; ADR 0039 and `phase-6.2-plan.md`; no schema change, no provider or network call, and
  no manuscript writes. A post-delivery browser audit fixed the Review section switcher
  overflowing the Project desk content pane at 760 px by letting its buttons wrap, and added
  Playwright regression coverage.

- Phase 6.1 deterministic editorial brief (2026-12-16): read-only `get_editorial_brief` in Project
  desk **Overview** with committed chapter metrics (words, paragraphs, sentences, average
  sentence length, dialogue share, reading time at 200 wpm), open signal/review/continuity/canon
  counts, scene/event counts, next-step actions to existing Review sections and Continuity, and
  **Open chapter**; browser-mock parity module, Rust/mock/RTL/Playwright/axe coverage; ADR 0007
  provider boundary and ADR 0038; no schema change, no provider calls, and no manuscript writes.

- Author browser audit (2026-12-16): **Review** now has **Review queue** (default), **Editorial
  signals**, and **Canon overview** sections with preserved return state and Go-to destinations;
  chapter metrics open the chapter without a failed passage search; signal badges use the 11 px
  metadata scale and block references are 1-based; desktop archive and destination folder pickers plus
  a browser **Use sample archive** action; lifecycle duplicate and relocate validate required fields
  and support `Ctrl/Cmd+Enter`; clearer Start here step 5, **Select all shown** wording, corrected
  Go-to export keywords, and a compact editor footer at narrow widths.

- Beginner persona usability pass (2026-12-16): visible **Save revision** action beside the draft
  status for uncommitted text (with updated footer shortcut hint), Split chapter title prefilled
  from the source chapter with an empty-title hint, and human-readable Review/Continuity batch
  result labels instead of raw IDs. Playwright/RTL coverage added.

- Product gap slices (2026-12-16): portable `.coauthorarchive` export/inspect/import with SHA-256 and
  size checks, safe path rules, staged migration with a pre-migration backup, no overwrite, and
  missing-file reconciliation; deterministic local DOCX export from committed reading order with
  unsupported-construct reporting; offline deterministic editorial signals in schema 22
  (`editorial_signals`) with long paragraph, long sentence, repeated opening, possible filler
  phrase, and chapter metrics, Review-tab actions, source jumps, and stale detection; read-only
  global record search in the Go to palette; dismissible Start here card and Terms glossary;
  batch review for the shared queue and continuity with per-item outcomes and normal plus batch
  audit; and project rename, duplicate, app-level archive/restore, relocation, and chapter split
  with appended revisions and preserved block IDs. ADRs 0034–0037,
  `product-gap-plan.md`, component docs, Rust/mock/RTL/Playwright/axe coverage. No external
  requests, telemetry, model calls, or automatic manuscript changes. A post-delivery audit
  added explicit symlink/oversized archive and missing-asset health tests, lifecycle failure
  recovery, ruleset version metadata, mock parity for open-project import refusal, and a
  working Overview import flow with extra mock/RTL/Playwright/axe coverage.

- Phase 5.4 structured-data location maps with schema version 21. Migration
  `0021_location_map_placements.sql` adds `location_map_placements` with one optional region
  override per active location (region label ≤80, unique project/entity, restrictive entity
  delete, timestamps, project index), pre-migration backup, and v20→v21 upgrade coverage.
  Effective region is the explicit override, else the nearest ancestor effective region, else
  the root location name; descendants inherit unless they override, clearing restores derivation,
  and **No region** sorts last. Three typed commands (`get_location_map`,
  `save_location_map_placement`, `clear_location_map_placement`) return active locations with
  profiles, hierarchy, seated organizations, scenes, events, transitions, and evidence; writes
  validate region labels and active same-project locations, are audited as
  `location_map.placement_saved` or `location_map.placement_cleared`, and never edit entities,
  profiles, scenes, events, transitions, or the manuscript. Contracts regenerate to 246 types.
  The browser mock mirrors the rules with schema 20→21 migration and demo profiles for Saltmere,
  The Harbour Office, and the added child location **The Inland Road**. **Map** is the fourth
  **Narrative structure** section: region-grouped schematic with focusable location buttons,
  roving arrow/Home/End focus, Enter selection, within-region SVG connectors, search (`/`),
  Region and profile/review filters, counts, reset, no-match, inspector with evidence source
  jumps and **Edit region**, **Open location**, **Open scene**, **Open event**, table fallback,
  region dialog with existing-region suggestions, `Ctrl/Cmd+Enter`, Escape, focus return, and
  source return to **Map**. No x/y coordinates, drag placement, map tiles, geocoding, or external
  requests. ADR 0033, `phase-5.4-plan.md`, `location-maps.md`, and Rust/mock/RTL/Playwright/axe
  coverage.
- Author UX and navigation cleanup: **Project desk** header and **Overview** tab labels,
  standardized **Open Entities** and **Open Scenes & events** actions, removed the misleading
  recent-project count, visible low-contrast hover actions, a keyboard-first **Go to** palette
  (`Ctrl/Cmd+K`) for chapters, overlays, Project tabs, and Narrative/Visuals sections, centralized
  shortcut metadata and scoped handlers with a matching guide, a top-level error boundary with
  recovery, lifted Narrative and Visuals section state so source jumps return to the exact
  section, and 11 px smallest functional metadata.
- Phase 5.3 visual canon boards and mood boards with schema version 20. Migration
  `0020_visual_boards.sql` adds `visual_boards` and `visual_board_items` with immutable board
  kinds, polymorphic item targets, three size presets, optional groups and notes, unique per-board
  targets, cascade board deletion, checks, indexes, pre-migration backup, and v19→v20 upgrade
  coverage. Eight typed commands (`list_visual_boards`, `create_visual_board`,
  `update_visual_board`, `delete_visual_board`, `add_visual_board_item`,
  `update_visual_board_item`, `move_visual_board_item`, `remove_visual_board_item`) are wired
  through Tauri, regenerated contracts (241 types), the typed API, and browser-mock parity with
  schema 19→20 migration and seeded canon/mood demo boards. **Visuals** becomes a Library/Boards
  studio: boards support named group sections, Standard/Wide/Tall cards, asset
  previews with separate canon/rights badges, explicit **Exploratory · Not canon approved** markers
  on mood boards, approval warnings on canon boards, archived/unavailable labels, item notes,
  visible keyboard actions (Move earlier/later, Edit item, Remove, View asset), confirmed audited
  deletion, and create/edit board and add/edit item dialogs with required hints, inline alerts,
  `Ctrl/Cmd+Enter`, focus return, and no automatic selection or record mutation. ADR 0032,
  `phase-5.3-plan.md`, `visual-boards.md`, Rust/mock/RTL/Playwright/axe coverage.
- Visuals library filter cleanup: compact labeled **Type**, **Rights**, and **Canon** selects with
  counts replace three tall chip rows, keeping search, `/`, result summary, reset, and no-match
  copy while bringing the gallery above the fold. The shortcut guide now says “Focus search or
  filters in the open list or board view”. README screenshots added under `docs/screenshots/`.
- Phase 5.2 read-only derived story graph and timeline with no schema change (still version 19).
  `application/story_map.rs` adds `get_story_map` over active entities, both-endpoints-active
  relationships with evidence, scenes, events, frames, and timelines; output is project-isolated,
  deterministic, excludes archived records, and stores no layout or causal edge. The command is
  wired through Tauri, regenerated contracts (229 types), typed API bindings, query keys, and a
  browser mock with seeded demo records and parity tests. **Narrative structure** adds a segmented
  switcher with **Story graph** default, **Timeline**, and **Frames & timelines**: graph nodes are
  keyboard-focusable with roving arrows/Home/End and Enter selection,
  connections are buttons with a relationship table fallback, and filters cover entity kind,
  relationship kind, frame, timeline, and label search; inspector details navigate to entities,
  scenes, and events; timeline supports story/reveal/manuscript axes, scope/frame/timeline/search
  filters, ordered rows, explicit **No order set**, and scene/event tables; empty/loading/error
  with Retry/no-match states and `/` search focus are included. ADR 0031 and `phase-5.2-plan.md`.
- Visuals UX improvements: text search across titles, descriptions, provenance, and linked
  entities; publication-rights filter chips with counts; combined reset and updated no-match
  copy; visible **Required** hint and `aria-required` on Title; standalone **Save note** enabled
  only when changed with pending and saved feedback; and a visible preview content-load error with
  **Retry preview** separate from missing-file handling.
- Phase 5.1 visual library foundation with schema version 19. Migration `0019_visual_assets.sql` adds
  `visual_assets` and `visual_asset_entities` with checked types, origins, lifecycle and publication
  states, required-field and ownership constraints, unique file paths, entity-link foreign keys,
  indexes, v18→v19 pre-migration backup, and upgrade/constraint coverage. Local imports accept only
  PNG, JPEG, and WebP by magic bytes, cap at 12 MiB, compute SHA-256, store basenames only, and copy
  atomically to `assets/images/<asset-id>/<asset-id>.<ext>`; failed writes remove orphan files or
  create no row. Provenance covers source URL, creator, attribution, license, restrictions, and
  future-origin provider/model/prompt/generation fields. Visual canon lifecycle approval is
  independent from publication-rights review: `superseded` is terminal and available only from
  approved or later, `published` requires publication approval, provenance edits reset publication
  review and are blocked while published, and every write is transactional, project-isolated, and
  audited. Entity links accept active same-project entities on write and resolve archived entities
  with labels on read. Six typed commands (`list_visual_assets`, `import_visual_asset`,
  `update_visual_asset`, `set_visual_asset_lifecycle`, `review_visual_asset_publication`,
  `get_visual_asset_content`) use regenerated contracts (228 types), typed API bindings, query keys,
  and safe read-only base64 content with clear missing-file handling. Browser mock
  `src/lib/mock/assets.ts` mirrors rules, migrates internal database schema 18→19 once, seeds three
  deterministic sample PNG assets and content, and has parity coverage.
- **Visuals** Project tab after **Themes & tone** (ten scrollable tabs) with type and canon-status
  filter chips and independent counts, result summary, reset and no-match states, Add visual,
  gallery cards with framed previews, distinct **Canon:** and **Rights:** badges, linked entity
  chips with archived labels, missing-file placeholders, and read-only superseded cards. Detail
  dialogs separate **Story canon** from **Publication rights** with explicit lifecycle actions,
  gated Published copy, supersede confirmation, publication note and clearance controls, full
  metadata/provenance, and safe missing-file handling. Import/edit dialogs support desktop
  PNG/JPEG/WebP picker or browser file input and sample images, title/type/alt text/description,
  active-entity picker with filter, provenance fields, published provenance lock, first-field
  focus, `Ctrl/Cmd+Enter`, inline alerts, Escape, and focus return; Rust, mock, RTL, Playwright
  `visual-assets.spec.ts`, and axe coverage at 1440×1000, 1280×800, and 760×900.
- Phase 5 roadmap and plans in `docs/planning/phase-5-rest-plan.md` and
  `docs/planning/phase-5.1-plan.md`, plus ADR 0030.
- Browser audit cleanup: Project dialog tab strip now shows conditional left/right scroll buttons
  when tabs overflow, uses a data-driven tab list, and names all Project views in its description;
  stale verification counts, broken specification links, and stale deferred-work history were
  corrected; `e2e/project-dialog-tabs.spec.ts` covers overflow controls and single-row tabs at all
  three desktop sizes.
- Phase 4.5 author-entered meaning records and read-only canon review with schema version 18.
  Migration `0018_meaning_and_canon.sql` adds `meaning_records`, `meaning_record_targets`, and
  `meaning_record_evidence`, with checks, restrictive foreign keys, unique target/evidence pairs,
  cascading cleanup, indexes, and v17→v18 backup/upgrade and constraint coverage. Author-entered
  themes, motifs, thematic statements, tonal intent, and emotional beats support kind, title,
  statement, bounded labels, required active frame, optional active timeline, valid-from/to
  labels, certainty, review/archive state, and shared evidence. Target replacement is atomic;
  writes validate active same-project targets while reads keep same-project archived targets with
  archived labels; edits reset review; `superseded` is terminal; archive locks. Eight IPC commands
  (`list_meaning_records`, `save_meaning_record`, `review_meaning_record`,
  `archive_meaning_record`, `link_meaning_record_evidence`, `unlink_meaning_record_evidence`,
  `get_canon_review_summary`, `list_canon_review_items`) use regenerated contracts (217 types),
  API bindings, invalidation, and mocks in `src/lib/mock/meaning.ts` and `canon.ts` with load
  migration and parity tests. Canon review is computed on read and never writes records; it
  reuses existing review, stale-evidence, continuity, and knowledge-conflict calculations.
- **Themes & tone** Project tab after **World rules**, with kind and review-status filter chips
  and independent counts, reset empty state, Add meaning, cards with kind, statement, certainty,
  frame/timeline/validity labels, labels, target chips (including archived labels), author
  provenance, review badge, evidence, and review/edit/supersede/archive actions. The meaning
  dialog uses `staleTime: 0`, disables selects until ready, focuses the first field, supports
  `Ctrl/Cmd+Enter`, inline alerts, focus return, read-only archived/superseded states, and a
  grouped chapter/scene/event target picker with filter and selected chips. Read-only **Canon
  overview** at the top of **Review** shows issue chips and category filter, groups items by
  category with reason, provenance, source jumps, **Open** surface buttons, **Load more**, and
  empty/error/no-match states; source jumps use a **Back to canon** toast action.
- Project dialog tab strip is now a single-row horizontally scrollable tablist with roving
  Arrow/Home/End focus, active/focused tab `scrollIntoView`, visible focus, and panel scroll reset
  on view change, so nine tabs fit 1440, 1280, and 760 widths without wrapping.
- Phase 4.4 browser-audit and UX cleanup: World rules status filter bar is sticky and reachable
  after nested saves; event record actions moved before World consequences and Social responses;
  shared dialogs cap height to the viewport and scroll internally at small desktop heights;
  corrected the rule-note component-doc wording; split `world-rules-view.tsx` into card/dialog
  modules and `social-responses-section.tsx` into card/dialog modules; added RTL, Playwright,
  and axe regressions for the fixes.
- Phase 4.4 scoped world rules and social responses with schema version 17. Migration
  `0017_world_rules_and_social_responses.sql` adds `world_rules`, `world_rule_exceptions`,
  `world_rule_interpretations`, `social_responses`, `world_rule_evidence`, and
  `social_response_evidence`, with backup/upgrade and constraint coverage. Author-entered rules
  support kind, global/entity/custom scope, active frame, optional active timeline, validity,
  certainty, review, archive, exceptions, interpretations, and shared evidence; social responses
  support event, frame, optional timeline, responder entity/label, optional parent
  organization/location/group/institution, stance, summary, population, incentives, information
  access, validity, certainty, review, archive, and shared evidence. Child mutations reset the
  parent rule review and archived or superseded records are locked. Read-only
  `list_world_rule_suggestions` returns advisory `no_matching_rule` or `possible_exception` notes
  for deterministic transitions without changing any record.
- Project dialog **World rules** tab after Narrative structure, Event record **Social responses**
  section, read-only social responses on organization/location/group/institution records, and
  subtle advisory **Rule note** text on rule-based world changes. Seventeen new IPC commands,
  contracts, API bindings, browser-mock modules, mock parity tests, RTL tests, Playwright specs,
  and axe coverage at three desktop sizes.
- Browser author-audit polish: archived location/organization/event history stays readable while
  authoring actions are hidden; world history status filters with counts and a reset empty state;
  an explicit “Use latest confirmed state” helper; scene and event list filters with `/` and
  Arrow/Home/End row navigation; a Keyboard shortcuts dialog opened from the sidebar or `?`; and
  shared mock record helpers extracted to `src/lib/mock/records.ts` with behavior-preserving
  tests.
- Author-entered world state transitions and event consequences with schema version 16. Migration
  `0016_world_transitions.sql` adds `world_transitions` and `world_transition_evidence` with
  checked timings, categories, directness, basis, certainty, and review values, required-field and
  ownership checks, foreign keys with restriction, unique evidence joins, cascading cleanup,
  indexes, and a v15→v16 upgrade with backup and constraint coverage. Transitions record an active
  location or organization, a required active event and frame, optional active timeline, trimmed
  prior and new states up to 4,000 characters, optional valid-time labels, review and archive
  state, and timestamps; static world profiles stay unchanged.
- World transition rules in `domain/world_transitions.rs` and `application/world_transitions.rs`:
  bounded text and control-character checks, active-target validation, review reset on edit,
  terminal `superseded`, archive locks, duplicate evidence rejection, shared-evidence cleanup,
  fail-closed stale anchors, deterministic history ordering (dated `valid_from` first, then
  immediate before delayed, creation time, id), audit events, and project isolation. An event can
  cite multiple immediate and delayed consequences; writes never change manuscript text or other
  records, nothing cascades automatically, and no model is used.
- Six world transition IPC commands (`list_world_transitions`, `save_world_transition`,
  `review_world_transition`, `archive_world_transition`, `link_world_transition_evidence`, and
  `unlink_world_transition_evidence`) with generated contracts, query keys, cross-query
  invalidation, and browser-mock parity in `src/lib/mock/world-transitions.ts`.
- World transition UI in `world-transition-model.ts`, `world-transition-dialog.tsx`, and
  `world-transitions-section.tsx`. The Entities drawer adds **World state history** after World
  profile for location and organization entities only, with **Record a world change**, prior and
  new state cards, timing, category, directness, distinct Explicitly stated / Rule-based /
  Hypothesis basis badges, certainty, review badge, frame/timeline/valid labels, **Triggered by
  event**, author provenance, evidence with stale warnings and source jumps, and Edit, Confirm,
  Reject, Defer, Supersede confirmation, and Archive confirmation. The Event record adds **World
  consequences**, grouped and labelled immediate and delayed, with **Add consequence** preselecting
  the event. The shared dialog defaults frame and timeline from the event, focuses the first
  field, shows inline errors, supports `Ctrl/Cmd+Enter`, and restores focus; the seven Project tabs
  stay unchanged.
- Rust migration, backup, constraint, domain, and service tests; mock parity tests in
  `world-transitions.test.ts`; RTL coverage in `world-transitions.test.tsx`; Playwright coverage in
  `world-transitions.spec.ts` for entity history, evidence staleness and source jumps, review,
  supersede, archive, event consequences, keyboard focus, three desktop sizes, errors, and
  external requests; and axe coverage for entity and event sections and dialogs at 1440×1000,
  1280×800, and 760×900.
- [ADR 0027](docs/adr/0027-world-state-transitions-and-consequences.md),
  [`phase-4.3-plan.md`](docs/planning/phase-4.3-plan.md), and the
  [`world-state-transition.md`](docs/components/world-state-transition.md) component specification.
- Author-entered character knowledge and reader reveal boundaries with schema version 15.
  Migration `0015_character_knowledge_and_reveals.sql` adds `character_knowledge`,
  `character_knowledge_evidence`, and `reader_reveals` with checked stance, accuracy, and review
  values, required-field and ownership constraints, unique evidence joins, cascading cleanup,
  indexes, and a v14→v15 upgrade with backup and invalid-row coverage. Knowledge rows store an
  active character knower, trimmed claim and normalized claim (Unicode lowercase with collapsed
  whitespace and preserved punctuation), stance, accuracy, required active frame, optional active
  timeline and event, time and validity labels, review state and note, archive time, and
  timestamps. Reader reveals store a claim with a committed revision, block, optional character
  range, snapshot excerpt, hash, and archive time.
- Knowledge and reveal rules in `domain/knowledge.rs` and `application/character_knowledge.rs`:
  bounded text with control-character checks, active-target validation, review reset on edit,
  terminal `superseded`, archive edit locks, duplicate evidence rejection, shared-evidence cleanup,
  fail-closed stale anchors that never re-anchor, audit events, and project isolation. Conflicts
  are deterministic over active unresolved rows with the same character, normalized claim, frame,
  and timeline when non-unknown accuracy differs or stances are `knows` versus `misunderstands`,
  with both rows kept visible and reviewable. Reader reveals match character knowledge only by
  exact normalized-claim equality. Writes never change manuscript text or other narrative
  records. No model is used.
- Nine knowledge and reveal IPC commands (`list_character_knowledge`,
  `save_character_knowledge`, `review_character_knowledge`, `archive_character_knowledge`,
  `link_character_knowledge_evidence`, `unlink_character_knowledge_evidence`,
  `list_reader_reveals`, `save_reader_reveal`, and `archive_reader_reveal`) with generated
  contracts (171 types), query keys, and browser-mock parity in `src/lib/mock/knowledge.ts`.
  Phase 4.1 character mock state, helpers, and handlers moved to `src/lib/mock/characters.ts` with
  behavior-preserving tests.
- Character knowledge and reader reveals UI in `character-knowledge-section.tsx`,
  `knowledge-dialogs.tsx`, `knowledge-model.ts`, and `reader-reveals-view.tsx`. The Entities drawer
  adds **Knowledge and beliefs** after States over time for character entities only, with stance,
  accuracy, review and conflict badges, claim, author provenance, frame/timeline/event/time and
  validity labels, matching reveal links or a clear none message, shared evidence cards, and
  Confirm, Reject, Defer, Supersede confirmation, Archive confirmation, and Edit actions. The
  Project dialog adds **Reveals** after Narrative as its seventh tab, with a document filter,
  stale warnings, source jumps only for current anchors, Edit, Archive confirmation, and matching
  knowledge chips. Claim dialogs focus the claim field, show inline errors, submit with
  `Ctrl/Cmd+Enter`, show a visible hint, and restore focus on close. Knowledge queries and committed
  block pickers refresh on open so stale records and explicit re-anchoring never use a previous
  revision.
- Rust migration, backup, constraint, domain, and service tests; mock parity tests in
  `characters.test.ts` and `knowledge.test.ts`; RTL coverage in `knowledge-reveals.test.tsx` and
  `project-dialog.test.tsx`; Playwright flow in `knowledge-reveals.spec.ts` for author flow,
  conflict visibility, stale evidence, matching reveal, source jumps, stale reveal explicit
  re-anchoring, archive, keyboard access, three desktop window sizes, errors, and external
  requests; and axe coverage for the knowledge section, dialogs, and reveals tab/list/dialog at
  1440×1000, 1280×800, and 760×900.
- [ADR 0026](docs/adr/0026-character-knowledge-and-reveal-boundaries.md),
  [`phase-4.2-plan.md`](docs/planning/phase-4.2-plan.md), and the
  [`character-knowledge-and-reveals.md`](docs/components/character-knowledge-and-reveals.md)
  component specification.
- Author-entered character profiles and time-varying character states with schema version 14.
  Migration `0014_character_profiles_and_states.sql` adds `character_profiles`,
  `character_profile_evidence`, `character_states`, and `character_state_evidence`. One editable
  profile per active character stores summary, temperament, values, motivations, fears, strengths,
  weaknesses, behavior patterns, speech profile, physical expression, and social behavior. States
  store kind, required label, optional details, required active frame, optional active timeline
  and event, time and valid-time labels, timestamps, and archive time. Profiles have no review or
  archive in this slice; archived states cannot be edited.
- Character profile and state rules in `domain/character_profiles.rs` and `application/character_profiles.rs`:
  trimmed bounded text with control-character checks, active-target validation, stable time
  ordering (valid-from first, then label and creation), author-entered archival, duplicate evidence
  rejection, shared-evidence cleanup across all join tables, fail-closed stale anchors, audit
  events, and project isolation. Writes never change manuscript text, facts, relationships,
  scenes, events, world profiles, frames, or timelines. No model is used.
- Nine character IPC commands (`get_character_profile`, `save_character_profile`,
  `link_character_profile_evidence`, `unlink_character_profile_evidence`,
  `list_character_states`, `save_character_state`, `archive_character_state`,
  `link_character_state_evidence`, and `unlink_character_state_evidence`) with generated contracts
  (161 types), query keys, and browser-mock parity.
- Character profile and states UI in the Entities drawer for character entities only, with
  `character-profile-section.tsx`, `character-dialogs.tsx`, and `character-model.ts`. The profile
  dialog edits every enduring field; the state dialog edits kind, label, details, frame, timeline,
  event, time label, and valid-time labels. Both cap height, scroll the body, keep a visible footer,
  and focus the first field. State cards show kind, label, details, metadata chips, evidence with
  stale warnings and source jumps, edit, and archive confirmation.
- Rust migration/backup/constraint and service tests; mock parity tests; RTL coverage; Playwright
  flow in `character-profiles.spec.ts` for profile and state create, edit, archive, event and
  timeline links, evidence attach, source jump, reload persistence, stale evidence, three window
  sizes, and console/page error and external-request checks; and axe coverage for the section,
  dialogs, stale evidence, and archived state.
- [ADR 0025](docs/adr/0025-character-profiles-and-states.md),
  [`phase-4.1-plan.md`](docs/planning/phase-4.1-plan.md),
  [`phase-4-rest-plan.md`](docs/planning/phase-4-rest-plan.md), and the
  [`character-profiles.md`](docs/components/character-profiles.md) component specification.
- Deterministic continuity analysis with schema version 13. Migration `0013_continuity_analysis.sql`
  adds `continuity_findings` with checked rule, status, and record kinds; distinct record
  references; review-time consistency; a unique per-project fingerprint; and status and record
  indexes. Findings store title and explanation snapshots and use no foreign keys so confirmed and
  dismissed decisions survive later record edits, archival, or removal.
- Continuity rules in `domain/continuity.rs`: confirmed fact-value conflicts with normalized
  predicate, value, frame, and timeline comparison and ISO date overlap classification; linked
  confirmed scene and event location mismatches; and confirmed event participant double bookings
  with shared active participants, different locations, and overlapping ISO windows. Missing, invalid,
  or disjoint windows are handled without guessing. Scans never call a model and never change
  facts, scenes, events, or manuscript text.
- Three continuity IPC commands (`scan_continuity`, `list_continuity_findings`, and
  `resolve_continuity_finding`) with generated contracts, query key, and full browser-mock parity.
  Scans preserve confirmed and dismissed rows, update or create open findings, and remove vanished
  open findings with counts-only audit. Listing filters by rule and status with independent counts,
  stable likely-before-possible order, live both-side records and passages, and fail-closed stale
  record and passage states. Reviews are terminal from open status with notes up to 1,000
  characters.
- **Continuity** tab after Review in the Project dialog with inline scan feedback, rule and status
  filters with independent counts, both-side finding cards, frame and timeline labels, collapsible
  passages, stale warnings with disabled source jumps, and capped review dialogs with a scrolling
  body, visible footer, optional note, and two-step terminal dismissal explaining rescan survival.
  Source jumps check every supplied revision ID, including anchors without offsets; the toast
  action returns to Continuity. Six Project tabs wrap at 760×900 with roving keyboard focus.
- Rust schema, rule, and service tests; mock parity tests; RTL tests for tab, filters, collapse,
  source callbacks, review dialog, dismissal survival, and stale jumps; Playwright continuity flow
  with both-side source jumps, stale sources, three window sizes, error and external-request
  checks; and axe coverage for the tab, list, review dialog, and stale state.
- [ADR 0024](docs/adr/0024-continuity-analysis.md),
  [`phase-3.6-plan.md`](docs/planning/phase-3.6-plan.md), and the
  [`continuity-analysis.md`](docs/components/continuity-analysis.md) component specification.
- Shared review queue with ADR 0023 and no schema change. One read model normalizes mentions,
  scene proposals, event proposals, and dialogue into shared `needsReview`, `ambiguous`,
  `confirmed`, and `rejected` statuses. Counts ignore the active status filter but respect kind,
  chapter, and age filters. Pending `ambiguous` records stay in the needs-review count.
- `list_review_queue` command with generated contracts, query key, and full browser-mock parity.
  It returns the full type-specific record for each page item so existing review dialogs open
  without a second lookup. It reads current revisions of active documents only and adds no write
  path.
- **Review** tab in the Project dialog with kind, status, chapter, and age filters; independent
  counts; grouped rows; Open source; and Review/View actions. Confirm, correct, reject, notes, and
  source jumps reuse the existing mention, proposal, and dialogue dialogs and commands. The toast
  action returns to the Review tab. Batch review actions remain deferred.
- `createdAt` on entity mentions and dialogue attributions in the contract so the queue can apply
  the age filter to every derived kind.
- Rust service tests, mock parity tests, RTL coverage for the Review tab and tab keys, Playwright
  flow with source return and three window sizes, and axe coverage for the Review tab and a reused
  review dialog.
- [ADR 0023](docs/adr/0023-shared-review-queue.md) and the
  [`phase-3.5-plan.md`](docs/planning/phase-3.5-plan.md) plan.
- Source-grounded lexical search with schema version 12. `search_blocks` indexes raw top-level
  blocks for every committed revision of active documents, and `search_indexed_revisions` tracks
  each indexed revision and block count, including empty revisions. Both tables are derived and
  rebuildable; recovery drafts are never indexed. Migration `0012_source_grounded_search.sql`
  replaces the M3 table and preserves the version 11 backup path.
- Literal search rules in `domain/search.rs`: trimmed queries of 2–200 characters and at most 12
  terms, all-terms matching, exact phrase, whole-word Unicode alphanumeric boundaries, optional
  match case, protected expanded-lowercase boundaries, Unicode scalar offsets, bounded 500-char
  excerpts snapped to nearby word boundaries, and relative highlight spans. SQL narrows candidates
  by scope and filters; Rust computes exact matches from raw block text. No stemming, fuzzy
  matching, synonyms, embeddings, or semantic search.
- Grouped results ordered by book, document, revision (current first), block, and character.
  Each group carries document, book, revision number, current flag, and current revision number;
  each item carries anchor, excerpt, highlights, truncation flags, and linked records. Default
  `current` scope returns current revisions only; `historical` and `all` scopes label earlier
  revisions explicitly. Optional AND filters cover non-rejected mentions, non-archived scene
  ranges, non-archived event evidence, and fact evidence. `SearchIndexStatus` adds
  `indexedRevisions`, and the project health check reports documents, revisions, blocks, and lag.
- Current result jump commits pending edits, checks the current revision, and selects the exact
  block and scalar range through the editor selection request. A stale current result or any
  historical result opens a read-only historical dialog with a warning, highlighted source block,
  and back-to-search action instead of jumping into the wrong revision. The manuscript is never
  changed. Related tests cover stale revisions, archived chapters, and exact selection.
- Search dialog refresh: options for exact phrase, whole word, and match case; revision-scope
  select; linked-record toggles; result counts; grouped result buttons; inline rebuild feedback;
  and query/filter preservation across close, historical view, and source return. Dialogue review
  and speaker metadata no longer use uppercase text.
- Rust schema/domain/service tests, mock parity tests in `src/lib/mock/search.ts`, Vitest search
  helpers, Playwright source-grounded search flow with three-window layout assertions, and axe
  checks for search options, results, and the historical source dialog.
- [ADR 0022](docs/adr/0022-source-grounded-search.md), the
  [`phase-3.4-plan.md`](docs/planning/phase-3.4-plan.md) plan, and the
  [`source-grounded-search.md`](docs/components/source-grounded-search.md) component specification.
- Deterministic dialogue attribution with schema version 11. Separate `dialogue_attributions` and
  `dialogue_speaker_candidates` tables keep quoted-speech reading aids away from manuscript text
  and author-entered entities. Quote anchors store Unicode scalar ranges, excerpt offset, tag verb,
  tag position, basis, explanation, status, optional speaker and addressee, review note, and
  timestamps, with status/link/review checks and duplicate-anchor protection.
- Local dialogue rules for straight and curly double quotes and curly single quotes, title
  abbreviations, a 160-character tag window, a fixed speech-verb list, active character name and
  alias matching, optional `to <name>` and `told <name>` addressees, shared-name ambiguity, and
  pronoun/no-tag unattributed lines. Unclosed quotes and quotes over 500 characters are skipped;
  alternating speakers are never guessed.
- Three dialogue IPC commands, generated contracts, query keys, and full browser-mock parity.
  Scans read every current revision before one write transaction, skip archived chapters, preserve
  confirmed and rejected decisions, keep counts in audit events only, and never change the
  manuscript. Confirmed attributions can be corrected; rejection is terminal.
- A **Dialogue** tab in the Scenes & events drawer with scan feedback, chapter and status filters,
  counts, load more, skipped-source details, rows with explanation and tag metadata, review
  dialog with candidate radios and active-character select, optional addressee, note, correction,
  and two-step terminal reject. Source jump selects the exact quote range and the toast back
  action reopens the Dialogue tab.
- Rust schema/domain/service tests, mock tests, RTL coverage, Playwright flow with public-domain
  Austen dialogue, stale-revision and archived-chapter coverage, three-window layout assertions,
  and axe checks for the Dialogue tab and review dialog.
- [ADR 0021](docs/adr/0021-dialogue-attribution.md), the
  [`phase-3.3-plan.md`](docs/planning/phase-3.3-plan.md) plan, and the
  [`dialogue-attribution.md`](docs/components/dialogue-attribution.md) component specification.
- Deterministic scene and event extraction proposals with schema version 10. Separate
  `scene_proposals` and `event_proposals` tables keep derived data away from author-entered
  records; review states are `unreviewed`, `confirmed`, and terminal `rejected`.
- Structural scene proposals from headings, horizontal rules, and divider paragraphs, with a
  whole-chapter fallback and a recorded title basis. Event proposals from sentences with an
  explicit time cue and change verb, with raw-block Unicode scalar offsets and 500-character
  excerpts.
- Four extraction IPC commands, generated contracts, and full browser-mock parity. Confirmation
  creates the scene or event atomically, applies the default frame, and attaches event evidence for
  the source sentence.
- A Proposals view in the Scenes & events drawer with scan, type and status filters, chapter filter,
  counts, load more, source jump, edit-before-save review, and two-step terminal rejection.
- The Scenes & events drawer is split into orchestrator, shared primitives, records, dialogs, and
  the proposals queue before the new view is added.
- Rust, mock, RTL, Playwright, and axe coverage for extraction, idempotent rescans, reviewed
  preservation, stale removal, atomic confirmation, and small-window layout.
- [ADR 0020](docs/adr/0020-scene-and-event-extraction.md) and
  [`phase-3.2-plan.md`](docs/planning/phase-3.2-plan.md) record the extraction decisions.
- Deterministic entity mentions with schema version 9: raw-block Unicode scalar anchors, name and
  alias matching, per-candidate match kinds, 500-character excerpts, and an 800-character
  normalized-surface limit.
- Mentions tab in the Project dialog with scan, five status counts, document and status filters,
  load more, review dialog, archived-candidate blocking, and terminal rejection.
- Source jump through a dedicated editor selection request with UTF-16 conversion, stale-revision
  rejection, and a “Back to mentions” action that keeps filters.
- Three mention IPC commands with generated contracts and browser-mock parity.
- Rust, mock, RTL, Playwright, and axe coverage for scanning, isolation, stale revisions,
  pagination, review, source return, and the mention tab.
- A `ui` CI job installs Chromium, runs `pnpm test:e2e`, and uploads the Playwright report on
  failure. `Nightly UI` remains separate.
- [`phase-3-rest-plan.md`](docs/planning/phase-3-rest-plan.md) outlines Phase 3.2–3.6: scene and
  event extraction, dialogue attribution, source-grounded search, shared review queues, and
  continuity analysis.

- Project style profile: one local author-entered profile per project with audience, genres, point
  of view, tense, narrative distance, voice notes, style preferences, avoid list, and content
  boundaries. Fixed values are validated; genres are stored as validated JSON.
- Style profile tab in the Project dialog with loading, empty, error, unsaved, saving, and saved
  states. The profile is author intent only; it has no score, analysis, evidence, review, archive, or
  model call.
- SQLite schema version 8 with `project_style_profiles`; v7 upgrade and backup coverage.
- Two project style IPC commands with generated contracts and full browser-mock parity.
- ADR 0018 for the project style profile and the
  [`phase-2.6-plan.md`](docs/planning/phase-2.6-plan.md) plan.
- Rust, mock, RTL, Playwright, and axe coverage for validation, persistence, project isolation,
  audit, and the style form.
- Static world profiles: one author-entered profile per location or organization entity, with a
  derived profile kind, same-kind parent hierarchy, organization seat location, summary, details,
  founded and dissolved labels, review state, evidence, and archive history. An active profile
  locks the entity kind.
- World profile section in the Entities drawer for location and organization details: create and
  edit dialog, parent and seat pickers, review actions, terminal supersede, shared evidence, source
  jump, stale-anchor warnings, and archive confirmation.
- SQLite schema version 7 with `world_profiles` and `world_profile_evidence`; one-active-profile
  partial index, project and hierarchy indexes, v6 upgrade and backup coverage.
- Seven world profile IPC commands with generated contracts and full browser-mock parity.
- ADR 0017 for static world records and the
  [`world-records.md`](docs/components/world-records.md) component specification.
- Rust, mock, RTL, Playwright, and axe coverage for profile hierarchy, kind locks, evidence
  staleness, review, and archive.
- Scenes and events: author-entered scene rows tied to one document and a committed top-level
  block range, plus standalone events with title, summary, frame, timeline, location, free-text
  time labels, and independent story, reveal, and manuscript order axes.
- Scenes & events workspace drawer with separate views, create and edit dialogs, committed block
  selection, location and participant checkboxes, event scene and participant links, shared
  evidence, source jump, stale-anchor warnings, review actions, terminal supersede, and archive
  confirmation.
- SQLite schema version 6 with `scenes`, `events`, `scene_events`, `scene_participants`,
  `event_participants`, and `event_evidence`; partial unique order indexes per table, timeline, and
  axis; v5 upgrade and backup coverage.
- Eighteen scene and event IPC commands with generated contracts and full browser-mock parity.
- ADR 0016 for scenes and events and the
  [`scenes-and-events.md`](docs/components/scenes-and-events.md) component specification.
- Rust, mock, RTL, Playwright, and axe coverage for scene and event creation, links, review,
  supersede, archive, and stale scene and evidence anchors.
- Narrative frames and timelines: project-scoped frame trees with one default objective outer
  frame, story timelines with branch children, unique sibling labels, cycle checks, archive rules,
  audit events, and a Narrative structure view in the Project dialog.
- SQLite schema version 5 with `narrative_frames` and `narrative_timelines`, plus v1–v4 upgrade and
  v3/v4 backup coverage. Existing fact and relationship frame/timeline values are preserved.
- Legacy narrative seed records on project open: the default frame, used frame kinds, and distinct
  timeline labels. The seed is idempotent per project.
- The shared `NarrativeOrder` contract for separate `storyOrder`, `revealOrder`, and
  `manuscriptOrder` axes.
- Eight narrative structure IPC commands with generated contracts and full browser-mock parity.
- ADR 0015 for narrative frames, timelines, and the order contract, plus the
  [`narrative-structure.md`](docs/components/narrative-structure.md) component specification.
- Author-entered entity relationships: typed links with source and target, free-text slug kind,
  display and optional inverse labels, directed or symmetric direction, frame, timeline, validity
  window, confidence, and review state. Symmetric links are stored once and shown as mutual.
- Relationships section in the Entities drawer: outgoing, incoming, and mutual groups; create and
  edit dialog; target picker that distinguishes same-name entities by kind and description;
  evidence attach, removal, and source jump; stale-anchor warnings; archive confirmation; and
  terminal supersede confirmation.
- SQLite schema version 4 with `relationships` and `relationship_evidence`, project-scoped indexes,
  self-link rejection, and v1/v2/v3 upgrade coverage. Migration 0003 is unchanged.
- Seven relationship IPC commands with generated contracts and full browser-mock parity, including
  the terminal supersede rule and review reset after an edit.
- ADR 0014 for author-entered relationships and the
  [`entity-relationships.md`](docs/components/entity-relationships.md) component specification.
- Rust, mock, RTL, Playwright, and axe coverage for relationships, evidence staleness, and the
  Supersede confirmation.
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
- Lazy-loaded editor, history, scenes-and-events, Project dialog, Entities drawer, and browser
  mock chunks. The production main chunk is 426.20 kB, the editor chunk is 424.62 kB, and the mock
  backend chunk is 94.16 kB, so Vite emits no >500 kB warning.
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

### Changed

- Playwright now allows 60 seconds per test so long multi-viewport accessibility and author-flow
  specs do not exceed the 30-second default under parallel local load; accessibility and search
  animation waits settle canceled transient animations instead of rejecting with `AbortError`.
- Story graph filter selects align when a label wraps, and the `/` hint stays beside the graph and
  timeline search inputs instead of wrapping or pushing the graph below the fold.
- World-state cards use sentence-case metadata badges, plain no-evidence copy, and unified
  author-entered wording; event consequence dialogs focus Prior state and lock the preselected
  event; new cards receive focus after saving. Documentation current-state lines and counts were
  corrected.
- Character workflow keyboard and readability polish: `Ctrl/Cmd+Enter` submits open form dialogs
  (including character profile and state dialogs), `Ctrl/Cmd+Shift+F` opens manuscript search,
  `Ctrl/Cmd+Shift+E` opens Entities with tooltips and `aria-keyshortcuts`, entity rows move with
  Arrow/Home/End keys, and `/` focuses the entity filter. State metadata chips now use
  `Frame · Outer frame`-style labels, and focus returns to the profile or state action after save
  or archive.
- Shared `EvidenceCard` moved from `entity-records.tsx` to `evidence-card.tsx` so facts,
  relationships, world profiles, character profiles, and states reuse one component. Added the
  missing `--color-brass-deep` theme token so stale and ambiguity warnings meet WCAG AA contrast
  at 11.2 px.
- The browser mock backend is now loaded dynamically in `api.ts`; the production build emits a
  separate 94.16 kB mock chunk and the main chunk stays below 500 kB.
- Review dialogs for scene/event proposals and entity mentions now use a maximum-height shell with
  an internal scroll area and a sticky footer, so actions stay visible for long content at small
  heights.
- Drawer tabs in Scenes & events expose complete tab semantics: `id`, `aria-controls`, linked
  `tabpanel` labels, roving `tabIndex`, and Arrow/Home/End navigation.
- The Phase 3.3 Dialogue tab sits between Events and Proposals and shares the controlled drawer
  view so a source jump returns to the same tab.
- The Project dialog and Entities drawer now load on demand. The main bundle falls from 578.02 kB
  to 489.96 kB, and the Vite size warning is cleared.
- Shared Playwright setup now lives in `apps/desktop/e2e/support/fixtures.ts`. Each spec uses the
  same clean mock state, demo opener, project opener, and entity helper.
- The Project dialog uses one `max-w-4xl` shell and keeps the selected tab across close and
  reopen. Nested frame and timeline editors still reset.
- Semantic `text-meta` (11.2 px) and `text-micro` (10 px) tokens replace the 8–10 px metadata
  classes on high-traffic surfaces.
- `ProjectDialog` is now a small tab shell. Project health lives in `project-health-view.tsx` and
  narrative structure in `narrative-structure-view.tsx`.
- The detailed Phase 3.1 plan now fixes the schema checks, archived candidate reads, excerpt
  spacing, scalar offsets, scan ordering, infinite list, source return, and commit slices.
- Accessibility tests run with reduced motion. The shared animation wait stays in the
  accessibility spec until another spec needs it.

### Fixed

- Story graph layout from the Phase 5.2 browser audit: the deterministic grid keeps outer nodes
  inside the panel at desktop widths, panel height uses the same row count as node placement, SVG
  edges use non-scaling strokes, and selected nodes remain opaque over edge lines. Added
  `story-map-model.test.ts` coverage for grid bounds and dimensions.
- Phase 4.2 author audit fixes: entity evidence and matching-reveal source jumps now pass the full `SourceTarget` (revision and character range) through the workspace revision guard, reject a source whose revision changed before the click, and offer **Back to entities**. Reader reveals require an explicit committed block, and both evidence and reveal dialogs show **Revision N · block-0** using the new `revisionNumber` on `CommittedBlocks` instead of a truncated revision UUID. Knowledge dialogs zero story-context cache time, disable frame, timeline, and event selectors while loading, and withhold archived labels until structure and events resolve so existing context never flickers as archived. Conflict warnings now list each conflicting record's stance, accuracy, and review with a **Go to record** focus jump; Confirm, Reject, Defer, Supersede, Archive, and Cancel keep focus on the card, Edit button, or Add button. The Reveals tab adds All/Current/Stale/No match status filters with counts and an empty-filter reset, and the matching-rule explanation appears once per section. Accuracy helper text clarifies that accuracy describes the story, not the character's belief.
- Removed the redundant archive-state success toast that covered state controls at 760 px; the
  updated list and restored focus now confirm the archive.
- Stale evidence warnings and alias ambiguity warnings now use the defined darker brass token,
  fixing low contrast found by the character stale-evidence axe check.
- Removed the redundant evidence-attached toast that covered drawer and dialog actions, and zeroed
  animation delays under reduced motion so content appears immediately. Added Playwright
  regressions for both audit findings.
- Escape now closes only the topmost open dialog in the desktop client. A module-level dialog
  stack in the shared dialog primitive claims each Escape keydown before Radix's per-layer
  listeners, calls only the top dialog's close path, and lets Radix restore focus to that dialog's
  opener. Nested dialogs therefore leave their parent open with focus inside it. This covers
  review dialogs, entity and scene dialogs, narrative frame dialogs, and every other dialog built
  on `DialogContent`.
- Event proposal source jumps now pass the exact Unicode scalar range and selected surface to the
  editor, so excerpts with leading or trailing ellipsis select the event sentence rather than a
  matching excerpt fragment.
- Long proposal and mention review dialogs keep their footer actions visible at 760×900 by
  scrolling the body independently.
- The Scenes & events drawer restores the active tab after a source jump, including the Dialogue
  tab.
- Dialog opening no longer jumps left before settling, because the animation uses `scale` instead
  of a competing `transform`.
- The style profile save action now stays visible below the scrolling fields. The dialog fits a
  1280×800 viewport.
- Project tabs now expose `aria-controls`, linked tab panels, roving focus, and Arrow, Home, and
  End key navigation.
- Dialogs return focus to the button that opened them, including history, search, entities, and
  the new project dialog.
- The project name in the workspace header no longer wraps under the toolbar at narrow widths.
- The Project dialog no longer changes width between Project, Narrative structure, and Style
  profile at 1440, 1280, or 760.
- Saving a style profile no longer shows a duplicate success toast over the dialog footer or editor
  status bar. Opening a project no longer leaves an “Opened …” toast on screen.
- Entity, fact, relationship, world profile, scene, event, frame, and timeline saves no longer
  stack success toasts over their drawer or dialog. The updated view is the confirmation.
- Icon-only header actions now have native `title` text for pointer users.
- Small metadata is at least 10 px, with 11.2 px for ordinary metadata.
- Axe scans no longer race dialog opening animations.

### Known issues

- Windows is the only runtime-tested target; macOS and Linux runtime support is later work.
- `mock-backend.ts` remains a large command router; extracting one command group is deferred
  until a new command needs cross-cutting router changes or the file obstructs review.
- DOCX export, PDF, EPUB, project archive, worldbuilding, publication, and AI features are not
  implemented. See `docs/planning/deferred-work.md`.
- Search is lexical only; it does not understand meaning or synonyms.
- Narrative entities, facts, relationships, frames, timelines, scenes, events, and world profiles
  are author-entered. Mentions, scene/event proposals, and dialogue attribution are deterministic
  and local. There is no model-based extraction, pronoun resolution, automatic resolution, merge,
  split, or graph yet.
- Dynamic world state, event consequences, politics, economy, maps, and social simulation are not
  implemented. World profiles are static records.
- Archived entities, relationships, frames, timelines, scenes, events, and world profiles cannot
  be restored from the UI yet.
- Existing facts and relationships keep legacy frame and timeline values. Foreign keys to the new
  structure records are not added yet.
- Evidence anchors cover whole top-level blocks in the UI. A new document revision marks earlier
  evidence anchors stale, even when the quoted text did not change. Derived mention, proposal, and
  dialogue anchors keep their stored revision and are refreshed only by an explicit scan.
- Import treats one file as one chapter. Chapter splitting and multi-document import are deferred.
- Native desktop smoke tests are not yet automated; Playwright runs against the browser preview.

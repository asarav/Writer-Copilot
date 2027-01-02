# Worklog

This is the chronological record of work on Coauthor. It is written so a different person,
model, or agent can resume without reading a prior conversation. For the portable resume guide,
see [`docs/development/handoff.md`](docs/development/handoff.md).

## 2027-01-02 — Phase 8.2 book matter, generated contents, and browser audit fix

- **Browser audit fix:** the Publication studio success toast covered the top-right panel
  controls. Removed the toast and added an inline `Settings saved.` status (`role="status"`) in
  the studio footer area, cleared on edit, close, or export.
- **Schema 29:** migration `0029_publication_matter.sql` adds bounded `dedication` (1,000),
  `acknowledgments` (4,000), `about_author` (2,000), and `include_table_of_contents` (default
  on) to `publication_settings`; `LATEST_SCHEMA_VERSION` is 29; schema 28→29 upgrade test covers
  backup, defaults, and checks. The archive import migration test also drops
  `publication_settings` when it downgrades its fixture to schema 21.
- **Rust core:** multiline matter validators (CRLF normalized, `\n`/`\t` allowed, trimmed,
  bounded), DTO fields, persistence, preflight `contents` check, and page estimates that count
  title, contents, matter, and chapters. PDF writer adds dedication (no printed heading),
  generated contents page with book groups, chapters, and accurate printed page numbers,
  acknowledgments, and about the author pages, with wrapped titles and continuation pages.
  EPUB writer adds matter XHTML documents with semantic `epub:type`, nav entries, and puts
  `nav.xhtml` in the spine only when contents are enabled.
- **Contracts/mock/UI:** regenerated contracts (`PublicationSettings`, `SavePublicationSettingsInput`,
  324 types). Mock parity adds matter validation, save persistence, TOC detail, schema 29, and
  estimated pages. Publication studio adds matter textareas with counts, an accessible contents
  checkbox, and the inline saved status; the `sonner` import was removed from the studio. Docs:
  ADR 0047, `phase-8.2-plan.md`, component/module specs, roadmap, deferred work, product
  assessment, traceability, handoff, AGENTS, and `pnpm agents:sync`.
- **Browser verification:** Playwright author walkthrough against the Vite mock at 1440×900 and
  760×900 covered the studio, matter fields, contents toggle, export dialog, and preflight, with
  zero console errors and zero external requests; screenshots reviewed. Native Tauri PDF/EPUB
  export was not run in this session.
- **Audit follow-up:** the PDF writer now measures the real page spans of dedication,
  acknowledgments, and about the author before it builds the contents page, so multi-page matter
  keeps every printed page number accurate; two Rust tests cover long matter with exact contents
  labels and wrapping/continuation across contents pages. The Rust preflight contents text now
  matches the mock (`in reading order.`), studio matter counters count Unicode code points like
  the domain (no UTF-16 `maxLength`), and `Settings saved.` sits in the footer so it stays
  visible at 760 px. README, AGENTS.md, and ADR 0047 no longer describe book matter or the
  contents page as missing; `pnpm agents:sync` was rerun.
- **Verification:** all five gates pass: `pnpm check` (650 Rust passed, 1 ignored; 271 Vitest
  tests; 39 agent adapters), `pnpm contracts:check` (324 types current), `pnpm build`,
  `pnpm test:e2e` (128 passed, 1 skipped), and `pnpm test:a11y` (39 passed). Next slices remain
  planned: blurb/synopsis with local grounded drafting (8.3), cover and spine (8.4), interior
  images and print profiles (8.5), and export history with custom ordering (8.6).

## 2027-01-02 — Game-story toolchain direction recorded

- **Assessment:** mapped the game-story suggestions to existing features. Schema-first narrative
  records, revision-anchored evidence, deterministic editorial signals and continuity checks,
  story graph/timeline/map, offline Research binder, context preview, and the opt-in loopback
  local assistant already exist. Missing: `.ink`/Yarn/CSV/JSON/AI-ready Markdown interchange,
  character arcs, explicit world flags, life/death semantics with plot-hole checks, and external
  bring-your-own-key providers.
- **Decisions (ADR 0046):** canonical storage stays SQLite plus ProseMirror revision files; Ink,
  Yarn (`.yarn`), CSV, Markdown, and JSON are transport or derived export formats only.
  Deterministic checks come before AI. Re-import keeps source copies, creates new
  revisions/documents, and never silently overwrites records. BYOK external providers stay under
  ADR 0007 and Phase 6.4 with OS-protected or environment credentials and per-transfer consent;
  the local loopback assistant (Ollama-compatible endpoint) remains the zero-cost path. No
  provider, key storage, schema, or runtime code was added.
- **Docs and agent workflow:** added `docs/adr/0046-game-story-interchange.md` and
  `docs/planning/game-story-toolchain-plan.md` (suggestion assessment, planned slices,
  dogfooding acceptance for Projects 1 and 3); updated `AGENTS.md` with game-story rules and a
  plan link, regenerated `.github/copilot-instructions.md` with `pnpm agents:sync`, and updated
  the ADR index, roadmap, deferred work register, product assessment, requirements traceability,
  and handoff guide.
- **Next concrete action:** implement planned slice 2 (read-only AI-ready Markdown and JSON
  story-graph snapshot exports with a mapping specification), then write the schema ADR for
  character arcs, world flags, and life/death rules.
- **Verification:** prettier, `pnpm agents:check`, and `pnpm check` pass. No contracts, build
  artifacts, or tests changed, so `contracts:check`, `build`, `test:e2e`, and `test:a11y` were not
  rerun for this documentation-only slice.

## 2027-01-02 — Interface polish after visual audit

- **Project desk header:** the **View** picker moved out of the tab row into the dialog header
  beside the project description, so the tab strip spans the full dialog width and wraps into two
  clean rows at 1440 and 760 px. Opening the desk focuses the active tab instead of the picker.
- **Export dialog:** widened from `max-w-lg` to `max-w-2xl`; format cards use `text-sm` titles,
  `text-xs` descriptions, larger radios, and more padding so three columns stay readable at desktop
  widths and two columns stay readable at 760 px.
- **Story graph filters:** the entity kind, relationship kind, frame, and timeline selects use a
  two-column grid instead of four, keeping labels on one line and full option text visible.
- **Go to palette:** destinations and record results render under one heading per group instead of
  repeating the group on each row; entries with the same group merge even when record results
  arrive in mixed kind order, and keyboard order follows the merged display order. Option ids,
  flat indices, and accessible option names are unchanged.
- **New project dialog:** the title placeholder reads `Name your novel` in faint italic serif
  instead of a demo title that looked typed.
- **Typography:** eyebrow letter spacing reduced from 0.24em to 0.18em for easier scanning.
- **Coverage:** `project-dialog-tabs.spec.ts` checks initial focus on the active tab and that the
  picker sits above the tab strip at 1440, 1280, and 760 px; `publication.spec.ts` checks the
  header Export dialog bounds and two-column format grid at 760 × 800; `go-to-palette.test.tsx`
  checks merged non-consecutive groups and mixed record kinds.
- **Verification:** all five gates pass: `pnpm check` (270 Vitest tests; 39 agent adapters),
  `pnpm contracts:check` (324 types current), `pnpm build`, `pnpm test:e2e` (128 passed, 1 skipped),
  and `pnpm test:a11y` (39 passed). Checked changed screens with Playwright screenshots at
  1440×900, 1600×900, and 760×900. The native Tauri shell was not opened in this session.

## 2027-01-02 — Phase 8.1 audit follow-up

- **Export loop:** the header **Export** dialog now shows a **Publication setup** summary for
  PDF/EPUB (title, author or **No author set**, trim, body text, line spacing), warns when no
  author is set, and offers **Publication studio…**, which closes Export and opens the shared
  workspace-level studio dialog. Switching format clears the previous export result. The studio
  dialog moved out of `ProjectDialog` to `WorkspaceScreen` so both entry points share one
  instance.
- **Defects fixed:** preflight load errors show **Try again** instead of a dead end; the studio
  form sets `noValidate` so an empty title shows the inline `Publication title is required.`
  alert; mock `save_publication_settings` validates `trimSize`; EPUB `sanitized_modified` takes
  characters safely and never panics on non-ASCII input; preflight counts use singular/plural
  wording (`0 chapters · 0 words · about 1 page`); `CHANGELOG.md` duplicate bullet removed.
- **Shared geometry:** `domain::publication::page_metrics` now owns page margins and usable area
  for both the PDF writer and preflight estimates; the browser mock copies the same margins.
- **Coverage/docs:** Playwright covers the header Export → Publication studio path and 760 × 800
  footer fit; axe covers the header PDF setup and Publication studio at 1440 × 1000 and
  760 × 800; RTL covers empty-title validation and Export dialog summary/stale-result clearing;
  mock test covers invalid trim size; Rust test covers non-ASCII EPUB timestamps. ADR 0045,
  component spec, plan, and CHANGELOG match the shipped layout.
- **Verification:** all five gates pass: `pnpm check` (644 Rust passed, 1 ignored; 269 Vitest
  tests; 39 agent adapters), `pnpm contracts:check` (324 types current), `pnpm build`,
  `pnpm test:e2e` (128 passed, 1 skipped), and `pnpm test:a11y` (39 passed). Native Tauri export
  path remains unrun in this session.

## 2027-01-02 — Phase 8.1 publication export, preflight, and browser audit fixes

- **Browser audit fixes:** both Research dialogs now use a flex column with a scrollable body and
  a sticky footer, show `Press Ctrl+Enter to save. Esc closes.` beside the buttons, and keep
  Save/Cancel always reachable. Note badges read `Certainty: {label}`, note source jumps read
  `Show source: {title}`, and `/` focuses Research search through `useSlashShortcut`. The
  workspace header collapses project and tool labels at narrower widths so the chapter title stays
  readable at 1440–1600 px; the sidebar project title wraps to two lines.
- **Publication Studio slice 1:** schema 28 adds `publication_settings` with a 27→28 upgrade test.
  Rust adds `domain/publication.rs`, `dto/publication.rs`, `application/publication.rs`,
  deterministic PDF 1.4 (`pdf_writer.rs`, built-in Times fonts, WinAnsi, no embedded fonts,
  images, or timestamps), deterministic EPUB 3 (`epub_writer.rs`, stored `mimetype` first, OPF
  metadata, nav, XHTML chapters, reflowable CSS), and `pdf`/`epub` support in `export_project`.
  New commands `get_publication_settings`, `save_publication_settings`, and
  `get_publication_preflight` are wired through Tauri, contracts (324 types), and the browser mock
  (schema 28).
- **Publication studio UI:** Project desk → Overview opens the Publication studio dialog with
  metadata/layout fields, read-only preflight, Save settings, and Export PDF/EPUB. Export saves
  the visible settings first, then writes committed chapters and shows path/warnings in a result
  card at the top of the panel. After a browser check showed the export buttons were below the
  fold at 900 px height, the actions moved to the sticky footer and validation alerts moved to the
  top of the panel. The header Export dialog lists PDF and EPUB.
- **Verification:** manual browser test at 1600×900 covered the Publication studio dialog
  (validation alert, A5/author/language save, auto-save before PDF export, result card, EPUB
  export, persisted settings) and Research (badges, Show source, sticky dialog footer with hint,
  `/` search focus). All five gates pass: `pnpm check` (643 Rust passed, 1 ignored; 267 Vitest
  tests; 39 agent adapters), `pnpm contracts:check` (324 types current), `pnpm build`,
  `pnpm test:e2e` (125 passed, 1 skipped), and `pnpm test:a11y` (38 passed). Raised the world-rules
  RTL timeout to 45 s after one load-related timeout. The native Tauri PDF/EPUB file path was not
  run in this session; browser verification used the mock backend.
- **Docs:** ADR 0045, component/module specs, Phase 8.1 plan, roadmap, product assessment, deferred
  work, traceability, README, AGENTS, handoff, and CHANGELOG updated.

## 2026-12-17 — Phase 6.8 source jump and docs cleanup

- **Research note source jump:** note cards now show **Open source** for each active linked source.
  It switches to **Sources**, clears search and filters, scrolls the source card into view, and
  moves focus to it. Archived sources stay labeled and do not jump. RTL and Playwright regressions
  added; the accessibility spec uses exact section-button names so the new control cannot collide.
- **Docs:** removed stale ten-tab and planned-6.8 text from product assessment, deferred work,
  README, component specs, ADRs/plans, changelog, worklog, and persona walkthrough; the Phase 6.8
  plan and component spec now document the note-to-source jump.
- **Verification:** all five gates passed: `pnpm check` (626 Rust tests passed, 1 ignored; 263
  Vitest tests; 39 agent adapters), `pnpm contracts:check` (319 types current), `pnpm build`,
  `pnpm test:e2e` (124 passed, 1 skipped), and `pnpm test:a11y` (38 passed). No temp files remain.

## 2026-12-17 — Local assistant default budgets

- **Defaults:** raised the Local assistant default timeout from 30 to 60 seconds and the default
  maximum output from 600 to 1,200 tokens in the Rust domain constants, mock defaults, and
  tests; updated `docs/components/local-assistant.md` and `CHANGELOG.md`. Both remain
  configurable (timeout 5–120 seconds, output 64–2,000 tokens).
- **Commit scope:** this commit also includes the full Coauthor rename and the Ollama/Qwen
  local assistant fixes that were in the working tree.
- **Verification:** all five gates passed after the default change: `pnpm check` (626 Rust tests
  passed, 1 ignored; 262 Vitest tests; 39 agent adapters), `pnpm contracts:check` (319 types
  current), `pnpm build`, `pnpm test:e2e` (124 passed, 1 skipped), and `pnpm test:a11y` (38
  passed). No temp files remain.

## 2026-12-17 — Full rename to Coauthor

- **Scope:** renamed the product, window title, docs, npm packages (`@coauthor/desktop`,
  `@coauthor/contracts`), Rust crates (`coauthor-core`, `coauthor-desktop`), app identifier
  (`com.coauthor.desktop`), default project folder (`Documents/Coauthor`), project/revision/
  draft/archive formats, `.coauthorarchive` extension, lock file (`.coauthor.lock`), and browser
  storage keys (`coauthor.*`). The GitHub remote and repository URL stay `asarav/Writer-Copilot`.
- **Compatibility:** startup copies legacy `com.writercopilot.desktop` app data when the new
  directory has no `state.json`; legacy `writer-copilot-project`, `writer-copilot-revision`,
  `writer-copilot-recovery-draft`, and `writer-copilot-archive` formats plus `.wcparchive`
  archives remain accepted; browser storage migrates `writer-copilot*` keys to `coauthor*`.
- **Verification:** all five gates passed before the final commit: `pnpm check` (626 Rust tests
  passed, 1 ignored; 262 Vitest tests; 39 agent adapters), `pnpm contracts:check` (319 types),
  `pnpm build`, `pnpm test:e2e` (124 passed, 1 skipped), and `pnpm test:a11y` (38 passed). No temp
  files remain.

## 2026-12-17 — Local assistant Ollama/Qwen probe

- **Probe:** ran a temporary Rust probe against the real loopback Ollama endpoint
  `http://127.0.0.1:11434/v1/chat/completions` with a five-block chapter and the
  `check_prose_style` version 4 template.
- **Defects found:** `qwen3.5:9b` (thinking-capable) returned no visible draft after ~22s because
  hidden reasoning consumed the 600-token output budget; `qwen2.5-coder:7b` returned five notes
  with no `SOURCES:` lines, so advisory-note extraction saved zero notes.
- **Fixes:** loopback requests now send `reasoning_effort: "none"`; the prompt adds a shared
  closing reminder after the context block requiring `SOURCES:` on every note; the runtime
  detects reasoning-only and output-limit-only responses and returns clear errors. Added Rust
  regression tests, corrected the mock `summarize_scope` instructions, and updated the component
  spec to list all seven version 4 templates.
- **Real re-probe:** with fixes and the fixed prompt, `qwen3.5:9b` completed in ~21.2s (first
  visible text ~7.0s) and extracted 3 cited notes at the default 600-token cap; its raw draft was
  cut mid-citation. With 1,200 tokens and a 60s timeout it completed in ~28.2s and extracted 5
  cited notes (caught the grammar error and repeated imagery; missed one cliché and gave some
  generic suggestions). `qwen2.5-coder:7b` completed in ~9.5s and extracted 1 cited note, but
  gave weaker coverage. Recommend 1,200 output tokens and 60s timeout for `qwen3.5:9b`.
- **Current-tree creative probe:** a temporary Rust probe using the current prompt code and
  `explore_creative_angles` with `qwen3.5:9b` at 1,200 output tokens / 60s timeout completed in
  ~31.8s and extracted 6 cited notes (4,158 characters); the request ended with the shared
  closing reminder and carried `reasoning_effort: "none"`. Temporary probe removed.
- **Tests added/updated:** Rust `every_template_prompt_ends_with_citation_reminder` covers all
  seven templates; `non_loopback_request_is_never_sent` binds a listener on `127.0.0.2` and
  proves no request arrives; reasoning-only, output-limit-only, and empty invalid-model tests
  assert distinct error messages; mock `summarize_scope` instructions now match Rust and the
  mock template test checks the wording.
- **Final verification:** all five gates passed with the changes uncommitted in the working
  tree: `pnpm check` (622 Rust tests, 260 Vitest tests, 39 agent adapters), `pnpm contracts:check`
  (319 types current), `pnpm build`, `pnpm test:e2e` (124 passed, 1 skipped), and
  `pnpm test:a11y` (38 passed). No temp files remain; nothing was committed or pushed.

## 2026-12-17 — Phase 6.8 offline research workspace

- **Scope:** delivered the optional offline, author-entered research workspace under ADR 0044:
  schema 27 (`0027_research_workspace.sql`) adds `research_sources`, `research_notes`,
  `research_note_sources`, and `research_note_links`; `LATEST_SCHEMA_VERSION` becomes 27 with a
  schema 26→27 upgrade, pre-migration backup, preserved rows/indexes, and foreign-key check.
- **Core/contracts:** domain validation, DTOs, and `ProjectSession` commands cover notes, sources,
  source links with locator/excerpt, and active document/scene/event/entity links. Six typed
  Tauri commands and regenerated contracts add 10 types (329 total). Audit rows store ids only;
  no manuscript/canon mutation. URLs are citation text only and never fetched or opened.
- **UI/mock/tests:** eleventh **Research** Project tab after **Themes & tone** with **Notes** and
  **Sources** sections, search and certainty/type filters, Copy note/citation, note-to-source and
  linked record jumps, Edit/Archive, focus-managed native dialogs with Ctrl/Cmd+Enter and Escape, empty/error
  states with Terms link, and glossary entries. Mock parity in `lib/mock/research.ts` with
  deterministic seed and schema 26→27 normalization. Rust, mock, RTL, Playwright, and axe
  coverage added at 1440×1000, 1280×800, and 760×900; tab-count tests updated from 10 to 11.
- **Verification:** all five gates passed: `pnpm check` (260 Vitest tests, 617 Rust tests, 39
  agent adapters), `pnpm contracts:check` (319 types), `pnpm build`, `pnpm test:e2e` (124 passed,
  1 skipped), and `pnpm test:a11y` (38 passed). A final browser audit at 1440×1000, 1280×800, and
  760×900 confirmed 0 px overflow on Research and tab strips, 0 console/page errors, and 0
  non-loopback requests; Local draft and Advisory notes still render at all three sizes.

## 2026-12-17 — Author audit, docs cleanup, and Phase 6.7 creative analysis

- **Author audit:** temporary Playwright Chromium automation against the running Vite mock at
  `http://localhost:1420` across 1440×1000, 1280×800, and 760×900 covered Home, the editor write
  and commit loop, all Project desk views, Review signals, Context preview, Local assistant
  settings and a cited draft, Advisory notes decisions and source excerpts, and the 760px
  toolbar. All three widths had 0 px page and panel horizontal overflow, 0 console/page errors,
  and 0 non-loopback requests; advisory decision controls stayed in the card header and cited
  excerpts visible without scrolling at 1440×1000 and 1280×800. No new UI or copy defect was
  confirmed; the three `a5fcff4` friction fixes held. Evidence is recorded in
  `docs/planning/persona-walkthrough.md`.
- **Docs cleanup:** recorded `a5fcff4` in WORKLOG and CHANGELOG, removed the duplicate roadmap
  6.5 line, updated stale Phase 6.6/6.7 status text in roadmap, deferred-work, product
  assessment, README, AGENTS, handoff, and traceability, and listed all five Review sections.
- **Schema 26:** migration `0026_creative_analysis.sql` widens template id checks in
  `intelligence_runs`, `intelligence_suggestions`, and `advisory_notes` and adds nullable bounded
  `dimension` (80), `alternatives` (1200), and `uncertainty` (600) columns to `advisory_notes`,
  preserving rows and indexes. Manifest stays 1; pre-migration backup; foreign keys disabled
  only during migrations and checked before use.
- **Templates and parser:** all seven templates are version 4. New `explore_creative_angles`
  ("Explore creative angles") and `suggest_story_directions` ("Suggest story directions") ask
  for `NOTE / DIMENSION / OBSERVATION / SUGGESTION / ALTERNATIVES / UNCERTAINTY / SOURCES` with
  citations, uncertainty, alternatives, and explicit no-score/no-originality-verdict/no-defect
  guardrails. Missing creative fields become "Not stated by the model"; old notes keep null
  fields. The parser stays tolerant, strips citations, bounds all fields, and stores only
  anchored notes.
- **UI, contracts, mock, tests:** generated contracts add the three optional fields and two new
  template ids; mock parity includes deterministic cited creative drafts and schema 25→26
  normalization; Local draft lists seven templates with exploratory-interpretation copy;
  Advisory notes shows compact Dimension, Alternatives, and Uncertainty blocks while keeping
  decisions in the header and excerpts visible. Rust, mock, RTL, Playwright, and axe coverage
  added; ADR 0043, `phase-6.7-plan.md`, and `components/creative-analysis.md` added with
  advisory-notes docs updated.
- **Verification:** all five gates passed after the change: `pnpm check` (257 Vitest tests, 603
  Rust tests, 39 agent adapters), `pnpm contracts:check` (309 types), `pnpm build`,
  `pnpm test:e2e` (122 passed, 1 skipped), and `pnpm test:a11y` (37 passed). The mock backend
  stayed at 6,410 lines without new IPC commands.

## 2026-12-16 — Author browser audit

- **Method:** temporary Playwright Chromium automation against the running Vite mock at
  `http://localhost:1420` across 1440×1000, 1280×800, and 760×900: first run/new project, writing
  loop (draft/save/commit, split, search, Go to, shortcuts, keyboard save/close), all 10 Project
  desk views through the View picker, and Review/Context preview/local assistant cancel/fail/
  retry/copy/dismiss/notes across three widths. 246 evidence records; zero console/page errors and
  zero non-loopback requests.
- **Confirmed defect fixed:** Keyboard shortcuts dialog scrollable shortcut list at 1280×800 was
  not keyboard-focusable (`scrollable-region-focusable`, serious). Added a focusable **Shortcut
  list** region with visible focus outline; RTL checks `tabindex`, Playwright checks PageDown
  scrolls the list, and axe checks the dialog at all three widths.
- **Docs/screenshot:** refreshed `docs/screenshots/local-assistant.png` (cited draft, note handoff,
  recent drafts), replaced the persona walkthrough audit section with the real browser evidence
  and friction observations, updated captions. All 10 views and 5 Review sections: 0 px horizontal
  overflow and 0 axe violations at all three widths.
- **Verification:** `pnpm check` passed (253 Vitest tests plus Rust/clippy/format/agents checks);
  `pnpm contracts:check` passed (309 types); `pnpm build` passed; `pnpm test:e2e` passed (116
  passed, 1 skipped); `pnpm test:a11y` passed (36 passed, including Keyboard shortcuts at three
  widths).

## 2026-12-17 — Phase 6.6 contextual prose and style checks

- **Audit pass:** re-ran the author browser pass at 1440×1000, 1280×800, and 760×900 through the
  editor, Project desk, Review sections, local assistant, cited notes, toolbar tooltip, Terms,
  shortcuts, and Go to. Zero console errors, zero non-loopback requests, and zero horizontal
  overflow. The new friction fixes held. Recorded the pass in
  `docs/planning/persona-walkthrough.md`.
- **Schema 25:** migration `0025_prose_style_checks.sql` rebuilds `editorial_signals`,
  `intelligence_runs`, `intelligence_suggestions`, and `advisory_notes` with widened checks and
  preserves rows/indexes. `Database::open` disables foreign keys only during migrations,
  re-enables them, and runs `PRAGMA foreign_key_check` before use.
- **Deterministic rules:** ruleset v2 adds `cliche_phrase` (24 fixed phrases, once per phrase per
  paragraph) and `repeated_phrase` (four-word phrase in at least three paragraphs, first
  occurrence, up to eight per chapter). Both are advisory observations, not defects or scores.
- **Local template:** version 3 adds `check_prose_style` ("Check prose and style") for possible
  clichés, voice/POV/tense/distance drift, and repeated phrasing using the selected scope and
  style profile. Output uses the existing cited note format and lands in **Review → Advisory
  notes**. The selected template description is shown below the picker.
- **Tests/docs:** Rust rule, template, migration, and foreign-key tests; mock parity and new
  template note test; RTL description/option test; Playwright prose/style flow; axe Editorial
  signals at three sizes; ADR 0042, `phase-6.6-plan.md`, `components/prose-style-checks.md`, and
  roadmap/traceability/deferred/product/handoff/README updates.

## 2026-12-16 — Friction follow-up from the author audit (`a5fcff4`)

- **Commit:** `a5fcff4 fix(desktop): resolve author audit layout frictions`.
- **Local draft visibility:** completing a local run now scrolls the untrusted draft section into
  view with `scrollIntoView({ block: "nearest", behavior: "auto" })`, so the draft text and
  cited-note handoff are visible without manual scrolling. RTL checks the call and Playwright
  asserts `Local draft text` is in the viewport.
- **Icon-only toolbar labels:** top-bar icon actions show a styled hover/focus label (including
  shortcuts where present) below 1024px; History and Project desk show it below 768px while their
  text labels return at wider breakpoints. Playwright checks the hover label at 760px.
- **Toast overlap:** removed the redundant project-created toast; the workspace heading and empty
  state confirm creation. Playwright creates a project at 760px, opens Project desk → Terms, and
  asserts no toast is present.
- **Verification:** `pnpm check`, `pnpm contracts:check`, `pnpm build`, `pnpm test:e2e`, and
  `pnpm test:a11y` passed after the friction changes.

## 2026-12-16 — Phase 6.5 revision-aware advisory notes

- **Schema 24:** migration `0024_advisory_notes.sql` adds `advisory_notes` and
  `advisory_note_anchors` (exactly-one-kind check, cascading run/suggestion/note links, project
  indexes, snapshot excerpts and SHA-256 block hashes); manifest stays 1; pre-migration backup.
- **Core:** DTOs and commands `list_advisory_notes` and `set_advisory_note_status`; template v2
  deterministic `[C#]` citation catalog carried only in memory; pure bounded parser with citation
  stripping and fallback; notes/anchor transactional insert on run completion; fail-closed
  manuscript/record freshness with memoized lookups; decisions, audit metadata only, and raw
  draft dismissal cascade preserving intentional notes; no manuscript or canon mutation.
- **Contracts, mock, UI:** generated contracts include Advisory* types and
  `LocalAssistantSuggestion.advisoryNoteCount`; modular mock parity in
  `src/lib/mock/advisory-notes.ts` with schema 23→24 defaults; **Review → Advisory notes** fifth
  section with filters, source cards, Copy, Open passage/record, Mark intentional, Dismiss,
  Reopen, and stale-source disabling; Local draft note count/link and no-citation message.
- **UX audit fixes:** platform-aware `modShortcut("Enter")` save hints in all eight dialogs and
  clarified Context preview privacy copy about opt-in loopback Local drafts; Terms glossary adds
  Local draft and Advisory note.
- **Docs/tests:** ADR 0041, `phase-6.5-plan.md`, `components/advisory-notes.md`, plus data-model,
  local assistant, context preview, editorial brief, roadmap, traceability, deferred register,
  product assessment, README, and handoff updates. Rust, mock, RTL, Playwright, and axe coverage;
  split of `mock-backend.ts` recorded as deferred with an explicit trigger.

## 2026-12-16 — Phase 6.3 opt-in local model runtime

### Delivered

- **Settings and permission:** app-level `state.json` field `localAssistant` with `enabled`
  (default false), loopback plain HTTP `endpoint`, `model`, `contextLimitTokens` (default 8,000,
  1,000–32,000), `timeoutSeconds` (default 30, 5–120), and `maxOutputTokens` (default 600,
  64–2,000). Existing files load with defaults; version stays 1. Endpoint validation accepts
  only `http://` to `127.0.0.1`, `localhost`, or `[::1]` with a path; HTTPS, credentials, query,
  fragment, redirects, proxy environment use, and non-loopback hosts are rejected. Per-project
  `project_assistant_settings.allow_local_assistant` is denied by default and overrides requests.
- **Schema 23:** migration `0023_local_assistant.sql` adds `project_assistant_settings`,
  `intelligence_runs`, and `intelligence_suggestions` with status/positive-value checks, project
  and run indexes, cascade from run to suggestion, pre-migration backup, v22→v23 upgrade, and
  interrupted `running` recovery to failed/`interrupted`. Manifest stays 1. No request bodies,
  stream chunks, recovery drafts, or secrets are stored; endpoint provenance is scheme/host/port
  only.
- **Runtime and templates:** `ureq` plain HTTP client restricted to revalidated loopback with
  proxies and redirects disabled; SSE stream chunks (`choices[0].delta.content`) plus non-stream
  JSON fallback; cancellation flags, timeout, 60,000-character prompt cap, 32,000-character
  response cap, 256 KiB raw cap, and safe error codes/messages. Four versioned inspectable
  templates (`summarize_scope`, `find_contradictions`, `revision_questions`, `explain_signals`)
  wrap package data in `<<<CONTEXT_DATA` / `CONTEXT_DATA>>>` and defuse delimiter markers.
  Ten commands include settings/permission get/save, template list, start/cancel run, run and
  suggestion lists, and suggestion dismissal; `local-assistant-chunk` and
  `local-assistant-complete` events stream to the UI. `LocalRunManager` holds cancel flags;
  background streaming runs in `spawn_blocking`. Finish records provenance even for cancelled
  and failed runs and never edits manuscript, canon, review states, or revision files. Audit
  events store metadata only.
- **Contracts and mock:** generated contracts export 302 types (15 new LocalAssistant and
  permission types). Browser mock parity lives in `apps/desktop/src/lib/mock/local-assistant.ts`
  with settings/endpoint validation, permission checks, schema 22→23 migration and interrupted
  recovery, digest/template checks, deterministic streaming, cancel, failure, provenance, and
  dismissal; mock backend schema expectations moved 22→23. Test-only localStorage hooks simulate
  stream delay, next-run endpoint failure, and digest change; `api.ts` exposes typed commands,
  query keys, and `subscribeLocalAssistantEvents` for Tauri events and mock streams.
- **UI:** provider-free **Local assistant** settings dialog from Project desk Overview and the
  inline prompt in Context preview shows Off/On status, endpoint, model, limits, and **Allow in
  this project**, with inline error alerts, Ctrl/Cmd+Enter save, Escape close, and focus return.
  The **Local draft** panel under Context preview is disabled with plain explanation when off or
  project-denied and links to settings; when ready it shows exact scope digest, model, template
  select, inspectable template instructions, and **Run local draft** (never called
  automatically). Chunks stream into an untrusted draft region with Cancel, Copy, Dismiss,
  error/retry, digest-change guidance, and recent provenance; no Apply or insert action exists.
- **Docs:** delivered statuses updated in phase-6.3 plan, phase-6-rest plan, roadmap,
  traceability (PR-011 implemented and related notes), deferred work, product assessment,
  components, handoff, README, AGENTS, CHANGELOG, and this worklog; added the local assistant
  screenshot.

### Verification

- `pnpm check`: passed (Prettier, ESLint, cargo fmt/clippy, typecheck, Rust and web tests,
  agents). Rust: **585 passed, 1 ignored**. Web: **246 tests across 55 files passed**.
- `pnpm contracts:check`: current, **302 types**.
- `pnpm build`: passed; main chunk 480.49 kB, editor chunk 425.47 kB, fresh browser mock chunk
  255.61 kB, project dialog chunk 338.96 kB, local assistant mock chunk 12.09 kB, entities
  drawer chunk 66.43 kB; no Vite >500 kB warning.
- `pnpm test:e2e`: **113 passed, 1 skipped** (opt-in 130k perf baseline), including 5 new local
  assistant flows with no console errors or external requests.
- `pnpm test:a11y`: **34 passed** with reduced motion, including settings dialog and Local draft
  panel at 1440×1000, 1024×768, and 760×900.
- Temporary logs/artifacts removed; existing preview server left running.

### Delivery

- Committed by slice (Rust core/contracts/mock, desktop UI/tests, delivery docs) and pushed to
  `origin/main` after all gates passed.

### Next steps

- Start Phase 6.5 revision-aware advisory notes with citations on top of the local runtime and
  schema 23 provenance. Keep Phase 6.4 external providers gated on a recorded human
  license/privacy review, provider setup UX, and a separate ADR 0007 plan; then 6.6–6.8.
  Publication PDF/EPUB, freeform board layout, and native Windows CI keep their triggers.

## 2026-12-16 — Author browser audit and UX fixes

### Delivered

- Audited the seeded browser preview at 1440×1000, 1280×800, and 760×900 through author
  journeys (onboarding, editing/autosave/recovery/commit, chapter split/archive/restore, import
  and export, Go to, shortcuts, records/review/continuity/canon/signals/brief, context preview,
  lifecycle and empty/error states). Fixed confirmed issues in a focused slice:
  - Project desk keeps the ten-tab roving tablist and adds a native **View** picker so hidden
    tabs stay directly reachable at all desktop sizes.
  - Go to adds actionable **New chapter** and **Split current chapter** commands; both commit
    pending edits before acting.
  - Editor footer, Save revision, and keyboard shortcut dialog distinguish the local recovery
    draft from a committed revision and use platform-aware Ctrl/Cmd labels.
  - Split chapter dialog reads the active document and commits pending edits before opening,
    removing the stale-editor/pending-text bug.
  - Primary copy replaces developer jargon with plain writer-facing language while keeping the
    local, no-AI-by-default, advisory meaning; fixed overflow, clipping, empty-state, and
    wording defects found in the audit.
- Added focused RTL, mock, Playwright, and axe coverage for the changed UI.

### Verification

- `pnpm check`, `pnpm build`, `pnpm test:e2e` (107 tests, opt-in perf baseline skipped), and
  `pnpm test:a11y` passed after the fixes. Committed as
  `d4821c6 fix(desktop): polish author workflows after browser audit`; Phase 6.3 planning docs
  and ADR 0040 committed as `17225cc docs: plan opt-in local assistant and add ADR 0040`.

## 2026-12-16 — Phase 6.2 post-delivery Context preview browser audit

### Findings and fix

- Re-audited the shipped preview after the default-selection refactor at 1440×1000 and
  760×900 in the Chromium preview against the mock backend. At 760, the Review section
  switcher (`inline-flex shrink-0`, 747 px wide) overflowed the 654 px Project desk content
  pane by 93 px and produced an internal horizontal scrollbar, clipping **Context preview** and
  shifting the whole preview left when focused. Changed the switcher to
  `flex min-w-0 max-w-full flex-wrap` so its buttons wrap within the pane.
- Added a Playwright regression in `context-preview.spec.ts` that asserts at 760×900 that the
  Review panel has no horizontal overflow, `scrollLeft` stays 0, and the preview stays inside the
  pane.
- Confirmed at both widths: default scope is the active chapter with style profile and brief
  metrics on and all other flags off; switching the active chapter updates the default scope;
  Tab moves through all 3 chapter checkboxes, 3 selects, 12 record flags, and 3 provenance
  disclosures in DOM order with visible focus and no trap; Enter toggles every disclosure;
  frame/reveal/record controls update the preview; budget, exclusion, 2,500-token warning, and
  12,500-token oversized-error copy is readable; no page/console errors, no external requests,
  no overflow at page, dialog, pane, or section level, and minimum visible text is 11.2 px.

### Verification

- `pnpm check`: passed (Prettier, ESLint, cargo fmt/clippy, typecheck, Rust and web tests,
  agents). Rust: **547 passed, 1 ignored**. Web: **233 tests across 52 files passed**.
- `pnpm contracts:check`: current, **287 types**.
- `pnpm build`: passed; main chunk 472.90 kB, editor chunk 425.43 kB, browser mock chunk
  254.00 kB, entities drawer chunk 66.42 kB, Project dialog chunk 326.07 kB; no Vite >500 kB
  warning.
- `pnpm test:e2e`: **105 passed, 1 skipped** (opt-in 130k perf baseline).
- `pnpm test:a11y`: **32 passed** with reduced motion.
- Temporary audit spec/screenshots and gate logs removed; preview server stopped.

### Delivery

- Committed as a conventional follow-up fix with docs and the Playwright regression, then pushed
  to `origin/main` after all gates passed.

## 2026-12-16 — Phase 6.2 scoped deterministic context preview

### Delivered

- **Read-only preview command:** `get_context_package` returns a `ContextPackage` with fixed
  section order (manuscript, style profile, brief metrics, entities, facts, relationships,
  scenes, events, character states, knowledge boundaries, continuity, meaning records,
  editorial signals), per-entry provenance, exclusions with counts/reasons, character/token
  estimates at 4 characters per token, 2,000-token warning, 12,000-token oversized error without
  truncation, and a deterministic SHA-256 scope digest. Scope accepts active chapters or one
  inclusive committed block range, optional frame/timeline/reveal limit, and include flags
  (all false by default in the DTO). Cross-project ids, archived chapters, chapters with no
  committed revision, invalid ranges, and oversized scopes are rejected with clear messages;
  recovery drafts are never included. No schema change (schema 22, manifest 1), no audit write,
  no provider or network call, and no automatic edits.
- **Review UI:** **Context preview** is the fourth **Review** section after **Review queue**,
  **Editorial signals**, and **Canon overview**. It shows the "No content leaves this device."
  note, chapter checkboxes, labelled frame/timeline/reveal selects, record include checkboxes,
  budget and scope cards with the full digest, native `<details>` included sections with
  provenance, and exclusions/warnings. Selection ranges are supported in the contract, mock, and
  tests but not exposed in UI yet. UI defaults live in `context-preview-model.ts`; mock parity
  lives in `src/lib/mock/context-package.ts`.
- **Contracts and wiring:** eleven new context DTOs add generated contract types (287 total),
  Tauri command registration, typed API bridge and query key, and mock router case.
- **Docs and planning:** added ADR 0039, `context-preview.md`, and `phase-6.2-plan.md`; updated
  ADR index, context-assembly status, phase 6 rest plan, roadmap, product assessment,
  traceability (PR-010), deferred work, data model, handoff, README, CHANGELOG, and AGENTS.

### Browser audit

- Tested the real browser preview at 1440×1000 and 760×900 with fresh mock storage: no console
  or page errors, no external requests, no horizontal overflow, and minimum visible text
  11.2 px. Focus order moves through chapter checkboxes, frame/timeline/reveal selects, and
  record checkboxes without a focus trap; screenshots read cleanly with no clipping.

### Verification

- `pnpm check`: passed (Prettier, ESLint, cargo fmt/clippy, typecheck, Rust and web tests,
  agents). Rust: **547 passed, 1 ignored**. Web: **233 tests across 52 files passed**.
- `pnpm contracts:check`: current, **287 types**.
- `pnpm build`: passed; main chunk 472.90 kB, editor chunk 425.43 kB, browser mock chunk
  254.00 kB, entities drawer chunk 66.42 kB, Project dialog chunk 326.06 kB; no Vite >500 kB
  warning.
- `pnpm test:e2e`: **104 passed, 1 skipped** (opt-in 130k perf baseline).
- `pnpm test:a11y`: **32 passed** with reduced motion.
- Temporary audit spec/screenshots and gate logs removed; preview server stopped.

### Delivery

- Committed with docs and tests and pushed to `origin/main` after all gates passed.

### Next steps

- Start Phase 6.3 opt-in local model runtime and provider registry from
  [`docs/planning/phase-6-rest-plan.md`](docs/planning/phase-6-rest-plan.md), building on the
  delivered preview contract and staying behind ADR 0007 consent. Provider adapters remain 6.4;
  PDF/EPUB, freeform boards, and native Windows smoke/performance CI keep their triggers.

## 2026-12-16 — Phase 6.1 deterministic editorial brief

### Delivered

- **Read-only brief command:** `get_editorial_brief` returns an `EditorialBrief` with
  reading-order `EditorialChapterBrief` rows from active documents, current committed revisions,
  and saved review records. Metrics cover words, paragraphs, sentences, average sentence length
  (one decimal), dialogue share, reading time at 200 words/minute, latest revision, open
  current-revision signals, shared review queue, continuity, canon counts, active scenes and
  events, and empty/unscened chapters. Stale old-revision signals are excluded. No schema change
  (schema 22, manifest 1), no audit write, no provider or network call, and no automatic edits.
- **Overview UI:** **Editorial brief** sits after the dismissible **Start here** card in Project
  desk → Overview. It shows honest local-only copy, four summary metrics, conditional next-step
  actions for Review queue, Editorial signals, Canon overview, and Continuity, chapter rows with
  attention badges, and **Open chapter** through the workspace save-before-switch path. Action
  derivation lives in `editorial-brief-model.ts`; mock parity lives in
  `src/lib/mock/editorial-brief.ts`.
- **Contracts and wiring:** added `EditorialBrief` and `EditorialChapterBrief` contracts (276
  types), Tauri command registration, API bridge, query key, and mock router case.
- **Docs and planning:** added ADR 0038 and the missing accepted ADR 0007 provider/consent
  boundary, `editorial-brief.md`, `phase-6.1-plan.md`, and the detailed
  `phase-6-rest-plan.md` (6.2 scoped context preview through 6.8); refreshed roadmap, product-gap
  plan, traceability, deferred work, product assessment, data model, handoff, README, CHANGELOG,
  and AGENTS guidance.

### Browser audit

- Tested the real browser preview at 1440×1000 and 760×900 with fresh mock storage: no console
  or page errors, no external requests, no horizontal overflow, and no visible text under 10 px.
  Checked the Start here card, metrics, next-step actions after scanning signals, chapter rows,
  and **Open chapter**; all read cleanly with consistent hierarchy and spacing.
- No UI/UX follow-up was needed. The Start here card is dismissible, so returning authors see
  the brief higher in the Overview.

### Verification

- `pnpm check`: passed (Prettier, ESLint, cargo fmt/clippy, typecheck, Rust and web tests,
  agents). Rust: **532 passed, 1 ignored** (533 total). Web: **227 tests across 50 files passed**.
- `pnpm contracts:check`: current, **276 types**.
- `pnpm build`: passed; main chunk 472.80 kB, editor chunk 425.43 kB, browser mock chunk
  231.50 kB, entities drawer chunk 66.42 kB, Project dialog chunk 309.61 kB; no Vite >500 kB
  warning.
- `pnpm test:e2e`: **101 passed, 1 skipped** (opt-in 130k perf baseline).
- `pnpm test:a11y`: **31 passed** with reduced motion.
- Temporary audit spec/screenshots and gate logs removed; preview server stopped.

### Delivery

- Committed with docs and tests and pushed to `origin/main` after all gates passed.

### Next steps

- Start Phase 6.2 (scoped context preview, deterministic assembly with versioned context package)
  from [`docs/planning/phase-6-rest-plan.md`](docs/planning/phase-6-rest-plan.md). Provider
  adapters stay behind ADR 0007 consent and later gates; PDF/EPUB, freeform boards, and native
  Windows smoke/performance CI keep their existing triggers.

## 2026-12-16 — Author browser audit of product-gap slices and persona fixes

### Findings and fixes

- **Review tab overload:** Canon overview, Editorial signals, and Review queue were stacked in one
  long scroll, so the queue and signals were easy to miss. Review now uses a segmented
  **Review queue** (default), **Editorial signals**, and **Canon overview** switcher, matching the
  Narrative structure and Visuals patterns. Section state is lifted to the workspace so source
  jumps return to the same section, and Go to lists the three sections.
- **Chapter metrics source jump:** **Open source** on a chapter metrics signal searched the
  manuscript for the label “Chapter reading metrics” and repeated it as a quote. It is now
  **Open chapter**, opens the chapter without a find query, and shows only the metrics detail.
- **Signal and block readability:** editorial signal status badges were 9.92 px; they now use
  the 11 px metadata scale. Signal and review-queue block references use 1-based numbering and no
  longer show raw `block-N` IDs in the signal header.
- **Archive and folder pickers:** desktop archive import now has **Choose archive** and destination
  **Browse** pickers; browser preview has **Use sample archive** instead of requiring a typed path.
  Lifecycle duplicate and relocate have a destination folder picker too.
- **Lifecycle validation:** Duplicate and Relocate allowed submission with an empty name or
  destination. Actions now stay disabled with a visible destination hint, and lifecycle dialogs
  submit with `Ctrl/Cmd+Enter`.
- **Copy and layout:** fixed the Start here step 5 mismatch on empty projects, renamed page-level
  **Select all eligible** to **Select all shown** in Review and Continuity, corrected Go-to export
  keywords, and hid duplicate word count and shortcut hints in the editor footer below desktop
  widths.
- **Tests:** added RTL coverage for sample archive restore, lifecycle validation, Start here copy,
  and chapter metrics source payloads; updated Canon review, product gaps, accessibility, and
  continuity tests for the Review sections and wording.

### Verification

- Browser audit at 1440×1000 and 760×900 with fresh mock storage: no console or page errors, no
  external requests, no horizontal overflow, and no visible text under 10 px. Temporary audit spec
  and screenshots were removed.
- `pnpm check`: passed (Prettier, ESLint, cargo fmt/clippy, typecheck, Rust and web tests, agents).
  Rust: **529 passed, 1 ignored**. Web: **219 tests across 47 files passed**.
- `pnpm test:e2e`: **98 passed, 1 skipped** (opt-in 130k perf baseline).
- `pnpm test:a11y`: **30 passed**.
- `pnpm contracts:check`: current, **274 types**.

### Delivery

- Committed with the persona walkthrough fixes as `fix(desktop): polish author workflows after
persona audit` and pushed to `origin/main`.

## 2026-12-16 — Phase 5.4 structured-data maps, author UX cleanup, and product assessment

### Delivered

- **Author UX cleanup (commit `a04be5f`):** renamed the header action to **Project desk** and the
  first tab to **Overview**; standardized **Open Entities** and **Open Scenes & events** labels;
  removed the misleading recent-project count; kept home remove and sidebar chapter actions
  visible at low contrast; centralized shortcut metadata and scoped handlers so the guide matches
  the implementation; added the keyboard-first **Go to** palette (`Ctrl/Cmd+K`) for chapters,
  overlays, Project tabs, and Narrative/Visuals sections; added a top-level error boundary with
  recovery; lifted Narrative and Visuals section state so source jumps return to the exact
  section; raised the smallest functional metadata to 11 px.
- **Schema 21 (`0021_location_map_placements.sql`):** optional author region override per active
  location (`project_id`, `entity_id`, `region_label` ≤80, timestamps, unique project/entity,
  restrictive entity delete, project index); `LATEST_SCHEMA_VERSION` is 21 while the manifest
  schema stays 1. Migration tests cover fresh databases, pre-migration backup, v20→v21 upgrade,
  placement constraints, and restrictive entity delete.
- **Rust domain, DTO, and application modules:** region label validation; effective region equals
  explicit region, else nearest ancestor effective region, else root location name; descendants
  inherit unless they override; **No region** sorts last; deterministic order; active same-project
  locations only; linked profiles, children, seated organizations, scenes, events, transitions,
  and evidence; `get_location_map`, `save_location_map_placement`, and
  `clear_location_map_placement`; audited writes that never edit source records or manuscript.
  Contracts regenerate to 246 types.
- **Browser mock:** `src/lib/mock/location-map.ts` owns parity rules, schema 20→21 migration, and
  demo seed for Saltmere, The Harbour Office (seated at Saltmere; now an organization), and the
  added child location **The Inland Road**; router wiring stays thin in `mock-backend.ts`.
- **UI:** **Map** is the fourth **Narrative structure** section beside **Story graph** (default),
  **Timeline**, and **Frames & timelines**, keeping the Project tabs. The view states “Schematic
  from parent locations and regions; not real-world geography.” and includes region groups,
  roving keyboard location buttons, within-region SVG connectors, search (`/`), Region and
  profile/review filters, counts/reset/no-match, inspector with region source, hierarchy,
  profile review, summary/details, seated organizations, scenes, events, transitions, evidence
  source jumps, **Edit region**, **Open location**, **Open scene**, **Open event**, table view,
  region dialog with suggestions and `Ctrl/Cmd+Enter`/Escape/focus return, empty/loading/error
  states, source return to Map, and list-first 760×900 layout with no overflow.
- **Tests and docs:** Rust location-map service and database tests; mock parity tests; RTL model
  and view/dialog/focus/keyboard/navigation tests; Playwright `location-map.spec.ts`; updated
  story-map, review-queue, accessibility, and fixtures for five demo entities and schema 21; axe
  coverage for map, table, and region dialog at 1440×1000, 1280×800, and 760×900; ADR 0033,
  `phase-5.4-plan.md`, `location-maps.md`, and updated roadmap, traceability (VZ-003 completes),
  data model, narrative structure, visualization studio, deferred work, README, handoff, AGENTS,
  and screenshot table.
- **Product assessment:** recorded in
  [`docs/planning/product-assessment.md`](docs/planning/product-assessment.md). Strengths are the
  offline writing core, revision/search, provenance and evidence, continuity, accessible
  editorial UI, and test/docs discipline. Gaps are full project archive/import and DOCX/PDF/EPUB
  export; deterministic-only intelligence and the overpromising “Copilot” name; ten-tab
  navigation, dense terms, and no global record search/onboarding; one-at-a-time review; and
  project/chapter lifecycle gaps. Recommended order after 5.4: full project archive export/import
  with asset reconciliation, then Phase 6 consent-gated editorial intelligence, then batch
  review, cross-tab search, and lifecycle work; keep Phase 5.5 image providers deferred.

### Verification

- `pnpm format`, `pnpm check`: passed (format, ESLint, cargo fmt/clippy, typecheck, Rust + web
  tests, agent validation). Rust: **486 passed**. Web: **204 tests across 45 files passed**.
- `pnpm contracts:check`: current, **246 types**. `pnpm build`: passed.
- `pnpm test:e2e`: **89 passed, 1 skipped** (90 total; opt-in 130k perf baseline skipped).
- `pnpm test:a11y`: **28 passed**.
- Refreshed README screenshots at 1440×1000 under `docs/screenshots/`, including `map.png`;
  inspected the map capture and the 1280×800 and 760×900 temporary captures: no console or page
  errors, no horizontal overflow, list-first layout retained. Documented no-external-requests
  checks pass in the Playwright specs.
- Preview server stopped; temporary screenshot script and captures removed.

### Delivery

- Committed separately as `a6d128e` (docs plan and specifications), `ae04674` (backend, contracts,
  and mock parity), `6636986` (Map UI, tests, and README-owned code changes), and the final
  docs/screenshots commit.

## 2026-12-16 — Phase 5.3 live browser verification

### Evidence

Fresh production build served on `127.0.0.1:1420`; fresh browser context per viewport at
1440×1000, 1280×800, and 760×900; seeded demo plus one new project per viewport. Fourteen live
checks per viewport passed with console, pageerror, requestfailed, and external-request monitors
active throughout.

- **Visuals Library filters (all three sizes):** labels Search, Type, Rights, and Canon present;
  Type has `All types · 3` plus Character 1, Rights has `All rights · 3` plus Unreviewed 1, Canon
  has `All statuses · 3` plus Approved 1 (and All options for every select); `/` focused the
  search field; search `Mara` showed `Showing 1 of 3 visual assets`, reset restored `Showing 3 of
3`; Type=Character with Canon=Published showed `No visual assets match these filters.`, the
  explanatory copy, and Reset filters; gallery first card was above the dialog footer at every
  size.
- **Boards studio (all three sizes):** seeded canon and mood boards showed canon/rights badges,
  visible card action buttons, disabled group-edge Move earlier, and the explicit
  `Exploratory · Not canon approved` marker; New board validated an empty title, created via
  `Ctrl/Cmd+Enter`, focused the new heading, showed the empty board copy, and returned focus to
  New board after Escape; added visual asset, entity, scene, event, and meaning-record cards with
  size, group, and note; duplicate candidates were disabled and labeled `Already on board`;
  picker no-match copy appeared; Edit item changed size to Tall and note, Esc returned focus to
  the Edit item button; Enter on Move earlier reordered People, announced the result in the live
  status region, and focused the fallback Move later action at the group edge; Enter on Remove
  announced removal and focused Add item; Delete board confirmation explained that source
  records stay unchanged, Esc returned focus to Delete board, confirmed delete removed only the
  board and its items, and all 3 library assets remained; corrupt state showed `Could not load
boards.` with Retry and recovery after restoring state; a new project showed `No boards yet.`
  with Create your first board.
- **Project tab strip (all three sizes):** clicked all tabs, plus Review, Continuity, and
  Project again; the active tab stayed selected, inside the tablist bounds, and inside the
  viewport. Keyboard ArrowLeft walked Continuity to Project, End selected Continuity, and Home
  selected Project, each time with the active tab focused and in view.
- **Shortcut guide (all three sizes):** all nine descriptions and key labels matched the
  implemented shortcuts, including “Focus search or filters in the open list or board view”;
  `?` opened the guide; Esc closed it and returned focus to the Keyboard shortcuts button;
  `Ctrl/Cmd+Shift+E` opened Entities, `Ctrl/Cmd+Shift+F` opened manuscript search, `Ctrl/Cmd+F`
  opened find, and `Ctrl/Cmd+S` committed Revision 2 from the editor at all three sizes. `/`
  focused Library search only; it did nothing on Boards; the nested Add item dialog received
  `/` and `?` in its Search field without opening the guide; Esc closed only the nested dialog and
  returned focus to Add item.
- **Surface checks (all three sizes):** no console errors, page errors, failed requests, or
  external requests; no horizontal overflow or clipped controls across Library, seeded canon and
  mood boards, authored five-card board, and empty boards on the new project; no visible text
  under 10 px.
- **README screenshots:** every README image row resolves to `docs/screenshots/`; fresh 1440×1000
  captures of Library, canon board, and mood board differ from the checked-in `visuals.png`,
  `boards.png`, and `boards-mood.png` by 352 pixels in a 48×10 region at the dialog bottom edge
  (0.024%, border anti-aliasing); the UI content matches the final build.

### Delivery

- No code or test defects were found; this verification record is the only change. The preview
  server was stopped and temporary audit files were removed.

## 2026-12-16 — Phase 5.3 plan audit and coverage closure

### Delivered

- Audited current HEAD against ADR 0032, `docs/planning/phase-5.3-plan.md`,
  `docs/components/visual-boards.md`, and the approved plan: schema 20 migration with
  `LATEST_SCHEMA_VERSION` 20; `visual_boards` and `visual_board_items` columns, constraints,
  unique target, cascade delete, and indexes; polymorphic target validation with archived
  labels, unavailable items for missing targets, canon/mood asset rules, superseded rejection,
  duplicate checks, item cap, and project isolation; eight Tauri commands; 241 generated
  contracts; mock logic isolated in `lib/mock/boards.ts` behind a thin router; board writes
  leaving assets, story records, and manuscript revisions unchanged; Visuals Library/Boards
  studio; compact Type/Rights/Canon library selects; shortcut guide wording and `/` scoping;
  Project tab scroll-into-view; and the README screenshot table with current 1440×1000
  captures.
- Gaps fixed: added the planned `visual-boards-model.test.ts` (9 tests for grouping and
  heading order, size classes, exploratory and approval warnings, canon/mood asset
  eligibility, approved lifecycle checks, and distinct group labels) and removed the
  duplicate model case from `visual-boards.test.tsx`; extended `visual-boards.test.tsx` with
  scene, event, and meaning-record cards, picker no-match and already-on-board states, and the
  boards load error with Retry; reused `assetLifecycleIsApproved` and `boardGroupLabels` in
  `visual-board-dialogs.tsx` and removed the unused item-count helper; extended
  `project-dialog-tabs.spec.ts` to click Review and Continuity and move between them with
  ArrowLeft/ArrowRight at 1440×1000, 1280×800, and 760×900; added Rust assertions for all
  seven `visual_board.*` audit events, cross-project target rejection, and unchanged
  manuscript revisions after board layout and delete operations.

### Verification

- `pnpm format`, `pnpm check`: passed (format, ESLint, cargo fmt/clippy, typecheck, agent
  validation). Rust: **473 passed, 0 failed, 1 ignored**. Web: **187 tests across 40 files
  passed**.
- `pnpm contracts:check`: current, 241 types; `pnpm build`: passed.
- `pnpm test:e2e`: **83 passed, 1 skipped** (130k perf baseline).
- `pnpm test:a11y`: **26 passed**.
- Re-checked `docs/screenshots/visuals.png`, `boards.png`, and `boards-mood.png`: the
  1440×1000 captures show the compact Type/Rights/Canon selects and the canon and mood board
  views with previews, badges, and exploratory markers.

### Delivery

- Committed as `d289d15` (model test, RTL/e2e/Rust coverage, shared helper reuse) and pushed
  to `origin/main` with this worklog and handoff update.

## 2026-12-16 — Phase 5.3 visual canon boards, mood boards, and Visuals UX cleanup

### Delivered

- Schema 20: migration `0020_visual_boards.sql` adds `visual_boards` (required title ≤200,
  description ≤2000, immutable `canon` or `mood` kind, timestamps) and `visual_board_items`
  (polymorphic `visual_asset`, `entity`, `scene`, `event`, or `meaning_record` targets,
  `standard`/`wide`/`tall` sizes, optional group label ≤80 and note ≤1000, sort order, unique
  `(board_id, item_type, target_id)`, cascade board delete, checks, and indexes), with v19→v20
  backup and upgrade coverage. `LATEST_SCHEMA_VERSION` is 20.
- Rust domain, DTO, and application modules (`domain/visual_boards.rs`,
  `dto/visual_boards.rs`, `application/visual_boards.rs`) with same-project target validation on
  write, archived target resolution with labels, explicit unavailable items for missing targets,
  canon boards accepting only approved-or-later assets, mood boards marking non-approved assets
  exploratory, ordered groups and slots, audit, and no mutation of referenced records.
- Eight typed commands (`list_visual_boards`, `create_visual_board`, `update_visual_board`,
  `delete_visual_board`, `add_visual_board_item`, `update_visual_board_item`,
  `move_visual_board_item`, `remove_visual_board_item`) wired through Tauri, regenerated
  contracts (241 exported types), typed bridge, and `lib/mock/boards.ts` parity with schema
  19→20 migration, seeded canon and mood demo boards, and mock tests. The mock logic stays out
  of the `mock-backend.ts` router.
- UI: **Visuals** is now a Library/Boards studio (`visual-studio-view.tsx`,
  `visual-boards-view.tsx`, `visual-board-dialogs.tsx`, `visual-boards-model.ts`) without adding
  an eleventh Project tab. Library remains the default. Boards support a segmented switcher,
  board create/edit/delete with confirm and audit, grouped ordered slots, Standard/Wide/Tall
  cards, asset previews with separate canon/rights badges, **Exploratory · Not canon approved**
  markers on mood boards, approval warnings on canon boards, archived/unavailable labels, item
  notes, visible keyboard actions (Move earlier/later, Edit item, Remove, View asset), dialogs
  with `Ctrl/Cmd+Enter`, required hints, inline alerts, Escape, and focus return.
- Visuals library filter wall replaced: compact labeled **Type**, **Rights**, and **Canon**
  selects with counts and **All** options replace the three chip rows. Search, `/`, result
  summary, reset, and no-match copy are kept. Add visual now sits beside search, and the
  placeholder fits at small desktop widths.
- Shortcut guide wording now matches all actual shortcuts, including Visuals Library/Boards:
  “Focus search or filters in the open list or board view”. `/` acts only in the visible view;
  nested dialogs keep their own keys. Updated the Playwright shortcut assertion that still
  checked the old wording.
- Browser audit at 1440×1000, 1280×800, and 760×900: the Project tab strip scrolls the active
  tab into view on click and keyboard selection, including **Review** and **Continuity**. Fixed
  compact layouts (title and Library/Boards toggle on one row, description below; board action
  bar compacted; card badges after the title so previews appear sooner; selects in three
  columns at small widths). Selected board persists across Library/Boards switching and reload
  via `sessionStorage` key `coauthor.visuals-selected-board`. Moving an item tries the
  requested direction action, then the opposite enabled move action, then the card.
- Tests: Rust visual boards service tests (17) and migration/database tests; 18 mock tests; 6
  `visual-boards.test.tsx` tests; 9 `visual-assets.test.tsx` tests; new Playwright
  `e2e/visual-boards.spec.ts`; Boards axe test at three sizes in `e2e/accessibility.spec.ts`.
- Docs: ADR 0032, `docs/planning/phase-5.3-plan.md`, `docs/components/visual-boards.md`, ADR
  index, roadmap/phasing, Phase 5 rest plan, deferred work, traceability, data model,
  visualization module, visual asset lifecycle, AGENTS (synced, 39 generated files), handoff,
  CHANGELOG, README feature text and screenshot table, and refreshed `docs/screenshots/`
  (`visuals.png`, `boards.png`, `boards-mood.png`, plus existing workspace/story graph/timeline).

### Verification

- `pnpm format`, `pnpm check`: passed (format, ESLint, cargo fmt/clippy, typecheck, Rust and
  web tests, agent validation).
- `pnpm contracts:check`: current, 241 types; `pnpm build`: passed.
- Rust: **473 passed, 0 failed, 1 ignored**; web: **177 tests across 39 files passed**.
- `pnpm test:e2e`: **83 passed, 1 skipped** (130k perf baseline), after fixing the stale
  shortcut-guide assertion in `keyboard-shortcuts.spec.ts`.
- `pnpm test:a11y`: **26 passed**.
- Browser capture/audit at 1440×1000, 1280×800, and 760×900 with fresh demo storage: no console
  or page errors, no failed or external requests, no horizontal overflow, no clipped controls,
  no text below 10 px, and all Project tabs reachable.

### Decisions and deferrals

- Library filter selects keep counts and reset/no-match behavior; no freeform board canvas,
  stored x/y coordinates, drag placement, zoom, collaborative boards, or board export in 5.3.
- Phase 5.4 structured-data maps remain next; VZ-004/VZ-005 and TP-004/TP-005 remain deferred;
  image providers are later Phase 5 work.

### Delivery

- Committed as `4eab43b` (schema 20 backend, commands, contracts, mock) and `5cc4207`
  (Visuals studio UI, tests), with docs and this entry in the following docs commit and the
  README screenshot table in the README commit. Pushed to `origin/main` after all gates passed.

## 2026-12-16 — Phase 5.2 derived story map, Visuals UX fixes, and browser audit

### Delivered

- Read-only Phase 5.2 backend: `application/story_map.rs` adds `get_story_map` over the open
  project's active frames, timelines, entities, relationships, scenes, and events. Relationships
  require both endpoints active and keep their evidence. Output is project-isolated, deterministic,
  excludes archived records, and adds no schema migration, stored layout, or inferred causal edge;
  `LATEST_SCHEMA_VERSION` stays 19. Rust tests cover empty state, isolation, archived exclusion,
  evidence preservation, deterministic output, and no synthetic edges.
- Tauri command registration, regenerated contracts (`StoryMap`, 229 exported types), typed
  `CommandMap` entry, query key, and browser mock handler plus seeded demo graph (Ivo Marrow, The
  Salt Boat, Saltmere, The Harbour Office; four saved relationships; Saltmere on the existing
  scene and event) with mock parity tests.
- **Narrative structure** now has a segmented switcher with **Story graph** default, **Timeline**,
  and **Frames & timelines** (existing management kept; still the Project tabs). New UI modules
  `story-map-model.ts`, `story-map-view.tsx`, `story-map-graph.tsx`, `story-map-timeline.tsx`,
  `story-map-tables.tsx`, and `story-map-inspector.tsx` provide deterministic keyboard graph nodes,
  connection buttons, relationship table fallback, kind/frame/timeline filters, search with `/`,
  counts/reset, inspector with record navigation and evidence source jumps, timeline story/reveal/
  manuscript axes, scope/frame/timeline filters, ordered rows, explicit **No order set**, and
  scene/event table fallbacks. Empty, loading, error-with-retry, and no-match states are explicit.
- Visuals UX fixes: text search across titles, descriptions, provenance, and linked entities;
  publication-rights filter chips with counts; both included in reset, result summary, and
  no-match copy; visible **Required** hint and `aria-required` on Title while keeping the exact
  **Title** label; standalone **Save note** enabled only when changed with pending and saved
  feedback; and a visible preview content-load error with **Retry preview** separate from the
  missing-file state.
- Browser audit findings fixed: story graph grid keeps every node inside the panel at desktop
  widths, panel height uses the same grid row count as node placement, SVG edges use non-scaling
  strokes, selected nodes stay opaque, graph filter selects align when labels wrap, and the
  `/` search hint stays on one line beside the input instead of wrapping or pushing the graph
  below the fold.
- Test/tooling cleanup: added `story-map-model.test.ts` for layout bounds and grid dimensions;
  added `visual-asset-preview.test.tsx` for preview failure and retry; updated Playwright specs for
  the default story graph, shortcuts, visual search/rights, and nested dialogs; added a story graph,
  timeline, table, and 760px axe check. Raised the Playwright per-test timeout to 60 s because long
  multi-viewport specs took 28–29 s alone and crossed the 30 s default under parallel local load;
  accessibility and search animation waits now use `Promise.allSettled` so a canceled transient
  animation (for example an unmounting loading spinner) does not fail with `AbortError`.
- Docs: ADR 0031, `phase-5.2-plan.md`, ADR index, Phase 5 outline/roadmap, deferred work,
  traceability, narrative/timeline/scene/relationship/visual components, visualization module,
  data model, README, AGENTS (synced), handoff, CHANGELOG, and this worklog.

### Verification

- `pnpm format`, `pnpm agents:sync` (39 generated adapter files), and `pnpm check`: passed (format,
  ESLint, cargo fmt/clippy, typecheck, Rust and web tests, agent validation).
- `pnpm contracts:check`: current, 229 types; `pnpm build`: passed.
- `cargo test --workspace`: **455 passed, 0 failed, 1 ignored**.
- `pnpm test:web`: **162 tests across 37 files passed**.
- `pnpm test:e2e`: **81 passed, 1 skipped** (130k perf baseline).
- `pnpm test:a11y`: **25 passed**.
- Real-browser author walkthrough at 1440×1000, 1280×800, and 760×900 with fresh storage:
  opened the demo, wrote and committed a revision, created an entity, fact with evidence, and
  relationship with evidence, created a scene and event with evidence, used story graph search,
  filters, keyboard node navigation, inspector, record jump, timeline axes and **No order set**,
  graph/timeline tables, and Frames & timelines, imported a sample visual, linked an entity,
  checked the required hint, saved a publication note, approved canon, cleared publication rights,
  edited provenance, authored a rule and meaning with evidence, jumped to Review canon source
  and returned, and checked the shortcut guide (`/`, arrows, `?`, Escape focus return after
  transition). Viewed screenshots at all sizes: no console or page errors, no failed or external
  requests, no horizontal overflow, no clipped dialogs or controls, no text below 10 px, tabs on
  one row, and every graph node inside its panel.

### Delivery

- Committed as `4ba1ae0` (Visuals UX), `172e309` (read-only story map backend, contracts, mock),
  and `25dfe65` (story graph/timeline UI, tests, docs), and pushed to `origin/main`.
- CI run `49705698308` passed all five required jobs: Browser and accessibility, Windows compile
  and tests, Web and tooling, Rust core, and macOS build-only.

### Next actions

1. Implement the next approved Phase 5 slice: 5.3 visual canon boards and mood boards, then 5.4
   maps. Keep VZ-004/VZ-005 and TP-004/TP-005 deferred until their triggers.
2. Keep the CI browser job and the Nightly UI workflow green.

## 2026-12-16 — Phase 5.1 visual library foundation delivered

### Delivered

- Phase 5 roadmap and detailed plan in `docs/planning/phase-5-rest-plan.md` and
  `docs/planning/phase-5.1-plan.md`, plus accepted ADR 0030 covering local visual assets,
  magic-byte import validation, atomic storage, and separate publication rights.
- Schema 19: migration `0019_visual_assets.sql` adds `visual_assets` and
  `visual_asset_entities` with checked types, origins, lifecycle and publication states,
  required-field and ownership checks, unique paths, entity-link foreign keys, indexes, v18→v19
  backup/upgrade coverage, and constraint tests. `LATEST_SCHEMA_VERSION` is 19.
- Rust domain, DTO, and application modules for local PNG/JPEG/WebP imports under
  `assets/images/<asset-id>/` (magic bytes, 12 MiB cap, basename-only original filename,
  SHA-256, atomic write/rollback), provenance, entity links, lifecycle and publication rules,
  read-only base64 content reads with path safety and missing-file errors, audit, isolation,
  stable ordering, and no unrelated mutations. Provenance edits reset publication review and are
  blocked while published; superseded is terminal; published requires publication approval.
- Six typed commands wired through Tauri (`list_visual_assets`, `import_visual_asset`,
  `update_visual_asset`, `set_visual_asset_lifecycle`, `review_visual_asset_publication`,
  `get_visual_asset_content`) and regenerated contracts (228 types).
- Browser mock `lib/mock/assets.ts` with parity validation/rules, internal database schema
  18→19 load migration (manifest schema stays 1), deterministic seeded sample PNG assets and
  content in `lib/visual-sample-images.ts`, router wiring, and parity tests.
- UI: **Visuals** Project tab after **Themes & tone** in the data-driven ten-tab strip with
  scroll affordances; `visual-asset-model.ts`, `visual-asset-card.tsx`,
  `visual-asset-dialogs.tsx`, and `visual-assets-view.tsx`. Gallery cards use framed thumbnails,
  distinct **Canon:** and **Rights:** badges, entity chips with archived labels, missing-file
  placeholders, and read-only superseded cards. Type/canon filters with counts, result summary,
  reset/no-match/empty/loading/error states, and Add visual. Detail dialog separates **Story
  canon** and **Publication rights** with explicit gated actions, supersede confirmation, and
  publication note controls. Import/edit dialogs support desktop picker or browser file/sample
  chooser, metadata/provenance/entity picker, first-field focus, `Ctrl/Cmd+Enter`, inline alerts,
  Escape and focus return, and published provenance locks.
- Tests: 19 Rust visual tests (workspace 451 passed, 1 ignored), 9 mock parity tests, 7 RTL tests,
  Playwright `visual-assets.spec.ts` (3 tests), updated ten-tab `project-dialog-tabs.spec.ts`,
  `continuity.spec.ts`, `knowledge-reveals.spec.ts`, and Visuals axe coverage at 1440×1000,
  1280×800, and 760×900 (24 a11y checks total).
- UX cleanup from screenshot review: show only asset types present in the library in the type
  filter chips so the gallery remains visible without scrolling at 760×900, while keeping all
  lifecycle statuses with counts. Added bounded 20 s Vitest test/hook timeout headroom in
  `vite.config.ts` after parallel Windows runs tripped the 5 s default on long RTL flows.
- Docs: visual asset lifecycle specification, data model section 12, ADR index, roadmap,
  Phase 5 outline/plan, traceability (VZ-001/VZ-002 implemented, VZ-003 planned, VZ-004/VZ-005
  deferred), deferred work, handoff, README, AGENTS (synced), CHANGELOG, and this worklog.

### Verification

- `pnpm format` and `pnpm agents:sync`: clean; 39 generated agent files current.
- `pnpm check`: passed (format, ESLint, cargo fmt/clippy, typecheck, Rust and web tests, agent
  validation).
- `pnpm contracts:check`: current, 228 types; `pnpm build`: passed.
- `cargo test --workspace`: **451 passed, 0 failed, 1 ignored**.
- `pnpm test:web`: **147 tests across 33 files passed**.
- `pnpm test:e2e`: **79 passed, 1 skipped** (130k perf baseline).
- `pnpm test:a11y`: **24 passed**.
- Browser audit rerun at 1440×1000, 1280×800, and 760×900 with the temporary Playwright audit
  and viewed screenshots of the Visuals gallery, detail, import, and edit dialogs: no console or
  page errors, no external requests, no document overflow, no clipped actions, and no text below
  10 px; tabs stayed single-row with the active Visuals tab visible.

## 2026-12-16 — Browser author audit and cleanup

**Audit:** ran the real browser UI with Playwright Chromium at 1440×1000, 1280×800, and
760×900, cleared localStorage for a deterministic seed, and viewed screenshots of the home,
workspace, all nine Project tabs, Entities, Scenes & events, Search, History, the shortcut guide,
and the canon return flow. No page errors, console errors, external requests, horizontal
document overflow, or text below 10 px appeared. Rule and meaning dialogs stayed inside 800 px
windows with internal scroll, tabs stayed on one row, roving Arrow/Home/End navigation worked,
and focus returned after cancel.

### Delivered

- Confirmed friction: the nine-tab Project strip already overflowed at 1440 px, and selecting
  Review or Continuity scrolled Project and Narrative structure out of view with no cue that
  more tabs existed. Added discoverable left/right scroll buttons that appear only when the strip
  overflows, disable at the ends, and scroll the tablist; kept single-row roving tabs and active
  tab scroll-into-view. Replaced repeated tab markup with a data-driven tab list so the tenth
  Visuals tab is safe to add.
- Updated the Project dialog description to name narrative structure, world rules, themes and
  tone, reader reveals, style, mentions, canon review, and continuity instead of omitting them.
- Cleanup: refreshed stale verification counts in the handoff and traceability docs, replaced the
  stale deferred-work “Next milestone” history with current Phase 5 status, fixed the data-model
  link to the visual asset lifecycle specification, and fixed the README link that pointed to a
  missing visual assets architecture file.
- Added `e2e/project-dialog-tabs.spec.ts` to check overflow controls and single-row tabs at all
  three supported desktop sizes, and extended the RTL tab test with the tab order assertion.

### Verification

- `pnpm --filter @coauthor/desktop exec vitest run src/features/workspace/project-dialog.test.tsx`:
  passed.
- `project-dialog-tabs.spec.ts` and `continuity.spec.ts` with one worker: **4 passed**.

## 2026-12-15 — Phase 4.5 meaning records, canon review, and cleanup delivered

### Delivered

- Schema 18 with `0018_meaning_and_canon.sql`, v17 seed/backup/upgrade and constraint tests:
  `meaning_records`, `meaning_record_targets`, and `meaning_record_evidence` with checks,
  restrictive foreign keys, unique target/evidence pairs, cascading cleanup, and indexes.
- Rust domain/DTO/application modules for meaning records and read-only canon review:
  trimmed and bounded text/labels, control-character rejection, active frame/timeline and target
  validation, same-project archived target labels on read, atomic target replacement, review reset
  on edit, terminal `superseded`, archive locks, shared evidence cleanup/loaders, stable ordering,
  audit events, project isolation, and no unrelated mutations. Canon summary/items reuse existing
  review, stale-evidence, continuity, and knowledge-conflict calculations and never write records.
- Eight IPC commands wired in Tauri, regenerated ts-rs contracts (217 types), API CommandMap and
  query keys, browser mocks `meaning.ts` and `canon.ts` with schema 17 load migration and parity
  tests.
- UI: Project dialog single-row scrollable tablist with nine tabs, active/focused
  `scrollIntoView`, roving Arrow/Home/End focus, visible focus, and panel scroll reset on tab
  change; **Themes & tone** tab after **World rules** with kind/status filter chips and independent
  counts, reset empty state, Add meaning, cards with certainty, frame/timeline/validity labels,
  labels, target chips, provenance, review badge, evidence, and actions; meaning dialog with
  staleTime 0, disabled selects until ready, first-field focus, `Ctrl/Cmd+Enter`, inline alerts,
  focus return, read-only locks, and grouped chapter/scene/event target picker with filter and
  selected chips; read-only **Canon overview** at the top of **Review** with issue chips, category
  filter, grouped items, source jumps, surface navigation, Load more, and Back to canon toast.
- Phase 4.4 cleanup from the browser audit: corrected rule-note wording in
  `world-rules-and-social-response.md`; sticky World rules status filter bar; event record actions
  moved before World consequences and Social responses; dialogs capped to viewport height with
  internal scrolling; split `world-rules-view.tsx` into `world-rule-card.tsx` and
  `world-rule-dialogs.tsx`, and `social-responses-section.tsx` into `social-response-card.tsx` and
  `social-response-dialog.tsx`; navigation focus props for canon jumps into entities/scenes/events.
- RTL tests for meaning CRUD/filters/targets/evidence/locks/focus, canon summary/items/filters/
  navigation/source, and tab scroll behavior; Playwright `meaning.spec.ts`, `canon-review.spec.ts`,
  sticky/dialog-fit regression, event-action order regression, and axe coverage for Themes & tone,
  meaning dialog, and Canon overview at 1440×1000, 1280×800, and 760×900.
- Docs: ADR 0029, Phase 4.5 plan, meaning-and-canon component spec, data model, ADR index,
  README, AGENTS (synced), roadmap, phase-4 outline, traceability (SM-001/002/003, NI-008),
  deferred work, handoff, CHANGELOG, and this worklog.

### Verification

- `pnpm format` and `pnpm agents:sync`: clean; 39 generated agent files current.
- `pnpm check`: passed (format check, ESLint, cargo fmt/clippy, typecheck, Rust workspace tests,
  web tests, agent validation). Rust `coauthor-core`: **432 passed, 0 failed, 1 ignored**; web:
  **31 files / 131 tests passed**.
- `pnpm contracts:check`: current, **217 types**; `pnpm build`: passed.
- `pnpm test:e2e`: **72 passed, 1 skipped** (130k perf baseline) across 73 tests.
- `pnpm test:a11y`: **23 passed**.
- `git diff --check`: clean (only expected CRLF normalization warnings).
- Browser audit rerun with Playwright Chromium at 1440×1000, 1280×800, and 760×900 and screenshots
  viewed: no page/console errors, external requests, horizontal overflow, or text below 10 px;
  nine tabs stay on one row; meaning and rule dialogs fit and scroll internally at 800 px height;
  Canon overview opens at the top of Review after tab changes; sticky World rules filters remain
  visible after nested saves; event actions render above consequence and response sections.

## 2026-12-15 — Browser author audit, polish, and cleanup

**Audit:** ran the real browser UI with Playwright Chromium at 1440×1000, 1280×800, and 760×900
and viewed the screenshots. No page errors, console errors, external requests, horizontal
overflow, or text below 10 px appeared. Confirmed issues: archived location/organization/event
history could not be read because list validation required active targets; event dialog focused
the affected-entity select instead of Prior state and allowed changing the event; focus after a
new save fell back to the Add button; entity cards repeated “Affected”; badges were dense
uppercase 10 px labels; the no-evidence copy implied a finding; organizations fell back to “this
place”; the world history lacked status filters and a prior-state helper; scene/event lists
lacked `/` filters and row arrow navigation; shortcuts had no discoverable reference; mock record
helpers were duplicated; handoff, deferred-work, traceability, and roadmap carried stale state.

### Delivery

- Archived reads: `list_world_transitions` now accepts same-project archived locations,
  organizations, and events (Rust and browser mock); writes still require active targets.
  Archived records show a read-only note and hide Add, Edit, Review, Archive, and evidence
  actions while keeping cards readable. Tests cover archived entity and event history in Rust,
  mock parity, and RTL.
- Focus and dialog UX: event consequence dialog focuses Prior state, disables the event select,
  and keeps the event preselected; new saves focus the created card; supersede/archive cancels
  focus the Edit button; review actions keep focus on the card.
- Wording and scanning: extracted `world-transition-card.tsx`; removed the duplicate entity
  “Affected” label; made badges sentence-case metadata; changed no-evidence copy to plain
  “Author-entered. No source passage attached.”; replaced “this place” with “this location or
  organization”; trimmed repeated basis/no-cascade help; added World state history status filters
  with counts, a reset empty state, and an explicit **Use latest confirmed state** button.
- Keyboard and lists: added `/` filters and Arrow/Home/End row navigation to scene and event
  lists; added a labelled **Keyboard shortcuts** dialog (sidebar button and `?` outside fields
  and dialogs) documenting save, find, search, entities, `/`, list/tab arrows, Ctrl/Cmd+Enter,
  Escape, and `?`. No Scenes shortcut was added.
- Cleanup: extracted shared mock record helpers to `src/lib/mock/records.ts` with
  behavior-preserving tests across characters, knowledge, and world transitions; corrected stale
  handoff, deferred-work, traceability, and roadmap statements; added RTL, Playwright, and axe
  regressions and reran the browser audit with no errors, external requests, overflow, or small
  text at all three sizes.

## 2026-12-15 — Phase 4.4 browser QA and UX cleanup

**Browser audit:** ran the running UI with Playwright Chromium at 1440×1000, 1280×800, and
760×900 and viewed screenshots of the workspace, **World rules**, rule edit dialog, event **Social
responses**, and entity social history. No page errors, console errors, external requests,
horizontal overflow, or text below 10 px appeared. `pnpm check` passed at baseline.

**Confirmed issues:**

- Rule note copy in `docs/components/world-rules-and-social-response.md` did not match the
  actual Rust/mock note text (“No active world rule matches this change.” and “Possible
  exception: … has an active exception for this change.”).
- Saving an exception or interpretation focused the nested trigger near the bottom of the rule
  card, which scrolled the outer Project dialog and clipped the status filter chips at the top
  of the World rules list. The filter bar should stay reachable while scanning long lists.
- Event record actions (Edit, Confirm, Reject, Defer, Supersede, Archive) sat directly below the
  last **Social responses** card with the same button set as the card actions, which read like a
  duplicate action bar. Move the event record actions next to the event fields/footer before the
  consequence and response sections.
- The Project tab strip wraps to a second row at 760 and adding a ninth tab would wrap at 1280.
  Convert it to a single-row horizontally scrollable tablist that scrolls the active/focused tab
  into view.
- `world-rules-view.tsx` (1,226 lines) and `social-responses-section.tsx` (910 lines) grew too
  large for the next feature; split cards and dialogs into focused files.

**Observed working behavior:** keyboard shortcut dialog lists the available shortcuts; rule,
rule-exception, rule-interpretation, and social-response dialogs focus the expected first field
and save with `Ctrl+Enter`; event social responses preselect the event and show all optional
fields; archive/superseded read-only copy is clear; empty and error states are plain.

## 2026-12-15 — Phase 4.4 world rules and social responses delivered

### Completed

- Plan docs first: ADR 0028, `docs/planning/phase-4.4-plan.md`, and
  `docs/components/world-rules-and-social-response.md`; updated ADR index and data-model outline.
- Schema 17 with the `0017_world_rules_and_social_responses.sql` migration, v16 seed/backup/upgrade
  and constraint tests: `world_rules`, `world_rule_exceptions`, `world_rule_interpretations`,
  `social_responses`, `world_rule_evidence`, and `social_response_evidence`, with checks,
  restrictive foreign keys, unique evidence pairs, cascading cleanup, and indexes.
- Rust domain, DTO, and application modules for world rules and social responses: bounded and
  trimmed text, control-character rejection, scope/target validation, active frame/timeline/
  entity/event checks, review reset on edits and child changes, terminal superseded state,
  archive locks, audit events, shared orphan-evidence cleanup and loaders, project isolation, and
  no unrelated record changes. Read-only `list_world_rule_suggestions` returns only
  `no_matching_rule` or `possible_exception` notes for deterministic non-rejected transitions.
- Seventeen IPC commands wired in Tauri (11 rule/exception/interpretation/evidence/suggestion and
  6 social-response commands), regenerated ts-rs contracts (198 types), API CommandMap/query keys/
  invalidation, and browser-mock modules `world-rules.ts` and `social-responses.ts` with load
  migration and parity tests.
- UI: Project dialog **World rules** tab after Narrative structure with status filter chips,
  counts, reset empty state, rule cards, inline/dialog exceptions and interpretations, shared
  evidence, review/archive/edit actions, supersede terminal lock, and focus return; Event record
  **Social responses** section with Add response preselecting the event and disabled event
  selector, responder/parent/stance/certainty/summary/population/incentives/information fields,
  review, evidence, and source jumps; organization/location/group/institution entity records show
  responses where the entity is responder or parent (read-only when archived); subtle brass
  **Rule note** advisory text on rule-based world changes. Tab padding was tuned so all eight tabs
  fit one row at 1280 and still wrap at 760 without hiding the style-profile save action.
- Tests: Rust 409 passed and 1 ignored across the workspace; Vitest **125 passed across 27 files**
  (including new world-rules and social-responses mock parity and RTL suites, plus suggestion-note
  coverage); Playwright **68 passed, 1 pre-existing skip** including `world-rules.spec.ts`,
  `social-responses.spec.ts`, and updated tab/accessibility specs; `test:a11y` **22 passed** with
  rules tab, rule dialog, event/entity social surfaces, and response dialog checked at 1440×1000,
  1280×800, and 760×900. `pnpm check`, `contracts:check` (198 types), `build`, `cargo test
--workspace`, `git diff --check`, and `pnpm agents:sync` are clean.
- Docs updated: README, AGENTS, data model, world-state and scenes/events/world-records/
  narrative-structure component docs, roadmap, traceability (WW-001, WW-002, PR-006 implemented),
  deferred-work, handoff, CHANGELOG, WORKLOG, and regenerated agent adapters.

## 2026-12-15 — Phase 4.3 world state transitions and consequences delivered

**Scope:** deliver authored world state transitions and event consequences for active locations and
organizations end to end, with mock parity, tests, accessibility, and docs. The plan was already
approved and committed in `67c0f6e`; this entry records implementation and verification.

### Delivery

- Added schema version 16 with migration `0016_world_transitions.sql` and tables
  `world_transitions` and `world_transition_evidence`, with checked timing, category, directness,
  basis, certainty, and review values, required and ownership checks, foreign keys with
  restriction, unique evidence joins, cascading cleanup, indexes, and a v15→v16 upgrade with
  backup and constraint tests.
- Added `domain/world_transitions.rs`, `dto/world_transitions.rs`, and
  `application/world_transitions.rs` with tests. Rules validate active location/organization,
  event, frame, optional timeline, and evidence; trim bounded prior and new state text; reject
  control characters; reset review on edit; make `superseded` terminal; lock archived rows;
  reject duplicate evidence; fail closed on stale anchors; clean shared evidence on unlink;
  order history by dated `valid_from`, immediate before delayed, creation time, and id; write
  audit events; and isolate projects. Static profiles stay unchanged and nothing cascades,
  simulates, or changes manuscript or other records.
- Added six Tauri commands (`list_world_transitions`, `save_world_transition`,
  `review_world_transition`, `archive_world_transition`, `link_world_transition_evidence`,
  `unlink_world_transition_evidence`), regenerated contracts (180 exports), added `CommandMap`
  entries and query keys, and added browser-mock parity in `lib/mock/world-transitions.ts`.
- Added `world-transition-model.ts`, `world-transition-dialog.tsx`, and
  `world-transitions-section.tsx`. Location and organization records show **World state history**
  after World profile with **Record a world change**, prior and new state cards, timing, category,
  directness, distinct basis badges, certainty, review, frame/timeline/valid labels, **Triggered
  by event**, author provenance, evidence with stale warnings and source jumps, and Edit, Confirm,
  Reject, Defer, Supersede confirmation, and Archive confirmation. Event records show **World
  consequences** grouped and labelled immediate and delayed, with **Add consequence** preselecting
  the event. The shared dialog defaults frame and timeline, focuses the first field after data
  loads, shows inline errors, supports `Ctrl/Cmd+Enter`, and restores focus. The seven Project tabs
  stay unchanged.
- Added mock parity tests, RTL coverage in `world-transitions.test.tsx`, Playwright coverage in
  `e2e/world-transitions.spec.ts` for entity history, evidence staleness and source jumps, review,
  supersede, archive, event consequences, keyboard focus, three desktop sizes, errors, and
  external requests, and axe coverage for entity and event surfaces and dialogs at 1440×1000,
  1280×800, and 760×900.
- Updated ADR index and data model, world-state and writing-studio modules, world-state transition
  component status, roadmap, requirements traceability (WW-001/WW-002 still in progress for
  automatic Phase 4.4 rules and social response), deferred work, handoff, README, `AGENTS.md`
  with `pnpm agents:sync`, phase plans, CHANGELOG, and WORKLOG. Removed the temporary Phase 4.2
  audit script and screenshots from the system temp folder.

### Verification

- `cargo test --workspace`: 386 passed, 1 ignored (130k search baseline).
- `pnpm test:web`: 109 Vitest tests passed (21 files).
- `pnpm test:e2e`: 64 passed, 1 opt-in perf skip; `pnpm test:a11y`: 21 Playwright + axe checks
  passed at three desktop sizes.
- `pnpm contracts:check`: 180 contract exports current.
- `pnpm build`: passed; main chunk 445.94 kB, editor chunk 424.66 kB, browser mock chunk
  149.12 kB, world-transitions section chunk 47.46 kB, no Vite >500 kB warning.
- `pnpm check`: passed (Prettier, ESLint, rustfmt, workspace clippy with `-D warnings`,
  TypeScript, Rust and web tests, agent adapter validation).
- `git diff --check`: clean.

**Working tree:** Phase 4.3 is committed on `main` in slices `5101b2d` (backend, schema, contracts,
mock), `9015d03` (UI), `e907e1b` (tests), and this delivery docs commit. No pull request or merge
was made.

**Next action:** plan and implement Phase 4.4 scoped world rules, exceptions, factions, and social
response, reusing Phase 4.3 transition records, anchors, review states, and audit conventions.

## 2026-12-15 — Phase 4.2 author audit and polish

**Scope:** run an author-style Chromium audit of Phase 4.2 at 1440×1000, 1280×800, and 760×900,
fix confirmed friction and reliability risks, and add focused regressions.

### Audit findings

- Real browser audit script and screenshots lived in the system temp folder. Created a character,
  wrote profile/knowledge, created a conflict, reviewed it, attached evidence, created a reveal,
  and checked filters and layout at all three sizes.
- Confirmed: after Confirm focus moved to `body`; a new reveal auto-selected block 0 and enabled
  Add reveal before an explicit choice; the reveal preview showed a truncated revision UUID
  (`REVISION 9D694CC5`); conflicts only gave a count; the knowledge section repeated the matching
  rule on every card. No console or page errors, no external requests, no horizontal overflow,
  and no text below 10 px were observed; all three sizes fit the drawer and project dialog.
- No new visual-hierarchy, contrast, or clipping issues were confirmed beyond the inspected risks.

### Fixes

- Source jumps: `EvidenceCard` and matching-reveal rows now pass the full `SourceTarget` through the
  workspace `openSource` guard via `resolveSourceRevision`, with stale-revision rejection and a
  **Back to entities** toast return.
- Reveal anchoring: `CommittedBlocks` now includes `revisionNumber` through Rust DTO/service, the
  browser mock, generated contracts, and dialogs; new reveals start with no block selected and
  require `Choose a committed block` before submit. Evidence and reveal previews show
  **Revision N · block-N** and share the **Committed block** label. Accuracy helper text clarifies
  that accuracy is about the story, not the character's belief; knowledge context label is
  **Related event**.
- Freshness: knowledge dialog structure and events queries use `staleTime: 0`, loading and error
  states keep selectors disabled, and archived suffixes are withheld until data resolves.
- Conflicts and focus: conflict warnings list stance, accuracy, and review for each conflicting
  record with **Go to record**, which scrolls and focuses that card. Review actions, Supersede,
  Archive, and Cancel keep focus on the card, Edit button, or Add knowledge button.
- Reveals usability: added All, Current, Stale, and No match filters with counts and a reset empty
  state; removed repeated per-card matching-rule copy and kept one explanation in the section
  intro.
- Tests: RTL coverage in `knowledge-reveals.test.tsx`, new `knowledge-freshness.test.tsx` and
  `source-target.test.ts`, updated Playwright knowledge flow and accessibility reveal submission,
  and axe scans still cover the sections and dialogs at three desktop sizes.

### Verification

- Browser audit rerun after fixes confirmed: Confirm focuses the knowledge card, new reveal starts
  at `No committed block selected`, submits only after choosing a block, preview shows
  `Revision 1 · block-0`, conflict summary lists `Knows · Accurate · Unreviewed`, and status filters
  render `All · 1 / Current · 1 / Stale · 0 / No match · 0` with the filter empty state.
- `pnpm check`: passed (370 Rust passed, 1 ignored; 104 web passed).
- `pnpm contracts:check`, `pnpm build`, `cargo test --workspace`, `pnpm test:web`: passed. Build main
  chunk 445.86 kB, editor 424.66 kB, mock 140.04 kB, entities 90.21 kB.
- `pnpm test:e2e`: 60 passed. `pnpm test:a11y`: 20 passed. `git diff --check`: passed.

## 2026-12-15 — Phase 4.2 character knowledge and reader reveals delivered

**Scope:** deliver Phase 4.2 author-entered character knowledge, deterministic conflict warnings,
and reader reveal boundaries end to end, with mock parity, tests, and docs.

### Delivery

- Planning artifacts written before code: `docs/planning/phase-4.2-plan.md`,
  `docs/adr/0026-character-knowledge-and-reveal-boundaries.md`, and
  `docs/components/character-knowledge-and-reveals.md`.
- Extracted Phase 4.1 character profile and state mock state, helpers, and handlers from
  `mock-backend.ts` into `lib/mock/characters.ts` with behavior-preserving tests.
- Added schema version 15 with migration `0015_character_knowledge_and_reveals.sql` and tables
  `character_knowledge`, `character_knowledge_evidence`, and `reader_reveals`, with checked
  constraints, unique evidence joins, cascading cleanup, indexes, and v14→v15 upgrade,
  pre-migration backup, and invalid-row coverage.
- Added `domain/knowledge.rs`, `dto/knowledge.rs`, and `application/character_knowledge.rs` with
  tests. Knowledge validates active character, frame, optional timeline and event, bounded text,
  review reset on edit, terminal supersede, archive edit locks, deterministic conflicts, shared
  evidence cleanup, and project isolation. Reader reveals validate committed anchors, store
  snapshot excerpt and hash, fail closed on staleness, and never re-anchor automatically.
- Added nine Tauri commands and registrations, regenerated contracts (171 exports), added
  `CommandMap` entries and query keys, and added full browser-mock parity in
  `lib/mock/knowledge.ts` with focused tests.
- Added `knowledge-model.ts`, `knowledge-dialogs.tsx`, `character-knowledge-section.tsx`, and
  `reader-reveals-view.tsx`. Knowledge appears after States over time for character entities only;
  the Project dialog adds Reveals after Narrative as its seventh tab. Dialogs focus the claim,
  show inline errors, submit with `Ctrl/Cmd+Enter`, and restore focus. Knowledge and reveal
  mutations invalidate both query families.
- Fixed stale cache behavior found by the browser flow: knowledge queries and committed block
  pickers refresh on open (`staleTime: 0`), and evidence/reveal submit stays disabled while blocks
  refetch so stale evidence and explicit re-anchoring never submit an old revision.
- Added mock parity tests, RTL coverage in `knowledge-reveals.test.tsx`, updated
  `project-dialog.test.tsx` and the continuity tab count, added Playwright coverage in
  `e2e/knowledge-reveals.spec.ts`, and added axe coverage for the knowledge section, dialogs, and
  reveals tab/list/dialog at all three desktop sizes.
- Updated ADR index/data model, character and narrative intelligence modules, temporal and plot,
  writing studio, roadmap, requirements traceability (NI-006 implemented), deferred work, handoff,
  README, `AGENTS.md` with `pnpm agents:sync`, component and plan statuses, CHANGELOG, and
  WORKLOG.

### Verification

- `cargo test --workspace`: 370 passed, 1 ignored (130k search baseline).
- `pnpm test:web`: 98 Vitest tests passed (17 files).
- `pnpm test:e2e`: 60 passed, 1 opt-in perf skip.
- `pnpm test:a11y`: 20 Playwright + axe checks passed.
- `pnpm contracts:check`: 171 contract exports current.
- `pnpm build`: passed; main chunk 445.61 kB, editor chunk 424.66 kB, browser mock chunk
  140.01 kB, entities drawer chunk 89.15 kB, no Vite >500 kB warning.
- `pnpm check`: passed (Prettier, ESLint, rustfmt, workspace clippy with `-D warnings`,
  TypeScript, Rust and web tests, agent adapter validation).
- `git diff --check`: clean.

**Working tree:** Phase 4.2 is committed on `main` in slices `b93aec2`, `d1b23ba`, `a362514`,
`a20e23e`, `ff3766c`, and the delivery docs commit. No pull request or merge was made.

**Next action:** plan and implement Phase 4.3 world state transitions and consequences (WW-001,
WW-002), reusing the character knowledge/profile patterns, anchors, review states, and audit
conventions.

## 2026-12-15 — Phase 4.1 author-style browser audit and interaction polish

**Scope:** test the delivered Phase 4.1 character workflow in the real browser at 1440×1000,
1280×800, and 760×900, fix confirmed friction, and verify keyboard access before Phase 4.2.

### Audit findings

- Ran an author-style Chromium pass against the browser mock at `http://127.0.0.1:1420`:
  created a character, filled all 11 profile fields, edited and cleared one field, reloaded and
  confirmed persistence; added, edited, ordered, and archived states with event, timeline, time,
  and valid-from labels; attached evidence to the profile and a state, rejected a duplicate
  anchor, committed a new revision, confirmed the stale warning preserved the stored excerpt and
  blocked the stale source jump, and opened a current source block from evidence. No horizontal
  overflow, text below 10 px, clipped controls, console/page errors, or external requests
  appeared at any supported size.
- Confirmed friction: `Ctrl/Cmd+Shift+F` and `Ctrl/Cmd+Shift+E` did nothing; profile and state
  dialogs ignored `Ctrl/Cmd+Enter`; the entity list ignored arrow keys and `/`; state metadata
  read as redundant `FRAME OUTER FRAME`; the archive-state success toast covered the evidence
  area at 760 px; and focus could be lost after save or archive when the trigger changed.
- Fixed: added shared form submit handling on existing form dialogs with visible
  `Ctrl/Cmd+Enter` hints in character dialogs; added workspace search/entities shortcuts with
  tooltips and `aria-keyshortcuts` (verified in Chromium, ignored while a modal is open); added
  entity-row Arrow/Home/End navigation and `/` filter focus with a visible hint; changed metadata
  tags to `Frame · Outer frame` style; removed the duplicate archive-state toast and restored
  focus to the profile or state action after save/archive.
- Updated RTL/Playwright coverage and ran the full gates before committing this audit fix.

## 2026-12-15 — Phase 4.1 character profiles and states delivered

**Scope:** verify the delivered Phase 3.6 continuity UI in the real browser, confirm the clean
baseline, plan the next Phase 4 milestone in detail, and implement its first slice end to end.

### Verification baseline

- Ran the browser audit against the delivered Phase 3.6 UI at 1440×1000, 1280×800, and 760×900
  with Chromium and `animations: "disabled"` screenshots in the system temp folder. No new UI/UX
  defects were confirmed; existing tests and checks passed. The baseline head `af7880f` was clean
  and already pushed.
- Planning artifacts written before code: `docs/planning/phase-4-rest-plan.md`,
  `docs/planning/phase-4.1-plan.md`, `docs/adr/0025-character-profiles-and-states.md`, and
  `docs/components/character-profiles.md`.

### Delivery

- Added schema version 14 with migration `0014_character_profiles_and_states.sql` and tables
  `character_profiles`, `character_profile_evidence`, `character_states`, and
  `character_state_evidence`, with indexes, unique profile-per-entity and evidence joins, and
  checked constraints. Added v13→v14 upgrade, pre-migration backup, and invalid-row tests.
- Added `domain/character_profiles.rs`, `application/character_profiles.rs` with tests, and
  `dto/character.rs`. Services cover profile read/save, state list/save/archive, and evidence
  link/unlink for both records. Validation enforces active character, frame, timeline, and event
  targets, text bounds, control-character rules, and archived-state edit locks. States order by
  valid-from first, then label and creation time. Evidence unlink cleans shared rows only when no
  fact, relationship, event, world profile, character profile, or character state still uses them;
  stale anchors fail closed. Writes audit and never change other narrative records or the
  manuscript.
- Added nine Tauri commands and registrations, regenerated contracts (161 exports), added
  `CommandMap` entries, query keys, and full browser-mock parity.
- Added `character-model.ts`, `character-dialogs.tsx`, and `character-profile-section.tsx`,
  integrated only for character entities in `EntityRecord`, passed `documents` from the Entities
  drawer, and extracted shared `EvidenceCard` into `evidence-card.tsx`. The drawer invalidates
  character-profile and character-states queries on open. Profile/state dialogs cap height,
  scroll the body, keep a visible footer, focus the first field, and show inline errors. State
  cards show metadata chips, evidence, stale warnings, source jumps, edit, and archive.
- Added `--color-brass-deep` to the theme and switched stale evidence and alias warnings to it
  after axe found insufficient contrast at 11.2 px.
- Added mock parity coverage, RTL coverage in `entities-drawer.test.tsx`, Playwright coverage in
  `e2e/character-profiles.spec.ts`, and axe coverage in `e2e/accessibility.spec.ts`.
- Updated ADR index, data model, roadmap, requirements traceability (CH-001/CH-002 implemented,
  CH-003 state foundation, NI-006 still deferred), deferred work, handoff, README, `AGENTS.md`
  with `pnpm agents:sync`, spec index, CHANGELOG, and Phase 4 planning status.

### Verification

- `cargo test --workspace`: 349 passed, 1 ignored (130k search baseline).
- `pnpm test:web`: 86 Vitest tests passed.
- `pnpm test:e2e`: 56 passed, 1 opt-in perf skip.
- `pnpm test:a11y`: 19 Playwright + axe checks passed.
- `pnpm contracts:check`: 161 contract exports current.
- `pnpm build`: passed; main chunk 444.33 kB, editor 424.62 kB, browser mock 125.98 kB, entities
  drawer 76.62 kB, no Vite >500 kB warning.
- Browser audit of character profiles/states at 1440×1000, 1280×800, and 760×900 in the system
  temp folder: no horizontal overflow, minimum visible text 10 px, dialogs within viewport with
  visible actions, no console errors, no page errors, and no external requests. Reviewed
  screenshots of both-pane and stacked layouts, profile dialog, state dialog, and archive
  confirmation. No new friction, readability, or aesthetic defects were confirmed after the
  contrast fix.
- `pnpm check`: passed after refreshing agent adapters (Prettier, ESLint, rustfmt, workspace
  clippy with `-D warnings`, TypeScript, Rust and web tests, and agent adapter validation).
- `git diff --check`: clean.

**Working tree:** Phase 4.1 changes are implemented and verified in the working tree. No commit,
push, pull request, or merge was made because this slice's plan does not include a commit slice.

**Next action:** plan and implement Phase 4.2 character knowledge and reader reveal boundaries
(requirement NI-006), reusing frame/timeline/evidence patterns from Phase 4.1.

## 2026-12-15 — Phase 3.6 continuity analysis delivered

**Scope:** deliver Phase 3.6 deterministic continuity analysis end to end, after Stage 1 browser
audit, cleanup, and browser verification.

### Delivery

- Added ADR 0024, `phase-3.6-plan.md`, and `components/continuity-analysis.md` before code.
- Added schema version 13 with migration `0013_continuity_analysis.sql` and
  `continuity_findings`: checked rule, status, and record kinds; distinct record references;
  review-time consistency; unique `(project_id, fingerprint)`; status, rule, and both record
  indexes; and no foreign keys. Added v12→v13 upgrade and backup coverage.
- Added deterministic domain rules in `domain/continuity.rs`: confirmed fact-value conflicts with
  normalized predicate, value, frame, and timeline comparison and ISO overlap classification;
  linked confirmed scene/event location mismatches; and confirmed event participant double
  bookings with shared active participants, different active locations, and overlapping explicit
  ISO windows. Fingerprints derive from the rule and sorted record references; title and
  explanation snapshots are stored at scan time.
- Added `application/continuity.rs` with `scan_continuity`, `list_continuity_findings`, and
  `resolve_continuity_finding`. Scans preserve confirmed and dismissed findings, update or create
  open findings, delete vanished open findings, and audit counts only. Listing filters by rule and
  status with counts independent of status, stable `likely` before `possible` order, both sides
  with frame/timeline labels and passages, fail-closed passage staleness, and stale-record flags.
  Resolution confirms or dismisses only open findings with notes up to 1,000 characters and
  audits only ID and status. Scans and reviews never change facts, scenes, events, or the
  manuscript.
- Added DTOs, three Tauri commands and registration, generated contracts (154 types),
  `CommandMap`, query keys, and full browser-mock parity in `src/lib/mock/continuity.ts` with
  mock parity tests.
- Added the **Continuity** tab after Review in `project-dialog.tsx`, backed by
  `continuity-model.ts`, `continuity-view.tsx`, `continuity-finding-card.tsx`, and
  `continuity-review-dialog.tsx`. It has inline scan feedback, rule and status filters with
  independent counts, both-side cards with context labels and collapsible passages, stale passage
  warnings with disabled jumps, a capped review dialog with scrolling body and visible footer,
  optional notes, two-step terminal dismissal that explains rescan survival, read-only decided
  findings, and **Back to continuity** source return. Shared `openSource` now checks every
  supplied revision ID, including anchors without offsets. Six tabs wrap at 760×900 with roving
  keyboard focus.
- Added Rust schema, rule, and service tests; mock parity tests; RTL tests in
  `continuity-view.test.tsx`; Playwright coverage in `e2e/continuity.spec.ts`; and axe coverage
  for the tab, list, review dialog, and stale state.
- Preceding Stage 1 verification fixed the evidence-toast overlap and reduced-motion delay with
  Playwright regressions, split the entity drawer into `entity-model.ts`, `entity-records.tsx`,
  `entity-dialogs.tsx`, and the orchestrator, and recorded the split in deferred work.
- Updated the ADR index, data model, roadmap, traceability (NI-002, NI-003, NI-005, NI-008),
  deferred work (explicit triggers for batch review actions and mock-router extraction), handoff,
  README, AGENTS with `pnpm agents:sync`, spec index, CHANGELOG, and Phase 3 planning status.

### Verification

- Stage 1 browser audit against `http://127.0.0.1:1420` at 1440×1000, 1280×800, and 760×900
  covered the editor, autosave, commit, history, search, historical viewer, stale results,
  entities, facts, evidence, relationships, world profiles, scenes and events, proposals,
  dialogue, review queue, nested dialogs, and import/export. Screenshots and metrics were kept in
  the system temp folder. No horizontal overflow, dialog bounds issues, text below 10 px, toast
  overlap, console errors, page errors, or external requests remained after the audit fixes.
- Continuity Playwright coverage drove the real UI in Chromium at 1440×1000, 1280×800, and
  760×900, checking tab wrapping and focus, dialog bounds, overflow, 10 px minimum text, review
  footer visibility, both-side source jumps, stale jumps, and dismissal survival. No console or
  page errors and no external requests.
- `cargo test --workspace`: 335 passed, 1 ignored (130k search benchmark).
- `pnpm check` passed: Prettier, ESLint, rustfmt, workspace clippy with `-D warnings`, TypeScript,
  Rust and web tests, and agent adapter validation.
- `pnpm test:web`: 84 Vitest tests passed.
- `pnpm contracts:check`: 154 types current.
- `pnpm build`: passed; main chunk 444.24 kB, editor chunk 424.62 kB, browser mock chunk 116.79 kB
  in its own chunk, no >500 kB warning.
- `pnpm test:e2e`: 52 passed, 1 opt-in perf skip.
- `pnpm test:a11y`: 18 passed.
- `git diff --check` passed.

### Next action

Phase 3 is complete. Plan Phase 4 character and world state foundations. Batch review actions and
browser mock-router extraction remain in `docs/planning/deferred-work.md` with explicit triggers.
No pull request or merge.

## 2026-12-15 — Source-navigation refactor

**Scope:** remove duplicated source-jump code without changing behavior.

### Change

- Added `apps/desktop/src/features/workspace/source-target.ts` with a shared `SourceTarget`
  interface, `SourceOpenHandler` type, and `findQueryForExcerpt` helper.
- Converted source-open callbacks in the dialogue, scene/event, proposal, review queue, and
  project dialog components from positional arguments to one object. Updated the drawer test
  expectations to match.
- Consolidated the scenes, review queue, and mention source handlers in `workspace-screen.tsx`
  through one `openSource` helper with shared revision checks, selection requests, toasts, and
  error handling. Entity source jumps use the shared excerpt query helper.

### Verification

- `pnpm check` passed: Prettier, ESLint, rustfmt, workspace clippy with `-D warnings`, TypeScript,
  303 Rust tests passed with 1 ignored, 75 Vitest tests passed, and 39 agent adapters validated.
- `pnpm test:a11y`: 17 passed.
- `pnpm test:e2e`: 50 passed, 1 opt-in perf skip.
- `git diff --check` passed.

### Next action

The refactor is uncommitted. Phase 3.6 continuity analysis remains the next milestone slice in
`phase-3-rest-plan.md`.

## 2026-12-15 — Nested dialog Escape fix

**Scope:** make Escape dismiss only the topmost dialog in the desktop client and keep focus
inside the parent dialog. Fixes the nested-dialog defect found during Phase 3.5 review checks.

### Change

- Added a module-level dialog stack and one window-capture Escape listener in
  `apps/desktop/src/components/ui/dialog.tsx`. The shared `Dialog` wrapper owns controlled and
  uncontrolled open state and gives each `DialogContent` a `requestClose` callback. Open content
  registers on mount and unregisters on close.
- Escape is handled at the window capture phase, before Radix's per-layer document listeners. It
  stops immediate propagation, calls the top dialog's optional `onEscapeKeyDown`, then requests
  close only for that dialog. A single keypress cannot dismiss two layers, including when Radix
  re-registers the parent layer while the child unmounts.
- Radix still owns focus trapping, close buttons, outside clicks, and focus restoration to each
  dialog's opener. Closing a nested dialog returns focus to the control that opened it, inside the
  parent dialog. Closing a top-level dialog returns focus to its page trigger.
- Added `apps/desktop/e2e/nested-dialogs.spec.ts`. The first regression test opens the Project
  dialog, opens a nested scene review dialog, presses Escape once, and asserts the review dialog
  closes while the Project dialog and Review tab stay open with focus on the Review button. A
  second Escape then closes the Project dialog and returns focus to its main trigger. The second
  test covers reusable nested dialogs: entity creation in the Entities drawer, scene creation in
  the Scenes & events drawer, and the narrative frame dialog in the Project dialog.
- Restored Escape close in the review queue source-return flow instead of using the close button.

### Verification

- `pnpm check` passed: Prettier, ESLint, rustfmt, workspace clippy with `-D warnings`, TypeScript,
  303 Rust tests passed with 1 ignored, 75 Vitest tests passed, and 39 agent adapters validated.
- `pnpm contracts:check`: 141 types current.
- `pnpm build`: passed; main 444.45 kB, editor 424.62 kB, mock 102.21 kB, no >500 kB warning.
- `pnpm test:e2e`: 50 passed, 1 opt-in perf skip, including both new nested-dialog tests.
- `pnpm test:a11y`: 17 passed.
- `git diff --check` passed before the commit.

### Next action

Phase 3.6 continuity analysis remains the next milestone slice in `phase-3-rest-plan.md`.

## 2026-12-15 — Phase 3.5 shared review queue delivered

**Scope:** add one read-model review queue over mentions, scene and event proposals, and dialogue;
verify it in the browser at three desktop sizes; and update contracts, mock, tests, and docs.

### Delivery

- Added ADR 0023 and `phase-3.5-plan.md` before implementation. No schema change: the queue is a
  read model over the existing Phase 3.1–3.3 tables.
- Added `dto/review_queue.rs` with kind, shared status, input, item, counts, and response. Each
  item carries the full mention, proposal, or dialogue record.
- Added `application/review_queue.rs`: one `UNION ALL` query normalizes the four source tables,
  requires current revisions of active documents, applies kind/chapter/age filters, computes counts
  without the status filter, applies status/order/limit/offset, and loads each full record through
  new read-only getters on the existing services.
- Shared statuses: pending mentions and dialogue map to `needs_review`; ambiguous mentions and
  dialogue map to `ambiguous` and stay in the needs-review count; proposals map `unreviewed` to
  `needs_review`; confirmed and rejected keep their words.
- Added `list_review_queue` to Rust, Tauri, generated contracts (141 types), `CommandMap`, query
  keys, and the browser mock (`src/lib/mock/review-queue.ts`). Added `createdAt` to mention and
  dialogue contracts so the age filter works for every kind.
- Added a **Review** tab to the Project dialog with kind, status, chapter, and age filters;
  independent counts; rows with source and review actions; and the existing mention, proposal,
  and dialogue dialogs. Source jumps close the project dialog and the toast returns to the Review
  tab. Batch actions remain deferred.
- Added Rust service tests (status mapping, filters, counts, ambiguity, archived chapters, older
  revisions, project isolation, pagination), mock parity tests, RTL coverage for the tab, filters,
  and review dialog, Playwright coverage with source return and three window sizes, and axe
  coverage for the Review tab and a reused review dialog.

### Browser check

- Chromium against `http://localhost:1420` at 1440×1000, 1280×800, and 760×900. Covered the Review
  tab, kind/status/chapter/age filters, scene rows, source return, and the reused proposal review
  dialog.
- No horizontal overflow, console errors, page errors, or external requests. The project dialog
  and review dialog stayed inside every viewport with visible footer actions. The smallest
  visible text was 10 px.
- Screenshot review found one layout friction: the age select wrapped alone under the kind and
  chapter controls. Kind chips now take their own row, with chapter and age selects together on
  the next row.
- Screenshots are in the system temp folder under `writer-review-audit`: `review-1440.png`,
  `review-1280.png`, `review-760.png`, and `review-dialog-760.png`.

### Verification

- `pnpm check` passed: Prettier, ESLint, rustfmt, workspace clippy with `-D warnings`, TypeScript,
  303 Rust tests passed with 1 ignored, 75 Vitest tests passed, and 39 agent adapters validated.
- `pnpm contracts:check`: 141 types current.
- `pnpm build`: passed; main 443.27 kB, editor 424.62 kB, mock 102.21 kB, no >500 kB warning.
- `pnpm test:e2e`: 48 passed, 1 opt-in perf skip. `pnpm test:a11y`: 17 passed.
- `git diff --check` passed before the commit slices.

### Next action

Start Phase 3.6 continuity analysis from `phase-3-rest-plan.md`. Reuse confirmed facts, event
anchors, frame/timeline context, and the shared review vocabulary. Batch review actions remain
deferred.

## 2026-12-15 — Phase 3.4 source-grounded search delivered

**Scope:** deliver source-grounded lexical search (schema 12, domain, service, contracts, mock,
search dialog, historical viewer, tests, and docs), verify it in the browser at three desktop
sizes, and clear the remaining UI and documentation gaps.

### Delivery

- Added ADR 0022, `phase-3.4-plan.md`, and `docs/components/source-grounded-search.md` before the
  schema work. Migration `0012_source_grounded_search.sql` replaces the M3 `search_blocks` table
  and adds `search_indexed_revisions`; schema version is 12. Version 11 upgrade and backup tests
  pass.
- `search_blocks` now stores raw top-level block text for every committed revision of active
  documents, with the real top-level block position. `search_indexed_revisions` records every
  indexed revision and block count, including empty revisions. Both tables are derived and
  rebuildable; drafts are never indexed and archived documents are removed.
- Added `domain/search.rs`: query validation (2–200 characters, at most 12 terms, punctuation-only
  returns empty), all-terms matching, exact phrase, whole-word Unicode alphanumeric boundaries,
  optional match case, protected expanded-lowercase boundaries, Unicode scalar offsets, bounded
  500-character excerpts, word-boundary excerpt alignment, and relative highlight spans. SQL
  narrows candidates by scope and filters; Rust computes exact matches from raw block text.
- Rewrote `application/search.rs` for incremental indexing, archive/remove, title updates, rebuild,
  lag detection, scoped and filtered queries, grouping, stable ordering, limits, totals, and stale
  group flags. Added `application/search/tests.rs` with 27 focused service tests.
- Moved search DTOs to `dto/search.rs`; regenerated contracts (135 types), deleted the obsolete
  `SearchResult` binding, updated the command map and query keys, and extracted the browser mock to
  `src/lib/mock/search.ts` with full parity and its own tests.
- Rebuilt the search surface: `search-model.ts`, `search-result-group.tsx`,
  `search-historical-dialog.tsx`, and `search-panel.tsx`, with exact-phrase, whole-word, and
  match-case options; revision scope; linked-record filters; grouped results; inline rebuild
  feedback; and query/filter preservation across close, historical view, and source return.
- Current result jumps commit pending edits and select the exact block and scalar range. A stale
  current result or any historical result opens the read-only historical dialog with a warning and
  highlighted source block. Search never changes the manuscript.
- Added Rust domain/service tests, mock parity tests, Vitest helper tests, Playwright coverage for
  options, filters, keyboard open, exact selection, historical view, stale revision, and three
  window sizes, plus axe coverage for search options, results, and the historical dialog.

### Browser check

- Chromium against `http://localhost:1420` at 1440×1000, 1280×800, and 760×900. Covered the search
  dialog, a current result, a historical result, and a stale current result after pending edits.
- No horizontal overflow, console errors, page errors, or external requests. Every dialog stayed
  inside the viewport with visible footer actions. The smallest visible text was 10 px.
- Screenshot review found one readability defect: excerpt windows cut words at the edges (for
  example `…wn the coastline`). Excerpts now snap to nearby word boundaries when whitespace is
  within 32 characters; the same stale dialog now starts at `…the coastline` and ends on a word.
- Removed `uppercase` from the dialogue speaker line and the review “Matches:” line so names and
  metadata read as text, not labels.
- Screenshots are in the system temp folder under `writer-search-audit-2`:
  `search-1440.png`, `search-1280.png`, `search-760.png`, `historical-760.png`, and
  `stale-760.png`.

### Verification

- `pnpm check` passed: Prettier, ESLint, rustfmt, workspace clippy with `-D warnings`, TypeScript,
  291 Rust tests passed with 1 ignored, 70 Vitest tests passed, and 39 agent adapters validated.
- `pnpm contracts:check`: 135 types current.
- `pnpm build`: passed; main 442.38 kB, editor 424.62 kB, mock 98.74 kB, no >500 kB warning.
- `pnpm test:e2e`: 46 passed, 1 opt-in perf skip. `pnpm test:a11y`: 16 passed.
- 130k-word baseline: 26 documents / 26 revisions / 1,300 blocks; rebuild 120.3 ms, query median
  66.3 ms, worst 72.0 ms.
- `git diff --check` passed before the commit slices.

### Next action

Start Phase 3.5 shared review queues from `phase-3-rest-plan.md`. Reuse the anchor, review, and
source-return conventions. The entity drawer split remains deferred.

## 2026-12-15 — Phase 3.2 verification and Phase 3.3 dialogue attribution

**Scope:** verify Phase 3.2 in the browser, fix confirmed defects with regression tests, clear the
bundle warning, refresh stale docs, and deliver Phase 3.3 dialogue attribution (schema 11, domain,
service, three commands, mock, Dialogue tab, tests, and docs).

### Phase 3.2 fixes

- Reproduced the event-proposal source-jump defect: excerpt search selected an earlier sentence
  instead of the quoted event sentence. Source jumps now pass exact `charStart`, `charEnd`, and
  surface to the editor selection request. `extraction.spec.ts` covers an excerpt with leading
  context and a sentence containing `…`, and verifies the toast back action restores Proposals.
- Proposal and mention review dialogs now cap at the viewport height, scroll the body, and keep a
  sticky footer. The proposals browser test fills a 300-repeat summary at 760×900 and checks the
  confirm button stays inside the viewport.
- Scenes & events drawer tabs expose `id`, `aria-controls`, linked `tabpanel` roles and labels,
  roving `tabIndex`, and Arrow/Home/End navigation. Source return restores the controlled tab.
- `api.ts` loads the browser mock backend with a dynamic import. Production build: main chunk
  426.20 kB, editor chunk 424.62 kB, mock chunk 94.16 kB, no >500 kB warning.

### Phase 3.3 delivery

- Added ADR 0021 and `phase-3.3-plan.md` before schema work, plus
  `docs/components/dialogue-attribution.md`.
- Added migration `0011_dialogue_attribution.sql` with `dialogue_attributions` and
  `dialogue_speaker_candidates`, status/link/review checks, quote and excerpt checks, unique anchor,
  and indexes. Schema version is 11; version 10 upgrade and backup tests pass.
- Added the local extractor: straight/curly double quotes and curly single quotes, apostrophe
  handling, dotted-title abbreviations inside a tag clause, 160-character tag window, fixed
  speech-verb list, active character name/alias matching, tag before/after, optional `to`/`told`
  addressee, shared-name ambiguity, pronoun/no-tag unattributed lines, 500-character excerpts,
  unclosed and long quote skips, and public-domain Austen coverage.
- Added the scan/list/resolve service: active character patterns, read-before-write transaction,
  archived chapter skip, reviewed preservation, stale removal, independent counts, ordering,
  pagination, active-character and current-revision checks, correction, terminal rejection, audit
  counts/IDs only, and no manuscript change.
- Added three Tauri commands, generated contracts (129 types), query keys, and a browser mock
  module with parity tests for classification, ambiguity, aliases, stale revisions, archived
  entities/documents, skipped quotes, and pagination.
- Added the **Dialogue** tab between Events and Proposals, with inline scan feedback, chapter and
  status filters, counts, load more, skipped-source details, rows, review dialog with candidate
  radios and active-character select, optional addressee, note, confirm/update, two-step reject,
  exact quote source jump, and Dialogue return action.
- Added RTL coverage for the tab semantics, scan, exact source payload, confirm, and keyboard
  navigation; Playwright coverage for the Austen flow, correction, rejection, exact selection,
  source return, stale revision error, rescan refresh, archived chapter skip, three window sizes,
  and no console/page errors or external requests; axe coverage for the queue and review dialog.

### Browser check

- Chromium against `http://localhost:1420` at 1440×1000, 1280×800, and 760×900.
- Dialogue drawer screenshots were inspected at all three sizes. The filter row wraps cleanly at
  760; the project name is hidden in the header at that width; no horizontal overflow was found.
  The review dialog at 760 stays inside 900 px with the footer (`Open source`, `Reject`,
  `Confirm speaker`) visible. Screenshots are in the system temp folder under `writer-ui-check`.
- Previous Phase 3.2 screenshots for exact event selection and long proposal review were checked
  during the fixes; the regression assertions now live in `extraction.spec.ts`.
- Playwright asserts no console errors, page errors, external requests, horizontal overflow, or
  visible text below 10 px on the reviewed drawer and dialog surfaces.

### Verification

- `pnpm check` passed: Prettier, ESLint, rustfmt, workspace clippy with `-D warnings`, TypeScript,
  268 Rust tests passed with 1 ignored, 59 Vitest tests passed, and 39 agent adapters validated.
- `pnpm contracts:check`: 129 types current.
- `pnpm build`: passed; main 426.20 kB, editor 424.62 kB, mock 94.16 kB, no size warning.
- `cd apps/desktop && pnpm exec playwright test --workers=2`: 39 passed, 1 opt-in perf skip.
- `pnpm test:a11y`: 15 passed, including the Dialogue tab and review dialog.
- Final CI results for the pushed head are reported in the handoff; no PR or merge was opened.

### Next action

Start Phase 3.4 source-grounded search from `phase-3-rest-plan.md`. Keep scans explicit and reuse
the anchor, review, and audit conventions. Entity drawer split remains deferred.

## 2026-12-14 — Phase 3.2 scene and event extraction

**Scope:** schema 10, deterministic scene and event proposals, four IPC commands, the split
Scenes & events drawer, the Proposals review queue, and the full documentation and test pass.

### Delivery

- Added `scene_proposals` and `event_proposals` with separate anchors, status checks, duplicate
  anchor protection, project/status and revision indexes, and v9→v10 backup coverage.
- Added deterministic domain extraction: headings, horizontal rules, divider paragraphs, a
  whole-chapter fallback, title bases, temporal cues, bounded change verbs, negation and question
  skips, Unicode scalar offsets, and 500-character excerpts. Tests include an attributed
  public-domain Austen excerpt.
- Added the scan/list/resolve service. Reviewed proposals survive rescans, stale unreviewed ones are
  removed, every current revision is read before the write transaction, and confirmation creates
  the record and event evidence atomically.
- Added four Tauri commands, generated contracts, query keys, and a dedicated mock extraction
  module with parity for scanning, filtering, confirming, rejecting, and source offsets.
- Split the 2,135-line drawer into an orchestrator, shared primitives, model helpers, records,
  dialogs, and the proposals queue without behavior changes. The existing drawer test stayed green.
- Added the third **Proposals** tab with scan, type and status filters, chapter filter, counts, load
  more, source jump, review cards, editable title/summary/note, confirm, and two-step terminal
  reject. Scan feedback is inline so a toast never covers an action.

### Verification

- `pnpm check` passed: Prettier, ESLint, workspace clippy, TypeScript, 53 Vitest tests, and agent
  configuration validation.
- `cargo test -p coauthor-core` passed 238 tests with 1 ignored. `cargo clippy -p coauthor-core
--all-targets -- -D warnings` passed. The Tauri crate checked.
- Full Playwright run passed 35 tests with 1 skipped; the axe run passed 14 tests.
- Browser matrix at 1440×1000, 1280×800, and 760×900: no horizontal overflow, drawer inside the
  viewport, review dialog inside the viewport with visible footer actions, no text below 10 px, and
  no external requests. At 760 the drawer used the full width; the review dialog measured inside
  900 px with all actions visible.
- The queue check scans once, then re-measures every size and checks the smallest visible computed
  font. It also opens the review dialog at 760 and checks its box and primary action.

## 2026-12-14 — Browser audit before scene extraction

**Scope:** re-check the delivered UI in Chromium at 1440×1000, 1280×800, and 760×900. No schema
or narrative behavior changed.

### Browser check

- Covered home, new project and focus return, demo project, edit, autosave, `Ctrl+S`, history and
  diff, search, find, entities, scenes and events, project health, narrative structure, style,
  mentions, source jump, tab keys, and header layout.
- No horizontal overflow, console errors, page errors, or external requests at any size.
- The Project dialog stayed inside every viewport. The four-tab row fit at 760 (654 px in a 654 px
  row). The mention review dialog measured 576×589 at every size.
- The source jump selected `Mara`.
- Screenshots and the JSON report are in the system temp folder under `writer-ui-check`.

### Fixes

- The search result count used 9.6 px. It now uses the 10 px `text-micro` token, and so does the
  import file metadata.
- Final mention rejection was a single click. It now asks for confirmation, explains that the
  decision is final, and offers “Keep mention” before “Reject permanently”. RTL and Playwright
  coverage assert the intermediate state.

### Next action

Run the focused tests, commit this checkpoint, and start the Phase 3.2 plan.

## 2026-12-14 — Phase 3.1 entity mentions delivered

**Scope:** deterministic name and alias mentions, review queue, source jump, contracts, mock,
browser coverage, and documentation. Schema version 9.

### Browser check

- Chromium at 1440×1000, 1280×800, and 760×900 against `http://localhost:1420`.
- Mentions empty, scanned list, review dialog, confirmation, filter, source jump, and selected
  surface matched.
- The Project dialog stayed inside each viewport. Its measured boxes were 896×968 at 1440×1000,
  896×736 at 1280×800, and 728×868 at 760×900. The footer stayed visible.
- No horizontal overflow, console errors, page errors, or external requests.
- Smallest visible text was 10 px. Status counts and candidate metadata use 10.4 px (0.65 rem).
- Screenshots: `empty-*`, `list-*`, `review-*`, and `source-*` at all three sizes in the system
  temp folder. `source-*` reported the selected text as `Mara`.

### Delivered

- Migration 0009 with `entity_mentions` and `mention_candidates`, checks for status, confirmed
  entity, review time, offsets, trimmed excerpt, and duplicate anchors, plus four indexes.
- Raw-block matcher with per-candidate name/alias matches, original-character boundaries, an
  end-sentinel character map, 500-character excerpts, and an 800-character normalized limit.
- Scan/list/resolve service. Scans read every current revision before one write transaction,
  preserve confirmed and rejected rows, remove stale unreviewed anchors, and audit counts only.
- Three Tauri commands, generated contracts, typed bridge, and browser-mock parity.
- Mentions tab with status counts, document and status filters held in `ProjectDialog`, infinite
  loading, review dialog, archived-candidate blocking, and terminal rejection.
- Source jump through a dedicated `selectionRequest`, UTF-16 conversion, stale-revision rejection,
  and a “Back to mentions” action that restores filters.
- Rust, mock, RTL, Playwright, and axe coverage. `pnpm test:e2e`: 32 passed, 1 intentional perf
  skip. `pnpm test:a11y`: 13 passed. Desktop Vitest: 49 passed.

### Verification

- `cargo test -p coauthor-core`, clippy, desktop typecheck, desktop Vitest, `pnpm contracts:check`,
  and `git diff --check` passed before the slice commits.
- `pnpm check` passed. Desktop build passed; main chunk 498.11 kB (gzip 144.61 kB).
- `pnpm test:e2e`, `pnpm test:a11y`, and `pnpm contracts:check` passed.
- Final CI results are recorded after the push.

## 2026-12-14 — Browser verification checkpoint before Phase 3.1

**Scope:** re-check the delivered UI at three desktop sizes before starting entity mentions.

### Browser check

- Chromium at 1440×1000, 1280×800, and 760×900 against `http://localhost:1420`.
- Home, new project and focus return, demo project, edit, autosave, `Ctrl+S`, history, search,
  find, entities, aliases, facts, scenes, project tabs, style save, tab persistence, and header
  layout worked.
- No console errors, page errors, external requests, or horizontal overflow. The Project dialog
  stayed inside every viewport and kept one width (896 px at 1440/1280, 728 px at 760).
- The smallest text stayed at 10 px. Header icon buttons kept matching `title` text.
- Screenshots were inspected. No new layout or readability defect was found.

### Fix

- Removed success toasts for entity, fact, relationship, world profile, scene, event, frame, and
  timeline saves. The view already shows the result. The toasts stacked over drawers and dialog
  footers. Errors and archive confirmations remain.
- Added an Entities browser assertion that creating an entity and fact leaves no toast stack.

### Verification

- `pnpm --filter @coauthor/desktop typecheck`: passed.
- Targeted Entities and Style profile Playwright tests: 3 passed.
- Full browser and accessibility gates run before the checkpoint commit.

### Next action

Start Phase 3.1 slice 1: schema 0009 and the mention matcher.

## 2026-12-14 — Browser-verified UI fixes, dialog split, and Phase 3 plan

**Scope:** verify the delivered UI at three desktop sizes, fix only reproduced issues, split the
Project dialog, gate browser tests in CI, and expand the Phase 3.1 plan. No mention schema,
command, or UI code was added.

### Browser check

- Chromium at 1440×1000, 1280×800, and 760×900 against `http://localhost:1420`.
- Home, new project, focus return, demo project, autosave, `Ctrl+S`, history, search, replace,
  archive/restore, entities, scenes, style save, tabs, and the header worked.
- No console errors, page errors, horizontal overflow, or external requests. Screenshots were
  inspected at all three sizes.
- The smallest computed text is now 10 px. Metadata uses 11.2 px.

### Fixes

- One Project dialog width (`max-w-4xl`) for every tab: 896 px at 1440 and 1280, 728 px at 760.
- Removed the duplicate “Style profile saved.” toast and the “Opened …” project toast. Errors stay.
- Added `text-meta` (0.7 rem) and `text-micro` (0.625 rem) tokens and applied them to high-traffic
  surfaces.
- Added `title` text to icon-only header actions below `lg`.
- The Project dialog keeps its selected tab across close and reopen. Nested frame and timeline
  editors still reset.
- Accessibility tests use reduced motion, removing the axe animation race.

### Cleanup

- Extracted `ProjectHealthView` to `project-health-view.tsx`.
- Extracted narrative views and dialogs to `narrative-structure-view.tsx`.
- `project-dialog.tsx` is now a tab shell with queries and mutations.
- Did not split the entity and scene drawers. The deferred trigger is recorded.
- Added a `ui` CI job that installs Chromium, runs `pnpm test:e2e`, and uploads the report on
  failure. `Nightly UI` stays separate.

### Phase 3 plan

- Expanded `phase-3.1-plan.md` with exact schema checks, archived candidate reads, preserved excerpt
  spacing, scalar offsets, scan ordering, infinite list, resolve rules, source return, tests, and
  commit slices.
- Added `phase-3-rest-plan.md` for 3.2–3.6. Only 3.1 is detailed.
- Updated ADR 0019, data model, entity resolution, evidence, traceability, roadmap, deferred work,
  handoff, README, changelog, and the spec index.

### Verification

- `pnpm check`: passed.
- Desktop build: passed; main chunk 490.02 kB, no size warning.
- `pnpm test:e2e`: 30 passed, 1 intentional performance skip.
- `pnpm test:a11y`: 12 passed.
- `pnpm contracts:check`: 97 types current.
- `git diff --check`: clean.

### Next action

Start Phase 3.1 slice 1: migration `0009_entity_mentions.sql`, database version 9, and the
normalization matcher. No PR or merge.

## 2026-12-14 — UI regression check, lazy loading, and Phase 3.1 detail

**Scope:** re-test the Phase 2.1–2.6 UI, clean up duplicated browser setup and eager dialog code,
and expand the Phase 3.1 plan. No mention schema, command, or UI code was added.

### Browser check

- Used Chromium at 1440×1000, 1280×800, and 760×900 against the browser preview at
  `http://localhost:1420`.
- Home, new project, demo project, autosave, commit, history, search, replace, archive/restore,
  entities, scenes, style save, focus return, tab keys, and header layout worked.
- Dialog opening stayed centered, the style save action stayed in view, the style dialog fit
  1280×800, and the project name was hidden at 760.
- No console errors, page errors, or external requests. Screenshots were inspected at all three
  sizes.

### Cleanup

- Added `apps/desktop/e2e/support/fixtures.ts` with a clean-state `test` fixture plus `openDemo`,
  `openEntities`, `openProjectDialog`, and `createEntity`. Converted the nine normal specs. The
  performance spec keeps the base test because it sets its own mock state.
- Lazy-loaded `ProjectDialog` and `EntitiesDrawer`. The main bundle fell from 578.02 kB to
  489.96 kB (88.06 kB less), and the Vite 500 kB warning cleared.
- Removed the redundant `ProjectDialog` focus ref. The shared dialog restore still returns focus to
  the Project button, and the style-profile browser test passes.
- Kept the explicit new-project focus ref because its input autofocus races the shared capture.
- Did not split the large entity and scene drawers in this pass.

### Phase 3.1 plan

- Updated ADR 0019 and `docs/planning/phase-3.1-plan.md` with:
  - stored excerpt and excerpt start;
  - no project foreign key (the project database has no `projects` table);
  - unique anchor on revision, block, and character range;
  - current-revision-only list with old anchors kept as history;
  - unresolved behavior when active candidates disappear;
  - pagination, counts, filters, and ordering;
  - exact matching, Unicode offset mapping, and excerpts;
  - confirm/reject transitions and audit payload rules;
  - source jump with UTF-16 conversion;
  - four implementation slices and their tests.

### Verification

- `pnpm check`: passed.
- Desktop build: passed; main chunk 489.96 kB with no size warning.
- `pnpm test:e2e`: 30 passed, 1 intentional performance skip.
- `pnpm test:a11y`: 12 passed. The timeline dialog now waits for its opening animation before
  the Axe scan, so opacity does not depress the contrast reading.
- `git diff --check`: clean.

### Next action

Start Phase 3.1 slice 1: migration `0009_entity_mentions.sql`, database version 9, and the
normalization matcher. No PR or merge.

## 2026-12-14 — Browser UI review and fixes

**Scope:** test the implemented Phase 2.1–2.6 UI in Chromium at 1440×1000, 1280×800, and
760×900. Phase 3.1 is still planning only, so the Mentions tab was not present.

### Browser checks

- Home, demo project, new-project dialog, autosave, manual commit, history diff, search, replace,
  archive and restore, entity creation, scenes drawer, and style profile save all worked.
- No console errors and no external requests.
- Screenshots were inspected at all three sizes. The temporary browser profile and screenshots
  stayed outside the repository.

### Fixes

- Dialog opening jumped left during its 220 ms entrance. The keyframe animated `transform` while
  Tailwind positioned the dialog with the separate `translate` property, so both offsets applied.
  The keyframe now animates `scale` only.
- The style profile save button was below the visible end of a 58vh scroll area at every tested
  size. The action row is now outside the scrolling fields, and the panel is capped at 48vh. The
  dialog fits 1280×800.
- Project tabs had no `aria-controls`, no linked panel IDs, and no Arrow/Home/End navigation. They
  now use roving focus and labelled panels.
- History, search, and entity dialogs closed to `BODY` instead of their trigger. The shared dialog
  wrapper now restores the opener. Search focuses its field without losing the opener.
- The workspace project name wrapped to two lines in the 52 px header at 1280 and 760. It is now
  hidden below `lg` and truncated with a title above it. The sidebar project name has a title.

### Remaining minor issues

- The Project dialog changes width between tabs to fit each view.
- Bottom-right toasts can briefly cover a dialog footer or the editor status bar.
- Dense sidebar and metadata labels use 8.8–10.5 px type.

### Verification

- `pnpm check`: passed. Rust: 181 passed, 0 failed, 1 ignored. Desktop Vitest: 47 passed.
- Desktop build: passed; main chunk 578.02 kB with the existing size warning.
- `pnpm test:e2e`: **30 passed, 1 skipped**.
- `pnpm test:a11y`: **12 passed**.
- `git diff --check`: clean.

### Next action

Implement Phase 3.1 from [`docs/planning/phase-3.1-plan.md`](docs/planning/phase-3.1-plan.md):
start with schema `0009_entity_mentions.sql`, then the matcher, three commands, contracts and mock,
the Mentions tab, and tests. No PR or merge.

## 2026-12-14 — Phase 3.1 planning

**Scope:** plan the first Phase 3 slice. No schema, command, or UI code was added.

- Added ADR 0019: deterministic entity mentions and a review queue.
- Added `docs/planning/phase-3.1-plan.md` for schema version 9, the scan/list/resolve service,
  typed IPC and mock parity, the Mentions tab, and the planned tests.
- Updated the ADR index, traceability for NI-001, NI-003, NI-007, and NI-008, roadmap, deferred
  work, handoff, and specification index.
- The plan uses exact case-insensitive name and alias matching, Unicode character anchors,
  longest-match and word-boundary rules, and author-only confirmation. It does not create entities
  from mentions and does not merge identities.

Committed as `docs: plan entity mention discovery` and pushed to `origin/main`. No pull request or
merge.

## 2026-12-14 — Post-2.6 verification

**Scope:** rerun the full gate set on the clean Phase 2.6 and CI tree before planning Phase 3.1. No
tracked file changed.

- Tree: `6fe5a41`, equal to `origin/main`; clean working tree.
- `cargo test -p coauthor-core`: **181 passed, 0 failed, 1 ignored**.
- `cargo clippy -p coauthor-core --all-targets -- -D warnings`: passed.
- `pnpm contracts:check`: current, 97 types.
- Desktop Vitest: **46 passed** (7 files).
- Desktop typecheck: passed.
- `pnpm check`: passed.
- Desktop build: passed; main chunk 576.69 kB with the existing size warning.
- `pnpm test:e2e`: **28 passed, 1 skipped**.
- `pnpm test:a11y`: **12 passed**.
- Tauri check: passed.
- `git diff --check`: clean.

## 2026-12-14 — Nightly UI check

**Scope:** check the Nightly UI workflow and fix its schedule.

- Nightly UI had zero runs. The schedule was `0 4 * * *`, at the start of the hour.
- Moved the schedule to `17 4 * * *` so GitHub is less likely to drop the run under load.
- Manually dispatched run `49312414711` on `6b02425`. Playwright and accessibility passed.
- The CI failure on `5a48e66` and the cancelled run on `01ce3a1` came from the concurrency rule
  cancelling older runs when a new push arrived. They were not test failures.
- CI run `49312402456` on `6b02425` was marked failed because GitHub cancelled the queued arm64
  macOS job after 15 minutes. Web, Rust, and Windows passed.
- Switched the build-only job to `macos-15-intel`. CI run `49316105414` on `fdebc20` passed all four
  jobs, including macOS.
- Closed Dependabot PR #5. It asked for Rust `1.120.0`, which does not exist. Added a Dependabot
  ignore for `dtolnay/rust-toolchain`; bump that action with `rust-toolchain.toml`.

## 2026-12-14 — Phase 2.6: project style foundations

**Scope:** implement the approved Phase 2.6 plan: ADR 0018, schema 0008, a local project style
profile, typed IPC and contracts, browser-mock parity, a Style profile tab in the Project dialog,
tests, and documentation. Prose analysis, scoring, AI, evidence, review, archive, book-level or
character-level layers, and mobile layouts are not included.

### Completed

- Added ADR 0018 and migration `0008_project_style_profile.sql`. Schema version is 8. Migrations
  0001–0007 are unchanged.
- Added `project_style_profiles`, keyed by `project_id`, with audience, genres JSON, point of view,
  tense, narrative distance, four free-text fields, and timestamps. Database checks cover the three
  fixed values and valid genre JSON.
- Added `domain/style_profile.rs`: point of view, tense, and distance values; audience 120
  characters; 12 genres at 60 characters; four free-text fields at 4,000 characters; control
  character checks; case-insensitive genre deduplication.
- Added `application/style_profile.rs`: empty-state read, validated upsert for the open project, and
  one `project.style_profile.updated` audit event per update with field names only.
- Added two Tauri commands, the `projectStyleProfile` query key, 97 generated contracts, and full
  browser-mock parity with the same validation and `null` empty state.
- Added the Style profile tab to the Project dialog with audience, genres, viewpoint, tense,
  distance, voice notes, preferences, avoid list, and boundaries. It has loading, empty, error,
  unsaved, saving, and saved states and states that the profile is local author intent, not an AI
  verdict.
- Added Rust schema and service tests, mock parity and failure tests, an RTL save-and-reopen test,
  a Playwright save-and-reopen flow with an external-request assertion, and axe coverage for the
  empty state and form.
- Added ADR 0018 and the Phase 2.6 plan. Updated the ADR index, data model, prose and style module,
  authorial style component, traceability, roadmap, Phase 2 rest plan, deferred work, handoff,
  README, changelog, and specification index.

### Verification at this checkpoint

- `cargo test -p coauthor-core`: **181 passed, 0 failed, 1 ignored** (the opt-in 130k search baseline).
- `cargo clippy -p coauthor-core --all-targets -- -D warnings`: passed.
- `pnpm contracts:check`: current, 97 types.
- Desktop Vitest: **46 passed** (7 files).
- Typecheck: passed.
- `pnpm test:e2e`: **28 passed, 1 skipped** (the opt-in 130k perf baseline).
- `pnpm test:a11y`: **12 passed**.
- Visual checks at 1440×1000 and 760×900: inspected. The Style profile tab shows the heading, help
  text, audience, genres, fixed-value selects, voice notes, and the dialog footer at both sizes. The
  form scrolls inside the dialog.
- `pnpm --filter @coauthor/desktop build`: passed. The main chunk is 576.69 kB, so Vite emits
  the existing 500 kB warning.
- `pnpm check`: passed.
- Tauri check: passed.
- `git diff --check`: clean.

### Delivery

- Committed as `feat: add style profile foundations` and pushed to `origin/main`. No pull request
  or merge.

## 2026-12-14 — Phase 2.5 re-verification

**Scope:** rerun the full gate set on the clean Phase 2.5 tree before starting Phase 2.6. No tracked
file changed.

- Tree: `16e0fa3`, equal to `origin/main`; clean working tree.
- `cargo test -p coauthor-core`: **171 passed, 0 failed, 1 ignored**.
- `cargo clippy -p coauthor-core --all-targets -- -D warnings`: passed.
- `pnpm contracts:check`: current, 92 types.
- Desktop Vitest: **44 passed** (7 files).
- Desktop typecheck: passed.
- `pnpm check`: passed.
- Desktop build: passed; main chunk 565.80 kB with the existing size warning.
- `pnpm test:e2e`: **26 passed, 1 skipped**.
- `pnpm test:a11y`: **11 passed**.
- `git diff --check`: clean.

## 2026-12-14 — Phase 2.5: static world records

**Scope:** implement the approved Phase 2.5 plan: ADR 0017, schema 0007, world profile service,
typed IPC and contracts, full browser-mock parity, a World profile section in the Entities drawer,
tests, and documentation. Dynamic world state, consequences, maps, extraction, AI, restore, and
mobile layouts are not included.

### Completed

- Added ADR 0017 and migration `0007_world_profiles.sql`. Schema version is 7. Migrations 0001–
  0006 are unchanged.
- Added `WorldProfileId` and `domain/world_profiles.rs` with the location and organization profile
  kinds and text limits.
- Added `world_profiles` with project, entity, kind, parent, seat, review, and archive columns. A
  partial unique index allows one active profile per entity; archived profiles remain history.
- Added `world_profile_evidence` with shared evidence, unique pairs, and cascading cleanup.
- Added `application/world_profiles.rs`: get by entity, create, update, review, archive, link
  evidence, and unlink evidence. It validates active entities, kind matching, one active profile,
  same-kind parents, parent cycles, organization seat locations, duplicate evidence anchors, review
  reset, terminal supersede, archive rules, and stale anchors. Every change is audited.
- Entity kind changes are rejected while an active world profile exists.
- Shared evidence loading now supports `world_profile_evidence`; fact, relationship, and event
  orphan cleanup counts profile evidence.
- Added seven Tauri commands, command-map entries, the `worldProfile` query key, and 92 generated
  contract types.
- Added full browser-mock parity, including hierarchy and seat validation, entity kind locks,
  duplicate evidence, terminal supersede, archive, and stale evidence after a revision.
- Added the World profile section to location and organization details: create and edit dialog,
  parent and seat pickers, summary, details, founded and dissolved labels, review actions, terminal
  supersede, evidence attach and removal, source jump, stale warnings, and archive confirmation.
- Added Rust schema and service tests, mock parity tests, two RTL flows, a Playwright flow with
  stale evidence, and axe coverage for the profile, evidence, and archive dialogs.
- Added the component specification and updated the ADR index, data model, world-state module,
  traceability, roadmap, Phase 2 rest plan, deferred work, handoff, README, changelog, and
  specification index.

### Verification at this checkpoint

- `cargo test -p coauthor-core`: **171 passed, 0 failed, 1 ignored** (the opt-in 130k search baseline).
- `cargo clippy -p coauthor-core --all-targets -- -D warnings`: passed.
- `pnpm contracts:generate`: 92 types exported; `pnpm contracts:check`: current, 92 types.
- Desktop Vitest: **44 passed**.
- Typecheck: passed.
- `pnpm test:e2e`: **26 passed, 1 skipped** (the opt-in 130k perf baseline).
- `pnpm test:a11y`: **11 passed**.
- Visual checks at 1440×1000 and 760×900: inspected. The profile metadata, summary, actions, and
  evidence fit; the 760 view stacks the entity list above the profile.
- `pnpm --filter @coauthor/desktop build`: passed. The main chunk is 565.80 kB, so Vite emits
  the existing 500 kB warning.
- `pnpm check`: passed (formatting, ESLint, clippy, typecheck, all tests, agent validation).
- `git diff --check`: clean.

### Gate note

- Audit follow-up: the v6 upgrade test now asserts the `event_evidence` link, the cycle walk uses a
  visited set instead of a 100-step cap, and the service tests cover review notes and invalid
  world labels.
- The Phase 2.4 axe gate failed on a dialog fade-in. The accessibility helper now waits for dialog
  animations before scanning. Fixed and pushed as `48bf254` before Phase 2.5 work began.

### Delivery

- Committed as `feat: add world records` and pushed to `origin/main`. No pull request or merge.

### Known limitations

- No restore for archived world profiles.
- No dynamic world state, event consequences, politics, economy, map, or social simulation.
- No character-range selection in the profile evidence picker; it anchors whole top-level blocks.

## 2026-12-14 — Phase 2.4: scenes and events

**Scope:** implement the approved Phase 2.4 plan: ADR 0016, schema 0006, scene and event services,
typed IPC and contracts, full browser-mock parity, a Scenes & events drawer, tests, and
documentation. Extraction, AI, automatic ordering, graph views, restore, and mobile layouts are
not included.

### Completed

- Added ADR 0016 and migration `0006_scenes_and_events.sql`. Schema version is 6. Migrations 0001–
  0005 are unchanged.
- Added `SceneId` and `EventRecordId`; reused `FactFrame`, `FactReviewStatus`, `NarrativeOrder`,
  `AnchorStatus`, and the shared evidence anchors.
- Added `scenes` and `events` with project, document, frame, timeline, review, archive, and order
  indexes. Partial unique indexes enforce order per table, timeline bucket, and axis.
- Added `scene_events`, `scene_participants`, `event_participants`, and `event_evidence` with
  cascading link cleanup and project-scoped reads.
- Added `application/scenes_and_events.rs`: list scenes by project or document, list events,
  create, update, review, archive, participant links, event scene and participant links, and event
  evidence links. It validates project scope, active documents, committed revisions, block ranges,
  frames, timelines, location kind, duplicate links, order bounds and uniqueness, review reset,
  terminal supersede, archive rules, and stale anchors. Every change is audited.
- Updated fact and relationship evidence orphan cleanup to count `event_evidence`.
- Added eighteen Tauri commands, command-map entries, `scenes` and `events` query keys, and 86
  generated contract types.
- Added full browser-mock parity, including seeded scene and event records, order collisions,
  participant and scene links, terminal review rules, and stale scene and evidence anchors.
- Added the Scenes & events drawer with Scenes and Events views, create and edit dialogs, committed
  block selection, location and participant checkboxes, event scene and participant links, evidence
  attach and removal, source jump, stale warnings, review actions, and archive and supersede
  confirmations. No graph, canvas, drag-and-drop, or mobile layout.
- Added Rust service tests, mock parity tests, an RTL flow, a Playwright flow with stale event
  evidence, and axe coverage for the drawer, both dialogs, evidence, and confirmations.
- Added the component specification and updated the ADR index, data model, narrative and temporal
  modules, traceability, roadmap, Phase 2 rest plan, deferred work, handoff, README, changelog, and
  specification index.

### Verification at this checkpoint

- `cargo test -p coauthor-core`: **160 passed, 0 failed, 1 ignored** (the opt-in 130k search baseline).
- `cargo clippy -p coauthor-core --all-targets -- -D warnings`: passed.
- `pnpm contracts:generate`: 86 types exported; `pnpm contracts:check`: current, 86 types.
- Desktop Vitest: **41 passed**.
- Typecheck: passed.
- `pnpm test:e2e`: **24 passed, 1 skipped** (the opt-in 130k perf baseline).
- `pnpm test:a11y`: **10 passed**.
- Visual checks at 1440×1000 and 760×900: inspected. The drawer, lists, detail, and metadata fit;
  the 760 view stacks the list above the detail.
- `pnpm --filter @coauthor/desktop build`: passed. The scenes and events drawer is lazy-loaded
  at 46.39 kB. The main chunk is 547.03 kB, so Vite emits the existing 500 kB warning.
- `pnpm check`: passed (formatting, ESLint, clippy, typecheck, all tests, agent validation).
- `git diff --check`: clean.

### Known gate notes

- The first Playwright run could not click the tall scene dialog footer. The scene and event
  dialogs now cap their height and scroll.
- The first axe run flagged missing tablist parents and low-contrast tiny text. The view switcher
  now has a tablist, and the new surfaces use darker ink.

### Delivery

- Committed as `feat: add scenes and events` and pushed to `origin/main`. No pull request or merge.
- `Nightly UI` was not polled.

### Known limitations

- No restore for archived scenes or events.
- No character-range selection in the scene source picker; a scene anchors whole top-level blocks.
- Scene lists filter by one active document at a time.

## 2026-12-14 — Phase 2.3: narrative frames and time

**Scope:** implement the approved Phase 2.3 plan: ADR 0015, schema 0005, frame and timeline
services, legacy seeding, typed IPC and contracts, full browser-mock parity, a Narrative structure
view, tests, and documentation. Scenes, events, graph views, extraction, and AI are not included.
The verified work is committed as `7fa7d26` and pushed to `origin/main`; the commit also includes
Phase 2.2. No pull request or merge was made. The nightly gate was not polled.

**Branch state:** `main` at `7fa7d26`, clean and level with `origin/main`.

### Completed

- Added ADR 0015 and migration `0005_narrative_structure.sql`. Schema version is 5. Migration 0001–
  0004 are unchanged.
- Added `NarrativeFrameId`, `NarrativeTimelineId`, `TimelineKind`, and validation for labels,
  descriptions, cycles, sibling labels, and order positions.
- Added `narrative_frames` and `narrative_timelines` with project indexes, unique active sibling
  labels, one active default frame, and archive timestamps.
- Added `application/narrative_structure.rs`: project structure read, frame create/update/archive,
  set default, timeline create/update/archive, and idempotent legacy seeding.
- The service creates the default objective frame on project create and open. It does not rely on
  SQL seeding because fresh projects have no `project_meta` when migrations run.
- Seeded matching frame records for legacy fact and relationship frame kinds, and root story
  timelines for distinct non-empty legacy timeline labels. Existing rows are not rewritten.
- Added eight Tauri commands, command-map entries, a `narrativeStructure` query key, and 72
  generated contract types.
- Added full browser-mock parity for defaults, siblings, cycles, archive rules, and project scope.
- Reworked the Project dialog into Project and Narrative structure views. Added frame and timeline
  trees, create/edit dialogs, set-default, archive confirmations, loading, error, and empty states.
- Added Rust tests for v4→v5, v4 backup, legacy seed, frame rules, timeline rules, project scope,
  audit events, and independent order axes. Added mock and RTL coverage, a new Playwright spec, and
  narrative-structure axe coverage.
- Updated the ADR index to resolve the old ADR 0006 topic through ADR 0015.
- Corrected the relationship frame values and Phase 2.3 limitation. Updated the Phase 2 rest plan
  to schema version 5 and future schema 6–8.

### Verification at this checkpoint

- `cargo test -p coauthor-core`: **139 passed, 0 failed, 1 ignored** (the opt-in 130k search baseline).
- `pnpm contracts:generate`: 72 types exported; `pnpm contracts:check`: current, 72 types.
- Desktop Vitest: **38 passed**.
- Typecheck: passed.
- `pnpm test:e2e`: **22 passed, 1 skipped** (the opt-in 130k perf baseline).
- `pnpm test:a11y`: **9 passed**.
- Visual checks at 1440×1000 and 760×900: inspected. The dialog, tabs, frame tree, timeline
  tree, and footer fit without clipping or horizontal overflow.
- `pnpm --filter @coauthor/desktop build`: passed. The main chunk is 530.74 kB; Vite emits
  the existing 500 kB warning.
- `pnpm check`: passed (formatting, ESLint, clippy, typecheck, all tests, agent validation).
- `git diff --check`: clean.

### Known gate note

The first accessibility run found insufficient contrast on the frame dialog labels and a visible
success toast. Labels now use `text-ink-soft`, and the test waits for toasts to clear. The rerun
passed all 9 checks.

### Delivery

- Committed and pushed as `7fa7d26` to `origin/main`. No pull request or merge.
- `Nightly UI` still has no runs and was not polled.

### Decisions recorded

- ADR 0015: project-scoped frame trees with one default objective root; timelines with story roots
  and branch children; no default timeline; archive keeps history.
- Existing fact and relationship frame/timeline values remain unchanged in Phase 2.3. The service
  seeds readable structure records; foreign keys land with scenes and events.
- Order axes are independent. Phase 2.4 adds columns and unique indexes.
- The old ADR 0006 topic is resolved by ADR 0015; no separate ADR 0006 is written.

### Known limitations

- No restore for archived frames or timelines.
- No ordering controls or drag-and-drop.
- No graph or timeline canvas.
- Existing facts and relationships are not linked by foreign key to the new records.
- Scenes, events, extraction, and AI remain later work.

### Next actions

1. Check the scheduled `Nightly UI` run and record its first real result.
2. Review the proposed [`Phase 2.4 plan`](docs/planning/phase-2.4-plan.md) and accept ADR 0016
   before code or schema 0006.
3. After the ADR is accepted, implement scenes and events, then run all gates.

## 2026-12-14 — Phase 2.2: author-entered relationships

**Scope:** implement the approved Phase 2.2 plan: ADR 0014, schema 0004, Rust domain and service,
typed IPC and contracts, full browser-mock parity, the Relationships section, relationship
evidence, review and archive states, tests, and documentation. Phase 2.3–2.6 are not implemented.
No commit, push, pull request, or merge was made. The nightly gate was not polled.

**Branch state:** `main`, uncommitted working tree on top of `be046a3`. The earlier 11 planning
files are still uncommitted, along with the Phase 2.2 changes.

### Completed

- Added ADR 0014 and the dependency-free migration `0004_relationships.sql`. Schema version is 4.
  Migration 0003 is unchanged. `relationships` is a first-class project row with active endpoint
  checks, a self-link `CHECK`, review and archive state, and indexes for source, target, kind,
  review state, and evidence lookup. `relationship_evidence` is a dedicated join table; foreign
  keys use `ON DELETE RESTRICT` for entities and `ON DELETE CASCADE` for the link.
- Added `RelationshipId`, `RelationshipDirection`, `RelationshipReviewStatus`, relation-kind and
  label validation, DTOs, and the relationship service: list, create, update, review, archive,
  link evidence, and unlink evidence. Editing a reviewed link resets it to `unreviewed` and keeps
  the prior state in audit. `superseded` is terminal. Evidence reuses committed revisions, blocks,
  excerpts, hashes, and stale checks. Unlinking fact evidence now also checks relationship links.
- Added seven Tauri commands, command-map entries, a `relationships(entityId)` query key, and 63
  generated contract types.
- Implemented full browser-mock parity, including same-name targets, project scope, self-link
  rejection, review reset, terminal supersede, archive, evidence link, unlink, and stale status.
- Added the Relationships section: outgoing, incoming, and mutual groups; create/edit dialog with a
  target picker that shows kind and description; direction, kind, labels, frame, timeline,
  validity, and confidence; evidence attach and removal with source jump; stale warning; archive
  confirmation; and a terminal Supersede confirmation. The evidence dialog now takes a subject
  label and an `onLink` callback, so facts keep their existing path.
- Fixed the relationship cache: the list query uses `staleTime: 0`, so reopening the drawer after a
  new revision shows stale evidence instead of a cached current anchor.
- Fixed a WCAG AA contrast failure on the shared ghost button style. Dialog Cancel text now uses
  full ink instead of ink-soft.
- Added Rust tests for schema v3→v4, project grouping, same-name targets, review reset, terminal
  supersede, archive, self-link rejection, and stale relationship evidence. Added mock and RTL
  coverage, a new `relationships.spec.ts`, and relationship dialog plus supersede axe coverage.
- Updated the component specification, narrative module, planning status, roadmap, traceability,
  deferred register, handoff, ADR index, changelog, and this worklog.

### Verification at this checkpoint

- `cargo test -p coauthor-core`: **123 passed, 0 failed, 1 ignored** (the opt-in 130k search baseline).
- `cargo clippy -p coauthor-core --all-targets -- -D warnings`: passed.
- `pnpm contracts:generate`: 63 types exported; `pnpm contracts:check`: current, 63 types.
- `pnpm --filter @coauthor/desktop test`: **34 passed**.
- `pnpm --filter @coauthor/desktop typecheck`: passed.
- `pnpm test:e2e`: **19 passed, 1 skipped** (the opt-in 130k perf baseline). The new flows link two
  same-name entities, attach evidence, confirm, supersede, and show a stale relationship anchor
  after a new revision.
- `pnpm test:a11y`: **8 passed**, including the relationship dialog and its Supersede confirmation.
- `pnpm --filter @coauthor/desktop build`: passed. The main chunk is 505.88 kB and Vite now
  emits its >500 kB warning; the editor chunk stays 423.80 kB.
- `pnpm check`: passed (format, lint, typecheck, Rust and web tests, and agent validation).
- `git diff --check`: clean.
- Visual check: the populated relationship drawer was viewed at 1440×1000 and 760×900. The
  1440 layout keeps the entity list and detail pane side by side. At 760 the list and detail stack
  and the detail pane scrolls to the relationship card without horizontal overflow. These are
  small desktop-window checks, not mobile targets.

### Delivery

- Not committed, staged, pushed, or merged. The working tree is intentionally left for review.
- `Nightly UI` still has no runs and was not polled.

### Decisions recorded

- ADR 0014: relationships are first-class project rows, not facts. A dedicated
  `relationship_evidence` table is used; self-links are rejected; `relation_kind` is a validated
  free-text slug; symmetric links are stored once; review states match facts; editing resets
  review; archive keeps history.
- Relationship and fact evidence share the same anchor and stale-check behavior, but keep separate
  join tables in this slice.
- Terminal supersede is enforced in Rust, the mock, and the UI.

### Known limitations

- No extraction, AI, automatic inference, merge/split, graph view, scenes, events, restore, or
  character-range evidence selection.
- Archived relationships cannot be restored from the UI.
- Whole-block evidence in the UI; character ranges remain stored but not authored.
- A new document revision marks all earlier anchors stale, even when the quoted text is unchanged.
- The production bundle now has a Vite >500 kB warning on the main chunk.

### Next actions

1. Review the uncommitted Phase 2.2 tree. Commit only when the user asks.
2. Check the scheduled `Nightly UI` run and record its first real result. Do not claim a run before
   it exists.
3. Write and accept ADR 0015 before Phase 2.3 narrative frames and schema 0005.

## 2026-12-14 — Phase 2.1: entity and evidence foundation

**Scope:** implement the approved Phase 2.1 plan: entities, aliases, facts, evidence anchors,
review states, project ownership, a minimal authoring and review drawer, tests, and documentation.
No extraction, AI, automatic resolution, merge, split, relationships, events, scenes, or full
timeline model. No mobile layouts, touch/phone UI, or mobile runtime support; the product is
desktop-only.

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
  and stale evidence after a new revision. Added entity-drawer RTL tests for terminal Supersede
  and fact-object validation, plus an accessibility case for the Supersede confirmation dialog.
- Fixed a cache bug found by the stale-evidence test: entity queries now refresh when the drawer
  opens. Before, a five-second cache could show a current anchor after the chapter changed.

### Verification at this checkpoint

- `cargo test -p coauthor-core`: **107 passed, 0 failed, 1 ignored** (the 130k search baseline).
- `pnpm --filter @coauthor/desktop test`: **32 passed** across editor content, find/replace,
  mock backend, home screen, and the entity drawer.
- `pnpm --filter @coauthor/desktop test:e2e`: **16 passed, 1 skipped** (the opt-in 130k perf
  baseline). The flows create two entities with the same name, share an alias, add and confirm a
  fact, attach evidence, open the source, and show a stale anchor after a new revision.
- `pnpm --filter @coauthor/desktop test:a11y`: **7 passed**. This includes the entity drawer,
  its create dialog, and the Supersede confirmation.
- `pnpm --filter @coauthor/desktop build`: passed; editor chunk 423.80 kB, no size warning.
- `pnpm contracts:check`: current, 54 types.
- `pnpm check`: passed (format, lint, typecheck, 107 Rust tests, 32 web tests, and agent
  validation).
- Manual browser check: the empty, populated, stale, and superseded states were viewed at
  1440×1000 and 760×900. The 760×900 run is a small desktop-window check, not a mobile target;
  phone-width layouts and mobile runtime support are out of scope. The stale banner replaced Open
  source as expected. Escape closed the drawer. The drawer stayed inside the viewport with no
  horizontal overflow.

### Delivery

- Committed as `c907fef` (`Implement Phase 2.1 narrative entities and evidence`) and pushed.
- CI run `49191510497` passed: Web and tooling, Rust core, Windows compile and tests, and macOS
  build-only.
- Planned Phase 2.2 in commit `be046a3`; CI run `49192589949` passed all four jobs.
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
- Coauthor is desktop-only. Mobile layouts, touch/phone UI, and mobile runtime support are
  out of scope. Small desktop-window checks remain required.

### Known limitations

- No extraction, automatic entity resolution, merge, split, relationships, scenes, events, or full
  timeline model.
- No bulk entity import or export.
- Evidence offsets are stored but the UI attaches whole blocks.
- A historical anchor becomes stale as soon as the document gets a newer revision, even if the
  quoted text is unchanged.
- Archived entities cannot be restored from the UI yet.
- No mobile layouts, touch/phone UI, or mobile runtime support. These are out of scope for the
  desktop product and are not defects.
- `Nightly UI` has never run. CI run `49191510497` covers Phase 2.1 and is green.

### Next actions

1. Check the scheduled `Nightly UI` run and record the first real result. Do not claim a run before
   it exists.
2. After that run passes, commit the pending desktop-scope docs and fact-validation test.
3. Write ADR 0014 for author-entered relationships. The slice plan is
   [`docs/planning/phase-2.2-plan.md`](docs/planning/phase-2.2-plan.md).
4. Implement relationships only after the ADR is accepted, then follow
   [`docs/planning/phase-2-rest-plan.md`](docs/planning/phase-2-rest-plan.md) for Phase 2.3–2.6.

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

- `cargo test -p coauthor-core`: **73 passed, 0 failed, 1 ignored** (the 130k search baseline).
- `cargo clippy --workspace --all-targets -- -D warnings`: clean.
- `pnpm --filter @coauthor/desktop test`: **25 passed** across `editor-content`,
  `find-replace`, `mock-backend`, and `HomeScreen`.
- `pnpm test:e2e`: **12 passed** (existing flows plus find/replace, search jump, archive/restore,
  and import/export; five axe checks included).
- `pnpm test:a11y`: **5 passed**; no automatically detectable WCAG 2 A/AA violations in the home
  screen, workspace, search dialog, import dialog, or history drawer.
- `pnpm --filter @coauthor/desktop build`: passes; editor chunk 423 kB, no size warning.
- `pnpm contracts:check`: current, 32 exported types.
- `pnpm agents:check`: valid; 39 generated adapter files after `pnpm agents:sync`.
- `pnpm check`: passes end to end after the final formatting and lint fixes.
- Native search latency: `cargo test -p coauthor-core searches_130k_words_within_budget -- --ignored --nocapture` passes; 8.3 ms median.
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
- Tauri 2 shell with identifier `com.coauthor.desktop`, CSP, dialog capability, app icons.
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
- Project lock (`.coauthor.lock`) with stale-owner diagnostics.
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

- `cargo test -p coauthor-core`: **42 passed, 0 failed** (includes 22 ts-rs export tests).
- `cargo clippy --workspace --all-targets -- -D warnings`: clean.
- `pnpm --filter @coauthor/desktop test`: **18 passed** across `editor-content`,
  `mock-backend`, and `HomeScreen`.
- `pnpm --filter @coauthor/desktop typecheck`: passes.
- `pnpm --filter @coauthor/desktop build`: passes (Vite bundle warning about chunk size).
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

- Clippy let-chain and closure simplifications in `coauthor-core`.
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

## 2026-12-16 — Product gap slices (ADR 0034–0037, schema 22)

### Delivered

- Stage 1 project archive and DOCX export: `project_archive.rs`/`domain/project_archive.rs` and
  `docx_writer.rs`, three typed archive commands, DOCX added to export, Overview/Home archive
  dialogs, asset-files health check, and Rust/mock/RTL/Playwright/axe coverage. Exports include
  `archive.json`, `project.json`, a SQLite backup, and referenced revisions/imports/assets with
  SHA-256 and size metadata; locks, drafts, backups, exports, and caches are excluded. Import
  validates paths/checksums/duplicates/symlinks, rejects existing destinations and open
  projects, stages migrations with a pre-migration backup, and reports missing assets while
  blocking missing required files.
- Stage 2 offline editorial signals: schema 22 `editorial_signals` migration and v21→v22 test,
  deterministic long paragraph/sentence, repeated opening, possible filler phrase rules, chapter
  metrics, stale detection, Review-tab section with source jumps and intentional/dismiss
  decisions, and honest no-AI copy. No provider calls or automatic edits.
- Stage 3 global record search and learning: read-only `search_records` over active structured
  records (not manuscript prose), Go to palette record group with debounce/loading/error/no-match,
  Start here card with persisted dismissal, and Terms glossary.
- Stage 4 batch review: `batch_review.rs` reusing single-record services per item with per-item
  outcomes, skip reasons, normal plus batch audit, selection on the review queue and Continuity,
  confirmation/results dialog, and filter-change selection clearing.
- Stage 5 lifecycle and chapter split: `project_lifecycle.rs` rename, duplicate with rewritten
  project IDs, app-level archive/restore, staged relocation, and chapter split at a top-level
  block boundary with appended source revision and preserved block IDs; lifecycle/split dialogs,
  Overview actions, and Home archived-project restore.
- Contracts regenerated to 274 types; AGENTS/adapters synced; data model, roadmap, traceability,
  deferred work, README, CHANGELOG, handoff, screenshots, and component docs updated.

### Verification

- `pnpm format`: clean.
- `pnpm check`: passes (format check, ESLint, Tauri clippy with `-D warnings`, typecheck, Rust
  workspace tests, Vitest, and agent validation).
- `pnpm test:rust`: **528 passed, 1 ignored** (130k search baseline).
- `pnpm test:web`: **216 passed across 47 files**.
- `pnpm contracts:check`: **274 types current**.
- `pnpm build`: passes; main chunk 470.74 kB, editor chunk 424.66 kB, browser mock chunk
  228.15 kB, entities drawer chunk 66.40 kB, Project dialog chunk 299.32 kB; no Vite >500 kB
  warning.
- `pnpm test:e2e`: **97 passed, 1 skipped** (opt-in 130k perf baseline).
- `pnpm test:a11y`: **30 passed** with reduced motion.
- Post-delivery plan audit: closed deferred-work drift, added explicit symlink/oversized archive and
  missing-asset health tests, lifecycle collision and failure-recovery coverage, editorial ruleset
  version audit metadata, mock open-project import refusal, and a working Overview import flow
  that closes and reopens the current project around restore. Added RTL/Playwright/axe coverage
  for archive and DOCX, batch continuity, and lifecycle dialogs.
- Manual screenshot/audit refresh at 1440×1000, 1280×800, and 760×900: refreshed
  `docs/screenshots/` and checked new Overview/Review surfaces for overflow and bounds.

### Known limitations

- PDF/EPUB export, freeform board layout, model or generative AI (ADR 0007 and provider consent
  remain open), and native Windows smoke/performance CI stay deferred with updated triggers.
- Browser mock archive export returns a deterministic preview result rather than a real ZIP;
  real checksum/migration behavior is covered by Rust tests.
- Native Windows desktop smoke tests are still documented but not implemented.

## 2026-12-16 — Beginner persona walkthrough fixes

### Delivered

- Recorded the five personas, scenarios, observations, and fixes in
  `docs/planning/persona-walkthrough.md`.
- Ran five beginner personas through the browser preview without prior app knowledge: first-time
  novelist (create project, write, save, add chapter, close/reopen), worldbuilder (entity, fact,
  scene, event, story graph), developmental editor (edit, Go to search, proposals, editorial
  signals, batch review), continuity/production editor (continuity scan, batch dismiss, DOCX
  export), and returning author (Start here/Terms, manuscript import, archive export/import,
  rename, chapter split, close/reopen).
- Added a visible **Save revision** button beside the draft status whenever text has uncommitted
  changes, kept enabled during draft autosave, with a matching `Ctrl+S save revision` footer hint
  so new writers can commit without knowing the shortcut.
- Split chapter now prefills `<source chapter> continued` as the new chapter title, and shows an
  explicit hint when the title is emptied, so the dialog no longer opens with an unexplained
  disabled action.
- Batch results in Review and Continuity now show human-readable item labels (kind, chapter and
  excerpt for queue records; finding title for continuity) instead of raw UUIDs.
- Added regression coverage: Playwright visible save-button flow and split-title default,
  RTL split-dialog test, and batch result label assertions.

### Verification

- Verified the five persona walkthroughs in Chromium at 1440×1000 through the browser preview.
- `pnpm check` passes.
- `pnpm --filter @coauthor/desktop test:e2e e2e/app.spec.ts e2e/product-gaps.spec.ts --reporter=line` passes.
- Browser preview archive restore remains a labelled sample restore; real archive file I/O and
  migration are covered by Rust tests, not the browser preview.

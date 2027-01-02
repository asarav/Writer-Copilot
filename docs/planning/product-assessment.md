# Product Assessment

- **Date:** 2027-01-02
- **Scope:** State after the product-gap slices, author browser audits, Phase 6.1 deterministic
  editorial brief, Phase 6.2 scoped context preview, Phase 6.3 opt-in local assistant, Phase 6.5
  cited advisory notes, Phase 6.6 prose/style checks, Phase 6.7 creative analysis, Phase 6.8
  offline research workspace, Phase 8.1 Publication Studio export and preflight, Phase 8.2
  book matter and generated contents, and the game-story toolchain assessment (ADR 0046)
- **Status:** Advisory; not a commitment to a sequence without a plan and ADR

## Strengths

- **Offline writing core:** projects are local folders, the manuscript uses append-only revision
  files, recovery drafts survive interruption, and editing, search, import/export, archive
  portability, deterministic checks, and the editorial brief work without AI or a network.
- **Portability and data safety:** `.coauthorarchive` export/inspect/import covers SQLite state,
  revisions, imports, and assets with SHA-256 checks, staged migration backup, no overwrite, and
  missing-file reconciliation. DOCX, PDF, and EPUB 3 exports are deterministic from committed
  reading order; PDF and EPUB share one saved publication profile and a read-only preflight.
- **Game-story dogfooding foundation:** structured narrative records, deterministic checks, story
  graph and timeline, Research binder, context preview, and the loopback local assistant cover
  most of the game-story toolchain advice. Ink, Yarn Spinner (`.yarn`), CSV, JSON snapshots, and
  AI-ready Markdown remain interchange plans only; canonical storage stays SQLite plus ProseMirror
  revisions (ADR 0046, [`game-story-toolchain-plan.md`](game-story-toolchain-plan.md)).
- **Provenance and evidence:** entities, relationships, profiles, scenes, events, knowledge,
  reveals, transitions, meaning records, research notes and sources, visual assets, map
  placements, signals, and review items share stable IDs, audit history, and revision-anchored
  evidence with explicit staleness.
- **Review discipline:** derived records, continuity findings, and editorial signals keep author
  decisions, terminal states are explicit, batch review reports per-item outcomes, and nothing is
  accepted or rewritten automatically.
- **Author-facing clarity:** the Review tab is split into five sections: **Review queue**,
  **Editorial signals**, **Canon overview**, **Context preview**, and **Advisory notes**; the
  Overview **Editorial brief** summarizes
  committed chapter metrics and open work with next-step actions and **Open chapter**; the
  context preview shows the exact scope, provenance, exclusions, budget, and digest before any
  model runs; Start here and Terms explain core vocabulary; desktop pickers and validation
  reduce dead ends; the Project desk keeps all eleven tabs reachable with a native view picker,
  and Go to includes New chapter and Split current chapter. The 2026-12-17 browser audit at
  1440×1000, 1280×800, and 760×900 measured 0 px page and panel overflow, 0 console/page
  errors, and 0 non-loopback requests; advisory controls stayed in the card header and cited
  excerpts visible without scrolling at 1440×1000 and 1280×800. The 2027-01-02 browser audit of
  Research and the workspace header found Save/Cancel below the fold, awkward wording (`Possible
certainty`, `Open source`), a missing `/` search shortcut, and a truncated chapter title at
  1600 px. Phase 8.1 fixes these: sticky dialog footers with `Ctrl/Cmd+Enter` hints, **Certainty:
  …** and **Show source: …** wording, `/` focus in Research, and wider header title space.
- **Opt-in local drafts:** Phase 6.3 adds a loopback-only local assistant that stays off until
  enabled in app settings and allowed per project, recomputes the reviewed scope and digest,
  caps timeout/output/context, streams into an untrusted **Local draft** panel with Cancel, Copy,
  and Dismiss only, records schema 23 provenance even for cancelled or failed runs, and never
  edits manuscript or canon or makes an external request. Seven version 4 templates are
  inspectable, including creative exploration and story directions.
- **Cited notes and prose guidance:** Phase 6.5 adds **Review → Advisory notes** with schema 24
  anchors, fail-closed freshness, source jumps, and explicit decisions. Phase 6.6 adds schema 25
  deterministic cliché and repeated-phrase signals (ruleset v2) and the version 3 **Check prose
  and style** template for possible clichés, voice/POV drift, and repetition using the style
  profile; results are advisory, cited, and never scored or applied automatically. Phase 6.7 adds
  schema 26 bounded `dimension`, `alternatives`, and `uncertainty` fields and version 4 templates
  **Explore creative angles** and **Suggest story directions**. Creative notes compare only the
  selected scope, show compact creative blocks in **Review → Advisory notes**, and carry no
  universal creativity score, ranking, originality verdict, trope defect label, upload, or
  automatic edit.
- **Accessible editorial UI:** keyboard-first navigation, visible focus, accessible table
  fallbacks, reduced-motion support, dialog sizing, and axe coverage at three desktop sizes are
  consistent across the app.
- **Test and documentation discipline:** Rust, mock parity, RTL, Playwright, and axe coverage are
  paired with ADRs, component specifications, planning records, traceability, and a worklog.

## Remaining gaps

1. **Intelligence depth.** Phase 6.3 delivers an opt-in loopback-only local draft panel with seven
   versioned templates, bounded/cancellable runs, provenance, and Copy/Dismiss. Phase 6.5 adds
   **Review → Advisory notes** with schema 24 cited notes, fail-closed manuscript/record
   freshness, source passage jumps, and intentional/dismissed/reopen decisions. Phase 6.6 adds
   deterministic cliché and repeated-phrase signals plus the **Check prose and style** template
   for contextual cliché, voice/POV drift, and repetition guidance. Phase 6.7 adds schema 26
   creative fields and the **Explore creative angles** and **Suggest story directions** templates
   for context-grounded creative interpretation with uncertainty and alternatives. Phase 6.8
   adds the offline **Research** tab with provenance-backed notes and sources.
   External provider/per-transfer consent UI still does not exist; ADR 0007 defines that
   boundary and Phase 6.4 still needs a human license/privacy review and provider setup UX.
2. **Publication Studio.** Phase 8.1 delivered the export slice and Phase 8.2 adds book matter
   and generated contents: one publication profile (schema 29), **Publication studio** in
   Project desk Overview, read-only preflight, dedication/acknowledgments/about the author,
   generated PDF contents with printed page numbers and an EPUB visible contents spine page,
   inline save status (the audit-found toast overlap on the sticky footer is fixed), deterministic
   PDF (built-in Times fonts) and deterministic EPUB 3 (metadata, navigation, title page, XHTML
   chapters, reflowable CSS). Still missing: blurb, synopsis, logline, glossary, summaries,
   custom matter ordering, cover composition, interior illustration/map placement, embedded
   fonts, margins/font choice, print profiles with bleed/gutter/spine and image-resolution
   checks, accessible-EPUB checks, and previous-export history. The header Export dialog lists
   PDF and EPUB, shows the saved **Publication setup** summary with a missing-author warning,
   and links to **Publication studio…**. There is still no progress UI for very large books, and
   PDF/EPUB writer warnings are only available in the export result and preflight, not in a
   stored export history.

   Author walkthrough assessment after this slice: the writing surface, Save (Ctrl/Cmd+S),
   search, Go to, history, Research, Review, Continuity, Project desk tabs, Export, and the
   Publication Studio form and preflight are streamlined and keyboard-reachable. Wording is
   mostly clear; dense domain terms (canon, evidence, frame) remain the main learning curve, and
   the eleven-tab Project desk still needs grouping or contextual help. Save confirmation is
   inline in the studio, while other dialogs still use global bottom-right toasts that could
   briefly cover footer actions.

3. **Navigation and learning curve.** The Project desk now has eleven tabs and dense domain terms
   (canon, rights, frame, evidence, continuity). Go to (including New chapter and Split current
   chapter), Start here, Terms, the brief, and the tab view picker help, but there is no guided
   setup, contextual help per surface, or tab grouping. The brief is a dashboard, not a
   replacement for learning the record model.
4. **Editing and workflow throughput.** There is no project-wide replace, drag-and-drop tree
   reordering, multi-document import, asset deletion/replacement, or batch review for editorial
   signals and canon records. Freeform board layout and stored graph layouts remain deferred.
5. **Platform and verification.** Native Windows smoke and performance CI still need a dedicated
   runner; the current user-flow gate runs Playwright against the browser preview. macOS/Linux
   runtime support is build-only.
6. **Advanced creative/world features.** Character arcs, automatic state transitions, rule
   simulations, causal/plotline authoring, semantic search, and marketing/series features remain
   later phases.
7. **Game-story interchange and BYOK.** No `.ink`, Yarn `.yarn`, CSV, JSON, or AI-ready Markdown
   export or re-import exists yet. Character arcs, explicit world flags, life/death semantics,
   and death-state plot-hole checks also do not exist; deterministic continuity covers fact
   conflicts, location mismatches, and participant double-booking only. External
   bring-your-own-key providers remain behind ADR 0007 and Phase 6.4; the only assistant runtime
   is the opt-in loopback-only local assistant (Ollama-compatible endpoint). See
   [`game-story-toolchain-plan.md`](game-story-toolchain-plan.md) and ADR 0046.

## Recommended next order

1. **Phases 6.5–6.8 intelligence and research — delivered.** Local drafts produce cited notes
   in **Review → Advisory notes** with fail-closed staleness and explicit decisions; schema 25
   adds deterministic cliché/repetition signals and the **Check prose and style** template;
   schema 26 adds creative templates with dimension, alternatives, and uncertainty; schema 27
   adds offline research notes and sources with provenance in the **Research** tab. Do Phase 6.4
   external providers only after a recorded human license/privacy review, provider setup UX, and
   a separate consent-gated plan under ADR 0007.

   Phase 8.1 delivers the Publication Studio export and preflight slice (ADR 0045, schema 28),
   and Phase 8.2 delivers book matter and generated contents (ADR 0047, schema 29).

   **Recommended next milestone:** Publication Studio slice 8.3 — author-entered spoiler-free
   blurb and full synopsis, then evidence-grounded local drafting through the opt-in loopback
   assistant with explicit provenance and no automatic edits; followed by cover/spine
   composition (8.4), interior images and print profiles (8.5), and export history (8.6). Details
   are in [`phase-8.2-plan.md`](phase-8.2-plan.md).

2. **Publication export slice.** Delivered in Phase 8.1 (ADR 0045): PDF, EPUB 3, preflight,
   saved publication profile, and Export dialog options. Follow-on production work is listed in
   Remaining gap 2 and tracked in [`deferred-work.md`](deferred-work.md).
3. **Workflow polish.** Add project-wide replace, batch review for signals/canon, contextual
   help or tab grouping only where measured friction justifies it, and a measured pass on the
   eleven-tab Project desk (native view picker retained). Keep dialog footers sticky and
   shortcut hints visible as new dialogs are added.
4. **Platform verification.** Add native Windows smoke/performance CI on a dedicated runner and
   keep the browser gates green; large-book PDF/EPUB export timing still needs a native runner.
5. **Game-story toolchain (parallel, planned).** Follow
   [`game-story-toolchain-plan.md`](game-story-toolchain-plan.md): ship read-only story snapshot
   exports first (JSON graph and AI-ready Markdown), then an ADR and schema for character arcs,
   world flags, and life/death rules with deterministic plot-hole checks, then `.ink`, `.yarn`,
   and CSV export with source-preserving re-import. Keep bring-your-own-key providers under ADR
   0007 and Phase 6.4, and never move canonical storage to Ink or Markdown.

Keep Phase 5.5 retrieved image providers deferred until license review and a consent-gated
provider contract under ADR 0007. Freeform graph/board layout, causal models, and plotline
authoring remain deferred behind their own ADRs.

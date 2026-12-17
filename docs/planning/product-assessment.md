# Product Assessment

- **Date:** 2026-12-17
- **Scope:** State after the product-gap slices, author browser audits, Phase 6.1 deterministic
  editorial brief, Phase 6.2 scoped context preview, Phase 6.3 opt-in local assistant, Phase 6.5
  cited advisory notes, Phase 6.6 prose/style checks, Phase 6.7 creative analysis, and Phase 6.8
  offline research workspace
- **Status:** Advisory; not a commitment to a sequence without a plan and ADR

## Strengths

- **Offline writing core:** projects are local folders, the manuscript uses append-only revision
  files, recovery drafts survive interruption, and editing, search, import/export, archive
  portability, deterministic checks, and the editorial brief work without AI or a network.
- **Portability and data safety:** `.coauthorarchive` export/inspect/import covers SQLite state,
  revisions, imports, and assets with SHA-256 checks, staged migration backup, no overwrite, and
  missing-file reconciliation. DOCX export is deterministic from committed reading order.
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
  excerpts visible without scrolling at 1440×1000 and 1280×800.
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
2. **Publication Studio.** PDF and EPUB export, TOC/glossary/summary/synopsis/blurb generation,
   front/back matter, cover composition, and print preflight remain unimplemented. Export is
   Markdown, TXT, DOCX, and `.coauthorarchive`.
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

## Recommended next order

1. **Phases 6.5–6.8 intelligence and research — delivered.** Local drafts produce cited notes
   in **Review → Advisory notes** with fail-closed staleness and explicit decisions; schema 25
   adds deterministic cliché/repetition signals and the **Check prose and style** template;
   schema 26 adds creative templates with dimension, alternatives, and uncertainty; schema 27
   adds offline research notes and sources with provenance in the **Research** tab. Do Phase 6.4
   external providers only after a recorded human license/privacy review, provider setup UX, and
   a separate consent-gated plan under ADR 0007.

   **Recommended next milestone:** a Publication Studio export slice (PDF/EPUB with explicit
   layout/font/preflight constraints), paired with a small workflow/navigation polish slice.

2. **Publication export slice.** Add PDF/EPUB generation with explicit layout/font/preflight
   constraints after the intelligence boundary is stable, or in parallel if a publication-focused
   milestone is chosen.
3. **Workflow polish.** Add project-wide replace, batch review for signals/canon, and contextual
   help or tab grouping only where measured friction justifies it. Keep the eleven-tab Project
   desk with its native view picker unless usability testing shows a reason to restructure.
4. **Platform verification.** Add native Windows smoke/performance CI on a dedicated runner and
   keep the browser gates green.

Keep Phase 5.5 retrieved image providers deferred until license review and a consent-gated
provider contract under ADR 0007. Freeform graph/board layout, causal models, and plotline
authoring remain deferred behind their own ADRs.

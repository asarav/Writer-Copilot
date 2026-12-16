# Product Assessment

- **Date:** 2026-12-16
- **Scope:** State after the product-gap slices, author browser audit, Phase 6.1 deterministic
  editorial brief, and Phase 6.2 scoped context preview
- **Status:** Advisory; not a commitment to a sequence without a plan and ADR

## Strengths

- **Offline writing core:** projects are local folders, the manuscript uses append-only revision
  files, recovery drafts survive interruption, and editing, search, import/export, archive
  portability, deterministic checks, and the editorial brief work without AI or a network.
- **Portability and data safety:** `.wcparchive` export/inspect/import covers SQLite state,
  revisions, imports, and assets with SHA-256 checks, staged migration backup, no overwrite, and
  missing-file reconciliation. DOCX export is deterministic from committed reading order.
- **Provenance and evidence:** entities, relationships, profiles, scenes, events, knowledge,
  reveals, transitions, meaning records, visual assets, map placements, signals, and review
  items share stable IDs, audit history, and revision-anchored evidence with explicit staleness.
- **Review discipline:** derived records, continuity findings, and editorial signals keep author
  decisions, terminal states are explicit, batch review reports per-item outcomes, and nothing is
  accepted or rewritten automatically.
- **Author-facing clarity:** the Review tab is split into **Review queue**, **Editorial signals**,
  **Canon overview**, and **Context preview**; the Overview **Editorial brief** summarizes
  committed chapter metrics and open work with next-step actions and **Open chapter**; the
  context preview shows the exact scope, provenance, exclusions, budget, and digest before any
  provider exists; Start here and Terms explain core vocabulary; desktop pickers and validation
  reduce dead ends.
- **Accessible editorial UI:** keyboard-first navigation, visible focus, accessible table
  fallbacks, reduced-motion support, dialog sizing, and axe coverage at three desktop sizes are
  consistent across the app.
- **Test and documentation discipline:** Rust, mock parity, RTL, Playwright, and axe coverage are
  paired with ADRs, component specifications, planning records, traceability, and a worklog.

## Remaining gaps

1. **Intelligence depth.** The product is still deterministic only. The editorial brief answers
   "what is the state of the manuscript?" and the scoped context preview shows exactly which
   committed passages and records could be shared, but there is no local model runtime,
   citation-backed advisory note, contextual cliché/trope guidance, or creative exploration.
   The name "Copilot" still overpromises relative to the current capability set. ADR 0007 fixes
   the provider and consent boundary, but no provider or consent UI exists.
2. **Publication Studio.** PDF and EPUB export, TOC/glossary/summary/synopsis/blurb generation,
   front/back matter, cover composition, and print preflight remain unimplemented. Export is
   Markdown, TXT, DOCX, and `.wcparchive`.
3. **Navigation and learning curve.** The Project desk still has ten tabs and dense domain terms
   (canon, rights, frame, evidence, continuity). Go to, Start here, Terms, and the brief help,
   but there is no guided setup, contextual help per surface, or tab grouping. The brief is a
   dashboard, not a replacement for learning the record model.
4. **Editing and workflow throughput.** There is no project-wide replace, drag-and-drop tree
   reordering, multi-document import, asset deletion/replacement, or batch review for editorial
   signals and canon records. The Go-to palette lists chapters and views but not actions such as
   new chapter or split chapter. Freeform board layout and stored graph layouts remain deferred.
5. **Platform and verification.** Native Windows smoke and performance CI still need a dedicated
   runner; the current user-flow gate runs Playwright against the browser preview. macOS/Linux
   runtime support is build-only.
6. **Advanced creative/world features.** Character arcs, automatic state transitions, rule
   simulations, causal/plotline authoring, semantic search, and marketing/series features remain
   later phases.

## Recommended next order

1. **Phase 6.3 opt-in local model runtime and cited advisory notes.** Add a replaceable local
   runtime, cancellable requests, provenance tables, and revision-anchored suggestions that never
   edit manuscript or canon automatically. Build on the delivered Phase 6.2 preview contract;
   external providers stay optional and consent-gated. See
   [`phase-6-rest-plan.md`](phase-6-rest-plan.md).
2. **Publication export slice.** Add PDF/EPUB generation with explicit layout/font/preflight
   constraints after the intelligence boundary is stable, or in parallel if a publication-focused
   milestone is chosen.
3. **Workflow polish.** Add project-wide replace, Go-to actions for new/split chapter, batch
   review for signals/canon, and clearer tab grouping or contextual help. Keep the ten-tab
   Project desk unless a measured usability problem justifies restructuring.
4. **Platform verification.** Add native Windows smoke/performance CI on a dedicated runner and
   keep the browser gates green.

Keep Phase 5.5 retrieved image providers deferred until license review and a consent-gated
provider contract under ADR 0007. Freeform graph/board layout, causal models, and plotline
authoring remain deferred behind their own ADRs.

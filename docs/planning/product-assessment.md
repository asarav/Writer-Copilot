# Product Assessment

- **Date:** 2026-12-16
- **Scope:** State after Phase 5.4 structured-data location maps and the author UX cleanup
- **Status:** Advisory; not a commitment to a sequence without a plan and ADR

## Strengths

- **Offline writing core:** projects are local folders, the manuscript uses append-only revision
  files, recovery drafts survive interruption, and core editing works without AI or a network.
- **Provenance and evidence:** entities, relationships, profiles, scenes, events, knowledge,
  reveals, transitions, meaning records, visual assets, and map placements share stable IDs,
  audit history, and revision-anchored evidence with explicit staleness.
- **Review discipline:** derived records and continuity findings keep author review decisions,
  terminal states are explicit, and nothing is accepted or rewritten automatically.
- **Accessible editorial UI:** keyboard-first navigation, visible focus, accessible table
  fallbacks, reduced-motion support, dialog sizing, and axe coverage at three desktop sizes are
  consistent across the app.
- **Test and documentation discipline:** Rust, mock parity, RTL, Playwright, and axe coverage are
  paired with ADRs, component specifications, planning records, traceability, and a worklog.

## Main gaps

1. **Data safety and portability.** There is no full project archive export/import that includes
   documents, revisions, assets, boards, and map placements with integrity checks and missing-file
   reconciliation. DOCX/PDF/EPUB output is not implemented; export is limited to Markdown and TXT.
   Visual asset deletion and replacement are also absent.
2. **Intelligence.** The product is deterministic only. Scans and reviews are manual, there are no
   summaries or editorial feedback, and the name “Copilot” overpromises relative to the current
   capability set.
3. **Navigation and learning curve.** The Project desk has ten tabs and dense domain terms
   (canon, rights, frame, evidence). The Go-to palette helps keyboard navigation, but there is no
   global cross-tab record search and no onboarding or guided setup.
4. **Review throughput.** The shared review queue and continuity findings are reviewed one record
   at a time. There are no batch confirm/reject actions or reviewer triage views.
5. **Lifecycle gaps.** Project rename, duplicate, archive, and relocation are not implemented;
   chapter splitting, freeform board layout, and native Windows smoke/performance CI remain
   deferred.

## Recommended order after Phase 5.4

1. **Full project archive export/import with asset reconciliation.** Protect the author's local
   work before adding more surface area. Include SQLite state, manuscript revisions, imports,
   visual assets, boards, and location map placements, with checksums, explicit missing-file
   reporting, and a non-destructive import path.
2. **Phase 6 consent-gated editorial intelligence.** Add deterministic-first summaries and
   editorial feedback with passage citations, explicit author actions, no silent rewrites, and a
   consent boundary for any model provider. Keep the offline core untouched.
3. **Review throughput, cross-tab search, and lifecycle.** Batch review with clear partial-failure
   reporting, a ranked cross-tab record index separate from manuscript search, and project
   lifecycle operations once archive/import is stable.

Keep Phase 5.5 retrieved image providers deferred until license review, ADR 0007, and a
consent-gated provider contract exist. Freeform graph/board layout, causal models, and plotline
authoring remain deferred behind their own ADRs.

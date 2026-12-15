# Deferred Work Register

This register holds work that is deliberately out of the current milestone. Each entry names
the reason, the affected requirement, the trigger that should bring it back, and its current
status. Chat decisions and worklog notes are not enough; add the item here.

Status values: `deferred`, `planned`, `in progress`, `implemented`, `rejected`.

| Item                                                                                                       | Why deferred                                                                                                                                                                                                                                                                                                                           | Requirement                                | Trigger or prerequisite                                                                 | Status   |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------- | -------- |
| Project rename, duplicate, archive, relocation                                                             | Project lifecycle currently covers create, open, close, and recent projects. Moving a project safely needs a staged relocation and recovery design.                                                                                                                                                                                    | WS-001, project lifecycle spec             | After project archive and import/export stabilize                                       | deferred |
| Scene-level tree operations, drag-and-drop, multi-level nesting                                            | The tree supports books, chapters, and one level of scenes. Reordering and archival are keyboard-accessible but not pointer-driven.                                                                                                                                                                                                    | WS-001                                     | After scene workflow work in the writing studio                                         | deferred |
| PDF export                                                                                                 | Requires layout, fonts, pagination, and preflight. It belongs with publication production, not plain manuscript export.                                                                                                                                                                                                                | WS-007, PB-003, PB-004                     | Publication Studio phase                                                                | deferred |
| DOCX export                                                                                                | DOCX import is implemented. Writing DOCX needs a separate writer and fidelity tests; Markdown and TXT export cover the current portability need.                                                                                                                                                                                       | WS-007                                     | After the import/export stack is stable and round-trip tests cover DOCX output          | deferred |
| EPUB production and preflight                                                                              | Publication-specific structure, validation, and metadata.                                                                                                                                                                                                                                                                              | PB-004                                     | Publication Studio phase                                                                | deferred |
| Native Windows smoke test with WebdriverIO/tauri-driver                                                    | The M3 gate runs Playwright against the browser preview. A native runner needs a dedicated Windows automation setup and stable tauri-driver configuration.                                                                                                                                                                             | Definition of done, platform support       | Before claiming native end-to-end coverage                                              | deferred |
| Revision branching and automatic revision retention policy                                                 | Revisions are append-only and never pruned. Retention needs a policy that cannot destroy provenance.                                                                                                                                                                                                                                   | WS-004                                     | After usage data or explicit retention design                                           | deferred |
| macOS and Linux runtime support                                                                            | CI builds macOS and runs Linux checks, but daily runtime testing is Windows-only.                                                                                                                                                                                                                                                      | Platform support                           | Before a cross-platform release                                                         | deferred |
| Mobile layouts, mobile runtime support, and touch/phone-specific UI                                        | Writer Copilot targets desktop power-user writers. Phone-width layouts, touch-first UI, and mobile runtimes are not requirements and are not treated as defects. Small desktop-window checks remain required.                                                                                                                          | Platform support                           | None; desktop-only product                                                              | rejected |
| Multi-window and multi-project workspace                                                                   | One project per window is an accepted v0.1 constraint; a project lock enforces it.                                                                                                                                                                                                                                                     | M0/M1 boundaries                           | After the single-project workflow is stable                                             | deferred |
| Browser mock durability and project locks                                                                  | The mock uses localStorage as a design and test aid. It does not enforce locks or durable recovery.                                                                                                                                                                                                                                    | Development tooling                        | Not planned for production use                                                          | deferred |
| Narrative intelligence, extraction, AI, worldbuilding, visualization, publication, marketing, gamification | These are later roadmap phases and must not ride on the writing core.                                                                                                                                                                                                                                                                  | NI, SM, CH, WW, TP, VZ, CI, PS, PB, MS, GM | Phases 2–9 in the roadmap                                                               | deferred |
| Performance CI gate                                                                                        | The 130k-word baseline is manual and recorded in the worklog. CI has no dedicated performance runner or regression threshold yet.                                                                                                                                                                                                      | WS-008                                     | When a stable CI runner and threshold exist                                             | deferred |
| Native large-file import responsiveness test                                                               | Import and export run through `spawn_blocking`, but the browser preview does not exercise native DOCX conversion or typing during a real large import. A native runner is needed to prove input stays responsive.                                                                                                                      | WS-005                                     | With the native smoke-test runner                                                       | deferred |
| Chapter splitting and multi-document import                                                                | One imported file becomes one chapter. Splitting by heading needs a mapping preview and conflict rules.                                                                                                                                                                                                                                | WS-005                                     | After import preview design extends to a document tree                                  | deferred |
| Full project archive export                                                                                | Manuscript export covers reading content. A project archive must include the database, documents, assets, and integrity checksums.                                                                                                                                                                                                     | WS-007, project lifecycle spec             | After asset storage lands                                                               | deferred |
| Batch review actions                                                                                       | The shared review queue reviews one record at a time. Batch confirm or reject needs per-type confirmation rules, a clear partial-failure result, and one audit shape that does not hide which records changed.                                                                                                                         | NI-008                                     | After the single-record queue is stable and its audit vocabulary is reviewed            | deferred |
| Character arcs                                                                                             | Phase 4.1 separates enduring profiles from time-varying states and Phase 4.2 adds author-entered knowledge and reader reveals; arcs need their own model, review rules, and schema.                                                                                                                                                    | CH-001, CH-003                             | After the Phase 4.3 world transitions slice when character development arcs are planned | deferred |
| Automatic state transitions, rule-driven consequences, and continuity rules over character states          | Phase 4.3 stores author-entered world state transitions and event consequences with explicit review, and Phase 4.4 adds author-entered scoped rules, exceptions, interpretations, and social responses with advisory rule notes. Automatic cascading, rule evaluation, character-state transitions, and simulations remain later work. | WW-001, WW-002, CH-003, PR-006             | When simulation or automatic evaluation is planned                                      | deferred |
| Browser mock backend module extraction                                                                     | Feature logic lives in mock modules, and Phases 4.2 and 4.3 moved character knowledge/reveals and world transitions into `knowledge.ts` and `world-transitions.ts`, but the command router remains in one large `mock-backend.ts`. Splitting the rest is refactoring only.                                                             | Development tooling                        | Not blocking features                                                                   | deferred |

## Next milestone

Phase 2.1 is implemented and committed as `c907fef`. Phases 2.2–2.6 relationships, narrative
structure, scenes, events, static world records, and project style foundations are implemented in
this build. Phase 2 is complete. Phase 3.1 is delivered in
[`phase-3.1-plan.md`](phase-3.1-plan.md): deterministic name and alias mentions, a review queue,
ADR 0019, and schema 0009. Phase 3.2 is delivered in
[`phase-3.2-plan.md`](phase-3.2-plan.md): deterministic scene and event proposals, ADR 0020, and
schema 0010. Phase 3.3 is delivered in
[`phase-3.3-plan.md`](phase-3.3-plan.md): deterministic dialogue attribution, ADR 0021, and schema 0011. Phase 3.4 is delivered in [`phase-3.4-plan.md`](phase-3.4-plan.md): source-grounded lexical
search with revision scopes, linked-record filters, exact source jump, read-only historical
viewer, ADR 0022, and schema 0012. Phase 3.5 is delivered in
[`phase-3.5-plan.md`](phase-3.5-plan.md): a shared read-model review queue over mentions,
proposals, and dialogue, ADR 0023, with no schema change. Phase 3.6 is delivered in
[`phase-3.6-plan.md`](phase-3.6-plan.md): deterministic continuity analysis with schema 13,
ADR 0024, three IPC commands, the **Continuity** tab, review survival, and stale sources. Phase 3
is complete. The closed Phase 3 outline is in [`phase-3-rest-plan.md`](phase-3-rest-plan.md); the
closed Phase 2 record is in [`phase-2-rest-plan.md`](phase-2-rest-plan.md). Phase 4.1 is delivered
in [`phase-4.1-plan.md`](phase-4.1-plan.md): author-entered character profiles and time-varying
states with ADR 0025 and schema 14. Phase 4.2 is delivered in
[`phase-4.2-plan.md`](phase-4.2-plan.md): author-entered character knowledge, deterministic
conflict warnings, and reader reveal anchors with ADR 0026 and schema 15. Phase 4.3 is delivered
in [`phase-4.3-plan.md`](phase-4.3-plan.md): author-entered world state transitions and event
consequences with ADR 0027 and schema 16. Phase 4.4 is delivered in [`phase-4.4-plan.md`](phase-4.4-plan.md):
author-entered scoped world rules, exceptions, interpretations, faction and social responses,
and read-only advisory rule notes with ADR 0028 and schema 17. Phase 4 is in progress; the
remaining slices follow [`phase-4-rest-plan.md`](phase-4-rest-plan.md).

Phase 2.6 delivered one local project style profile with ADR 0018 and schema 0008. It does not
analyze prose. Phase 3.1 delivers mention discovery. Phase 3.2 delivers deterministic scene and
event proposals. Phase 3.3 delivers deterministic dialogue attribution only. Phase 3.4 delivers
literal source-grounded search only; semantic search, embeddings, saved searches, and search over
notes or assets remain later work. Phase 3.5 delivers a read-model review queue only; batch
review actions remain deferred. Phase 3.6 delivers deterministic continuity findings over
confirmed records only; semantic inference, automatic correction, cross-frame or cross-timeline
comparisons, and cross-book continuity remain later work. Phase 4.1 delivers character profiles and states only. Phase 4.2 delivers author-entered character
knowledge and reader reveals only; character arcs, silent inference, automatic knowledge
propagation, semantic claim matching, spoiler scoring, speech generation, automatic state
transitions, world consequences, and continuity over character states remain later work. Model-assisted extraction, pronoun resolution, voice generation, new entity
creation from text, and automatic merge and split remain later work.

Phases 2.4–2.6 deliberately leave these out:

- model-based extraction, AI, automatic entity resolution, merge, and split;
- semantic claim matching, spoiler scoring, and automatic knowledge propagation;
- graph, map, and timeline visualization;
- dynamic world state, event consequences, politics, economy, or social simulation;
- automatic ordering or re-anchoring;
- restore for archived entities, relationships, frames, timelines, scenes, events, or world
  profiles;
- character-range selection in the scene anchor UI;
- foreign keys from existing facts and relationships to frame and timeline records.

Mobile layouts, mobile runtime support, and touch-first or phone-specific UI are rejected, not
deferred. Writer Copilot is a desktop-only product for power-user writers.

## Resolved entries

- Entity drawer split: resolved in Stage 1 cleanup by extracting `entity-model.ts`, `entity-records.tsx`, `entity-dialogs.tsx`, and the orchestrator in `entities-drawer.tsx` without behavior changes.
- Character mock handler extraction: resolved in Phase 4.2 by moving Phase 4.1 character profile and
  state handlers into `apps/desktop/src/lib/mock/characters.ts` with behavior-preserving tests.
- Vite production bundle warning: resolved in M3 by lazy-loading the editor pane and history
  drawer, and kept clear in Phase 3.3 by loading the browser mock backend dynamically. The
  production build no longer emits a >500 kB chunk warning.

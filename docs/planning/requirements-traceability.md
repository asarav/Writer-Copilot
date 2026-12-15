# Requirements Traceability

This document provides stable identifiers for major requirements. Module specifications expand these requirements. Add IDs for new requirements rather than silently inserting incompatible behavior.

## Product principles

- PR-001: Manuscript remains authoritative.
- PR-002: AI never silently modifies manuscript or canon.
- PR-003: Core writing and project access work offline.
- PR-004: External content transfer requires explicit authorization.
- PR-005: Derived claims preserve provenance.
- PR-006: Ambiguity and uncertainty are representable.
- PR-007: Data and assets are exportable in documented formats.
- PR-008: AI/model/provider choices are replaceable.
- PR-009: Subjective quality is not represented as objective universal scoring.

## Writing Studio

- WS-001: Project and book hierarchy.
- WS-002: Structured manuscript editor.
- WS-003: Autosave and crash recovery.
- WS-004: Revision history and comparison.
- WS-005: DOCX/TXT/Markdown import with source preservation.
- WS-006: Offline lexical search.
- WS-007: Export and project portability.
- WS-008: Large-manuscript responsiveness.

## Narrative Intelligence

- NI-001: Stable entity identity and aliases.
- NI-002: Evidence-backed facts.
- NI-003: Source references tied to revisions.
- NI-004: Events, scenes, and relationships.
- NI-005: Narrative frames and epistemic status.
- NI-006: Character knowledge and reader reveal boundaries.
- NI-007: Rebuildable derived indexes.
- NI-008: Review and correction workflow.

## Story Meaning and Character

- SM-001: Author intent distinct from model interpretation.
- SM-002: Theme and message evolution.
- SM-003: Emotional architecture and tone.
- CH-001: Enduring personality distinct from temporary state.
- CH-002: Behavior and speech profiles with evidence.
- CH-003: Time-varying relationships and character development.

## World and plot

- WW-001: Dynamic world state.
- WW-002: Social and institutional response to events.
- TP-001: Separate story chronology, reveal order, and manuscript order.
- TP-002: Multiple timelines and branches.
- TP-003: Nested narrative frames.
- TP-004: Causality distinct from chronology.
- TP-005: Plotlines independent of chapter structure.

## Visualization

- VZ-001: Common asset model and provenance.
- VZ-002: Visual canon requires author approval.
- VZ-003: Native diagrams derive from structured data.
- VZ-004: Retrieved image rights and attribution retained.
- VZ-005: External generation requires consent.

## Creative and prose intelligence

- CI-001: Multi-dimensional originality and creativity analysis.
- CI-002: Familiar tropes are not automatically defects.
- CI-003: Creative suggestions use story context.
- PS-001: Editable project style profile.
- PS-002: Separate author, narrator, POV, and character voice.
- PS-003: Cliché detection is contextual.
- PS-004: Measurable signals are distinguished from subjective judgment.
- PS-005: Feedback cites passages and never silently rewrites.

## Publication and lifecycle

- PB-001: Generate editable TOC, glossary, summaries, synopsis, pitch, and blurb.
- PB-002: Cover and illustration asset workflows.
- PB-003: Layout and export profiles.
- PB-004: EPUB and print preflight.
- MS-001: Marketing capabilities are deferred and evidence-grounded.
- MS-002: Series bible and sequel planning are deferred.
- GM-001: Gamification is optional and does not reward word count alone.

## Verification

Each requirement links to:

- owning specification
- implementation issue or task
- test or manual verification procedure
- status (proposed, accepted, in progress, implemented, verified, deferred, rejected)
- decision record where applicable

## Implementation status (2026-12-15, Phase 4.4)

Status reflects the current build. Verification names point to repository tests or the worklog.
Deferred items are explained in [`deferred-work.md`](deferred-work.md). Phase 2 is complete; the
Phase 2 slices are recorded in [`phase-2-rest-plan.md`](phase-2-rest-plan.md). Phases 3.1–3.6 are
delivered; Phase 3 is complete. The closed Phase 3 outline is in
[`phase-3-rest-plan.md`](phase-3-rest-plan.md). Phase 4.1 is delivered in
[`phase-4.1-plan.md`](phase-4.1-plan.md): author-entered character profiles and time-varying
states, ADR 0025, and schema 14. Phase 4.2 is delivered in
[`phase-4.2-plan.md`](phase-4.2-plan.md): author-entered character knowledge, conflict warnings,
and reader reveal boundaries with ADR 0026 and schema 15. Phase 4.3 is delivered in
[`phase-4.3-plan.md`](phase-4.3-plan.md): author-entered world state transitions and event
consequences with ADR 0027 and schema 16. Phase 4.4 is delivered in
[`phase-4.4-plan.md`](phase-4.4-plan.md): author-entered scoped world rules, exceptions,
interpretations, faction and social responses, and read-only advisory rule notes with ADR 0028
and schema 17. The remaining Phase 4 slices are outlined in
[`phase-4-rest-plan.md`](phase-4-rest-plan.md).

| Requirement                            | Status      | Verification or note                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PR-001 Manuscript authoritative        | implemented | `crates/writer-core/src/application/manuscript_service.rs`; revision files are immutable                                                                                                                                                                                                                                                                                                                                                                                                                          |
| PR-002 AI never silently edits         | verified    | No AI or mutation path exists in M0–M3                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| PR-003 Core works offline              | verified    | No network dependency; browser mock and Rust tests                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| PR-004 External transfer consent       | verified    | No external transfer code; ADR 0004 and ADR 0010                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| PR-005 Provenance for derived claims   | implemented | Revision IDs and hashes; author claims carry revision, block, excerpt, and hash anchors                                                                                                                                                                                                                                                                                                                                                                                                                           |
| PR-006 Uncertainty is representable    | implemented | Certainty, basis, review, possible exceptions, and advisory rule notes across Phase 4.3–4.4 (ADR 0027, ADR 0028, schema 17)                                                                                                                                                                                                                                                                                                                                                                                       |
| PR-007 Exportable data                 | implemented | Markdown/TXT export; project archive and DOCX/PDF deferred                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| PR-008 Replaceable providers           | deferred    | No model provider exists yet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| PR-009 No false objective scoring      | deferred    | No scoring feature exists yet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| WS-001 Project and book hierarchy      | implemented | `document_tree.rs`; archival and ordering; project rename/duplicate/relocation deferred                                                                                                                                                                                                                                                                                                                                                                                                                           |
| WS-002 Structured editor               | implemented | `editor-pane.tsx`, Tiptap/ProseMirror; find/replace added                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| WS-003 Autosave and recovery           | verified    | Rust draft tests; `persists a recovery draft across a reload`                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| WS-004 Revision history and comparison | implemented | Rust revision/snapshot tests; `opens the demo project…shows history`                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| WS-005 Import with source preservation | implemented | `import_export.rs`, `document_formats.rs`, `docx.rs`; TXT/MD/DOCX; splitting deferred                                                                                                                                                                                                                                                                                                                                                                                                                             |
| WS-006 Offline lexical search          | implemented | `domain/search.rs`, `application/search.rs`; literal terms, phrase, whole word, match case; current/historical/all scopes; linked filters; grouped stable order; 130k query median 66.3 ms, worst 72.0 ms, rebuild 120.3 ms; `search.spec.ts`                                                                                                                                                                                                                                                                     |
| WS-007 Export and portability          | implemented | Markdown/TXT export; DOCX/PDF/project archive deferred                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| WS-008 Large-manuscript responsiveness | verified    | 130k: typing 1.6/1.6/1.4 ms, in-flight autosave 1.2 ms, switch 175 ms, heap 51 MB; grounded search query median 66.3 ms, worst 72.0 ms, rebuild 120.3 ms; see WORKLOG                                                                                                                                                                                                                                                                                                                                             |
| NI-001 Stable entity identity/aliases  | implemented | `narrative.rs`, migration 0003; duplicate names and shared aliases stay separate. Schemas 0009, 0010, and 0011 store exact name and alias candidates without auto-merge                                                                                                                                                                                                                                                                                                                                           |
| NI-002 Evidence-backed facts           | implemented | Facts, review states, `fact_evidence`; Rust tests and `entities.spec.ts`. Phase 3.6 adds confirmed fact-value findings with normalized predicates, values, frame, and timeline, ISO overlap classification, reviewed survival, and both-side passages                                                                                                                                                                                                                                                             |
| NI-003 Source references by revision   | implemented | Revision, node index, excerpt, SHA-256; stale checks never re-anchor silently. Mention, proposal, dialogue, and search anchors store raw-block Unicode scalar ranges and exact source jumps; stale search groups and historical results stay explicit. Continuity passages recompute staleness on read, warn, and disable jumps; every supplied revision ID is checked before a jump                                                                                                                              |
| NI-004 Events, scenes, relationships   | implemented | Relationships in schema 4; scenes and events in schema 6 with links, review, archive, and evidence. Schema 10 adds scene/event proposals; schema 11 adds dialogue attribution with speaker/addressee review                                                                                                                                                                                                                                                                                                       |
| NI-005 Narrative frames                | implemented | Nested frames, default objective frame, timelines and branches, archive rules, and audit in Phase 2.3. Continuity findings compare facts, scenes, and events within the same frame and timeline and label both sides                                                                                                                                                                                                                                                                                              |
| NI-006 Character knowledge/reveals     | implemented | Phase 4.2 adds author-entered knowledge records with stance, accuracy, frame, timeline, event, time, validity, review, archive, shared evidence, deterministic conflicts, and reader reveals anchored to committed blocks with fail-closed staleness and exact normalized-claim matching; ADR 0026, schema 15, Rust, mock, RTL, Playwright, and axe coverage                                                                                                                                                      |
| NI-007 Rebuildable derived indexes     | implemented | `rebuild_search_index` rebuilds `search_blocks` and `search_indexed_revisions` for all committed revisions; tests cover deleted/damaged index recovery and empty revisions. Mention, proposal, and dialogue scans are rebuildable and preserve review decisions                                                                                                                                                                                                                                                   |
| NI-008 Review and correction workflow  | implemented | Confirm/reject/defer/supersede; superseded is terminal; edits reset review; audit events. Mentions, proposals, and dialogue add explicit confirm, correction or edit-before-save, and terminal reject. The shared review queue reuses those dialogs and commands with shared status words and independent counts. Continuity findings support terminal confirm or dismiss with notes; confirmed and dismissed findings survive rescans, and stale findings stay visible                                           |
| SM-001, SM-002, SM-003                 | deferred    | Story meaning phase 4                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| CH-001, CH-002                         | implemented | Phase 4.1 adds one author-entered enduring profile per active character with behavior and speech fields, time-varying states with evidence, ADR 0025, and schema 14; Phase 4.2 adds authored character knowledge with stance, accuracy, conflicts, and reader reveal matching; Rust, mock, RTL, Playwright, and axe coverage. Character arcs and speech generation remain later slices                                                                                                                            |
| CH-003 Time-varying relationships      | implemented | Relationships, validity windows, frames, review, and evidence in Phase 2.2; Phase 4.1 adds time-varying character states with valid-time labels and archive; arcs and development later                                                                                                                                                                                                                                                                                                                           |
| WW-001, WW-002                         | implemented | Phase 2.5 delivers static location/organization profiles, same-kind hierarchy, seat locations, and evidence. Phase 4.3 adds author-entered world state transitions and event consequences with explicit review, basis, certainty, evidence, deterministic history order, ADR 0027, and schema 16. Phase 4.4 adds author-entered scoped rules, exceptions, interpretations, faction/social responses, and advisory rule notes with ADR 0028 and schema 17; simulations and automatic canon changes remain deferred |
| TP-001, TP-002, TP-003                 | implemented | Frame/timeline trees in 2.3; scenes and events store independent order axes in 2.4                                                                                                                                                                                                                                                                                                                                                                                                                                |
| TP-004, TP-005                         | deferred    | Causality and independent plotlines remain later temporal/plot work                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| VZ-001…VZ-005                          | deferred    | Visualization phase 5                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| CI-001, CI-002, CI-003                 | deferred    | Creative intelligence phase 6                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| PS-001, PS-002                         | in progress | PS-001 delivered: one editable project style profile in Phase 2.6. PS-002 stores POV and voice notes; narrator and character voice layers remain later work                                                                                                                                                                                                                                                                                                                                                       |
| PS-003…PS-005                          | deferred    | Prose and style phase 6                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| PB-001, PB-002, PB-003                 | deferred    | Publication phase 8                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| PB-004 EPUB and print preflight        | deferred    | Publication phase 8                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| MS-001, MS-002                         | deferred    | Marketing and series phase 9                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| GM-001                                 | deferred    | Optional gamification phase 9                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

### Verification references

- Rust domain and persistence: `cargo test --workspace` (386 passed, 1 ignored 130k search baseline).
- Client logic and mock: `pnpm test:web` (116 tests).
- User flows and accessibility: `pnpm test:e2e` (65 pass, 1 opt-in perf skip); `pnpm test:a11y` (21 checks).
- Contract bindings: `pnpm contracts:check` (180 types current).
- Production build: main chunk 445.61 kB, editor chunk 424.66 kB, browser mock chunk 140.01 kB,
  entities drawer chunk 89.15 kB, no Vite >500 kB warning.
- Performance method: `apps/desktop/e2e/perf.spec.ts`; aggregate with `pnpm perf:aggregate`.
- Current commands, results, and limitations: `WORKLOG.md`.
- Repository CI: the latest pushed `main` commit and its five required jobs, including the
  browser job, are recorded in `WORKLOG.md`. `Nightly UI` remains separate from the five required
  jobs.

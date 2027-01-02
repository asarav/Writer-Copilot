# Architecture Decision Records

Use ADRs for decisions that materially affect data compatibility, privacy, performance, module
boundaries, or future capability.

Each ADR includes title and date, status, context, decision, alternatives, consequences,
requirements affected, and migration implications.

## Accepted

| ADR                                                       | Decision                                                                  | Status   |
| --------------------------------------------------------- | ------------------------------------------------------------------------- | -------- |
| [0001](0001-tauri-rust-react.md)                          | Tauri 2, Rust core, React UI                                              | accepted |
| [0002](0002-sqlite-structured-store.md)                   | SQLite for structured project state                                       | accepted |
| [0003](0003-manuscript-revision-files.md)                 | Structured manuscript and immutable revision files                        | accepted |
| [0004](0004-local-first-privacy.md)                       | Local-first privacy and external-transfer consent                         | accepted |
| [0005](0005-stable-ids-provenance.md)                     | Stable IDs, provenance, rebuildable derived data                          | accepted |
| [0007](0007-ai-and-provider-boundary.md)                  | AI model and provider boundary: consent, citations, no provider yet       | accepted |
| [0009](0009-modular-monolith.md)                          | Modular monolith with command boundaries                                  | accepted |
| [0010](0010-import-export-conversion.md)                  | Local import/export conversion and preservation                           | accepted |
| [0011](0011-ipc-contract-strategy.md)                     | IPC contract strategy: ts-rs plus a typed bridge                          | accepted |
| [0012](0012-document-archival-and-ordering.md)            | Document archival and sibling ordering                                    | accepted |
| [0013](0013-narrative-entity-and-evidence.md)             | Narrative entity identity and evidence anchors                            | accepted |
| [0014](0014-author-entered-relationships.md)              | Author-entered entity relationships                                       | accepted |
| [0015](0015-narrative-frames-and-time.md)                 | Narrative frames, timelines, and order contract                           | accepted |
| [0016](0016-scenes-and-events.md)                         | Author-entered scenes, events, links, and evidence                        | accepted |
| [0017](0017-world-records.md)                             | Static world profiles for locations and organizations                     | accepted |
| [0018](0018-project-style-profile.md)                     | Local project style profile foundations                                   | accepted |
| [0019](0019-entity-mentions.md)                           | Deterministic entity mentions and review queue                            | accepted |
| [0020](0020-scene-and-event-extraction.md)                | Deterministic scene and event extraction proposals                        | accepted |
| [0021](0021-dialogue-attribution.md)                      | Deterministic dialogue attribution and review                             | accepted |
| [0022](0022-source-grounded-search.md)                    | Source-grounded lexical search and revision scopes                        | accepted |
| [0023](0023-shared-review-queue.md)                       | Shared read-model review queue                                            | accepted |
| [0024](0024-continuity-analysis.md)                       | Deterministic continuity analysis                                         | accepted |
| [0025](0025-character-profiles-and-states.md)             | Character profiles and time-varying states                                | accepted |
| [0026](0026-character-knowledge-and-reveal-boundaries.md) | Character knowledge and reader reveal boundaries                          | accepted |
| [0027](0027-world-state-transitions-and-consequences.md)  | Author-entered world state transitions and consequences                   | accepted |
| [0028](0028-world-rules-and-social-responses.md)          | Scoped world rules, exceptions, factions, and social responses            | accepted |
| [0029](0029-meaning-and-canon.md)                         | Author-entered meaning records and read-only canon review                 | accepted |
| [0030](0030-visual-assets-and-publication-rights.md)      | Local visual asset library and separate publication rights                | accepted |
| [0031](0031-derived-story-graph-and-timeline.md)          | Derived read-only story graph and timeline; no stored layout              | accepted |
| [0032](0032-visual-boards.md)                             | Author-curated visual canon boards and mood boards                        | accepted |
| [0033](0033-location-maps.md)                             | Structured-data location maps with author region overrides                | accepted |
| [0034](0034-project-archive-export-import.md)             | Project archive export, import, and reconciliation                        | accepted |
| [0035](0035-deterministic-editorial-signals.md)           | Deterministic editorial signals and provider boundary                     | accepted |
| [0036](0036-batch-review-actions.md)                      | Batch review actions with per-item outcomes                               | accepted |
| [0037](0037-project-lifecycle-and-chapter-split.md)       | Project lifecycle operations and chapter split                            | accepted |
| [0038](0038-deterministic-editorial-brief.md)             | Deterministic editorial brief and read-only context read model            | accepted |
| [0039](0039-scoped-context-preview.md)                    | Scoped deterministic context preview; no provider enabled                 | accepted |
| [0040](0040-local-assistant-runtime.md)                   | Opt-in local model runtime; loopback only; external providers off         | accepted |
| [0041](0041-revision-aware-advisory-notes.md)             | Cited advisory notes with schema 24 anchors and fail-closed staleness     | accepted |
| [0042](0042-contextual-prose-style-checks.md)             | Contextual prose/style checks and cliché guidance                         | accepted |
| [0043](0043-context-grounded-creative-analysis.md)        | Context-grounded creative analysis with schema 26 creative fields         | accepted |
| [0044](0044-provenance-backed-research-workspace.md)      | Offline provenance-backed research workspace with schema 27               | accepted |
| [0045](0045-publication-export-and-preflight.md)          | Publication profile, preflight, deterministic PDF/EPUB export (schema 28) | accepted |
| [0046](0046-game-story-interchange.md)                    | Game-script interchange transport only; no Ink storage; no provider       | accepted |
| [0047](0047-publication-matter-and-contents.md)           | Publication book matter and generated contents (schema 29)                | accepted |

## Still open

No original backlog ADR remains open. ADR 0007 now fixes the model/provider capability and
consent boundary; it does not enable or implement any provider. Any provider work still requires
an explicit implementation plan, consent interface, and any required schema migration.

The visual asset metadata and project-directory storage topic (previously noted as open ADR 0008) is resolved by ADR 0030. The temporal and narrative-frame topic once labelled ADR 0006 is
resolved by ADR 0015. Do not write separate ADR 0006 or ADR 0008 records.

These are not implemented yet. Write the ADR before implementing the corresponding milestone.
Do not treat a technology mentioned in the master specification as permanently decided until an
ADR is accepted.

## Process

1. Copy the shape of an accepted ADR; number it sequentially.
2. State the actual pressure and constraints, not a preference.
3. Include at least two alternatives and why they lost.
4. Record consequences, including migration and testing obligations.
5. Link the affected requirement IDs and specification.
6. Update this index. Supersede accepted ADRs rather than rewriting their decision.

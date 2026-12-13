# Architecture Decision Records

Use ADRs for decisions that materially affect data compatibility, privacy, performance, module boundaries, or future capability.

Each ADR should include:
- title and date
- status: proposed, accepted, superseded, rejected
- context
- decision
- alternatives considered
- consequences and tradeoffs
- requirements affected
- migration implications

## Initial ADRs to write before substantial implementation

1. Tauri 2 + Rust core + React UI.
2. SQLite as authoritative structured project store.
3. Structured manuscript representation and file persistence strategy.
4. Local-first privacy and external-transfer consent.
5. Stable IDs, provenance, revision references, and derived-data rebuildability.
6. Temporal/narrative-frame model for non-linear stories.
7. Model/provider capability abstraction.
8. Visual asset metadata and project-directory storage.
9. Modular monolith and command/query/event boundaries.
10. Import conversion and original-source preservation.

Do not treat a technology listed in the master specification as permanently decided until the ADR is accepted.

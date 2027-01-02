# ADR 0046: Game-Story Interchange Boundary

- **Date:** 2027-01-02
- **Status:** accepted
- **Requirements:** WS-005, WS-007, PR-002, PR-003, PR-004, PR-007, PR-008, PR-010, CH-003
- **Related:** ADR 0007, ADR 0010, ADR 0040, ADR 0045
- **Specification:** [Game-story toolchain plan](../planning/game-story-toolchain-plan.md)

## Context

Coauthor is also the internal toolchain for story-driven game projects, including Projects 1 and 3. Those projects need a schema-first narrative graph (characters, arcs, scenes, timeline events,
and world flags), deterministic plot-hole and consistency checks before AI features, optional
bring-your-own-key providers, and one-click game-script export and re-import (`.ink`, Yarn Spinner
`.yarn`, CSV, JSON, and AI-ready Markdown) so the same tool can manage branching stories.

Most of that foundation already exists: canonical narrative records in SQLite, committed
ProseMirror revision files, revision-anchored evidence, the derived story graph and timeline,
deterministic continuity checks and editorial signals, the offline Research binder, and an
opt-in loopback-only local assistant. Game-script interchange, character arcs, explicit world
flags, and external providers do not exist.

Without a recorded boundary, later work could drift into using Ink or a Markdown/JSON graph as
internal storage, flattening branches without warnings, overwriting records on re-import, or
storing provider keys in project data.

## Decision

1. **Canonical storage stays Rust-owned.** Structured narrative data lives in SQLite records and
   immutable ProseMirror revision JSON files. Ink, Yarn Spinner (`.yarn`), CSV, JSON snapshots,
   and Markdown are transport and export formats only, never internal storage. Game-story graph
   data belongs in structured records with migrations, backups, review, and evidence, not in a
   separate Markdown or JSON source of truth. Read-only JSON and Markdown snapshots are derived
   exports.
2. **Deterministic checks come before AI.** New plot-hole, timeline, arc, world-flag, and
   relationship-consistency checks must be local, deterministic, and derived from author-entered
   or confirmed records with citations and explicit uncertainty. They stay advisory and never hide
   behind a model requirement. Rules such as “a character acts after dying” need explicit
   life/death state semantics and schema before implementation; existing continuity checks do not
   cover them.
3. **Game-script interchange is local, deterministic, and lossy-aware.** Future `export_project`
   formats for `.ink`, `.yarn`, CSV, JSON story-graph snapshots, and AI-ready Markdown read only
   committed revisions and saved active records, exclude recovery drafts and secrets, write
   atomically to `exports/`, record the audit event, and report unsupported constructs as explicit
   warnings. Prose-to-script mappings start as documented linear mappings; branch or choice
   output requires an author-entered branching model. No export claims a lossless round trip it
   does not have.
4. **Re-import preserves provenance and never overwrites silently.** Script and Markdown re-import
   follows the existing WS-005 path: preview, source bytes copied under `imports/<id>/`, a new
   chapter/document, an append-only revision, converter warnings, and an audit event. Record-level
   JSON or CSV import needs a separate review and merge design with its own ADR; it never changes
   existing documents, canon, or review states automatically.
5. **Bring-your-own-key providers stay behind ADR 0007.** The opt-in loopback-only local
   assistant (an Ollama-compatible endpoint; ADR 0040) remains the zero-cost local path.
   External bring-your-own-key providers (for example Google AI Studio or a prepaid API key) are
   Phase 6.4 work: capability adapters instead of provider types in the domain, explicit
   per-transfer scope consent, OS-protected or environment credentials that never enter project
   data, archives, exports, audit payloads, or logs, no telemetry, and untrusted cited advisory
   output only. This ADR enables no provider, key storage, or network request.
6. **Dogfooding is the acceptance test.** Game-story exports and re-imports must let Projects 1
   and 3 manage branching stories in Coauthor without a second editor. Future slices need
   round-trip and warning tests, mock parity, no-network assertions, and docs that state what each
   format preserves.

## Alternatives rejected

- **Make Ink or a Markdown/JSON graph the internal format.** Rejected because it duplicates
  SQLite records and revision files, weakens stable IDs and evidence, and creates two sources of
  truth that drift.
- **Use AI for plot-hole detection first.** Rejected because temporal and relationship checks are
  deterministic over structured records; models must stay additive and advisory.
- **Export branches as flat scripts without warnings.** Rejected because silent loss breaks
  author trust; lossy mappings must be reported in the export result.
- **Store provider keys in SQLite or project manifests.** Rejected by ADR 0007 and the local-first
  boundary, even for bring-your-own-key providers.
- **Implement all game formats, schema fields, and providers at once.** Rejected because each
  needs a mapping, schema, or consent design that is larger than one slice.

## Consequences

- No runtime behavior, DTO, schema, or provider changes occur in this slice. The direction lives
  in [game-story-toolchain-plan.md](../planning/game-story-toolchain-plan.md), the roadmap,
  deferred work, product assessment, traceability, and `AGENTS.md`.
- Read-only JSON story-graph snapshot and AI-ready Markdown exports are the first planned code
  slice and need no schema change.
- Character arcs, world flags, branch links, life/death semantics, and deterministic plot-hole
  checks require a schema ADR and migration before code.
- `.ink`, `.yarn`, and CSV export plus source-preserving re-import need a mapping specification
  and tests before release; branching output depends on the branching model.
- External bring-your-own-key providers remain gated by the Phase 6.4 plan and a recorded human
  license/privacy review under ADR 0007.

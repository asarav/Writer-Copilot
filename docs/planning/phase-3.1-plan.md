# Phase 3.1 plan: entity mentions and review queue

- **Status:** planned
- **Requirements:** NI-001, NI-003, NI-007, NI-008
- **Depends on:** Phase 2.1 entities and aliases, schema version 8
- **Decision gate:** ADR 0019
- **Schema:** version 9 planned
- **Platform:** desktop-only power-user UI

## Goal

Find exact name and alias mentions in committed manuscript revisions and give the author a review
queue. This is deterministic and local. It does not use NLP, a model, a network, or automatic
merge. The author confirms an existing entity or rejects the mention.

## Decisions accepted in ADR 0019

1. Only active entity names and aliases are matched.
2. Matching is case-insensitive, uses normalized whitespace, respects word boundaries, and prefers
   the longest match.
3. A mention is anchored to one committed revision, block, and Unicode character range.
4. A mention can have several candidates. Same-name entities and shared aliases stay separate.
5. States are `unresolved`, `candidate`, `ambiguous`, `confirmed`, and `rejected`.
6. Only the author confirms. A scan never resolves or merges.
7. Rescans preserve confirmed and rejected decisions.
8. Phase 3.1 does not create an entity from a mention.
9. Every confirmation, rejection, and scan is audited.

## Schema 0009: `0009_entity_mentions.sql`

Add migration `0009_entity_mentions.sql` with `entity_mentions`:

- ID, project, document, revision, block index, character start and end;
- surface and normalized surface;
- status;
- optional confirmed entity and review note;
- created, updated, and reviewed timestamps;
- unique key on revision anchor and normalized surface, with surface stored as found;
- foreign keys to document, revision, and confirmed entity;
- indexes for project/status, document/revision, and confirmed entity.

Add `mention_candidates`:

- project, mention, entity, match kind (`name` or `alias`), created time;
- primary key on mention and entity;
- foreign keys to project, mention, and entity, with cascade cleanup from the mention;
- index on project and entity.

Migrations 0001–0008 stay unchanged. A version 8 database is backed up before upgrade.

## Rust domain and service

Add `domain/entity_mentions.rs` for:

- review-state and match-kind values;
- surface and normalized text rules;
- anchor validation;
- deterministic matcher with word boundaries, longest match, and Unicode character offsets.

Add `application/entity_mentions.rs`:

- `scan_entity_mentions`: read active entities and aliases, load current committed revisions, scan
  top-level blocks, and upsert mentions and candidates. Preserve confirmed and rejected decisions.
  Remove only unreviewed mentions for replaced revision anchors.
- `list_entity_mentions`: return the review queue with status and document filters.
- `resolve_entity_mention`: confirm one active entity or reject a mention. Write an audit event.

All reads and writes are project-scoped. The scan is explicit, not a background job. It does not
run on the typing or autosave path.

## IPC and contracts

Register:

- `scan_entity_mentions`
- `list_entity_mentions`
- `resolve_entity_mention`

Add DTOs, command-map entries, query keys, generated contracts, and browser-mock parity. The mock
uses the same matching and review rules as Rust.

## UI

Add a **Mentions** tab to the Project dialog.

- **Scan project** button with a busy state.
- Counts for unresolved, candidate, ambiguous, confirmed, and rejected.
- Status and document filters.
- Mention rows with document, excerpt, source jump, and candidate entities.
- Confirmation selects one existing candidate. Rejection asks for confirmation.
- Loading, empty, error, and success states.
- Editorial styling. No score, graph, bulk merge, or mobile layout.
- Check 1440×1000 and 760×900.

## Tests

- Rust matcher: case folding, whitespace, word boundaries, Unicode offsets, longest match,
  overlapping names, shared names, aliases, and no match inside a larger word.
- Rust service: scan, candidate and ambiguity states, confirm, reject, rescan preservation, project
  isolation, archived entities, audit, fresh schema, v8→v9 upgrade, and v8 backup.
- Mock: all three commands and failure cases.
- RTL: scan, confirm, reject, filter, and reload.
- Playwright: scan, confirm, reopen, and no external request.
- Axe: the Mentions tab and confirmation dialog.
- Screenshots at 1440×1000 and 760×900.

## Documentation

Add this plan and ADR 0019. Update the ADR index, data model, entity resolution component,
narrative evidence component, requirements traceability, roadmap, deferred work, handoff, README,
changelog, worklog, and specification index.

## Gates

- `cargo test -p writer-core`
- `cargo clippy -p writer-core --all-targets -- -D warnings`
- `pnpm contracts:generate`
- `pnpm contracts:check`
- desktop Vitest and typecheck
- `pnpm check`
- desktop build
- `pnpm test:e2e`
- `pnpm test:a11y`
- `git diff --check`

## Out of scope

- Scene, event, fact, relationship, or dialogue extraction.
- Pronoun and description resolution.
- New entity creation from a mention.
- Automatic resolution, merge, or split.
- AI, model calls, NLP, external services, or network calls.
- Mobile layouts.
- Pull request or merge.

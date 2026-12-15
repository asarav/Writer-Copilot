# ADR 0023: Shared review queue

- **Status:** accepted
- **Date:** 2026-12-15
- **Requirements:** NI-003, NI-007, NI-008
- **Related:** [ADR 0019](0019-entity-mentions.md), [ADR 0020](0020-scene-and-event-extraction.md),
  [ADR 0021](0021-dialogue-attribution.md)

## Context

Phase 3.1, 3.2, and 3.3 added three review surfaces with different status words and layouts:
entity mentions, scene and event proposals, and dialogue attributions. Each surface works on its
own, but an author who wants to clear derived work must open three places and remember three
vocabularies. The records already share the same anchor shape: project, document, committed
revision, block, optional character range, excerpt, review note, and review time.

A shared queue must not become a second source of truth. It must not copy review decisions into a
new table, accept records automatically, or hide the type-specific rules that confirmation needs.

## Decision

Add a read-model review queue over the existing derived tables. No schema change is needed.

### Shared statuses

The queue maps each source status to one shared status:

| Source                              | Shared status  | Notes                                    |
| ----------------------------------- | -------------- | ---------------------------------------- |
| mention `unresolved`/`candidate`    | `needs_review` | Pending                                  |
| mention `ambiguous`                 | `ambiguous`    | Pending, but the source has shared names |
| mention `confirmed`/`rejected`      | same           | Author decision                          |
| proposal `unreviewed`               | `needs_review` | Pending                                  |
| proposal `confirmed`/`rejected`     | same           | Author decision                          |
| dialogue `unattributed`/`candidate` | `needs_review` | Pending                                  |
| dialogue `ambiguous`                | `ambiguous`    | Pending, but the source has shared names |
| dialogue `confirmed`/`rejected`     | same           | Author decision                          |

`needs_review` counts include `ambiguous` items. The `ambiguous` count is a subset. The status
filter `needs_review` includes both pending groups; the `ambiguous` filter shows only the subset.

### Read model

`list_review_queue` returns one page of normalized items. Each item carries:

- kind (`mention`, `scene`, `event`, `dialogue`), shared status, and source ID;
- document, revision, block, character range, surface, excerpt, and timestamps;
- the full type-specific record (`mention`, `proposal`, or `dialogue`) so the existing review
  dialog can open without a second lookup.

The queue reads current revisions of active documents only. Archived documents and older revisions
stay out, matching the existing queues. Counts ignore the active status filter but respect kind,
document, and age filters. Items sort by document position, block, character start, kind, and ID.

### Actions

The queue reuses the existing type-specific review dialogs and resolve commands. It does not add a
second write path. Confirmation, correction, rejection, notes, and source jumps keep their current
rules. A reviewed record cannot be changed by a later scan.

Batch actions are deferred. They need per-type confirmation semantics and a separate audit shape;
the queue does not guess a batch result.

## Alternatives considered

- **Copy queue rows into a new table.** Rejected: duplicates review state and creates a second
  source of truth.
- **Change every source table to one status vocabulary.** Rejected: a migration would rewrite
  author decisions and couple unrelated extractors.
- **Build a new generic review form.** Rejected: it would duplicate validation and diverge from
  the existing dialogs.
- **Include author-entered facts and relationships.** Rejected for this slice: they are not
  derived records and have different review rules.

## Consequences

- No migration and no schema version change.
- The queue is read-only except through existing resolve commands.
- Status mapping must stay aligned with the source enums; tests cover every mapping.
- Batch actions and cross-record review remain later work.
- The queue can add later derived kinds without changing the source tables.

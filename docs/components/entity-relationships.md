# Entity relationships

- **Status:** implemented in Phase 2.2
- **Requirements:** NI-004, CH-003
- **Decision:** [ADR 0014](../adr/0014-author-entered-relationships.md)
- **Schema:** version 4, `relationships` and `relationship_evidence`

## What it does

The Entities drawer shows typed links between two project entities. A relationship is a
first-class row, not a fact. The author creates and edits it, reviews it, archives it, and attaches
source evidence.

Relationships are grouped for the open entity:

- **outgoing** — the open entity is the source;
- **incoming** — the open entity is the target of a directed link;
- **mutual** — a symmetric link, stored once and shown to both endpoints.

Saved relationships are also drawn in the read-only **Story graph** in **Narrative structure**
(Phase 5.2, ADR 0031) with a table fallback and record navigation. There is no extraction,
automatic inference, or merge. Same-name entities stay separate.

## Fields

| Field             | Rule                                                                                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Source and target | Active entities in the open project. Self-links are rejected.                                                                                                            |
| `relation_kind`   | Free-text slug, normalized to lower case. Letters, numbers, `_`, and `-` only.                                                                                           |
| `label`           | Display text, at most 160 characters.                                                                                                                                    |
| `inverse_label`   | Optional for directed links. Cleared for symmetric links.                                                                                                                |
| Direction         | `directed` or `symmetric`. A symmetric link is stored once.                                                                                                              |
| Frame             | Reuses the fact frame values: `objective`, `narrator`, `character`, `legend`, `dream`, `vision`, `hypothetical`, `forged`, `embedded`, `reader_inference`, `unresolved`. |
| Timeline          | Optional label.                                                                                                                                                          |
| Valid from / to   | Optional author-entered boundaries.                                                                                                                                      |
| Confidence        | Optional number from 0 to 1.                                                                                                                                             |
| Origin            | `author` in Phase 2.2.                                                                                                                                                   |
| Review            | `unreviewed`, `confirmed`, `rejected`, `deferred`, `superseded`.                                                                                                         |
| Archive           | Hides the link from active lists. The row, evidence, and review history stay.                                                                                            |

## Review rules

- A new relationship starts `unreviewed`.
- Editing a reviewed relationship resets it to `unreviewed`. The audit event records the prior
  state.
- `superseded` is terminal. Rust and the mock reject edits and further reviews. The drawer also
  disables Edit, Confirm, Reject, Defer, and Supersede.
- Archive does not delete evidence. It removes the link from outgoing, incoming, and mutual lists.

## Evidence

Relationships use a dedicated `relationship_evidence` join table. `fact_evidence` is unchanged.

Evidence points at a committed revision, a top-level block, an optional character range, the
excerpt, and its SHA-256 hash. Drafts are never used. The drawer can attach and remove evidence
and jump to the source.

An anchor is stale when the document has a newer revision, the revision or block is missing, or
the excerpt hash no longer matches. Stale evidence is shown with a warning and is never re-anchored
silently.

## Storage

`relationships` stores the link and its review state. `relationship_evidence` stores the anchors.
Both are project-scoped. Foreign keys to `entities` use `ON DELETE RESTRICT`; the schema rejects a
self-link with `CHECK (source_entity_id <> target_entity_id)`.

The database schema version is 4. Migration 0003 is unchanged.

## API

| Command                        | Purpose                                          |
| ------------------------------ | ------------------------------------------------ |
| `list_entity_relationships`    | Return outgoing, incoming, and symmetric groups. |
| `create_relationship`          | Add an unreviewed link.                          |
| `update_relationship`          | Edit a link and reset its review.                |
| `review_relationship`          | Confirm, reject, defer, or supersede.            |
| `archive_relationship`         | Hide a link while keeping history.               |
| `link_relationship_evidence`   | Attach a committed source block.                 |
| `unlink_relationship_evidence` | Remove one evidence anchor.                      |

The browser mock implements the same commands, validation, and terminal rule.

## Tests

- Rust: project scope, same-name targets, self-link rejection, review reset, terminal supersede,
  archive, evidence link and unlink, stale evidence, and schema v3→v4 upgrade.
- Mock: create, list, review, edit reset, terminal state, and archive.
- RTL: create a same-name relationship, attach evidence, supersede, and confirm disabled actions.
- Playwright: full relationship flow and stale evidence after a new revision.
- Axe: relationship dialog and supersede confirmation.

## Limitations

- Author-entered only. No extraction or inference.
- Graph view is derived and read-only (Phase 5.2); no graph editing, stored layout, or inferred
  causal edges.
- No restore for archived relationships.
- Whole-block evidence in the UI; character-range selection is later work.
- Scenes and events remain Phase 2.4 work. The timeline canvas is later work.

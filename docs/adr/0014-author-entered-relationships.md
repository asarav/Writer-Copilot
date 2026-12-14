# ADR 0014: Author-entered entity relationships

- **Date:** 2026-12-14
- **Status:** accepted
- **Requirements:** NI-004, CH-003
- **Related:** ADR 0002, ADR 0005, ADR 0013

## Context

Phase 2.1 stores stable entities, aliases, facts, review states, and revision-anchored evidence.
It can say that one entity has a property or points at another entity, but it cannot describe a
typed, directed link with its own direction, inverse label, validity window, and review history.

Fiction needs links such as parent/child, ally/rival, mentor/student, owner/owned, and
member/organization. Some links are symmetric. Display names are not identifiers, and two entities
can share a name. A relationship must keep the same evidence and review discipline as a fact.

## Decision

Relationships are first-class, project-scoped rows. They are not facts and do not reuse the
`narrative_facts` table.

### Shape

A relationship stores:

- UUIDv7 relationship ID;
- project ID;
- source and target entity IDs;
- relation kind, display label, and optional inverse label;
- direction: `directed` or `symmetric`;
- narrative frame, timeline label, and valid-from/valid-to values;
- optional confidence;
- origin: `author` in Phase 2.2;
- review state: `unreviewed`, `confirmed`, `rejected`, `deferred`, or `superseded`;
- review note, created/updated/reviewed timestamps, and archive time.

### Rules

- Source and target must be active entities in the same project.
- Self-links are rejected in Phase 2.2.
- Display names are not identifiers. Same-name entities stay separate.
- A directed link stores the source-to-target meaning. The optional inverse label describes the
  target-to-source view.
- A symmetric link is stored once. The inverse label is not used.
- Editing a reviewed relationship resets it to `unreviewed` and records the prior state in audit.
- `superseded` is terminal: the relationship cannot be edited or reviewed again.
- Archive hides the relationship from active views but keeps the row and evidence.

### Evidence

Use a dedicated `relationship_evidence` join table. It points at the existing `evidence` rows and
does not copy revision, excerpt, or hash fields. This is smaller than a generalized evidence-link
table and does not change `fact_evidence`.

A later slice may generalize evidence links when scenes and events need the same contract.

### Relation kind

`relation_kind` is a validated free-text slug. This keeps fiction-specific links possible without a
closed enum. The UI offers common suggestions, but the author can enter another kind. `label` is
the text shown to the author.

## Alternatives considered

- **Store relationships as narrative facts.** Direction, inverse labels, and symmetric links do
  not fit the fact object shape. Facts also point at one object, not a pair with direction.
- **Use a fixed relationship enum.** Simple, but it would reject or mislabel many fictional
  relationships. A validated slug plus a display label is more flexible.
- **Use a generalized evidence-link table now.** Cleaner later, but it would require changing the
  accepted fact evidence table in this slice. A dedicated join table is smaller and safe.
- **Allow self-links.** Some self-relations make sense, but the rule needs a per-kind decision.
  Reject them in Phase 2.2 and revisit only with evidence.
- **Hard delete archived relationships.** It would erase history and provenance. Archive instead.

## Consequences

- Migration `0004_relationships.sql` raises the schema to version 4.
- Every relationship command is project-scoped and audited.
- The entity drawer gains a Relationships section. It is desktop-only; mobile layouts are out of
  scope.
- Scenes, events, graph views, extraction, and automatic inference remain out of scope.
- A later slice can add restore for archived relationships.

# ADR 0013: Narrative entity and evidence foundation

- **Date:** 2026-12-14
- **Status:** accepted
- **Requirements:** NI-001, NI-002, NI-003, NI-008
- **Related:** ADR 0002, ADR 0003, ADR 0005, ADR 0012

## Context

Phase 2 starts the shared narrative data foundation. The manuscript, revisions, import
provenance, and lexical search exist, but there is no durable record of characters, places,
organizations, objects, or other story entities. There is also no way to attach an author's
claim to the passage that supports it.

The product needs stable identity, aliases, ambiguity, source evidence, and review state before
extraction, relationships, scenes, or timeline work can be useful. Those later features must not
force a rewrite of the first entity records.

Phase 2.1 is author-entered. It has no extraction, model call, automatic resolution, or automatic
merge. The schema records origin so a later extraction phase can add candidates without treating
them as confirmed canon.

### Platform scope

Phase 2.1 is a desktop feature. Writer Copilot targets desktop power-user writers. Mobile and
phone-width layouts, touch-first or phone-specific UI, and mobile runtime support are out of
scope and are not defects. A 760×900 check is a small desktop window check, not a mobile target.

## Decision

### Identity and kinds

- Use UUIDv7 IDs for entities, aliases, facts, and evidence.
- Every durable record carries `project_id`. A command may only read or change rows in the open
  project.
- Entity kinds are `character`, `location`, `organization`, `object`, `creature`, `concept`,
  `event`, `group`, `institution`, and `other`.
- Display names are not identifiers and are not unique. Two entities may share a name.
- Aliases are unique within one entity after Unicode lowercasing and whitespace normalization.
  The same alias may belong to several entities. The product shows that ambiguity and never
  merges the entities automatically.
- The primary name is stored on the entity and mirrored as its primary alias. Renaming the entity
  updates the primary alias in the same transaction.
- Entities are archived, not hard deleted. Aliases and facts stay for history.

### Facts

A narrative fact is one author-entered claim with these fields:

- subject entity;
- predicate;
- object: either another entity or a scalar text, number, boolean, or date value;
- origin: `author` in Phase 2.1, with room for `imported`, `inferred`, and `aiHypothesis` later;
- review state: `unreviewed`, `confirmed`, `rejected`, `deferred`, or `superseded`;
- narrative frame: `objective`, `narrator`, `character`, `legend`, `dream`, `vision`,
  `hypothetical`, `forged`, `embedded`, `readerInference`, or `unresolved`;
- timeline label, valid-time boundaries, and a temporal note;
- optional confidence and a review note;
- created and updated timestamps, plus a review timestamp.

Contradictory facts may coexist. The app must not choose one as true. A fact whose review state
is not `unreviewed` returns to `unreviewed` when its content is edited, and the audit event keeps
the prior state. Review actions are explicit and audited. `superseded` is terminal in Phase 2.1:
a superseded fact cannot be edited or reviewed again.

### Evidence anchors

An evidence record identifies:

- the project, document, and committed revision;
- the top-level editor node index and its stable `block-<index>` label;
- optional character offsets within that block;
- the exact excerpt and its SHA-256 hash;
- creation time.

Evidence is linked to facts through `fact_evidence`. One evidence record may support more than
one fact. Evidence never points at a recovery draft and never stores only a search snippet.

An anchor is **current** when its revision is still the document's current revision, the node
index is valid, and the excerpt hash matches the text at the stored offsets. It is **stale** when
the document has a newer revision, the revision file is missing, the node no longer exists, or
the text hash differs. A stale anchor keeps its quoted excerpt and revision metadata. The app
never re-anchors silently. `Open source` jumps to the block only when the anchor is current;
otherwise the app shows the quoted passage without claiming it is current.

### Storage and migration

Migration `0003_entities_and_evidence.sql` adds `entities`, `entity_aliases`,
`narrative_facts`, `evidence`, and `fact_evidence`, with project-scoped indexes and foreign keys.
The SQLite `user_version` moves to 3. The project manifest format stays version 1 because it
describes the project file format, not the database schema. Existing databases are backed up
before the upgrade and keep their documents, revisions, imports, and archives.

## Alternatives considered

- **Unique entity names.** Simple lookup, but wrong for fiction: two people can be named “Anna,”
  and an alias can be shared by a disguise or a title. Uniqueness would force fake names.
- **One alias table row per name, with a global unique name.** Removes duplicates but creates
  false identity. The product needs ambiguity as data, not an error to hide.
- **Store evidence as a free-text quote.** Easy to add, but it cannot detect a changed revision
  or open the exact source. A revision plus node index and hash is the smallest reliable anchor.
- **Anchor to the current document only.** Breaks when the author revises the chapter. Historical
  revisions are immutable and are the correct evidence target.
- **Merge duplicate entities on create.** Convenient, but it destroys the distinction the author
  is trying to make and contradicts the no-automatic-merge rule.
- **Full event, relationship, and timeline model now.** Too large for the first slice and would
  bundle unproven choices into the core tables. The fact fields leave room for those later.

## Consequences

- The product can record author knowledge before any extraction exists.
- Ambiguity is visible and must be resolved by the author in a later workflow; Phase 2.1 does not
  add merge or split.
- Every fact edit can reset review state. Tests must prove that a confirmed fact is not silently
  changed.
- Evidence stays tied to an immutable revision. A changed chapter makes the anchor stale until a
  later re-anchor workflow is designed.
- The derived search index is unchanged. Narrative records are authoritative relational data, not
  derived data.
- Later phases can add candidate origin, extraction metadata, relationships, and scenes without
  changing the identity or anchor contracts.

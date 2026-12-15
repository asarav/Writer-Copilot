# ADR 0026: Character knowledge and reader reveal boundaries

- **Status:** accepted
- **Date:** 2026-12-15
- **Requirements:** NI-006, CH-001
- **Related:** [ADR 0013](0013-narrative-entity-and-evidence.md),
  [ADR 0015](0015-narrative-frames-and-time.md),
  [ADR 0025](0025-character-profiles-and-states.md)

## Context

Phase 4.1 separates enduring character profiles from time-varying states. NI-006 asks what each
character knows, believes, suspects, misunderstands, or conceals at a story point, and what the
reader has been shown at a manuscript position. Those are claim-specific epistemic records, not
traits or moods.

Generic facts force the author to invent predicates and cannot show stance, accuracy, or
conflicting beliefs clearly. A model-driven knowledge graph is not acceptable in Phase 4 because
the data is author-entered canon and must stay local, deterministic, reviewable, and free of
automatic propagation. Reader reveal order is also separate from story chronology and cannot be
inferred from a profile or a state.

## Decision

Add schema version 15 with `character_knowledge`, `character_knowledge_evidence`, and
`reader_reveals`, plus author-entered commands and UI.

### Character knowledge

`character_knowledge` stores one epistemic record per claim and character:

- `id`, `project_id`, `character_entity_id`;
- trimmed `claim` up to 4,000 characters and `normalized_claim` (Unicode lowercase with collapsed
  whitespace, punctuation preserved);
- `stance`: `knows`, `believes`, `suspects`, `misunderstands`, or `conceals`;
- `accuracy`: `accurate`, `inaccurate`, or `unknown`;
- required active `frame_id`, optional active `timeline_id`, optional active `event_id`;
- optional `time_label`, `valid_from`, `valid_to`;
- `review_status`: `unreviewed`, `confirmed`, `rejected`, `deferred`, or `superseded`;
- `review_note`, `reviewed_at`, `archived_at`, `created_at`, `updated_at`.

Only an active character entity may own knowledge. Editing resets review to `unreviewed` and
clears the note and review time. `superseded` is terminal for edit, review, and evidence changes.
Archived rows leave active lists but remain in project history and cannot change. Every write
audits and checks project ownership. Author entry is explicit provenance; evidence is optional,
but every card shows author provenance and either its evidence or a clear no-evidence statement.

`character_knowledge_evidence` links shared `evidence` anchors with a unique pair, cascading
cleanup, and duplicate-anchor rejection. Unlink removes orphaned evidence only when no join table,
including the new one, still references it. Stale anchors fail closed and are never re-anchored.

### Conflicts

A deterministic warning appears when two active, non-archived, non-rejected, non-superseded
records share the same character, `normalized_claim`, frame, and timeline, and either their
non-unknown accuracy differs or one is `knows` and the other is `misunderstands`. Both records stay
visible. The author may confirm, reject, defer, supersede, edit, or archive each record. Confirming
a conflicting record is allowed so intentional unreliable or changing accounts stay representable.
Nothing is auto-resolved, merged, propagated, or hidden.

### Reader reveals

`reader_reveals` stores `id`, `project_id`, trimmed `claim`, `normalized_claim`, a committed
revision anchor (`document_id`, `revision_id`, `block_index`, optional `char_start`/`char_end`),
snapshot `excerpt` and `excerpt_hash`, timestamps, and `archived_at`. Creation and explicit editing
validate the active document, committed revision, block, and range through the shared anchor rules.
A newer revision, missing block, changed text, or archived source makes the anchor stale; stored
excerpts remain visible and source jumps are disabled. Staleness never moves an anchor.

Reader reveals and character knowledge match only by exact `normalized_claim` equality. This is a
transparent deterministic aid, not semantic matching or spoiler scoring. UI explains the matching
rule. No automatic reveal inference, spoiler score, or knowledge propagation is added.

### Commands and UI

Commands are `list_character_knowledge`, `save_character_knowledge`,
`review_character_knowledge`, `archive_character_knowledge`,
`link_character_knowledge_evidence`, `unlink_character_knowledge_evidence`,
`list_reader_reveals`, `save_reader_reveal`, and `archive_reader_reveal`. DTOs live in
`dto/knowledge.rs`, rules in `domain/knowledge.rs`, and service logic in
`application/character_knowledge.rs`.

The Entities drawer adds **Knowledge and beliefs** for character entities only. The Project dialog
adds a **Reveals** tab after Narrative. Both reuse shared evidence cards, source jumps, dialogs,
and review conventions. The browser mock moves existing Phase 4.1 character handlers into
`lib/mock/characters.ts` and adds knowledge logic in `lib/mock/knowledge.ts` to keep the mock
router reviewable.

### Boundaries

No command changes manuscript text, facts, relationships, scenes, events, character profiles,
character states, world profiles, frames, or timelines. No model provider, external request,
automatic canon change, or background work is added.

## Alternatives considered

- **Store knowledge as generic facts.** Rejected: predicates obscure stance, accuracy, and
  conflicts, and readers cannot work with the records as a knowledge map.
- **Normalize claims into one shared table.** Rejected for this slice: it adds hidden merge and
  splitting semantics. Independent author-entered rows with exact normalized-claim matching keep
  the rule visible and deterministic.
- **Attach reader reveals only to character knowledge.** Rejected: the reader can learn something
  before or after any character, and a manuscript-anchored reveal needs its own lifecycle.
- **Infer knowledge, conflicts, or spoilers with a model.** Rejected: Phase 4 stays author-entered
  and local; model features wait for Phase 6 and never write canon automatically.

## Consequences

- Schema version becomes 15 with migration `0015_character_knowledge_and_reveals.sql`; earlier
  migrations stay unchanged. Upgrade and backup tests cover version 14 to 15.
- Shared evidence cleanup includes `character_knowledge_evidence`.
- The Project dialog has seven tabs; it must stay usable and keyboard-navigable at 760×900.
- Later world transitions and canon workflows can reuse the stance/accuracy, conflict, and reveal
  anchor patterns without changing these rows.

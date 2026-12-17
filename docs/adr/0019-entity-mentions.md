# ADR 0019: Deterministic entity mentions

- **Date:** 2026-12-14
- **Status:** accepted
- **Requirements:** NI-001, NI-003, NI-007, NI-008
- **Related:** ADR 0005, ADR 0011, ADR 0013

## Context

Phases 2.1–2.6 provide author-entered entities, aliases, facts, relationships, scenes, events, and
world profiles. The author still has no way to find where an entity name or alias occurs in the
committed manuscript. Phase 3 starts with mention discovery and a review queue.

The first slice must stay deterministic and local. It must not use a model, call a network, or
merge identities. Same-name entities and shared aliases must remain separate until the author
chooses.

## Decision

### Matching method

Mention discovery uses exact, case-insensitive name and alias matching. It does not use NLP,
stemming, embeddings, pronouns, inference, a model, or a network. The match rules are:

- only active entities in the open project are considered;
- primary names and aliases are both used;
- matching is case-insensitive and compares normalized whitespace;
- a match must not start or end inside a larger word;
- the longest valid match wins at a position;
- overlapping shorter names inside a longer match are not separate mentions.

This is a deterministic scan. The same input and entity set produce the same mentions.

### Anchors

A mention belongs to one project and one exact committed-revision anchor:

- document ID;
- committed revision ID;
- top-level block index;
- character start and end in that block;
- surface text;
- normalized surface text.

Offsets are Unicode scalar offsets, not byte or UTF-16 offsets. The editor boundary converts a
scalar offset to UTF-16 only when it selects the surface. Offsets are measured against raw
top-level block text with the `raw_block_text_at` helper, not the trimming `block_text_at`, so they
stay aligned with the editor. A mention never moves to a newer revision on its own. A rescan of a newer revision creates new mention anchors. The scan
also stores a short excerpt and the surface start within that excerpt, so the review list does not
read revision files again. The stored excerpt keeps its original internal spacing; collapsing it
for display would break the relationship between `excerpt_start`, the surface, and the highlight.
The excerpt limit is 500 characters, which covers a 200-character surface plus 120 characters of
context on both sides.

### Candidates and ambiguity

One mention can have several candidate entities. This happens when a name or alias is shared. A
mention with one candidate is `candidate`. A mention with more than one candidate is `ambiguous`.
A mention with no candidate is `unresolved`.

Candidate matches store `(entity_id, match_kind)`, not one match kind for the whole surface. One
shared surface can match entity A by name and entity B by alias. If one entity matches both ways,
`name` wins for that entity.

Same-name entities stay separate and stay `ambiguous` until the author chooses. No match becomes
canon automatically. Candidate generation never picks a winner.

Normalization lowercases each character and maps every produced character back to its original
source character. `NormalizedText::char_map` ends with a sentinel at the original character count.
A match that starts or ends inside one expanded source character is rejected. Word boundaries are
checked on original characters. A normalized surface may reach 800 characters because lowercasing
can expand text.

A new scan only creates a mention when at least one active candidate exists. An unreviewed mention
that loses all active candidates on a later scan becomes `unresolved`. Confirmed and rejected
mentions keep their status. This keeps every state reachable without inventing name extraction.

### Review states

- `unresolved`: no candidate entity.
- `candidate`: one candidate entity.
- `ambiguous`: more than one candidate entity.
- `confirmed`: the author selected one existing entity.
- `rejected`: the author rejected the mention.

Only the author can confirm a match. A scan never confirms, rejects, or merges anything. The author
can correct a confirmation by choosing another candidate, or reject a confirmed mention. Rejection
is final in Phase 3.1; an undo action is later work.

### Rescan rules

- Confirmed and rejected mentions are author decisions and are preserved.
- Unreviewed mentions for a document revision may be removed and rebuilt.
- A newer revision produces new anchors. Old confirmed and rejected anchors stay as history.
- Unreviewed anchors for revisions that are no longer current are deleted by the next scan.
- The review list defaults to current revisions only. A new revision needs a new review.
- A rescan never changes a confirmed entity.
- If an entity is archived, the mention stays visible but cannot be newly confirmed to it. Candidate
  reads include an archived flag so the review UI can disable that choice instead of hiding it.

### Entity creation

Phase 3.1 does not create an entity from a mention. The author confirms against an existing entity
or rejects the mention. Creating an entity from a mention needs its own review and kind-selection
design.

### Audit

Every confirmation and rejection writes an audit event with the mention ID, chosen entity if any,
and the new state. A scan is audited once with counts. Scans do not copy manuscript text into the
audit payload.

### Data shape

Schema version 9 adds:

- `entity_mentions`: ID, project, document, revision, block index, character start and end,
  surface, normalized surface, excerpt, excerpt start, status, optional confirmed entity, review
  note, and timestamps;
- `mention_candidates`: project, mention, entity, match kind (`name` or `alias`), and created time.

Transport DTOs live in `crates/coauthor-core/src/dto/entity_mentions.rs` and are re-exported from
`dto/mod.rs`. The mention table has a unique key on
`(revision_id, block_index, char_start, char_end)`. This allows the same surface at different
positions. The surface text is stored as found. Checks require
a confirmed entity only in the `confirmed` state, `reviewed_at` only for confirmed and rejected,
valid offsets, and an excerpt start inside the stored excerpt. `normalized_surface` allows 800
characters and `excerpt` allows 500. The candidate table has a primary key on mention and entity;
if a name and alias are identical, the match kind is `name` for that entity. The mention
table references document, revision, and confirmed entity. The candidate table references mention
and entity, with cascade cleanup from the mention. The project database has no `projects` table, so
project scope comes from the manifest and `project_id` filters, not a project foreign key. Indexes
cover project/status, document/revision, confirmed entity, and candidate entity.

### Review loop

The review list opens the source without discarding the queue. Status and document filters live in
`ProjectDialog`, which stays mounted while closed, so the queue survives a source jump. A source
jump closes the Project dialog, verifies the committed revision, sends a dedicated editor
`selectionRequest`, converts the scalar offset to UTF-16, and selects the nearest surface at or
after the stored offset. It does not reuse the find/replace query. A “Back to mentions” action
reopens the Mentions tab and keeps the filters. The dialog keeps its selected tab across close and
reopen; only the nested frame and timeline editors reset.

## Alternatives considered

- **Use a model or NLP extractor now.** That adds provider, consent, evaluation, and privacy work
  before the deterministic base exists.
- **Auto-confirm unique names.** A unique name in the entity table can still be a different person
  in context. The author must confirm.
- **Merge entities with the same name.** This breaks the Phase 2.1 rule that same-name entities stay
  separate.
- **Store mentions as evidence rows.** A mention is a text occurrence, not a claim. Reusing evidence
  would mix discovery with author-entered provenance.
- **Resolve pronouns and descriptions in this slice.** Coreference needs context and uncertainty
  rules beyond exact names. It remains later Phase 3 work.
- **Scan on every keystroke.** The scan reads committed revisions and is explicit. It does not touch
  drafts or the typing path.

## Consequences

- Phase 3.1 has a deterministic, offline mention base.
- The scan is rebuildable derived data. Confirmed and rejected decisions are preserved.
- The review queue can show why a mention exists: a name or alias match at an exact anchor.
- Scene and event extraction, dialogue attribution, and entity creation from mentions remain later
  work.

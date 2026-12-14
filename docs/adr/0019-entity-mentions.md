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

Offsets are Unicode character offsets, not byte offsets. A mention never moves to a newer revision
on its own. A rescan of a newer revision creates new mention anchors.

### Candidates and ambiguity

One mention can have several candidate entities. This happens when a name or alias is shared. A
mention with one candidate is `candidate`. A mention with more than one candidate is `ambiguous`.
A mention with no candidate is `unresolved`.

Same-name entities stay separate and stay `ambiguous` until the author chooses. No match becomes
canon automatically. Candidate generation never picks a winner.

### Review states

- `unresolved`: no candidate entity.
- `candidate`: one candidate entity.
- `ambiguous`: more than one candidate entity.
- `confirmed`: the author selected one existing entity.
- `rejected`: the author rejected the mention.

Only the author can confirm a match. A scan never confirms, rejects, or merges anything.

### Rescan rules

- Confirmed and rejected mentions are author decisions and are preserved.
- Unreviewed mentions for a document revision may be removed and rebuilt.
- A newer revision produces new anchors. Old anchors stay as history.
- A rescan never changes a confirmed entity.
- If an entity is archived, the mention stays visible but cannot be newly confirmed to it.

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
  surface, normalized surface, status, optional confirmed entity, review note, and timestamps;
- `mention_candidates`: project, mention, entity, match kind (`name` or `alias`), and created time.

The mention table has a unique key on revision anchor and normalized surface; the surface text is
stored as found. The candidate table has a unique pair of mention and entity. The mention table
references document, revision, and confirmed entity. The candidate table references project,
mention, and entity, with cascade cleanup from the mention. Indexes cover project/status,
document/revision, confirmed entity, and candidate entity.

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

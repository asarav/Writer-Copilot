# ADR 0021: Deterministic dialogue attribution

- **Date:** 2026-12-15
- **Status:** accepted
- **Requirements:** NI-001, NI-003, NI-007, NI-008
- **Related:** ADR 0013, ADR 0016, ADR 0019, ADR 0020

## Context

Phase 3.1 stores exact entity mentions. Phase 3.2 stores scene and event proposals.
The author still needs a reading aid for quoted speech: who speaks, who is addressed, and where
the attribution is uncertain. The result must stay derived data. It must not rewrite the
manuscript or become character voice generation.

## Decision

### Separate derived records

Add `dialogue_attributions`. One row is one quoted span in one top-level block of one committed
revision. It never overwrites manuscript text or author-entered entities.

A row stores document, revision, block, Unicode scalar quote range, quote text, excerpt and
excerpt start, status, speaker, addressee, tag verb, tag position, basis, explanation, review note,
and timestamps.

Status is `unattributed`, `candidate`, `ambiguous`, `confirmed`, or `rejected`. The first three are
unreviewed. Confirming requires an active character entity. Rejection is terminal. A confirmed
attribution may be corrected to another active character.

Speaker candidates live in `dialogue_speaker_candidates`, one row per entity and name or alias
match. A candidate list preserves same-name ambiguity. An addressee is optional and is only a
suggestion until confirmation.

### Rules

- Quotes support straight and curly double quotes and curly single quotes. Straight single quotes
  are not treated as dialogue because apostrophes make them ambiguous.
- Only quotes closed in the same block are attributed. Unclosed quotes and quotes over 500
  characters are skipped. Nested quotes are not separately attributed.
- A speech tag is read from up to 160 characters before or after the quote, stopping at a clause
  sentence boundary. The nearest explicit tag wins.
- A compact speech-verb list is used. Names and aliases are matched for active character entities
  only, using the Phase 3.1 matcher.
- A tag before or after the quote is supported. Optional `to <name>` and `told <name>` supply an
  addressee.
- A pronoun tag or no tag stays `unattributed`. Alternating speakers are not guessed.
- A shared name or alias creates `ambiguous`. A single match creates `candidate`.
- Explanations are plain language. No confidence number is stored.

### Scan and review

A scan reads every current revision before one write transaction. It skips archived documents,
preserves confirmed and rejected rows, updates or replaces unreviewed rows, and removes only
unreviewed rows whose anchor vanished. It writes one audit event with counts only.

The list shows current revisions, supports status and document filters, returns counts independent
of the status filter, and orders by document position, block, quote start, and ID. Source jumps use
the existing editor selection request and select the exact quote.

### Surface

The Scenes & events drawer gains a **Dialogue** tab. It has scan, filters, counts, load more, source
jump, and a review dialog with speaker, optional addressee, note, confirm, and two-step rejection.
The drawer restores the Dialogue tab after a source jump. No bulk acceptance, model call, or
automatic speaker assignment is added.

## Alternatives considered

- **Store dialogue as manuscript annotations.** It would blur authoritative prose with derived
  data and complicate revision history.
- **Guess alternating speakers.** It creates false certainty. Unattributed dialogue stays visible.
- **Use a model to resolve pronouns.** It needs consent and provider work and belongs to Phase 6.
- **Reuse mention rows.** A mention is a name occurrence. A quote can be unattributed or have a
  speaker and addressee, so the review rules differ.

## Consequences

- Migration `0011_dialogue_attribution.sql` raises the schema to version 11.
- Three IPC commands expose scan, list, and resolve.
- The browser mock gains matching extraction and review behavior.
- The Scenes & events drawer gains a fourth tab and controlled view state.
- No manuscript edit, entity creation, merge, voice generation, or external request is added.

# ADR 0020: Scene and event extraction proposals

- **Date:** 2026-12-14
- **Status:** accepted
- **Requirements:** NI-004, NI-005
- **Related:** ADR 0003, ADR 0013, ADR 0016, ADR 0019

## Context

Phase 2.4 stores author-entered scenes and events. Phase 3.1 adds deterministic mention anchors
and a review queue. Phase 3.2 must propose scenes and events from manuscript structure and explicit
event language without changing author-entered canon.

A scan must be repeatable. It must preserve every review decision, remove only stale proposals the
author has not reviewed, and never edit a confirmed scene or event. Generated text must point at
the committed revision that produced it.

## Decision

### Separate proposal records

Add `scene_proposals` and `event_proposals`. A proposal is derived data. It does not reuse a scene
or event row, because author-entered records have required narrative fields and different review
rules. Confirming a proposal creates the existing record type and stores its ID on the proposal.

A proposal has one of three states: `unreviewed`, `confirmed`, or `rejected`. Rejection is final.
Confirmation is final. A confirmed proposal links exactly one created scene or event. The created
row remains an ordinary record that the author can edit, review, archive, or supersede later.

### Source anchors

Scene proposals store the document, committed revision, and a top-level block range. Event
proposals store the document, committed revision, one block, a Unicode scalar character range, and
a 500-character excerpt with the location of the surface. Both keep a plain-language basis and
confidence explanation. They never store a numeric score without an explanation.

The source revision must be current when a proposal is confirmed. A newer revision makes the
proposal stale. A scan replaces unreviewed proposals for the current revision and removes
unreviewed proposals whose anchor no longer exists. Confirmed and rejected proposals stay as
history.

### Deterministic extraction

Scenes use chapter starts and explicit section markers: heading nodes, horizontal rules, and the
divider paragraphs `***`, `* * *`, `---`, and `# # #`. Empty and heading-only sections are ignored.
A chapter with no marker produces one whole-chapter proposal. A title comes from a leading
heading, then the first non-dialogue prose sentence of 3–120 characters, then the document title.
The basis records which rule applied.

Events use sentences with both an explicit temporal cue and a past-tense change verb from a
bounded list. Questions and negated verbs are skipped. This rule deliberately misses implied
events. It does not use a model, coreference, or world-state inference.

### Atomic confirmation

Confirmation runs in one write transaction. It applies the default frame, leaves optional order
fields null, and validates the source and title. Event confirmation also creates evidence for the
source sentence. A failure rolls back both the created record and the proposal update.

### Review surface

The Scenes & events drawer gains a Proposals view with explicit scan, type and status filters, a
document filter, load more, source jump, edit-before-save, confirm, and two-step rejection. No
proposal is accepted automatically and there is no bulk acceptance.

## Alternatives considered

- **Store proposals in `scenes` and `events` with an origin column.** Manual and extracted rows
  would share required fields, scans would need to distinguish author rows by origin, and deleting
  stale proposals would sit next to immutable author records. Separate tables keep both rules
  clear.
- **Create a scene immediately and mark it unreviewed.** That changes the scene list before the
  author accepts the proposal and weakens the promise that a scan does not alter confirmed records.
- **Use a single generic proposal table.** Scene block ranges and event sentence offsets differ,
  and a generic JSON payload would weaken database checks.
- **Use model extraction.** It is not deterministic, needs consent and provider work, and belongs
  to Phase 6.
- **Auto-confirm high-confidence proposals.** Confidence is an explanation, not authority.

## Consequences

- Migration `0010_scene_event_extraction.sql` raises the schema to version 10.
- Four IPC commands expose scan, list, and scene/event resolution.
- The browser mock gains matching extraction behavior.
- The Scenes & events drawer is split before the new view is added.
- No new entity, merge, continuity, graph, or world-state behavior is added.

# Narrative Intelligence Engine Specification

## 1. Purpose

Maintain an evolving, evidence-backed, structured understanding of a manuscript and its fictional universe. It is more than chunk-and-embed retrieval. It combines entities, facts, events, scenes, relationships, temporal context, knowledge state, plot structures, and source evidence.

## 2. Core representations

### Entities

Characters, locations, organizations, objects, species, concepts, institutions, cultures, and author-defined types. Support aliases, identity candidates, and ambiguous references.

### Narrative facts

Claims about entities, states, relationships, or rules. Each claim has source references, origin, verification status, revision identity, and temporal/narrative context.

### Events

What happened, participants, location, time constraints, initiator, witnesses, information revealed, consequences, and causal links.

**Phase 2.4 implementation:** author-entered events are project rows with title, summary, frame,
optional timeline, optional location, free-text time labels, review state, archive time, scene
links, participant links, and shared evidence anchors. Extraction, witnesses, consequences, and
causal links remain later work. See [ADR 0016](../adr/0016-scenes-and-events.md).

### Scenes

Participants, POV, location, story time, objective, conflict, stakes, information revealed/concealed, emotional trajectory, decisions, outcome, plotlines advanced, and source passage.

**Phase 2.4 implementation:** author-entered scenes are project rows tied to one document and a
committed top-level block range. They store frame, optional timeline and location, three order
axes, participants, linked events, review state, and archive time. Draft text is never used. A
newer revision marks the anchor stale without moving it. See
[ADR 0016](../adr/0016-scenes-and-events.md) and the
[component specification](../components/scenes-and-events.md).

### Relationships

Directed or undirected, typed, time-varying, evidence-backed links between entities. Examples: kinship, loyalty, rivalry, mentorship, ownership, influence, alliance, hostility.

**Phase 2.2 implementation:** author-entered relationships are first-class project rows in schema
version 4. A directed link has a source, target, and optional inverse label. A symmetric link is
stored once. Review states match facts, and `superseded` is terminal. Evidence uses the dedicated
`relationship_evidence` join table and committed revision anchors. The Entities drawer lists
outgoing, incoming, and mutual links. Extraction, inference, graph views, and scene/event records
remain later work. See [ADR 0014](../adr/0014-author-entered-relationships.md) and the
[component specification](../components/entity-relationships.md).

### Narrative frames and timelines

**Phase 2.3 implementation:** frames and timelines are first-class project records. Frames nest
with a default objective outer frame. Timelines have story roots and branch children. The author
manages both in the Project dialog. Facts and relationships keep their original frame enum and
timeline text in this slice. See
[ADR 0015](../adr/0015-narrative-frames-and-time.md) and the
[component specification](../components/narrative-structure.md).

### Knowledge state

What each character knows, believes, misunderstands, suspects, or conceals, when and how they learned it, and whether the information is correct.

### Plotlines

Main plots, subplots, character arcs, mysteries, promises, conflicts, and resolution states. Plotlines are independent of chapter hierarchy.

### World rules

Explicit constraints and systems: cultivation, magic, technology, law, supernatural rules, social customs, and other fictional mechanics.

## 3. Extraction lifecycle

1. Detect candidate entities, events, relationships, scenes, and facts.
2. Resolve identities using aliases and contextual evidence.
3. Attach exact source references.
4. Label origin and confidence.
5. Present uncertain or consequential claims for author review.
6. Persist accepted facts and rejected candidates distinctly.
7. Reprocess changed passages while preserving author-confirmed information.
8. Mark claims potentially superseded when their source revision changes.

No extraction pipeline may silently merge uncertain characters or overwrite confirmed facts.

## 4. Evidence and confidence

Every important analytical statement should be traceable to passages or author input. Distinguish:

- explicit textual evidence
- author-entered canon
- deterministic derivation
- NLP extraction
- model inference
- speculative hypothesis

Confidence must be calibrated where possible and should not be displayed as fake precision. Explain uncertainty and conflicting evidence.

## 5. Narrative framing

Support narrator accounts, character accounts, legends, dreams, visions, embedded fiction, forged records, unreliable narration, hypothetical events, and unresolved truth. A claim inside an embedded story must not become outer-world canon automatically.

## 6. Knowledge and reveal boundaries

Track when information is available to:

- author/canon
- narrator
- individual characters
- reader at a given manuscript position

This supports mystery, suspense, dramatic irony, and spoiler-aware analysis.

## 7. Retrieval

Queries should resolve entity identity, filter by time/frame/branch/revision, traverse relevant relationships, retrieve source passages, and rank evidence. Retrieval must not confuse similarity with causality or truth.

## 8. Review workspace

Provide queues for:

- unresolved entity matches
- unreviewed extracted facts
- conflicting claims
- possible continuity issues
- stale source references
- missing chronology
- uncertain relationship changes

Allow confirm, reject, edit, merge, split, and defer actions with audit history.

## 9. Acceptance criteria

- Every confirmed extracted fact has source evidence or explicit author provenance.
- Ambiguous entity references remain ambiguous until resolved.
- Reprocessing does not erase confirmed author data.
- Contradictory accounts can coexist with distinct provenance.
- Queries can return evidence and uncertainty, not only a generated answer.
- Derived indexes can be rebuilt from authoritative project data.

## 10. Phase 2.1 implementation status

Phase 2.1 implements the author-entered foundation in `domain/narrative.rs` and
`application/narrative.rs`.

Delivered:

- ten entity kinds, UUIDv7 identity, non-unique display names, and aliases that may be shared;
- facts with subject, predicate, entity or scalar object, origin, frame, timeline, valid-time
  fields, confidence, and review state;
- confirm, reject, defer, and supersede actions with audit events; `superseded` is terminal;
- evidence tied to a committed revision, top-level node index, optional character range, excerpt,
  and SHA-256 hash;
- stale detection and a visible stale warning that never moves the anchor;
- project ownership checks on every read and write.

Not delivered: extraction, automatic resolution, merge, split, plotlines, and the full temporal
model. These remain later phases and need their own ADRs. Relationships, scenes, and events are
delivered in Phases 2.2 and 2.4.

## 11. Phase 4.2 implementation status

Phase 4.2 delivers author-entered character knowledge and reader reveal boundaries with ADR 0026,
schema version 15, and nine commands. Knowledge records keep stance, accuracy, frame, timeline,
event, time, validity, review, archive, and shared evidence; same-claim conflicts stay visible for
author review. Reader reveals anchor to committed manuscript blocks with snapshot excerpts and
fail-closed staleness, never re-anchor automatically, and match character knowledge only by exact
normalized wording. No model, inferred reveal, spoiler score, or automatic propagation is added.

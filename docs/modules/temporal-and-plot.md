# Temporal and Plot Engine Specification

## 1. Purpose

Support arbitrary narrative structures without assuming that a story is linear, a plotline equals a chapter sequence, or every event has one simple timestamp.

## 2. Separate orders

The system must distinguish:

1. **Story chronology:** when an event occurs in the fictional world.
2. **Reader reveal order:** when the reader learns about the event.
3. **Manuscript composition order:** where the event appears in the current document.
4. **Narrative-frame order:** which embedded or outer story contains the event.

These orders must never be conflated.

## 3. Temporal models

**Phase 2.3 implementation:** the project stores explicit frame and timeline trees. Frames nest
and have one default objective root. Timelines have story roots and branch children. The shared
order contract names `storyOrder`, `revealOrder`, and `manuscriptOrder` as independent axes. See
[ADR 0015](../adr/0015-narrative-frames-and-time.md).

**Phase 2.4 implementation:** scenes and events store all three order axes on their own rows.
Uniqueness is per table, timeline bucket, and axis. A scene and an event may share a position. The
axes are authored explicitly; the app does not infer or reorder them. See
[ADR 0016](../adr/0016-scenes-and-events.md). This slice does not add graph views, automatic
chronology, or causal edges.

Support:

- linear chronology
- flashbacks and flash-forwards
- reverse chronology
- parallel timelines
- branching timelines and alternate outcomes
- multiple universes
- time travel
- causal loops and repeated cycles
- time dilation
- subjective/character-relative time
- approximate, interval, relative, or unknown time
- conflicting temporal accounts

Do not require every event to have a single absolute date.

## 4. Temporal constraints

Represent exact timestamps where available, intervals, before/after constraints, simultaneity, approximate order, recurring periods, and unresolved contradictions. The engine should identify impossible or conflicting constraints without silently choosing one.

## 5. Causality graph

Causality is distinct from chronology. Supported edge types should include:

- causes
- enables
- prevents
- contributes to
- motivates
- depends on
- reveals
- coincides with
- contradicts
- recontextualizes

Edges have provenance and may be explicit, deterministic under known rules, inferred, or hypothetical.

## 6. Plotline model

Plotlines are independent of manuscript structure. Support:

- main plots and subplots
- character arcs
- mysteries and investigations
- political/factional threads
- recurring narrative promises
- dormant and reactivated threads
- converging and diverging threads
- nested plotline hierarchies
- cross-book arcs

A plotline can span multiple chapters, books, timelines, and narrative frames.

## 7. Nested narratives

Support frame stories and embedded stories, narrators, accounts, legends, dreams, fictional documents, unreliable narrators, false accounts, and stories-within-stories. Events in an embedded narrative must not automatically become outer-frame facts.

## 8. Reader knowledge and suspense

Track reveal order and character knowledge to support:

- mystery fairness
- dramatic irony
- suspense
- withheld information
- retrospective reinterpretation
- spoiler-aware summaries and editorial review

Phase 4.2 makes this foundation explicit for authored knowledge and reader reveals: character
knowledge records story-point beliefs and reader reveals anchor claims to committed manuscript
blocks. Reveal order remains separate from story chronology, staleness fails closed, and no spoiler
scoring or automatic propagation is added.

## 9. Visualizations

Provide:

- multiple timeline lanes
- branching timeline graphs
- reverse-order views
- nested narrative trees
- event dependency graphs
- plotline participation matrices
- character movement and knowledge timelines

Users must be able to filter by character, location, frame, timeline, branch, plotline, and manuscript range.

## 10. Acceptance criteria

- An event can have distinct story-time and reveal-time positions.
- Multiple timelines can coexist.
- A branch can diverge without duplicating the entire project.
- Nested-story claims retain their frame.
- Plotlines can span chapters and books.
- Chronology and causality are queried separately.
- Ambiguous temporal constraints remain unresolved rather than fabricated.

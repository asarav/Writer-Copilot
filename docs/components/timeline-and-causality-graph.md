# Component Specification: Timeline and Causality Graph

## Responsibility

Represent temporal constraints and causal relationships independently, then provide query and visualization services.

## Implementation status (Phase 5.2)

The **Narrative structure** tab now provides derived, read-only views over active story records
using `get_story_map` (ADR 0031, schema unchanged at 19).

- **Timeline** displays scenes and events on independent story, reveal, and manuscript axes with
  scope, frame, timeline, and search filters, deterministic rows, status badges, an explicit
  **No order set** group, and scene/event table fallbacks.
- **Story graph** displays active entities and saved entity relationships only. Chronology is not
  converted into causal edges. The note “Only saved relationships are drawn; chronology is not
  treated as cause.” is always visible. Node order is deterministic; keyboard arrows/Home/End and
  Enter work on nodes; connections and a relationship table provide non-canvas alternatives.
- No stored layout, inferred causality, plotline model, timeline drag, or schema change exists.
  Causal edge authoring (TP-004) and independent plotlines (TP-005) remain deferred.

## Event temporal fields

An event may have:

- exact time
- approximate time
- interval
- relative order
- before/after constraints
- simultaneity
- recurring period
- unknown time
- subjective time
- branch/timeline coordinate
- loop iteration
- conflicting claims

No universal timestamp is mandatory.

## Order dimensions

Keep story chronology, reader reveal order, manuscript order, and narrative-frame order separate.

## Causal edge types

causes, enables, prevents, contributes_to, motivates, depends_on, reveals, coincides_with, contradicts, recontextualizes.

## Graph integrity

Causal edges require provenance. Cycles may be valid in time-loop narratives. Do not reject cycles generically. Detect cycles and evaluate them according to the project's declared temporal rules.

## Queries

- events before/after a selected event
- events within a temporal interval
- events revealed before/after a passage
- events in a branch or frame
- causal ancestors and descendants
- events affected by a changed premise
- unresolved temporal contradictions

## Visualization

Implemented in Phase 5.2 for the current native views: story/reveal/manuscript order axes,
frame and timeline filtering, scenes-and-events/scenes/events scope, search, ordered rows with
status badges, missing-order grouping, deterministic story graph with saved relationships,
inspector, record navigation, and accessible table fallbacks. Future work may add parallel
lanes, branch diagrams, reverse-order views, nested-frame trees, plotline filters, and authored
dependency or causal graphs when those data models are approved. No view requires or stores
layout coordinates, and no view infers causality from chronology.

## Acceptance criteria

A valid time loop, parallel timeline, or reverse chronology must not be flagged merely because it violates a simple linear ordering assumption.

For the Phase 5.2 derived views: archived records are excluded; project isolation holds; only
saved relationships are drawn; missing order stays visible under **No order set**; every graph,
timeline, scene, and event item is reachable without an SVG-only canvas; and no stored layout or
schema migration exists.

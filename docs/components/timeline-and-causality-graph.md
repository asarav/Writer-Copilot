# Component Specification: Timeline and Causality Graph

## Responsibility

Represent temporal constraints and causal relationships independently, then provide query and visualization services.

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

Support multiple lanes, parallel timelines, branch diagrams, reverse-order views, nested-frame trees, and dependency graphs. Provide filters by character, location, plotline, and timeline.

## Acceptance criteria

A valid time loop, parallel timeline, or reverse chronology must not be flagged merely because it violates a simple linear ordering assumption.

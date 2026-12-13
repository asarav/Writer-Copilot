# Component Specification: World-State Transition and Consequence Analysis

## Responsibility

Represent changes to locations, organizations, populations, institutions, environments, and world rules as a result of story events.

## Transition model

A transition should record:

- affected entity
- prior state or known baseline
- triggering event
- new state or proposed state
- valid-time interval
- direct/indirect consequence classification
- source evidence
- origin and verification
- affected dependent entities
- uncertainty

## Consequence categories

Physical, environmental, demographic, social, cultural, political, military, economic, institutional, and symbolic/thematic.

## Analysis behavior

Distinguish:

- explicitly stated consequences
- deterministic consequences under author-defined rules
- plausible inferred consequences
- speculative story opportunities

The engine may propose cascading effects but must not silently add them to canon.

## Social response

Model populations as heterogeneous. Responses may differ by faction, class, culture, access to information, incentives, allegiance, and personal history.

## Acceptance criteria

An event can create multiple immediate and delayed state transitions, and the author can inspect, accept, reject, or revise each proposed consequence.

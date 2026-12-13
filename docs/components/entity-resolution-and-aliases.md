# Component Specification: Entity Resolution and Alias Management

## Responsibility

Identify mentions that may refer to the same fictional entity while preserving ambiguity and avoiding destructive merges.

## Inputs

Manuscript passages, extracted mentions, author-entered entities, aliases, narrative context, temporal and frame information.

## Candidate generation

Use names, aliases, titles, pronouns/coreference candidates, local context, relationship context, and timeline constraints to propose entity matches.

## Resolution states

- unresolved mention
- candidate match
- confirmed match
- confirmed new entity
- ambiguous among multiple entities
- rejected match

## Rules

- Never merge entities solely because names are similar.
- Support identical names for different entities.
- Support one entity with multiple names, titles, disguises, or identities.
- Support identity revelations over time.
- Preserve narrative-frame distinctions (e.g. a legend's character versus an actual person).
- Allow the author to split a previously merged identity.
- Track aliases with validity intervals where names change over time.

## UI

Present candidates with supporting context, confidence explanation, and actions. Bulk resolution may be offered only when confidence and user intent are clear.

## Acceptance criteria

The system can represent aliases, pseudonyms, mistaken identity, hidden identity, and same-name entities without forcing premature resolution.

# Component Specification: Entity Resolution and Alias Management

## Responsibility

Identify mentions that may refer to the same fictional entity while preserving ambiguity and avoiding destructive merges.

## Platform scope

Writer Copilot is a desktop application for power-user writers. This component is designed for a
desktop window. Mobile and phone-width layouts, touch-first or phone-specific UI, and mobile
runtime support are out of scope and are not defects. A 760×900 check is a small desktop window
check, not a mobile target. Dialogs and drawers must remain usable in a small desktop window.

## Inputs

Manuscript passages, extracted mentions, author-entered entities, aliases, narrative context, temporal and frame information.

## Candidate generation

Use names, aliases, titles, pronouns/coreference candidates, local context, relationship context, and timeline constraints to propose entity matches.

Phase 3.1 starts with deterministic exact name and alias matching in committed revisions. It does not
use pronouns, coreference, inference, or a model. Matching is case-insensitive, compares normalized
whitespace, requires alphanumeric boundaries, and takes the longest match. Same-name entities and
shared aliases produce one mention with several candidates. Nothing is auto-confirmed or merged.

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

Phase 3.1 adds a Mentions tab with status counts, document and status filters, load more, and rows
that show the highlighted excerpt and candidate kind and description. A single candidate confirms
in one action; several candidates open a radio dialog. Archived candidates stay visible and cannot
be confirmed. Rejection asks for confirmation and is final in this slice. Open source selects the
surface in the committed revision; a back action restores the queue filters.

## Acceptance criteria

The system can represent aliases, pseudonyms, mistaken identity, hidden identity, and same-name entities without forcing premature resolution.

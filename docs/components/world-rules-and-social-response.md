# Component Specification: World Rules and Social Response

- **Requirements:** WW-001, WW-002, PR-006
- **Decision:** [ADR 0028](../adr/0028-world-rules-and-social-responses.md)
- **Plan:** [Phase 4.4](../planning/phase-4.4-plan.md)
- **Status:** delivered; schema version 17

## Responsibility

Store author-entered scoped world rules with exceptions and interpretations, faction or social
responses to events, and advisory consistency notes. Everything is local, deterministic, audited,
and editable; suggestions never change records, and exceptions are valid canon rather than
violations.

## Entry points

1. **Project dialog → World rules** tab, immediately after **Narrative structure**.
2. **Scenes & events → Events → Event record → Social responses**, immediately after **World
   consequences**.
3. **Entities → organization, location, group, or institution record → Social responses**,
   read-only list where the entity is responder or parent, with **Add response**.
4. A subtle advisory **Rule note** on World state history and World consequences cards.

## Rules tab

Header has **Add rule** and helper text stating that rules are author-entered and suggestions are
advisory only. Status filter chips (`All`, `Unreviewed`, `Confirmed`, `Rejected`, `Deferred`,
`Superseded`) show independent counts and `aria-pressed`; the filter bar stays sticky while the
rule list scrolls so it remains reachable after nested exception or interpretation saves; an
empty filtered result shows **No world rules match this filter** and **Show all statuses**.
Long rule, exception, interpretation, and shared dialogs cap their height to the viewport and
scroll internally at small desktop heights such as 1280×800.

Rule cards show title, statement, kind, scope (global, entity name, or custom scope text),
certainty, frame, optional timeline, optional valid labels, review badge, author provenance, and
actions: Edit, Confirm, Reject, Defer, Supersede confirmation, Archive confirmation, Add
exception, Add interpretation, and Attach evidence. Exceptions list description, optional entity
/event, valid labels, and Edit/Archive actions. Interpretations list label, interpretation,
optional source entity, certainty, and Edit/Archive actions. Evidence shows shared evidence cards
with stale warnings, source jumps, and removal. Archived lists omit archived children; archived
or superseded rules are read-only and explain why.

### Rule dialog

Fields: title, statement, kind, scope, scope entity (shown only for entity scope), custom scope
text (shown only for custom scope), frame, optional timeline, certainty, valid from, valid to.
The dialog opens with `staleTime: 0`, disables selects until options load, focuses the first
field, validates scope combinations, shows inline `role="alert"` errors, saves with
`Ctrl/Cmd+Enter`, and returns focus to the trigger on cancel/Escape. It never overwrites records
unless the author submits.

### Exception and interpretation forms

Inline forms below the rule require description (exception) or label plus interpretation
(interpretation), with optional active entity/event or source entity, certainty (interpretation),
and valid labels (exception). They disable submit while invalid, show inline alerts, and reset
the parent rule to `unreviewed` on save.

## Social responses

The Event record section lists active responses for the event (or archived event read-only).
Each card shows responder label and optional responder entity, parent entity, stance, certainty,
summary, optional affected population, incentives, information access, valid labels, review
badge, author provenance, evidence with stale warnings and source jumps, and Edit, Confirm,
Reject, Defer, Supersede, Archive, Attach, and evidence removal actions. **Add response**
preselects the event and disables the event selector; frame/timeline default from the event.

The dialog fields are event, frame, optional timeline, responder entity, responder label,
optional parent entity (active organization/location/group/institution), stance, certainty,
summary, optional affected population, incentives, information access, valid from, and valid to.
It follows the same staleTime 0, disabled-until-ready, first-field focus, `Ctrl/Cmd+Enter`,
inline-alert, and focus-return conventions. Organization/location/group/institution records reuse
the read-only card list filtered by responder or parent, with Add response for active records.

## Advisory rule notes

A read-only suggestions query supplies an optional note per rule-based transition:

- `no_matching_rule`: **Rule note** “No active world rule matches this change.”;
- `possible_exception`: **Rule note** “Possible exception: {rule title} has an active exception
  for this change.”

Notes render in a brass/information style with `role="status"`/subtle text, never as an alert or
error, and never block review, edit, or saving. Read failures do not block transition cards.

## States and accessibility

- Loading lines with `aria-live`/busy text; inline error paragraphs with `role="alert"`; empty
  states with plain next steps; filter-empty reset; archived/superseded read-only explanations.
- Every control has a label or accessible name. Tab strip uses roving Arrow/Home/End focus.
  Archive and supersede confirmations trap focus, Escape closes the top dialog, and focus returns
  to the originating action or card.
- Layouts fit 1440×1000, 1280×800, and 760×900 without horizontal overflow; the eight tab labels
  wrap cleanly at 760; text stays at or above 10 px; colors meet WCAG AA.

## Commands and modules

Rust: `domain/world_rules.rs`, `dto/world_rules.rs`, `application/world_rules.rs`,
`domain/social_responses.rs`, `dto/social_responses.rs`, `application/social_responses.rs`.
Frontend: `features/workspace/world-rules-*.tsx`, `social-responses-*.tsx`, and browser mock
`lib/mock/world-rules.ts` and `lib/mock/social-responses.ts`. Eighteen commands total; see
[Phase 4.4 plan](../planning/phase-4.4-plan.md).

## Acceptance criteria and tests

- Rules can be created, filtered, reviewed, edited, superseded, archived, and linked to evidence;
  exceptions and interpretations reset parent review and refuse archived/superseded parents.
- Social responses support multiple factions per event, responder/parent links, review and
  evidence, appear on event and entity records, and stay read-only when archived.
- Advisory notes appear only for matching active rule-based transitions, never block, and never
  mutate records.
- Rust, mock parity, RTL, Playwright, and axe tests cover all states at three desktop sizes with
  no page errors, external requests, or unrelated record changes.

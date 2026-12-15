# ADR 0028: Scoped world rules, exceptions, factions, and social responses

- **Status:** accepted
- **Date:** 2026-12-15
- **Requirements:** WW-001, WW-002, PR-006
- **Related:** [ADR 0013](0013-narrative-entity-and-evidence.md),
  [ADR 0015](0015-narrative-frames-and-time.md),
  [ADR 0017](0017-world-records.md),
  [ADR 0027](0027-world-state-transitions-and-consequences.md)

## Context

Phase 4.3 records author-entered world state transitions and event consequences. Those records
say what changed, but not which reusable rule made a change plausible, which exceptions apply, or
how a faction or population responds. WW-001 asks how world state changes; WW-002 asks for
politics, economy, and social response; PR-006 requires uncertainty and ambiguity to stay
representable.

Automatic simulation, generative inference, rule engines that write canon, and contradiction
blockers are not acceptable in Phase 4. Every record is an author-entered, local, deterministic,
audited note. Consistency suggestions must remain advisory: the author decides what is canon, and
a suggestion never writes, blocks, reorders, or repairs another record.

## Decision

Add schema version 17 with six tables and eighteen IPC commands. Rules, exceptions,
interpretations, social responses, and their evidence are separate authored records. Transitions
from Phase 4.3 keep their meaning and are not rewritten.

### World rules

`world_rules` stores:

- `id`, `project_id`;
- required `title` trimmed up to 200 characters and `statement` trimmed up to 4,000 characters;
- `kind`: `physical`, `magical`, `supernatural`, `technological`, `legal`, `social`, `cultural`,
  `economic`, `religious`, or `other`;
- `scope`: `global`, `entity`, or `custom`; `entity` requires an optional active scope entity that
  is present and valid, `custom` requires non-empty scope text, and `global` stores neither;
- required active `frame_id`, optional active `timeline_id`;
- optional `valid_from` and `valid_to` labels up to 200 characters;
- `certainty`: `certain`, `likely`, `possible`, `speculative`, or `disputed`;
- `review_status`, `review_note`, `reviewed_at`, `archived_at`, `created_at`, `updated_at`.

Editing resets review to `unreviewed` and clears the note and time. `superseded` is terminal for
edit, review, and child or evidence changes. Archived rules leave active lists and cannot change.

`world_rule_exceptions` stores a rule reference, required `description` up to 4,000 characters,
optional active scope entity, optional active event, optional valid labels, archive time, and
timestamps. `world_rule_interpretations` stores a rule reference, required `label` up to 200
characters, required `interpretation` up to 4,000 characters, optional active source entity,
certainty, archive time, and timestamps. Exception and interpretation writes validate the parent
rule, reject archived or superseded parents, reset the parent's review to `unreviewed`, and audit
the write.

`world_rule_evidence` joins shared evidence anchors to rules with a unique pair, cascading cleanup,
and an evidence index. Exceptions and interpretations are reviewed with their parent rule rather
than with separate review columns.

### Social responses

`social_responses` stores a response to a story event by a faction, group, population, or other
responder:

- `id`, `project_id`;
- required active `event_id` and `frame_id`, optional active `timeline_id`;
- optional active `responder_entity_id` plus a required `responder_label` up to 200 characters;
- optional active `parent_entity_id` that must be an organization, location, group, or institution;
- `stance`: `supportive`, `opposed`, `cautious`, `divided`, `opportunistic`, or `neutral`;
- required `summary` up to 4,000 characters;
- optional `affected_population` up to 200 characters, `incentives` up to 1,000 characters, and
  `information_access` up to 1,000 characters;
- optional active `valid_from` and `valid_to` labels up to 200 characters;
- `certainty`: `certain`, `likely`, `possible`, `speculative`, or `disputed`;
- `review_status`, `review_note`, `reviewed_at`, `archived_at`, `created_at`, `updated_at`.

`social_response_evidence` mirrors the rule evidence join. Editing resets review, `superseded`
is terminal, archived rows lock, and writes audit, isolate projects, and leave manuscript text,
transitions, static profiles, and other records unchanged.

### Advisory suggestions

`list_world_rule_suggestions` is read-only. It inspects active transitions with rule-based
(`deterministic`) basis in the project, optionally filtered by entity or event. It matches active
non-rejected rules in the same project by frame, compatible timeline (wildcard or equal), overlap
of optional valid-time labels, and scope (`global`, affected entity for `entity`, or authored
`custom` scope). It returns only two advisory notes:

- `no_matching_rule`: the rule-based transition has no active matching rule;
- `possible_exception`: a matching rule has an active exception compatible with the transition's
  entity, event, and validity.

Exceptions stay valid author records. A note is informational, never an error, violation,
blocker, or automatic change. Transitions without a note, hypothesis/explicit transitions, and
rules with matching exceptions produce no warning. Suggestions are recomputed on read and are
not stored.

### Commands and storage

Commands: `list_world_rules`, `save_world_rule`, `review_world_rule`, `archive_world_rule`,
`save_world_rule_exception`, `archive_world_rule_exception`, `save_world_rule_interpretation`,
`archive_world_rule_interpretation`, `link_world_rule_evidence`, `unlink_world_rule_evidence`,
`list_social_responses`, `save_social_response`, `review_social_response`,
`archive_social_response`, `link_social_response_evidence`, `unlink_social_response_evidence`,
and `list_world_rule_suggestions`.

Migrations use `0017_world_rules_and_social_responses.sql` with a v16→v17 backup test, checks,
restrictive foreign keys for parents, cascading evidence joins, and indexes on project/scope/kind/
frame/timeline and response event/responder/parent. Shared orphan-evidence cleanup and evidence
loaders include both new join tables. Browser-mock parity lives in `lib/mock/world-rules.ts` and
`lib/mock/social-responses.ts`.

## UI consequences

- The Project dialog adds **World rules** immediately after **Narrative structure**. It has Add
  rule, status filter chips with counts and a reset empty state, rule cards with kind, scope,
  certainty, frame/timeline/valid labels, review, statement, author provenance, exceptions,
  interpretations, evidence, review/archive/edit actions, and inline add/edit for exceptions and
  interpretations.
- The Event record adds **Social responses** after **World consequences**. It supports multiple
  responses and factions, responder and parent, stance, certainty, summary, affected population,
  incentives, information access, valid labels, review, evidence, and source jumps.
- Organization, location, group, and institution records show read-only social responses where
  the entity is responder or parent, with Add response.
- World state history and consequence cards show a subtle advisory **Rule note** from suggestions
  styled as information, not as an error.

## Alternatives considered

- **Evaluate rules and write consequences automatically.** Rejected: it would violate PR-002 and
  author canon control, and would make audited history depend on hidden evaluation order.
- **Block or mark transitions as violations.** Rejected: exceptions and uncertainty are valid
  author canon (PR-006); suggestions must stay advisory.
- **Store suggestions in a table.** Rejected: they are deterministic read models over active
  records and would need invalidation and migration without adding author value.
- **Thread exceptions and interpretations into separate review queues.** Rejected: they qualify a
  parent rule; parent review reset and archive locks keep one review decision per rule.

## Consequences

- Schema version becomes 17; earlier migrations stay untouched.
- Rules and social responses are local, deterministic, authored, reviewed, and audited; no
  simulation, generative engine, automatic canon change, or model call exists.
- Eighteen commands and five new DTO groups expand generated contracts. Mock, RTL, Playwright,
  and axe tests cover rules, exceptions, interpretations, responses, suggestions, archived and
  superseded locks, three desktop sizes, and no external requests.
- Later phase work can add richer rule matching or simulations only with a new decision; this
  slice's advisory notes remain read-only.

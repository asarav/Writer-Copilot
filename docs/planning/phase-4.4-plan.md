# Phase 4.4 Plan: Scoped World Rules, Exceptions, Factions, and Social Response

- **Status:** delivered; schema version 17, ADR 0028, eighteen commands, World rules tab, Social responses, tests, accessibility, and delivery docs
- **Date:** 2026-12-15
- **Requirements:** WW-001, WW-002, PR-006
- **Decision:** [ADR 0028](../adr/0028-world-rules-and-social-responses.md)
- **Component:** [World rules and social response](../components/world-rules-and-social-response.md)

## Goal

Let the author record reusable scoped world rules, their exceptions and interpretations, and
faction or social responses to story events. Everything is local, deterministic, authored,
reviewed, and audited. Consistency suggestions are advisory and never change records. No
simulation, generative engine, automatic canon change, or model call exists.

## Scope

- Schema version 17: `world_rules`, `world_rule_exceptions`, `world_rule_interpretations`,
  `world_rule_evidence`, `social_responses`, and `social_response_evidence`, with v16→v17
  backup, upgrade, constraint, and migration tests.
- Rust domain, DTO, application rules and tests for rules, exceptions, interpretations, social
  responses, evidence, and advisory suggestions; eighteen Tauri commands; regenerated contracts.
- Browser mock modules `lib/mock/world-rules.ts` and `lib/mock/social-responses.ts`, load
  migration from schema 16, router wiring, query keys, invalidation, and parity tests.
- Project dialog **World rules** tab after **Narrative structure**; Event record **Social
  responses** after **World consequences**; read-only social responses on organization, location,
  group, and institution records; advisory **Rule note** on transition cards.
- RTL, Playwright, and axe coverage, docs, delivery, commits, push, and five green CI jobs.

## Non-goals

No simulation, automatic rule evaluation that writes canon, generative text, contradiction
blockers, semantic matching, rule scheduling, maps or graphs, cross-project sharing, restore for
archived records, or changes to manuscript text and earlier records. Exceptions remain valid and
are never violations or blockers.

## Data model

`world_rules`: `id`, `project_id`, `title` (≤200), `statement` (≤4000), `kind` (`physical`,
`magical`, `supernatural`, `technological`, `legal`, `social`, `cultural`, `economic`,
`religious`, `other`), `scope` (`global`, `entity`, `custom`), optional active
`scope_entity_id`, optional `scope_custom_text` (required for custom, absent otherwise),
required active `frame_id`, optional active `timeline_id`, optional valid labels (≤200),
`certainty` (`certain`, `likely`, `possible`, `speculative`, `disputed`), `review_status`,
`review_note`, `reviewed_at`, `archived_at`, `created_at`, `updated_at`.

`world_rule_exceptions`: `id`, `project_id`, `rule_id`, `description` (≤4000), optional active
`scope_entity_id`, optional active `event_id`, optional valid labels, `archived_at`,
`created_at`, `updated_at`.

`world_rule_interpretations`: `id`, `project_id`, `rule_id`, `label` (≤200), `interpretation`
(≤4000), optional active `source_entity_id`, `certainty`, `archived_at`, `created_at`,
`updated_at`.

`social_responses`: `id`, `project_id`, required active `event_id` and `frame_id`, optional
active `timeline_id`, optional active `responder_entity_id`, required `responder_label` (≤200),
optional active `parent_entity_id` (organization, location, group, or institution), `stance`
(`supportive`, `opposed`, `cautious`, `divided`, `opportunistic`, `neutral`), `summary` (≤4000),
optional `affected_population` (≤200), `incentives` (≤1000), `information_access` (≤1000),
optional valid labels, `certainty`, `review_status`, `review_note`, `reviewed_at`, `archived_at`,
`created_at`, `updated_at`.

Both evidence join tables store unique parent/evidence pairs with cascading cleanup and evidence
indexes. Shared orphan cleanup and evidence loaders cover both. Restrictive foreign keys protect
parents. Indexes cover project, rule, scope entity, frame/timeline, event, responder, and parent.

## Validation and state rules

- Trim, bound, and reject control characters (except line breaks/tabs) in text; labels follow the
  shared optional-label rule and review notes the shared review-note rule.
- Enforce scope combinations, active same-project targets, frame and optional timeline, parent
  entity kinds for social responses, enums, and required fields.
- Editing a rule or response resets review to `unreviewed` and clears note/time. `superseded` is
  terminal for edit, review, child, and evidence changes. Archived rows lock.
- Exception and interpretation mutations lock archived or superseded parents and reset parent
  review; every write audits, isolates projects, and leaves manuscript and unrelated records
  unchanged.
- Advisory `list_world_rule_suggestions { entityId?, eventId? }` reads active rule-based
  transitions and active non-rejected rules matched by frame, timeline compatibility, valid-label
  overlap, and scope, and returns only `no_matching_rule` or `possible_exception` notes.

## Commands

Rules and children: `list_world_rules`, `save_world_rule`, `review_world_rule`,
`archive_world_rule`, `save_world_rule_exception`, `archive_world_rule_exception`,
`save_world_rule_interpretation`, `archive_world_rule_interpretation`, `link_world_rule_evidence`,
`unlink_world_rule_evidence`.

Social responses: `list_social_responses { eventId?, entityId? }`, `save_social_response`,
`review_social_response`, `archive_social_response`, `link_social_response_evidence`,
`unlink_social_response_evidence`.

Suggestions: `list_world_rule_suggestions { entityId?, eventId? }` → `WorldRuleSuggestion[]`.

## UI

### Project dialog: World rules tab

Insert **World rules** immediately after **Narrative structure**; the tab row wraps at 760 and
keeps roving Arrow/Home/End focus and accessible tab counts. The tab contains **Add rule**,
status filter chips with independent counts and a reset empty state, and rule cards showing
kind, scope, certainty, frame/timeline/valid labels, review badge, statement, author provenance,
exceptions, interpretations, evidence with stale/source handling, and review, archive, edit, add
exception, add interpretation, and evidence actions. Exceptions and interpretations use inline
add/edit forms. Archived and superseded rules are read-only.

Dialogs use Phase 4.3 conventions: `staleTime: 0`, selects disabled until options are ready,
first-field focus, `Ctrl/Cmd+Enter`, inline `role="alert"` errors, focus return, archive lock,
and usable layouts at 1440×1000, 1280×800, and 760×900.

### Event record: Social responses

Add **Social responses** after **World consequences** in the Event record. It supports multiple
responses and factions, responder entity or free-text label, parent organization/location/group/
institution, stance, certainty, summary, affected population, incentives, information access,
valid labels, review, evidence, and source jumps. **Add response** preselects the event and
disables the event selector. Archived events keep responses read-only.

### Entity records

Organization, location, group, and institution records show read-only social responses where
the entity is responder or parent, with **Add response** for active entities.

### Transition cards

World state history and consequence cards show a subtle advisory **Rule note** from suggestions,
styled as information with information/brass tone, not as an error or blocker.

## Tests and verification

- Rust migration, backup, constraint, validation, scope, review reset, terminal supersede,
  archive lock, child mutation, evidence cleanup, ordering, list filters, suggestions, project
  isolation, audit, and no-unrelated-mutation tests.
- Contract freshness and browser-mock parity tests in `world-rules.test.ts` and
  `social-responses.test.ts`.
- RTL for rules, exceptions, interpretations, responses, filters, focus, read-only, and
  suggestions; Playwright `world-rules.spec.ts` and `social-responses.spec.ts`; extended
  `world-transitions.spec.ts`, tab, and keyboard specs; axe for rules tab and social surfaces and
  dialogs at 1440×1000, 1280×800, and 760×900; no console errors or external requests.
- Gates: `pnpm check`, `pnpm contracts:check`, `pnpm build`, `cargo test --workspace`,
  `pnpm test:web`, `pnpm test:e2e`, `pnpm test:a11y`, `git diff --check`.

## Documentation and delivery

Update data model, world-state and narrative/writing-studio component specs, roadmap,
traceability (WW-001, WW-002, PR-006), deferred work, handoff, README, CHANGELOG, WORKLOG,
`AGENTS.md` + `pnpm agents:sync`. Commit slices, push `main`, verify five CI jobs green, and delete
temporary audit files. No PR or merge.

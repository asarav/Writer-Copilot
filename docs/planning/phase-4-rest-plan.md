# Phase 4 Rest — Outline

Phase 4 turns the confirmed narrative records from Phases 2 and 3 into an author-entered
understanding of characters, knowledge, and a changing world. Every slice is local, deterministic,
and evidence-backed. No slice adds a model provider, an external request, or automatic canon
changes. Each slice needs its own execution plan, ADR, schema migration when it stores new data,
and Rust, mock, Vitest, Playwright, and accessibility coverage.

Phase 4.1 is delivered in [`phase-4.1-plan.md`](phase-4.1-plan.md): schema 14, ADR 0025,
character profiles, and time-varying character states in the Entities drawer. Phase 4.2 is
delivered in [`phase-4.2-plan.md`](phase-4.2-plan.md) with ADR 0026 and schema 15. Phase 4.3 is
delivered in [`phase-4.3-plan.md`](phase-4.3-plan.md) with ADR 0027 and schema 16. Phase 4.4 is
delivered in [`phase-4.4-plan.md`](phase-4.4-plan.md) with ADR 0028 and schema 17. Phase 4.5 is
delivered in [`phase-4.5-plan.md`](phase-4.5-plan.md) with ADR 0029 and schema 18. Phase 4 is
complete.

| Slice | Outcome                                                                                      | Requirements                      | Decision | Schema | Depends on     |
| ----- | -------------------------------------------------------------------------------------------- | --------------------------------- | -------- | ------ | -------------- |
| 4.1   | Enduring character profiles and time-varying states linked to events/frame/timeline/evidence | CH-001, CH-002, CH-003 foundation | ADR 0025 | 0014   | Phase 2.4, 2.5 |
| 4.2   | Character knowledge, misconceptions, and reader reveal boundaries                            | NI-006, CH-001                    | ADR 0026 | 0015   | 4.1            |
| 4.3   | World state transitions and event consequences with author review                            | WW-001, WW-002                    | ADR 0027 | 0016   | 4.1            |
| 4.4   | Scoped world rules, exceptions, factions, and social response                                | WW-002, PR-006                    | ADR 0028 | 0017   | 4.3            |
| 4.5   | Author-entered themes, messages, emotional architecture, and canon workflows                 | SM-001, SM-002, SM-003, NI-008    | ADR 0029 | 0018   | 4.1–4.4        |

## 4.1 Character profiles and states

Delivered in [`phase-4.1-plan.md`](phase-4.1-plan.md) with [ADR 0025](../adr/0025-character-profiles-and-states.md),
schema version 14, and [character profiles](../components/character-profiles.md).

### Goal

Let the author record who a character is across the story, separate enduring personality from
temporary emotional, physical, social, goal, or belief states, tie state changes to events and
story time, and cite manuscript passages for behavior and speech.

### Scope

- one author-editable profile per character entity with summary, temperament, values,
  motivations, fears, strengths, weaknesses, behavior patterns, speech profile, physical
  expression, and social behavior;
- multiple time-varying character states with kind, label, details, required active frame,
  optional active timeline and event, optional time label and valid-from/valid-to labels;
- shared evidence anchors for both profiles and states with duplicate protection, stale
  warnings, source jumps, and safe unlink cleanup;
- archive for states, edit until archived, and audit events for all writes;
- the **Character profile** and **States over time** sections in the Entities drawer for
  character entities only.

Out of scope for 4.1: character arcs as first-class records, derived or model-generated traits,
knowledge tracking, speech generation, automatic state changes from events, world transitions,
and continuity checks over states.

### Exit criteria

- Two characters cannot share one profile row; every profile belongs to an active character entity.
- States appear in stable time order, keep their event/frame/timeline links, and survive reloads.
- Evidence links use the shared evidence table, mark stale anchors without re-anchoring, and do not
  delete evidence still linked to another record.
- A scan or write never edits facts, scenes, events, world profiles, frames, timelines, or
  manuscript text.
- Rust, mock, Vitest, Playwright, and axe coverage pass at 1440×1000, 1280×800, and 760×900.

## 4.2 Character knowledge and reader reveal boundaries

Delivered in [`phase-4.2-plan.md`](phase-4.2-plan.md) with
[ADR 0026](../adr/0026-character-knowledge-and-reveal-boundaries.md) and the
[character knowledge component](../components/character-knowledge-and-reveals.md).

### Goal

Track what each character knows, believes, suspects, misunderstands, or conceals at a story
point, and what the reader has been shown.

### Scope

- author-entered knowledge states with knower, claim, stance (`knows`, `believes`, `suspects`,
  `misunderstands`, `conceals`), accuracy marker, required active frame, optional active
  timeline and source event, time and validity labels, review reset and terminal supersede,
  archive, and shared evidence;
- reader reveals keyed to committed block anchors with snapshot excerpts, fail-closed staleness,
  explicit re-anchoring only through edit, and exact normalized-claim matching to knowledge;
- review and correction workflows; deterministic conflicting knowledge stays visible and
  reviewable;
- no model inference, no spoiler detection scoring, and no automatic knowledge propagation.

### Dependencies

- 4.1 character identity and state model.
- Phase 3.4 revision anchors and stale handling.
- Phase 2.3 frames and timelines.

### Exit criteria

- Knowledge can differ by character and story point without contradiction, and conflicts stay
  visible for author review.
- Every knowledge record shows its evidence or explicit author provenance.
- Reader reveals list in manuscript order and match knowledge only by exact normalized claim.
- A stale source fails closed and never silently moves; editing requires explicit re-anchoring.

## 4.3 World state transitions and consequences

Delivered in [`phase-4.3-plan.md`](phase-4.3-plan.md) with
[ADR 0027](../adr/0027-world-state-transitions-and-consequences.md), schema version 16, and the
[world-state transition component](../components/world-state-transition.md).

### Goal

Represent changes to locations, organizations, populations, institutions, environments, and
world rules caused by story events, with explicit author control over canon.

### Scope

- transition records with affected entity, prior state baseline, triggering event, new state,
  valid-time labels, consequence category, direct or indirect marker, uncertainty, and evidence;
- immediate and delayed transitions linked to one event;
- review states for proposed consequences; confirmed records are author canon only;
- explicit consequences, author-defined deterministic consequences, and hypotheses remain
  visually distinct; no simulation or automatic cascading writes;
- no map or graph visualization in this slice.

### Dependencies

- 4.1 state patterns and Phase 2.5 static world profiles.
- Phase 2.4 events, scenes, and evidence.
- ADR for transition storage and consequence provenance.

### Exit criteria

- One event can cite multiple immediate and delayed transitions.
- The author can confirm, reject, or revise each proposed transition; rescans never overwrite
  confirmed canon.
- Historical state for an entity at a story time can be listed without changing static profiles.

## 4.4 World rules, exceptions, and social response

### Goal

Let the author define scoped world rules and heterogeneous social or institutional responses
without reducing groups to a single opinion.

### Scope

- scoped rules with exceptions, historical changes, and competing interpretations;
- group or faction response records linked to events, with affected population, stance,
  incentives, and information access;
- consistency suggestions only, never automatic violations or canon changes;
- no probabilistic simulation or generative consequence engine.

### Dependencies

- 4.3 transitions and Phase 2.5 organizations and locations.
- ADR for rule scope and exception storage.

### Exit criteria

- Rules can be scoped and have exceptions without flagging valid exceptions as errors.
- Multiple perspectives and internal factions are representable in structured records.
- Responses cite evidence or explicit author provenance.

## 4.5 Meaning, emotion, and canon workflows

Delivered in [`phase-4.5-plan.md`](phase-4.5-plan.md) with [ADR 0029](../adr/0029-meaning-and-canon.md),
schema version 18, and [meaning and canon review](../components/meaning-and-canon.md).

### Goal

Capture author intent about themes, messages, tone, and emotional architecture, and consolidate
author-confirmed canon workflows across narrative records.

### Scope

- author-entered themes, motifs, thematic statements, tonal intent, and emotional beats linked
  to scenes, events, or chapters, with evidence;
- evolution over the manuscript and explicit uncertainty;
- a canon review summary over records that are unreviewed, stale, or contradictory, reusing
  existing review dialogs and queues where possible;
- no model interpretation until Phase 6; no automatic theme detection.

### Dependencies

- 4.1–4.4 records and evidence.
- Existing review queue conventions from ADR 0023.

### Exit criteria

- Author intent is clearly separated from model interpretation.
- Canon status is visible per record without creating a second write path.
- The author can reach source passages from every canon review item.

## Cross-phase rules

- Author-entered data is distinct from derived data; no AI or model writes canon directly.
- Every state, knowledge record, transition, and rule cites evidence or explicit author entry and
  fails closed on stale anchors.
- Time-varying records carry frame and timeline context and optional valid-time labels.
- Review decisions survive rescans and regenerate safely.
- No Phase 4 slice adds a model provider, external request, or background network call.

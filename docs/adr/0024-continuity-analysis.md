# ADR 0024: Deterministic continuity analysis

- **Status:** accepted
- **Date:** 2026-12-15
- **Requirements:** NI-002, NI-003, NI-005, NI-008
- **Related:** [ADR 0019](0019-entity-mentions.md), [ADR 0020](0020-scene-and-event-extraction.md),
  [ADR 0021](0021-dialogue-attribution.md), [ADR 0023](0023-shared-review-queue.md)

## Context

Phases 2 and 3 give the author confirmed facts, scenes, and events with narrative frames,
timelines, validity windows, participants, locations, and revision-anchored evidence. Those
records can disagree. Two confirmed facts can give one subject different values for the same
predicate in the same frame and timeline. A linked scene and event can place the same story moment
in different locations. Two events can put one active participant in different places during
overlapping dates.

The author needs a small, local reading aid that points at possible contradictions without
changing canon. A finding must cite both records, show their context and source passages, keep
author decisions through rescans, and fail closed when a source anchor is stale. Phase 3 does not
add a model provider, semantic inference, automatic correction, or automatic merge.

## Decision

Add one derived review table, `continuity_findings`, in schema version 13, and a deterministic
scanner with list and review commands.

### Rules and inputs

All inputs must be author-confirmed and active. No model is used and no fact, scene, event, or
manuscript row is changed by a scan or a review.

1. `factValueConflict`: two confirmed facts on an active subject with the same normalized
   predicate, frame, and timeline label, and different normalized values. Predicates, timeline
   labels, and values are compared after trimming, collapsing whitespace, and lowercasing.
   Entity-valued facts compare the referenced entity ID. When both facts have valid
   `YYYY-MM-DD` validity windows that overlap, the finding is `likely`. If either window is
   missing or unparsable, the finding is `possible`. Disjoint explicit windows are skipped
   because each value can apply at a different time.
2. `sceneEventLocation`: a linked, confirmed, non-archived scene and event in the same frame and
   timeline, both with set locations and different location entities, produce a `likely`
   finding. Archived documents, records, or location entities are skipped.
3. `participantDoubleBooking`: two confirmed, non-archived events in the same frame and timeline
   share an active participant, name different non-null active locations, and have overlapping
   valid `YYYY-MM-DD` validity windows. Missing, invalid, or disjoint windows are skipped. The
   finding is `likely`.

Each finding stores the rule, status, title, plain-language explanation, and two record
references. The fingerprint is deterministic from the rule and the two sorted record references.
It is unique per project.

### States and scan rules

Statuses are `possible`, `likely`, `confirmed`, and `dismissed`. A scan writes only `possible`
or `likely`. A review confirms or dismisses an open finding and is terminal. Reviewed findings are
never changed or deleted by a later scan, even when the underlying records change or disappear.
An unreviewed finding whose fingerprint vanished is deleted; unchanged open findings are left
untouched. Audit events store scan counts and, for resolution, only the finding ID and status.

The list status filter supports `open`, `possible`, `likely`, `confirmed`, and `dismissed`.
Counts ignore the status filter but respect the rule filter. Ordering is stable, with `likely`
before `possible`, then rule and fingerprint.

### Read model and stale behavior

Listing resolves both sides from the live records and reports record kind, title, summary,
frame/timeline labels, and source passages. Fact and event passages come from their evidence
anchors. Scene passages come from the scene's committed block range. Passage staleness is
recomputed on read using the same fail-closed rules as the underlying anchors: archived or
missing documents, newer revisions, missing revisions or blocks, and changed excerpts are stale.
A finding is stale when a cited record is missing, no longer confirmed, or no longer active.
Stale passages remain visible with a warning and cannot be opened as a source jump.

### Sources and UI

Source jumps reuse the shared `SourceOpenHandler`. The shared source opener verifies every
supplied revision ID before jumping, including anchors without character offsets. The **Continuity**
tab lives after Review in the Project dialog. Six tabs wrap at 760×900 while keeping roving
keyboard focus. The toast action returns to the Continuity tab.

## Alternatives considered

- **Recompute conflicts on every list request.** Rejected: author confirmations and dismissals
  must survive rescans, and findings need stable IDs for review and audit.
- **Store findings in a rebuildable search index.** Rejected: search indexes are derived and
  disposable, but author review decisions are not.
- **Correct or merge conflicting records automatically.** Rejected: the author decides what is
  canon, and phase 3 forbids silent changes to facts, scenes, events, or manuscript text.
- **Use model inference for broader contradiction detection.** Rejected for this slice: it adds
  cost, opacity, and privacy questions before deterministic rules are established.
- **Create foreign keys from findings to facts, scenes, and events.** Rejected: the two record
  references are polymorphic, and reviewed findings must survive later archival or edits so the
  stale state stays visible.

## Consequences

- Schema version becomes 13 with migration `0013_continuity_analysis.sql`. No existing migration
  changes.
- Findings are derived review data with immutable snapshots of titles and explanations taken at
  scan time. Live record details and passages are resolved on read.
- A reviewed finding can outlive its cited records and shows a stale state instead of disappearing.
- Three deterministic rules cover a narrow, explainable subset of continuity issues. Semantic
  contradictions, implied facts, flashback ordering, and cross-book continuity remain out of
  scope.
- Rust domain and service tests cover rule edges, filters, counts, reviewed survival, idempotent
  rescans, stale sources, isolation, pagination, and audit. The mock, RTL, Playwright, and axe
  suites cover client parity and the review surface.

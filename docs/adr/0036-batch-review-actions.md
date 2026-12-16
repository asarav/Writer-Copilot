# ADR 0036: Batch review actions

- **Status:** accepted
- **Date:** 2026-12-16
- **Requirements:** NI-008
- **Related:** ADR 0023, ADR 0024

## Context

The shared review queue and continuity findings are reviewed one record at a time. Authors need
triage throughput, but a batch action must not hide which record changed, bypass per-type rules,
or roll back successful decisions when one item fails.

## Decision

- Add `batch_resolve_review_items` for mentions, scene/event proposals, and dialogue, and
  `batch_resolve_continuity_findings` for continuity findings.
- Process one selected item at a time, each in its own transaction. One failure never rolls back
  other items. Return per-item outcomes with status and reason plus summary counts.
- **Reject/Dismiss:** allowed for pending or ambiguous items and open continuity findings using
  the existing terminal rules.
- **Confirm/Confirm finding:** only items the single-record rules can confirm without new author
  input. Mentions and dialogue need an unambiguous candidate; proposals must pass existing
  validation; ambiguous or incomplete items are skipped with a reason.
- Each changed record keeps its normal audit event. Add one `review.batch_resolved` audit event
  with the action, item outcomes, and optional note. No schema change and no second review table.
- UI adds selection checkboxes, select-all-eligible, a confirmation dialog that explains skipped
  types and terminal effects, an optional note, and a results dialog listing updated, skipped,
  and failed items. Selection clears when filters change.

## Consequences

- Mock parity returns the same outcome shape.
- Tests cover eligibility, partial failure, per-item isolation, audit, project isolation, and
  terminal decisions.

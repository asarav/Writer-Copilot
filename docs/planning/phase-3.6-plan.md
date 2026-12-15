# Phase 3.6 plan: continuity analysis

- **Status:** delivered
- **Requirements:** NI-002, NI-003, NI-005, NI-008
- **Depends on:** Phase 3.1 mentions, 3.2 proposals, 3.3 dialogue, 3.4 search, 3.5 review queue
- **Decision:** [ADR 0024](../adr/0024-continuity-analysis.md)
- **Schema:** version 13, migration `0013_continuity_analysis.sql`
- **Platform:** desktop-only power-user UI

## Goal

Point out possible contradictions between author-confirmed facts, scenes, and events, show both
records and their source passages, and let the author confirm or dismiss each finding. Findings
never change canon, and dismissed findings survive rescans.

## Scope

- deterministic comparison of confirmed facts, linked scenes and events, and event participants
  within the same frame and timeline;
- rules: `factValueConflict`, `sceneEventLocation`, and `participantDoubleBooking`;
- statuses `possible`, `likely`, `confirmed`, and `dismissed`, with terminal author review;
- stable fingerprints, idempotent rescans, and reviewed-finding survival;
- counters in scan audit events only; resolution audit events store the finding ID and status
  only;
- two resolved record sides with frame/timeline labels and source passages;
- stale passage warnings, stale finding state, and fail-closed source jumps;
- a Continuity tab after Review in the Project dialog, with six tabs wrapping at 760×900.

Out of scope: model inference, semantic contradictions, implied or missing facts, cross-book
continuity, automatic correction or merge, canon edits, and re-anchoring. Batch review actions
remain deferred.

## Schema 13

Add `0013_continuity_analysis.sql` with `continuity_findings`:

- `id`, `project_id`, `fingerprint`, `rule`, `status`, `title`, `explanation`;
- `record_a_kind`, `record_a_id`, `record_b_kind`, `record_b_id`;
- `review_note`, `created_at`, `updated_at`, `reviewed_at`.

Constraints: valid rule, status, and record kind values; the two record references must be
distinct; `reviewed_at` is set exactly when the status is `confirmed` or `dismissed`. A unique
index covers `(project_id, fingerprint)`. Separate indexes cover status, rule, and both record
references. Findings have no foreign keys to the polymorphic record tables so reviewed findings
survive later record changes and remain visibly stale.

Add a version 12 to 13 upgrade test and a pre-migration backup test.

## Deterministic rules

All inputs must be author-confirmed and active.

- `factValueConflict`: confirmed facts on an active subject, same normalized predicate, frame,
  and timeline label, and different normalized values. An ISO `YYYY-MM-DD` window requires both
  bounds to parse and be ordered. Both valid overlapping windows make the finding `likely`;
  missing or unparsable windows make it `possible`; disjoint explicit windows are skipped.
- `sceneEventLocation`: linked confirmed non-archived scene and event in the same frame and
  timeline, both with set active locations and different location IDs, make a `likely` finding.
- `participantDoubleBooking`: two confirmed non-archived events in the same frame and timeline,
  sharing an active participant, with different non-null active locations and overlapping valid
  ISO windows, make a `likely` finding.

Fingerprints are deterministic from the rule and sorted record references. Titles and
explanations are plain-language snapshots stored at scan time.

## Service

Add `application/continuity.rs` and domain rule code in `domain/continuity.rs`.

- `scan_continuity`: load records, then use one write transaction. Keep confirmed and dismissed
  rows untouched. Insert new open findings, update only changed open findings, and delete
  unreviewed findings whose fingerprint vanished. Write counts to an audit event only.
- `list_continuity_findings`: filter by rule and status (`open`, `possible`, `likely`,
  `confirmed`, `dismissed`). Counts ignore the status filter but respect the rule filter. Order
  stably with `likely` before `possible`, then rule and fingerprint. Limit 1–100, default 50.
  Build both sides with live record details, frame/timeline labels, and passages from fact or
  event evidence or the scene anchor's revision block range. Recompute passage staleness and
  mark the finding stale when either cited record is missing, unconfirmed, or inactive.
- `resolve_continuity_finding`: confirm or dismiss only from `possible` or `likely`; validate a
  note of at most 1,000 characters; set the review time; terminal. Audit only the finding ID and
  status.

Tests cover rule edges, date parsing and overlap, filters and counts, reviewed survival,
idempotent rescans, stale passages and records, project isolation, pagination, and audit shape.

## Contracts and commands

Add `dto/continuity.rs` with:

- `ContinuityRule`, `ContinuityStatus`, `ContinuityStatusFilter`,
  `ContinuityResolutionAction`, `ContinuityRecordKind`;
- `ContinuityPassage`, `ContinuitySide`, `ContinuityFinding`, `ContinuityFindingCounts`,
  `ContinuityFindingList`;
- `ListContinuityFindingsInput`, `ScanContinuityResult`, `ResolveContinuityFindingInput`.

Add commands `scan_continuity`, `list_continuity_findings`, and `resolve_continuity_finding` to
the service, Tauri commands and handler registration, generated contracts, `CommandMap`, and
query keys. Add `apps/desktop/src/lib/mock/continuity.ts` with full parity and tests. Command
routing stays thin.

## UI

Add a **Continuity** tab after Review in the Project dialog. Files:

- `continuity-model.ts` for labels, filter helpers, and source-target conversion;
- `continuity-view.tsx` for scan feedback, filters, counts, states, and the list;
- `continuity-finding-card.tsx` for both sides, labels, passages, and review actions;
- `continuity-review-dialog.tsx` for the review decision and confirmation.

The scan button gives inline status feedback, not a covering toast. Status chips show
independent counts; the rule filter narrows both counts and results. Cards show rule, status,
title, explanation, both record sides, frame/timeline labels, and passages with **Open source**.
Stale passages show a warning and disable the jump. Passage lists collapse after two entries
with an expand control.

The review dialog shows both sides, source buttons, an optional note, **Confirm finding**, and a
two-step terminal **Dismiss** that explains dismissal survives rescans. It has capped height,
a scrolling body, and a visible footer.

Source jumps reuse `SourceOpenHandler`. The toast action **Back to continuity** reopens the
Project dialog on Continuity. Strengthen shared `openSource` so any supplied revision ID is
checked before jumping, even without character offsets. Keep editorial styling, text at 10 px
or larger, and no horizontal overflow at 1440×1000, 1280×800, and 760×900. Six Project tabs must
stay visible and keyboard-navigable at 760×900 by wrapping while keeping roving focus.

## Tests

- Rust: schema upgrade and backup; domain rule edges; service filters, counts, reviewed
  survival, idempotent rescans, stale sources, project isolation, pagination, audit.
- Mock parity: same rules, fingerprints, statuses, filters, counts, order, staleness, and errors.
- Vitest: continuity helpers, mock parity, tab keys and wrapping, filters, cards, review dialog.
- Playwright `continuity.spec.ts`: scan, filters, both-side source jumps, confirm, dismissal
  survival after rescan, stale source, three window sizes, and no console/page errors or external
  requests.
- Axe: Continuity tab, list, review dialog, and stale state.

## Documentation

Update the ADR index, data model, roadmap, traceability (NI-002, NI-003, NI-005, NI-008),
deferred work, handoff, README, AGENTS with `pnpm agents:sync`, spec index, CHANGELOG, and
WORKLOG. Mark 3.6 delivered in `phase-3-rest-plan.md` and in this plan.

## Commit slices

1. `docs(continuity): plan continuity analysis`
2. `feat(continuity): store and scan confirmed-record conflicts`
3. `feat(desktop): add continuity review tab`
4. `test(continuity): cover rules, review, sources, and accessibility`
5. `docs(continuity): mark continuity analysis delivered`

## Gates

`cargo test --workspace`, workspace clippy with `-D warnings`, `pnpm check`,
`pnpm contracts:check`, `pnpm build` (main under 500 kB, mock in its own chunk),
`pnpm test:e2e`, `pnpm test:a11y`, `git diff --check`, and a browser audit at all three window
sizes. After 3.6, Phase 3 is complete. Next: plan Phase 4 character and world state foundations.
Batch review actions and any remaining mock-module extraction stay in the deferred register with
explicit triggers. No pull request or merge.

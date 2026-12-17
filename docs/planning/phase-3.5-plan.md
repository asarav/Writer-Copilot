# Phase 3.5 plan: shared review queue

- **Status:** delivered
- **Requirements:** NI-003, NI-007, NI-008
- **Depends on:** Phase 3.1 mentions, Phase 3.2 proposals, Phase 3.3 dialogue, Phase 3.4 search
- **Decision:** [ADR 0023](../adr/0023-shared-review-queue.md)
- **Schema:** version 12, no migration
- **Platform:** desktop-only power-user UI

## Goal

Give the author one place to find and review derived narrative records. The queue shows mentions,
scene proposals, event proposals, and dialogue attributions together, with shared status words,
independent counts, document and age filters, exact source jumps, and the existing review dialogs.

## Scope

- read-model queue over `entity_mentions`, `scene_proposals`, `event_proposals`, and
  `dialogue_attributions`;
- shared statuses `needs_review`, `ambiguous`, `confirmed`, and `rejected`;
- filters for kind, status, document, and age;
- counts independent of the active status filter;
- stable order by document, block, character start, kind, and ID;
- full type-specific payloads so the existing review dialogs open directly;
- confirm, correct, reject, note, and source jump through the existing commands;
- current revisions of active documents only;
- no schema change, no automatic acceptance, no model call, no manuscript change.

Out of scope: batch actions, cross-record review, saved queue views, semantic grouping, and review
of author-entered facts or relationships. Batch actions are deferred until their audit and
per-type confirmation rules are designed.

## Contract

Add `dto/review_queue.rs`:

- `ReviewQueueKind` (`mention`, `scene`, `event`, `dialogue`);
- `ReviewQueueStatus` (`needs_review`, `ambiguous`, `confirmed`, `rejected`);
- `ReviewQueueInput` with `kinds`, `status`, `documentId`, `olderThanDays`, `limit`, `offset`;
- `ReviewQueueItem` with shared fields plus optional `mention`, `proposal`, and `dialogue`;
- `ReviewQueueCounts` with `needsReview`, `ambiguous`, `confirmed`, `rejected`;
- `ReviewQueueResponse` with `items`, `total`, `limit`, `offset`, `counts`.

Add one command, `list_review_queue`, to the Tauri handler, `CommandMap`, query keys, and the
browser mock. No new write command.

## Service

Add `application/review_queue.rs`.

- Normalize the four source tables in one `UNION ALL` query.
- Join documents and revisions; require `revision_id = documents.current_revision_id` and
  `documents.status = 'active'`.
- Apply kind, document, and age filters before counting.
- Compute counts with the status filter removed.
- Apply the status filter, order, limit, and offset for the page.
- Load the full type-specific record for each page item through new read-only getters on the
  existing services.
- Clamp the limit to 1–100; default 50.
- Reject an age filter above 3650 days.

## UI

Add a **Review** tab to the Project dialog, after Mentions.

- Kind chips: All, Mentions, Scenes, Events, Dialogue.
- Status chips: Needs review, Ambiguous, Confirmed, Rejected, with counts.
- Chapter select and age select (Any age, Older than 7 days, Older than 30 days).
- Rows show kind, status, document, revision, block, excerpt, and review note.
- Actions: Open source and Review/View.
- Review opens the existing mention, proposal, or dialogue dialog.
- Source jump uses the existing exact selection request.
- Empty, loading, error, and load-more states.
- The tab stays usable at 1440×1000, 1280×800, and 760×900.

## Tests

- Rust: status mapping, kind/document/age filters, counts independent of status, stable order,
  pagination, archived documents, older revisions, project isolation, and full payloads.
- Mock parity: same filters, counts, order, and payloads.
- Vitest: queue helpers if logic lives in TypeScript.
- Playwright: open the Review tab, filter, open a mention/proposal/dialogue review, confirm or
  reject, source jump, return, and three window sizes.
- Axe: Review tab, rows, and the reused review dialogs.

## Documentation

Update the ADR index, data model, writing studio, roadmap, traceability, deferred work, handoff,
README, AGENTS, spec index, CHANGELOG, and WORKLOG. Run `pnpm agents:sync`.

## Commit slices

1. `docs(review): plan the shared review queue`
2. `feat(review): list derived records in one queue`
3. `feat(desktop): add the shared review tab`
4. `test(review): cover queue filters, actions, and accessibility`
5. `docs(review): mark the shared review queue delivered`

## Gates

`cargo test -p coauthor-core`, workspace clippy with `-D warnings`, `pnpm check`,
`pnpm contracts:check`, `pnpm build`, `pnpm test:e2e`, `pnpm test:a11y`, `git diff --check`, and a
browser review at three window sizes. No pull request or merge.

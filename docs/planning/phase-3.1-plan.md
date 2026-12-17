# Phase 3.1 plan: entity mentions and review queue

- **Status:** delivered
- **Requirements:** NI-001, NI-003, NI-007, NI-008
- **Depends on:** Phase 2.1 entities and aliases, schema version 8
- **Decision gate:** ADR 0019
- **Schema:** version 9
- **Platform:** desktop-only power-user UI
- **Prepared:** 2026-12-14

## Goal

Find exact name and alias mentions in current committed manuscript revisions and give the author a
review queue. This slice is deterministic and local. It does not use NLP, a model, a network, or
automatic merge. The author confirms an existing entity or rejects the mention.

The review queue is the first Phase 3 surface. It gives later scene, event, and dialogue work a
reliable mention base without guessing identity.

## Decisions accepted in ADR 0019

1. Only active entity names and aliases are matched.
2. Matching is case-insensitive, collapses whitespace, respects word boundaries, and prefers the
   longest match.
3. A mention is anchored to one project, document, committed revision, block, and Unicode
   character range.
4. A mention can have several candidates. Same-name entities and shared aliases stay separate.
5. States are `unresolved`, `candidate`, `ambiguous`, `confirmed`, and `rejected`.
6. Only the author confirms. A scan never resolves or merges.
7. Rescans preserve confirmed and rejected decisions.
8. Phase 3.1 does not create an entity from a mention.
9. Every confirmation, rejection, and scan is audited.
10. A shared surface records `(entity_id, match_kind)` for each candidate, so one entity can match
    by name and another by alias.
11. Match offsets are relative to raw top-level block text, not trimmed block text.
12. The excerpt limit is 500 characters. `normalized_surface` allows 800 characters because
    lowercasing can expand a character.
13. A `char_map` ends with a sentinel. Whole-source and word-boundary checks use original
    characters.
14. Source-return filters live in `ProjectDialog`; the dialog stays mounted while closed.
15. Source selection uses a dedicated editor `selectionRequest`, not the find/replace query.
16. Mention DTOs live in `dto/entity_mentions.rs` and are re-exported from `dto/mod.rs`.

## Schema 0009: `0009_entity_mentions.sql`

Add migration `0009_entity_mentions.sql`. Migrations 0001–0008 stay unchanged. A version 8
database is backed up before upgrade.

### `entity_mentions`

| Column                | Rule                                                   |
| --------------------- | ------------------------------------------------------ |
| `id`                  | TEXT primary key, UUIDv7                               |
| `project_id`          | TEXT NOT NULL                                          |
| `document_id`         | TEXT NOT NULL, FK to `documents`, `ON DELETE RESTRICT` |
| `revision_id`         | TEXT NOT NULL, FK to `revisions`, `ON DELETE RESTRICT` |
| `block_index`         | INTEGER NOT NULL, `>= 0`                               |
| `char_start`          | INTEGER NOT NULL, `>= 0`                               |
| `char_end`            | INTEGER NOT NULL, `>= char_start` and `> char_start`   |
| `surface`             | TEXT NOT NULL                                          |
| `normalized_surface`  | TEXT NOT NULL                                          |
| `excerpt`             | TEXT NOT NULL, short context with the surface          |
| `excerpt_start`       | INTEGER NOT NULL, surface start in `excerpt`, `>= 0`   |
| `status`              | TEXT NOT NULL, one of the five review states           |
| `confirmed_entity_id` | TEXT NULL, FK to `entities`, `ON DELETE RESTRICT`      |
| `review_note`         | TEXT NOT NULL DEFAULT `''`                             |
| `created_at`          | TEXT NOT NULL                                          |
| `updated_at`          | TEXT NOT NULL                                          |
| `reviewed_at`         | TEXT NULL                                              |

Constraints:

- Unique `(revision_id, block_index, char_start, char_end)`. This permits the same surface at
  different positions.
- `confirmed` requires `confirmed_entity_id`; every other state requires it to be NULL.
- `reviewed_at` is required for `confirmed` and `rejected`, and NULL for other states.
- `char_end > char_start`.
- `excerpt_start >= 0`, `excerpt_start <= length(excerpt)`, and `excerpt` is trimmed.
- `surface` is limited by validation to 200 characters.
- `normalized_surface` is limited to 800 characters because lowercase expansion can grow it.
- `excerpt` is limited to 500 characters.

Indexes:

- `(project_id, status, updated_at)`
- `(project_id, document_id, revision_id)`
- `(project_id, confirmed_entity_id)` where the entity is not null.

### `mention_candidates`

- `project_id` TEXT NOT NULL.
- `mention_id` TEXT NOT NULL, FK to `entity_mentions`, `ON DELETE CASCADE`.
- `entity_id` TEXT NOT NULL, FK to `entities`, `ON DELETE RESTRICT`.
- `match_kind` TEXT NOT NULL, `name` or `alias`.
- `created_at` TEXT NOT NULL.
- Primary key `(mention_id, entity_id)`.
- Index `(project_id, entity_id)`.

The project database has no `projects` table. Project scope comes from the open manifest and every
query filters on `project_id`; do not add a project foreign key.

If an entity name and an alias have the same normalized text, store `name`.

Candidate reads include `entityArchived`. An archived candidate stays visible for history, but the
UI disables confirmation and the service rejects it.

### Migration tests

- Fresh database reaches version 9 with both tables and every index.
- A version 8 database with entities and aliases upgrades to 9 without changing existing rows.
- The v8 backup exists before migration and keeps version 8.
- Invalid status, confirmed-entity combinations, offsets, and duplicate anchors are rejected.

## Domain matcher

Add `crates/coauthor-core/src/domain/entity_mentions.rs`.

### Values

- `MentionStatus`: `unresolved`, `candidate`, `ambiguous`, `confirmed`, `rejected`.
- `MentionMatchKind`: `name`, `alias`.
- `MentionPattern`: entity ID, normalized text, match kind.
- `MentionMatch`: candidate list of `(entity ID, match kind)`, start, end, surface, normalized
  surface.
- `MentionExcerpt`: excerpt text and surface start.

### Normalization

1. Trim the entity name or alias.
2. Collapse each whitespace run to one space.
3. Lowercase each character with Unicode lowercase rules.
4. Build a `char_map` from each normalized character back to its original character index.

Do not strip accents, punctuation, or apostrophes. Composed and decomposed accents stay distinct.
Case expansion is handled by mapping every produced lowercase character to the same source
character. The map ends with a sentinel at the original character count, so the end of a match is
unambiguous. Matching rejects a range that starts or ends inside one expanded source character.

### Matching

- Walk the normalized block text by Unicode scalar values, not bytes.
- Index patterns by first normalized character.
- Sort patterns for one first character by normalized length, longest first.
- Do not match if the character before or after the match is alphanumeric. Apostrophes, hyphens,
  underscores, and punctuation are boundaries, so `Mara` matches in `Mara's`.
- At each position, take the longest pattern that fits and passes the original-character boundary
  check. If a longer text fails the boundary, try the next shorter pattern.
- After a match, continue after its end. A shorter name inside a longer match is not separate.
- If several patterns have the same longest text, create one mention and keep one candidate per
  entity. If candidate A matches by name and candidate B by alias, store each match kind on its
  own candidate. If one entity matches both ways, keep `name`.
- Convert normalized start and end back to original character offsets with `char_map`.
- Check word boundaries on the original characters.
- Store the surface exactly as it appears in the block.

### Excerpt

Build `excerpt` from the block around the match:

- up to 120 characters before the surface;
- the surface;
- up to 120 characters after the surface;
- trim the ends, but keep the original internal spacing;
- keep the surface start in `excerpt_start`;
- add an ellipsis when text was clipped;
- limit the stored excerpt to 500 characters.

Do not collapse whitespace inside the stored excerpt. CSS can collapse it for display. Keeping the
original text makes `excerpt_start` and the scalar length of `surface` select the exact phrase for
the highlight.

The excerpt is stored with the mention. List queries do not read revision files.

## Scan service

Add `crates/coauthor-core/src/application/entity_mentions.rs`.

### `scan_entity_mentions`

Input: none. The open project is the scope.

Process:

1. Load active entities and their aliases from the database.
2. Skip archived entities and archived documents.
3. Load each active document with a `current_revision_id`.
4. Read the current revision file through the existing revision store.
5. Parse the top-level blocks and get raw block text with `raw_block_text_at`. Do not use
   `block_text_at`, because it trims and would shift every offset.
6. Read and parse every current revision, then run the matcher and build mentions,
   candidates, and excerpts in memory.
7. Open one write transaction and reconcile the database. Do not hold the transaction while
   reading or parsing files.
8. Write one `entity_mention.scan_completed` audit event with counts only.

Reconciliation:

- Upsert a mention for each matched anchor.
- Preserve `status`, `confirmed_entity_id`, `review_note`, and `reviewed_at` for confirmed and
  rejected rows.
- Delete candidates that no longer match for an unreviewed mention.
- Recompute an unreviewed mention from its active candidates: one is `candidate`, several are
  `ambiguous`, and none is `unresolved`.
- Delete an unreviewed mention if its anchor no longer exists in the same revision.
- Delete unreviewed mentions whose revision is no longer a current active revision. Older
  confirmed and rejected mentions stay as history.
- Never delete a confirmed or rejected mention.
- If a document revision cannot be read or parsed, fail before writing and return a clear error.

Return:

- documents scanned;
- blocks scanned;
- mentions created;
- mentions updated;
- mentions removed;
- mentions left unresolved;
- skipped archived documents;
- scan time.

The scan is explicit. It never runs on opening, typing, autosave, or commit.

### `list_entity_mentions`

Input:

- `status` optional;
- `document_id` optional;
- `limit` default 50, maximum 100;
- `offset` default 0.

Rules:

- Only current revisions: join `documents.current_revision_id = entity_mentions.revision_id`.
- Order by document position, block index, character start, ID.
- Return `items`, `total`, `limit`, `offset`, and status counts.
- Status counts cover all current mentions that match the document filter. The status filter does
  not change the counts.
- Items include document title, revision number, block index, offsets, excerpt, excerpt start,
  surface, status, note, candidates with entity name, kind, description, match kind, and archived
  state.
- The frontend uses `useInfiniteQuery`; a filter change clears pages and starts at offset 0.
- Project-scoped and parameterized SQL only.

Current revisions only are listed. Older confirmed and rejected mentions stay stored as history;
older unreviewed mentions are removed by the next scan. A new revision needs a new scan.

### `resolve_entity_mention`

Input: mention ID, action, optional entity ID, optional note.

Confirm:

- The mention belongs to the open project and a current revision.
- The entity is an active candidate of that mention.
- The entity is active and not archived.
- Set `confirmed`, the entity, the optional note, and `reviewed_at`.
- A confirmed mention can be confirmed again with another candidate; audit both states.
- A single candidate confirms with one action. Several candidates open a dialog with a radio group
  and an optional note. An archived candidate is visible and disabled.

Reject:

- Set `rejected`, clear the entity, store the optional note, and set `reviewed_at`.
- A confirmed mention can be rejected.
- Rejection is final in this slice. An undo action is later work.

Audit:

- `entity_mention.confirmed`
- `entity_mention.rejected`

The payload contains IDs, previous state, new state, and whether a note was present. It never
contains the surface, excerpt, or review note text.

## Rust structure

- `domain/entity_mentions.rs`: states, validation, normalization, matcher, excerpt.
- `application/entity_mentions.rs`: scan, list, resolve, audit, SQL.
- `application/entity_mentions/tests.rs`: service tests.
- `dto/entity_mentions.rs`: transport types.
- Update `domain/mod.rs`, `application/mod.rs`, `dto/mod.rs`, and `infrastructure/database.rs`.

Use UUIDv7 for new mention IDs. Use `u32` for counts, block index, and character offsets. Use
`u32` totals in DTOs. Do not use `unwrap` on project data.

## IPC and contracts

Register three commands:

- `scan_entity_mentions`
- `list_entity_mentions`
- `resolve_entity_mention`

Add:

- Tauri handlers in `apps/desktop/src-tauri/src/commands.rs`;
- generated contracts with `pnpm contracts:generate`;
- `CommandMap` entries and query keys in `src/lib/api.ts`;
- browser-mock implementations with the same validation and review rules;
- mock failure cases for no project, unknown mention, non-candidate entity, and archived entity.

DTO fields are camelCase. Command failures use `{ code, message, details? }`.

## Mentions UI

Split the UI into `mentions-view.tsx`, `mention-row.tsx`, and `mention-review-dialog.tsx`. Keep
`project-dialog.tsx` as the tab shell; do not put the review queue inside it. Filters are controlled
by `ProjectDialog` so they survive closing the dialog.

### Tab

Add a fourth tab in this order:

1. Project
2. Narrative structure
3. Style profile
4. Mentions

Update `TAB_ORDER`, tab IDs, panel IDs, `aria-controls`, roving focus, Arrow keys, Home, and End.
The dialog must still fit 1280×800 and keep its action area visible.

### View

- **Scan project** button with busy text and an inline result summary.
- Five status counts: unresolved, candidate, ambiguous, confirmed, rejected.
- Status and document filters. Changing either resets to the first page. Filter state is held in
  `ProjectDialog`, which stays mounted while closed.
- Current-revision note: "New revisions need a new scan."
- Load more when `items.length < total`.

Each row:

- document title and revision;
- excerpt with the surface highlighted by its scalar length, not a UTF-16 length;
- status badge;
- candidate list with entity kind and description so same-name entities differ;
- **Open source** link;
- **Confirm** and **Reject** actions.

Confirmation:

- Every review opens a dialog with the candidate radio group and an optional note.
- One candidate is preselected; several candidates require an explicit choice.
- Rejection uses the same dialog's terminal reject action and optional note.

States:

- before the first scan;
- scanning;
- no matches after a scan;
- load error;
- resolve error;
- success;
- archived candidate cannot be confirmed.

Source jump:

- Close the Project dialog.
- Open the mention document and committed revision.
- Send a dedicated `selectionRequest` to `EditorPane`; do not reuse the find/replace query.
- Convert the Unicode character offset to a UTF-16 editor position.
- Select the nearest match at or after the stored offset.
- If the revision is no longer current, show a stale anchor message and do not jump.
- Show a “Back to mentions” toast action after a jump. It reopens the Mentions tab and keeps the
  status and document filters.

Accessibility:

- Tabs use linked panel IDs and roving focus.
- Status counts use readable labels, not color alone.
- Scan status uses `aria-live="polite"`.
- Errors use `role="alert"`.
- Candidate radios have accessible names.
- Dialogs return focus to their trigger.
- No new axe violations.

Layout:

- 1440×1000: dialog max width 896, list readable, footer visible.
- 760×900: counts wrap, candidates stack, footer visible.
- No graph, score, mobile layout, bulk merge, or automatic choice.

## Tests

### Rust domain

- exact name and alias;
- case folding;
- `İ` expansion and `ß`;
- composed and decomposed accents;
- emoji before and after a match;
- whitespace collapse;
- apostrophes, hyphens, and underscores;
- no match inside `Marathon`;
- longest match wins;
- shorter overlap is not separate;
- shared name and shared alias create one mention with several candidates;
- original character offsets are correct in UTF-8, UTF-16, and scalar terms;
- excerpt offsets and ellipses.

### Rust service

- scan one and several documents;
- only active documents and current revisions;
- candidate, ambiguous, unresolved, confirmed, rejected;
- confirm correction and reject;
- archived entity;
- rescan preserves decisions;
- new revision creates new anchors and hides old ones from the list;
- removed candidate becomes unresolved;
- pagination, totals, filters, and ordering;
- project isolation;
- audit events;
- scan failure leaves no partial write;
- fresh schema, v8→v9 upgrade, and v8 backup.

### Mock

- all three commands;
- no project;
- unknown mention;
- non-candidate entity;
- archived entity;
- pagination and counts.

### RTL

- tab opens and links its panel;
- scan success and empty state;
- status and document filters;
- load more;
- confirm with one and several candidates;
- reject confirmation;
- source jump payload and back-to-mentions state;
- error state;
- tab stays selected after close and reopen;
- reused focus behavior.

### Playwright and axe

- scan project, confirm, reject, filter, reopen;
- no external request;
- source jump opens the chapter and selects text, and the back action restores filters;
- 1440×1000 and 760×900 screenshots;
- axe on the tab, list, and resolve dialog.

## Implementation order

1. **Schema and matcher** — commit `feat(narrative): add mention anchors and matcher`.
   - migration 0009;
   - database version 9;
   - domain values, normalization, matcher, excerpt;
   - domain and migration tests.
2. **Service and contracts** — commit `feat(narrative): scan and resolve entity mentions`.
   - scan, list, resolve;
   - audit and transaction tests;
   - DTOs, Tauri commands, contracts, bridge, mock;
   - mock tests.
3. **UI** — commit `feat(desktop): add the mentions review tab`.
   - Mentions tab shell;
   - view, filters, rows, actions;
   - source jump with UTF-16 conversion and back action;
   - RTL tests.
4. **Browser and docs** — commit `test(narrative): cover mention review in the browser`.
   - Playwright, axe, screenshots;
   - data model and component docs;
   - traceability, roadmap, deferred work, handoff, README, changelog, worklog, and spec index.

Keep each slice green before the next. Do not combine schema, service, and UI in one commit.

## Documentation to update

- ADR 0019 (clarifications in this plan).
- `docs/architecture/data-model.md`.
- `docs/components/entity-resolution-and-aliases.md`.
- `docs/components/narrative-evidence-and-provenance.md`.
- `docs/planning/requirements-traceability.md`.
- `docs/planning/roadmap-and-phasing.md`.
- `docs/planning/deferred-work.md`.
- `docs/development/handoff.md`.
- `README.md`.
- `CHANGELOG.md`.
- `WORKLOG.md`.
- `spec-index.json` when a new component document is added.

## Gates

- `cargo test -p coauthor-core`
- `cargo clippy -p coauthor-core --all-targets -- -D warnings`
- `pnpm contracts:generate`
- `pnpm contracts:check`
- desktop Vitest and typecheck
- `pnpm check`
- desktop build
- `pnpm test:e2e`
- `pnpm test:a11y`
- `git diff --check`

Record the main chunk size. The lazy project and entity surfaces reduced it from 578.02 kB to
489.96 kB before this slice.

## Delivery result

Schema version 9, the deterministic matcher, scan/list/resolve service, three Tauri commands,
browser mock, mentions tab, source jump, and browser/axe coverage are delivered. The Mentions tab
keeps its filters while the Project dialog is closed. Source jumps use a dedicated `selectionRequest`
and select the exact surface in the current revision.

Phase 3.2 is the next outline. It covers scene and event extraction. It is not implemented in this
slice.

## Out of scope

- Scene, event, fact, relationship, or dialogue extraction.
- Pronoun and description resolution.
- New entity creation from a mention.
- Automatic resolution, merge, or split.
- AI, model calls, NLP, external services, or network calls.
- Bulk review or bulk merge.
- Mobile layouts.
- Pull request or merge.

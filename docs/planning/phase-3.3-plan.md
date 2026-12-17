# Phase 3.3 plan: dialogue attribution

- **Status:** delivered
- **Requirements:** NI-001, NI-003, NI-007, NI-008
- **Depends on:** Phase 3.1 mentions, Phase 3.2 scene and event proposals, schema version 10
- **Decision:** [ADR 0021](../adr/0021-dialogue-attribution.md)
- **Schema:** version 11
- **Platform:** desktop-only power-user UI

## Goal

Show quoted speech with a possible speaker and addressee. Keep uncertainty visible. The author
reviews every attribution. No scan changes the manuscript or creates an entity.

## Scope

- detect quoted speech in committed top-level blocks;
- find the nearest explicit speech tag before or after the quote;
- match active character names and aliases with the Phase 3.1 matcher;
- preserve shared-name ambiguity, pronoun tags, and unattributed dialogue;
- optional `to <name>` or `told <name>` addressee;
- revision anchor, quote range, excerpt, basis, and explanation;
- review queue with confirm, correct, reject, and source jump;
- schema 11, three commands, contracts, mock parity, tests, and docs.

Out of scope: model calls, pronoun resolution, alternating-speaker guessing, nested quote
attribution, straight single quotes, voice generation, bulk acceptance, and mobile layouts.

## Schema 11

Add `0011_dialogue_attribution.sql`. Keep migrations 0001–0010 unchanged. Back up a version 10
database before upgrade.

### `dialogue_attributions`

- ID, project, document, revision, block index;
- quote start, quote end, quote text;
- excerpt and excerpt start;
- status: `unattributed`, `candidate`, `ambiguous`, `confirmed`, `rejected`;
- optional speaker entity and addressee entity;
- tag verb, tag position (`before`, `after`, `none`);
- basis (`explicit_tag`, `pronoun_tag`, `no_tag`, `ambiguous_tag`);
- explanation, review note, created/updated/reviewed times.

Checks: non-negative offsets, end after start, trimmed non-empty quote and excerpt, excerpt start
inside excerpt, status/link/review-time rules, speaker differs from addressee, unique anchor on
`(revision_id, block_index, quote_char_start, quote_char_end)`.

Indexes: project/status, document/revision, confirmed speaker, addressee, candidate entity.

### `dialogue_speaker_candidates`

- project, attribution, entity, match kind (`name` or `alias`), created time.
- Primary key `(attribution_id, entity_id)`.
- Cascade from the attribution; restrict entity delete.
- Index `(project_id, entity_id)`.

## Domain

Add `domain/dialogue_attribution.rs`.

- Quote styles: `"..."`, `“...”`, `‘...’`. Curly single closing marks followed by a letter are
  treated as apostrophes.
- One block only. Skip unclosed quotes and quotes over 500 characters. Store marks in the quote
  text. Do not attribute nested quotes separately.
- Tag window: up to 160 characters before or after the quote. Stop at a sentence boundary. Use a
  compact speech-verb list.
- Match active character names and aliases with `find_mentions`. A shared name yields `ambiguous`.
- Tag before or after the quote. Optional `to <name>` or `told <name>` addressee.
- Pronoun tags and missing tags yield `unattributed` with a plain explanation. Never guess the next
  speaker in an alternating exchange.
- Store 500-character excerpt, quote start in the excerpt, tag verb/position, basis, and
  explanation.
- Include tests for quote styles, apostrophes, Unicode offsets, unclosed and long quotes, tags
  before and after, addressee, ambiguity, pronouns, no tag, and public-domain Austen dialogue.

## Service

Add `application/dialogue_attribution.rs`.

### Scan

1. Load active character names and aliases.
2. Read every current active revision before one write transaction. Fail before writing if a
   revision cannot be read.
3. Extract quotes and attributions. Count unclosed and long quotes.
4. In one transaction: remove unreviewed rows whose revision is no longer current; preserve
   confirmed and rejected rows; update unreviewed rows at the same anchor; insert new rows; delete
   unreviewed rows whose anchor vanished.
5. Write one `dialogue_attribution.scan_completed` audit event with counts only.
6. Return counts, skipped archived documents, skipped quotes, and elapsed milliseconds.

### List

- Current revisions only.
- Filters: status, document, limit (default 50, maximum 100), offset.
- Counts independent of the status filter.
- Order by document position, block, quote start, ID.
- Include speaker/addressee names, candidates with archived flags, tag metadata, and review data.

### Resolve

- Confirm requires an unreviewed or confirmed attribution, current revision, an active character
  speaker, and an optional active character addressee different from the speaker.
- A confirmed attribution can be corrected. Rejection is terminal.
- Rejection clears speaker and addressee and stores the note and review time.
- Audit `dialogue_attribution.confirmed` and `dialogue_attribution.rejected` with IDs and status
  only. Never copy quote text into audit.
- No manuscript change.

## Contracts and commands

Add `dto/dialogue_attribution.rs` and three commands:

- `scan_dialogue_attributions`;
- `list_dialogue_attributions`;
- `resolve_dialogue_attribution`.

Update Tauri registration, `CommandMap`, query keys, and browser mock. Add mock tests for scan,
list, resolve, stale revisions, archived entities, and isolation.

## UI

Add a **Dialogue** tab to the Scenes & events drawer after Events and before Proposals.

- Scan button with inline result summary.
- Status counts (All, Unattributed, Candidate, Ambiguous, Confirmed, Rejected) and chapter filter.
- Load more.
- Rows show quote, document/revision/block, speaker/addressee, tag basis, explanation, source jump,
  and review action.
- Review dialog shows the quote, tag metadata, speaker picker (candidate radios first; active
  character select for unattributed), optional addressee select, note, confirm, and two-step
  reject. The body scrolls inside a maximum-height dialog; the footer stays visible.
- Source jump verifies the revision and selects the exact quote range. The back action reopens the
  Dialogue tab.
- Drawer tabs expose `aria-controls`, linked panels, roving focus, and Arrow/Home/End keys.
- Keep the editorial style. Check 1440×1000, 1280×800, and 760×900.

## Tests

- Rust domain and schema fresh/v10 upgrade/backup/constraints.
- Rust service scan/list/resolve, isolation, stale revisions, archived documents/entities,
  idempotent rescans, preserved decisions, terminal rejection, audit, and no manuscript change.
- Mock parity and failure cases.
- RTL for tab, scan, filters, review, confirm, reject, source payload, and back state.
- Playwright for full flow, exact source selection, stale revision, and three window sizes.
- Axe for the Dialogue tab and review dialog.
- Public-domain Austen dialogue fixture.

## Documentation

Update ADR index, data model, new `docs/components/dialogue-attribution.md`, roadmap, traceability,
deferred work, handoff, README, AGENTS, spec index, CHANGELOG, and WORKLOG.

## Commit slices

1. `docs(narrative): plan dialogue attribution`
2. `feat(narrative): add dialogue anchors and extractor`
3. `feat(narrative): scan and resolve dialogue attributions`
4. `feat(desktop): add the dialogue review tab`
5. `test(narrative): cover dialogue review in the browser`
6. `docs(narrative): mark dialogue attribution delivered`

## Gates

`cargo test -p coauthor-core`, clippy, `pnpm check`, `pnpm contracts:check`, desktop build,
`pnpm test:e2e`, `pnpm test:a11y`, `git diff --check`, then push and confirm all five CI jobs.
No pull request or merge.

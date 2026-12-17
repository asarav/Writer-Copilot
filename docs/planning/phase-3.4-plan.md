# Phase 3.4 plan: source-grounded lexical search

- **Status:** delivered
- **Requirements:** WS-006, WS-008, NI-003, NI-007
- **Depends on:** M3 search, Phase 3.1 raw-block scalar offsets, schema version 11
- **Decision:** [ADR 0022](../adr/0022-source-grounded-search.md)
- **Schema:** version 12
- **Platform:** desktop-only power-user UI

## Goal

Search committed manuscript text offline and return results that point to one committed revision,
document, block, and exact character range. Current revisions are the default. Earlier revisions
are an explicit option and are never presented as current text. Results are grouped by document
and revision, ordered by document order, and filtered only by deterministic local rules.

Out of scope: semantic search, embeddings, synonyms, stemming, fuzzy matching, model reranking,
network calls, search over drafts, full-text search over notes or assets, and mobile layouts.

## Scope

- literal, case-insensitive search with optional match case, whole-word, and phrase options;
- stable document-order grouping by document and revision;
- current revisions by default, with earlier-revision and all-revision scopes;
- optional AND filters for passages with mentions, scenes, event evidence, or fact evidence;
- exact block and scalar character range jump through the editor selection request;
- a read-only historical source dialog with an explicit earlier-revision warning;
- an explicit stale check before selecting text in the editor;
- derived index health and rebuild support for all committed revisions;
- schema 12, contracts, mock parity, tests, performance measurement, and documentation.

## Schema 12

Add `0012_source_grounded_search.sql`. Migrations 0001–0011 stay unchanged. Back up a version 11
database before upgrade.

### `search_blocks` FTS5 table (derived, FTS5 tokenizer, recreated)

Drop the M3 table and create it with:

- `document_id UNINDEXED`;
- `revision_id UNINDEXED`;
- `block_index UNINDEXED`;
- `block_id UNINDEXED`;
- `title`;
- `content`;
- tokenizer `unicode61 remove_diacritics 2`.

`content` stores raw top-level block text with original spacing. Empty or whitespace-only blocks
are not rows. `block_index` is the real top-level node position, so offsets and editor jumps stay
aligned even when earlier blocks are empty. The FTS tokenizer narrows candidate rows in SQL by
scope and filters, but it is not a correctness filter: literal matching, offsets, excerpts,
highlights, grouping, and ordering are computed in Rust from the raw block text.

### `search_indexed_revisions` (derived)

- `document_id`, `revision_id` primary key, `block_count`, `indexed_at`;
- foreign keys to documents and revisions with cascade delete;
- index on `document_id`;
- check `block_count >= 0`.

This table records indexed revisions even when they have zero non-empty blocks. It prevents an
empty revision from forcing an endless rebuild and lets health detect missing block rows.

## Index lifecycle

- All committed revisions of active documents are indexed; recovery drafts are never indexed.
- Archived documents are removed from both derived tables. Restored documents reindex all
  committed revisions.
- `index_document` is incremental: it updates titles, removes rows for revisions that no longer
  exist, reads and inserts only missing revisions, and records zero-block revisions.
- `ensure_search_index` and `search_index_lag` detect missing revision rows, missing current
  revisions, and block-count mismatches, then rebuild once.
- `rebuild_search_index` clears both derived tables and indexes every active document's committed
  revisions. `SearchIndexStatus` adds `indexedRevisions`.

## Domain

Add `domain/search.rs`.

### Query rules

- Trim the query. Require 2–200 characters, no unsupported control characters, and at most 12
  whitespace-separated terms in terms mode.
- Build a normalized lowercase character stream with an original-character map for
  case-insensitive matching. Reject matches that start or end inside one expanded source
  character.
- Terms mode: every whitespace-separated term is a literal substring and all terms must occur in
  the block.
- Phrase mode: the whole trimmed query is one literal phrase.
- `caseSensitive` uses exact characters instead of the lowercase stream.
- `wholeWord` checks Unicode alphanumeric boundaries at the start and end of every term or
  phrase.
- Collect all non-overlapping occurrences, sorted by start then end; the earliest occurrence is
  the primary anchor.
- Build an excerpt of at most 500 characters around the primary hit, with highlight ranges
  relative to the excerpt and leading/trailing truncation flags.
- Skip empty or whitespace-only top-level blocks but keep the real top-level block index.
- Return no results for a query with no alphanumeric character.

### Extraction tests

- case-insensitive and case-sensitive literal terms;
- multi-term AND matching;
- exact phrase matching;
- whole-word boundaries, including Unicode letters;
- scalar offsets with multi-byte characters and repeated matches;
- excerpt truncation and highlight ranges;
- empty blocks and top-level block index preservation;
- query validation and punctuation-only queries.

## Service

Add `application/search.rs` and move service tests to
`application/search/tests.rs` so the service stays readable.

### Search

1. Validate the query and options. Return an empty response for fewer than two trimmed
   characters.
2. Ensure the derived index is current.
3. Query indexed block rows with project, active document, book, document, revision scope, and
   linked-record filters. Join documents, books, revisions, and current revision metadata. Do not
   rely on FTS `MATCH` as a correctness filter: the unicode61 tokenizer cannot express literal
   mid-token substrings or arbitrary punctuation.
4. Compute exact matches, excerpts, highlights, and linked-record presence in Rust.
5. Order by book position, document position, document ID, revision number descending, block
   index, character start, and item ID.
6. Group by document and revision, apply the limit (default 50, maximum 100), and return the
   full exact total.

### Linked filters

- `mention`: a non-rejected entity mention exists on the same revision and block.
- `scene`: the block sits inside a non-archived scene range for the same document and revision.
- `event`: event evidence exists on the same document, revision, and block for a non-archived
  event.
- `fact`: fact evidence exists on the same document, revision, and block.
- Multiple filters use AND. Duplicate filter values are ignored.

### Revisions and stale safety

- `current` uses the document's current revision at query time.
- `historical` uses revisions other than the current revision.
- `all` includes both; current revisions appear first within a document.
- Groups expose `isCurrentRevision` and `currentRevisionNumber`.
- The workspace rechecks the current revision before selecting text. A mismatch opens the
  read-only historical source dialog with a stale notice instead of selecting wrong text.

### Service tests

- current-only default, historical scope, and all-revisions grouping and ordering;
- exact character ranges, surface, excerpt, and highlights;
- literal punctuation matching, phrase, whole word, and case sensitivity;
- drafts excluded, archived documents excluded, archived documents restored and reindexed;
- book and document filters;
- mention, scene, event, and fact filters and AND combinations;
- project isolation;
- empty revisions indexed once without perpetual lag;
- lost or damaged index blocks recovered through ensure and rebuild;
- rename updates titles across all indexed revisions;
- limit, total, and stable ordering;
- updated opt-in 130k-word latency baseline and measured result recorded in `WORKLOG.md`.

## Contracts and commands

Move search DTOs to `dto/search.rs` and re-export them from `dto/mod.rs`.

Add or replace:

- `SearchInput` with new option fields and defaults;
- `SearchRevisionScope` (`current`, `historical`, `all`);
- `SearchLinkedRecord` (`mention`, `scene`, `event`, `fact`);
- `SearchResultKind` (`manuscript`);
- `SearchHighlight`;
- `SearchResultItem` with optional anchor fields and `recordLabel` so later derived record kinds
  reuse the shape;
- `SearchGroup`;
- `SearchResponse`;
- `SearchIndexStatus` with `indexedRevisions`.

Keep Tauri commands `search_project` and `rebuild_search_index`; update their return types and
register no new commands. Regenerate contracts, delete the obsolete `SearchResult` binding,
update `CommandMap` and query keys, and extract mock search into `src/lib/mock/search.ts` with
full parity.

### Mock parity

- Search committed revisions only; drafts never appear.
- Literal, phrase, whole-word, case-sensitive, current/historical/all scopes.
- Grouping, ordering, counts, limit, and all linked filters.
- Archived documents excluded; archived or empty revisions handled.
- Rebuild status reports documents, revisions, and blocks.

## UI

Split the search surface into:

- `search-model.ts`: option lists, query-key input builder, scalar-to-UTF-16 helper, and
  highlighted-text segments;
- `search-result-group.tsx`: grouped result header and keyboard-operable result buttons with
  marks, record chips, and current/earlier labels;
- `search-historical-dialog.tsx`: read-only revision source viewer with warning, highlighted
  block, loading, error, close, and back-to-search actions;
- `search-panel.tsx`: query, options, revision scope, linked-record toggles, counts, grouped
  results, empty/error/loading states, load limit note, rebuild action, and dialog shell.

Keep the editorial visual language. The dialog has a maximum height, internal scrolling, and a
visible footer at 1440×1000, 1280×800, and 760×900. Search state stays mounted across close/reopen
so a source jump's “Back to search” action restores the query and filters. Search result buttons
are reachable and operable by keyboard. No toast covers a dialog action.

## Tests

- Rust domain, schema fresh/v11 upgrade/backup, and service tests.
- Mock backend tests for parity, scopes, filters, ordering, and failure cases.
- Vitest tests for search helpers if logic lives in TypeScript, plus mock parity.
- Playwright: current search, exact selection, phrase, whole word, match case, historical scope,
  read-only historical dialog, stale revision notice, linked filters, result counts, keyboard
  open, back-to-search state, and three window sizes.
- Axe: search options and results, and historical source dialog.

## Documentation

Update the ADR index, data model, writing studio search notes, new
`docs/components/source-grounded-search.md`, roadmap, traceability, deferred work, handoff,
README, AGENTS, spec index, CHANGELOG, and WORKLOG. Run `pnpm agents:sync`.

## Commit slices

1. `docs(search): plan source-grounded search`
2. `feat(search): index revisions and match literal queries`
3. `feat(search): return grouped source-grounded results`
4. `feat(desktop): add source-grounded search controls and history viewer`
5. `test(search): cover grounded search, history, and accessibility`
6. `docs(search): mark source-grounded search delivered`

## Gates

`cargo test -p coauthor-core`, workspace clippy with `-D warnings`, `pnpm check`,
`pnpm contracts:check`, `pnpm build`, `pnpm test:e2e`, `pnpm test:a11y`, `git diff --check`,
130k-word perf baseline, browser review at three window sizes, then push and confirm all five
CI jobs. No pull request or merge.

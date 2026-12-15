# ADR 0022: Source-grounded lexical search

- **Date:** 2026-12-15
- **Status:** accepted
- **Requirements:** WS-006, WS-008, NI-003, NI-007
- **Related:** ADR 0002, ADR 0011, ADR 0019

## Context

The M3 search index stores only current active revisions in `search_blocks`. It ranks results by
BM25, returns snippets built by SQLite FTS5, and opens the chapter through the find bar. This is
useful for quick navigation, but it does not meet the Phase 3.4 requirements:

- results must point to a committed revision, document, block, and exact character range;
- current revisions are the default, and earlier revisions need an explicit, honest option;
- ranking must be stable by document order, not an opaque relevance score;
- whole-word, exact phrase, case-sensitive, and literal matching must be predictable;
- optional filters must narrow results to passages linked to mentions, scenes, events, or facts;
- the result shape must accept later derived record kinds without changing its structure.

Search stays local and lexical. Semantic search, embeddings, and model reranking are out of scope.

## Decision

### Derived index

Migration `0012_source_grounded_search.sql` replaces the derived `search_blocks` FTS5 table and
adds `search_indexed_revisions`.

- `search_blocks` stores raw top-level block text with original spacing, the real top-level
  `block_index`, `block_id`, `revision_id`, `document_id`, and document title. Matching offsets use
  Unicode scalar values against the raw block text, consistent with mentions and dialogue.
- `search_indexed_revisions` records every indexed revision, including revisions with zero
  non-empty blocks, and its block count. It is how index health detects missing revisions and
  damaged block rows.
- All committed revisions of active documents are indexed. Drafts are never indexed. Archiving a
  document removes its derived index rows; restoring or rebuilding reindexes all committed
  revisions.
- Index maintenance is incremental for commits: only revisions missing from
  `search_indexed_revisions` are read and inserted. Rename updates titles in place.
- The FTS5 tokenizer cannot express literal mid-token substrings or arbitrary punctuation, so
  Phase 3.4 does not use `MATCH` as a correctness filter. SQL narrows indexed rows by revision
  scope and linked filters; exact matching, block offsets, excerpt windows, highlights, grouping,
  ordering, and totals are computed in Rust from indexed raw block text. This keeps tokenization
  from changing the user-visible match rules.

### Query contract

`SearchInput` keeps the existing query, book, document, and limit fields and adds:

- `caseSensitive` (default `false`);
- `wholeWord` (default `false`);
- `phrase` (default `false`);
- `revisionScope`: `current`, `historical`, or `all` (default `current`);
- `linkedTo`: zero or more of `mention`, `scene`, `event`, `fact`, all required when several are
  selected.

Matching is literal and deterministic. Terms mode splits the trimmed query on whitespace and
requires every term to occur in the same block. Phrase mode matches the trimmed query as one
literal phrase. Matching is case-insensitive by default; `caseSensitive` switches to exact case.
`wholeWord` requires the start and end of each term or phrase to sit on Unicode alphanumeric word
boundaries. There is no stemming, fuzzy matching, prefix expansion, synonym expansion, or semantic
interpretation.

The service validates a trimmed query of 2 to 200 characters and at most 12 terms. A query with no
alphanumeric character returns no results rather than scanning the whole index.

Eligibility rules:

- Results include active documents only and respect optional book and document filters.
- `current` returns only the document's current revision.
- `historical` returns only committed revisions older than the current revision.
- `all` returns both, with the current revision first within a document.
- `mention` requires a non-rejected entity mention on the same revision and block.
- `scene` requires the block to sit inside a non-archived scene range for the same document and
  revision.
- `event` requires event evidence on the same document, revision, and block for a non-archived
  event.
- `fact` requires fact evidence on the same document, revision, and block.
- Multiple linked filters are combined with AND.

`SearchResponse` carries `query`, `revisionScope`, `total`, `limit`, and grouped results:
`SearchGroup` by document and revision, with book and document titles, positions, revision number,
current-revision flag, and current revision number. `SearchResultItem` carries:

- `kind` (`manuscript` now; later derived record kinds reuse the same fields);
- stable composite `id`;
- optional `recordLabel` for later non-manuscript records;
- optional anchor fields `blockIndex`, `blockId`, `charStart`, `charEnd`, `surface`;
- `excerpt`, optional `excerptStart`, `highlights` relative to the excerpt, and truncation flags;
- `linkedRecords` detected for the passage.

Groups and items use stable document order: book position, document position, document ID,
revision number descending, block index, character start, and item ID. `total` counts all exact
matches before the limit. Limit defaults to 50 and is clamped to 1–100.

### Source jumps and stale revisions

A current result is opened through the existing editor `selectionRequest` with the exact scalar
range and surface. Before loading the document, the workspace commits any pending edits. If the
loaded current revision still equals the result revision, the editor selects the exact range and
shows a toast action that reopens search with its query and filters intact.

If the loaded revision differs from the result revision, the workspace does not select text in
the wrong revision. It opens a read-only revision source dialog for the result revision and says
that the passage is from revision N while the chapter is now revision M.

Historical results always open that read-only dialog. The dialog loads content with
`get_revision_content`, shows the matching block with the exact range highlighted, and labels the
revision as earlier. It never edits or re-anchors the manuscript. A missing or archived revision
shows an error, not a silent jump.

### Surface

The existing search dialog becomes a source-grounded search surface. It keeps the editorial
style, caps its height, scrolls results internally, and keeps its footer visible. It exposes
search options, a revision-scope select, linked-record toggles, result counts, grouped results
with highlighted excerpts, keyboard-operable result buttons, an index rebuild action, and the
read-only historical source dialog. Search stays offline and never sends text out of the app.

## Alternatives considered

- **Keep FTS5 snippets and BM25 ordering.** Simple, but snippet markers and offsets depend on the
  tokenizer, ranking is opaque, and historical revisions and exact ranges are missing.
- **Read and parse every revision file on every query.** Exact, but repeated file I/O and JSON
  parsing make the 130k-word latency target fragile. The derived index keeps queries fast and
  rebuildable.
- **Reload the current editor for historical results.** Wrong and unsafe: the editor shows a
  different revision, so offsets would point at unrelated text.
- **Add semantic or embedding search now.** It needs a model provider, consent, and evaluation
  work that belongs to later phases.
- **Persist search result rows.** Results are a view over indexed revisions. Persisting them would
  create a second stale cache with no author value.

## Consequences

- Schema version becomes 12. Migration 0012 drops and recreates the derived `search_blocks` table;
  it is rebuilt from committed revision files on the next open or search. Existing author data is
  not touched.
- `search_project` and `rebuild_search_index` keep their command names but change their contracts:
  `search_project` returns `SearchResponse`, and `SearchIndexStatus` adds `indexedRevisions`.
- `SearchResult` is replaced by `SearchResponse`, `SearchGroup`, `SearchResultItem`,
  `SearchHighlight`, `SearchRevisionScope`, `SearchLinkedRecord`, and `SearchResultKind`.
- Tauri commands remain thin translations; no new command is required.
- The search UI is split into model helpers, result groups, the historical source dialog, and the
  panel. The old marker-delimited snippet parser is removed.
- Tests must cover matching rules, scalar offsets, grouping and ordering, historical scope, linked
  filters, stale revision handling, rebuild recovery, empty revisions, project isolation, mock
  parity, keyboard and dialog behavior, accessibility, and 130k-word latency.

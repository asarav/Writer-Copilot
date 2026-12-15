# Component Specification: Source-Grounded Search

- **Status:** implemented in Phase 3.4
- **Requirements:** WS-006, WS-008, NI-003, NI-007
- **Decision:** [ADR 0022](../adr/0022-source-grounded-search.md)
- **Schema:** version 12, migration `0012_source_grounded_search.sql`
- **Related:** [writing studio](../modules/writing-studio.md),
  [entity mentions](entity-resolution-and-aliases.md), [scenes and events](scenes-and-events.md)

## Responsibility

Find committed manuscript text offline and point to the exact source revision, document, block,
and character range. Search is a reading and navigation aid. It never edits the manuscript, moves
an anchor, or sends text outside the app.

## Match rules

- Search covers committed revisions of active documents only. Recovery drafts are never indexed.
- Matching is literal. Terms mode requires every whitespace-separated term in the same block.
  Phrase mode matches the whole trimmed query as one literal phrase.
- Case-insensitive matching is the default. `caseSensitive` switches to exact characters.
- `wholeWord` requires the start and end of each term or phrase to sit on Unicode alphanumeric
  boundaries.
- No stemming, fuzzy matching, prefix expansion, synonym expansion, semantic search, embeddings,
  or model reranking is used.
- A trimmed query must be 2–200 characters and at most 12 terms. A query with no alphanumeric
  character returns no results.

## Revision scopes

- `current` (default): each active document's current revision only.
- `historical`: committed revisions older than the current revision only.
- `all`: current and earlier revisions, with the current revision first within a document.

Every result group states whether it is the current revision and includes the current revision
number. Earlier revisions are never shown as current text.

## Linked-record filters

Optional filters narrow results to passages linked to:

- `mention`: a non-rejected entity mention on the same revision and block;
- `scene`: a block inside a non-archived scene range for the same document and revision;
- `event`: event evidence on the same document, revision, and block for a non-archived event;
- `fact`: fact evidence on the same document, revision, and block.

Several filters combine with AND. Duplicate values are ignored. Filters never mutate or confirm
narrative records.

## Result contract

`search_project` returns `SearchResponse`:

- `query`, `revisionScope`, `total`, `limit`;
- `groups`: results grouped by document and revision.

`SearchGroup` stores document ID and title, book ID and title, document position, revision ID and
number, `isCurrentRevision`, `currentRevisionNumber`, and its items.

`SearchResultItem` is designed to accept later derived record kinds without changing its shape:

- `kind`: `manuscript` now;
- stable `id`;
- optional `recordLabel` for later derived records;
- optional source anchor fields: `blockIndex`, `blockId`, `charStart`, `charEnd`, `surface`;
- `excerpt`, optional `excerptStart`, `highlights` relative to the excerpt, and leading/trailing
  truncation flags;
- `linkedRecords` present on the passage.

Offsets are Unicode scalar values against raw top-level block text. Excerpts are at most 500
characters. Match windows stay centered and snap to nearby word boundaries when whitespace is
within 32 characters, so excerpt edges do not cut words in half.

## Ordering and counts

Groups and items sort by book position, document position, document ID, revision number
descending, block index, character start, and item ID. Ranking is stable and readable; there is
no opaque relevance score. `total` is the exact count before the limit. The limit defaults to 50
and is clamped to 1–100.

## Derived index

`search_blocks` is an FTS5-backed derived index over raw top-level blocks of committed revisions.
`search_indexed_revisions` tracks every indexed revision and its block count, including empty
revisions. Both tables are derived and rebuildable from revision files. SQL narrows indexed rows
by scope and filters; the FTS tokenizer is not used as a correctness filter because it cannot
express literal mid-token substrings or arbitrary punctuation. Exact matching, offsets, excerpts,
highlights, grouping, and ordering are computed by the Rust service.

The index is maintained incrementally on commit and rename. Archiving removes the document from
the index; restoring or rebuilding reads all committed revisions. Health checks detect missing
revisions and block-count mismatches and trigger one rebuild.

## Source jump

- A current result opens the exact block and scalar range through the editor `selectionRequest`.
  Pending edits are committed first. If the current revision changed since the query, the app
  opens the read-only historical source dialog with a stale notice instead of selecting text in
  the wrong revision.
- A historical result always opens the read-only historical source dialog. It loads
  `get_revision_content`, displays the block with the exact range highlighted, labels the
  revision as earlier, and never changes the manuscript.
- A toast action on a current jump reopens search with its query and filters intact. The
  historical dialog also has a back-to-search action.
- Missing or archived revisions show an error, not a silent jump.

## Surface

The **Search** dialog exposes the query field, exact-phrase, whole-word, and match-case toggles,
a revision-scope select, linked-record toggles, result counts, grouped results with highlighted
excerpts, and a rebuild action. It has a maximum height with internal scrolling and a visible
footer. Result rows are keyboard-operable buttons. The dialog stays at 1440×1000, 1280×800, and
760×900 without horizontal overflow.

Out of scope: semantic search, embeddings, model reranking, saved searches, highlighting in the
manuscript after closing the selection, and mobile layouts.

# Writing Studio Specification

## 1. Purpose

Provide a dependable, responsive, author-controlled environment for organizing, drafting, revising, and exporting fiction. This is the product's foundational workspace; it must work without AI or network access.

## 2. Project organization

Support projects containing one or more books/volumes. Each book may contain parts, chapters, scenes, notes, research, and supporting documents. Authors may use a conventional hierarchy or a less structured document collection. Do not force every project into a rigid chapter/scene tree.

Provide:

- project creation, rename, duplicate, archive, close
- book/volume organization
- chapter and document organization
- tags and custom collections
- notes and research documents
- navigation tree
- project metadata and settings

## 3. Editor

Use a structured rich-text document model. Required baseline:

- headings and paragraphs
- emphasis and inline formatting
- block quotes
- lists
- scene breaks
- links
- images and captions
- footnotes/endnotes if supported by selected editor
- find/replace
- keyboard shortcuts
- focus/distraction-reduced mode
- configurable typography and editor width

The editor must preserve semantic structure and stable node identity where possible. Avoid storing the manuscript only as HTML.

## 4. Autosave and recovery

- Save changes automatically.
- Show clear saved/saving/error status.
- Avoid blocking typing on persistence.
- Preserve recoverable revisions.
- Recover after crash or forced termination.
- Handle simultaneous background indexing without editor lockups.
- Provide explicit manual snapshot creation.

## 5. Revisions and comparison

Support revision history and comparison. At minimum:

- automatic save history with sensible retention
- named snapshots
- compare two revisions
- restore with confirmation
- show changed passages
- retain revision IDs for narrative evidence
- distinguish restored content from deletion of history

Future revision branches may be considered, but do not require Git-like complexity in the first release.

## 6. Import

Initial formats:

- DOCX
- TXT
- Markdown

Import workflow must:

- preview detected structure
- map headings to chapters/sections
- preserve original source file
- report unsupported formatting
- avoid silent content loss
- allow chapter splitting or merging
- preserve images where feasible
- create a new revision after import

Additional formats may be added after test coverage exists.

## 7. Export

Baseline:

- DOCX
- Markdown
- TXT
- PDF
- project archive/export

EPUB and print-specific exports are specified in Publication Studio. Export must preserve structure where the target format allows and report conversion limitations.

## 8. Search and navigation

- lexical full-text search
- filters by book/chapter/tag/type
- search across notes and supporting documents
- replace with preview
- navigate to source passage from narrative records and AI findings
- search must work offline

## 9. Large manuscript requirements

Use the author's 130k-word manuscript as an early benchmark. Test:

- opening and switching chapters
- scrolling long chapters
- typing and undo/redo
- search
- autosave
- revision comparison
- indexing in the background
- memory consumption

Do not load all chapter content into one giant editor document.

## 10. M3 implementation notes (2026-12-13)

### Search

- Phase 3.4 source-grounded search replaces the M3 find-bar navigation. It searches committed
  revisions of active documents only; recovery drafts are never indexed. See
  [ADR 0022](../adr/0022-source-grounded-search.md) and
  [source-grounded search](../components/source-grounded-search.md).
- SQLite FTS5 backs the derived `search_blocks` table over raw top-level blocks of every committed
  revision. `search_indexed_revisions` records each indexed revision and block count, including
  empty revisions. Both tables rebuild on project open when stale, after a restore, and on explicit
  request. Archived documents are removed from both tables and reindexed when restored. The FTS
  tokenizer narrows candidate rows; Rust computes exact literal matching, offsets, excerpts,
  highlights, grouping, and ordering from raw block text.
- Matching is literal and case-insensitive by default, with optional match case, whole word, and
  exact phrase. Multi-term queries require every term in the same block. Results are grouped by
  document and revision in stable document order, current revisions first. The default scope is
  current revisions; `historical` and `all` are explicit options, and earlier revisions are always
  labeled and never shown as current text.
- Optional filters narrow results to passages with non-rejected mentions, scene ranges, event
  evidence, or fact evidence. Filters combine with AND and never change narrative records.
- Excerpts are bounded to 500 characters, use Unicode scalar offsets into raw block text, and snap
  to nearby word boundaries when whitespace is within 32 characters. A result carries the
  document, book, revision ID and number, block ID and position, char range, surface, linked
  records, and current-revision flag.
- A current result commits pending edits and opens the exact block and character range in the
  editor. If the current revision changed since the query, it opens the read-only historical
  source dialog with a stale notice instead of selecting text in the wrong revision. Historical
  results always open that read-only dialog. The toast back action and the dialog back action
  restore the query and filters; the manuscript is never changed by search.
- Measured on a 130,000-word, 26-document, 1,300-block corpus: rebuild 120.3 ms, query median
  66.3 ms, worst 72.0 ms. Repeat with `cargo test -p coauthor-core
searches_130k_words_within_budget -- --ignored --nocapture`.

### Review queue

- Phase 3.5 adds a **Review** tab to the Project dialog. It is a read model over the existing
  mention, scene proposal, event proposal, and dialogue tables; it adds no schema and no write
  path. See [ADR 0023](../adr/0023-shared-review-queue.md).
- Shared statuses are `needs_review`, `ambiguous`, `confirmed`, and `rejected`. Pending mentions
  and dialogue map to `needs_review`; ambiguous mentions and dialogue map to `ambiguous` and stay
  in the needs-review count. Proposals map `unreviewed` to `needs_review`.
- Filters cover kind, status, chapter, and age (older than 7 or 30 days). Counts ignore the active
  status filter but respect kind, chapter, and age. Records sort by document, block, character
  start, kind, and ID.
- Each row carries the full type-specific record, so Review opens the same mention, proposal, or
  dialogue dialog as its own queue. Confirm, correct, reject, notes, and source jumps keep their
  existing rules. The queue never accepts a record automatically.
- Source jump selects the exact block and character range when the record has one, or opens the
  block with the find bar otherwise. The toast action returns to the Review tab with filters
  intact.
- Batch review actions for the shared review queue and Continuity are delivered by ADR 0036:
  selection, a confirmation dialog, an optional note, per-item outcomes and skip reasons, and
  normal plus batch audit events. Terminal or ambiguous items are skipped where the single-record
  rule needs new author input. Batch review for meaning records remains deferred.

### Import

- TXT, Markdown, and DOCX are read locally. DOCX uses the ZIP container and `word/document.xml`;
  no converter service is called.
- One file becomes one chapter. Headings inside the file stay as headings. Import-time splitting
  into multiple chapters and multi-document import remain deferred; authors can split an existing
  chapter later at a top-level block boundary (ADR 0037).
- The original bytes are copied to `imports/<import-id>/source.<ext>` before conversion. An
  `imports` row records format, SHA-256, converter version, warnings, and time.
- Unsupported constructs become warnings: DOCX tables and list numbering, images, links, underline,
  and heading levels below three. The import still creates a revision through the normal service.
- A failed parse or commit leaves no new document and no source copy behind.

### Export

- Markdown, plain text, and deterministic DOCX export are built from committed current
  revisions in book and document order. Drafts are excluded. DOCX preserves headings,
  paragraphs, emphasis, lists, block quotes, and code blocks, and reports unsupported nodes
  (ADR 0034).
- The file is written to a staging path and moved atomically into `exports/`. An audit event
  records the path, format, hash, counts, and revision IDs.
- `.coauthorarchive` export/inspect/import is delivered by ADR 0034 with SHA-256 checksum validation,
  staged migration with a pre-migration backup, no overwrite, and missing-file reconciliation.
- PDF and EPUB remain deferred and tracked in the deferred register.

### Find and replace

- The editor supports literal find, match case, next/previous, replace, and replace all.
- Matches do not span inline mark boundaries. This keeps replacement positions exact. A future
  rich find feature can add cross-mark matching if needed.

### Narrative knowledge panels

- Phase 4.2 adds **Knowledge and beliefs** to the Entities drawer for character entities and a
  **Reveals** tab to the Project dialog. Both keep the editorial visual language, labelled
  controls, inline errors, and visible focus at 1440×1000, 1280×800, and 760×900.
- Knowledge and reveal dialogs focus the claim field, submit with `Ctrl/Cmd+Enter`, show a visible
  shortcut hint, and restore focus after save, archive, or cancel. The seven Project tabs use
  Left/Right/Home/End roving focus. Workspace `Ctrl/Cmd+Shift+F` and `Ctrl/Cmd+Shift+E` shortcuts
  continue to work outside modals.
- Phase 4.3 adds **World state history** after World profile for location and organization
  entities and **World consequences** to the Event record. Both use the shared world change dialog
  with explicit timing, category, basis, certainty, review, and evidence; nothing cascades
  automatically and the seven Project tabs are unchanged.

## 11. Acceptance criteria

- A project can be created and reopened offline.
- A DOCX manuscript can be imported with a preview and preserved original.
- User edits persist through normal close/reopen.
- Crash recovery restores the latest safe state.
- Search finds known passages.
- Exported content matches the selected revision.
- No AI service is required to write, save, organize, or export a basic manuscript.

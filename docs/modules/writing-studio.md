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

- SQLite FTS5 indexes top-level text blocks from committed current revisions only. Recovery
  drafts are never indexed.
- The index is derived. It rebuilds on project open when stale, after a restore, and on explicit
  request. Archived documents are removed from the index.
- Results carry the document, book, revision ID, block ID, and a snippet with match markers. The
  UI opens the document, seeds the in-editor find bar with the query, and starts at the selected
  block instead of the first match in the document.
- Filters exist in the service contract (book and document) and are used by the UI for the open
  document where needed.
- Measured on a 130,000-word, 26-document corpus: index rebuild 148.9 ms, query median 8.3 ms,
  worst 10.7 ms. Repeat with `cargo test -p writer-core searches_130k_words_within_budget --
--ignored --nocapture`.

### Import

- TXT, Markdown, and DOCX are read locally. DOCX uses the ZIP container and `word/document.xml`;
  no converter service is called.
- One file becomes one chapter. Headings inside the file stay as headings. Chapter splitting and
  multi-document import are deferred.
- The original bytes are copied to `imports/<import-id>/source.<ext>` before conversion. An
  `imports` row records format, SHA-256, converter version, warnings, and time.
- Unsupported constructs become warnings: DOCX tables and list numbering, images, links, underline,
  and heading levels below three. The import still creates a revision through the normal service.
- A failed parse or commit leaves no new document and no source copy behind.

### Export

- Markdown and plain text are built from committed current revisions in book and document order.
  Drafts are excluded.
- The file is written to a staging path and moved atomically into `exports/`. An audit event
  records the path, format, hash, counts, and revision IDs.
- DOCX export, PDF, project archive, and EPUB are deferred and tracked in the deferred register.

### Find and replace

- The editor supports literal find, match case, next/previous, replace, and replace all.
- Matches do not span inline mark boundaries. This keeps replacement positions exact. A future
  rich find feature can add cross-mark matching if needed.

## 11. Acceptance criteria

- A project can be created and reopened offline.
- A DOCX manuscript can be imported with a preview and preserved original.
- User edits persist through normal close/reopen.
- Crash recovery restores the latest safe state.
- Search finds known passages.
- Exported content matches the selected revision.
- No AI service is required to write, save, organize, or export a basic manuscript.

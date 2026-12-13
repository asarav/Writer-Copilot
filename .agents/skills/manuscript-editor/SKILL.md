---
name: manuscript-editor
description: Work on the Tiptap editor, autosave recovery drafts, revision commits, revision history, snapshots, and restore flows.
---

# Manuscript editor

Use for editor behavior, save state, recovery, revisions, snapshots, diff, document loading, and
document switching.

## Invariants

- Autosave writes a recovery draft under `documents/.recovery/`; it does not create history.
- A committed revision is an immutable file under
  `documents/<document-id>/revisions/000001-<revision-id>.json`.
- Commit reasons are `manual`, `switch`, `close`, and `restore`. Commits happen on Ctrl+S,
  document switch, close, snapshot restore, or explicit recovery action.
- A commit carries `baseRevisionId`. The core rejects a stale base with `revision_conflict`.
  Never silently retry against the new head.
- Loading a document returns a recovered draft when one exists, with `recovered: true` and
  `recoveredAt`. The banner offers Keep & commit or Discard. Discard restores the last committed
  revision.
- Restoring a snapshot appends a new revision; it never rewrites history.
- Word counts and content hashes come from the core for committed content. The renderer may show
  a live local count, but persisted metadata is authoritative.

## Frontend flow

1. Editor mount parses `contentJson` into ProseMirror JSON.
2. On update: mark dirty, update local word count, schedule a debounced `save_draft`.
3. On manual commit: cancel the debounce, call `commit_revision`, update base revision, invalidate
   workspace and revision queries.
4. On document switch/close: commit first, then change selection. If the commit fails, stay put.
5. History drawer lists revisions and snapshots, loads revision content, diffs paragraphs against
   the open editor, and confirms restore.

## Guardrails

- Do not put the whole manuscript in React state on every keystroke.
- Do not use `localStorage` for the desktop manuscript. It is only the browser-preview mock.
- Do not auto-commit on every autosave; that would flood history.
- Do not remove recovery data until the replacement state is persisted.
- Keep editor commands keyboard-accessible and expose the editor with an accessible name.

## Verify

```sh
cargo test -p writer-core manuscript
pnpm --filter @writer-copilot/desktop test
pnpm --filter @writer-copilot/desktop test:e2e
```

Manually verify: type and wait for draft saved; reload and recover; commit; compare two
revisions; create a snapshot; restore it; confirm the revision count grows.

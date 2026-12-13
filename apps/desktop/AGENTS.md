# Desktop frontend — agent guidance

Read the root [`AGENTS.md`](../../AGENTS.md) first.

## Layout

- `src/features/projects/` — home screen and create-project dialog.
- `src/features/workspace/` — sidebar, editor pane, history drawer, project dialog.
- `src/components/ui/` — local shadcn-style primitives; add only what is used.
- `src/lib/api.ts` — typed command map. Components must not call `invoke` directly.
- `src/lib/mock/` — localStorage browser preview backend, including seeded demo project.
- `src/lib/editor-content.ts` — ProseMirror parsing, word counts, paragraph diff.
- `e2e/` — Playwright flows and axe checks.

## Rules

- TypeScript strict; use `@/` imports and the generated contracts barrel.
- Server state belongs to TanStack Query. Local editor text lives in the editor pane and is
  persisted through `save_draft` / `commit_revision`.
- Preserve the editor contract: autosave writes a recovery draft; Ctrl+S commits; switching or
  closing commits first; conflicts surface as `revision_conflict`.
- Browser mode must keep working. If a feature needs a Tauri plugin, guard it with `isDesktop`
  and a dynamic import.
- Keep the visual language: warm paper, ink sidebar, vermilion accents, serif prose, restrained
  motion. Check the home, workspace, history drawer, and dialogs at narrow widths.
- Every dialog and drawer needs a title, description, close path, focus handling, and keyboard
  access. Keep status changes in an `aria-live` region.

## Verification

```sh
pnpm --filter @writer-copilot/desktop typecheck
pnpm --filter @writer-copilot/desktop test
pnpm --filter @writer-copilot/desktop build
pnpm --filter @writer-copilot/desktop test:e2e
pnpm exec eslint apps/desktop
```

Playwright resets `localStorage` before each test; keep the mock deterministic. For visual work,
start `pnpm dev` and inspect both the home screen and the demo project.

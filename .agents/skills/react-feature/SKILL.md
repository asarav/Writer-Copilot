---
name: react-feature
description: Build or refine a React interface in the Writer Copilot visual language, with accessible dialogs, editor shell behavior, and typed IPC state.
---

# React feature

Use for screens, dialogs, drawers, navigation, empty states, and interaction polish.

## Before writing UI

1. Read the relevant component spec and the existing feature folder.
2. Start `pnpm dev` and look at the current home screen and demo project at desktop and narrow
   widths.
3. Decide where state belongs: server state in TanStack Query, editor text in the editor pane,
   ephemeral UI state in the component. Do not duplicate persisted state.
4. Check the primitives in `src/components/ui/`. Add a primitive only when it is reused.

## Visual language

- Warm paper background, ink sidebar, vermilion accent, brass for warnings, moss for success.
- Newsreader for prose and display headings; IBM Plex Sans for controls and metadata.
- Thin rules, generous margins, editorial numbering, restrained shadows. No glossy cards,
  gradients-for-decoration, or generic dashboard chrome.
- Motion is short and purposeful; respect `prefers-reduced-motion`.
- Type scale should make the manuscript the largest, calmest thing on screen.

## Accessibility contract

- One `h1` per screen; dialogs use a title and description wired with `aria-describedby`.
- Every icon-only button has an accessible name and visible focus.
- Status text uses `role="status"` / `aria-live="polite"`; errors use `role="alert"`.
- The editor has an accessible label. Dialogs trap focus, close with Escape, and restore focus.
- Color is not the only signal for save state, warnings, or modified documents.

## Implementation notes

- Import commands from `@/lib/api`; never call Tauri `invoke` in a component.
- Use `errorMessage` / `toIpcError` for user-facing failures.
- Guard desktop-only plugins with `isDesktop` plus dynamic import.
- Add the loading, empty, error, and success states, not just the happy path.
- Keep the browser mock in sync with any new command or result shape.

## Verify

```sh
pnpm --filter @writer-copilot/desktop typecheck
pnpm --filter @writer-copilot/desktop test
pnpm --filter @writer-copilot/desktop build
pnpm --filter @writer-copilot/desktop test:a11y
```

Take a screenshot of the affected screen before declaring visual work done.

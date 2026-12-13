---
name: test-author
description: Add or repair Rust, Vitest/RTL, Playwright, and accessibility tests using the repository's layered testing strategy.
---

# Test author

Use when adding a feature, fixing a bug, or filling a coverage gap. Choose the lowest layer that
can catch the failure.

## Layers

| Layer            | Tool                           | Use for                                        |
| ---------------- | ------------------------------ | ---------------------------------------------- |
| Domain/unit      | `cargo test`, `rstest`         | validation, word counts, hashes, diff helpers  |
| Persistence      | `cargo test` + tempfile        | SQLite, drafts, revisions, snapshots, recovery |
| Contract         | `cargo test export_bindings`   | DTO shape and generated TypeScript             |
| Client logic     | Vitest                         | formatting, error normalization, mock backend  |
| Component        | Vitest + RTL + user-event      | home screen, dialogs, visible state            |
| User flow        | Playwright                     | open project, edit, autosave, commit, history  |
| Accessibility    | Playwright + axe               | dialogs, drawer, workspace, home               |
| Large manuscript | deterministic corpus + metrics | 130k-word latency and memory                   |

## Rules

- Test behavior, not implementation. Prefer role/label queries over CSS selectors.
- Every bug fix includes a regression test that fails before the fix.
- Revision conflicts, recovery drafts, malformed ProseMirror JSON, path traversal, and
  unsupported schemas are always worth explicit tests.
- Frontend tests must reset `localStorage`. The mock backend seeds a demo project; never depend on
  data left by another test.
- Rust persistence tests use real temporary directories and real SQLite. Do not mock the core.
- Playwright tests should use accessible names and user-visible text. Avoid arbitrary sleeps; wait
  for status text or locators.
- Keep tests deterministic. Seed random data, freeze time only where necessary, and avoid network.

## Steps

1. Identify the failure mode and the layer that owns it.
2. Write the smallest failing test.
3. Implement the change.
4. Run the focused test, then the package suite.
5. If the fix changes a contract or user-visible flow, add the adjacent contract or Playwright
   test as well.

## Verify

```sh
cargo test -p writer-core
pnpm --filter @writer-copilot/desktop test
pnpm --filter @writer-copilot/desktop test:e2e
pnpm --filter @writer-copilot/desktop test:a11y
```

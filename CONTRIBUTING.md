# Contributing to Writer Copilot

Writer Copilot is a local-first writing environment. Contributions are welcome from people and
from AI-assisted workflows, provided the result is understandable, tested, and respectful of the
writer's data.

## Before you start

- Read [`AGENTS.md`](AGENTS.md) and [`WORKLOG.md`](WORKLOG.md).
- Read the specification for the area you are changing, under `docs/components/` or
  `docs/modules/`.
- Check accepted decisions in [`docs/adr/`](docs/adr/README.md). If your change alters
  persistence, privacy, identifiers, IPC, or module boundaries, write an ADR first.
- For a large feature, open an issue describing the user problem and the proposed slice before
  implementing the whole thing.

## Setup

```sh
pnpm install
pnpm dev                 # browser preview with a seeded demo project
pnpm tauri dev           # native desktop
```

Requirements: Node 22, pnpm 10, Rust 1.100, and the Tauri platform prerequisites. Windows is the
primary runtime target.

## Workflow

1. Create a focused branch.
2. Make the smallest coherent change. Do not mix refactors with behavior changes unless they are
   inseparable.
3. Keep Rust as the owner of domain rules and persistence. The renderer uses typed commands.
4. Add tests at the lowest layer that can catch the failure. See the `test-author` skill.
5. Update contracts with `pnpm contracts:generate` when DTOs change.
6. Update the worklog with scope, verification, and next actions.
7. Run the gates below before opening a pull request.

## Gates

```sh
pnpm check
pnpm test:e2e            # when changing a user-visible flow
pnpm test:a11y           # when changing dialogs, drawers, navigation, or the editor shell
```

`pnpm check` includes formatting, ESLint, rustfmt, clippy with warnings denied, TypeScript,
Rust and Vitest tests, and agent configuration validation.

## Code expectations

- Rust: edition 2024, `rustfmt`, clippy clean. No Tauri types in `writer-core`. Parameterized SQL
  only. Atomic writes. Migrations are append-only.
- TypeScript: strict mode, no `any` unless justified, `@/` imports, TanStack Query for server
  state. Components do not call `invoke` directly.
- Accessibility: keyboard paths, visible focus, accessible names, semantic dialogs, live status.
  Do not introduce axe violations.
- Visual design: warm paper, ink sidebar, vermilion accents, Newsreader prose, restrained motion.
  Avoid generic dashboard patterns.
- Tests: behavior-focused, deterministic, no mocked databases for persistence tests.

## AI-assisted contributions

AI tools are allowed. The contributor remains responsible for the result.

- Canonical agent guidance is `AGENTS.md`; skills and roles are in `.agents/`.
- Do not hand-edit generated adapters. Run `pnpm agents:sync`.
- Disclose substantial generated code in the pull request when it affects architecture,
  persistence, or security.
- Never include secrets, private manuscript text, or local absolute paths in prompts, fixtures,
  commits, or documentation.

## Commit messages

Use a concise imperative subject and a body that explains why. Examples:

```text
Add stale-revision conflict handling

Reject commits whose base revision no longer matches the document head. Surface a
reload path instead of overwriting newer text.
```

Reference an ADR or issue when relevant. Do not claim a milestone is complete without the tests
and worklog entry.

## Licensing

By contributing, you agree that your contribution is licensed under the project's dual
MIT OR Apache-2.0 licence. Do not add a dependency with an incompatible licence; record new
dependencies and their licences in the pull request.

## Reporting security issues

Do not open a public issue for a vulnerability. Follow [`SECURITY.md`](SECURITY.md).

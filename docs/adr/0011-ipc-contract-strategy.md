# ADR 0011: IPC contract strategy — ts-rs plus a typed bridge

- Status: accepted
- Date: 2026-12-13
- Requirements: typed IPC, contract consistency, low rework risk

## Context

The renderer and Rust core must share request/response types without hand-maintained duplicates.
We want generated types that survive refactors, clear errors, and a path that does not lock the
project to an experimental code generator. A short spike considered `specta`/`tauri-specta`,
which can generate bindings and command wrappers, but the relevant releases were still moving.

## Decision

Use `ts-rs` 12 to export Rust DTOs to TypeScript, plus a hand-written typed command map in the
renderer.

- DTOs live in `crates/coauthor-core/src/dto/`, derive `TS`, use camelCase serde, and export to
  `packages/contracts/src/generated/`.
- `scripts/contracts/generate.mjs` runs the export tests, rewrites the contract barrel, and
  supports `--check` for CI.
- `apps/desktop/src/lib/api.ts` defines a `CommandMap` with each command's exact argument and
  result type. Components call `command("name", args)` rather than raw `invoke`.
- Errors use `CommandError { code, message, details? }` and are normalized by the renderer.
- The browser mock implements the same command surface for design work and Playwright.

## Alternatives considered

- **tauri-specta / specta.** Generates both types and command wrappers, reducing manual wiring,
  but the version compatibility and release stability were not acceptable for the foundation.
- **Raw `invoke` with hand-written types.** Fast, but drifts immediately and hides argument
  mistakes until runtime.
- **OpenAPI/JSON Schema bridge.** Adds a server-shaped contract and tooling for a desktop app
  whose boundary is already Rust functions.
- **WASM core in the renderer.** Changes the trust and persistence boundary; not appropriate for
  filesystem ownership and native performance.

## Consequences

- Type drift is caught at compile time for DTOs, but command registration and argument names are
  not fully generated. The repository compensates with a single `CommandMap`, a mock that must
  implement every command, and Rust/Vitest tests.
- The generator depends on running `cargo test export_bindings`; CI verifies the committed output.
- Revisit `tauri-specta` if it reaches a stable release and can generate the command map without
  changing the DTO or error contract.
- The browser mock is intentionally part of the contract surface; adding a command without it is
  an incomplete change.

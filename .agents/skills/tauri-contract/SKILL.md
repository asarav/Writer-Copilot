---
name: tauri-contract
description: Add or change a Tauri IPC command and keep Rust DTOs, ts-rs bindings, the typed frontend bridge, browser mock, and tests in sync.
---

# Tauri contract

Use when adding a command, changing an input/result shape, or changing command error behavior.

## Trace the chain

Rust service → Rust DTO → Tauri command → handler registration → generated TypeScript →
`src/lib/api.ts` → browser mock → UI/tests.

Every link must change together. A green `tsc` does not prove the command is registered.

## Steps

1. Design the use case in `crates/writer-core/src/application/`. Return a DTO, not a database row.
2. Add or edit the DTO in `crates/writer-core/src/dto/mod.rs`:
   - `#[derive(Debug, Clone, Serialize, Deserialize, TS)]`
   - `#[serde(rename_all = "camelCase")]`
   - `#[ts(export, export_to = "../../../packages/contracts/src/generated/")]`
   - counts as `u32`.
3. Add the `#[tauri::command]` async function in `apps/desktop/src-tauri/src/commands.rs`.
   Use the `run` helper for anything touching the project session. Register it in
   `generate_handler!` in `lib.rs`.
4. Run `pnpm contracts:generate`.
5. Add the command to `CommandMap` in `apps/desktop/src/lib/api.ts` with exact argument and result
   types.
6. Implement the same behavior in `apps/desktop/src/lib/mock/mock-backend.ts`, including error
   cases. Seed data should keep the demo project useful.
7. Add a Rust test for the service, a Vitest test for the mock or pure client behavior, and a
   Playwright flow if the command changes a user-visible journey.
8. Update the worklog and any affected specification.

## Error contract

Return `CommandResult<T>`. `CoreError` maps to `{ code, message, details? }`. Keep stable codes
such as `revision_conflict`, `project_locked`, `unsupported_schema`, `validation_error`, and
`no_project_open`. The frontend normalizes with `toIpcError`; do not string-match messages.

## Guardrails

- Never expose a raw `rusqlite` error, absolute path, or internal stack trace.
- Never let the frontend supply SQL, table names, or arbitrary filesystem paths.
- Do not add a command that writes project files directly from React. Rust owns persistence.
- Keep commands single-purpose; use one DTO per operation rather than a grab-bag payload.

## Verify

```sh
cargo test -p writer-core
pnpm contracts:check
pnpm --filter @writer-copilot/desktop typecheck
pnpm --filter @writer-copilot/desktop test
```

If the command is part of a flow, run the relevant Playwright spec in browser mode.

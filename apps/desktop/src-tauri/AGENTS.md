# Tauri shell — agent guidance

Read the root [`AGENTS.md`](../../../AGENTS.md) and
[`crates/writer-core/AGENTS.md`](../../../crates/writer-core/AGENTS.md) first.

This crate is a thin adapter. It owns window creation, plugin registration, state wiring, and
command translation. It must not contain manuscript rules, SQL, or revision file logic.

## Command rules

- Commands are async and delegate through the `run` helper, which clones the
  `Arc<ProjectService>` and uses `spawn_blocking`.
- Return `CommandResult<T>`; map `CoreError` with `CommandError::from` so the frontend receives
  `{ code, message, details? }`.
- Register every command in both the `#[tauri::command]` definition and the
  `generate_handler!` list.
- Validate user-supplied paths and IDs in the core, not only here.
- Keep DTOs in `writer-core`; import them, do not redefine them.

## Configuration

- `tauri.conf.json`: product name, identifier `com.writercopilot.desktop`, CSP, window defaults.
- `capabilities/default.json`: add permissions only for plugins actually used. The dialog plugin
  is used for folder picking.
- Icons live in `icons/`; regenerate them with the Tauri CLI if the brand mark changes.

## Verification

```sh
cargo check -p writer-copilot-desktop
cargo clippy -p writer-copilot-desktop --all-targets -- -D warnings
pnpm tauri dev
```

The browser preview does not exercise this crate. A native smoke test is still required before
claiming the desktop path works end-to-end.

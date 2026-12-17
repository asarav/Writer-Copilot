# ADR 0001: Tauri 2, Rust core, React UI

- Status: accepted
- Date: 2026-12-13
- Requirements: platform foundation, offline-first desktop, local file ownership

## Context

Coauthor is a desktop writing environment that must open quickly, work offline, keep the
manuscript in user-owned folders, and remain distributable as an open-source application. The
long-term product includes heavy text analysis, local indexing, and optional model integrations,
so the boundary between UI and core matters more than short-term scaffolding speed.

## Decision

Use Tauri 2 with a Rust core and a React 19 renderer.

- `crates/coauthor-core` owns domain rules, persistence, and use cases. It does not depend on Tauri.
- `apps/desktop/src-tauri` is a thin desktop adapter: window, plugins, state, command translation.
- `apps/desktop/src` is a React + TypeScript strict + Vite renderer. It never writes project files
  or SQLite directly.
- The app identifier is `com.coauthor.desktop`. It was renamed from `com.writercopilot.desktop`;
  startup copies legacy app data when the new directory has no state yet.
- Windows is the first runtime-supported target. Ubuntu CI and macOS build-only support are kept
  green; broader runtime support is a later milestone.

## Alternatives considered

- **Electron + Node core.** Mature ecosystem, but a larger runtime, weaker process boundary for
  native persistence, and a harder path to a small offline-first binary.
- **Fully native UI (egui, Slint, Qt).** Strong performance and single language, but weaker
  editorial UI ergonomics and a smaller contributor pool for the planned interface.
- **Web-only PWA.** Cannot reliably own local project folders, locks, atomic file writes, or
  native menus; conflicts with the file-ownership promise.
- **Tauri 1.** Older plugin and capability model; no reason to start a new project on it.

## Consequences

- Rust and TypeScript must be kept in sync through generated contracts and tests.
- The renderer is untrusted from the core's perspective; every command validates input.
- Tauri's capability model and CSP must be updated deliberately when adding plugins.
- Native packaging and platform smoke tests are required before claiming cross-platform support.
- The core can be tested without a window, which keeps persistence tests fast and deterministic.

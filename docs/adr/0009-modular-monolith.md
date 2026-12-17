# ADR 0009: Modular monolith with command boundaries

- Status: accepted
- Date: 2026-12-13
- Requirements: architecture overview, maintainability, testability, future agent integrations

## Context

The product spans editing, narrative intelligence, world state, publication, and eventually
research and model-assisted workflows. A distributed system would add operational cost and
failure modes long before the product needs them. A single unstructured crate would let UI,
persistence, and narrative rules bleed into each other.

## Decision

Build a modular monolith with explicit layers and one-way dependencies.

```text
React renderer
    │ typed commands
Tauri adapter (thin)
    │ DTOs + application services
coauthor-core
    ├── application (use cases)
    ├── domain (rules, IDs, errors, manuscript schema)
    └── infrastructure (SQLite, files, migrations)
```

- The domain layer has no knowledge of Tauri, React, SQLite rows, or HTTP.
- Application services expose use cases and return DTOs. They own transaction boundaries and
  orchestrate domain + infrastructure.
- Infrastructure implements storage details; it does not decide product behavior.
- The Tauri adapter translates commands, registers handlers, and maps errors. It does not contain
  manuscript rules.
- Cross-cutting events, jobs, and agent integrations are introduced behind application services,
  not by letting the renderer call infrastructure.
- New modules communicate through explicit application interfaces, not shared mutable state.

## Alternatives considered

- **Microservices.** Unnecessary operational complexity for a local desktop app.
- **Single crate with UI-aware services.** Faster to start, but makes offline core tests and future
  module extraction harder.
- **Plugin-per-feature runtime architecture.** Premature; adds a contract and security surface
  before the core is stable.

## Consequences

- More explicit wiring and DTOs than a small script, but testable use cases and clear ownership.
- The renderer cannot bypass the core, which is essential for data safety and future automation.
- Module extraction remains possible if a capability ever needs a separate process.
- Every new externally visible operation needs a command contract, error mapping, and tests.

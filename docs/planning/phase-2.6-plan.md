# Phase 2.6 plan: project style foundations

- **Status:** delivered
- **Requirements:** PS-001, PS-002 foundations
- **Depends on:** Phase 2.1 project session, schema version 7
- **Decision gate:** ADR 0018
- **Schema:** version 8
- **Platform:** desktop-only power-user UI

## Goal

Let the author record the style they intend for the project. The profile is local author intent. It
does not analyze prose, produce a score, call a model, or use a network.

## Decisions accepted in ADR 0018

1. One profile row per project, keyed by `project_id`.
2. Fields: audience, genres, point of view, tense, narrative distance, voice notes, style
   preferences, avoid list, and content boundaries.
3. Point of view, tense, and narrative distance use fixed values. Audience and the notes are author
   text. Genres are a validated list stored as JSON.
4. No evidence, review state, archive, restore, or history.
5. Every update writes an audit event with field names only.
6. No AI, analysis, score, generated feedback, network call, book-level layer, or character-level
   layer.

## Schema 0008

Add `project_style_profiles`:

- `project_id` primary key;
- audience, genres JSON, point of view, tense, narrative distance;
- voice notes, style preferences, avoid list, content boundaries;
- created and updated times;
- checks for the three fixed-value fields and valid genre JSON.

Migrations 0001–0007 stay unchanged. A version 7 database is backed up before upgrade.

## Rust domain and service

Add `domain/style_profile.rs` with the allowed values and limits:

- audience 120 characters;
- at most 12 genres, each 60 characters;
- free-text fields 4,000 characters;
- no control characters.

Add `application/style_profile.rs`:

- `get_project_style_profile` returns the row or `None`;
- `update_project_style_profile` validates and upserts one row for the open project;
- audit event `project.style_profile.updated` on every update;
- no network or model dependency.

## IPC and contracts

Register:

- `get_project_style_profile`
- `update_project_style_profile`

Add DTOs, command-map entries, the `projectStyleProfile` query key, generated contracts, and full
browser-mock parity. The mock rejects the same invalid values as Rust.

## UI

Add a **Style profile** tab to the Project dialog.

- Fields for all nine values.
- Selects for point of view, tense, and narrative distance.
- Comma-separated genres input.
- Loading, empty, error, unsaved, saving, and saved states.
- Help text says the profile is local author intent, not an AI verdict.
- Editorial styling. No score, analysis, graph, or mobile layout.
- Check 1440×1000 and 760×900.

## Tests

- Rust: empty state, create, update, project isolation, required fields, invalid enum values,
  limits, control characters, genre labels, audit, fresh schema, v7→v8 upgrade, and v7 backup.
- Mock: both commands, validation failures, and project isolation.
- RTL: open the tab, edit, save, reopen, and confirm saved values.
- Playwright: save and reopen the profile; assert no external request.
- Axe: the Style profile empty state and form.
- Screenshots at 1440×1000 and 760×900.

## Documentation

Add this plan and ADR 0018. Update the ADR index, data model, prose and style module, authorial
style component, PS-001/PS-002 traceability, roadmap, Phase 2 rest plan, deferred work, handoff,
README, changelog, worklog, and specification index.

## Gates

- `cargo test -p coauthor-core`
- `cargo clippy -p coauthor-core --all-targets -- -D warnings`
- `pnpm contracts:generate`
- `pnpm contracts:check`
- desktop Vitest and typecheck
- `pnpm check`
- desktop build
- `pnpm test:e2e`
- `pnpm test:a11y`
- `git diff --check`

## Out of scope

- AI, model calls, prose scoring, analysis, and generated feedback.
- Evidence, review, archive, restore, and profile history.
- Book-level, narrator-level, POV, and character-level style layers.
- Mobile layouts.
- Pull request or merge.

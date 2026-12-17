# Phase 2.5 plan: static world records

- **Status:** delivered
- **Requirements:** WW-001, WW-002 static foundation
- **Depends on:** Phase 2.1 entities, schema version 6
- **Decision gate:** ADR 0017
- **Schema:** version 7
- **Platform:** desktop-only power-user UI

## Goal

Let the author record static world structure for locations and organizations. This is
author-entered data. The app does not extract it, infer consequences, or simulate a world.

A location profile can name a parent location. An organization profile can name a parent
organization and a seat location. Each profile records a summary, details, founding and dissolution
labels, review, evidence, and archive history.

## Decisions accepted in ADR 0017

1. A profile belongs to one stable entity in the open project. One active profile per entity.
   Archived profiles stay as history.
2. The profile kind is derived from the entity kind and is `location` or `organization`. It cannot
   disagree with the entity.
3. The entity kind cannot change while an active profile exists.
4. An optional parent must be active, in the same project, and of the same kind. Parent cycles are
   rejected.
5. An optional organization seat must be an active location entity.
6. Evidence uses the shared `evidence` table through `world_profile_evidence`.
7. Editing a reviewed profile resets it to `unreviewed`. `superseded` is terminal. Archive keeps
   evidence and history.
8. No dynamic world state, consequences, simulation, map, extraction, or AI.

## Schema 0007

Add:

- `world_profiles`: project, entity, profile kind, parent entity, seat entity, summary, details,
  founded label, dissolved label, review state and note, timestamps, and archive time;
- `world_profile_evidence`: project, profile, evidence, created time, unique pair, cascading
  cleanup;
- indexes for project, entity, parent, seat, kind, review, archive, and evidence lookups;
- a partial unique index for one active profile per project and entity.

Migrations 0001–0006 stay unchanged. A version 6 database is backed up before upgrade.

## Rust domain and service

Use `WorldProfileId` with UUIDv7. Add `domain/world_profiles.rs` for the kind and text rules.

Add `application/world_profiles.rs` with methods to:

- get the active profile for an entity, including the no-profile state;
- create, update, review, and archive a profile;
- link and unlink evidence.

Validate project scope, active location or organization entities, one active profile, parent kind,
parent cycles, seat kind, label lengths, duplicate evidence anchors, review reset, terminal
supersede, archive rules, and stale anchors.

Reject an entity kind change while an active profile exists.

## IPC and contracts

Register these commands:

- `get_world_profile`
- `create_world_profile`
- `update_world_profile`
- `review_world_profile`
- `archive_world_profile`
- `link_world_profile_evidence`
- `unlink_world_profile_evidence`

Add DTOs, command-map entries, the `worldProfile` query key, generated contracts, and full browser
mock parity. Reuse `list_committed_blocks` for evidence.

## UI

Add a **World profile** section to location and organization details in the Entities drawer.

- Create and edit dialog with parent, seat, summary, details, and founded and dissolved labels.
- Show kind, parent, seat, review state, evidence, and stale warnings.
- Review actions, terminal supersede confirmation, evidence attach and removal, source jump, and
  archive confirmation.
- Loading, empty, error, and success states.
- Editorial styling. No map, graph, canvas, drag-and-drop, or mobile layout.
- Check 1440×1000 and 760×900.

## Tests

- Rust: fresh schema, v6→v7 upgrade, v6 backup, preservation of frames, timelines, scenes, events,
  and links; project isolation; kind matching; one active profile; parent kind; cycles; seat kind;
  entity kind lock; duplicate evidence; review reset; terminal supersede; archive; stale evidence;
  audit.
- Mock: parity for all seven commands and their failures.
- RTL: create a location hierarchy and an organization profile.
- Playwright: author flow and stale evidence after a new revision.
- Axe: profile dialog, evidence dialog, and archive confirmation.
- Screenshots at 1440×1000 and 760×900.

## Documentation

Add this plan, ADR 0017, and `docs/components/world-records.md`. Update the ADR index, data model,
world-state module, requirements traceability, roadmap, Phase 2 rest plan, deferred work, handoff,
worklog, changelog, README, and specification index.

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

- Dynamic world state, event consequences, politics, economy, or social simulation.
- Maps, graphs, timeline canvases, and visual world views.
- Extraction, inference, AI, automatic merge, and restore.
- Mobile layouts.
- Pull request or merge.

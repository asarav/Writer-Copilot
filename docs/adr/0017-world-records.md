# ADR 0017: Static world records

- **Date:** 2026-12-14
- **Status:** accepted
- **Requirements:** WW-001, WW-002 foundations
- **Related:** ADR 0005, ADR 0013, ADR 0016

## Context

Phase 2.1–2.4 provide entities, facts, relationships, frames, timelines, scenes, and events.
Locations and organizations can already exist as entities and take part in scenes, events, and
relationships. They still have nowhere to store durable world structure: which location contains
another, which location seats an organization, when it was founded, or what the author has settled
about it.

Dynamic world state, event consequences, politics, economy, and social response are Phase 4 work.
This slice needs a static foundation that does not pretend to simulate change.

## Decision

### One profile per entity

A world profile belongs to one stable entity in the open project. An entity has at most one active
profile. Archived profiles stay as history and do not block a new active profile.

The profile kind is derived from the entity kind and is stored as `location` or `organization`.
The profile cannot disagree with the entity. While an active profile exists, the entity kind cannot
change. The author must archive the profile before changing the kind.

### Structure

- An optional parent entity must be active, in the same project, and of the same kind. Parent
  cycles are rejected.
- An optional organization seat must be an active location entity.
- Locations cannot have a seat.
- A profile cannot be its own parent.
- Same-name entities stay separate by ID.

### Fields

A profile stores:

- UUIDv7 ID, project ID, entity ID, and profile kind;
- optional parent entity and optional seat entity;
- summary, details, founded label, and dissolved label;
- review state, review note, created, updated, reviewed, and archived times.

Summary and details are author text. The founded and dissolved labels are free text, such as a year
or an age. They are not parsed into dates.

### Evidence, review, archive

Evidence uses the shared `evidence` table through `world_profile_evidence`. Anchors follow the
committed-revision rule. A newer revision or a changed block marks the anchor stale; it is never
re-anchored silently.

- New profiles are `unreviewed`.
- Editing a reviewed profile resets it to `unreviewed` and clears the note and review time.
- `superseded` is terminal. A superseded profile cannot be edited or reviewed again.
- Archive keeps the profile row, its evidence links, and its history. There is no restore in this
  slice.
- Every create, edit, review, archive, evidence link, and unlink writes an audit event.

### Not included

No dynamic world state, event consequences, politics, economy, social simulation, map, graph,
timeline canvas, extraction, inference, AI, automatic merge, restore, or mobile layout.

## Alternatives considered

- **Store world facts as ordinary entity facts.** Facts can express nearly anything, but they
  cannot enforce one profile per entity, a same-kind parent, a location seat, or a stable
  hierarchy. The resulting data would be valid only by convention.
- **Use one generic world-record table for every entity kind.** Characters, objects, and concepts
  need different rules. A generic table would make the profile kind optional or permit invalid
  combinations.
- **Store dynamic state in the profile.** A current ruler, population, or political control is
  time-varying and needs validity ranges, consequences, and review. Mixing it into the static
  profile would make later state work migrate the wrong fields.
- **Reuse relationships for hierarchy.** Relationships can express "inside" or "seated at", but
  they have no one-parent rule, no cycle check for containment, and no profile fields. They remain
  useful for other links.
- **Build a map now.** Maps depend on geometry and structured geography. This slice only fixes the
  identity and hierarchy that a map could later read.

## Consequences

- Migration `0007_world_profiles.sql` raises the schema to version 7.
- Existing migrations and Phase 2.1–2.4 data stay unchanged.
- The Entities drawer gains a World profile section for locations and organizations.
- Entity kind changes are rejected while an active profile exists.
- Seven IPC commands, generated contracts, and browser-mock parity are added.
- Dynamic world state remains unimplemented and is not implied by this record.

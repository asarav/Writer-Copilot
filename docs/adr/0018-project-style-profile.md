# ADR 0018: Project style profile

- **Date:** 2026-12-14
- **Status:** accepted
- **Requirements:** PS-001, PS-002 foundations
- **Related:** ADR 0004, ADR 0011, ADR 0017

## Context

The author needs one place to record the style they intend for a project: audience, genres,
viewpoint, tense, narrative distance, voice notes, preferences, an avoid list, and content
boundaries. Future editorial analysis can read this profile as context.

This slice must not imply that the app has analyzed the prose. It does not score writing, produce
feedback, call a model, or use a network. Full prose and style analysis remains Phase 6 work.

## Decision

### One profile per project

Store one row in `project_style_profiles`, keyed by `project_id`. The row belongs to the open
project and cannot be read or changed by another project. There is no separate profile ID because
the project identity is the stable key.

The profile is not a manuscript record. It does not create a revision and does not change text.

### Fields

A profile stores:

- audience;
- genres;
- point of view;
- tense;
- narrative distance;
- voice notes;
- style preferences;
- avoid list;
- content boundaries;
- created and updated times.

Audience and the four free-text fields are author text. Genres are an ordered list stored as JSON.
Point of view, tense, and narrative distance use fixed values:

- point of view: `first`, `second`, `third_limited`, `third_omniscient`, `multiple`, `other`;
- tense: `past`, `present`, `future`, `mixed`;
- distance: `intimate`, `close`, `balanced`, `distant`, `varied`.

### Validation

- Audience is required and limited to 120 characters.
- At most 12 genres are allowed; each genre is at most 60 characters. Empty labels are dropped and
  duplicate labels are removed case-insensitively.
- Voice notes, style preferences, avoid list, and content boundaries are limited to 4,000
  characters each.
- Control characters are rejected. Free-text fields allow line breaks and tabs.
- Fixed values are checked by Rust, the browser mock, and the database.
- Genres JSON must be a valid array.

### Audit and scope

Every successful update writes one `project.style_profile.updated` audit event. The payload names
the changed fields only. It does not copy free-text content, including content boundaries.

### Not included

No evidence, review state, archive, restore, or profile history. No book-level, narrator-level, or
character-level style layer. No AI, analysis, score, generated feedback, network request, or mobile
layout.

## Alternatives considered

- **Store the profile as project metadata key-value rows.** That would weaken type checks and make
  one atomic update harder to validate.
- **Create one profile row per book or chapter.** The Phase 2.6 slice needs project intent. Later
  layers can add narrower overrides without changing this row.
- **Use free-text fields for viewpoint, tense, and distance.** Fixed values make the profile
  reliable context for later analysis.
- **Use an evidence-backed record with review and archive.** Style intent is not a manuscript claim.
  Reusing the evidence model would imply provenance the author did not provide.
- **Add an AI style score now.** That would cross the Phase 6 boundary and create a false objective
  measure.

## Consequences

- Migration `0008_project_style_profile.sql` raises the schema to version 8.
- Existing migrations and Phase 2.1–2.5 data stay unchanged.
- Two IPC commands, generated contracts, and browser-mock parity are added.
- The Project dialog gains a **Style profile** tab.
- The project can save and reopen one local profile. No analysis follows from it.

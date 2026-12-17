# Shared Domain and Data Model Specification

## 1. General rules

- Use stable UUIDs for durable project entities.
- Use foreign keys and transactions for relational integrity.
- Include project ID on project-owned records.
- Version schemas and migrations.
- Preserve revision identity for manuscript-derived claims.
- Distinguish authoritative user-authored data from derived data.
- Prefer typed enumerations and explicit relationship tables over opaque JSON blobs for core concepts.
- JSON may hold extensible model-specific details, but not replace relational structure where querying and integrity matter.

## 2. Manuscript model

Core concepts:

- Project
- Book/volume
- Manuscript document
- Part
- Chapter
- Scene (may be explicit, inferred, or author-defined)
- Document node/selection anchor
- Revision
- Snapshot
- Import source

The manuscript's structured editor representation is authoritative. Imported originals should be retained as immutable source snapshots when possible. Conversions must report unsupported or lossy content.

## 3. Entity model

A shared narrative entity can represent:

- Character
- Location
- Organization/faction
- Object/artifact
- Species/creature
- Concept/terminology
- Historical event
- Cultural group
- Institution
- Other author-defined entity types

Entities support names, aliases, descriptions, status, tags, links, and source evidence. Entity resolution must preserve ambiguity and candidate matches rather than silently merging uncertain identities.

## 4. Narrative facts and provenance

A narrative fact is a claim about an entity or relationship.

Conceptual fields:

- id
- project_id
- subject_id
- predicate
- object type/value or object entity ID
- source references
- origin: author, explicit extraction, inference, AI hypothesis, imported reference
- confidence (when meaningful)
- verification: unreviewed, confirmed, rejected, superseded
- narrative frame
- timeline/branch context
- valid-time interval or temporal qualifier
- reveal-time / presentation qualifier
- revision ID
- created/updated timestamps

Do not use a confidence number as a substitute for explanation. Preserve supporting passages and the reasoning or extraction method.

## 5. Source references

A source reference must resolve to a stable location in a particular document revision. It should support:

- document ID
- revision ID
- node/paragraph ID where available
- character offsets or structured node range
- quoted excerpt or content hash as a fallback
- chapter/scene labels for navigation

When text changes, stale anchors must be detectable and re-anchoring must not silently point to unrelated text.

A scene source anchor is a committed revision plus a top-level block range. Event evidence uses the
shared evidence table through `event_evidence`. A newer revision makes either anchor stale; the
stored revision and indexes are never changed silently.

Phase 3.3 stores derived dialogue attributions in `dialogue_attributions` and speaker candidates
in `dialogue_speaker_candidates`. One row anchors one quoted span in one top-level block of a
committed revision with Unicode scalar quote offsets, quote text, excerpt and excerpt start,
status, optional speaker and addressee, tag verb, tag position, basis, explanation, note, and
timestamps. Status is `unattributed`, `candidate`, `ambiguous`, `confirmed`, or `rejected`.
Rejected rows clear speaker and addressee; confirmed rows require an active character speaker and
review time. Candidate rows preserve shared-name ambiguity and read archived flags from entities.
Scans skip archived documents, preserve reviewed decisions, replace only unreviewed rows, and never
change manuscript text. Confirmed attributions may be corrected; rejection is terminal. See
[ADR 0021](../adr/0021-dialogue-attribution.md).

Phase 3.5 adds no table. The shared review queue is a read model over the existing mention,
proposal, and dialogue tables. It maps each source status to `needs_review`, `ambiguous`,
`confirmed`, or `rejected`, keeps counts independent of the active status filter, and returns the
full type-specific record so the existing review dialogs can open without a second lookup. The
queue reads current revisions of active documents only and never writes review state. Batch
actions remain deferred. See [ADR 0023](../adr/0023-shared-review-queue.md).

Phase 3.6 adds `continuity_findings` in schema version 13 with a unique per-project fingerprint,
rule, status, title and explanation snapshot, review note, review time, and polymorphic record
references with no foreign keys. Confirmed and dismissed findings survive rescans even when
cited records are edited, archived, or missing; rescans update or remove only open findings.
List requests rebuild both sides and source passages from live confirmed records and report stale
records and stale passages fail-closed. Scans and reviews never change facts, scenes, events, or
manuscript text. See [ADR 0024](../adr/0024-continuity-analysis.md).

Phase 4.1 adds `character_profiles`, `character_profile_evidence`, `character_states`, and
`character_state_evidence` in schema version 14. One author-editable profile row per active
character stores enduring summary, temperament, values, motivations, fears, strengths, weaknesses,
behavior patterns, speech profile, physical expression, and social behavior. Multiple state rows
per character store kind, required label, optional details, a required active frame, optional
active timeline and event, time label, valid-from/valid-to labels, timestamps, and an archive time.
Shared evidence joins link both profiles and states with duplicate protection and safe cleanup.
Archived states leave active lists and cannot be edited; profiles have no review or archive in this
slice. Writes never change manuscript text, facts, relationships, scenes, events, world profiles,
frames, or timelines. See [ADR 0025](../adr/0025-character-profiles-and-states.md).

Phase 4.2 adds `character_knowledge`, `character_knowledge_evidence`, and `reader_reveals` in schema
version 15. Author-entered knowledge rows store an active character knower, trimmed claim and
normalized claim (Unicode lowercase with collapsed whitespace and preserved punctuation), stance,
accuracy, required active frame, optional active timeline and event, optional time and validity
labels, review state and note, archive time, and timestamps. Shared evidence joins add duplicate
protection and safe cleanup; edits reset review to `unreviewed`, `superseded` is terminal, and
archived rows cannot change. Reader reveals store a claim with a committed revision, block, optional
character range, snapshot excerpt, excerpt hash, and archive time; reads and edits fail closed on
staleness and never re-anchor automatically. Conflict warnings are computed deterministically over
active unresolved rows with the same character, normalized claim, frame, and timeline. Exact
normalized-claim equality links reader reveals to knowledge as a visible aid. Nothing is inferred,
propagated, or scored. See
[ADR 0026](../adr/0026-character-knowledge-and-reveal-boundaries.md).

**Phase 4.3 implementation:** `world_transitions` stores author-entered changes to active location
and organization entities with a required active event and frame, optional active timeline,
trimmed prior and new states, timing, category, directness, basis, certainty, optional validity
labels, review state and note, and archive time. `world_transition_evidence` links shared evidence.
Transitions stay separate from static world profiles and never simulate, cascade, or change other
records. See [ADR 0027](../adr/0027-world-state-transitions-and-consequences.md).

**Phase 4.4 implementation (schema 17):** `world_rules` stores author-entered scoped rules with
title, statement, kind, scope (`global`, `entity`, `custom`), optional active scope entity or
required custom scope text, required active frame, optional active timeline, validity labels,
certainty, review, and archive timestamps. `world_rule_exceptions` stores rule-linked exceptions
with description, optional active scope entity and event, validity labels, and archive time;
`world_rule_interpretations` stores rule-linked interpretations with label, text, optional active
source entity, certainty, and archive time. Both child mutations reset the parent rule review and
refuse archived or superseded parents. `world_rule_evidence` links shared evidence with unique
pairs, cascading cleanup, and an evidence index.

`social_responses` stores author-entered faction or social responses with required active event
and frame, optional active timeline, optional active responder entity plus required responder
label, optional active parent organization/location/group/institution, stance, summary, optional
affected population, incentives, information access, validity labels, certainty, review, archive,
and timestamps. `social_response_evidence` mirrors the evidence join rules. Shared orphan-evidence
cleanup and evidence loaders cover both new join tables; restrictive foreign keys protect parent
records and indexes cover project, rule/scope, event, responder, and parent lookups. Advisory rule
suggestions are read-only and never stored: `list_world_rule_suggestions` matches active
non-rejected rules over active rule-based transitions and returns only `no_matching_rule` or
`possible_exception` notes. No simulation, automatic canon change, or model call exists. See
[ADR 0028](../adr/0028-world-rules-and-social-responses.md).

**Phase 4.5 implementation (schema 18):** `meaning_records` stores author-entered themes, motifs,
thematic statements, tonal intent, and emotional beats with kind, title, statement, bounded
labels, required active frame, optional active timeline, validity labels, certainty, review, and
archive timestamps. `meaning_record_targets` links a record to chapter documents, scenes, or
events with a unique target pair and Rust-side same-project active-target validation on writes;
reads resolve same-project archived targets with archived labels. `meaning_record_evidence` joins
shared evidence with unique pairs, cascading cleanup, and an evidence index. Shared orphan-evidence
cleanup and loaders include the new join table. Canon review is derived on read and never stored:
`get_canon_review_summary` and `list_canon_review_items` reuse existing review states, fail-closed
stale-anchor checks, open continuity findings, and deterministic knowledge conflicts to report
unreviewed, deferred, stale evidence, open continuity, and knowledge-conflict items with source
and navigation data. No model interpretation, automatic theme detection, second canon write path,
or automatic canon change exists. See [ADR 0029](../adr/0029-meaning-and-canon.md).

Phase 3.4 replaces the derived search index with `search_blocks` and
`search_indexed_revisions`. `search_blocks` stores raw top-level block text for every committed
revision of every active document, with document, revision, node ID, and the real top-level block
position. `search_indexed_revisions` records each indexed revision with its block count, including
empty revisions. Both tables are derived and rebuildable; drafts are never indexed. Search offsets
are Unicode scalar values against raw block text. Result groups carry document and revision
identity and an explicit current-revision flag, and passages link to mentions, scene ranges, event
evidence, and fact evidence without copying or changing those records. No embedding or semantic
data is stored. See [ADR 0022](../adr/0022-source-grounded-search.md).

Phase 3.2 stores derived scene and event proposals in their own tables. A scene proposal keeps a
committed block range; an event proposal keeps one block, a Unicode scalar range, a 500-character
excerpt, and the excerpt's offset. Both store the title basis and a plain-language explanation.
Status is `unreviewed`, `confirmed`, or `rejected`; rejection is terminal. A confirmed proposal
links the created scene or event, and no scan edits that created row. Re-scans preserve reviewed
proposals and remove only unreviewed proposals whose source anchor vanished.

Phase 3.1 stores an entity mention anchor with project, document, committed revision, top-level
block index, Unicode scalar start and end, surface, normalized surface, excerpt, excerpt start,
status, optional confirmed entity, and review time. Offsets use raw top-level block text. Candidate
entities link through a separate table; each row stores its own name or alias match kind and reads
an archived flag from the entity. The stored excerpt keeps original spacing and is limited to 500
characters; normalized surfaces allow 800. Lists join the document's current revision. Older
confirmed and rejected anchors remain stored as history; older unreviewed anchors are deleted by
the next scan. The project database has no project table, so project scope comes from the manifest
and `project_id` filters.

## 6. Temporal representation

Do not require every event to have one absolute timestamp. Support:

- exact date/time
- relative ordering
- interval
- before/after constraints
- approximate date
- unknown time
- recurring/cyclical time
- subjective or character-relative time
- alternate timeline coordinates
- time-loop iteration
- conflicting temporal claims

Store story chronology separately from:

- manuscript position
- reader reveal order
- narrative-frame order
- revision history

## 7. Relationships and graph edges

Relationships are first-class, potentially directed and time-varying. They should support:

- relationship type
- source and target
- directionality
- valid time
- strength or qualitative state when appropriate
- origin and verification
- source evidence
- narrative frame and timeline

Examples include kinship, allegiance, rivalry, mentorship, ownership, causation, dependency, influence, and knowledge transfer.

## 8. Narrative frame and epistemic status

**Phase 2.3 implementation:** `narrative_frames` stores project-scoped frame trees with a default
objective root. `narrative_timelines` stores story roots and branches. `storyOrder`, `revealOrder`,
and `manuscriptOrder` are separate axes. Existing fact and relationship frame/timeline values are
not rewritten in this slice. See [ADR 0015](../adr/0015-narrative-frames-and-time.md).

**Phase 2.4 implementation:** `scenes` and `events` are separate project-scoped tables. A scene
stores `document_id`, a committed `revision_id`, and a top-level `start_block`/`end_block` range.
An event has no document link and may stand alone. Both store a frame, optional timeline, optional
location entity, three independent order values, review state, and archive time. Order uniqueness
is partial per table, timeline bucket, and axis. `scene_events`, `scene_participants`,
`event_participants`, and `event_evidence` keep links without copying source text. See
[ADR 0016](../adr/0016-scenes-and-events.md).

Every claim/event that may be affected by storytelling layers should be associated with a frame or have an explicit outer-frame default.

Represent:

- objective/canonical author-established state (when defined)
- narrator assertion
- character account
- legend/folklore
- dream/vision
- hypothetical/imagined event
- forged or deceptive account
- embedded fictional work
- reader inference
- unresolved status

The system must not promote a story told inside the story into outer-world fact.

## 9. Character state and world state

**Phase 2.5 implementation:** `world_profiles` stores one active static profile per location or
organization entity. A profile derives its kind from the entity, may name a same-kind parent and an
organization seat location, and stores summary, details, founded and dissolved labels, review, and
archive history. `world_profile_evidence` links shared evidence. Parent cycles are rejected and an
entity kind cannot change while an active profile exists. This is a static foundation only; no
dynamic state or event consequence is stored. See [ADR 0017](../adr/0017-world-records.md).

**Phase 4.1 implementation:** `character_profiles` stores one enduring author-entered profile per
active character entity; `character_states` stores multiple time-varying states with a required
active frame, optional active timeline and event, time and validity labels, and archive time.
Shared evidence links cover both tables. See [ADR 0025](../adr/0025-character-profiles-and-states.md).

**Phase 4.2 implementation:** `character_knowledge` stores author-entered stance, accuracy, frame,
timeline, event, time, and validity labels per character claim; `reader_reveals` stores committed
manuscript anchors and excerpts for what the reader has been shown. See
[ADR 0026](../adr/0026-character-knowledge-and-reveal-boundaries.md).

Represent time-varying state as versioned facts or state snapshots with explicit valid-time ranges and evidence. Keep enduring traits distinct from temporary states.

Examples:

- Character belief at story time T.
- Character physical condition at T.
- Location political control at T.
- Organization leadership at T.
- City's population or condition after event E.

## 10. Plot model

Plotlines are not chapters. A plotline may span books and contain or connect to other plotlines. Support:

- parent/child plotline relationships
- dependencies
- convergence and divergence
- temporary dormancy
- resolution status
- unresolved question/promises
- participating entities/events/scenes
- timeline/branch membership
- narrative importance and author annotations

## 11. Style and creative profiles

**Phase 2.6 implementation:** `project_style_profiles` stores one local profile per project. It
holds audience, genres, point of view, tense, narrative distance, voice notes, style preferences,
an avoid list, and content boundaries. Point of view, tense, and distance use fixed values. Genres
are validated JSON. The profile is author intent only; it has no evidence, review state, archive,
restore, or history, and it does not analyze prose or call a model. See
[ADR 0018](../adr/0018-project-style-profile.md).

Store authorial style profiles and per-project overrides. Support:

- qualitative preferences
- examples marked positive/negative
- explicit rules and exceptions
- character voice profiles
- narrator/POV profiles
- style revisions over time
- author feedback on suggestions

Do not derive a permanent preference from a single accepted edit.

## 12. Visual assets

**Phase 5.1 implementation (schema 19):** `visual_assets` stores local image metadata:
title, type (`character`, `location`, `environment`, `scene`, `event`, `object`, `map`,
`diagram`, `mood_board`, `storyboard`, `cover`, `interior_illustration`, `promotional`,
`other`), origin (`imported`, `retrieved`, `generated`, `application_rendered`), lifecycle
status (`reference`, `exploratory`, `candidate`, `approved`, `production_ready`, `published`,
`superseded`), independent publication status (`unreviewed`, `approved`, `not_approved`) with
note and review time, description, alt text, project-relative file path, original file name,
SHA-256 content hash, MIME type (`image/png`, `image/jpeg`, `image/webp`), byte size (≤12 MiB),
source URL, creator, attribution, license, restrictions, future-origin provider/model/prompt/
generation settings, and timestamps. `visual_asset_entities` links assets to entities with a
composite unique pair, cascading asset cleanup, restrictive entity delete, and a project/entity
index; writes accept active same-project entities only and reads resolve archived entities with
labels. Binaries live under `assets/images/<asset-id>/`, not in SQLite. Imports validate PNG,
JPEG, or WebP magic bytes, hash the file, and copy atomically; failed writes leave no orphan row
or directory. Lifecycle approval and publication rights are independent: superseded is terminal
and allowed only from approved or later, published requires publication approval, provenance
edits reset publication review, and published assets cannot edit provenance until moved out of
Published. Content reads return base64 only for safe same-project asset paths and report missing
files clearly. No external provider, retrieval, generation, boards, graphs, or maps exist in
this slice. See [ADR 0030](../adr/0030-visual-assets-and-publication-rights.md) and the
[visual asset lifecycle specification](../components/visual-asset-lifecycle.md).

**Phase 5.2 derived story map (read model):** `get_story_map` adds no table, column, migration, or
stored layout. It derives `StoryMap { frames, timelines, defaultFrameId, entities,
relationships, scenes, events }` on read from active records in the open project using existing
DTOs and loaders. Active relationships are included only when both endpoints are active, active
scene and event records keep their existing links, order axes, review state, and evidence, and
archived records are excluded. Output order uses stable field/name/id tie-breakers. Project scope
comes from the open session; output is deterministic; no edge is inferred from chronology and no
coordinate is stored. Schema version remains 19. See
[ADR 0031](../adr/0031-derived-story-graph-and-timeline.md) and
[phase-5.2-plan.md](../planning/phase-5.2-plan.md).

## 13. Derived data and rebuildability

Embeddings, search indexes, generated summaries, extraction candidates, and model caches are derived. Their model/version/configuration must be recorded. They must be rebuildable without deleting author-confirmed facts or manually curated records.

**Phase 5.3 visual boards (schema 20):** `visual_boards` stores each author-curated visual canon
or mood board (id, project_id, required trimmed title ≤200, description ≤2000, immutable
`board_kind` `canon` or `mood`, created/updated timestamps, project/title index).
`visual_board_items` stores ordered layout metadata separately from the records it references:
id, project_id, board_id foreign key cascading on board deletion, `item_type` (`visual_asset`,
`entity`, `scene`, `event`, `meaning_record`), target_id, size (`standard`, `wide`, `tall`),
optional group_label ≤80, note ≤1000, sort_order ≥0, and timestamps, with unique
`(board_id, item_type, target_id)` and indexes on board order and target. Targets are validated
polymorphically in Rust on write against active same-project records; there are no cross-type
foreign keys. Reads resolve archived targets with labels and missing targets as explicit
unavailable items. Canon boards accept only canon-approved visual assets; mood boards accept
non-superseded assets and mark unapproved assets exploratory; existing canon items whose asset
loses approval keep a warning. Writes never change visual assets, entities, scenes, events,
meaning records, or the manuscript. Schema version is 20. See
[ADR 0032](../adr/0032-visual-boards.md) and
[visual-boards.md](../components/visual-boards.md).

**Phase 5.4 location maps (schema 21):** `location_map_placements` stores optional author region
overrides separately from referenced records: id, project_id, entity_id, required trimmed
`region_label` ≤80 characters, created_at, and updated_at, with unique `(project_id, entity_id)`,
restrictive entity delete, and a project lookup index. A row exists only while an explicit region
is saved. Effective region is computed on read: explicit region, else nearest ancestor effective
region, else root location name; descendants inherit unless they override, and clearing restores
derivation. `get_location_map` returns active same-project locations with entity, active world
profile (parent, summary, details, review, evidence), explicit/effective region, depth/path,
active children, seated active organizations, active scenes and events at the location, and
active transitions affecting it, in deterministic order. `save_location_map_placement` and
`clear_location_map_placement` validate active locations and region labels, are project-isolated,
and are audited as `location_map.placement_saved` or `location_map.placement_cleared`. Writes
never change entities, world profiles, scenes, events, transitions, or the manuscript. Schema
version is 21. See [ADR 0033](../adr/0033-location-maps.md) and
[location-maps.md](../components/location-maps.md).

**Product gap slice (schema 22):** `editorial_signals` stores deterministic offline editorial
signals for committed manuscript text: id, project_id, document_id, revision_id, block_id,
block_index, char_start, char_end, rule, detail, excerpt, status (`open`, `intentional`,
`dismissed`), created_at, and updated_at, with indexes on project/status and document, and
constraints on rule and status. Rules are `long_paragraph` (180 words), `long_sentence` (45
words), `repeated_opening` (three consecutive same-opening sentences), and `filler_phrase`
(versioned phrase list). Chapter metrics (average sentence length, dialogue share) are derived
in the same read model, not stored as quality scores. Rescans replace open rows and keep
terminal author decisions, marking signals whose revision or anchor changed as stale. No model
provider or network call exists; ADR 0035 defines the provider boundary. Project archive
(`.coauthorarchive`, DOCX export), record search, batch review, lifecycle operations, and chapter
split add no schema change beyond 22 and are documented in ADR 0034, ADR 0036, and ADR 0037.

**Phase 6.3 local assistant (schema 23):** `project_assistant_settings` stores per-project
permission (`project_id` primary key, `allow_local_assistant` 0/1 check, `updated_at`); an
absent row means denied. `intelligence_runs` stores run provenance without request or response
content: id, project_id, template_id, template_version, status (`running`, `completed`,
`cancelled`, `failed`), scope_digest, model, endpoint_origin (scheme/host/port only),
context_tokens, max_output_tokens, timeout_seconds, safe error_code/error_message, created_at,
and completed_at, with a composite unique `(project_id, id)` and project/created index.
`intelligence_suggestions` stores completed advisory draft text: id, project_id, run_id,
template_id, content, status (`ready`, `dismissed`), created_at, and dismissed_at, with a
composite foreign key `(project_id, run_id)` cascading on run delete and run/project indexes.
Interrupted `running` rows become `failed` with code `interrupted` on project open. Schema 23
keeps manifest schema 1 and the archive format unchanged; no secrets, recovery drafts, or
settings are stored in project rows. See [ADR 0040](../adr/0040-local-assistant-runtime.md) and
[local-assistant.md](../components/local-assistant.md).

**Phase 6.5 advisory notes (schema 24):** `advisory_notes` stores cited notes extracted from
completed local drafts: id, project_id, run_id, suggestion_id, template_id/template_version,
title, separate observation and suggestion text, status (`open`, `intentional`, `dismissed`),
created_at/updated_at/decided_at, cascading run/suggestion foreign keys, and project indexes.
`advisory_note_anchors` stores id, project_id, note_id (cascade), ordinal, kind (`manuscript` or
`record`), manuscript source fields (document id/title, revision id/number, block index, character
range, excerpt, SHA-256 excerpt hash), or record source fields (record id/kind/label, excerpt),
with an exactly-one-kind check, unique `(note_id, ordinal)`, and project/note indexes. Notes
require at least one valid anchor. Stale state is computed on list and never stored. Dismissing a
raw draft dismisses open linked notes and preserves intentional ones. Manifest schema stays 1 and
no prompts, response bodies, secrets, or excerpts are written to audit payloads. See
[ADR 0041](../adr/0041-revision-aware-advisory-notes.md) and
[advisory-notes.md](../components/advisory-notes.md).

**Phase 6.2 scoped context preview (read model, no schema change):** `get_context_package`
returns a deterministic, read-only `ContextPackage` for an author-selected scope of active
chapters or one inclusive committed block range, with optional narrative frame, timeline, and
reveal limit, and include flags for style profile, brief metrics, entities, facts,
relationships, scenes, events, character states, knowledge boundaries, continuity, meaning
records, and signals. It adds no table, column, migration, cache, or stored output. Sections
follow fixed order with per-entry document/revision/block/character or record provenance;
exclusions carry category, label, count, and reason; character and token estimates use a fixed
4 characters per token; scopes above 2,000 tokens warn and above 12,000 tokens fail without
truncation; and a deterministic SHA-256 digest covers canonical scope, entries, exclusions, and
warnings. Unsaved recovery drafts, archived chapters, rejected/superseded/stale records, decided
signals, and out-of-scope records are excluded with reasons. The read records no audit event and
never changes manuscript or canon. Schema remains 22 and manifest schema stays 1. ADR 0039 and
[`context-preview.md`](../components/context-preview.md) document the rules.

**Phase 6.1 editorial brief (read model, no schema change):** `get_editorial_brief` derives an
`EditorialBrief` with reading-order `EditorialChapterBrief` rows from active documents, current
committed revisions, and saved review records. It adds no table, column, migration, cache, or
stored output. Metrics use the shared sentence helper, a fixed 200 words per minute reading
estimate, and whole-block dialogue share; open counts reuse current-revision signals, the shared
review queue, continuity findings, and the canon review summary. Open signals on older revisions
are excluded as stale. The read records no audit event and never changes manuscript or canon.
Schema remains 22 and manifest schema stays 1. ADR 0007 fixes the provider/consent boundary and
enables no provider; ADR 0038 and [`editorial-brief.md`](../components/editorial-brief.md)
document the surface and rules.

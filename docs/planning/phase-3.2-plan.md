# Phase 3.2 plan: scene and event extraction

- **Status:** accepted for implementation
- **Requirements:** NI-004, NI-005
- **Depends on:** Phase 3.1, schema version 9
- **Decision:** [ADR 0020](../adr/0020-scene-and-event-extraction.md)
- **Schema:** version 10
- **Platform:** desktop-only power-user UI

## Goal

Propose scenes and events from committed manuscript structure and explicit event language. The
author reviews every proposal. A scan never changes an author-entered scene or event, and no world
state changes automatically.

## Scope

- deterministic scene sections from chapter and section markers;
- scene titles from headings, opening sentences, or the chapter title;
- event proposals from sentences with an explicit time cue and change verb;
- committed revision, block, character range, excerpt, basis, and explanation;
- review queue with confirm, reject, edit before save, and source jump;
- atomic creation of the confirmed scene or event;
- preserved decisions across rescans.

Out of scope: model use, new entities, coreference, automatic merge, world-state changes, graph or
timeline views, bulk acceptance, archive restore, and mobile layouts.

## Schema 10

Create `scene_proposals`:

- ID, project, document, revision, start block, end block;
- title, summary, title basis, explanation;
- excerpt;
- state, review note, created/updated/reviewed times;
- confirmed scene ID.

Create `event_proposals`:

- ID, project, document, revision, block, character start and end;
- title, summary, title basis, explanation;
- excerpt and excerpt start;
- state, review note, created/updated/reviewed times;
- confirmed event ID.

Checks:

- non-negative block and character offsets; end after start; end block at or after start block;
- non-empty trimmed title and excerpt; excerpt start inside the excerpt;
- state in `unreviewed`, `confirmed`, `rejected`;
- confirmed rows have one created record and a review time;
- rejected rows have no created record and a review time;
- unreviewed rows have neither a created record nor a review time;
- one anchor per document and revision.

Indexes: project/state, document/revision, and confirmed record.

Add migration 0010 and raise `LATEST_SCHEMA_VERSION` to 10. Back up a version 9 database before
upgrade. Keep migrations 0001–0009 unchanged.

## Domain extraction

Add `domain/scene_extraction.rs`.

### Scene sections

- Start at block 0.
- Start a new section at a heading node or horizontal rule.
- Start a new section after a paragraph that is exactly a divider: `***`, `* * *`, `---`, or
  `# # #`.
- The marker belongs to the section it opens for headings. Divider paragraphs are excluded.
- Ignore sections with no prose.
- If there is no internal marker, return one section for the whole chapter.

Title rules, in order:

1. the first non-empty heading in the section;
2. the first non-dialogue sentence of 3–120 characters, with its terminal punctuation removed;
3. the chapter title.

Record `heading`, `opening_sentence`, or `chapter_title` as the title basis. Explanation names the
marker and the title rule. Do not invent a summary.

Excerpt: up to 500 raw characters from the first prose block.

### Event sentences

Split non-empty block text into sentences at `.`, `!`, and `?` followed by whitespace or the end,
while keeping closing quotes. Preserve raw Unicode scalar offsets.

A sentence becomes a proposal only when all are true:

- length is 12–240 characters;
- it is not a question;
- it contains an explicit temporal cue in its first 40 characters: `On`, `In`, `At`, `After`,
  `Before`, `When`, `Then`, `Later`, `That night`, `That morning`, `The next`, an explicit year
  such as 1813, or a month name;
- it contains a past-tense change verb from a bounded list: arrived, departed, left, died, killed,
  married, buried, found, lost, stole, gave, took, opened, closed, began, ended, returned,
  escaped, rescued, attacked, surrendered, agreed, refused, promised, betrayed, met, fought, won,
  built, burned, destroyed, moved, sold, or bought;
- the verb is not directly negated by `not`, `never`, or `n't`;
- the sentence is not only dialogue or a stage direction.

Title: the sentence without its terminal punctuation, limited to 120 characters. Summary: the full
sentence. Explanation quotes the cue and verb. Excerpt: up to 500 characters around the sentence,
with its start index.

No entity, location, or participant is inferred.

## Service

Add `application/scene_extraction.rs`.

### Scan

1. Read every active document and its current revision before one write transaction. If any
   revision cannot be read, fail before writing.
2. Skip archived documents and count them.
3. Build proposals for every scene section and event sentence.
4. In one transaction:
   - remove unreviewed proposals whose current-revision anchor is gone;
   - update unreviewed proposals at the same anchor if content changed;
   - insert new proposals;
   - preserve confirmed and rejected rows;
   - write one `scene_event_proposal.scan_completed` audit event.
5. Return documents, blocks, proposals created/updated/removed, skipped archived documents, and
   elapsed milliseconds.

### List

Filter by proposal type (`scene`, `event`, or all), state, and document. Use a stable order by
document title, block, and ID. Return counts independent of the active state filter, plus total,
limit, and offset.

### Resolve

Scene confirmation:

- require `unreviewed`; reject if stale or already reviewed;
- validate the title override or proposal title and summary override;
- apply the project default frame;
- create a scene with the proposed revision and block range, with all optional fields null;
- mark the proposal confirmed and link the scene in the same transaction;
- audit `scene_proposal.confirmed`.

Event confirmation:

- run the same source/state checks;
- create an event with the default frame and the proposal title/summary;
- create evidence for the proposed block and sentence range;
- mark the proposal confirmed and link the event in the same transaction;
- audit `event_proposal.confirmed`.

Rejection sets `rejected` and `reviewed_at`, stores the optional note, and is terminal. It writes
`scene_proposal.rejected` or `event_proposal.rejected`.

No created record is touched by a later scan.

## DTOs and commands

Add `dto/scene_extraction.rs`, re-exported from `dto/mod.rs`:

- `SceneEventProposalKind`;
- `SceneEventProposalStatus`;
- `SceneProposal`;
- `EventProposal`;
- `SceneEventProposal` enum with tagged variants;
- `SceneEventProposalCounts`;
- `SceneEventProposalList`;
- `ListSceneEventProposalsInput`;
- `ScanSceneEventProposalsResult`;
- `SceneEventProposalAction`;
- `ResolveSceneEventProposalInput`;
- `ResolveSceneProposalInput` and `ResolveEventProposalInput` only if the shared shape becomes
  unclear.

Commands:

- `scan_scene_event_proposals`;
- `list_scene_event_proposals`;
- `resolve_scene_proposal`;
- `resolve_event_proposal`.

Register commands in the Tauri adapter and `lib.rs`, add them to `CommandMap`, and implement full
browser-mock parity in `mock/scene-extraction.ts`.

## UI

1. Split `scenes-and-events-drawer.tsx` without behavior changes:
   - `scenes-and-events-drawer.tsx`: state and orchestration;
   - `scenes-view.tsx` and `events-view.tsx`: list and detail layout;
   - `scene-record.tsx`, `event-record.tsx`;
   - `scene-dialog.tsx`, `event-dialog.tsx`, `event-evidence-dialog.tsx`;
   - `scene-event-ui.tsx`: shared labels, badges, empty states, order fields, confirmations.
2. Add a **Proposals** tab to the drawer:
   - scan button and result summary;
   - type control (All, Scenes, Events);
   - status chips (All, Unreviewed, Confirmed, Rejected);
   - document filter and load more;
   - cards with title, chapter/revision/block, excerpt, basis, and explanation;
   - source jump.
3. Review dialog:
   - source excerpt and explanation;
   - editable title and summary;
   - scene block range or event sentence metadata;
   - Confirm and two-step Reject;
   - on confirm switch to the matching view and select the new row.
4. Keep the editorial style. At 760×900, no horizontal overflow, no text below 10 px, and no
   hidden footer. Avoid nested scroll traps.

## Tests

Domain:

- headings, horizontal rules, all divider paragraphs, and whole-chapter fallback;
- heading title, first-sentence title, chapter fallback, dialogue exclusion, and 120-character
  limit;
- temporal cues, each verb category, negation, questions, length bounds, and false positives;
- Unicode offsets, apostrophes, emoji, excerpt edges, and duplicate anchors;
- an attributed public-domain prose case.

Rust:

- fresh version 10, v9→v10 upgrade, backup, and every constraint;
- project isolation, archived documents, and unreadable revision before write;
- idempotent rescans, content updates, stale removal, and preserved decisions;
- confirm creates a scene with the default frame and exact range;
- confirm creates event evidence with the exact sentence range;
- title/summary overrides, stale confirmation failure, terminal rejection, and audit events;
- no changes to confirmed scenes or events on rescan.

Frontend:

- mock parity for scan, list, resolve, stale, and isolation;
- RTL for scan, filter, edit, confirm, two-step reject, and move to the confirmed view;
- Playwright for the full proposal flow, source return, archived chapters, and stale revision;
- axe for the Proposals view and review dialog.

## Documentation

Add this plan and ADR 0020. Update the component spec, data model, architecture overview, roadmap,
requirements traceability, deferred work, README, AGENTS, spec index, WORKLOG, and CHANGELOG.

## Work order and commits

1. `docs(narrative): plan scene and event extraction`
2. `refactor(desktop): split the scenes and events drawer`
3. `feat(narrative): add scene and event extraction`
4. `feat(narrative): review extracted scenes and events`
5. `feat(desktop): add the extraction review queue`
6. `test(narrative): cover extraction review in the browser`
7. `docs(narrative): mark scene and event extraction delivered`

## Gates

`pnpm check`, Rust tests, clippy, desktop Vitest, `pnpm test:e2e`, `pnpm test:a11y`,
`pnpm contracts:check`, desktop build, the three-size browser check, and `git diff --check`. Push
and confirm all five CI jobs. No pull request or merge.

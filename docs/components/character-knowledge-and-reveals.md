# Character Knowledge and Reader Reveals

- **Status:** implemented in Phase 4.2
- **Requirements:** NI-006, CH-001
- **Decision:** [ADR 0026](../adr/0026-character-knowledge-and-reveal-boundaries.md)
- **Schema:** version 15, migration `0015_character_knowledge_and_reveals.sql`
- **Platform:** desktop-only power-user UI

## Responsibility

Track what each character knows, believes, suspects, misunderstands, or conceals at a story point,
and when the reader has been shown a claim. Knowledge and reveals are author-entered canon. The
component does not infer claims, merge meanings, score spoilers, or propagate knowledge.

## Character knowledge

One active character may have many knowledge records. Each record stores:

- claim (required, trimmed, ≤4,000 characters) and normalized claim (Unicode lowercase with
  collapsed whitespace; punctuation preserved);
- stance: `knows`, `believes`, `suspects`, `misunderstands`, or `conceals`;
- accuracy: `accurate`, `inaccurate`, or `unknown`;
- required active frame, optional active timeline and event;
- optional time label, valid-from label, valid-to label;
- review status, note, and time, archive time, and timestamps.

Author entry is explicit provenance. Evidence is optional, and every card shows author provenance
plus its evidence or a clear no-evidence statement. Editing resets review to `unreviewed` and
clears note and review time. `superseded` is terminal for edit, review, and evidence changes.
Archived records leave active lists, remain in history, and cannot change. Active knowledge lists
with dated rows first in stable time order, then creation time and ID.

## Conflicts

A conflict warning appears when two active, non-archived, non-rejected, non-superseded records
share the same character, normalized claim, frame, and timeline, and either have different
non-unknown accuracy or are `knows` versus `misunderstands`. Both records stay visible. The author
can confirm, reject, defer, supersede, edit, or archive either record. Confirmation does not hide
the warning; no automatic resolution or propagation exists.

## Reader reveals

A reader reveal stores a claim and a committed manuscript anchor: document, revision, block index,
optional character offsets, snapshot excerpt, excerpt hash, timestamps, and archive time. Saving
validates the active document, committed revision, block, and range. A newer revision, missing
block, changed text, or archived source makes the reveal stale; the stored excerpt stays visible
and the source jump is disabled. Staleness never moves an anchor. Editing a stale reveal requires
choosing a current committed block explicitly.

Reveals list in manuscript/document order, then block, character start, creation time, and ID.
Matching character knowledge uses exact normalized-claim equality only. The UI labels this rule so
the author understands why a record matches or does not match.

## Evidence

`character_knowledge_evidence` joins knowledge records to shared `evidence` anchors with duplicate
protection and cascading cleanup. Unlinking deletes the evidence row only when no other join table
still references it. Shared staleness rules apply; stale anchors fail closed and never re-anchor.

## Commands

- `list_character_knowledge`
- `save_character_knowledge`
- `review_character_knowledge`
- `archive_character_knowledge`
- `link_character_knowledge_evidence`
- `unlink_character_knowledge_evidence`
- `list_reader_reveals`
- `save_reader_reveal`
- `archive_reader_reveal`

Rust rules live in `domain/knowledge.rs`, DTOs in `dto/knowledge.rs`, and the service in
`application/character_knowledge.rs`. Browser mock parity lives in
`apps/desktop/src/lib/mock/knowledge.ts`; Phase 4.1 character mock handlers live in
`apps/desktop/src/lib/mock/characters.ts`.

## UI

For character entities only, the Entities drawer adds **Knowledge and beliefs** after States over
time. Cards show stance, accuracy, review and conflict badges, claim, author provenance,
frame/timeline/event/time and valid labels, matching reader reveal with source jump or a clear
none message, shared evidence cards, and review actions (Confirm, Reject, Defer, Supersede
confirmation, Archive confirmation, Edit). Conflict warnings list each conflicting record's
stance, accuracy, and review with **Go to record** to scroll and focus that card. The dialog
groups claim/stance/accuracy and story context fields, explains that accuracy describes the story
rather than the character's belief, focuses claim, shows inline errors, supports `Ctrl/Cmd+Enter`,
and returns focus after save, archive, or cancel. Story-context queries refresh on open; selectors
stay disabled while loading or failed, and archived labels appear only after fresh data resolves.
Source jumps use the full `SourceTarget` (revision and character range) through the workspace
revision guard, reject a stale revision, and return through **Back to entities**. Review actions
keep focus on the knowledge card.

The Project dialog adds a **Reveals** tab after Narrative. It has document and status filters
(All, Current, Stale, No match with counts and a reset empty state), cards with claim, committed
excerpt and anchor, stale warning, source jump only when current, Edit, Archive confirmation, and
matching knowledge chips. Add/Edit mirrors the evidence block picker plus claim, requires an
explicit committed block choice, and shows the revision number from `CommittedBlocks` rather than
a UUID. Knowledge and reveal writes invalidate both query families because matching references
cross them.

All surfaces keep visible focus, labelled controls, keyboard access, named icon-only buttons, and
layouts usable at 1440×1000, 1280×800, and 760×900. Knowledge and reveal dialogs focus the claim
field, submit with `Ctrl/Cmd+Enter`, and show a visible shortcut hint. The seven Project tabs use
Left/Right/Home/End roving focus and wrap at small desktop widths.

## Out of scope

- model extraction, semantic claim matching, or spoiler scoring;
- automatic knowledge propagation or inferring what a reader knows;
- narrator/author/canon availability layers beyond authored knowledge and reader reveals;
- graphs, timelines, or visual knowledge maps;
- changes to manuscript text or other narrative records.

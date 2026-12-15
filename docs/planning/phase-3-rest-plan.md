# Phase 3 Rest — Outline

This outline records the Phase 3 work after entity mentions. All slices are delivered: Phase 3.1
through Phase 3.6 each have an execution plan, with continuity analysis delivered in
[`phase-3.6-plan.md`](phase-3.6-plan.md).

Phase 3.1 is detailed in [`phase-3.1-plan.md`](phase-3.1-plan.md). It adds deterministic name and
alias mentions with an author review queue. ADR 0019 records the architecture.

## 3.1 Entity mentions

Delivered by the Phase 3.1 plan:

- migration 0009 and mention anchors;
- exact name and alias matching with Unicode scalar offsets;
- scan, list, and resolve commands;
- the Mentions tab, filters, confirm and reject;
- source jump with a back action.

No automatic merge, new entity creation, or prose analysis.

## 3.2 Scene and event extraction

### Goal

Propose scenes and events from manuscript structure and explicit markers. The author reviews every
proposal.

### Scope

- detect chapter and section boundaries that suggest scene breaks;
- propose scene titles from the first sentence or a heading when that is reliable;
- propose events from explicit event language, not inference;
- carry the source revision, block range, and excerpt;
- show confidence as an explanation, never only a number;
- review queue with confirm, reject, and edit before save;
- no automatic world-state change.

### Dependencies

- Phase 3.1 anchor, review, and audit patterns.
- Existing scene and event records and their source anchors.
- Deterministic extraction only. Model-assisted extraction waits for Phase 6.

### Exit criteria

- A scan creates proposals without changing confirmed scenes or events.
- Every proposal opens its source and can be corrected.
- Re-scans preserve reviewed decisions and remove only unreviewed proposals whose anchor vanished.
- Rust, mock, RTL, Playwright, and axe coverage match Phase 3.1.

## 3.3 Dialogue attribution

### Goal

Show who speaks in a passage, with evidence and uncertainty. This is a reading aid, not an
automatic canon decision.

### Scope

- find quoted speech and the nearest explicit speech tag;
- support said, asked, replied, and similar verbs without a large verb list;
- separate speaker, addressee, and unattributed dialogue;
- preserve alternating-speaker ambiguity instead of guessing;
- store a revision anchor and excerpt for each attribution;
- review state: unreviewed, confirmed, rejected;
- no character voice generation.

### Dependencies

- Phase 3.1 mention anchors and review states.
- Entity aliases, including titles and nicknames.
- Phase 3.2 scene boundaries for local context.

### Exit criteria

- Unattributed and ambiguous dialogue remain visible as such.
- A confirmed attribution never rewrites manuscript text.
- Source jump selects the quoted passage.
- The component document records the attribution rules and limits.

## 3.4 Source-grounded search

### Goal

Search manuscript text and return results that point to a committed revision, document, and block.
Later search can use narrative records, but the source stays primary.

### Scope

- exact and case-insensitive text search;
- whole-word and phrase options;
- results grouped by document and revision;
- current revisions by default, with a clear historical option;
- stable ranking by document order, not opaque relevance;
- optional filters for entity mentions, scenes, events, and facts;
- open source at the exact block and character range;
- no semantic or embedding search in this slice.

### Dependencies

- The existing derived search index (`search_blocks`, `search_indexed_revisions`) and the
  `search_project` command.
- Phase 3.1 offset conversion helpers.
- A query contract that can later add derived records without changing the result shape.

### Exit criteria

- Results never point at a stale revision without saying so.
- Search does not upload text or call an external service.
- Large-project latency is measured on the 130k-word corpus.
- Keyboard navigation and result counts pass axe and Playwright.

## 3.5 Review queues

### Goal

One place to review derived narrative records without losing context or filters.

### Scope

- queue filters for record type, status, document, and age;
- counts independent of the active status filter;
- confirm, reject, edit, and open source from the queue;
- batch actions only when the author selects records explicitly;
- no automatic acceptance;
- preserve filters when returning from a source jump.

### Dependencies

- Phase 3.1 mention queue.
- Phase 3.2 and 3.3 review states.
- A shared review DTO and audit vocabulary.

### Exit criteria

- Each queue uses the same status words and keyboard behavior.
- A reviewed record cannot be changed by a later scan.
- The queue remains usable at 1280×800 and 760×900.
- Project isolation and audit coverage are proven in Rust and the mock.

## 3.6 Continuity analysis

Delivered in [`phase-3.6-plan.md`](phase-3.6-plan.md): schema 13, deterministic rules, three IPC
commands, the **Continuity** tab, review survival, stale sources, and full Rust, mock, RTL,
Playwright, and axe coverage. Phase 3 is complete.

### Goal

Point out possible contradictions between author-confirmed facts, scenes, events, and manuscript
passages. The author decides what is canon.

### Scope

- compare confirmed facts and event evidence within the same frame and timeline;
- detect explicit conflicts such as mutually exclusive locations or dates;
- show both supporting passages and the conflicting records;
- classify findings as possible, likely, or confirmed by the author;
- no silent fact correction and no automatic merge;
- no model inference in this slice.

### Dependencies

- Phase 3.1 mentions, 3.2 scenes and events, 3.3 dialogue, and 3.5 review queues.
- Frame and timeline context on facts and events.
- Temporal ordering rules from the narrative structure component.

### Exit criteria

- Every finding cites at least two source records.
- Dismissed findings stay dismissed after a re-scan.
- The author can open both sides of a conflict.
- The component document states which conflicts are out of scope.

## Cross-phase rules

- Derived data never overwrites author-entered canon.
- Every source anchor names a committed revision and fails closed when stale.
- Review decisions survive re-scans.
- Scans are explicit, local, and auditable.
- No Phase 3 slice adds a model provider or an external request.
- Each slice gets one execution plan, one ADR when the architecture changes, and its own
  schema/service/UI/test commits.
- Keep the 130k-word performance baseline current when a slice touches the editor or search.

## Suggested order

1. 3.2 scenes and events, because it reuses anchors and review.
2. 3.3 dialogue attribution, because it needs scene context.
3. 3.4 source-grounded search, because it improves navigation for all queues.
4. 3.5 review queues, after at least two record types exist.
5. 3.6 continuity, last, because it depends on confirmed records from the other slices.

Phase 3.4 may move earlier if search friction blocks review work. Do not start 3.6 before 3.2, 3.3,
and 3.5 are stable.

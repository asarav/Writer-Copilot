# Dialogue Attribution

- **Status:** implemented in Phase 3.3
- **Requirements:** NI-001, NI-003, NI-007, NI-008
- **Decision:** [ADR 0021](../adr/0021-dialogue-attribution.md)
- **Schema:** version 11, migration `0011_dialogue_attribution.sql`
- **Related:** [entity mentions](entity-resolution-and-aliases.md),
  [scenes and events](scenes-and-events.md), [ADR 0019](../adr/0019-entity-mentions.md),
  [ADR 0020](../adr/0020-scene-and-event-extraction.md)

## Contract

Dialogue attribution is a derived reading aid over committed manuscript blocks. One row records
one quoted span and a possible speaker and addressee. It never edits manuscript text, creates an
entity, or changes an author-entered record.

`dialogue_attributions` stores:

- id, project, document, committed revision, block index;
- quote start, quote end, quote text, excerpt, and excerpt start;
- status: `unattributed`, `candidate`, `ambiguous`, `confirmed`, or `rejected`;
- optional speaker and addressee entity IDs;
- tag verb, tag position (`before`, `after`, `none`), and basis (`explicit_tag`, `pronoun_tag`,
  `no_tag`, `ambiguous_tag`);
- plain-language explanation, review note, and created, updated, and reviewed timestamps.

Offsets are Unicode scalar positions in the raw top-level block text. The stored quote includes its
opening and closing marks. The stored excerpt keeps original spacing and is at most 500 characters.
`dialogue_speaker_candidates` stores one row per candidate entity and name or alias match. Candidate
rows read the current entity name and archived flag.

Schema constraints enforce non-negative offsets, `quote_char_end > quote_char_start`, trimmed
non-empty quote and excerpt, an excerpt start inside the excerpt, status/link/review-time rules,
`speaker_entity_id <> addressee_entity_id`, and one anchor per revision, block, and quote range.
Rejected rows clear both speaker and addressee. Confirmed rows require a speaker and a review time.

## Local rules

- Quote styles are straight and curly double quotes and curly single quotes. Straight single quotes
  are not dialogue because apostrophes make them ambiguous.
- A closing curly quote followed by a letter is treated as an apostrophe. Quotes must close in the
  same block. Unclosed quotes and quotes over 500 characters are skipped.
- A speech tag is searched up to 160 characters before or after the quote. The nearest explicit tag
  wins. A sentence boundary stops the search; dotted titles such as `Mr.` and `Mrs.` are not
  sentence boundaries.
- The speech-verb list is compact and fixed. Names and aliases are matched only for active
  character entities with the Phase 3.1 matcher.
- Tags before and after the quote are supported. `to <name>` and `told <name>` supply an optional
  addressee.
- One active character match yields `candidate`. Shared names or aliases yield `ambiguous` with all
  candidates. A pronoun tag or missing tag yields `unattributed`. Alternating speakers are never
  guessed.
- Nested quotes are not attributed separately. No confidence number is stored.

## Scan, list, and review

A scan loads active character names and aliases and reads every current active revision before one
write transaction. It fails before writing when a revision cannot be read. It skips archived
documents, counts unclosed and long quotes, preserves confirmed and rejected rows, updates
unreviewed rows at the same anchor, inserts new rows, and removes unreviewed rows whose revision is
no longer current or whose anchor vanished. One `dialogue_attribution.scan_completed` audit event
stores counts only.

The list shows current revisions only, filters by status and document, returns counts independent
of the status filter, orders by document position, block, quote start, and ID, and paginates with a
default of 50 and a maximum of 100. Rows include speaker and addressee names, candidates with
archived flags, tag metadata, explanation, note, and review time.

Confirm requires the current revision, an active character speaker, and an optional active
character addressee different from the speaker. A confirmed row may be corrected. Rejection is
terminal and clears speaker and addressee. Confirmation and rejection write audit events with IDs
and status values only; quote text is never copied into audit. Neither action changes the
manuscript.

## Commands

| Command                        | Result                           | Purpose                                     |
| ------------------------------ | -------------------------------- | ------------------------------------------- |
| `scan_dialogue_attributions`   | `ScanDialogueAttributionsResult` | Scan current committed chapters             |
| `list_dialogue_attributions`   | `DialogueAttributionList`        | Filter, count, and paginate attributions    |
| `resolve_dialogue_attribution` | `DialogueAttribution`            | Confirm, correct, or reject one attribution |

The browser mock mirrors scanning, filtering, review, stale revision checks, archived-character
checks, and skipped quote counts.

## UI

The **Dialogue** tab sits in the Scenes & events drawer between **Events** and **Proposals**. It
has a scan button with inline result feedback, chapter and status filters with counts, load more,
and skipped-source details. Rows show the quote, chapter, revision, block, speaker or suggestion,
addressee, tag basis, explanation, note, review action, and source jump.

The review dialog shows the quote and tag metadata, candidate radios with match kind (archived
candidates are disabled), an active-character select for unattributed lines or corrections, an
optional addressee select, a note, confirm/update, and a two-step terminal reject. The body scrolls
inside a maximum-height dialog while the footer stays visible. Source jump verifies the current
revision and selects the exact quote range; the toast back action reopens the Dialogue tab.

The drawer tabs expose `aria-controls`, linked tab panels, roving focus, and Arrow, Home, and End
keys. The layout is checked at 1440×1000, 1280×800, and 760×900. There is no model call, voice
generation, bulk acceptance, pronoun resolution, nesting attribution, or mobile layout.

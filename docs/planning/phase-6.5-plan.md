# Phase 6.5 Plan: Revision-Aware Advisory Notes with Citations

- **Date:** 2026-12-16
- **Status:** delivered
- **Decisions:** ADR 0041, ADR 0040, ADR 0007
- **Schema:** 24 (`0024_advisory_notes.sql`); project manifest stays 1
- **Surfaces:** **Review** → **Advisory notes**; **Review** → **Context preview** → **Local draft**

## Scope and acceptance criteria

1. A version 2 local draft template requests 1–6 notes in the
   `NOTE / OBSERVATION / SUGGESTION / SOURCES` format using deterministic `[C#]` labels.
2. Completing a local run stores only cited notes with at least one valid anchor. Observation and
   suggestion are separate strings. Unknown or non-anchorable labels are ignored. Uncited raw
   drafts remain in Local draft with `advisoryNoteCount = 0`.
3. Manuscript anchors store document, revision, block, character range, excerpt (bounded 600
   characters), and SHA-256 of the full block. Record anchors store record id, kind, label, and
   excerpt for `entity`, `fact`, `relationship`, `scene`, `event`, `character_profile`,
   `character_state`, `character_knowledge`, `reader_reveal`, `continuity_finding`,
   `meaning_record`, and `editorial_signal`. Derived style-profile and editorial-brief entries are
   not anchorable.
4. Listing notes fails closed: manuscript sources become stale after a new committed revision,
   missing block, changed section, archived document, or unreadable revision; record sources
   become stale when the record is missing or inactive. Stale excerpts stay visible and source
   jumps are disabled.
5. Authors can filter **Open / Intentional / Dismissed**, copy a note, open a fresh passage, mark
   intentional, dismiss, and reopen. Dismissing a raw draft dismisses its open notes and leaves
   intentional notes alone. All changes are audited with ids/statuses only.
6. No command edits manuscript, revisions, canon, or existing decisions except the requested note
   status. No provider, network call, secret, or prompt/response body is added.
7. Mock parity, Rust tests, RTL tests, Playwright author flow, and axe checks pass. The existing
   five gates stay green.

## Schema 24

- `advisory_notes(id, project_id, run_id, suggestion_id, template_id, template_version, title,
observation, suggestion, status, created_at, updated_at, decided_at)` with cascading run and
  suggestion foreign keys and project/created/status indexes.
- `advisory_note_anchors(id, project_id, note_id, ordinal, kind, document_id, document_title,
revision_id, revision_number, block_index, char_start, char_end, record_id, record_kind,
record_label, excerpt, excerpt_hash)` with an exactly-one-kind check, unique `(note_id,
ordinal)`, cascade on note deletion, and project/note indexes.

## Commands and contracts

- `list_advisory_notes` → `AdvisoryNoteList` with computed anchor `state` and `staleReason`.
- `set_advisory_note_status({ input: { noteId, status } })` → `AdvisoryNote`.
- `LocalAssistantSuggestion.advisoryNoteCount` lets the raw draft panel link to extracted notes or
  explain why none exist.

## Trust boundary and privacy

Model output is untrusted plain text and renders as React text only. Prompt data is delimited as
untrusted reference data and citation labels are assigned by the app. The citation catalog lives
in memory with the prepared run and is not persisted. Audit payloads never include note text or
excerpts. No external provider exists.

## Verification

- Rust: parser tolerance/bounds/citation stripping; template v2 and labelled catalog; transactional
  note/anchor creation; no manuscript/revision mutation; manuscript stale after commit; record
  stale after archive; fail-closed behaviour; decision persistence, dismissal cascade, and audit;
  uncited output stores no notes; schema 23→24 backup and fresh schema 24.
- Mock: parser/staleness unit tests; schema 23→24 defaults; deterministic cited drafts; command
  parity; existing local assistant tests updated to v2.
- RTL: note rendering, observation/suggestion separation, filters/counts, copy, open passage,
  intentional/dismiss/reopen, stale disabled source, empty state, Local draft note count/link.
- Playwright: settings → Context preview → Run local draft → View advisory notes → Open passage →
  Back to review → Mark intentional → Reopen; no external requests, console errors, or apply/insert.
- axe: Advisory notes at three desktop sizes.
- Gates: `pnpm check`, `pnpm contracts:check`, `pnpm build`, `pnpm test:e2e`, `pnpm test:a11y`.

# ADR 0041: Revision-Aware Advisory Notes with Citations

- **Date:** 2026-12-16
- **Status:** accepted
- **Requirements:** PR-008, PR-009, PR-011; Phase 6.5 in
  [`phase-6-rest-plan.md`](../planning/phase-6-rest-plan.md)

## Context

Phase 6.3 stores opt-in loopback local drafts as untrusted plain text. Authors need reviewable
notes that point to committed passages or saved records, keep working when sources change, and
never edit manuscript or canon automatically. External providers are not needed for this step and
remain gated by ADR 0007 and a human licence/privacy review.

## Decision

1. **Review → Advisory notes is a fifth Review section.** It does not add a Project desk tab.
2. **Schema 24 stores derived notes and anchors.** `advisory_notes` holds one extracted note with
   separate `observation` and `suggestion` text, status `open | intentional | dismissed`, and
   provenance to the run and suggestion. `advisory_note_anchors` holds one or more manuscript
   anchors (document, revision, block, character range, excerpt, SHA-256 excerpt hash) or record
   anchors (record id, kind, label, excerpt). Notes and anchors are inserted in the same
   transaction as a completed suggestion. The project manifest stays schema 1.
3. **Versioned structured output.** Templates are version 2. Prompt data labels each included
   entry `[C1..Cn]` in deterministic order; a derived in-memory citation catalog travels with the
   live run and is dropped after completion. No prompt or response body is written to extra rows
   or audit payloads. Model output uses `NOTE`, `OBSERVATION`, `SUGGESTION`, and `SOURCES` fields.
4. **Untrusted parser, anchor-only notes.** A pure Rust parser tolerates markdown/case, strips
   citation tokens from display text, removes control characters, bounds text, and caps notes and
   anchors. Unknown or non-anchorable labels are ignored. A note is stored only when it has at
   least one valid anchor; otherwise the raw draft remains available and the suggestion count is
   zero. `style_profile` and `editorial_brief` derived entries are not anchorable.
5. **Freshness fails closed.** A manuscript anchor is current only when the document is active,
   its current committed revision id equals the anchor revision, and the block's SHA-256 text hash
   matches. A record anchor is current only while the record exists and is active (not archived,
   rejected, superseded, or dismissed where applicable). Missing data or read errors mark the
   anchor stale. Stale anchors stay visible with their snapshot excerpt, but source jumps are
   disabled. Note decisions still work.
6. **Author decisions are explicit and persistent.** `set_advisory_note_status` changes only the
   note status and writes an audit event with identifiers and statuses. Dismissing a raw draft
   dismisses its open notes and preserves intentional ones. There are no batch actions and no
   Apply/insert action. Applying means opening the normal editor at a fresh source passage or
   copying the note and editing the manuscript yourself.
7. **No network, provider, or mutation expansion.** No external provider, API key, telemetry, or
   automatic manuscript/canon edit is added. The loopback-only runtime boundary of ADR 0040 is
   unchanged.

## Alternatives

- Store notes only in the suggestion text: rejected because citations, staleness, and decisions
  cannot be queried or disabled reliably.
- Let a note with no citation appear as cited: rejected; notes require valid anchors.
- Store full prompts or model response bodies in provenance: rejected for privacy and storage
  minimisation.
- Add batch decisions now: rejected; individual review comes first, per ADR 0036.

## Consequences

- Schema 24 opens schema 23 projects with a pre-migration backup; existing plain drafts remain in
  **Local draft** without notes because version 1 output has no citation structure.
- Mock parity lives in `src/lib/mock/advisory-notes.ts`; `mock-backend.ts` only dispatches the two
  new commands. Splitting the legacy mock backend is deferred with an explicit trigger.
- Stale anchors are computed on list, so older notes remain honest as manuscripts and records
  change.

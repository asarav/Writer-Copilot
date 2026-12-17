# Advisory Notes Component Specification

- **Date:** 2026-12-17
- **Status:** delivered
- **Decisions:** ADR 0043, ADR 0042, ADR 0041, ADR 0040
- **Schema:** 26 (`advisory_notes`, `advisory_note_anchors`)

## Purpose

Turn an untrusted local draft into reviewable notes that cite committed passages or saved records.
Notes are advice for the author. They never rewrite manuscript or canon and are never presented as
quality scores.

## Surface

**Review → Advisory notes** is the fifth Review section. The Project desk keeps its existing ten
tabs. The section shows a short explanation, filters `Open / Intentional / Dismissed` with counts,
and a list of note cards. Empty, loading, and error states are explicit; an empty state links to
**Context preview**.

Each card shows:

- title, template label and version, status, and a `Source changed` badge when any anchor is stale;
- separate plain-text **Observation** and **Suggestion** blocks (empty suggestion omitted);
- compact **Dimension**, **Alternatives**, and **Uncertainty** blocks when present (creative
  templates always store these, using "Not stated by the model" when a field is missing);
- source cards: chapter title, block, revision number, excerpt, or record kind/label/excerpt;
- fresh manuscript anchor action **Open passage** through the normal editor source-jump flow,
  with **Back to review**; **Open record** for fresh entity, scene, and event records;
- stale source explanation and no source-jump button;
- **Copy note**, **Mark intentional**, **Dismiss**, or **Reopen**, plus the reminder that nothing
  is edited automatically. No Apply/insert action exists.

## Local draft integration

The **Local draft** panel in **Context preview** keeps raw untrusted draft Copy/Dismiss and gains a
note summary. When notes were extracted it shows the count and **View advisory notes**, which
switches the Review section. When no valid citations were extracted it says so and keeps the raw
draft available.

## Extraction and provenance

Templates are version 4 (Phase 6.7 adds `explore_creative_angles` and `suggest_story_directions`).
Existing templates request `NOTE / OBSERVATION / SUGGESTION / SOURCES`; creative templates also
request `DIMENSION`, `ALTERNATIVES`, and `UNCERTAINTY`. `[C#]` labels are assigned deterministically
by the app. Schema 26 widens stored template id checks and adds nullable bounded creative columns
while preserving existing notes and anchors. On completion, the pure parser strips citation tokens
from display text, bounds text (title 120, dimension 80, body/alternatives 1200, uncertainty 600,
excerpt 600 characters), caps six notes and eight anchors per note, and ignores unknown labels. A
note is stored only with at least one valid anchor. Missing creative fields on creative templates
store "Not stated by the model"; old notes keep null fields. Manuscript anchors store revision/block/range, excerpt, and SHA-256 of full block
text. Record anchors store record id/kind/label and excerpt for supported stored record kinds;
derived style-profile and editorial-brief entries are not anchorable.

Notes and anchors are inserted in the suggestion transaction. The citation catalog is held only in
memory while a run is live and is never persisted. Dismissing a raw draft dismisses its open notes
and preserves intentional notes.

## Staleness

Freshness is computed when notes are listed and fails closed:

- manuscript: active document, same current committed revision id, and matching current block hash
  (read failure or missing data is stale);
- record: record exists and remains active (not archived, rejected, superseded, or dismissed where
  applicable).

Stale anchors keep their snapshot excerpt for context but cannot jump to a source. Decisions work
on stale notes.

## Commands and audit

- `list_advisory_notes` → notes with anchors, computed `state`, and `staleReason`.
- `set_advisory_note_status` changes `open | intentional | dismissed`, sets `decidedAt`, and audits
  `advisory_note.status_changed` with previous/current status only.
- `dismiss_local_assistant_suggestion` also dismisses open linked notes and audits the count.

No model call, network request, secret, prompt/response body, manuscript edit, revision write, or
canon mutation is part of this component. No batch actions exist yet.

# Component Specification: Narrative Evidence and Provenance

## Responsibility

Provide the common evidence contract used by extraction, narrative analysis, creative critique, prose feedback, and publication generation.

## Platform scope

Writer Copilot is a desktop application for power-user writers. This component is designed for a
desktop window. Mobile and phone-width layouts, touch-first or phone-specific UI, and mobile
runtime support are out of scope and are not defects. A 760×900 check is a small desktop window
check, not a mobile target.

## Evidence record

An evidence record should identify:

- stable evidence ID
- project and document IDs
- revision ID
- source anchor
- excerpt or content hash
- evidence type
- origin method
- creation time
- extraction/model version where applicable
- review status
- linked claims

## Claim/evidence distinction

A claim is an interpretation or assertion. Evidence is the source material supporting or challenging it. One claim may have multiple supporting and contradicting evidence records. A source passage does not automatically prove every interpretation derived from it.

## Claim status

- unreviewed
- confirmed by author
- rejected by author
- deferred
- superseded

`disputed` and `unresolved` remain narrative-frame values (`unresolved`) or later review states;
Phase 2.1 stores the states above.

## Phase 2.1 stored shape

`evidence` stores project, document, committed revision, top-level node index, optional character
range, excerpt, SHA-256 of the excerpt, and creation time. `fact_evidence` links evidence to one or
more facts. The node label is `block-<index>`.

An anchor is current only when its revision is the document's current revision, the node exists,
and the excerpt hash matches. A newer revision, missing revision or node, or changed text makes it
stale. The app keeps the quoted excerpt and revision metadata; it never re-anchors silently.

Phase 3.1 uses the same rule for entity mentions. A mention stores scalar offsets against raw block
text, a surface, and a short excerpt with the surface start. The excerpt keeps original spacing and
is limited to 500 characters so the stored offsets and highlight agree. The editor converts scalar
offsets to UTF-16 only at the selection boundary.

## Provenance rules

- Author-entered canon must be distinguishable from model inference.
- Explicit textual statements must be distinguishable from implied meaning.
- Inferred causality must not be presented as explicit.
- Contradictory sources may coexist.
- A newer revision may supersede a claim without erasing its historical record.
- Model output must never be promoted to confirmed canon automatically.

## User actions

Phase 2.1 provides confirm, reject, defer, supersede, edit, and inspect source. A supersede
action asks for confirmation because the state is terminal. A superseded fact cannot be edited or
reviewed again. Split, merge, and dispute are not implemented. Every edit resets a reviewed fact
to `unreviewed`, and all changes preserve an audit trail.

## Acceptance criteria

Every high-impact narrative assertion can show why the system believes it, where it came from, and whether the author has reviewed it.

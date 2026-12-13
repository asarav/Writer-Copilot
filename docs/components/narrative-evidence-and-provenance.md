# Component Specification: Narrative Evidence and Provenance

## Responsibility

Provide the common evidence contract used by extraction, narrative analysis, creative critique, prose feedback, and publication generation.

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
- superseded
- disputed
- unresolved

## Provenance rules

- Author-entered canon must be distinguishable from model inference.
- Explicit textual statements must be distinguishable from implied meaning.
- Inferred causality must not be presented as explicit.
- Contradictory sources may coexist.
- A newer revision may supersede a claim without erasing its historical record.
- Model output must never be promoted to confirmed canon automatically.

## User actions

Confirm, reject, edit, split, merge, dispute, defer, and inspect source. All changes preserve an audit trail.

## Acceptance criteria

Every high-impact narrative assertion can show why the system believes it, where it came from, and whether the author has reviewed it.

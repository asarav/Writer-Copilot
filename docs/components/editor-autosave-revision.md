# Component Specification: Editor, Autosave, and Revision History

## Responsibility

Provide a responsive structured manuscript editor and durable persistence/recovery semantics.

## Document representation

Use a structured document tree rather than plain HTML as the canonical editing representation. Preserve semantic nodes and stable identifiers where possible. Define normalization rules and schema versioning for editor documents.

## Editing requirements

- keyboard-first operation
- undo/redo
- find/replace
- selection and source anchors
- scene breaks and chapter structures
- image/caption nodes where supported
- configurable editor appearance
- no dependency on model availability

## Persistence model

- Debounce ordinary autosave without risking loss of committed input.
- Use a durable write path and explicit save state.
- Separate transient editor state from committed document revisions.
- Ensure a save operation is atomic from the application's perspective.
- Avoid full-document rewrites where incremental persistence is more reliable and performant.
- Record content hashes for integrity and change detection.

## Revision model

Support automatic revisions, named snapshots, and restore operations. A restore creates a new revision; it does not erase intervening history. Comparison must identify inserted, deleted, and modified content at useful granularity.

## Recovery

On abnormal termination, detect an uncommitted recovery buffer or journal and offer recovery. Never silently discard recoverable text. If recovery is partial, state exactly what is restored.

## Source anchors

Narrative facts and editorial observations must reference a document revision and stable node/range anchors. When text changes, anchors may become stale. Re-anchoring must be conservative and visibly indicate uncertainty.

## Performance acceptance

Benchmark at 130k words and larger stress sizes. Measure typing latency, scrolling, chapter switching, autosave latency, undo/redo, and memory. Background NLP must not block editor input.

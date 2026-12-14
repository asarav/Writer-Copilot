# Phase 2.3 plan: narrative frames and time

- **Status:** delivered
- **Requirement slice:** NI-005, TP-001, TP-002, TP-003
- **Depends on:** ADR 0013, ADR 0014, schema version 4
- **Decision:** [ADR 0015](../adr/0015-narrative-frames-and-time.md) accepted; schema 0005
  delivered.

## Goal

Make narrative frames and timelines first-class, project-scoped records. Keep story order,
reveal order, and manuscript order separate. Let the author describe nested accounts and parallel
timelines without a graph.

## Delivered

- `narrative_frames` and `narrative_timelines` in schema version 5.
- One active default objective frame per project.
- Project-scoped frame and timeline trees with cycle checks, unique sibling labels, archive
  rules, and audit events.
- Idempotent seeding of the default frame, used legacy frame kinds, and legacy timeline labels.
- Frame and timeline commands, generated contracts, and full browser-mock parity.
- A Narrative structure view in the Project dialog with frame and timeline trees, create/edit
  dialogs, set-default, and archive confirmation.
- The shared `NarrativeOrder` DTO and bounded validator. Order columns and unique indexes land
  with scenes and events.
- Rust, mock, RTL, Playwright, and axe coverage.

## Scope boundaries

- No rewrite of existing fact or relationship frame/timeline values.
- No foreign keys from facts or relationships to the new records in this slice.
- No scenes, events, extraction, inference, graph, or timeline canvas.
- No restore for archived frames or timelines.
- Desktop-only UI. No mobile layout.

## Next slice

Phase 2.4 scenes and events. It needs ADR 0016 and schema 0006, and it will consume frame and
timeline IDs.

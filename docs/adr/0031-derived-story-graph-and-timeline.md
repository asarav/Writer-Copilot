# ADR 0031: Derived Story Graph and Timeline

- **Status:** accepted
- **Date:** 2026-12-16
- **Requirements:** VZ-003 (starts), TP-001, TP-002, TP-003 (visualized); TP-004 and TP-005 remain prepared, not delivered
- **Specification:** [Narrative structure](../components/narrative-structure.md), [Timeline and causality graph](../components/timeline-and-causality-graph.md)
- **Plan:** [Phase 5.2](../planning/phase-5.2-plan.md)

## Pressure

The structured narrative records from Phases 2–4 are already stored separately and can explain an
author's story: entities, saved relationships, scenes, events, narrative frames, timelines, and
independent story/reveal/manuscript order. An author still has to open records one by one to see
how they connect or how the story is ordered. Phase 5.2 needs a first native visualization that
is useful without creating a second copy of story state.

The product boundaries also matter. A graph that treats every saved relationship as a causal
claim would overstate what the data says. A timeline that sorts by manuscript order alone would
hide the separate story and reveal axes. A stored layout table would add migration, staleness,
and repair obligations before the author has asked to edit positions. The visual must also be
usable with a keyboard, a screen reader, and a small 760×900 desktop window.

## Decision

1. **Derive one project-wide snapshot on read; store nothing new.**
   - Schema version stays 19. There is no migration, new table, stored node coordinate, or cached
     graph copy.
   - `application/story_map.rs` adds read-only `get_story_map`, returning `StoryMap { frames,
timelines, defaultFrameId, entities, relationships, scenes, events }` using the existing
     DTOs and existing loaders. It reuses the active frame/timeline tree, active entities,
     active relationships, active scenes, and active events.
   - Relationships are included only when the relationship is active and both endpoints are
     active. Relationship evidence is preserved. Archived records are excluded.
   - Project scope comes from the open project session. Output order is deterministic with stable
     field/name/id tie-breakers so repeated reads and the browser mock agree.
   - The snapshot does not rewrite frames, timelines, order fields, review states, or evidence.

2. **Draw saved relationships only; do not infer causality or plotlines.**
   - Graph edges are saved entity relationships. Narrative frames and timeline labels filter the
     snapshot; chronology is never converted into an edge and no edge is marked as a cause.
   - The graph note says: “Only saved relationships are drawn; chronology is not treated as
     cause.”
   - TP-004 (causality distinct from chronology) and TP-005 (plotlines independent of chapter
     structure) stay deferred as authored models. The graph and timeline only prepare the
     surfaces where those later concepts can be shown. VZ-003 starts in this slice and completes
     with structured-data maps in 5.4.

3. **Keep the layout deterministic and the fallback always available.**
   - Nodes are laid out in a deterministic grid derived from the current filtered entity order.
     There is no random or force simulation, no saved position, and no pointer dragging in 5.2.
   - SVG draws lines for visual orientation, but it is hidden from assistive technology.
     Connections are also an accessible list of buttons and a read-only relationships table;
     scenes and events have read-only tables too. No information exists only on the canvas.

4. **Extend Narrative structure with a segmented switcher, not another Project tab.**
   - The **Narrative structure** tab keeps the existing Project tabs and gains three sections: **Story
     graph** (new default), **Timeline**, and **Frames & timelines** (existing frame and timeline
     management unchanged).
   - **Story graph** has search by label, entity-kind, relationship-kind, frame, and timeline
     filters, counts, reset, legend, roving arrow-key/Home/End node focus with Enter to inspect,
     connection buttons, and a table toggle. A `/` shortcut focuses the graph search.
   - **Timeline** has story/reveal/manuscript axis buttons, scenes-and-events/scenes/events scope,
     frame and timeline filters, search, deterministic ordered rows, and an explicit **No order
     set** group for missing order values with guidance to edit records. `/` focuses timeline
     search.
   - The inspector shows selected entity, relationship, scene, or event details with status,
     frame/timeline/order fields, and connections. **Open entity** closes the Project dialog and
     focuses that entity in the Entities drawer; **Open scene** and **Open event** open the
     Scenes & events drawer on the focused record. Evidence stays record-owned; relationship and
     event evidence can open the existing source contract when current, and stale evidence is
     disabled with its reason.
   - Empty states point to Entities or Scenes & events. Loading, error with retry, and
     no-match states are explicit. Layouts are list-first at 760×900 with no horizontal page
     overflow.

5. **Mirror the read model in the browser mock with author-useful demo data.**
   - The mock seeds four linked entities, four saved relationships, and locations on one scene
     and one event, so the demo graph is not blank. Scene and event order remains editable
     through existing dialogs; the seeded records demonstrate both ordered rows and missing
     order.
   - Mock parity tests cover empty state, project isolation, archived exclusion, relationship
     evidence preservation, deterministic output, and no synthetic causal edges.

## Alternatives rejected

- **Store a graph snapshot, coordinates, or causal edges.** Rejected because it duplicates
  authoritative records, needs migration and repair rules, and would suggest chronology or
  layout is authored data. 5.3 boards need their own layout ADR; causal authoring needs its own
  model and ADR.
- **Infer causal edges from order or adjacency.** Rejected because chronology is not cause and
  the product must not silently turn chronology into a claim.
- **Use a force-directed or randomized graph layout.** Rejected because the same data would move
  between reads and snapshots would be harder to verify. A deterministic grid from stable order
  is enough for a read-only overview.
- **Add an eleventh Project tab for the graph.** Rejected because the Project strip is already
  long, the graph, timeline, and frames/timelines are views of the same narrative structure
  subject, and the segmented switcher keeps the existing management discoverable.
- **Render the graph as an SVG-only image.** Rejected because nodes, edges, and selection would
  be inaccessible to keyboard and screen-reader users. HTML controls plus list/table fallbacks
  keep every item reachable.
- **Interpret narrative frames as causal barriers or force a single timeline.** Rejected
  because frames and timelines filter existing records independently; no new semantic rule is
  implied.

## Consequences

- No schema or project-file migration; `LATEST_SCHEMA_VERSION` remains 19 and the mock internal
  schema stays 19. The browser mock seed data changes for new demo state only.
- `get_story_map` joins the typed command map, Tauri handler registration, generated contracts
  (229 exported types), and mock router.
- Read costs scale with the project's active narrative records. The view does client-side
  filter/search over one snapshot and refetches when Narrative structure loads or after record
  mutations refresh the Project dialog.
- VZ-003 moves from planned to in progress: native graph and timeline are delivered in 5.2;
  structured-data maps remain planned for 5.4. TP-004 and TP-005 stay deferred as causal and
  plotline models.
- Native project export (WS-007) needs no new derived tables, but later curve/board slices still
  need their own schemas and export handling.
- Tests must keep Rust/mock parity on ordering, active filtering, project isolation, evidence,
  and deterministic output, plus Vitest, Playwright, and axe coverage at 1440×1000, 1280×800, and
  760×900.

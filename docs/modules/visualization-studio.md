# Visualization Studio Specification

## 1. Purpose

Help writers imagine, inspect, and communicate their fictional worlds through retrieved imagery, AI-generated imagery, and native structured visualizations.

## Implementation status (2026-12-16)

- Phase 5.1 delivers the local visual asset library and **Visuals** Project tab with local image
  imports, provenance, separate visual canon and publication rights, entity links, and search,
  rights filtering, standalone publication-note saving, and preview error retry (ADR 0030).
- Phase 5.2 delivers the read-only derived **Story graph** and **Timeline** inside **Narrative
  structure** (ADR 0031, schema unchanged at 19). Only saved relationships are drawn; chronology
  is not treated as cause; no layout or causal edge is stored.
- Phase 5.3 delivers author-curated visual canon boards and mood boards in the **Visuals**
  Library/Boards studio with schema 20, eight typed commands, explicit exploratory markers,
  ordered group/size layout, item notes, and accessible actions (ADR 0032).
- Phase 5.4 delivers structured-data location maps in the **Narrative structure** **Map**
  section with schema 21, three typed commands, derived region inheritance, optional author
  region overrides, keyboard schematic, inspector, table fallback, and region dialog (ADR 0033).
  VZ-003 completes.
- Retrieved or generated imagery (5.5), freeform board coordinates, board image/PDF export, and
  external map tiles or providers remain planned or deferred.

## 2. Capability families

### Character visualization

Portraits, turnaround sheets, expressions, clothing/equipment variants, age and chronology variants, visual development.

### Environment visualization

World landscapes, cities, architecture, interiors, settlements, atmosphere, lighting, seasons, and regional identity.

### Scene and event visualization

Storyboards, battle compositions, character interactions, pivotal scenes, spatial blocking, and mood studies.

### Structural visualization

Maps, routes, family trees, faction hierarchies, relationship graphs, timelines, plot graphs, event dependencies, and knowledge progression.

### Creative exploration

Mood boards, alternative designs, what-if visual interpretations, inspiration collections, and visual prompts for writer's block.

## 3. Three content sources

1. Retrieved imagery with source, creator, license, attribution, and retrieval date.
2. Locally generated imagery using optional local models.
3. Hosted generation using explicit external-transfer approval.

Native diagrams are generated from structured data and remain usable offline.

## 4. Workspaces

- asset gallery
- entity visual profile
- mood-board canvas
- comparison view
- map/atlas workspace
- graph and timeline workspace
- scene storyboard
- publication asset collection

Support notes, annotations, grouping, multi-entity links, history, source passage navigation, and export.

## 5. Writer's block support

Context-aware suggestions may include alternate atmospheres, location concepts, expressions/body language, scene compositions, lighting/weather, relationship comparisons, and visual alternatives. Suggestions must be gentle and user-initiated or configurable; avoid notification spam.

## 6. Visual continuity

Flag possible mismatches such as scars, eye color, clothing, weapons, architecture, or location layout. These are review prompts, not authoritative errors. Artistic variation is allowed.

## 7. Publication integration

Allow approved assets to be assigned to covers, chapter openings, maps, endpapers, illustrations, and promotional materials. Track publication-use rights separately from creative reference status.

## 8. Acceptance criteria

- Images can be imported and linked to entities without AI.
- Native maps/graphs reflect structured data.
- Generated images retain prompts/provider metadata where available.
- Canonical status requires author approval.
- Retrieved images retain license/attribution metadata.
- External generation discloses the content being sent.

# ADR 0032: Author-Curated Visual Canon Boards and Mood Boards

- **Status:** accepted
- **Date:** 2026-12-16
- **Requirements:** VZ-002, PR-002, PR-004
- **Specification:** [Visual boards](../components/visual-boards.md)
- **Plan:** [Phase 5.3](../planning/phase-5.3-plan.md)

## Pressure

Phase 5.1 gave the author a local visual library with provenance, visual canon approval, and
separate publication rights. Phase 5.2 derived a read-only story graph and timeline from saved
records. The next author need is a curated visual reference board: a place to arrange approved
context, or to explore early directions without implying that exploratory images are canon.

Boards must stay local-first and author-controlled. They must not select images automatically,
change asset approval or publication rights, or edit entities, scenes, events, or meaning records.
The layout must also remain usable from the keyboard and at the supported desktop sizes.

## Decision

1. **Schema version 20 stores boards and their item layout separately from referenced records.**
   - `visual_boards` stores id, project_id, required title (≤200), description (≤2000), immutable
     `board_kind` (`canon` or `mood`), created_at, and updated_at. Boards are listed by title
     case-insensitively, creation time, and id within one project.
   - `visual_board_items` stores id, project_id, board_id (foreign key to `visual_boards` with
     `ON DELETE CASCADE`), item_type (`visual_asset`, `entity`, `scene`, `event`,
     `meaning_record`), target_id, size (`standard`, `wide`, `tall`), optional group_label (≤80),
     note (≤1000), sort_order, and timestamps. Unique `(board_id, item_type, target_id)` prevents
     duplicates. Indexes cover board order and target lookup.
   - Targets use a polymorphic reference validated in Rust on write. The referenced tables keep
     their own integrity and deletion rules; there are no cross-type foreign keys. Reads resolve
     same-project targets and keep archived targets visible with an archived label. A missing
     target returns an explicit unavailable item instead of breaking the board.
   - Board writes never change visual assets, entities, scenes, events, meaning records, or the
     manuscript.

2. **Layout is an ordered, keyboard-accessible grid.**
   - Items occupy ordered slots (`sort_order`). Optional group labels create sections; groups are
     ordered by their first item.
   - Moving an item earlier or later swaps its slot with the adjacent item in the same group only.
     Moving between groups uses the item editor.
   - Three size presets are stored: Standard, Wide, and Tall. Each item can carry a short note.
   - Freeform drag placement and stored x/y coordinates are deferred. They would need a separate
     accessible authoring model and are not required for an author-curated board.

3. **Canon and exploratory intent stay distinct.**
   - A visual canon board accepts only canon-approved visual assets (`approved`,
     `production_ready`, or `published`), plus active entity, scene, event, or meaning-record
     cards. Other assets are not offered in its asset picker.
   - A mood board accepts any active, non-superseded visual asset. Every non-approved asset is
     marked **Exploratory · Not canon approved** in the picker and on its card.
   - If an asset on a canon board later loses approval, the item stays visible with a
     **Not canon approved** warning so the change is not hidden. Superseded and archived targets
     cannot be added.
   - A board holds at most 100 items. Adding a duplicate is rejected. Nothing is selected or
     approved automatically.

4. **Eight typed commands own all access.**
   `list_visual_boards`, `create_visual_board`, `update_visual_board`, `delete_visual_board`,
   `add_visual_board_item`, `update_visual_board_item`, `move_visual_board_item`, and
   `remove_visual_board_item`. Writes are transactional, project-isolated, and audited as
   `visual_board.created`, `visual_board.updated`, `visual_board.deleted`,
   `visual_board.item_added`, `visual_board.item_updated`, `visual_board.item_moved`, or
   `visual_board.item_removed`.

5. **The Visuals tab hosts boards without adding an eleventh Project tab.**
   The **Visuals** Project tab becomes a small studio wrapper with segmented **Library** (default)
   and **Boards** views. Boards show the board list, selected board header, Edit board, Delete board
   with confirmation, and a grouped canvas. Each card has visible keyboard actions: Move earlier,
   Move later, Edit item, Remove, and View asset for visual assets. Add and edit item dialogs
   reuse the app's dialog semantics: first-field focus, inline alerts, `Ctrl/Cmd+Enter`, Escape,
   and focus return. Deleting a board removes its layout only. The mock mirrors the rules, migrates
   internal schema 19→20, and seeds one canon board and one mood board.

## Alternatives rejected

- **Store board items in one JSON document or reuse asset entity links.** Rejected because typed
  item kinds, grouping, ordering, duplicate checks, and project isolation need relational
  structure and per-item validation.
- **Foreign keys from board items to every target table.** Rejected because a single item row can
  reference five record tables; nullable typed columns would add five sparse foreign keys. Rust
  validates active same-project targets on write, and reads degrade to an explicit archived or
  unavailable label without blocking archival of story records.
- **Freeform canvas with pointer dragging in 5.3.** Rejected for this slice because pointer-only
  layout is not keyboard accessible and adds coordinate editing, collision, and zoom complexity.
  Ordered slots, groups, and size presets cover curated reference boards.
- **Allow any asset on a canon board and label it later.** Rejected because it would blur visual
  canon approval. Canon boards accept approved assets only; mood boards carry the explicit
  exploratory marker.
- **Add an eleventh Project tab for boards.** Rejected because the Project desk already has ten
  tabs; grouping boards with the visual library keeps discovery simple and avoids tab overflow.
- **Deliver board image/PDF export now.** Rejected because no project export or print pipeline
  exists in Phase 5. The export surface is deferred to Phase 8 and must preserve canon warnings
  and separate publication-rights badges when added.

## Consequences

- Schema migration 20 has a pre-migration backup and v19→v20 upgrade coverage, plus constraints on
  board kind, item type, size, bounded text, unique targets, and cascade board deletion. All
  schema-version assertions move to 20; the manifest schema version remains 1.
- New Rust domain, DTO, and application modules plus eight Tauri commands; regenerated contracts
  include 241 exported types.
- The browser mock has parity validation, internal schema 19→20 migration, and seeded demo boards
  that demonstrate both canon approval and exploratory markers.
- Project archive/export (WS-007) must include board rows and item references; board export and
  freeform layout remain deferred.
- Tests must cover Rust migration/service rules, mock parity, RTL interactions and focus,
  Playwright author flow and reload persistence, and axe scans at 1440×1000, 1280×800, and
  760×900 with no console errors, external requests, or horizontal overflow.
- Phase 5.3 is delivered on 2026-12-16. Phase 5.4 structured-data maps is the next planned slice;
  Phase 5.5 retrieved image providers remain deferred.

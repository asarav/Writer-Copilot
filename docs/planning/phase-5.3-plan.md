# Phase 5.3 Plan: Visual Canon Boards and Mood Boards

- **Status:** delivered; author-curated boards, schema 20, eight commands, mock parity, **Visuals**
  Library/Boards switcher, accessible board UI, tests, and docs
- **Date:** 2026-12-16
- **Requirements:** VZ-002, PR-002, PR-004
- **Decision:** [ADR 0032](../adr/0032-visual-boards.md)
- **Specifications:** [Visual boards](../components/visual-boards.md),
  [Visual asset lifecycle](../components/visual-asset-lifecycle.md),
  [Visualization studio](../modules/visualization-studio.md)
- **Schema:** version 20 (`0020_visual_boards.sql`)

## Goal

Let an author arrange approved references into a visual canon board, or gather exploratory
material into a mood board, without automatic selection and without changing the assets or story
records they reference.

## Scope delivered

- **Schema 20** adds `visual_boards` and `visual_board_items` with bounded required title,
  description, board kind (`canon` or `mood`), item type (`visual_asset`, `entity`, `scene`,
  `event`, `meaning_record`), target id, size (`standard`, `wide`, `tall`), optional group label,
  note, sort order, timestamps, unique target per board, board cascade delete, and indexes for
  board order and target lookup. `LATEST_SCHEMA_VERSION` is 20. The manifest schema stays 1.
- **Rust domain, DTO, and application modules** validate board/item text and enforce:
  - canon boards accept only approved-or-later visual assets; mood boards accept active,
    non-superseded assets and mark unapproved assets as exploratory in the UI;
  - active same-project targets only on write; archived targets stay readable with an archived
    label; missing targets return an explicit unavailable item; superseded assets cannot be added;
  - at most 100 items per board; duplicate `(item_type, target_id)` pairs rejected;
  - board edits update only board metadata; item writes update only board layout rows. Referenced
    records and manuscript text are never changed.
- **Layout metadata** lives in `visual_board_items`: ordered slots, optional named group sections
  ordered by their first item, three size presets, and item notes. Move earlier/later swaps with
  the adjacent item in the same group. Freeform coordinates and drag placement remain deferred.
- **Eight commands:** `list_visual_boards`, `create_visual_board`, `update_visual_board`,
  `delete_visual_board`, `add_visual_board_item`, `update_visual_board_item`,
  `move_visual_board_item`, and `remove_visual_board_item`, wired through Tauri, regenerated
  contracts (241 types), typed `CommandMap`, and query keys.
- **Browser mock parity** in `apps/desktop/src/lib/mock/boards.ts` with rules, internal schema
  19→20 migration, seeded demo boards **Saltmere visual canon** (approved asset, entity, scene,
  event) and **Saltmere mood board** (exploratory assets, entity), and parity tests. Router wiring
  stays thin inside `mock-backend.ts`.
- **UI:** the **Visuals** Project tab hosts segmented **Library** (default) and **Boards** views,
  keeping the existing Project tabs. Library filters are compact labeled **Type**, **Canon**, and **Rights**
  selects with counts, replacing the tall chip rows. Boards include:
  - board list, **New board**, selected board header with kind badge, **Edit board**, **Delete
    board** with confirmation, and empty/loading/error/no-match states;
  - grouped canvas with Standard, Wide, and Tall cards; asset cards reuse the existing preview and
    separate **Canon:**/**Rights:** badges; record cards show kind, title, excerpt, archived or
    unavailable labels; notes show on the card;
  - explicit **Exploratory · Not canon approved** markers on mood boards and **Not canon approved**
    warnings if a canon-board asset loses approval;
  - visible keyboard-accessible actions **Move earlier**, **Move later**, **Edit item**,
    **Remove**, and **View asset** (existing detail dialog); focus stays on the moved card action
    and results are announced;
  - create/edit board and add/edit item dialogs with required Title hint, board-type guidance,
    candidate type/search selection, size, group suggestions, note, inline alerts,
    `Ctrl/Cmd+Enter`, Escape, and focus return;
  - `/` acts only in the visible view, and the shortcut guide wording matches the open view.
- **Deletion** is confirmed, audited, and cascades to board items only. The board kind is immutable
  after creation.

## Non-goals and deferrals

- No freeform board canvas, stored x/y coordinates, drag placement, zoom, or collaborative boards.
- No automatic board composition, automatic asset selection, or automatic canon/rights approval.
- No board image/PDF export until the project export/print pipeline exists; export must preserve
  canon warnings and separate publication badges.
- No changing referenced assets, entities, scenes, events, or meaning records from a board.
- No external requests, retrieval, generation, or model calls.
- Phase 5.4 maps from structured data is next; VZ-004/VZ-005 remain deferred to 5.5.

## Verification

- Rust: domain validation; migration 20 fresh/backup and v19→v20 upgrade preserving existing
  assets; service tests for board/item CRUD, all five target types, archived/missing resolution,
  canon and mood asset rules, superseded rejection, duplicates, item cap, grouping and reordering,
  project isolation, audit events, delete cascade only, and unchanged targets/manuscript.
- Mock parity: `src/lib/mock/boards.test.ts` and migration coverage in `assets.test.ts`.
- RTL: `visual-boards-model.test.ts` for grouping, size classes, and warning helpers;
  `visual-boards.test.tsx` for Library/Boards switching, create/edit/delete board, asset picker
  rules, exploratory markers, all item types, edit/move/remove behavior, focus, keyboard, and
  empty/error/no-match states; updated library filter tests.
- Playwright: `visual-boards.spec.ts` author flow with reload persistence, existing visual asset
  spec updates for the wrapper and selects, nested dialogs/keyboard coverage, and axe scans of
  Library, Boards, and add-item dialog at 1440×1000, 1280×800, and 760×900.
- Final full-gate results and browser audit notes are recorded in `WORKLOG.md`.

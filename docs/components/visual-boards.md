# Component Specification: Visual Boards

Status: Phase 5.3 implemented (schema 20, ADR 0032). VZ-002 is reinforced and boards are
delivered; structured-data maps are delivered in Phase 5.4 (schema 21, ADR 0033), while retrieved
images and image generation remain later slices of Phase 5.

## Responsibility

Let an author curate local visual references on a visual canon board or a mood board. Boards
arrange existing visual assets and reference cards for entities, scenes, events, and meaning
records. They never select records automatically, change asset approval or publication rights, or
edit referenced records.

## Board model

- **Board kinds:** visual canon board (`canon`) and mood board (`mood`). Board kind is chosen on
  creation and is immutable afterward.
- **Fields:** id, project_id, required trimmed title (≤200), description (≤2000), kind, created
  and updated timestamps. Boards list in case-insensitive title order, then creation time and id.
- **Items:** id, project_id, board_id, item_type (`visual_asset`, `entity`, `scene`, `event`,
  `meaning_record`), target_id, size (`standard`, `wide`, `tall`), optional group_label (≤80),
  note (≤1000), sort_order, and timestamps. A target can appear at most once per board, and a
  board holds at most 100 items.
- **Resolution on read:** items resolve same-project targets to a title and short excerpt. Visual
  assets also return asset type, lifecycle, publication status, alt text, and file availability.
  Archived entities, scenes, events, and meaning records stay visible with an archived label.
  A missing target returns **Unavailable record** with an unavailable label instead of breaking
  the board.
- **Layout:** ordered slots inside optional named group sections. Groups follow the order of their
  first item. Move earlier/later swaps adjacent items inside the same group. Freeform coordinates
  and drag placement are deferred.

## Asset and record rules

- A **visual canon board** accepts only canon-approved visual assets (`approved`,
  `production_ready`, `published`) plus active entity, scene, event, and meaning-record reference
  cards. Other visual assets are not offered in its picker.
- A **mood board** accepts any active, non-superseded visual asset. Every asset that is not canon
  approved carries the explicit marker **Exploratory · Not canon approved** in the picker and on
  its card; the board explains the marker in its header.
- An item already on a canon board whose asset later loses approval stays visible with a **Not
  canon approved** warning so the change is not hidden.
- Archived or superseded targets, duplicate targets, cross-project targets, and targets over the
  item cap are rejected on write.
- Deleting a board removes its items only. Referenced assets, entities, scenes, events, meaning
  records, and manuscript files stay unchanged.

## Storage, commands, and audit

Schema version 20 adds `visual_boards` and `visual_board_items` with `board_id` foreign key cascade,
checked enums, bounded text, unique `(board_id, item_type, target_id)`, and indexes for board order
and target lookup. Targets are validated polymorphically in Rust on write and resolved on read;
there are no cross-type foreign keys.

Eight commands own access: `list_visual_boards`, `create_visual_board`, `update_visual_board`,
`delete_visual_board`, `add_visual_board_item`, `update_visual_board_item`,
`move_visual_board_item`, and `remove_visual_board_item`. Writes are transactional,
project-isolated, and audited with `visual_board.created`, `visual_board.updated`,
`visual_board.deleted`, `visual_board.item_added`, `visual_board.item_updated`,
`visual_board.item_moved`, or `visual_board.item_removed`. The browser mock mirrors the rules,
migrates internal schema 19→20, and seeds demo canon and mood boards.

## UI

The **Visuals** Project tab is a studio wrapper with a heading, description, and segmented
**Library** (default) and **Boards** controls. The Project desk keeps eleven tabs.

**Boards** view:

- board list with counts and a **New board** action; loading state, error with Retry, and a
  no-boards empty state that explains boards are curated by hand;
- selected board header with kind badge, title, description, board-kind guidance, item count,
  **Edit board**, **Delete board** (confirmation explaining that source records stay unchanged),
  and **Add item**; an empty board state pointing to **Add item**;
- grouped canvas: group headings in first-item order (`Ungrouped` only when mixed), responsive grid
  with Standard, Wide, and Tall sizes. Asset cards reuse the existing preview, separate
  **Canon:**/**Rights:** badges, exploratory or approval-warning markers, and fallback alt text.
  Record cards show item kind, title, excerpt, archived/unavailable labels. Notes show on cards;
- visible keyboard actions on every card: **Move earlier**, **Move later**, **Edit item**, and
  **Remove**, plus **View asset** for assets (existing detail dialog). At group edges the
  respective move button is disabled. Moving keeps focus on the moved card action and announces
  the result. Result messages use a polite live region;
- create/edit board dialog: required Title hint and `aria-required`, optional description, board
  type choices with descriptions on create, read-only type note on edit, `Ctrl/Cmd+Enter`,
  inline `role="alert"` errors, Escape, focus return;
- add item dialog: item-type select, candidate search, eligibility note, radio candidate list with
  canon/rights badges and exploratory markers, already-on-board disabled state, size, optional
  group with existing-label suggestions, optional note, first-field focus, `Ctrl/Cmd+Enter`,
  inline alerts, loading/error/empty/no-match states. Edit item dialog edits size, group, and note
  with the source record unchanged.

**Library** defaults keep existing behavior. Its filters are compact labeled **Type**, **Rights**,
and **Canon** selects with counts and **All** options, preserving `/` search focus, result
summary, reset, and no-match copy without pushing the gallery below the fold.

The shortcut guide describes `/` as “Focus search or filters in the open list or board view”.
The `/` handler only acts in the visible view and stays out of editable fields and nested dialogs.

## Accessibility and sizing

Keyboard access is complete without pointer dragging. All actions are visible buttons, focus is
visible, and `prefers-reduced-motion` is respected. Text stays at 10 px minimum. Dialogs fit and
scroll internally with no clipped actions at 1440×1000, 1280×800, and 760×900. The board grid is
list-first below the `md` breakpoint; no horizontal overflow is allowed.

## Acceptance criteria

- An author can create a visual canon board or mood board, add eligible visual assets and record
  cards, group them, set size and notes, reorder within a group, edit item presentation, remove
  items, edit board metadata, and delete a board with confirmation.
- Canon boards never offer non-approved assets; mood boards mark every non-approved asset as
  exploratory; existing canon-board items whose asset loses approval show a warning.
- Board writes never mutate referenced records or manuscript text. Archived and missing targets
  degrade to explicit labels without breaking the list.
- Rust, mock parity, RTL, Playwright, and axe coverage verify rules, focus, keyboard, persistence,
  viewport fit, and no external requests or console errors.

## Deferred

- Freeform board coordinates, drag placement, zoom, and collaborative boards.
- Board image/PDF export until the project export/print pipeline exists; export must preserve
  canon warnings and separate publication-rights badges.
- Project archive inclusion and reconciliation (WS-007).
- Retrieved providers and generation (Phase 5.5).

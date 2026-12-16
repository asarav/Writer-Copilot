-- Writer Copilot project database, schema version 20.
-- Phase 5.3 stores author-curated visual canon boards and mood boards.
-- Board items reference existing records polymorphically; writes validate
-- project ownership and never change the referenced records.

CREATE TABLE IF NOT EXISTS visual_boards (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    title TEXT NOT NULL CHECK (length(trim(title)) > 0 AND length(title) <= 200),
    description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 2000),
    board_kind TEXT NOT NULL CHECK (board_kind IN ('canon', 'mood')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- Boards are listed in stable title order within one project.
CREATE INDEX IF NOT EXISTS idx_visual_boards_project_title
    ON visual_boards(project_id, title COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS visual_board_items (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    board_id TEXT NOT NULL,
    item_type TEXT NOT NULL CHECK (item_type IN (
        'visual_asset', 'entity', 'scene', 'event', 'meaning_record'
    )),
    target_id TEXT NOT NULL CHECK (length(trim(target_id)) > 0),
    size TEXT NOT NULL DEFAULT 'standard' CHECK (size IN ('standard', 'wide', 'tall')),
    group_label TEXT CHECK (group_label IS NULL OR length(group_label) <= 80),
    note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 1000),
    sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (board_id, item_type, target_id),
    FOREIGN KEY (board_id) REFERENCES visual_boards(id) ON DELETE CASCADE
);

-- Items are read by board in authored order; target lookups resolve board references.
CREATE INDEX IF NOT EXISTS idx_visual_board_items_board_order
    ON visual_board_items(project_id, board_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_visual_board_items_target
    ON visual_board_items(project_id, item_type, target_id);

-- Writer Copilot project database, schema version 5.
-- Phase 2.3 stores author-entered narrative frames and timelines.
-- Existing fact and relationship frame/timeline values are not rewritten.

CREATE TABLE IF NOT EXISTS narrative_frames (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    parent_id TEXT,
    label TEXT NOT NULL,
    normalized_label TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN (
        'objective', 'narrator', 'character', 'legend', 'dream', 'vision',
        'hypothetical', 'forged', 'embedded', 'reader_inference', 'unresolved'
    )),
    description TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    archived_at TEXT,
    FOREIGN KEY (parent_id) REFERENCES narrative_frames(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_narrative_frames_project_parent_sort
    ON narrative_frames(project_id, parent_id, sort_order);

CREATE UNIQUE INDEX IF NOT EXISTS idx_narrative_frames_sibling_label
    ON narrative_frames(project_id, IFNULL(parent_id, ''), normalized_label)
    WHERE archived_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_narrative_frames_one_default
    ON narrative_frames(project_id)
    WHERE is_default = 1 AND archived_at IS NULL;

CREATE TABLE IF NOT EXISTS narrative_timelines (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    parent_id TEXT,
    label TEXT NOT NULL,
    normalized_label TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('story', 'branch')),
    description TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    archived_at TEXT,
    FOREIGN KEY (parent_id) REFERENCES narrative_timelines(id) ON DELETE RESTRICT,
    CHECK (kind <> 'branch' OR parent_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_narrative_timelines_project_parent_sort
    ON narrative_timelines(project_id, parent_id, sort_order);

CREATE UNIQUE INDEX IF NOT EXISTS idx_narrative_timelines_sibling_label
    ON narrative_timelines(project_id, IFNULL(parent_id, ''), normalized_label)
    WHERE archived_at IS NULL;

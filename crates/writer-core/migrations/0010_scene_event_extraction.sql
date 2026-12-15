-- Writer Copilot project database, schema version 10.
-- Phase 3.2 stores deterministic scene and event proposals from committed revisions.
-- Proposals are derived data. Confirmed and rejected decisions are author decisions.

CREATE TABLE IF NOT EXISTS scene_proposals (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    document_id TEXT NOT NULL,
    revision_id TEXT NOT NULL,
    start_block INTEGER NOT NULL CHECK (start_block >= 0),
    end_block INTEGER NOT NULL CHECK (end_block >= start_block),
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    summary TEXT NOT NULL DEFAULT '',
    title_basis TEXT NOT NULL CHECK (title_basis IN (
        'heading', 'opening_sentence', 'chapter_title', 'sentence'
    )),
    explanation TEXT NOT NULL CHECK (length(trim(explanation)) > 0),
    excerpt TEXT NOT NULL CHECK (length(trim(excerpt)) > 0),
    status TEXT NOT NULL CHECK (status IN ('unreviewed', 'confirmed', 'rejected')),
    confirmed_scene_id TEXT,
    review_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    reviewed_at TEXT,
    CHECK (
        (status = 'confirmed' AND confirmed_scene_id IS NOT NULL AND reviewed_at IS NOT NULL)
        OR (status = 'rejected' AND confirmed_scene_id IS NULL AND reviewed_at IS NOT NULL)
        OR (
            status = 'unreviewed'
            AND confirmed_scene_id IS NULL
            AND reviewed_at IS NULL
        )
    ),
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE RESTRICT,
    FOREIGN KEY (revision_id) REFERENCES revisions(id) ON DELETE RESTRICT,
    FOREIGN KEY (confirmed_scene_id) REFERENCES scenes(id) ON DELETE RESTRICT,
    UNIQUE (project_id, document_id, revision_id, start_block, end_block)
);

CREATE INDEX IF NOT EXISTS idx_scene_proposals_project_status
    ON scene_proposals(project_id, status, updated_at);

CREATE INDEX IF NOT EXISTS idx_scene_proposals_project_document_revision
    ON scene_proposals(project_id, document_id, revision_id);

CREATE INDEX IF NOT EXISTS idx_scene_proposals_project_confirmed_scene
    ON scene_proposals(project_id, confirmed_scene_id)
    WHERE confirmed_scene_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS event_proposals (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    document_id TEXT NOT NULL,
    revision_id TEXT NOT NULL,
    block_index INTEGER NOT NULL CHECK (block_index >= 0),
    char_start INTEGER NOT NULL CHECK (char_start >= 0),
    char_end INTEGER NOT NULL CHECK (char_end > char_start),
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    summary TEXT NOT NULL DEFAULT '',
    title_basis TEXT NOT NULL CHECK (title_basis IN (
        'heading', 'opening_sentence', 'chapter_title', 'sentence'
    )),
    explanation TEXT NOT NULL CHECK (length(trim(explanation)) > 0),
    excerpt TEXT NOT NULL CHECK (length(trim(excerpt)) > 0),
    excerpt_start INTEGER NOT NULL CHECK (
        excerpt_start >= 0 AND excerpt_start <= length(excerpt)
    ),
    status TEXT NOT NULL CHECK (status IN ('unreviewed', 'confirmed', 'rejected')),
    confirmed_event_id TEXT,
    review_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    reviewed_at TEXT,
    CHECK (
        (status = 'confirmed' AND confirmed_event_id IS NOT NULL AND reviewed_at IS NOT NULL)
        OR (status = 'rejected' AND confirmed_event_id IS NULL AND reviewed_at IS NOT NULL)
        OR (
            status = 'unreviewed'
            AND confirmed_event_id IS NULL
            AND reviewed_at IS NULL
        )
    ),
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE RESTRICT,
    FOREIGN KEY (revision_id) REFERENCES revisions(id) ON DELETE RESTRICT,
    FOREIGN KEY (confirmed_event_id) REFERENCES events(id) ON DELETE RESTRICT,
    UNIQUE (project_id, document_id, revision_id, block_index, char_start, char_end)
);

CREATE INDEX IF NOT EXISTS idx_event_proposals_project_status
    ON event_proposals(project_id, status, updated_at);

CREATE INDEX IF NOT EXISTS idx_event_proposals_project_document_revision
    ON event_proposals(project_id, document_id, revision_id);

CREATE INDEX IF NOT EXISTS idx_event_proposals_project_confirmed_event
    ON event_proposals(project_id, confirmed_event_id)
    WHERE confirmed_event_id IS NOT NULL;

-- Writer Copilot project database, schema version 9.
-- Phase 3.1 stores deterministic name and alias mentions in committed revisions.
-- Mentions are derived data. Confirmed and rejected decisions are author decisions.

CREATE TABLE IF NOT EXISTS entity_mentions (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    document_id TEXT NOT NULL,
    revision_id TEXT NOT NULL,
    block_index INTEGER NOT NULL CHECK (block_index >= 0),
    char_start INTEGER NOT NULL CHECK (char_start >= 0),
    char_end INTEGER NOT NULL CHECK (char_end > char_start),
    surface TEXT NOT NULL CHECK (length(trim(surface)) > 0),
    normalized_surface TEXT NOT NULL CHECK (length(normalized_surface) > 0),
    excerpt TEXT NOT NULL CHECK (length(trim(excerpt)) > 0),
    excerpt_start INTEGER NOT NULL CHECK (excerpt_start >= 0 AND excerpt_start <= length(excerpt)),
    status TEXT NOT NULL CHECK (status IN (
        'unresolved', 'candidate', 'ambiguous', 'confirmed', 'rejected'
    )),
    confirmed_entity_id TEXT,
    review_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    reviewed_at TEXT,
    CHECK (
        (status = 'confirmed' AND confirmed_entity_id IS NOT NULL AND reviewed_at IS NOT NULL)
        OR (status = 'rejected' AND confirmed_entity_id IS NULL AND reviewed_at IS NOT NULL)
        OR (
            status IN ('unresolved', 'candidate', 'ambiguous')
            AND confirmed_entity_id IS NULL
            AND reviewed_at IS NULL
        )
    ),
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE RESTRICT,
    FOREIGN KEY (revision_id) REFERENCES revisions(id) ON DELETE RESTRICT,
    FOREIGN KEY (confirmed_entity_id) REFERENCES entities(id) ON DELETE RESTRICT,
    UNIQUE (revision_id, block_index, char_start, char_end)
);

CREATE INDEX IF NOT EXISTS idx_entity_mentions_project_status
    ON entity_mentions(project_id, status, updated_at);

CREATE INDEX IF NOT EXISTS idx_entity_mentions_project_document_revision
    ON entity_mentions(project_id, document_id, revision_id);

CREATE INDEX IF NOT EXISTS idx_entity_mentions_project_confirmed_entity
    ON entity_mentions(project_id, confirmed_entity_id)
    WHERE confirmed_entity_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS mention_candidates (
    project_id TEXT NOT NULL,
    mention_id TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    match_kind TEXT NOT NULL CHECK (match_kind IN ('name', 'alias')),
    created_at TEXT NOT NULL,
    PRIMARY KEY (mention_id, entity_id),
    FOREIGN KEY (mention_id) REFERENCES entity_mentions(id) ON DELETE CASCADE,
    FOREIGN KEY (entity_id) REFERENCES entities(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_mention_candidates_project_entity
    ON mention_candidates(project_id, entity_id);

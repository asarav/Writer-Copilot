-- Writer Copilot project database, schema version 22.
-- Phase 6 gap work stores deterministic, offline editorial observations.
-- Signals never modify manuscript text and never store provider output.

CREATE TABLE IF NOT EXISTS editorial_signals (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    document_id TEXT NOT NULL,
    revision_id TEXT NOT NULL,
    block_id TEXT NOT NULL,
    block_index INTEGER NOT NULL CHECK (block_index >= 0),
    char_start INTEGER NOT NULL CHECK (char_start >= 0),
    char_end INTEGER NOT NULL CHECK (char_end >= char_start),
    rule TEXT NOT NULL CHECK (rule IN (
        'long_paragraph', 'long_sentence', 'repeated_opening', 'filler_phrase', 'chapter_metrics'
    )),
    detail TEXT NOT NULL,
    excerpt TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'intentional', 'dismissed')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    reviewed_at TEXT,
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
    FOREIGN KEY (revision_id) REFERENCES revisions(id) ON DELETE CASCADE,
    UNIQUE (project_id, document_id, revision_id, block_id, rule, char_start, char_end)
);

CREATE INDEX IF NOT EXISTS idx_editorial_signals_project_status
    ON editorial_signals(project_id, status, rule);
CREATE INDEX IF NOT EXISTS idx_editorial_signals_project_document
    ON editorial_signals(project_id, document_id, block_index);

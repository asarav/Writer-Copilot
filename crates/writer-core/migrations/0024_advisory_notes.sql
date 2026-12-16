-- Writer Copilot project database, schema version 24.
-- Phase 6.5 stores revision-aware advisory notes extracted from untrusted
-- local drafts. Notes and anchors are derived, never edit manuscript or canon,
-- and store only snapshots needed to show sources and detect stale anchors.

CREATE TABLE IF NOT EXISTS advisory_notes (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    run_id TEXT NOT NULL,
    suggestion_id TEXT NOT NULL,
    template_id TEXT NOT NULL CHECK (template_id IN (
        'summarize_scope', 'find_contradictions', 'revision_questions', 'explain_signals'
    )),
    template_version INTEGER NOT NULL CHECK (template_version > 0),
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    observation TEXT NOT NULL CHECK (length(trim(observation)) > 0),
    suggestion TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'intentional', 'dismissed')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    decided_at TEXT,
    FOREIGN KEY (project_id, run_id) REFERENCES intelligence_runs(project_id, id) ON DELETE CASCADE,
    FOREIGN KEY (suggestion_id) REFERENCES intelligence_suggestions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_advisory_notes_project_created
    ON advisory_notes(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_advisory_notes_suggestion
    ON advisory_notes(suggestion_id);
CREATE INDEX IF NOT EXISTS idx_advisory_notes_project_status
    ON advisory_notes(project_id, status);

CREATE TABLE IF NOT EXISTS advisory_note_anchors (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    note_id TEXT NOT NULL,
    ordinal INTEGER NOT NULL CHECK (ordinal >= 0),
    kind TEXT NOT NULL CHECK (kind IN ('manuscript', 'record')),
    document_id TEXT,
    document_title TEXT,
    revision_id TEXT,
    revision_number INTEGER CHECK (revision_number IS NULL OR revision_number > 0),
    block_index INTEGER CHECK (block_index IS NULL OR block_index >= 0),
    char_start INTEGER CHECK (char_start IS NULL OR char_start >= 0),
    char_end INTEGER CHECK (char_end IS NULL OR char_end >= 0),
    record_id TEXT,
    record_kind TEXT,
    record_label TEXT,
    excerpt TEXT NOT NULL,
    excerpt_hash TEXT,
    CHECK (
        (
            kind = 'manuscript'
            AND document_id IS NOT NULL
            AND document_title IS NOT NULL
            AND revision_id IS NOT NULL
            AND revision_number IS NOT NULL
            AND block_index IS NOT NULL
            AND char_start IS NOT NULL
            AND char_end IS NOT NULL
            AND char_end >= char_start
            AND excerpt_hash IS NOT NULL
            AND record_id IS NULL
            AND record_kind IS NULL
            AND record_label IS NULL
        )
        OR (
            kind = 'record'
            AND record_id IS NOT NULL
            AND record_kind IS NOT NULL
            AND record_label IS NOT NULL
            AND excerpt_hash IS NULL
            AND document_id IS NULL
            AND document_title IS NULL
            AND revision_id IS NULL
            AND revision_number IS NULL
            AND block_index IS NULL
            AND char_start IS NULL
            AND char_end IS NULL
        )
    ),
    UNIQUE (note_id, ordinal),
    FOREIGN KEY (note_id) REFERENCES advisory_notes(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_advisory_note_anchors_note
    ON advisory_note_anchors(note_id, ordinal);
CREATE INDEX IF NOT EXISTS idx_advisory_note_anchors_project
    ON advisory_note_anchors(project_id);

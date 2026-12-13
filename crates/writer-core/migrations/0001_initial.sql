-- Writer Copilot project database, schema version 1.
-- The manifest is authoritative for project identity; this database stores
-- structured metadata, revision indexes, and rebuildable derived data.

CREATE TABLE IF NOT EXISTS project_meta (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS books (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    title TEXT NOT NULL,
    position INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_books_project_position
    ON books(project_id, position);

CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    book_id TEXT,
    parent_id TEXT,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    position INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    current_revision_id TEXT,
    word_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
    FOREIGN KEY (parent_id) REFERENCES documents(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_documents_project_book_position
    ON documents(project_id, book_id, position);

CREATE INDEX IF NOT EXISTS idx_documents_parent_position
    ON documents(parent_id, position);

CREATE TABLE IF NOT EXISTS revisions (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    document_id TEXT NOT NULL,
    parent_revision_id TEXT,
    revision_number INTEGER NOT NULL,
    storage_path TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    word_count INTEGER NOT NULL DEFAULT 0,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
    UNIQUE (document_id, revision_number)
);

CREATE INDEX IF NOT EXISTS idx_revisions_document_number
    ON revisions(document_id, revision_number DESC);

CREATE TABLE IF NOT EXISTS snapshots (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    document_id TEXT NOT NULL,
    revision_id TEXT NOT NULL,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
    FOREIGN KEY (revision_id) REFERENCES revisions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_snapshots_document_created
    ON snapshots(document_id, created_at DESC);

CREATE TABLE IF NOT EXISTS audit_events (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    entity_type TEXT,
    entity_id TEXT,
    payload_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_events_project_created
    ON audit_events(project_id, created_at DESC);

-- A recovery marker is written before a revision file is replaced. If the app
-- terminates between the file write and the metadata commit, open recovery can
-- identify the staged file and complete or discard it deliberately.
CREATE TABLE IF NOT EXISTS pending_writes (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    document_id TEXT NOT NULL,
    target_path TEXT NOT NULL,
    temp_path TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    job_type TEXT NOT NULL,
    status TEXT NOT NULL,
    progress REAL NOT NULL DEFAULT 0,
    input_json TEXT NOT NULL DEFAULT '{}',
    error TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_jobs_project_status
    ON jobs(project_id, status, created_at);

-- Derived lexical index. Rebuildable from committed document revisions.
CREATE VIRTUAL TABLE IF NOT EXISTS search_blocks USING fts5(
    document_id UNINDEXED,
    revision_id UNINDEXED,
    block_id UNINDEXED,
    title,
    content,
    tokenize = 'unicode61 remove_diacritics 2'
);

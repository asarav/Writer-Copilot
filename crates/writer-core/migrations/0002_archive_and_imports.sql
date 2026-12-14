-- Writer Copilot project database, schema version 2.
-- Document archival keeps revisions append-only; the row is hidden, not
-- deleted. Import provenance records the original source copy and converter.

ALTER TABLE documents ADD COLUMN archived_at TEXT;

-- Workspace and search queries filter by project, status, and sibling order.
CREATE INDEX IF NOT EXISTS idx_documents_project_status_position
    ON documents(project_id, status, book_id, parent_id, position);

-- Original imported files are copied under imports/<import-id>/. This table
-- records the hash, format, converter version, and warnings for that source.
CREATE TABLE IF NOT EXISTS imports (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    document_id TEXT NOT NULL,
    source_path TEXT NOT NULL,
    source_format TEXT NOT NULL,
    source_hash TEXT NOT NULL,
    converter_version TEXT NOT NULL,
    warnings_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_imports_document
    ON imports(document_id, created_at DESC);

-- Writer Copilot project database, schema version 12.
-- Phase 3.4 rebuilds the derived lexical index for source-grounded search.
-- Both tables are derived from committed revision files and can be rebuilt.

DROP TABLE IF EXISTS search_blocks;

CREATE VIRTUAL TABLE search_blocks USING fts5(
    document_id UNINDEXED,
    revision_id UNINDEXED,
    block_index UNINDEXED,
    block_id UNINDEXED,
    title,
    content,
    tokenize = 'unicode61 remove_diacritics 2'
);

CREATE TABLE IF NOT EXISTS search_indexed_revisions (
    document_id TEXT NOT NULL,
    revision_id TEXT PRIMARY KEY NOT NULL,
    block_count INTEGER NOT NULL CHECK (block_count >= 0),
    indexed_at TEXT NOT NULL,
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
    FOREIGN KEY (revision_id) REFERENCES revisions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_search_indexed_revisions_document
    ON search_indexed_revisions(document_id);

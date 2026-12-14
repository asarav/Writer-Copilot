-- Writer Copilot project database, schema version 4.
-- Phase 2.2 stores author-entered, typed links between entities.
-- Manuscript revisions remain authoritative and immutable.

CREATE TABLE IF NOT EXISTS relationships (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    source_entity_id TEXT NOT NULL,
    target_entity_id TEXT NOT NULL,
    relation_kind TEXT NOT NULL,
    label TEXT NOT NULL,
    inverse_label TEXT,
    direction TEXT NOT NULL CHECK (direction IN ('directed', 'symmetric')),
    frame TEXT NOT NULL DEFAULT 'objective' CHECK (frame IN (
        'objective', 'narrator', 'character', 'legend', 'dream', 'vision',
        'hypothetical', 'forged', 'embedded', 'reader_inference', 'unresolved'
    )),
    timeline TEXT,
    valid_from TEXT,
    valid_to TEXT,
    confidence REAL CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
    origin TEXT NOT NULL DEFAULT 'author' CHECK (origin IN (
        'author', 'imported', 'inferred', 'ai_hypothesis'
    )),
    review_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (review_status IN (
        'unreviewed', 'confirmed', 'rejected', 'deferred', 'superseded'
    )),
    review_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    reviewed_at TEXT,
    archived_at TEXT,
    FOREIGN KEY (source_entity_id) REFERENCES entities(id) ON DELETE RESTRICT,
    FOREIGN KEY (target_entity_id) REFERENCES entities(id) ON DELETE RESTRICT,
    CHECK (source_entity_id <> target_entity_id)
);

CREATE INDEX IF NOT EXISTS idx_relationships_project_source
    ON relationships(project_id, source_entity_id);

CREATE INDEX IF NOT EXISTS idx_relationships_project_target
    ON relationships(project_id, target_entity_id);

CREATE INDEX IF NOT EXISTS idx_relationships_project_kind
    ON relationships(project_id, relation_kind);

CREATE INDEX IF NOT EXISTS idx_relationships_project_review
    ON relationships(project_id, review_status);

CREATE TABLE IF NOT EXISTS relationship_evidence (
    project_id TEXT NOT NULL,
    relationship_id TEXT NOT NULL,
    evidence_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (relationship_id, evidence_id),
    FOREIGN KEY (relationship_id) REFERENCES relationships(id) ON DELETE CASCADE,
    FOREIGN KEY (evidence_id) REFERENCES evidence(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_relationship_evidence_evidence
    ON relationship_evidence(project_id, evidence_id);

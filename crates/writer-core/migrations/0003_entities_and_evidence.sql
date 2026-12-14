-- Writer Copilot project database, schema version 3.
-- Phase 2.1 stores author-entered narrative entities, aliases, facts, and
-- evidence anchors. Manuscript revisions remain authoritative and immutable.
-- No fact is merged or confirmed automatically.

CREATE TABLE IF NOT EXISTS entities (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN (
        'character', 'location', 'organization', 'object', 'creature',
        'concept', 'event', 'group', 'institution', 'other'
    )),
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    archived_at TEXT
);

-- Entity lists filter by project, state, kind, and display name.
CREATE INDEX IF NOT EXISTS idx_entities_project_status_kind_name
    ON entities(project_id, status, kind, name);

CREATE TABLE IF NOT EXISTS entity_aliases (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    name TEXT NOT NULL,
    normalized_name TEXT NOT NULL,
    is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
    created_at TEXT NOT NULL,
    FOREIGN KEY (entity_id) REFERENCES entities(id) ON DELETE CASCADE,
    UNIQUE (entity_id, normalized_name)
);

-- Alias lookup is project-wide because ambiguity is intentional and must be
-- visible. The same alias may therefore belong to several entities.
CREATE INDEX IF NOT EXISTS idx_entity_aliases_project_normalized
    ON entity_aliases(project_id, normalized_name);

CREATE UNIQUE INDEX IF NOT EXISTS idx_entity_aliases_one_primary
    ON entity_aliases(entity_id) WHERE is_primary = 1;

CREATE TABLE IF NOT EXISTS narrative_facts (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    subject_entity_id TEXT NOT NULL,
    predicate TEXT NOT NULL,
    object_entity_id TEXT,
    object_value TEXT,
    value_type TEXT NOT NULL CHECK (value_type IN ('entity', 'text', 'number', 'boolean', 'date')),
    frame TEXT NOT NULL DEFAULT 'objective' CHECK (frame IN (
        'objective', 'narrator', 'character', 'legend', 'dream', 'vision',
        'hypothetical', 'forged', 'embedded', 'reader_inference', 'unresolved'
    )),
    timeline TEXT,
    valid_from TEXT,
    valid_to TEXT,
    temporal_note TEXT,
    origin TEXT NOT NULL DEFAULT 'author' CHECK (origin IN (
        'author', 'imported', 'inferred', 'ai_hypothesis'
    )),
    review_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (review_status IN (
        'unreviewed', 'confirmed', 'rejected', 'deferred', 'superseded'
    )),
    review_note TEXT NOT NULL DEFAULT '',
    confidence REAL CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    reviewed_at TEXT,
    FOREIGN KEY (subject_entity_id) REFERENCES entities(id) ON DELETE RESTRICT,
    FOREIGN KEY (object_entity_id) REFERENCES entities(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_narrative_facts_subject
    ON narrative_facts(project_id, subject_entity_id);

CREATE INDEX IF NOT EXISTS idx_narrative_facts_review
    ON narrative_facts(project_id, review_status);

CREATE TABLE IF NOT EXISTS evidence (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    document_id TEXT NOT NULL,
    revision_id TEXT NOT NULL,
    block_index INTEGER NOT NULL CHECK (block_index >= 0),
    char_start INTEGER CHECK (char_start IS NULL OR char_start >= 0),
    char_end INTEGER CHECK (char_end IS NULL OR char_end >= 0),
    excerpt TEXT NOT NULL,
    excerpt_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE RESTRICT,
    FOREIGN KEY (revision_id) REFERENCES revisions(id) ON DELETE RESTRICT,
    CHECK (char_start IS NULL OR char_end IS NULL OR char_end >= char_start)
);

CREATE INDEX IF NOT EXISTS idx_evidence_document_revision
    ON evidence(project_id, document_id, revision_id);

CREATE TABLE IF NOT EXISTS fact_evidence (
    project_id TEXT NOT NULL,
    fact_id TEXT NOT NULL,
    evidence_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (fact_id, evidence_id),
    FOREIGN KEY (fact_id) REFERENCES narrative_facts(id) ON DELETE CASCADE,
    FOREIGN KEY (evidence_id) REFERENCES evidence(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_fact_evidence_evidence
    ON fact_evidence(project_id, evidence_id);

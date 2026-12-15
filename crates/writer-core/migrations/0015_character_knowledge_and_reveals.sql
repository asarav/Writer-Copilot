-- Writer Copilot project database, schema version 15.
-- Phase 4.2 stores author-entered character knowledge and reader reveals.
-- Knowledge records are explicit author claims scoped to a character, frame,
-- and optional timeline/event. Reader reveals anchor to committed document
-- revisions through the shared excerpt hash and staleness rules. Evidence uses
-- the shared evidence table and joins through character_knowledge_evidence.

CREATE TABLE IF NOT EXISTS character_knowledge (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    character_entity_id TEXT NOT NULL,
    claim TEXT NOT NULL,
    normalized_claim TEXT NOT NULL,
    stance TEXT NOT NULL CHECK (stance IN (
        'knows', 'believes', 'suspects', 'misunderstands', 'conceals'
    )),
    accuracy TEXT NOT NULL CHECK (accuracy IN (
        'accurate', 'inaccurate', 'unknown'
    )),
    frame_id TEXT NOT NULL,
    timeline_id TEXT,
    event_id TEXT,
    time_label TEXT,
    valid_from TEXT,
    valid_to TEXT,
    review_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (review_status IN (
        'unreviewed', 'confirmed', 'rejected', 'deferred', 'superseded'
    )),
    review_note TEXT NOT NULL DEFAULT '',
    reviewed_at TEXT,
    archived_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (character_entity_id) REFERENCES entities(id) ON DELETE RESTRICT,
    FOREIGN KEY (frame_id) REFERENCES narrative_frames(id) ON DELETE RESTRICT,
    FOREIGN KEY (timeline_id) REFERENCES narrative_timelines(id) ON DELETE RESTRICT,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_character_knowledge_project_character
    ON character_knowledge(project_id, character_entity_id, archived_at);

CREATE INDEX IF NOT EXISTS idx_character_knowledge_project_claim
    ON character_knowledge(project_id, normalized_claim);

CREATE INDEX IF NOT EXISTS idx_character_knowledge_project_frame
    ON character_knowledge(project_id, frame_id);

CREATE INDEX IF NOT EXISTS idx_character_knowledge_project_event
    ON character_knowledge(project_id, event_id);

CREATE TABLE IF NOT EXISTS character_knowledge_evidence (
    project_id TEXT NOT NULL,
    knowledge_id TEXT NOT NULL,
    evidence_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (knowledge_id, evidence_id),
    FOREIGN KEY (knowledge_id) REFERENCES character_knowledge(id) ON DELETE CASCADE,
    FOREIGN KEY (evidence_id) REFERENCES evidence(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_character_knowledge_evidence_evidence
    ON character_knowledge_evidence(project_id, evidence_id);

CREATE TABLE IF NOT EXISTS reader_reveals (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    claim TEXT NOT NULL,
    normalized_claim TEXT NOT NULL,
    document_id TEXT NOT NULL,
    revision_id TEXT NOT NULL,
    block_index INTEGER NOT NULL CHECK (block_index >= 0),
    char_start INTEGER CHECK (char_start IS NULL OR char_start >= 0),
    char_end INTEGER CHECK (char_end IS NULL OR char_end >= 0),
    excerpt TEXT NOT NULL,
    excerpt_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    archived_at TEXT,
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE RESTRICT,
    FOREIGN KEY (revision_id) REFERENCES revisions(id) ON DELETE RESTRICT,
    CHECK (char_start IS NULL OR char_end IS NULL OR char_end >= char_start)
);

CREATE INDEX IF NOT EXISTS idx_reader_reveals_project_claim
    ON reader_reveals(project_id, normalized_claim);

CREATE INDEX IF NOT EXISTS idx_reader_reveals_project_document
    ON reader_reveals(project_id, document_id, archived_at);

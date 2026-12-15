-- Writer Copilot project database, schema version 18.
-- Phase 4.5 stores authored meaning records (themes, motifs, thematic
-- statements, tonal intent, and emotional beats) linked to manuscript
-- targets with shared evidence. Canon review is read-only aggregation.

CREATE TABLE IF NOT EXISTS meaning_records (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN (
        'theme', 'motif', 'thematic_statement', 'tonal_intent', 'emotional_beat'
    )),
    title TEXT NOT NULL CHECK (length(trim(title)) > 0 AND length(title) <= 200),
    statement TEXT NOT NULL CHECK (length(trim(statement)) > 0 AND length(statement) <= 4000),
    labels TEXT NOT NULL DEFAULT '[]',
    frame_id TEXT NOT NULL,
    timeline_id TEXT,
    valid_from TEXT CHECK (valid_from IS NULL OR length(valid_from) <= 200),
    valid_to TEXT CHECK (valid_to IS NULL OR length(valid_to) <= 200),
    certainty TEXT NOT NULL CHECK (certainty IN (
        'certain', 'likely', 'possible', 'speculative', 'disputed'
    )),
    review_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (review_status IN (
        'unreviewed', 'confirmed', 'rejected', 'deferred', 'superseded'
    )),
    review_note TEXT NOT NULL DEFAULT '',
    reviewed_at TEXT,
    archived_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (frame_id) REFERENCES narrative_frames(id) ON DELETE RESTRICT,
    FOREIGN KEY (timeline_id) REFERENCES narrative_timelines(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_meaning_records_project_archived
    ON meaning_records(project_id, archived_at);
CREATE INDEX IF NOT EXISTS idx_meaning_records_project_kind
    ON meaning_records(project_id, kind);

CREATE TABLE IF NOT EXISTS meaning_record_targets (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    meaning_record_id TEXT NOT NULL,
    target_kind TEXT NOT NULL CHECK (target_kind IN ('document', 'scene', 'event')),
    target_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE (meaning_record_id, target_kind, target_id),
    FOREIGN KEY (meaning_record_id) REFERENCES meaning_records(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_meaning_record_targets_project_record
    ON meaning_record_targets(project_id, meaning_record_id);
CREATE INDEX IF NOT EXISTS idx_meaning_record_targets_target
    ON meaning_record_targets(project_id, target_kind, target_id);

CREATE TABLE IF NOT EXISTS meaning_record_evidence (
    project_id TEXT NOT NULL,
    meaning_record_id TEXT NOT NULL,
    evidence_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (meaning_record_id, evidence_id),
    FOREIGN KEY (meaning_record_id) REFERENCES meaning_records(id) ON DELETE CASCADE,
    FOREIGN KEY (evidence_id) REFERENCES evidence(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_meaning_record_evidence_evidence
    ON meaning_record_evidence(project_id, evidence_id);

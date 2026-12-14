-- Writer Copilot project database, schema version 7.
-- Phase 2.5 stores one static world profile per location or organization.
-- Profiles are author-entered. They keep no dynamic world state and trigger no
-- event consequences.

CREATE TABLE IF NOT EXISTS world_profiles (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    profile_kind TEXT NOT NULL CHECK (profile_kind IN ('location', 'organization')),
    parent_entity_id TEXT,
    seat_entity_id TEXT,
    summary TEXT NOT NULL DEFAULT '',
    details TEXT NOT NULL DEFAULT '',
    founded_label TEXT,
    dissolved_label TEXT,
    review_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (review_status IN (
        'unreviewed', 'confirmed', 'rejected', 'deferred', 'superseded'
    )),
    review_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    reviewed_at TEXT,
    archived_at TEXT,
    FOREIGN KEY (entity_id) REFERENCES entities(id) ON DELETE RESTRICT,
    FOREIGN KEY (parent_entity_id) REFERENCES entities(id) ON DELETE RESTRICT,
    FOREIGN KEY (seat_entity_id) REFERENCES entities(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_world_profiles_project_entity
    ON world_profiles(project_id, entity_id);
CREATE INDEX IF NOT EXISTS idx_world_profiles_project_parent
    ON world_profiles(project_id, parent_entity_id);
CREATE INDEX IF NOT EXISTS idx_world_profiles_project_seat
    ON world_profiles(project_id, seat_entity_id);
CREATE INDEX IF NOT EXISTS idx_world_profiles_project_kind
    ON world_profiles(project_id, profile_kind);
CREATE INDEX IF NOT EXISTS idx_world_profiles_project_review
    ON world_profiles(project_id, review_status);
CREATE INDEX IF NOT EXISTS idx_world_profiles_project_archive
    ON world_profiles(project_id, archived_at);

-- One active profile per entity. Archived profiles remain history.
CREATE UNIQUE INDEX IF NOT EXISTS idx_world_profiles_one_active
    ON world_profiles(project_id, entity_id)
    WHERE archived_at IS NULL;

CREATE TABLE IF NOT EXISTS world_profile_evidence (
    project_id TEXT NOT NULL,
    profile_id TEXT NOT NULL,
    evidence_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (profile_id, evidence_id),
    FOREIGN KEY (profile_id) REFERENCES world_profiles(id) ON DELETE CASCADE,
    FOREIGN KEY (evidence_id) REFERENCES evidence(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_world_profile_evidence_evidence
    ON world_profile_evidence(project_id, evidence_id);

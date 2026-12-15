-- Writer Copilot project database, schema version 14.
-- Phase 4.1 stores enduring character profiles separately from time-varying
-- character states. Both are author-entered and reuse shared evidence anchors.

CREATE TABLE IF NOT EXISTS character_profiles (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    temperament TEXT NOT NULL DEFAULT '',
    values_notes TEXT NOT NULL DEFAULT '',
    motivations TEXT NOT NULL DEFAULT '',
    fears TEXT NOT NULL DEFAULT '',
    strengths TEXT NOT NULL DEFAULT '',
    weaknesses TEXT NOT NULL DEFAULT '',
    behavior_patterns TEXT NOT NULL DEFAULT '',
    speech_profile TEXT NOT NULL DEFAULT '',
    physical_expression TEXT NOT NULL DEFAULT '',
    social_behavior TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (entity_id) REFERENCES entities(id) ON DELETE RESTRICT,
    UNIQUE (project_id, entity_id)
);

-- Profile lookup is always by project and character entity.
CREATE INDEX IF NOT EXISTS idx_character_profiles_project_entity
    ON character_profiles(project_id, entity_id);

CREATE TABLE IF NOT EXISTS character_profile_evidence (
    project_id TEXT NOT NULL,
    profile_id TEXT NOT NULL,
    evidence_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (profile_id, evidence_id),
    FOREIGN KEY (profile_id) REFERENCES character_profiles(id) ON DELETE CASCADE,
    FOREIGN KEY (evidence_id) REFERENCES evidence(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_character_profile_evidence_evidence
    ON character_profile_evidence(project_id, evidence_id);

CREATE TABLE IF NOT EXISTS character_states (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    character_entity_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN (
        'emotional', 'physical', 'social', 'goal', 'belief', 'other'
    )),
    label TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    frame_id TEXT NOT NULL,
    timeline_id TEXT,
    event_id TEXT,
    time_label TEXT,
    valid_from TEXT,
    valid_to TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    archived_at TEXT,
    FOREIGN KEY (character_entity_id) REFERENCES entities(id) ON DELETE RESTRICT,
    FOREIGN KEY (frame_id) REFERENCES narrative_frames(id) ON DELETE RESTRICT,
    FOREIGN KEY (timeline_id) REFERENCES narrative_timelines(id) ON DELETE RESTRICT,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE RESTRICT
);

-- Active states list by character in time order; archive stays queryable.
CREATE INDEX IF NOT EXISTS idx_character_states_project_character
    ON character_states(project_id, character_entity_id, archived_at);
CREATE INDEX IF NOT EXISTS idx_character_states_project_frame
    ON character_states(project_id, frame_id);
CREATE INDEX IF NOT EXISTS idx_character_states_project_event
    ON character_states(project_id, event_id);

CREATE TABLE IF NOT EXISTS character_state_evidence (
    project_id TEXT NOT NULL,
    state_id TEXT NOT NULL,
    evidence_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (state_id, evidence_id),
    FOREIGN KEY (state_id) REFERENCES character_states(id) ON DELETE CASCADE,
    FOREIGN KEY (evidence_id) REFERENCES evidence(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_character_state_evidence_evidence
    ON character_state_evidence(project_id, evidence_id);

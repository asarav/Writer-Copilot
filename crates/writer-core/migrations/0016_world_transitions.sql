-- Writer Copilot project database, schema version 16.
-- Phase 4.3 stores authored world state transitions and event consequences.
-- Transitions are explicit history records linked to an active location or
-- organization, an active triggering event, an active frame, and an optional
-- active timeline. Static world profiles are not modified. Evidence uses the
-- shared evidence table and joins through world_transition_evidence.

CREATE TABLE IF NOT EXISTS world_transitions (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    affected_entity_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    frame_id TEXT NOT NULL,
    timeline_id TEXT,
    prior_state TEXT NOT NULL CHECK (
        length(trim(prior_state)) > 0 AND length(prior_state) <= 4000
    ),
    new_state TEXT NOT NULL CHECK (
        length(trim(new_state)) > 0 AND length(new_state) <= 4000
    ),
    timing TEXT NOT NULL CHECK (timing IN ('immediate', 'delayed')),
    consequence_category TEXT NOT NULL CHECK (consequence_category IN (
        'physical', 'environmental', 'demographic', 'social', 'cultural',
        'political', 'military', 'economic', 'institutional', 'symbolic_thematic'
    )),
    directness TEXT NOT NULL CHECK (directness IN ('direct', 'indirect')),
    basis TEXT NOT NULL CHECK (basis IN ('explicit', 'deterministic', 'hypothesis')),
    certainty TEXT NOT NULL CHECK (certainty IN (
        'certain', 'likely', 'possible', 'speculative'
    )),
    valid_from TEXT CHECK (valid_from IS NULL OR length(valid_from) <= 200),
    valid_to TEXT CHECK (valid_to IS NULL OR length(valid_to) <= 200),
    review_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (review_status IN (
        'unreviewed', 'confirmed', 'rejected', 'deferred', 'superseded'
    )),
    review_note TEXT NOT NULL DEFAULT '',
    reviewed_at TEXT,
    archived_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (affected_entity_id) REFERENCES entities(id) ON DELETE RESTRICT,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE RESTRICT,
    FOREIGN KEY (frame_id) REFERENCES narrative_frames(id) ON DELETE RESTRICT,
    FOREIGN KEY (timeline_id) REFERENCES narrative_timelines(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_world_transitions_project_entity
    ON world_transitions(project_id, affected_entity_id, archived_at);

CREATE INDEX IF NOT EXISTS idx_world_transitions_project_event
    ON world_transitions(project_id, event_id);

CREATE INDEX IF NOT EXISTS idx_world_transitions_project_category
    ON world_transitions(project_id, consequence_category);

CREATE INDEX IF NOT EXISTS idx_world_transitions_project_frame
    ON world_transitions(project_id, frame_id);

CREATE TABLE IF NOT EXISTS world_transition_evidence (
    project_id TEXT NOT NULL,
    transition_id TEXT NOT NULL,
    evidence_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (transition_id, evidence_id),
    FOREIGN KEY (transition_id) REFERENCES world_transitions(id) ON DELETE CASCADE,
    FOREIGN KEY (evidence_id) REFERENCES evidence(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_world_transition_evidence_evidence
    ON world_transition_evidence(project_id, evidence_id);

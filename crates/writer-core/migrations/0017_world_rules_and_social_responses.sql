-- Writer Copilot project database, schema version 17.
-- Phase 4.4 stores authored scoped world rules, exceptions, interpretations,
-- and event social responses. Everything is deterministic local text; no
-- simulation, generative engine, or automatic canon change is introduced.

CREATE TABLE IF NOT EXISTS world_rules (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    title TEXT NOT NULL CHECK (length(trim(title)) > 0 AND length(title) <= 200),
    statement TEXT NOT NULL CHECK (length(trim(statement)) > 0 AND length(statement) <= 4000),
    kind TEXT NOT NULL CHECK (kind IN (
        'physical', 'magical', 'supernatural', 'technological', 'legal',
        'social', 'cultural', 'economic', 'religious', 'other'
    )),
    scope TEXT NOT NULL CHECK (scope IN ('global', 'entity', 'custom')),
    scope_entity_id TEXT,
    scope_custom_text TEXT CHECK (
        scope_custom_text IS NULL
        OR (length(trim(scope_custom_text)) > 0 AND length(scope_custom_text) <= 200)
    ),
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
    CHECK (
        (scope = 'global' AND scope_entity_id IS NULL AND scope_custom_text IS NULL)
        OR (scope = 'entity' AND scope_entity_id IS NOT NULL AND scope_custom_text IS NULL)
        OR (scope = 'custom' AND scope_entity_id IS NULL AND scope_custom_text IS NOT NULL)
    ),
    FOREIGN KEY (scope_entity_id) REFERENCES entities(id) ON DELETE RESTRICT,
    FOREIGN KEY (frame_id) REFERENCES narrative_frames(id) ON DELETE RESTRICT,
    FOREIGN KEY (timeline_id) REFERENCES narrative_timelines(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_world_rules_project_archived
    ON world_rules(project_id, archived_at);
CREATE INDEX IF NOT EXISTS idx_world_rules_project_frame
    ON world_rules(project_id, frame_id);
CREATE INDEX IF NOT EXISTS idx_world_rules_project_scope_entity
    ON world_rules(project_id, scope_entity_id);

CREATE TABLE IF NOT EXISTS world_rule_exceptions (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    rule_id TEXT NOT NULL,
    description TEXT NOT NULL CHECK (length(trim(description)) > 0 AND length(description) <= 4000),
    scope_entity_id TEXT,
    event_id TEXT,
    valid_from TEXT CHECK (valid_from IS NULL OR length(valid_from) <= 200),
    valid_to TEXT CHECK (valid_to IS NULL OR length(valid_to) <= 200),
    archived_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (rule_id) REFERENCES world_rules(id) ON DELETE CASCADE,
    FOREIGN KEY (scope_entity_id) REFERENCES entities(id) ON DELETE RESTRICT,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_world_rule_exceptions_project_rule
    ON world_rule_exceptions(project_id, rule_id, archived_at);

CREATE TABLE IF NOT EXISTS world_rule_interpretations (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    rule_id TEXT NOT NULL,
    label TEXT NOT NULL CHECK (length(trim(label)) > 0 AND length(label) <= 200),
    interpretation TEXT NOT NULL CHECK (
        length(trim(interpretation)) > 0 AND length(interpretation) <= 4000
    ),
    source_entity_id TEXT,
    certainty TEXT NOT NULL CHECK (certainty IN (
        'certain', 'likely', 'possible', 'speculative', 'disputed'
    )),
    archived_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (rule_id) REFERENCES world_rules(id) ON DELETE CASCADE,
    FOREIGN KEY (source_entity_id) REFERENCES entities(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_world_rule_interpretations_project_rule
    ON world_rule_interpretations(project_id, rule_id, archived_at);

CREATE TABLE IF NOT EXISTS world_rule_evidence (
    project_id TEXT NOT NULL,
    rule_id TEXT NOT NULL,
    evidence_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (rule_id, evidence_id),
    FOREIGN KEY (rule_id) REFERENCES world_rules(id) ON DELETE CASCADE,
    FOREIGN KEY (evidence_id) REFERENCES evidence(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_world_rule_evidence_evidence
    ON world_rule_evidence(project_id, evidence_id);

CREATE TABLE IF NOT EXISTS social_responses (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    frame_id TEXT NOT NULL,
    timeline_id TEXT,
    responder_entity_id TEXT,
    responder_label TEXT NOT NULL CHECK (
        length(trim(responder_label)) > 0 AND length(responder_label) <= 200
    ),
    parent_entity_id TEXT,
    stance TEXT NOT NULL CHECK (stance IN (
        'supportive', 'opposed', 'cautious', 'divided', 'opportunistic', 'neutral'
    )),
    summary TEXT NOT NULL CHECK (length(trim(summary)) > 0 AND length(summary) <= 4000),
    affected_population TEXT CHECK (
        affected_population IS NULL OR length(affected_population) <= 200
    ),
    incentives TEXT CHECK (incentives IS NULL OR length(incentives) <= 1000),
    information_access TEXT CHECK (information_access IS NULL OR length(information_access) <= 1000),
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
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE RESTRICT,
    FOREIGN KEY (frame_id) REFERENCES narrative_frames(id) ON DELETE RESTRICT,
    FOREIGN KEY (timeline_id) REFERENCES narrative_timelines(id) ON DELETE RESTRICT,
    FOREIGN KEY (responder_entity_id) REFERENCES entities(id) ON DELETE RESTRICT,
    FOREIGN KEY (parent_entity_id) REFERENCES entities(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_social_responses_project_event
    ON social_responses(project_id, event_id, archived_at);
CREATE INDEX IF NOT EXISTS idx_social_responses_project_responder
    ON social_responses(project_id, responder_entity_id);
CREATE INDEX IF NOT EXISTS idx_social_responses_project_parent
    ON social_responses(project_id, parent_entity_id);

CREATE TABLE IF NOT EXISTS social_response_evidence (
    project_id TEXT NOT NULL,
    response_id TEXT NOT NULL,
    evidence_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (response_id, evidence_id),
    FOREIGN KEY (response_id) REFERENCES social_responses(id) ON DELETE CASCADE,
    FOREIGN KEY (evidence_id) REFERENCES evidence(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_social_response_evidence_evidence
    ON social_response_evidence(project_id, evidence_id);

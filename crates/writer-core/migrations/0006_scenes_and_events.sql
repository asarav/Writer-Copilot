-- Writer Copilot project database, schema version 6.
-- Phase 2.4 stores author-entered scenes and events.
-- Scenes anchor to a committed document revision and a top-level block range.
-- Events use the shared evidence table. No text is extracted or inferred.

CREATE TABLE IF NOT EXISTS scenes (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    document_id TEXT NOT NULL,
    revision_id TEXT NOT NULL,
    start_block INTEGER NOT NULL CHECK (start_block >= 0),
    end_block INTEGER NOT NULL CHECK (end_block >= start_block),
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    frame_id TEXT NOT NULL,
    timeline_id TEXT,
    location_entity_id TEXT,
    story_order INTEGER CHECK (story_order IS NULL OR story_order >= 0),
    reveal_order INTEGER CHECK (reveal_order IS NULL OR reveal_order >= 0),
    manuscript_order INTEGER CHECK (manuscript_order IS NULL OR manuscript_order >= 0),
    review_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (review_status IN (
        'unreviewed', 'confirmed', 'rejected', 'deferred', 'superseded'
    )),
    review_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    reviewed_at TEXT,
    archived_at TEXT,
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE RESTRICT,
    FOREIGN KEY (revision_id) REFERENCES revisions(id) ON DELETE RESTRICT,
    FOREIGN KEY (frame_id) REFERENCES narrative_frames(id) ON DELETE RESTRICT,
    FOREIGN KEY (timeline_id) REFERENCES narrative_timelines(id) ON DELETE RESTRICT,
    FOREIGN KEY (location_entity_id) REFERENCES entities(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_scenes_project_document
    ON scenes(project_id, document_id, manuscript_order, created_at);
CREATE INDEX IF NOT EXISTS idx_scenes_project_frame
    ON scenes(project_id, frame_id);
CREATE INDEX IF NOT EXISTS idx_scenes_project_timeline
    ON scenes(project_id, timeline_id);
CREATE INDEX IF NOT EXISTS idx_scenes_project_review
    ON scenes(project_id, review_status);
CREATE INDEX IF NOT EXISTS idx_scenes_project_archive
    ON scenes(project_id, archived_at);

CREATE UNIQUE INDEX IF NOT EXISTS idx_scenes_story_order
    ON scenes(project_id, COALESCE(timeline_id, ''), story_order)
    WHERE archived_at IS NULL AND story_order IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_scenes_reveal_order
    ON scenes(project_id, COALESCE(timeline_id, ''), reveal_order)
    WHERE archived_at IS NULL AND reveal_order IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_scenes_manuscript_order
    ON scenes(project_id, COALESCE(timeline_id, ''), manuscript_order)
    WHERE archived_at IS NULL AND manuscript_order IS NOT NULL;

CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    frame_id TEXT NOT NULL,
    timeline_id TEXT,
    location_entity_id TEXT,
    time_label TEXT,
    valid_from TEXT,
    valid_to TEXT,
    story_order INTEGER CHECK (story_order IS NULL OR story_order >= 0),
    reveal_order INTEGER CHECK (reveal_order IS NULL OR reveal_order >= 0),
    manuscript_order INTEGER CHECK (manuscript_order IS NULL OR manuscript_order >= 0),
    review_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (review_status IN (
        'unreviewed', 'confirmed', 'rejected', 'deferred', 'superseded'
    )),
    review_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    reviewed_at TEXT,
    archived_at TEXT,
    FOREIGN KEY (frame_id) REFERENCES narrative_frames(id) ON DELETE RESTRICT,
    FOREIGN KEY (timeline_id) REFERENCES narrative_timelines(id) ON DELETE RESTRICT,
    FOREIGN KEY (location_entity_id) REFERENCES entities(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_events_project_frame
    ON events(project_id, frame_id);
CREATE INDEX IF NOT EXISTS idx_events_project_timeline
    ON events(project_id, timeline_id);
CREATE INDEX IF NOT EXISTS idx_events_project_review
    ON events(project_id, review_status);
CREATE INDEX IF NOT EXISTS idx_events_project_archive
    ON events(project_id, archived_at);

CREATE UNIQUE INDEX IF NOT EXISTS idx_events_story_order
    ON events(project_id, COALESCE(timeline_id, ''), story_order)
    WHERE archived_at IS NULL AND story_order IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_events_reveal_order
    ON events(project_id, COALESCE(timeline_id, ''), reveal_order)
    WHERE archived_at IS NULL AND reveal_order IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_events_manuscript_order
    ON events(project_id, COALESCE(timeline_id, ''), manuscript_order)
    WHERE archived_at IS NULL AND manuscript_order IS NOT NULL;

CREATE TABLE IF NOT EXISTS scene_events (
    project_id TEXT NOT NULL,
    scene_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (scene_id, event_id),
    FOREIGN KEY (scene_id) REFERENCES scenes(id) ON DELETE CASCADE,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_scene_events_event
    ON scene_events(project_id, event_id);

CREATE TABLE IF NOT EXISTS scene_participants (
    project_id TEXT NOT NULL,
    scene_id TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (scene_id, entity_id),
    FOREIGN KEY (scene_id) REFERENCES scenes(id) ON DELETE CASCADE,
    FOREIGN KEY (entity_id) REFERENCES entities(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_scene_participants_entity
    ON scene_participants(project_id, entity_id);

CREATE TABLE IF NOT EXISTS event_participants (
    project_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (event_id, entity_id),
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY (entity_id) REFERENCES entities(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_event_participants_entity
    ON event_participants(project_id, entity_id);

CREATE TABLE IF NOT EXISTS event_evidence (
    project_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    evidence_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (event_id, evidence_id),
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY (evidence_id) REFERENCES evidence(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_event_evidence_evidence
    ON event_evidence(project_id, evidence_id);

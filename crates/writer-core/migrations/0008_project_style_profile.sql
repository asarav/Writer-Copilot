-- Writer Copilot project database, schema version 8.
-- Phase 2.6 stores one local, author-entered style profile per project.
-- It does not analyze prose, score writing, or call a model.

CREATE TABLE IF NOT EXISTS project_style_profiles (
    project_id TEXT PRIMARY KEY NOT NULL,
    audience TEXT NOT NULL DEFAULT '',
    genres_json TEXT NOT NULL DEFAULT '[]' CHECK (
        json_valid(genres_json) AND json_type(genres_json) = 'array'
    ),
    point_of_view TEXT NOT NULL DEFAULT 'third_limited' CHECK (point_of_view IN (
        'first', 'second', 'third_limited', 'third_omniscient', 'multiple', 'other'
    )),
    tense TEXT NOT NULL DEFAULT 'past' CHECK (tense IN (
        'past', 'present', 'future', 'mixed'
    )),
    narrative_distance TEXT NOT NULL DEFAULT 'close' CHECK (narrative_distance IN (
        'intimate', 'close', 'balanced', 'distant', 'varied'
    )),
    voice_notes TEXT NOT NULL DEFAULT '',
    style_preferences TEXT NOT NULL DEFAULT '',
    avoid_list TEXT NOT NULL DEFAULT '',
    content_boundaries TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

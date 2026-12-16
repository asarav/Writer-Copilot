-- Writer Copilot project database, schema version 19.
-- Phase 5.1 stores local visual assets, provenance, lifecycle and
-- publication-rights state, and links to narrative entities.
-- Binary image files live under assets/images/<asset-id>/; SQLite stores metadata.

CREATE TABLE IF NOT EXISTS visual_assets (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    title TEXT NOT NULL CHECK (length(trim(title)) > 0 AND length(title) <= 200),
    asset_type TEXT NOT NULL CHECK (asset_type IN (
        'character', 'location', 'environment', 'scene', 'event', 'object',
        'map', 'diagram', 'mood_board', 'storyboard', 'cover',
        'interior_illustration', 'promotional', 'other'
    )),
    origin TEXT NOT NULL DEFAULT 'imported' CHECK (origin IN (
        'imported', 'retrieved', 'generated', 'application_rendered'
    )),
    lifecycle_status TEXT NOT NULL DEFAULT 'reference' CHECK (lifecycle_status IN (
        'reference', 'exploratory', 'candidate', 'approved', 'production_ready',
        'published', 'superseded'
    )),
    publication_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (publication_status IN (
        'unreviewed', 'approved', 'not_approved'
    )),
    publication_note TEXT NOT NULL DEFAULT '',
    publication_reviewed_at TEXT,
    description TEXT NOT NULL DEFAULT '',
    alt_text TEXT CHECK (alt_text IS NULL OR length(alt_text) <= 500),
    file_path TEXT NOT NULL UNIQUE CHECK (length(trim(file_path)) > 0),
    original_file_name TEXT NOT NULL CHECK (
        length(trim(original_file_name)) > 0 AND length(original_file_name) <= 500
    ),
    content_hash TEXT NOT NULL CHECK (length(content_hash) = 64),
    mime_type TEXT NOT NULL CHECK (mime_type IN ('image/png', 'image/jpeg', 'image/webp')),
    byte_size INTEGER NOT NULL CHECK (byte_size > 0 AND byte_size <= 12582912),
    source_url TEXT CHECK (source_url IS NULL OR length(source_url) <= 2000),
    creator TEXT CHECK (creator IS NULL OR length(creator) <= 200),
    attribution TEXT CHECK (attribution IS NULL OR length(attribution) <= 1000),
    license TEXT CHECK (license IS NULL OR length(license) <= 500),
    restrictions TEXT CHECK (restrictions IS NULL OR length(restrictions) <= 2000),
    provider TEXT CHECK (provider IS NULL OR length(provider) <= 200),
    model TEXT CHECK (model IS NULL OR length(model) <= 200),
    prompt TEXT CHECK (prompt IS NULL OR length(prompt) <= 4000),
    generation_settings TEXT CHECK (
        generation_settings IS NULL OR length(generation_settings) <= 4000
    ),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- Lifecycle and publication filters use both columns in gallery queries.
CREATE INDEX IF NOT EXISTS idx_visual_assets_project_lifecycle
    ON visual_assets(project_id, lifecycle_status);
CREATE INDEX IF NOT EXISTS idx_visual_assets_project_type
    ON visual_assets(project_id, asset_type);
-- Stable gallery ordering starts with title within one project.
CREATE INDEX IF NOT EXISTS idx_visual_assets_project_title
    ON visual_assets(project_id, title COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS visual_asset_entities (
    project_id TEXT NOT NULL,
    asset_id TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (asset_id, entity_id),
    FOREIGN KEY (asset_id) REFERENCES visual_assets(id) ON DELETE CASCADE,
    FOREIGN KEY (entity_id) REFERENCES entities(id) ON DELETE RESTRICT
);

-- Entity lookups and cleanup check links by project and entity.
CREATE INDEX IF NOT EXISTS idx_visual_asset_entities_project_entity
    ON visual_asset_entities(project_id, entity_id);

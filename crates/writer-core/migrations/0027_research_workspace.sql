-- Writer Copilot project database, schema version 27.
-- Phase 6.8 stores author-entered research sources and notes with provenance
-- and links to project records. Everything is local; URLs are citation text
-- only and are never fetched.

CREATE TABLE IF NOT EXISTS research_sources (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    title TEXT NOT NULL CHECK (length(trim(title)) > 0 AND length(title) <= 200),
    source_type TEXT NOT NULL CHECK (source_type IN (
        'book', 'article', 'website', 'interview', 'archive', 'other'
    )),
    author TEXT NOT NULL DEFAULT '' CHECK (length(author) <= 200),
    publisher TEXT NOT NULL DEFAULT '' CHECK (length(publisher) <= 200),
    url TEXT NOT NULL DEFAULT '' CHECK (length(url) <= 2000),
    published_label TEXT NOT NULL DEFAULT '' CHECK (length(published_label) <= 100),
    accessed_label TEXT NOT NULL DEFAULT '' CHECK (length(accessed_label) <= 100),
    locator TEXT NOT NULL DEFAULT '' CHECK (length(locator) <= 1000),
    summary TEXT NOT NULL DEFAULT '' CHECK (length(summary) <= 4000),
    certainty TEXT NOT NULL DEFAULT 'possible' CHECK (certainty IN (
        'certain', 'likely', 'possible', 'speculative', 'disputed'
    )),
    quality_note TEXT NOT NULL DEFAULT '' CHECK (length(quality_note) <= 1000),
    archived_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_research_sources_project_archived
    ON research_sources(project_id, archived_at);
CREATE INDEX IF NOT EXISTS idx_research_sources_project_type
    ON research_sources(project_id, source_type);

CREATE TABLE IF NOT EXISTS research_notes (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    title TEXT NOT NULL CHECK (length(trim(title)) > 0 AND length(title) <= 200),
    question TEXT NOT NULL DEFAULT '' CHECK (length(question) <= 2000),
    finding TEXT NOT NULL CHECK (length(trim(finding)) > 0 AND length(finding) <= 8000),
    intended_use TEXT NOT NULL DEFAULT '' CHECK (length(intended_use) <= 1000),
    certainty TEXT NOT NULL DEFAULT 'possible' CHECK (certainty IN (
        'certain', 'likely', 'possible', 'speculative', 'disputed'
    )),
    uncertainty TEXT NOT NULL DEFAULT '' CHECK (length(uncertainty) <= 2000),
    archived_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_research_notes_project_archived
    ON research_notes(project_id, archived_at);
CREATE INDEX IF NOT EXISTS idx_research_notes_project_updated
    ON research_notes(project_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS research_note_sources (
    project_id TEXT NOT NULL,
    note_id TEXT NOT NULL,
    source_id TEXT NOT NULL,
    locator TEXT NOT NULL DEFAULT '' CHECK (length(locator) <= 500),
    excerpt TEXT NOT NULL DEFAULT '' CHECK (length(excerpt) <= 2000),
    created_at TEXT NOT NULL,
    PRIMARY KEY (note_id, source_id),
    FOREIGN KEY (note_id) REFERENCES research_notes(id) ON DELETE CASCADE,
    FOREIGN KEY (source_id) REFERENCES research_sources(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_research_note_sources_project_source
    ON research_note_sources(project_id, source_id);

CREATE TABLE IF NOT EXISTS research_note_links (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    note_id TEXT NOT NULL,
    target_kind TEXT NOT NULL CHECK (target_kind IN (
        'document', 'scene', 'event', 'entity'
    )),
    target_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE (note_id, target_kind, target_id),
    FOREIGN KEY (note_id) REFERENCES research_notes(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_research_note_links_project_target
    ON research_note_links(project_id, target_kind, target_id);

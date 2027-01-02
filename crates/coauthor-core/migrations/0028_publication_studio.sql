-- Coauthor project database, schema version 28.
-- Publication Studio slice 1 stores author-entered publication metadata and a
-- deterministic layout profile used by PDF and EPUB export. It never stores
-- manuscript content or changes manuscript revisions.

CREATE TABLE IF NOT EXISTS publication_settings (
    project_id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL CHECK (length(trim(title)) > 0 AND length(title) <= 200),
    author TEXT NOT NULL DEFAULT '' CHECK (length(author) <= 200),
    language TEXT NOT NULL DEFAULT 'en' CHECK (length(language) BETWEEN 2 AND 35),
    publisher TEXT NOT NULL DEFAULT '' CHECK (length(publisher) <= 200),
    rights TEXT NOT NULL DEFAULT '' CHECK (length(rights) <= 500),
    trim_size TEXT NOT NULL DEFAULT 'trade' CHECK (trim_size IN ('a5', 'trade', 'letter', 'a4')),
    body_font_size INTEGER NOT NULL DEFAULT 11 CHECK (body_font_size BETWEEN 9 AND 14),
    line_height INTEGER NOT NULL DEFAULT 150 CHECK (line_height BETWEEN 120 AND 180),
    updated_at TEXT NOT NULL
);

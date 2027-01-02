-- Coauthor project database, schema version 29.
-- Publication Studio slice 2 adds optional front and back matter to the
-- per-project publication profile and lets the author include a generated
-- table of contents in PDF and EPUB reading order. Matter stays bounded text
-- in SQLite; it never touches manuscript revisions.

ALTER TABLE publication_settings ADD COLUMN dedication TEXT NOT NULL DEFAULT '' CHECK (length(dedication) <= 1000);
ALTER TABLE publication_settings ADD COLUMN acknowledgments TEXT NOT NULL DEFAULT '' CHECK (length(acknowledgments) <= 4000);
ALTER TABLE publication_settings ADD COLUMN about_author TEXT NOT NULL DEFAULT '' CHECK (length(about_author) <= 2000);
ALTER TABLE publication_settings ADD COLUMN include_table_of_contents INTEGER NOT NULL DEFAULT 1 CHECK (include_table_of_contents IN (0, 1));

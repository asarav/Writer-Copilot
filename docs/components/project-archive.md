# Project Archive and DOCX Export

## Commands

- `export_project_archive` writes a `.coauthorarchive` into `exports/` and returns path, entry count,
  byte total, and missing-file errors.
- `inspect_project_archive` validates checksums without changing the archive and returns project
  name/identity, schema version, counts, compatibility, and missing asset/required-file reports.
- `import_project_archive` validates, stages, migrates with a backup, and renames a restored copy
  into an empty destination. It refuses an open project, lock files, and existing destinations.
  The import dialog closes the open project first and reopens it if the import fails.

## Archive rules

`archive.json` lists every file with SHA-256 and byte size. The archive includes `project.json`,
`database.sqlite`, and referenced revision, import, and visual asset files. Locks, recovery
drafts, backups, exports, and caches are excluded. Import rejects absolute paths, traversal,
symlinks, duplicate entries, oversized archives, bad checksums, and missing revision/import
files. Missing visual asset files are warnings and project health reports them by path. Legacy
`.wcparchive` archives with `writer-copilot-archive` and legacy `writer-copilot-project`
manifests remain inspectable and importable; new exports use `.coauthorarchive` and
`coauthor-archive`.

## DOCX export

`export_project` accepts `markdown`, `text`, and `docx`. DOCX uses committed current revisions
in reading order and preserves headings, paragraphs, emphasis, lists, block quotes, and code
blocks. Unsupported marks or nodes produce warnings. No external converter or network is used.

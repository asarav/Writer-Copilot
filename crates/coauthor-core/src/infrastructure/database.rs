use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

use r2d2::{Pool, PooledConnection};
use r2d2_sqlite::SqliteConnectionManager;
use rusqlite::Connection;
use rusqlite_migration::{M, Migrations};

use crate::domain::error::{CoreError, CoreResult};

const BUSY_TIMEOUT: Duration = Duration::from_secs(5);
const READ_POOL_SIZE: u32 = 4;
pub const LATEST_SCHEMA_VERSION: u32 = 29;

pub fn read_schema_version(path: &Path) -> CoreResult<u32> {
    let connection = Connection::open(path)?;
    let version: i64 = connection.query_row("PRAGMA user_version;", [], |row| row.get(0))?;
    Ok(u32::try_from(version).unwrap_or(u32::MAX))
}

pub fn backup_database(path: &Path, destination: &Path) -> CoreResult<()> {
    if let Some(parent) = destination.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let connection = Connection::open(path)?;
    connection.execute("VACUUM INTO ?1;", [destination.display().to_string()])?;
    Ok(())
}

fn migrations() -> Migrations<'static> {
    Migrations::new(vec![
        M::up(include_str!("../../migrations/0001_initial.sql")),
        M::up(include_str!(
            "../../migrations/0002_archive_and_imports.sql"
        )),
        M::up(include_str!(
            "../../migrations/0003_entities_and_evidence.sql"
        )),
        M::up(include_str!("../../migrations/0004_relationships.sql")),
        M::up(include_str!(
            "../../migrations/0005_narrative_structure.sql"
        )),
        M::up(include_str!("../../migrations/0006_scenes_and_events.sql")),
        M::up(include_str!("../../migrations/0007_world_profiles.sql")),
        M::up(include_str!(
            "../../migrations/0008_project_style_profile.sql"
        )),
        M::up(include_str!("../../migrations/0009_entity_mentions.sql")),
        M::up(include_str!(
            "../../migrations/0010_scene_event_extraction.sql"
        )),
        M::up(include_str!(
            "../../migrations/0011_dialogue_attribution.sql"
        )),
        M::up(include_str!(
            "../../migrations/0012_source_grounded_search.sql"
        )),
        M::up(include_str!(
            "../../migrations/0013_continuity_analysis.sql"
        )),
        M::up(include_str!(
            "../../migrations/0014_character_profiles_and_states.sql"
        )),
        M::up(include_str!(
            "../../migrations/0015_character_knowledge_and_reveals.sql"
        )),
        M::up(include_str!("../../migrations/0016_world_transitions.sql")),
        M::up(include_str!(
            "../../migrations/0017_world_rules_and_social_responses.sql"
        )),
        M::up(include_str!("../../migrations/0018_meaning_and_canon.sql")),
        M::up(include_str!("../../migrations/0019_visual_assets.sql")),
        M::up(include_str!("../../migrations/0020_visual_boards.sql")),
        M::up(include_str!(
            "../../migrations/0021_location_map_placements.sql"
        )),
        M::up(include_str!("../../migrations/0022_editorial_signals.sql")),
        M::up(include_str!("../../migrations/0023_local_assistant.sql")),
        M::up(include_str!("../../migrations/0024_advisory_notes.sql")),
        M::up(include_str!("../../migrations/0025_prose_style_checks.sql")),
        M::up(include_str!("../../migrations/0026_creative_analysis.sql")),
        M::up(include_str!("../../migrations/0027_research_workspace.sql")),
        M::up(include_str!("../../migrations/0028_publication_studio.sql")),
        M::up(include_str!("../../migrations/0029_publication_matter.sql")),
    ])
}

pub struct Database {
    writer: Mutex<Connection>,
    readers: Pool<SqliteConnectionManager>,
    path: PathBuf,
}

impl std::fmt::Debug for Database {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("Database")
            .field("path", &self.path)
            .finish_non_exhaustive()
    }
}

impl Database {
    pub fn open(path: &Path) -> CoreResult<Self> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }

        let mut writer = Connection::open(path)?;
        writer.busy_timeout(BUSY_TIMEOUT)?;
        writer.pragma_update(None, "journal_mode", "WAL")?;
        writer.pragma_update(None, "synchronous", "NORMAL")?;
        // Table-rebuild migrations preserve rows and must not cascade through
        // foreign keys while old tables are dropped.
        writer.pragma_update(None, "foreign_keys", "OFF")?;
        let migrations = migrations();
        migrations
            .to_latest(&mut writer)
            .map_err(CoreError::Migration)?;
        writer.pragma_update(None, "foreign_keys", "ON")?;
        let foreign_key_violations: i64 = writer.query_row(
            "SELECT COUNT(*) FROM pragma_foreign_key_check;",
            [],
            |row| row.get(0),
        )?;
        if foreign_key_violations > 0 {
            return Err(CoreError::Internal(
                "foreign key check failed after migration".to_string(),
            ));
        }
        tracing::info!(
            version = ?migrations
                .current_version(&writer)
                .map_err(CoreError::Migration)?,
            "project database schema is current"
        );

        let manager = SqliteConnectionManager::file(path)
            .with_init(|connection| apply_reader_pragmas(connection));
        let readers = Pool::builder()
            .max_size(READ_POOL_SIZE)
            .min_idle(Some(1))
            .build(manager)?;

        Ok(Self {
            writer: Mutex::new(writer),
            readers,
            path: path.to_path_buf(),
        })
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    pub fn with_writer<T>(
        &self,
        operation: impl FnOnce(&mut Connection) -> CoreResult<T>,
    ) -> CoreResult<T> {
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| CoreError::Internal("database writer lock was poisoned".to_string()))?;
        operation(&mut connection)
    }

    pub fn with_reader<T>(
        &self,
        operation: impl FnOnce(&Connection) -> CoreResult<T>,
    ) -> CoreResult<T> {
        let connection = self.reader()?;
        operation(&connection)
    }

    pub fn reader(&self) -> CoreResult<PooledConnection<SqliteConnectionManager>> {
        self.readers.get().map_err(CoreError::Pool)
    }

    pub fn checkpoint(&self) -> CoreResult<()> {
        let connection = self
            .writer
            .lock()
            .map_err(|_| CoreError::Internal("database writer lock was poisoned".to_string()))?;
        connection.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")?;
        Ok(())
    }

    pub fn quick_check(&self) -> CoreResult<String> {
        self.with_reader(|connection| {
            let result: String =
                connection.query_row("PRAGMA quick_check;", [], |row| row.get(0))?;
            Ok(result)
        })
    }
}

fn apply_reader_pragmas(connection: &Connection) -> rusqlite::Result<()> {
    connection.busy_timeout(BUSY_TIMEOUT)?;
    connection.pragma_update(None, "foreign_keys", "ON")?;
    connection.pragma_update(None, "query_only", "ON")?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::params;

    #[test]
    fn upgrades_a_version_one_database_and_keeps_documents() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v1");
            connection
                .execute_batch(include_str!("../../migrations/0001_initial.sql"))
                .expect("apply v1");
            connection
                .execute(
                    "INSERT INTO books (id, project_id, title, position, created_at, updated_at)
                     VALUES ('book-1', 'project-1', 'Book One', 0, 'now', 'now');",
                    [],
                )
                .expect("insert book");
            connection
                .execute(
                    "INSERT INTO documents
                        (id, project_id, book_id, kind, title, position, created_at, updated_at)
                     VALUES ('doc-1', 'project-1', 'book-1', 'chapter', 'One', 0, 'now', 'now');",
                    [],
                )
                .expect("insert document");
            connection
                .pragma_update(None, "user_version", 1)
                .expect("set version");
        }

        let database = Database::open(&path).expect("upgrade database");
        let archived_column: i64 = database
            .with_reader(|connection| {
                connection
                    .query_row(
                        "SELECT COUNT(*) FROM pragma_table_info('documents')
                         WHERE name = 'archived_at';",
                        [],
                        |row| row.get(0),
                    )
                    .map_err(CoreError::from)
            })
            .expect("column check");
        assert_eq!(archived_column, 1);
        let documents: i64 = database
            .with_reader(|connection| {
                connection
                    .query_row("SELECT COUNT(*) FROM documents;", [], |row| row.get(0))
                    .map_err(CoreError::from)
            })
            .expect("document count");
        assert_eq!(documents, 1);
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }

    #[test]
    fn upgrades_a_version_two_database_and_keeps_imports() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v2");
            connection
                .execute_batch(include_str!("../../migrations/0001_initial.sql"))
                .expect("apply v1");
            connection
                .execute_batch(include_str!(
                    "../../migrations/0002_archive_and_imports.sql"
                ))
                .expect("apply v2");
            connection
                .execute_batch(
                    "INSERT INTO books (id, project_id, title, position, created_at, updated_at)
                     VALUES ('book-1', 'project-1', 'Book One', 0, 'now', 'now');
                     INSERT INTO documents
                        (id, project_id, book_id, kind, title, position, created_at, updated_at)
                     VALUES ('doc-1', 'project-1', 'book-1', 'chapter', 'One', 0, 'now', 'now');
                     INSERT INTO revisions
                        (id, project_id, document_id, revision_number, storage_path,
                         content_hash, word_count, reason, created_at)
                     VALUES ('rev-1', 'project-1', 'doc-1', 1, 'documents/doc-1/revisions/000001-rev-1.json',
                             'hash', 1, 'manual', 'now');
                     UPDATE documents SET current_revision_id = 'rev-1' WHERE id = 'doc-1';
                     INSERT INTO imports
                        (id, project_id, document_id, source_path, source_format, source_hash,
                         converter_version, warnings_json, created_at)
                     VALUES ('import-1', 'project-1', 'doc-1', 'source.md', 'markdown', 'hash',
                             '1', '[]', 'now');",
                )
                .expect("seed v2 data");
            connection
                .pragma_update(None, "user_version", 2)
                .expect("set version");
        }

        let database = Database::open(&path).expect("upgrade database");
        let (documents, revisions, imports, entities): (i64, i64, i64, i64) = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT
                        (SELECT COUNT(*) FROM documents),
                        (SELECT COUNT(*) FROM revisions),
                        (SELECT COUNT(*) FROM imports),
                        (SELECT COUNT(*) FROM entities);",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                )?)
            })
            .expect("counts");
        assert_eq!((documents, revisions, imports, entities), (1, 1, 1, 0));
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }

    #[test]
    fn upgrades_a_version_three_database_and_keeps_entities() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v3");
            connection
                .execute_batch(include_str!("../../migrations/0001_initial.sql"))
                .expect("apply v1");
            connection
                .execute_batch(include_str!(
                    "../../migrations/0002_archive_and_imports.sql"
                ))
                .expect("apply v2");
            connection
                .execute_batch(include_str!(
                    "../../migrations/0003_entities_and_evidence.sql"
                ))
                .expect("apply v3");
            connection
                .execute(
                    "INSERT INTO entities
                        (id, project_id, kind, name, description, status, created_at, updated_at)
                     VALUES ('entity-1', 'project-1', 'character', 'Anna', '', 'active', 'now', 'now');",
                    [],
                )
                .expect("seed entity");
            connection
                .pragma_update(None, "user_version", 3)
                .expect("set version");
        }

        let database = Database::open(&path).expect("upgrade database");
        let (entities, relationships): (i64, i64) = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT (SELECT COUNT(*) FROM entities),
                            (SELECT COUNT(*) FROM relationships);",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .expect("counts");
        assert_eq!((entities, relationships), (1, 0));
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }

    #[test]
    fn backs_up_a_version_three_database_before_upgrading_it() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v3.sqlite");
        {
            let connection = Connection::open(&path).expect("open v3");
            connection
                .execute_batch(include_str!("../../migrations/0001_initial.sql"))
                .expect("apply v1");
            connection
                .execute_batch(include_str!(
                    "../../migrations/0002_archive_and_imports.sql"
                ))
                .expect("apply v2");
            connection
                .execute_batch(include_str!(
                    "../../migrations/0003_entities_and_evidence.sql"
                ))
                .expect("apply v3");
            connection
                .execute(
                    "INSERT INTO entities
                        (id, project_id, kind, name, description, status, created_at, updated_at)
                     VALUES ('entity-1', 'project-1', 'character', 'Anna', '', 'active', 'now', 'now');",
                    [],
                )
                .expect("seed entity");
            connection
                .pragma_update(None, "user_version", 3)
                .expect("set version");
        }

        backup_database(&path, &backup).expect("backup database");
        Database::open(&path).expect("upgrade database");

        assert_eq!(read_schema_version(&path).expect("original version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 3);
        let backup_entities: i64 = Connection::open(&backup)
            .expect("open backup")
            .query_row("SELECT COUNT(*) FROM entities;", [], |row| row.get(0))
            .expect("backup entities");
        assert_eq!(backup_entities, 1);
    }

    #[test]
    fn backs_up_a_version_four_database_before_upgrading_it() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v4.sqlite");
        {
            let connection = Connection::open(&path).expect("open v4");
            connection
                .execute_batch(include_str!("../../migrations/0001_initial.sql"))
                .expect("apply v1");
            connection
                .execute_batch(include_str!(
                    "../../migrations/0002_archive_and_imports.sql"
                ))
                .expect("apply v2");
            connection
                .execute_batch(include_str!(
                    "../../migrations/0003_entities_and_evidence.sql"
                ))
                .expect("apply v3");
            connection
                .execute_batch(include_str!("../../migrations/0004_relationships.sql"))
                .expect("apply v4");
            connection
                .execute_batch(
                    "INSERT INTO entities
                        (id, project_id, kind, name, description, status, created_at, updated_at)
                     VALUES ('entity-1', 'project-1', 'character', 'Anna', '', 'active', 'now', 'now');
                     INSERT INTO narrative_facts
                        (id, project_id, subject_entity_id, predicate, object_value, value_type,
                         frame, timeline, created_at, updated_at)
                     VALUES ('fact-1', 'project-1', 'entity-1', 'carries', 'a knife', 'text',
                             'legend', 'Main line', 'now', 'now');",
                )
                .expect("seed v4 data");
            connection
                .pragma_update(None, "user_version", 4)
                .expect("set version");
        }

        backup_database(&path, &backup).expect("backup database");
        Database::open(&path).expect("upgrade database");

        assert_eq!(read_schema_version(&path).expect("original version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 4);
        let backup_facts: i64 = Connection::open(&backup)
            .expect("open backup")
            .query_row("SELECT COUNT(*) FROM narrative_facts;", [], |row| {
                row.get(0)
            })
            .expect("backup facts");
        assert_eq!(backup_facts, 1);
    }

    #[test]
    fn upgrades_a_version_four_database_and_keeps_narrative_records() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v4");
            connection
                .execute_batch(include_str!("../../migrations/0001_initial.sql"))
                .expect("apply v1");
            connection
                .execute_batch(include_str!(
                    "../../migrations/0002_archive_and_imports.sql"
                ))
                .expect("apply v2");
            connection
                .execute_batch(include_str!(
                    "../../migrations/0003_entities_and_evidence.sql"
                ))
                .expect("apply v3");
            connection
                .execute_batch(include_str!("../../migrations/0004_relationships.sql"))
                .expect("apply v4");
            connection
                .execute_batch(
                    "INSERT INTO entities
                        (id, project_id, kind, name, description, status, created_at, updated_at)
                     VALUES ('entity-1', 'project-1', 'character', 'Anna', '', 'active', 'now', 'now'),
                            ('entity-2', 'project-1', 'location', 'Hall', '', 'active', 'now', 'now');
                     INSERT INTO narrative_facts
                        (id, project_id, subject_entity_id, predicate, object_value, value_type,
                         frame, timeline, created_at, updated_at)
                     VALUES ('fact-1', 'project-1', 'entity-1', 'carries', 'a knife', 'text',
                             'legend', 'Main line', 'now', 'now');
                     INSERT INTO relationships
                        (id, project_id, source_entity_id, target_entity_id, relation_kind, label,
                         direction, frame, timeline, created_at, updated_at)
                     VALUES ('relationship-1', 'project-1', 'entity-1', 'entity-2', 'ally',
                             'allied with', 'directed', 'objective', 'Main line', 'now', 'now');",
                )
                .expect("seed v4 data");
            connection
                .pragma_update(None, "user_version", 4)
                .expect("set version");
        }

        let database = Database::open(&path).expect("upgrade database");
        let (facts, relationships, frames, timelines): (i64, i64, i64, i64) = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT (SELECT COUNT(*) FROM narrative_facts),
                            (SELECT COUNT(*) FROM relationships),
                            (SELECT COUNT(*) FROM narrative_frames),
                            (SELECT COUNT(*) FROM narrative_timelines);",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                )?)
            })
            .expect("counts");
        assert_eq!((facts, relationships, frames, timelines), (1, 1, 0, 0));
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }

    #[test]
    fn backs_up_a_version_five_database_before_upgrading_it() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v5.sqlite");
        {
            let connection = Connection::open(&path).expect("open v5");
            connection
                .execute_batch(include_str!("../../migrations/0001_initial.sql"))
                .expect("apply v1");
            connection
                .execute_batch(include_str!(
                    "../../migrations/0002_archive_and_imports.sql"
                ))
                .expect("apply v2");
            connection
                .execute_batch(include_str!(
                    "../../migrations/0003_entities_and_evidence.sql"
                ))
                .expect("apply v3");
            connection
                .execute_batch(include_str!("../../migrations/0004_relationships.sql"))
                .expect("apply v4");
            connection
                .execute_batch(include_str!(
                    "../../migrations/0005_narrative_structure.sql"
                ))
                .expect("apply v5");
            connection
                .execute(
                    "INSERT INTO narrative_frames
                        (id, project_id, label, normalized_label, kind, description, sort_order,
                         is_default, created_at, updated_at)
                     VALUES ('frame-1', 'project-1', 'Outer frame', 'outer frame', 'objective',
                             '', 0, 1, 'now', 'now');",
                    [],
                )
                .expect("seed v5 data");
            connection
                .pragma_update(None, "user_version", 5)
                .expect("set version");
        }

        backup_database(&path, &backup).expect("backup database");
        Database::open(&path).expect("upgrade database");

        assert_eq!(read_schema_version(&path).expect("original version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 5);
        let backup_frames: i64 = Connection::open(&backup)
            .expect("open backup")
            .query_row("SELECT COUNT(*) FROM narrative_frames;", [], |row| {
                row.get(0)
            })
            .expect("backup frames");
        assert_eq!(backup_frames, 1);
    }

    #[test]
    fn upgrades_a_version_five_database_and_keeps_frames() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v5");
            connection
                .execute_batch(include_str!("../../migrations/0001_initial.sql"))
                .expect("apply v1");
            connection
                .execute_batch(include_str!(
                    "../../migrations/0002_archive_and_imports.sql"
                ))
                .expect("apply v2");
            connection
                .execute_batch(include_str!(
                    "../../migrations/0003_entities_and_evidence.sql"
                ))
                .expect("apply v3");
            connection
                .execute_batch(include_str!("../../migrations/0004_relationships.sql"))
                .expect("apply v4");
            connection
                .execute_batch(include_str!(
                    "../../migrations/0005_narrative_structure.sql"
                ))
                .expect("apply v5");
            connection
                .execute_batch(
                    "INSERT INTO narrative_frames
                        (id, project_id, label, normalized_label, kind, description, sort_order,
                         is_default, created_at, updated_at)
                     VALUES ('frame-1', 'project-1', 'Outer frame', 'outer frame', 'objective',
                             '', 0, 1, 'now', 'now');
                     INSERT INTO narrative_timelines
                        (id, project_id, label, normalized_label, kind, description, sort_order,
                         created_at, updated_at)
                     VALUES ('timeline-1', 'project-1', 'Main line', 'main line', 'story', '',
                             0, 'now', 'now');",
                )
                .expect("seed v5 data");
            connection
                .pragma_update(None, "user_version", 5)
                .expect("set version");
        }

        let database = Database::open(&path).expect("upgrade database");
        let (frames, timelines, scenes, events): (i64, i64, i64, i64) = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT (SELECT COUNT(*) FROM narrative_frames),
                            (SELECT COUNT(*) FROM narrative_timelines),
                            (SELECT COUNT(*) FROM scenes),
                            (SELECT COUNT(*) FROM events);",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                )?)
            })
            .expect("counts");
        assert_eq!((frames, timelines, scenes, events), (1, 1, 0, 0));
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }

    fn seed_version_six(connection: &Connection) {
        connection
            .execute_batch(include_str!("../../migrations/0001_initial.sql"))
            .expect("apply v1");
        connection
            .execute_batch(include_str!(
                "../../migrations/0002_archive_and_imports.sql"
            ))
            .expect("apply v2");
        connection
            .execute_batch(include_str!(
                "../../migrations/0003_entities_and_evidence.sql"
            ))
            .expect("apply v3");
        connection
            .execute_batch(include_str!("../../migrations/0004_relationships.sql"))
            .expect("apply v4");
        connection
            .execute_batch(include_str!(
                "../../migrations/0005_narrative_structure.sql"
            ))
            .expect("apply v5");
        connection
            .execute_batch(include_str!("../../migrations/0006_scenes_and_events.sql"))
            .expect("apply v6");
        connection
            .execute_batch(
                "INSERT INTO books (id, project_id, title, position, created_at, updated_at)
                 VALUES ('book-1', 'project-1', 'Book One', 0, 'now', 'now');
                 INSERT INTO documents
                    (id, project_id, book_id, kind, title, position, created_at, updated_at)
                 VALUES ('doc-1', 'project-1', 'book-1', 'chapter', 'One', 0, 'now', 'now');
                 INSERT INTO revisions
                    (id, project_id, document_id, revision_number, storage_path,
                     content_hash, word_count, reason, created_at)
                 VALUES ('rev-1', 'project-1', 'doc-1', 1, 'documents/doc-1/revisions/000001-rev-1.json',
                         'hash', 1, 'manual', 'now');
                 UPDATE documents SET current_revision_id = 'rev-1' WHERE id = 'doc-1';
                 INSERT INTO entities
                    (id, project_id, kind, name, description, status, created_at, updated_at)
                 VALUES ('entity-1', 'project-1', 'location', 'Hall', '', 'active', 'now', 'now');
                 INSERT INTO narrative_frames
                    (id, project_id, label, normalized_label, kind, description, sort_order,
                     is_default, created_at, updated_at)
                 VALUES ('frame-1', 'project-1', 'Outer frame', 'outer frame', 'objective',
                         '', 0, 1, 'now', 'now');
                 INSERT INTO narrative_timelines
                    (id, project_id, label, normalized_label, kind, description, sort_order,
                     created_at, updated_at)
                 VALUES ('timeline-1', 'project-1', 'Main line', 'main line', 'story', '',
                         0, 'now', 'now');
                 INSERT INTO scenes
                    (id, project_id, document_id, revision_id, start_block, end_block, title,
                     summary, frame_id, timeline_id, created_at, updated_at)
                 VALUES ('scene-1', 'project-1', 'doc-1', 'rev-1', 0, 0, 'The hall', '',
                         'frame-1', 'timeline-1', 'now', 'now');
                 INSERT INTO events
                    (id, project_id, title, summary, frame_id, timeline_id, created_at, updated_at)
                 VALUES ('event-1', 'project-1', 'The return', '', 'frame-1', 'timeline-1',
                         'now', 'now');
                 INSERT INTO scene_events (project_id, scene_id, event_id, created_at)
                 VALUES ('project-1', 'scene-1', 'event-1', 'now');
                 INSERT INTO evidence
                    (id, project_id, document_id, revision_id, block_index, excerpt,
                     excerpt_hash, created_at)
                 VALUES ('evidence-1', 'project-1', 'doc-1', 'rev-1', 0, 'Hall', 'hash', 'now');
                 INSERT INTO event_evidence (project_id, event_id, evidence_id, created_at)
                 VALUES ('project-1', 'event-1', 'evidence-1', 'now');",
            )
            .expect("seed v6 data");
        connection
            .pragma_update(None, "user_version", 6)
            .expect("set version");
    }

    #[test]
    fn upgrades_a_version_six_database_and_keeps_scenes_and_events() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v6");
            seed_version_six(&connection);
        }

        let database = Database::open(&path).expect("upgrade database");
        let (frames, timelines, scenes, events, scene_links, event_links, evidence, profiles): (
            i64,
            i64,
            i64,
            i64,
            i64,
            i64,
            i64,
            i64,
        ) = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT (SELECT COUNT(*) FROM narrative_frames),
                            (SELECT COUNT(*) FROM narrative_timelines),
                            (SELECT COUNT(*) FROM scenes),
                            (SELECT COUNT(*) FROM events),
                            (SELECT COUNT(*) FROM scene_events),
                            (SELECT COUNT(*) FROM event_evidence),
                            (SELECT COUNT(*) FROM evidence),
                            (SELECT COUNT(*) FROM world_profiles);",
                    [],
                    |row| {
                        Ok((
                            row.get(0)?,
                            row.get(1)?,
                            row.get(2)?,
                            row.get(3)?,
                            row.get(4)?,
                            row.get(5)?,
                            row.get(6)?,
                            row.get(7)?,
                        ))
                    },
                )?)
            })
            .expect("counts");
        assert_eq!(
            (
                frames,
                timelines,
                scenes,
                events,
                scene_links,
                event_links,
                evidence,
                profiles,
            ),
            (1, 1, 1, 1, 1, 1, 1, 0)
        );
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }

    #[test]
    fn backs_up_a_version_six_database_before_upgrading_it() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v6.sqlite");
        {
            let connection = Connection::open(&path).expect("open v6");
            seed_version_six(&connection);
        }

        backup_database(&path, &backup).expect("backup database");
        Database::open(&path).expect("upgrade database");

        assert_eq!(read_schema_version(&path).expect("original version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 6);
        let backup_connection = Connection::open(&backup).expect("open backup");
        let scenes: i64 = backup_connection
            .query_row("SELECT COUNT(*) FROM scenes;", [], |row| row.get(0))
            .expect("backup scenes");
        let tables: i64 = backup_connection
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table' AND name = 'world_profiles';",
                [],
                |row| row.get(0),
            )
            .expect("backup tables");
        assert_eq!(scenes, 1);
        assert_eq!(tables, 0);
    }

    fn seed_version_seven(connection: &Connection) {
        seed_version_six(connection);
        connection
            .execute_batch(include_str!("../../migrations/0007_world_profiles.sql"))
            .expect("apply v7");
        connection
            .execute_batch(
                "INSERT INTO world_profiles
                    (id, project_id, entity_id, profile_kind, summary, created_at, updated_at)
                 VALUES ('profile-1', 'project-1', 'entity-1', 'location', 'Hall',
                         'now', 'now');",
            )
            .expect("seed v7 data");
        connection
            .pragma_update(None, "user_version", 7)
            .expect("set version");
    }

    #[test]
    fn upgrades_a_version_seven_database_and_keeps_world_profiles() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v7");
            seed_version_seven(&connection);
        }

        let database = Database::open(&path).expect("upgrade database");
        let (profiles, styles): (i64, i64) = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT (SELECT COUNT(*) FROM world_profiles),
                            (SELECT COUNT(*) FROM project_style_profiles);",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .expect("counts");
        assert_eq!((profiles, styles), (1, 0));
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }

    #[test]
    fn backs_up_a_version_seven_database_before_upgrading_it() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v7.sqlite");
        {
            let connection = Connection::open(&path).expect("open v7");
            seed_version_seven(&connection);
        }

        backup_database(&path, &backup).expect("backup database");
        Database::open(&path).expect("upgrade database");

        assert_eq!(read_schema_version(&path).expect("original version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 7);
        let backup_connection = Connection::open(&backup).expect("open backup");
        let profiles: i64 = backup_connection
            .query_row("SELECT COUNT(*) FROM world_profiles;", [], |row| row.get(0))
            .expect("backup profiles");
        let tables: i64 = backup_connection
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table' AND name = 'project_style_profiles';",
                [],
                |row| row.get(0),
            )
            .expect("backup style table");
        assert_eq!(profiles, 1);
        assert_eq!(tables, 0);
    }

    fn seed_version_eight(connection: &Connection) {
        seed_version_seven(connection);
        connection
            .execute_batch(include_str!(
                "../../migrations/0008_project_style_profile.sql"
            ))
            .expect("apply v8");
        connection
            .execute_batch(
                "INSERT INTO project_style_profiles
                    (project_id, audience, genres_json, point_of_view, tense, narrative_distance,
                     voice_notes, style_preferences, avoid_list, content_boundaries,
                     created_at, updated_at)
                 VALUES ('project-1', 'Adult', '[\"Fantasy\"]', 'third_limited', 'past', 'close',
                         '', '', '', '', 'now', 'now');",
            )
            .expect("seed v8 data");
        connection
            .pragma_update(None, "user_version", 8)
            .expect("set version");
    }

    #[test]
    fn upgrades_a_version_eight_database_and_keeps_the_style_profile() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v8");
            seed_version_eight(&connection);
        }

        let database = Database::open(&path).expect("upgrade database");
        let (styles, mentions, candidates): (i64, i64, i64) = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT (SELECT COUNT(*) FROM project_style_profiles),
                            (SELECT COUNT(*) FROM entity_mentions),
                            (SELECT COUNT(*) FROM mention_candidates);",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )?)
            })
            .expect("counts");
        assert_eq!((styles, mentions, candidates), (1, 0, 0));
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }

    #[test]
    fn backs_up_a_version_eight_database_before_upgrading_it() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v8.sqlite");
        {
            let connection = Connection::open(&path).expect("open v8");
            seed_version_eight(&connection);
        }

        backup_database(&path, &backup).expect("backup database");
        Database::open(&path).expect("upgrade database");

        assert_eq!(read_schema_version(&path).expect("original version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 8);
        let backup_connection = Connection::open(&backup).expect("open backup");
        let styles: i64 = backup_connection
            .query_row("SELECT COUNT(*) FROM project_style_profiles;", [], |row| {
                row.get(0)
            })
            .expect("backup styles");
        let tables: i64 = backup_connection
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table' AND name IN ('entity_mentions', 'mention_candidates');",
                [],
                |row| row.get(0),
            )
            .expect("backup mention tables");
        assert_eq!(styles, 1);
        assert_eq!(tables, 0);
    }

    fn seed_version_nine(connection: &Connection) {
        seed_version_eight(connection);
        connection
            .execute_batch(include_str!("../../migrations/0009_entity_mentions.sql"))
            .expect("apply v9");
        connection
            .pragma_update(None, "user_version", 9)
            .expect("set version");
    }

    #[test]
    fn upgrades_a_version_nine_database_and_keeps_mentions() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v9");
            seed_version_nine(&connection);
        }

        let database = Database::open(&path).expect("upgrade database");
        let (mentions, proposals): (i64, i64) = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT (SELECT COUNT(*) FROM entity_mentions),
                            (SELECT COUNT(*) FROM scene_proposals);",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .expect("counts");
        assert_eq!((mentions, proposals), (0, 0));
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }

    #[test]
    fn backs_up_a_version_nine_database_before_upgrading_it() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v9.sqlite");
        {
            let connection = Connection::open(&path).expect("open v9");
            seed_version_nine(&connection);
        }

        backup_database(&path, &backup).expect("backup database");
        Database::open(&path).expect("upgrade database");

        assert_eq!(read_schema_version(&path).expect("original version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 9);
        let backup_connection = Connection::open(&backup).expect("open backup");
        let tables: i64 = backup_connection
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table' AND name IN ('scene_proposals', 'event_proposals');",
                [],
                |row| row.get(0),
            )
            .expect("backup proposal tables");
        assert_eq!(tables, 0);
    }

    fn seed_version_ten(connection: &Connection) {
        seed_version_nine(connection);
        connection
            .execute_batch(include_str!(
                "../../migrations/0010_scene_event_extraction.sql"
            ))
            .expect("apply v10");
        connection
            .pragma_update(None, "user_version", 10)
            .expect("set version");
    }

    #[test]
    fn upgrades_a_version_ten_database_and_keeps_proposals() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v10");
            seed_version_ten(&connection);
        }

        let database = Database::open(&path).expect("upgrade database");
        let tables: i64 = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM sqlite_master
                     WHERE type = 'table'
                       AND name IN ('dialogue_attributions', 'dialogue_speaker_candidates');",
                    [],
                    |row| row.get(0),
                )?)
            })
            .expect("dialogue tables");
        assert_eq!(tables, 2);
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }

    #[test]
    fn backs_up_a_version_ten_database_before_upgrading_it() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v10.sqlite");
        {
            let connection = Connection::open(&path).expect("open v10");
            seed_version_ten(&connection);
        }

        backup_database(&path, &backup).expect("backup database");
        Database::open(&path).expect("upgrade database");

        assert_eq!(read_schema_version(&path).expect("original version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 10);
        let backup_connection = Connection::open(&backup).expect("open backup");
        let tables: i64 = backup_connection
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table'
                   AND name IN ('dialogue_attributions', 'dialogue_speaker_candidates');",
                [],
                |row| row.get(0),
            )
            .expect("backup dialogue tables");
        assert_eq!(tables, 0);
    }

    fn seed_version_eleven(connection: &Connection) {
        seed_version_ten(connection);
        connection
            .execute_batch(include_str!(
                "../../migrations/0011_dialogue_attribution.sql"
            ))
            .expect("apply v11");
        connection
            .execute_batch(
                "INSERT INTO audit_events
                    (id, project_id, event_type, entity_type, entity_id, payload_json, created_at)
                 VALUES ('event-1', 'project-1', 'dialogue_attribution.scan_completed',
                         'dialogue_attribution', NULL, '{}', 'now');
                 INSERT INTO search_blocks (document_id, revision_id, block_id, title, content)
                 VALUES ('doc-1', 'rev-1', 'block-0', 'One', 'legacy indexed text');",
            )
            .expect("seed v11 data");
        connection
            .pragma_update(None, "user_version", 11)
            .expect("set version");
    }

    #[test]
    fn upgrades_a_version_eleven_database_and_rebuilds_the_search_index_schema() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v11");
            seed_version_eleven(&connection);
        }

        let database = Database::open(&path).expect("upgrade database");
        let (audit, block_index_column, indexed_table, legacy_rows): (i64, i64, i64, i64) =
            database
                .with_reader(|connection| {
                    Ok(connection.query_row(
                        "SELECT
                            (SELECT COUNT(*) FROM audit_events WHERE id = 'event-1'),
                            (SELECT COUNT(*) FROM pragma_table_info('search_blocks')
                             WHERE name = 'block_index'),
                            (SELECT COUNT(*) FROM sqlite_master
                             WHERE type = 'table' AND name = 'search_indexed_revisions'),
                            (SELECT COUNT(*) FROM search_blocks);",
                        [],
                        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                    )?)
                })
                .expect("upgrade checks");
        assert_eq!(
            (audit, block_index_column, indexed_table, legacy_rows),
            (1, 1, 1, 0)
        );
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }

    #[test]
    fn backs_up_a_version_eleven_database_before_upgrading_it() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v11.sqlite");
        {
            let connection = Connection::open(&path).expect("open v11");
            seed_version_eleven(&connection);
        }

        backup_database(&path, &backup).expect("backup database");
        Database::open(&path).expect("upgrade database");

        assert_eq!(read_schema_version(&path).expect("original version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 11);
        let backup_connection = Connection::open(&backup).expect("open backup");
        let tables: i64 = backup_connection
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table'
                   AND name IN ('dialogue_attributions', 'dialogue_speaker_candidates');",
                [],
                |row| row.get(0),
            )
            .expect("backup dialogue tables");
        let indexed_table: i64 = backup_connection
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table' AND name = 'search_indexed_revisions';",
                [],
                |row| row.get(0),
            )
            .expect("backup search index table");
        assert_eq!(tables, 2);
        assert_eq!(indexed_table, 0);
    }

    fn seed_version_twelve(connection: &Connection) {
        seed_version_eleven(connection);
        connection
            .execute_batch(include_str!(
                "../../migrations/0012_source_grounded_search.sql"
            ))
            .expect("apply v12");
        connection
            .pragma_update(None, "user_version", 12)
            .expect("set version");
    }

    #[test]
    fn upgrades_a_version_twelve_database_and_adds_continuity_findings() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v12");
            seed_version_twelve(&connection);
        }

        let database = Database::open(&path).expect("upgrade database");
        let (audit, indexed_table, continuity_table, findings): (i64, i64, i64, i64) = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT
                        (SELECT COUNT(*) FROM audit_events WHERE id = 'event-1'),
                        (SELECT COUNT(*) FROM sqlite_master
                         WHERE type = 'table' AND name = 'search_indexed_revisions'),
                        (SELECT COUNT(*) FROM sqlite_master
                         WHERE type = 'table' AND name = 'continuity_findings'),
                        (SELECT COUNT(*) FROM continuity_findings);",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                )?)
            })
            .expect("upgrade checks");
        assert_eq!(
            (audit, indexed_table, continuity_table, findings),
            (1, 1, 1, 0)
        );
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }

    #[test]
    fn backs_up_a_version_twelve_database_before_upgrading_it() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v12.sqlite");
        {
            let connection = Connection::open(&path).expect("open v12");
            seed_version_twelve(&connection);
        }

        backup_database(&path, &backup).expect("backup database");
        Database::open(&path).expect("upgrade database");

        assert_eq!(read_schema_version(&path).expect("original version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 12);
        let backup_connection = Connection::open(&backup).expect("open backup");
        let backup_continuity_table: i64 = backup_connection
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table' AND name = 'continuity_findings';",
                [],
                |row| row.get(0),
            )
            .expect("backup continuity table");
        let upgraded_connection = Connection::open(&path).expect("open upgraded");
        let upgraded_continuity_table: i64 = upgraded_connection
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table' AND name = 'continuity_findings';",
                [],
                |row| row.get(0),
            )
            .expect("upgraded continuity table");
        assert_eq!(backup_continuity_table, 0);
        assert_eq!(upgraded_continuity_table, 1);
    }

    fn seed_version_thirteen(connection: &Connection) {
        seed_version_twelve(connection);
        connection
            .execute_batch(include_str!(
                "../../migrations/0013_continuity_analysis.sql"
            ))
            .expect("apply v13");
        connection
            .pragma_update(None, "user_version", 13)
            .expect("set version");
    }

    #[test]
    fn upgrades_a_version_thirteen_database_and_adds_character_profiles() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v13");
            seed_version_thirteen(&connection);
        }

        let database = Database::open(&path).expect("upgrade database");
        let (continuity, profiles, states, profile_evidence, state_evidence): (
            i64,
            i64,
            i64,
            i64,
            i64,
        ) = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT
                        (SELECT COUNT(*) FROM continuity_findings),
                        (SELECT COUNT(*) FROM sqlite_master
                         WHERE type = 'table' AND name = 'character_profiles'),
                        (SELECT COUNT(*) FROM sqlite_master
                         WHERE type = 'table' AND name = 'character_states'),
                        (SELECT COUNT(*) FROM sqlite_master
                         WHERE type = 'table' AND name = 'character_profile_evidence'),
                        (SELECT COUNT(*) FROM sqlite_master
                         WHERE type = 'table' AND name = 'character_state_evidence');",
                    [],
                    |row| {
                        Ok((
                            row.get(0)?,
                            row.get(1)?,
                            row.get(2)?,
                            row.get(3)?,
                            row.get(4)?,
                        ))
                    },
                )?)
            })
            .expect("upgrade checks");
        assert_eq!(
            (
                continuity,
                profiles,
                states,
                profile_evidence,
                state_evidence
            ),
            (0, 1, 1, 1, 1)
        );
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }

    #[test]
    fn backs_up_a_version_thirteen_database_before_upgrading_it() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v13.sqlite");
        {
            let connection = Connection::open(&path).expect("open v13");
            seed_version_thirteen(&connection);
        }

        backup_database(&path, &backup).expect("backup database");
        Database::open(&path).expect("upgrade database");

        assert_eq!(read_schema_version(&path).expect("original version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 13);
        let backup_connection = Connection::open(&backup).expect("open backup");
        let backup_table: i64 = backup_connection
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table' AND name = 'character_profiles';",
                [],
                |row| row.get(0),
            )
            .expect("backup profile table");
        let upgraded_connection = Connection::open(&path).expect("open upgraded");
        let upgraded_table: i64 = upgraded_connection
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table' AND name = 'character_profiles';",
                [],
                |row| row.get(0),
            )
            .expect("upgraded profile table");
        assert_eq!(backup_table, 0);
        assert_eq!(upgraded_table, 1);
    }

    #[test]
    fn rejects_invalid_character_profile_and_state_rows() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let database = Database::open(&path).expect("open database");
        database
            .with_writer(|connection| {
                connection.execute_batch("PRAGMA foreign_keys = OFF;")?;
                connection.execute(
                    "INSERT INTO character_profiles
                        (id, project_id, entity_id, created_at, updated_at)
                     VALUES ('profile-1', 'project-1', 'entity-1', 'now', 'now');",
                    [],
                )?;
                assert!(
                    connection
                        .execute(
                            "INSERT INTO character_profiles
                                (id, project_id, entity_id, created_at, updated_at)
                             VALUES ('profile-2', 'project-1', 'entity-1', 'now', 'now');",
                            [],
                        )
                        .is_err()
                );
                assert!(
                    connection
                        .execute(
                            "INSERT INTO character_states
                                (id, project_id, character_entity_id, kind, label, frame_id,
                                 created_at, updated_at)
                             VALUES ('state-1', 'project-1', 'entity-1', 'bogus', 'Angry',
                                     'frame-1', 'now', 'now');",
                            [],
                        )
                        .is_err()
                );
                connection.execute(
                    "INSERT INTO character_states
                        (id, project_id, character_entity_id, kind, label, frame_id,
                         created_at, updated_at)
                     VALUES ('state-2', 'project-1', 'entity-1', 'emotional', 'Angry',
                             'frame-1', 'now', 'now');",
                    [],
                )?;
                Ok(())
            })
            .expect("row constraint checks");
    }

    #[test]
    fn rejects_invalid_continuity_rows() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let database = Database::open(&path).expect("open database");
        let insert = |id: &str,
                      fingerprint: &str,
                      rule: &str,
                      status: &str,
                      a_kind: &str,
                      a_id: &str,
                      b_kind: &str,
                      b_id: &str,
                      reviewed_at: Option<&str>| {
            database.with_writer(|connection| {
                connection
                    .execute(
                        "INSERT INTO continuity_findings
                        (id, project_id, fingerprint, rule, status, title, explanation,
                         record_a_kind, record_a_id, record_b_kind, record_b_id,
                         review_note, created_at, updated_at, reviewed_at)
                     VALUES (?1, 'project-1', ?2, ?3, ?4, 'Title', 'Explanation',
                         ?5, ?6, ?7, ?8, '', 'now', 'now', ?9);",
                        params![
                            id,
                            fingerprint,
                            rule,
                            status,
                            a_kind,
                            a_id,
                            b_kind,
                            b_id,
                            reviewed_at
                        ],
                    )
                    .map_err(CoreError::from)?;
                Ok(())
            })
        };

        let valid = |id: &str, fingerprint: &str| {
            insert(
                id,
                fingerprint,
                "fact_value_conflict",
                "possible",
                "fact",
                "fact-1",
                "fact",
                "fact-2",
                None,
            )
        };
        valid("finding-1", "fingerprint-1").expect("valid open finding");
        assert!(valid("finding-2", "fingerprint-1").is_err());
        valid("finding-3", "fingerprint-2").expect("same refs with another fingerprint");
        assert!(
            insert(
                "finding-11",
                "fingerprint-1",
                "fact_value_conflict",
                "possible",
                "fact",
                "fact-3",
                "fact",
                "fact-4",
                None
            )
            .is_err()
        );
        assert!(
            insert(
                "finding-12",
                "fingerprint-12",
                "fact_value_conflict",
                "possible",
                "fact",
                "fact-1",
                "fact",
                "fact-1",
                None
            )
            .is_err()
        );
        assert!(
            insert(
                "finding-4",
                "fingerprint-4",
                "labelled",
                "possible",
                "fact",
                "fact-1",
                "fact",
                "fact-2",
                None
            )
            .is_err()
        );
        assert!(
            insert(
                "finding-5",
                "fingerprint-5",
                "fact_value_conflict",
                "auto",
                "fact",
                "fact-1",
                "fact",
                "fact-2",
                None
            )
            .is_err()
        );
        assert!(
            insert(
                "finding-6",
                "fingerprint-6",
                "fact_value_conflict",
                "possible",
                "entity",
                "fact-1",
                "fact",
                "fact-2",
                None
            )
            .is_err()
        );
        assert!(
            insert(
                "finding-7",
                "fingerprint-7",
                "fact_value_conflict",
                "confirmed",
                "fact",
                "fact-1",
                "fact",
                "fact-2",
                None
            )
            .is_err()
        );
        assert!(
            insert(
                "finding-8",
                "fingerprint-8",
                "fact_value_conflict",
                "possible",
                "fact",
                "fact-1",
                "fact",
                "fact-2",
                Some("now")
            )
            .is_err()
        );
        insert(
            "finding-9",
            "fingerprint-9",
            "participant_double_booking",
            "dismissed",
            "event",
            "event-1",
            "event",
            "event-2",
            Some("now"),
        )
        .expect("valid dismissed finding");
        insert(
            "finding-10",
            "fingerprint-10",
            "fact_value_conflict",
            "likely",
            "fact",
            "fact-1",
            "fact",
            "fact-2",
            None,
        )
        .expect("second record pair is valid");
    }

    #[test]
    fn rejects_invalid_dialogue_rows() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let connection = Connection::open(&path).expect("open database");
        for migration in [
            include_str!("../../migrations/0001_initial.sql"),
            include_str!("../../migrations/0002_archive_and_imports.sql"),
            include_str!("../../migrations/0003_entities_and_evidence.sql"),
            include_str!("../../migrations/0004_relationships.sql"),
            include_str!("../../migrations/0005_narrative_structure.sql"),
            include_str!("../../migrations/0006_scenes_and_events.sql"),
            include_str!("../../migrations/0007_world_profiles.sql"),
            include_str!("../../migrations/0008_project_style_profile.sql"),
            include_str!("../../migrations/0009_entity_mentions.sql"),
            include_str!("../../migrations/0010_scene_event_extraction.sql"),
            include_str!("../../migrations/0011_dialogue_attribution.sql"),
        ] {
            connection
                .execute_batch(migration)
                .expect("apply migration");
        }
        connection
            .execute_batch("PRAGMA foreign_keys = OFF;")
            .expect("disable foreign keys");

        let insert = |id: &str,
                      status: &str,
                      speaker: Option<&str>,
                      addressee: Option<&str>,
                      reviewed: Option<&str>,
                      start: i64,
                      end: i64,
                      excerpt_start: i64| {
            connection.execute(
                "INSERT INTO dialogue_attributions
                    (id, project_id, document_id, revision_id, block_index,
                     quote_char_start, quote_char_end, quote_text, excerpt, excerpt_start,
                     status, speaker_entity_id, addressee_entity_id, tag_verb, tag_position,
                     basis, explanation, review_note, created_at, updated_at, reviewed_at)
                 VALUES (?1, 'project-1', 'doc-1', 'rev-1', 0, ?2, ?3, '“Hello.”', '“Hello.”',
                         ?4, ?5, ?6, ?7, 'said', 'after', 'explicit_tag', 'A tag.', '',
                         'now', 'now', ?8);",
                params![
                    id,
                    start,
                    end,
                    excerpt_start,
                    status,
                    speaker,
                    addressee,
                    reviewed
                ],
            )
        };

        insert(
            "dialogue-1",
            "candidate",
            None,
            Some("char-2"),
            None,
            0,
            9,
            0,
        )
        .expect("valid dialogue");
        assert!(insert("dialogue-2", "bogus", None, None, None, 10, 19, 0).is_err());
        assert!(
            insert(
                "dialogue-3",
                "confirmed",
                None,
                None,
                Some("now"),
                20,
                29,
                0
            )
            .is_err()
        );
        assert!(
            insert(
                "dialogue-4",
                "candidate",
                None,
                None,
                Some("now"),
                30,
                39,
                0
            )
            .is_err()
        );
        assert!(insert("dialogue-5", "candidate", None, None, None, 40, 40, 0).is_err());
        assert!(insert("dialogue-6", "candidate", None, None, None, 41, 50, 99).is_err());
        assert!(
            insert(
                "dialogue-7",
                "rejected",
                None,
                Some("char-2"),
                Some("now"),
                51,
                60,
                0
            )
            .is_err()
        );
        assert!(
            insert(
                "dialogue-8",
                "confirmed",
                Some("char-1"),
                Some("char-1"),
                Some("now"),
                61,
                70,
                0
            )
            .is_err()
        );
        assert!(
            insert(
                "dialogue-9",
                "candidate",
                None,
                Some("char-2"),
                None,
                0,
                9,
                0
            )
            .is_err()
        );
    }

    #[test]
    fn rejects_invalid_proposal_rows() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let connection = Connection::open(&path).expect("open database");
        connection
            .execute_batch(include_str!("../../migrations/0001_initial.sql"))
            .expect("apply v1");
        connection
            .execute_batch(include_str!(
                "../../migrations/0002_archive_and_imports.sql"
            ))
            .expect("apply v2");
        connection
            .execute_batch(include_str!(
                "../../migrations/0003_entities_and_evidence.sql"
            ))
            .expect("apply v3");
        connection
            .execute_batch(include_str!("../../migrations/0004_relationships.sql"))
            .expect("apply v4");
        connection
            .execute_batch(include_str!(
                "../../migrations/0005_narrative_structure.sql"
            ))
            .expect("apply v5");
        connection
            .execute_batch(include_str!("../../migrations/0006_scenes_and_events.sql"))
            .expect("apply v6");
        connection
            .execute_batch(include_str!("../../migrations/0007_world_profiles.sql"))
            .expect("apply v7");
        connection
            .execute_batch(include_str!(
                "../../migrations/0008_project_style_profile.sql"
            ))
            .expect("apply v8");
        connection
            .execute_batch(include_str!("../../migrations/0009_entity_mentions.sql"))
            .expect("apply v9");
        connection
            .execute_batch(include_str!(
                "../../migrations/0010_scene_event_extraction.sql"
            ))
            .expect("apply v10");
        connection
            .execute_batch("PRAGMA foreign_keys = OFF;")
            .expect("disable foreign keys");

        let insert_scene = |id: &str,
                            status: &str,
                            scene: Option<&str>,
                            reviewed: Option<&str>,
                            start: i64,
                            end: i64,
                            excerpt: &str| {
            connection.execute(
                "INSERT INTO scene_proposals
                    (id, project_id, document_id, revision_id, start_block, end_block, title,
                     summary, title_basis, explanation, excerpt, status, confirmed_scene_id,
                     review_note, created_at, updated_at, reviewed_at)
                 VALUES (?1, 'project-1', 'doc-1', 'rev-1', ?2, ?3, 'A scene', '',
                         'opening_sentence', 'Whole chapter.', ?4, ?5, ?6, '', 'now', 'now', ?7);",
                params![id, start, end, excerpt, status, scene, reviewed],
            )
        };

        insert_scene("scene-1", "unreviewed", None, None, 0, 1, "Prose.")
            .expect("valid scene proposal");
        assert!(insert_scene("scene-2", "bogus", None, None, 2, 3, "Prose.").is_err());
        assert!(insert_scene("scene-3", "confirmed", None, Some("now"), 4, 5, "x").is_err());
        assert!(insert_scene("scene-4", "unreviewed", None, Some("now"), 6, 7, "x").is_err());
        assert!(insert_scene("scene-5", "unreviewed", None, None, 9, 8, "x").is_err());
        assert!(insert_scene("scene-6", "unreviewed", None, None, 10, 11, "   ").is_err());
        assert!(insert_scene("scene-7", "unreviewed", None, None, 0, 1, "again").is_err());

        let insert_event = |id: &str,
                            status: &str,
                            event: Option<&str>,
                            reviewed: Option<&str>,
                            start: i64,
                            end: i64,
                            excerpt_start: i64| {
            connection.execute(
                "INSERT INTO event_proposals
                    (id, project_id, document_id, revision_id, block_index, char_start, char_end,
                     title, summary, title_basis, explanation, excerpt, excerpt_start, status,
                     confirmed_event_id, review_note, created_at, updated_at, reviewed_at)
                 VALUES (?1, 'project-1', 'doc-1', 'rev-1', 0, ?2, ?3, 'An event', '',
                         'sentence', 'A cue and a verb.', 'An event.', ?4, ?5, ?6, '',
                         'now', 'now', ?7);",
                params![id, start, end, excerpt_start, status, event, reviewed],
            )
        };

        insert_event("event-1", "unreviewed", None, None, 0, 4, 0).expect("valid event proposal");
        assert!(insert_event("event-2", "confirmed", None, Some("now"), 5, 9, 0).is_err());
        assert!(insert_event("event-3", "unreviewed", None, None, 9, 9, 0).is_err());
        assert!(insert_event("event-4", "unreviewed", None, None, 10, 14, 99).is_err());
        assert!(insert_event("event-5", "unreviewed", None, None, 0, 4, 0).is_err());
    }

    #[test]
    fn rejects_invalid_mention_rows() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let connection = Connection::open(&path).expect("open database");
        connection
            .execute_batch(include_str!("../../migrations/0001_initial.sql"))
            .expect("apply v1");
        connection
            .execute_batch(include_str!(
                "../../migrations/0002_archive_and_imports.sql"
            ))
            .expect("apply v2");
        connection
            .execute_batch(include_str!(
                "../../migrations/0003_entities_and_evidence.sql"
            ))
            .expect("apply v3");
        connection
            .execute_batch(include_str!("../../migrations/0004_relationships.sql"))
            .expect("apply v4");
        connection
            .execute_batch(include_str!(
                "../../migrations/0005_narrative_structure.sql"
            ))
            .expect("apply v5");
        connection
            .execute_batch(include_str!("../../migrations/0006_scenes_and_events.sql"))
            .expect("apply v6");
        connection
            .execute_batch(include_str!("../../migrations/0007_world_profiles.sql"))
            .expect("apply v7");
        connection
            .execute_batch(include_str!(
                "../../migrations/0008_project_style_profile.sql"
            ))
            .expect("apply v8");
        connection
            .execute_batch(include_str!("../../migrations/0009_entity_mentions.sql"))
            .expect("apply v9");
        connection
            .execute_batch("PRAGMA foreign_keys = OFF;")
            .expect("disable foreign keys");

        let insert = |id: &str,
                      status: &str,
                      entity: Option<&str>,
                      reviewed: Option<&str>,
                      start: i64,
                      end: i64,
                      excerpt_start: i64| {
            connection.execute(
                "INSERT INTO entity_mentions
                    (id, project_id, document_id, revision_id, block_index, char_start, char_end,
                     surface, normalized_surface, excerpt, excerpt_start, status,
                     confirmed_entity_id, review_note, created_at, updated_at, reviewed_at)
                 VALUES (?1, 'project-1', 'doc-1', 'rev-1', 0, ?2, ?3, 'Mara', 'mara',
                         'Mara', ?4, ?5, ?6, '', 'now', 'now', ?7);",
                params![id, start, end, excerpt_start, status, entity, reviewed],
            )
        };

        insert("mention-1", "candidate", None, None, 0, 4, 0).expect("valid mention");
        assert!(insert("mention-2", "bogus", None, None, 5, 9, 0).is_err());
        assert!(insert("mention-3", "confirmed", None, Some("now"), 5, 9, 0).is_err());
        assert!(insert("mention-4", "candidate", None, Some("now"), 5, 9, 0).is_err());
        assert!(insert("mention-5", "candidate", None, None, 9, 9, 0).is_err());
        assert!(insert("mention-6", "candidate", None, None, 9, 13, 99).is_err());
        assert!(insert("mention-7", "candidate", None, None, 0, 4, 0).is_err());
    }

    #[test]
    fn migrates_and_verifies_a_fresh_database() {
        let dir = tempfile::tempdir().expect("temp dir");
        let database = Database::open(&dir.path().join("database.sqlite")).expect("open database");
        assert_eq!(database.quick_check().expect("quick check"), "ok");
        let table_count: i64 = database
            .with_reader(|connection| {
                connection
                    .query_row(
                        "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'documents';",
                        [],
                        |row| row.get(0),
                    )
                    .map_err(CoreError::from)
            })
            .expect("query table");
        assert_eq!(table_count, 1);
        let world_tables: i64 = database
            .with_reader(|connection| {
                connection
                    .query_row(
                        "SELECT COUNT(*) FROM sqlite_master
                         WHERE type = 'table' AND name IN ('world_profiles', 'world_profile_evidence');",
                        [],
                        |row| row.get(0),
                    )
                    .map_err(CoreError::from)
            })
            .expect("world tables");
        assert_eq!(world_tables, 2);
        let style_tables: i64 = database
            .with_reader(|connection| {
                connection
                    .query_row(
                        "SELECT COUNT(*) FROM sqlite_master
                         WHERE type = 'table' AND name = 'project_style_profiles';",
                        [],
                        |row| row.get(0),
                    )
                    .map_err(CoreError::from)
            })
            .expect("style table");
        assert_eq!(style_tables, 1);
        let mention_tables: i64 = database
            .with_reader(|connection| {
                connection
                    .query_row(
                        "SELECT COUNT(*) FROM sqlite_master
                         WHERE type = 'table' AND name IN ('entity_mentions', 'mention_candidates');",
                        [],
                        |row| row.get(0),
                    )
                    .map_err(CoreError::from)
            })
            .expect("mention tables");
        assert_eq!(mention_tables, 2);
        let proposal_tables: i64 = database
            .with_reader(|connection| {
                connection
                    .query_row(
                        "SELECT COUNT(*) FROM sqlite_master
                         WHERE type = 'table' AND name IN ('scene_proposals', 'event_proposals');",
                        [],
                        |row| row.get(0),
                    )
                    .map_err(CoreError::from)
            })
            .expect("proposal tables");
        assert_eq!(proposal_tables, 2);
        let continuity_tables: i64 = database
            .with_reader(|connection| {
                connection
                    .query_row(
                        "SELECT COUNT(*) FROM sqlite_master
                         WHERE type = 'table' AND name = 'continuity_findings';",
                        [],
                        |row| row.get(0),
                    )
                    .map_err(CoreError::from)
            })
            .expect("continuity tables");
        assert_eq!(continuity_tables, 1);
    }

    fn seed_version_fourteen(connection: &Connection) {
        seed_version_thirteen(connection);
        connection
            .execute_batch(include_str!(
                "../../migrations/0014_character_profiles_and_states.sql"
            ))
            .expect("apply v14");
        connection
            .pragma_update(None, "user_version", 14)
            .expect("set version");
    }

    #[test]
    fn upgrades_a_version_fourteen_database_and_adds_knowledge_and_reveal_tables() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v14.sqlite");
        {
            let connection = Connection::open(&path).expect("open v14");
            seed_version_fourteen(&connection);
        }

        backup_database(&path, &backup).expect("backup database");
        let database = Database::open(&path).expect("upgrade database");
        let (knowledge, evidence, reveals, indexes): (i64, i64, i64, i64) = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'character_knowledge'),
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'character_knowledge_evidence'),
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'reader_reveals'),
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'index'
                         AND name IN (
                           'idx_character_knowledge_project_character',
                           'idx_character_knowledge_project_claim',
                           'idx_character_knowledge_project_frame',
                           'idx_character_knowledge_project_event',
                           'idx_character_knowledge_evidence_evidence',
                           'idx_reader_reveals_project_claim',
                           'idx_reader_reveals_project_document'
                         ));",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                )?)
            })
            .expect("knowledge tables");
        assert_eq!((knowledge, evidence, reveals, indexes), (1, 1, 1, 7));
        assert_eq!(read_schema_version(&path).expect("original version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 14);
    }

    #[test]
    fn rejects_invalid_knowledge_and_reveal_rows() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let database = Database::open(&path).expect("open database");
        database
            .with_writer(|connection| {
                connection.execute_batch("PRAGMA foreign_keys = OFF;")?;
                let insert_knowledge = |id: &str,
                                        stance: &str,
                                        accuracy: &str,
                                        status: &str|
                 -> rusqlite::Result<usize> {
                    connection.execute(
                        "INSERT INTO character_knowledge
                            (id, project_id, character_entity_id, claim, normalized_claim,
                             stance, accuracy, frame_id, review_status, created_at, updated_at)
                         VALUES (?1, 'project-1', 'character-1', 'A claim', 'a claim',
                                 ?2, ?3, 'frame-1', ?4, 'now', 'now');",
                        params![id, stance, accuracy, status],
                    )
                };
                insert_knowledge("k-1", "knows", "accurate", "unreviewed")
                    .expect("valid knowledge");
                assert!(insert_knowledge("k-2", "bogus", "accurate", "unreviewed").is_err());
                assert!(insert_knowledge("k-3", "knows", "bogus", "unreviewed").is_err());
                assert!(insert_knowledge("k-4", "knows", "accurate", "bogus").is_err());
                connection.execute(
                    "INSERT INTO character_knowledge_evidence
                        (project_id, knowledge_id, evidence_id, created_at)
                     VALUES ('project-1', 'k-1', 'evidence-1', 'now');",
                    [],
                )?;
                assert!(
                    connection
                        .execute(
                            "INSERT INTO character_knowledge_evidence
                                (project_id, knowledge_id, evidence_id, created_at)
                             VALUES ('project-1', 'k-1', 'evidence-1', 'now');",
                            [],
                        )
                        .is_err()
                );
                let insert_reveal = |id: &str,
                                     block: i64,
                                     start: Option<i64>,
                                     end: Option<i64>|
                 -> rusqlite::Result<usize> {
                    connection.execute(
                        "INSERT INTO reader_reveals
                            (id, project_id, claim, normalized_claim, document_id, revision_id,
                             block_index, char_start, char_end, excerpt, excerpt_hash,
                             created_at, updated_at)
                         VALUES (?1, 'project-1', 'A claim', 'a claim', 'doc-1', 'rev-1',
                                 ?2, ?3, ?4, 'A claim', 'hash', 'now', 'now');",
                        params![id, block, start, end],
                    )
                };
                insert_reveal("r-1", 0, Some(0), Some(3)).expect("valid reveal");
                assert!(insert_reveal("r-2", -1, None, None).is_err());
                assert!(insert_reveal("r-3", 0, Some(5), Some(2)).is_err());
                Ok(())
            })
            .expect("constraint checks");
    }

    fn seed_version_fifteen(connection: &Connection) {
        seed_version_fourteen(connection);
        connection
            .execute_batch(include_str!(
                "../../migrations/0015_character_knowledge_and_reveals.sql"
            ))
            .expect("apply v15");
        connection
            .pragma_update(None, "user_version", 15)
            .expect("set version");
    }

    #[test]
    fn upgrades_a_version_fifteen_database_and_adds_world_transition_tables() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v15.sqlite");
        {
            let connection = Connection::open(&path).expect("open v15");
            seed_version_fifteen(&connection);
        }

        backup_database(&path, &backup).expect("backup database");
        let database = Database::open(&path).expect("upgrade database");
        let (transitions, evidence, indexes, fks): (i64, i64, i64, i64) = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'world_transitions'),
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'world_transition_evidence'),
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'index'
                         AND name IN (
                           'idx_world_transitions_project_entity',
                           'idx_world_transitions_project_event',
                           'idx_world_transitions_project_category',
                           'idx_world_transitions_project_frame',
                           'idx_world_transition_evidence_evidence'
                         )),
                        (SELECT COUNT(*) FROM pragma_foreign_key_list('world_transitions')
                         WHERE on_delete = 'RESTRICT');",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                )?)
            })
            .expect("upgrade checks");
        assert_eq!((transitions, evidence, indexes, fks), (1, 1, 5, 4));
        assert_eq!(read_schema_version(&path).expect("version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 15);
        let backup_has_table: i64 = Connection::open(&backup)
            .expect("open backup")
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table' AND name = 'world_transitions';",
                [],
                |row| row.get(0),
            )
            .expect("backup table check");
        assert_eq!(backup_has_table, 0);

        database
            .with_writer(|connection| {
                connection.execute_batch("PRAGMA foreign_keys = OFF;")?;
                let insert = |id: &str,
                              prior: &str,
                              new_state: &str,
                              timing: &str,
                              category: &str,
                              directness: &str,
                              basis: &str,
                              certainty: &str,
                              review: &str,
                              valid_to: Option<&str>|
                 -> rusqlite::Result<usize> {
                    connection.execute(
                        "INSERT INTO world_transitions
                            (id, project_id, affected_entity_id, event_id, frame_id, timeline_id,
                             prior_state, new_state, timing, consequence_category, directness,
                             basis, certainty, valid_from, valid_to, review_status,
                             created_at, updated_at)
                         VALUES (?1, 'project-1', 'entity-1', 'event-1', 'frame-1', 'timeline-1',
                                 ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'Early', ?9, ?10, 'now', 'now');",
                        params![
                            id, prior, new_state, timing, category, directness, basis, certainty,
                            valid_to, review
                        ],
                    )
                };
                insert(
                    "t-1",
                    "The harbour is open.",
                    "The harbour is closed.",
                    "immediate",
                    "economic",
                    "direct",
                    "explicit",
                    "certain",
                    "unreviewed",
                    None,
                )
                .expect("valid transition");
                for invalid in [
                    insert(
                        "t-2",
                        " ",
                        "New",
                        "immediate",
                        "economic",
                        "direct",
                        "explicit",
                        "certain",
                        "unreviewed",
                        None,
                    ),
                    insert(
                        "t-3",
                        "Old",
                        "New",
                        "later",
                        "economic",
                        "direct",
                        "explicit",
                        "certain",
                        "unreviewed",
                        None,
                    ),
                    insert(
                        "t-4",
                        "Old",
                        "New",
                        "immediate",
                        "magical",
                        "direct",
                        "explicit",
                        "certain",
                        "unreviewed",
                        None,
                    ),
                    insert(
                        "t-5",
                        "Old",
                        "New",
                        "immediate",
                        "economic",
                        "sideways",
                        "explicit",
                        "certain",
                        "unreviewed",
                        None,
                    ),
                    insert(
                        "t-6",
                        "Old",
                        "New",
                        "immediate",
                        "economic",
                        "direct",
                        "guessed",
                        "certain",
                        "unreviewed",
                        None,
                    ),
                    insert(
                        "t-7",
                        "Old",
                        "New",
                        "immediate",
                        "economic",
                        "direct",
                        "explicit",
                        "sure",
                        "unreviewed",
                        None,
                    ),
                    insert(
                        "t-8",
                        "Old",
                        "New",
                        "immediate",
                        "economic",
                        "direct",
                        "explicit",
                        "certain",
                        "maybe",
                        None,
                    ),
                    insert(
                        "t-9",
                        "Old",
                        "New",
                        "immediate",
                        "economic",
                        "direct",
                        "explicit",
                        "certain",
                        "unreviewed",
                        Some(&"x".repeat(201)),
                    ),
                ] {
                    assert!(invalid.is_err());
                }
                connection.execute(
                    "INSERT INTO world_transition_evidence
                        (project_id, transition_id, evidence_id, created_at)
                     VALUES ('project-1', 't-1', 'evidence-1', 'now');",
                    [],
                )?;
                assert!(
                    connection
                        .execute(
                            "INSERT INTO world_transition_evidence
                                (project_id, transition_id, evidence_id, created_at)
                             VALUES ('project-1', 't-1', 'evidence-1', 'now');",
                            [],
                        )
                        .is_err()
                );
                Ok(())
            })
            .expect("row constraint checks");
    }

    fn seed_version_sixteen(connection: &Connection) {
        seed_version_fifteen(connection);
        connection
            .execute_batch(include_str!("../../migrations/0016_world_transitions.sql"))
            .expect("apply v16");
        connection
            .pragma_update(None, "user_version", 16)
            .expect("set version");
    }

    fn seed_version_seventeen(connection: &Connection) {
        seed_version_sixteen(connection);
        connection
            .execute_batch(include_str!(
                "../../migrations/0017_world_rules_and_social_responses.sql"
            ))
            .expect("apply v17");
        connection
            .pragma_update(None, "user_version", 17)
            .expect("set version");
    }

    #[test]
    fn upgrades_a_version_seventeen_database_and_adds_meaning_tables() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v17.sqlite");
        {
            let connection = Connection::open(&path).expect("open v17");
            seed_version_seventeen(&connection);
        }
        backup_database(&path, &backup).expect("backup database");
        let database = Database::open(&path).expect("upgrade database");
        let (tables, indexes): (i64, i64) = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'
                         AND name IN (
                           'meaning_records', 'meaning_record_targets', 'meaning_record_evidence'
                         )),
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'index'
                         AND name IN (
                           'idx_meaning_records_project_archived',
                           'idx_meaning_records_project_kind',
                           'idx_meaning_record_targets_project_record',
                           'idx_meaning_record_targets_target',
                           'idx_meaning_record_evidence_evidence'
                         ));",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .expect("upgrade checks");
        assert_eq!((tables, indexes), (3, 5));
        assert_eq!(read_schema_version(&path).expect("version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 17);
        let backup_has_table: i64 = Connection::open(&backup)
            .expect("open backup")
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table' AND name = 'meaning_records';",
                [],
                |row| row.get(0),
            )
            .expect("backup table check");
        assert_eq!(backup_has_table, 0);

        database
            .with_writer(|connection| {
                connection.execute_batch("PRAGMA foreign_keys = OFF;")?;
                let insert_meaning = |id: &str,
                                      kind: &str,
                                      certainty: &str,
                                      status: &str|
                 -> rusqlite::Result<usize> {
                    connection.execute(
                        "INSERT INTO meaning_records
                            (id, project_id, kind, title, statement, labels, frame_id,
                             certainty, review_status, created_at, updated_at)
                         VALUES (?1, 'project-1', ?2, 'Homecoming', 'The story is about return.',
                                 '[]', 'frame-1', ?3, ?4, 'now', 'now');",
                        params![id, kind, certainty, status],
                    )
                };
                insert_meaning("m-1", "theme", "certain", "unreviewed").expect("valid meaning");
                insert_meaning("m-2", "emotional_beat", "disputed", "deferred")
                    .expect("valid beat");
                for invalid in [
                    insert_meaning("m-bad-1", "bogus", "certain", "unreviewed"),
                    insert_meaning("m-bad-2", "theme", "sure", "unreviewed"),
                    insert_meaning("m-bad-3", "theme", "certain", "bogus"),
                ] {
                    assert!(invalid.is_err());
                }
                connection.execute(
                    "INSERT INTO meaning_record_targets
                        (id, project_id, meaning_record_id, target_kind, target_id, created_at)
                     VALUES ('t-1', 'project-1', 'm-1', 'event', 'event-1', 'now');",
                    [],
                )?;
                assert!(
                    connection
                        .execute(
                            "INSERT INTO meaning_record_targets
                                (id, project_id, meaning_record_id, target_kind, target_id,
                                 created_at)
                             VALUES ('t-2', 'project-1', 'm-1', 'event', 'event-1', 'now');",
                            [],
                        )
                        .is_err()
                );
                connection.execute(
                    "INSERT INTO meaning_record_evidence
                        (project_id, meaning_record_id, evidence_id, created_at)
                     VALUES ('project-1', 'm-1', 'evidence-1', 'now');",
                    [],
                )?;
                assert!(
                    connection
                        .execute(
                            "INSERT INTO meaning_record_evidence
                                (project_id, meaning_record_id, evidence_id, created_at)
                             VALUES ('project-1', 'm-1', 'evidence-1', 'now');",
                            [],
                        )
                        .is_err()
                );
                Ok(())
            })
            .expect("meaning row constraint checks");
    }

    #[test]
    fn upgrades_a_version_sixteen_database_and_adds_world_rule_and_response_tables() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v16.sqlite");
        {
            let connection = Connection::open(&path).expect("open v16");
            seed_version_sixteen(&connection);
        }
        backup_database(&path, &backup).expect("backup database");
        let database = Database::open(&path).expect("upgrade database");
        let (tables, indexes): (i64, i64) = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'
                         AND name IN (
                           'world_rules', 'world_rule_exceptions',
                           'world_rule_interpretations', 'world_rule_evidence',
                           'social_responses', 'social_response_evidence'
                         )),
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'index'
                         AND name IN (
                           'idx_world_rules_project_archived',
                           'idx_world_rules_project_frame',
                           'idx_world_rules_project_scope_entity',
                           'idx_world_rule_exceptions_project_rule',
                           'idx_world_rule_interpretations_project_rule',
                           'idx_world_rule_evidence_evidence',
                           'idx_social_responses_project_event',
                           'idx_social_responses_project_responder',
                           'idx_social_responses_project_parent',
                           'idx_social_response_evidence_evidence'
                         ));",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .expect("upgrade checks");
        assert_eq!((tables, indexes), (6, 10));
        assert_eq!(read_schema_version(&path).expect("version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 16);
        let backup_has_rule_table: i64 = Connection::open(&backup)
            .expect("open backup")
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table' AND name = 'world_rules';",
                [],
                |row| row.get(0),
            )
            .expect("backup table check");
        assert_eq!(backup_has_rule_table, 0);

        database
            .with_writer(|connection| {
                connection.execute_batch("PRAGMA foreign_keys = OFF;")?;
                let insert_rule = |id: &str,
                                   scope: &str,
                                   scope_entity: Option<&str>,
                                   custom: Option<&str>,
                                   kind: &str,
                                   certainty: &str|
                 -> rusqlite::Result<usize> {
                    connection.execute(
                        "INSERT INTO world_rules
                            (id, project_id, title, statement, kind, scope,
                             scope_entity_id, scope_custom_text, frame_id,
                             certainty, created_at, updated_at)
                         VALUES (?1, 'project-1', 'A rule', 'A statement', ?2, ?3,
                                 ?4, ?5, 'frame-1', ?6, 'now', 'now');",
                        params![id, kind, scope, scope_entity, custom, certainty],
                    )
                };
                insert_rule("r-1", "global", None, None, "physical", "certain")
                    .expect("valid global rule");
                insert_rule("r-2", "entity", Some("entity-1"), None, "legal", "disputed")
                    .expect("valid entity rule");
                insert_rule(
                    "r-3",
                    "custom",
                    None,
                    Some("Only at sea"),
                    "other",
                    "likely",
                )
                .expect("valid custom rule");
                for invalid in [
                    insert_rule(
                        "r-bad-1",
                        "global",
                        Some("entity-1"),
                        None,
                        "physical",
                        "certain",
                    ),
                    insert_rule("r-bad-2", "entity", None, None, "physical", "certain"),
                    insert_rule("r-bad-3", "custom", None, None, "physical", "certain"),
                    insert_rule(
                        "r-bad-4",
                        "custom",
                        Some("entity-1"),
                        Some("At sea"),
                        "physical",
                        "certain",
                    ),
                    insert_rule("r-bad-5", "global", None, None, "bogus", "certain"),
                    insert_rule("r-bad-6", "global", None, None, "physical", "sure"),
                ] {
                    assert!(invalid.is_err());
                }
                let insert_response = |id: &str, stance: &str| -> rusqlite::Result<usize> {
                    connection.execute(
                        "INSERT INTO social_responses
                            (id, project_id, event_id, frame_id, responder_label, stance,
                             summary, certainty, created_at, updated_at)
                         VALUES (?1, 'project-1', 'event-1', 'frame-1', 'The guild', ?2,
                                 'They object.', 'likely', 'now', 'now');",
                        params![id, stance],
                    )
                };
                insert_response("s-1", "opposed").expect("valid response");
                assert!(insert_response("s-bad", "furious").is_err());
                connection.execute(
                    "INSERT INTO world_rule_evidence
                        (project_id, rule_id, evidence_id, created_at)
                     VALUES ('project-1', 'r-1', 'evidence-1', 'now');",
                    [],
                )?;
                assert!(
                    connection
                        .execute(
                            "INSERT INTO world_rule_evidence
                                (project_id, rule_id, evidence_id, created_at)
                             VALUES ('project-1', 'r-1', 'evidence-1', 'now');",
                            [],
                        )
                        .is_err()
                );
                Ok(())
            })
            .expect("row constraint checks");
    }

    fn seed_version_eighteen(connection: &Connection) {
        seed_version_seventeen(connection);
        connection
            .execute_batch(include_str!("../../migrations/0018_meaning_and_canon.sql"))
            .expect("apply v18");
        connection
            .execute(
                "INSERT INTO meaning_records
                    (id, project_id, kind, title, statement, labels, frame_id,
                     certainty, review_status, created_at, updated_at)
                 VALUES ('m-1', 'project-1', 'theme', 'Homecoming',
                         'Return changes what home means.', '[]', 'frame-1', 'likely',
                         'unreviewed', 'now', 'now');",
                [],
            )
            .expect("seed v18 meaning");
        connection
            .pragma_update(None, "user_version", 18)
            .expect("set version");
    }

    #[test]
    fn upgrades_a_version_eighteen_database_and_adds_visual_asset_tables() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v18.sqlite");
        {
            let connection = Connection::open(&path).expect("open v18");
            seed_version_eighteen(&connection);
        }
        backup_database(&path, &backup).expect("backup database");
        let database = Database::open(&path).expect("upgrade database");
        let (tables, indexes, meanings): (i64, i64, i64) = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'
                         AND name IN ('visual_assets', 'visual_asset_entities')),
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'index'
                         AND name IN (
                           'idx_visual_assets_project_lifecycle',
                           'idx_visual_assets_project_type',
                           'idx_visual_assets_project_title',
                           'idx_visual_asset_entities_project_entity'
                         )),
                        (SELECT COUNT(*) FROM meaning_records WHERE id = 'm-1');",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )?)
            })
            .expect("upgrade checks");
        assert_eq!((tables, indexes, meanings), (2, 4, 1));
        assert_eq!(read_schema_version(&path).expect("version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 18);
        let backup_has_table: i64 = Connection::open(&backup)
            .expect("open backup")
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table' AND name = 'visual_assets';",
                [],
                |row| row.get(0),
            )
            .expect("backup table check");
        assert_eq!(backup_has_table, 0);
    }

    #[test]
    fn upgrades_a_version_nineteen_database_and_adds_visual_board_tables() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v19.sqlite");
        {
            let connection = Connection::open(&path).expect("open v19");
            seed_version_eighteen(&connection);
            connection
                .execute_batch(include_str!("../../migrations/0019_visual_assets.sql"))
                .expect("apply v19");
            connection
                .execute(
                    "INSERT INTO visual_assets
                        (id, project_id, title, asset_type, origin, lifecycle_status,
                         publication_status, file_path, original_file_name, content_hash,
                         mime_type, byte_size, created_at, updated_at)
                     VALUES ('asset-1', 'project-1', 'Harbour plate', 'location', 'imported',
                             'approved', 'unreviewed', 'assets/images/asset-1/asset-1.png',
                             'harbour.png', ?1, 'image/png', 1024, 'now', 'now');",
                    params!["a".repeat(64)],
                )
                .expect("seed v19 asset");
            connection
                .pragma_update(None, "user_version", 19)
                .expect("set version");
        }
        backup_database(&path, &backup).expect("backup database");
        let database = Database::open(&path).expect("upgrade database");
        let (tables, indexes, assets): (i64, i64, i64) = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'
                         AND name IN ('visual_boards', 'visual_board_items')),
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'index'
                         AND name IN (
                           'idx_visual_boards_project_title',
                           'idx_visual_board_items_board_order',
                           'idx_visual_board_items_target'
                         )),
                        (SELECT COUNT(*) FROM visual_assets WHERE id = 'asset-1');",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )?)
            })
            .expect("upgrade checks");
        assert_eq!((tables, indexes, assets), (2, 3, 1));
        assert_eq!(read_schema_version(&path).expect("version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 19);
        let backup_has_table: i64 = Connection::open(&backup)
            .expect("open backup")
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table' AND name = 'visual_boards';",
                [],
                |row| row.get(0),
            )
            .expect("backup table check");
        assert_eq!(backup_has_table, 0);
    }

    #[test]
    fn enforces_visual_asset_constraints_and_entity_links() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v18");
            seed_version_eighteen(&connection);
        }
        let database = Database::open(&path).expect("upgrade database");
        database
            .with_writer(|connection| {
                let insert_asset = |id: &str,
                                    asset_type: &str,
                                    origin: &str,
                                    lifecycle: &str,
                                    publication: &str,
                                    mime: &str,
                                    size: i64,
                                    hash: &str,
                                    file_path: &str|
                 -> rusqlite::Result<usize> {
                    connection.execute(
                        "INSERT INTO visual_assets
                            (id, project_id, title, asset_type, origin, lifecycle_status,
                             publication_status, file_path, original_file_name, content_hash,
                             mime_type, byte_size, created_at, updated_at)
                         VALUES (?1, 'project-1', 'Harbour plate', ?2, ?3, ?4, ?5, ?6,
                                 'harbour.png', ?7, ?8, ?9, 'now', 'now');",
                        params![
                            id,
                            asset_type,
                            origin,
                            lifecycle,
                            publication,
                            file_path,
                            hash,
                            mime,
                            size
                        ],
                    )
                };
                insert_asset(
                    "asset-1",
                    "location",
                    "imported",
                    "reference",
                    "unreviewed",
                    "image/png",
                    1024,
                    &"a".repeat(64),
                    "assets/images/asset-1/asset-1.png",
                )
                .expect("valid visual asset");
                assert!(
                    insert_asset(
                        "asset-bad-type",
                        "bogus",
                        "imported",
                        "reference",
                        "unreviewed",
                        "image/png",
                        1024,
                        &"b".repeat(64),
                        "assets/images/bad-type.png",
                    )
                    .is_err()
                );
                assert!(
                    insert_asset(
                        "asset-bad-origin",
                        "location",
                        "scraped",
                        "reference",
                        "unreviewed",
                        "image/png",
                        1024,
                        &"b".repeat(64),
                        "assets/images/bad-origin.png",
                    )
                    .is_err()
                );
                assert!(
                    insert_asset(
                        "asset-bad-lifecycle",
                        "location",
                        "imported",
                        "canon",
                        "unreviewed",
                        "image/png",
                        1024,
                        &"b".repeat(64),
                        "assets/images/bad-lifecycle.png",
                    )
                    .is_err()
                );
                assert!(
                    insert_asset(
                        "asset-bad-publication",
                        "location",
                        "imported",
                        "reference",
                        "cleared",
                        "image/png",
                        1024,
                        &"b".repeat(64),
                        "assets/images/bad-publication.png",
                    )
                    .is_err()
                );
                assert!(
                    insert_asset(
                        "asset-bad-mime",
                        "location",
                        "imported",
                        "reference",
                        "unreviewed",
                        "image/svg+xml",
                        1024,
                        &"b".repeat(64),
                        "assets/images/bad-mime.png",
                    )
                    .is_err()
                );
                assert!(
                    insert_asset(
                        "asset-too-big",
                        "location",
                        "imported",
                        "reference",
                        "unreviewed",
                        "image/png",
                        12_582_913,
                        &"b".repeat(64),
                        "assets/images/too-big.png",
                    )
                    .is_err()
                );
                assert!(
                    insert_asset(
                        "asset-bad-hash",
                        "location",
                        "imported",
                        "reference",
                        "unreviewed",
                        "image/png",
                        1024,
                        "short",
                        "assets/images/bad-hash.png",
                    )
                    .is_err()
                );
                assert!(
                    insert_asset(
                        "asset-duplicate-path",
                        "location",
                        "imported",
                        "reference",
                        "unreviewed",
                        "image/png",
                        1024,
                        &"b".repeat(64),
                        "assets/images/asset-1/asset-1.png",
                    )
                    .is_err()
                );
                connection.execute(
                    "INSERT INTO visual_asset_entities
                        (project_id, asset_id, entity_id, created_at)
                     VALUES ('project-1', 'asset-1', 'entity-1', 'now');",
                    [],
                )?;
                assert!(
                    connection
                        .execute(
                            "INSERT INTO visual_asset_entities
                                (project_id, asset_id, entity_id, created_at)
                             VALUES ('project-1', 'asset-1', 'entity-1', 'now');",
                            [],
                        )
                        .is_err()
                );
                assert!(
                    connection
                        .execute("DELETE FROM entities WHERE id = 'entity-1';", [],)
                        .is_err()
                );
                connection.execute("DELETE FROM visual_assets WHERE id = 'asset-1';", [])?;
                let remaining: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM visual_asset_entities WHERE asset_id = 'asset-1';",
                    [],
                    |row| row.get(0),
                )?;
                assert_eq!(remaining, 0);
                Ok(())
            })
            .expect("visual asset constraint checks");
    }

    fn seed_version_twenty(connection: &Connection) {
        seed_version_eighteen(connection);
        connection
            .execute_batch(include_str!("../../migrations/0019_visual_assets.sql"))
            .expect("apply v19");
        connection
            .execute_batch(include_str!("../../migrations/0020_visual_boards.sql"))
            .expect("apply v20");
        connection
            .pragma_update(None, "user_version", 20)
            .expect("set version");
    }

    #[test]
    fn upgrades_a_version_twenty_database_and_adds_location_map_placements() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v20.sqlite");
        {
            let connection = Connection::open(&path).expect("open v20");
            seed_version_twenty(&connection);
        }
        backup_database(&path, &backup).expect("backup database");
        let database = Database::open(&path).expect("upgrade database");
        let (tables, indexes, meanings): (i64, i64, i64) = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'
                         AND name = 'location_map_placements'),
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'index'
                         AND name = 'idx_location_map_placements_project_region'),
                        (SELECT COUNT(*) FROM meaning_records WHERE id = 'm-1');",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )?)
            })
            .expect("upgrade checks");
        assert_eq!((tables, indexes, meanings), (1, 1, 1));
        assert_eq!(read_schema_version(&path).expect("version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 20);
        let backup_has_table: i64 = Connection::open(&backup)
            .expect("open backup")
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table' AND name = 'location_map_placements';",
                [],
                |row| row.get(0),
            )
            .expect("backup table check");
        assert_eq!(backup_has_table, 0);
    }

    fn seed_version_twenty_one(connection: &Connection) {
        seed_version_twenty(connection);
        connection
            .execute_batch("PRAGMA foreign_keys=OFF;")
            .expect("foreign keys off");
        connection
            .execute_batch(include_str!(
                "../../migrations/0021_location_map_placements.sql"
            ))
            .expect("apply v21");
        connection
            .pragma_update(None, "user_version", 21)
            .expect("set version 21");
    }

    #[test]
    fn upgrades_a_version_twenty_one_database_and_adds_editorial_signals() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v21.sqlite");
        {
            let connection = Connection::open(&path).expect("open v21");
            seed_version_twenty_one(&connection);
        }
        backup_database(&path, &backup).expect("backup database");
        let database = Database::open(&path).expect("upgrade database");
        let (tables, indexes, invalid_rule, invalid_status): (i64, i64, bool, bool) = database
            .with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'
                         AND name = 'editorial_signals'),
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'index'
                         AND name LIKE 'idx_editorial_signals_%'),
                        (SELECT COUNT(*) FROM meaning_records WHERE id = 'm-1');",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )?)
                .map(|(tables, indexes, _meanings): (i64, i64, i64)| {
                    let invalid_rule = connection
                        .execute(
                            "INSERT INTO editorial_signals
                                (id, project_id, document_id, revision_id, block_id, block_index,
                                 char_start, char_end, rule, detail, excerpt, status, created_at, updated_at)
                             VALUES ('bad', 'project-1', 'doc-1', 'rev-1', 'block-0', 0, 0, 1,
                                     'unknown_rule', 'detail', 'excerpt', 'open', 'now', 'now');",
                            [],
                        )
                        .is_err();
                    let invalid_status = connection
                        .execute(
                            "INSERT INTO editorial_signals
                                (id, project_id, document_id, revision_id, block_id, block_index,
                                 char_start, char_end, rule, detail, excerpt, status, created_at, updated_at)
                             VALUES ('bad2', 'project-1', 'doc-1', 'rev-1', 'block-0', 0, 0, 1,
                                     'long_paragraph', 'detail', 'excerpt', 'pending', 'now', 'now');",
                            [],
                        )
                        .is_err();
                    (tables, indexes, invalid_rule, invalid_status)
                })
            })
            .expect("upgrade checks");
        // Two indexes are created by the migration; the third tuple value is the meanings count.
        assert_eq!((tables, indexes), (1, 2));
        assert!(invalid_rule);
        assert!(invalid_status);
        assert_eq!(read_schema_version(&path).expect("version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 21);
        let backup_has_table: i64 = Connection::open(&backup)
            .expect("open backup")
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table' AND name = 'editorial_signals';",
                [],
                |row| row.get(0),
            )
            .expect("backup table check");
        assert_eq!(backup_has_table, 0);
    }

    fn seed_version_twenty_two(connection: &Connection) {
        seed_version_twenty_one(connection);
        connection
            .execute_batch("PRAGMA foreign_keys=OFF;")
            .expect("foreign keys off");
        connection
            .execute_batch(include_str!("../../migrations/0022_editorial_signals.sql"))
            .expect("apply v22");
        connection
            .pragma_update(None, "user_version", 22)
            .expect("set version 22");
    }

    #[test]
    fn upgrades_a_version_twenty_two_database_and_adds_local_assistant_tables() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let backup = dir.path().join("backups/pre-migration-v22.sqlite");
        {
            let connection = Connection::open(&path).expect("open v22");
            seed_version_twenty_two(&connection);
        }
        backup_database(&path, &backup).expect("backup database");
        let database = Database::open(&path).expect("upgrade database");
        database
            .with_writer(|connection| {
                connection.execute_batch(
                    "PRAGMA foreign_keys=ON;",
                )?;
                let (tables, indexes, existing_meanings): (i64, i64, i64) = connection.query_row(
                    "SELECT
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'
                         AND name IN ('project_assistant_settings', 'intelligence_runs',
                                      'intelligence_suggestions')),
                        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'index'
                         AND name LIKE 'idx_intelligence_%'),
                        (SELECT COUNT(*) FROM meaning_records WHERE id = 'm-1');",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )?;
                assert_eq!((tables, indexes, existing_meanings), (3, 3, 1));
                connection.execute(
                    "INSERT INTO intelligence_runs
                        (id, project_id, template_id, template_version, status, scope_digest,
                         model, endpoint_origin, context_tokens, max_output_tokens, timeout_seconds,
                         created_at)
                     VALUES ('run-1', 'project-1', 'summarize_scope', 1, 'running', 'digest-1',
                             'qwen2.5:7b', 'http://127.0.0.1:11434', 1200, 600, 30, 'now');",
                    [],
                )?;
                assert!(
                    connection
                        .execute(
                            "INSERT INTO intelligence_runs
                                (id, project_id, template_id, template_version, status, scope_digest,
                                 model, endpoint_origin, context_tokens, max_output_tokens, timeout_seconds,
                                 created_at)
                             VALUES ('bad-run', 'project-1', 'unknown_template', 1, 'running', 'd',
                                     'm', 'http://127.0.0.1:11434', 1, 600, 30, 'now');",
                            [],
                        )
                        .is_err()
                );
                assert!(
                    connection
                        .execute(
                            "INSERT INTO intelligence_runs
                                (id, project_id, template_id, template_version, status, scope_digest,
                                 model, endpoint_origin, context_tokens, max_output_tokens, timeout_seconds,
                                 created_at)
                             VALUES ('bad-status', 'project-1', 'summarize_scope', 1, 'queued', 'd',
                                     'm', 'http://127.0.0.1:11434', 1, 600, 30, 'now');",
                            [],
                        )
                        .is_err()
                );
                assert!(
                    connection
                        .execute(
                            "INSERT INTO intelligence_runs
                                (id, project_id, template_id, template_version, status, scope_digest,
                                 model, endpoint_origin, context_tokens, max_output_tokens, timeout_seconds,
                                 created_at)
                             VALUES ('bad-origin', 'project-1', 'summarize_scope', 1, 'running', 'd',
                                     'm', 'https://example.com', 1, 600, 30, 'now');",
                            [],
                        )
                        .is_err()
                );
                connection.execute(
                    "INSERT INTO intelligence_suggestions
                        (id, project_id, run_id, template_id, content, status, created_at)
                     VALUES ('sug-1', 'project-1', 'run-1', 'summarize_scope', 'Draft', 'ready', 'now');",
                    [],
                )?;
                assert!(
                    connection
                        .execute(
                            "INSERT INTO intelligence_suggestions
                                (id, project_id, run_id, template_id, content, status, created_at)
                             VALUES ('wrong-owner', 'other-project', 'run-1', 'summarize_scope', 'Draft', 'ready', 'now');",
                            [],
                        )
                        .is_err()
                );
                assert!(
                    connection
                        .execute(
                            "INSERT INTO project_assistant_settings
                                (project_id, allow_local_assistant, updated_at)
                             VALUES ('project-1', 2, 'now');",
                            [],
                        )
                        .is_err()
                );
                connection.execute("DELETE FROM intelligence_runs WHERE id = 'run-1';", [])?;
                let suggestions: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM intelligence_suggestions WHERE run_id = 'run-1';",
                    [],
                    |row| row.get(0),
                )?;
                assert_eq!(suggestions, 0);
                Ok(())
            })
            .expect("v23 checks");
        assert_eq!(read_schema_version(&path).expect("version"), 29);
        assert_eq!(read_schema_version(&backup).expect("backup version"), 22);
        let backup_has_table: i64 = Connection::open(&backup)
            .expect("open backup")
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table' AND name = 'intelligence_runs';",
                [],
                |row| row.get(0),
            )
            .expect("backup table check");
        assert_eq!(backup_has_table, 0);
    }

    fn seed_version_twenty_four(connection: &Connection) {
        seed_version_twenty_two(connection);
        connection
            .execute_batch("PRAGMA foreign_keys=OFF;")
            .expect("foreign keys off");
        connection
            .execute_batch(include_str!("../../migrations/0023_local_assistant.sql"))
            .expect("apply v23");
        connection
            .execute_batch(include_str!("../../migrations/0024_advisory_notes.sql"))
            .expect("apply v24");
        connection
            .pragma_update(None, "user_version", 24)
            .expect("set version 24");
    }

    fn seed_version_twenty_five(connection: &Connection) {
        seed_version_twenty_four(connection);
        connection
            .execute_batch(include_str!("../../migrations/0025_prose_style_checks.sql"))
            .expect("apply v25");
        connection
            .pragma_update(None, "user_version", 25)
            .expect("set version 25");
    }

    #[test]
    fn upgrades_schema_twenty_four_through_twenty_six_and_preserves_prose_data() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v24");
            seed_version_twenty_four(&connection);
            connection
                .execute_batch(
                    "INSERT INTO editorial_signals
                        (id, project_id, document_id, revision_id, block_id, block_index,
                         char_start, char_end, rule, detail, excerpt, status, created_at, updated_at)
                     VALUES ('sig-1', 'project-1', 'doc-1', 'rev-1', 'block-0', 0, 0, 4,
                             'filler_phrase', 'detail', 'very', 'open', 'now', 'now');
                     INSERT INTO intelligence_runs
                        (id, project_id, template_id, template_version, status, scope_digest,
                         model, endpoint_origin, context_tokens, max_output_tokens, timeout_seconds,
                         created_at)
                     VALUES ('run-1', 'project-1', 'summarize_scope', 2, 'completed', 'digest',
                             'qwen2.5:7b', 'http://127.0.0.1:11434', 100, 600, 30, 'now');
                     INSERT INTO intelligence_suggestions
                        (id, project_id, run_id, template_id, content, status, created_at)
                     VALUES ('sug-1', 'project-1', 'run-1', 'summarize_scope', 'Draft', 'ready', 'now');
                     INSERT INTO advisory_notes
                        (id, project_id, run_id, suggestion_id, template_id, template_version,
                         title, observation, suggestion, status, created_at, updated_at)
                     VALUES ('note-1', 'project-1', 'run-1', 'sug-1', 'summarize_scope', 2,
                             'Title', 'Observation', '', 'open', 'now', 'now');
                     INSERT INTO advisory_note_anchors
                        (id, project_id, note_id, ordinal, kind, document_id, document_title,
                         revision_id, revision_number, block_index, char_start, char_end,
                         excerpt, excerpt_hash)
                     VALUES ('anchor-1', 'project-1', 'note-1', 0, 'manuscript', 'doc-1', 'One',
                             'rev-1', 1, 0, 0, 4, 'Hall', 'hash');",
                )
                .expect("seed v24 prose rows");
        }
        let database = Database::open(&path).expect("upgrade database");
        database
            .with_writer(|connection| {
                let foreign_keys: i64 =
                    connection.query_row("PRAGMA foreign_keys;", [], |row| row.get(0))?;
                assert_eq!(foreign_keys, 1);
                let (signals, runs, suggestions, notes, anchors): (i64, i64, i64, i64, i64) =
                    connection.query_row(
                        "SELECT
                            (SELECT COUNT(*) FROM editorial_signals WHERE id = 'sig-1'),
                            (SELECT COUNT(*) FROM intelligence_runs WHERE id = 'run-1'),
                            (SELECT COUNT(*) FROM intelligence_suggestions WHERE id = 'sug-1'),
                            (SELECT COUNT(*) FROM advisory_notes WHERE id = 'note-1'),
                            (SELECT COUNT(*) FROM advisory_note_anchors WHERE id = 'anchor-1');",
                        [],
                        |row| {
                            Ok((
                                row.get(0)?,
                                row.get(1)?,
                                row.get(2)?,
                                row.get(3)?,
                                row.get(4)?,
                            ))
                        },
                    )?;
                assert_eq!((signals, runs, suggestions, notes, anchors), (1, 1, 1, 1, 1));
                connection.execute(
                    "INSERT INTO editorial_signals
                        (id, project_id, document_id, revision_id, block_id, block_index,
                         char_start, char_end, rule, detail, excerpt, status, created_at, updated_at)
                     VALUES ('sig-2', 'project-1', 'doc-1', 'rev-1', 'block-0', 0, 0, 4,
                             'cliche_phrase', 'detail', 'very', 'open', 'now', 'now');",
                    [],
                )?;
                connection.execute(
                    "INSERT INTO intelligence_runs
                        (id, project_id, template_id, template_version, status, scope_digest,
                         model, endpoint_origin, context_tokens, max_output_tokens, timeout_seconds,
                         created_at)
                     VALUES ('run-2', 'project-1', 'check_prose_style', 3, 'completed', 'digest',
                             'qwen2.5:7b', 'http://127.0.0.1:11434', 100, 600, 30, 'now');",
                    [],
                )?;
                connection.execute(
                    "INSERT INTO intelligence_suggestions
                        (id, project_id, run_id, template_id, content, status, created_at)
                     VALUES ('sug-2', 'project-1', 'run-2', 'check_prose_style', 'Draft', 'ready', 'now');",
                    [],
                )?;
                connection.execute(
                    "INSERT INTO advisory_notes
                        (id, project_id, run_id, suggestion_id, template_id, template_version,
                         title, observation, suggestion, status, created_at, updated_at)
                     VALUES ('note-2', 'project-1', 'run-2', 'sug-2', 'check_prose_style', 3,
                             'Title', 'Observation', '', 'open', 'now', 'now');",
                    [],
                )?;
                Ok(())
            })
            .expect("schema 26 checks");
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }

    #[test]
    fn upgrades_schema_twenty_five_and_preserves_creative_fields() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v25");
            seed_version_twenty_five(&connection);
            connection
                .execute_batch(
                    "INSERT INTO intelligence_runs
                        (id, project_id, template_id, template_version, status, scope_digest,
                         model, endpoint_origin, context_tokens, max_output_tokens, timeout_seconds,
                         created_at)
                     VALUES ('run-1', 'project-1', 'check_prose_style', 3, 'completed', 'digest',
                             'qwen2.5:7b', 'http://127.0.0.1:11434', 100, 600, 30, 'now');
                     INSERT INTO intelligence_suggestions
                        (id, project_id, run_id, template_id, content, status, created_at)
                     VALUES ('sug-1', 'project-1', 'run-1', 'check_prose_style', 'Draft', 'ready', 'now');
                     INSERT INTO advisory_notes
                        (id, project_id, run_id, suggestion_id, template_id, template_version,
                         title, observation, suggestion, status, created_at, updated_at)
                     VALUES ('note-1', 'project-1', 'run-1', 'sug-1', 'check_prose_style', 3,
                             'Old', 'Old observation', '', 'open', 'now', 'now');",
                )
                .expect("seed v25 rows");
        }
        let backup = dir.path().join("backups/pre-migration-v25.sqlite");
        backup_database(&path, &backup).expect("backup database");
        assert_eq!(read_schema_version(&backup).expect("backup version"), 25);
        let backup_notes: i64 = Connection::open(&backup)
            .expect("open backup")
            .query_row(
                "SELECT COUNT(*) FROM advisory_notes WHERE id = 'note-1';",
                [],
                |row| row.get(0),
            )
            .expect("backup notes");
        assert_eq!(backup_notes, 1);
        let database = Database::open(&path).expect("upgrade database");
        database
            .with_writer(|connection| {
                let foreign_keys: i64 =
                    connection.query_row("PRAGMA foreign_keys;", [], |row| row.get(0))?;
                assert_eq!(foreign_keys, 1);
                let old: (String, String, Option<String>, Option<String>, Option<String>) =
                    connection.query_row(
                        "SELECT title, observation, dimension, alternatives, uncertainty
                         FROM advisory_notes WHERE id = 'note-1';",
                        [],
                        |row| {
                            Ok((
                                row.get(0)?,
                                row.get(1)?,
                                row.get(2)?,
                                row.get(3)?,
                                row.get(4)?,
                            ))
                        },
                    )?;
                assert_eq!(
                    old,
                    (
                        "Old".to_string(),
                        "Old observation".to_string(),
                        None,
                        None,
                        None
                    )
                );
                let indexes: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM sqlite_master WHERE type = 'index'
                     AND name IN ('idx_intelligence_runs_project_created',
                                  'idx_intelligence_suggestions_run',
                                  'idx_intelligence_suggestions_project_created',
                                  'idx_advisory_notes_project_created',
                                  'idx_advisory_notes_suggestion',
                                  'idx_advisory_notes_project_status');",
                    [],
                    |row| row.get(0),
                )?;
                assert_eq!(indexes, 6);
                connection.execute(
                    "INSERT INTO intelligence_runs
                        (id, project_id, template_id, template_version, status, scope_digest,
                         model, endpoint_origin, context_tokens, max_output_tokens, timeout_seconds,
                         created_at)
                     VALUES ('run-2', 'project-1', 'explore_creative_angles', 4, 'completed', 'digest',
                             'qwen2.5:7b', 'http://127.0.0.1:11434', 100, 600, 30, 'now');",
                    [],
                )?;
                connection.execute(
                    "INSERT INTO intelligence_suggestions
                        (id, project_id, run_id, template_id, content, status, created_at)
                     VALUES ('sug-2', 'project-1', 'run-2', 'explore_creative_angles', 'Draft', 'ready', 'now');",
                    [],
                )?;
                connection.execute(
                    "INSERT INTO advisory_notes
                        (id, project_id, run_id, suggestion_id, template_id, template_version,
                         title, observation, suggestion, dimension, alternatives, uncertainty,
                         status, created_at, updated_at)
                     VALUES ('note-2', 'project-1', 'run-2', 'sug-2', 'suggest_story_directions', 4,
                             'Creative', 'Observation', 'Suggestion', 'Dimension',
                             'Alternatives', 'Uncertainty', 'open', 'now', 'now');",
                    [],
                )?;
                assert!(
                    connection
                        .execute(
                            "INSERT INTO advisory_notes
                                (id, project_id, run_id, suggestion_id, template_id, template_version,
                                 title, observation, suggestion, dimension, status, created_at, updated_at)
                             VALUES ('note-3', 'project-1', 'run-2', 'sug-2', 'explore_creative_angles', 4,
                                     'Too long', 'Observation', '', '123456789012345678901234567890123456789012345678901234567890123456789012345678901',
                                     'open', 'now', 'now');",
                            [],
                        )
                        .is_err()
                );
                assert!(
                    connection
                        .execute(
                            "INSERT INTO intelligence_runs
                                (id, project_id, template_id, template_version, status, scope_digest,
                                 model, endpoint_origin, context_tokens, max_output_tokens, timeout_seconds,
                                 created_at)
                             VALUES ('run-3', 'project-1', 'not_a_template', 4, 'completed', 'digest',
                                     'qwen2.5:7b', 'http://127.0.0.1:11434', 100, 600, 30, 'now');",
                            [],
                        )
                        .is_err()
                );
                Ok(())
            })
            .expect("schema 26 checks");
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }

    #[test]
    fn fresh_database_creates_schema_twenty_six() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        let database = Database::open(&path).expect("open fresh");
        database
            .with_reader(|connection| {
                let tables: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'
                     AND name IN ('project_assistant_settings', 'intelligence_runs',
                                  'intelligence_suggestions', 'advisory_notes',
                                  'advisory_note_anchors');",
                    [],
                    |row| row.get(0),
                )?;
                assert_eq!(tables, 5);
                Ok(())
            })
            .expect("schema 26 checks");
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }

    #[test]
    fn upgrades_schema_twenty_six_and_creates_research_tables() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v26");
            seed_version_twenty_five(&connection);
            connection
                .execute_batch(include_str!("../../migrations/0026_creative_analysis.sql"))
                .expect("apply v26");
            connection
                .pragma_update(None, "user_version", 26)
                .expect("set version");
        }
        let backup = dir.path().join("backups/pre-migration-v26.sqlite");
        backup_database(&path, &backup).expect("backup database");
        assert_eq!(read_schema_version(&backup).expect("backup version"), 26);
        let database = Database::open(&path).expect("upgrade database");
        database
            .with_writer(|connection| {
                let foreign_keys: i64 =
                    connection.query_row("PRAGMA foreign_keys;", [], |row| row.get(0))?;
                assert_eq!(foreign_keys, 1);
                let tables: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'
                     AND name IN ('research_sources', 'research_notes',
                                  'research_note_sources', 'research_note_links');",
                    [],
                    |row| row.get(0),
                )?;
                assert_eq!(tables, 4);
                let indexes: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM sqlite_master WHERE type = 'index'
                     AND name IN ('idx_research_sources_project_archived',
                                  'idx_research_sources_project_type',
                                  'idx_research_notes_project_archived',
                                  'idx_research_notes_project_updated',
                                  'idx_research_note_sources_project_source',
                                  'idx_research_note_links_project_target');",
                    [],
                    |row| row.get(0),
                )?;
                assert_eq!(indexes, 6);
                connection.execute(
                    "INSERT INTO research_sources
                        (id, project_id, title, source_type, author, publisher, url,
                         published_label, accessed_label, locator, summary, certainty,
                         quality_note, created_at, updated_at)
                     VALUES ('source-1', 'project-1', 'Archive notes', 'archive', '', '', '',
                             '', '', '', '', 'likely', '', 'now', 'now');",
                    [],
                )?;
                connection.execute(
                    "INSERT INTO research_notes
                        (id, project_id, title, question, finding, intended_use, certainty,
                         uncertainty, created_at, updated_at)
                     VALUES ('note-1', 'project-1', 'Harbour light', '', 'Finding', '', 'possible',
                             '', 'now', 'now');",
                    [],
                )?;
                connection.execute(
                    "INSERT INTO research_note_sources
                        (project_id, note_id, source_id, locator, excerpt, created_at)
                     VALUES ('project-1', 'note-1', 'source-1', '', '', 'now');",
                    [],
                )?;
                assert!(
                    connection
                        .execute(
                            "INSERT INTO research_sources
                                (id, project_id, title, source_type, created_at, updated_at)
                             VALUES ('source-2', 'project-1', 'Bad', 'podcast', 'now', 'now');",
                            [],
                        )
                        .is_err()
                );
                Ok(())
            })
            .expect("schema 27 checks");
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }

    #[test]
    fn enforces_location_map_placement_constraints_and_restrict_delete() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v20");
            seed_version_twenty(&connection);
        }
        let database = Database::open(&path).expect("upgrade database");
        database
            .with_writer(|connection| {
                connection.execute(
                    "INSERT INTO entities
                        (id, project_id, kind, name, description, status, created_at, updated_at)
                     VALUES ('loc-1', 'project-1', 'location', 'Harbour', '', 'active', 'now', 'now');",
                    [],
                )?;
                connection.execute(
                    "INSERT INTO location_map_placements
                        (project_id, entity_id, region_label, created_at, updated_at)
                     VALUES ('project-1', 'loc-1', 'North Coast', 'now', 'now');",
                    [],
                )?;
                assert!(
                    connection
                        .execute(
                            "INSERT INTO location_map_placements
                                (project_id, entity_id, region_label, created_at, updated_at)
                             VALUES ('project-1', 'loc-1', 'South Coast', 'now', 'now');",
                            [],
                        )
                        .is_err()
                );
                assert!(
                    connection
                        .execute(
                            "INSERT INTO location_map_placements
                                (project_id, entity_id, region_label, created_at, updated_at)
                             VALUES ('project-1', 'entity-1', '   ', 'now', 'now');",
                            [],
                        )
                        .is_err()
                );
                assert!(
                    connection
                        .execute(
                            "INSERT INTO location_map_placements
                                (project_id, entity_id, region_label, created_at, updated_at)
                             VALUES ('project-1', 'entity-1', ?1, 'now', 'now');",
                            params!["x".repeat(81)],
                        )
                        .is_err()
                );
                assert!(
                    connection
                        .execute("DELETE FROM entities WHERE id = 'loc-1';", [])
                        .is_err()
                );
                connection.execute(
                    "DELETE FROM location_map_placements WHERE entity_id = 'loc-1';",
                    [],
                )?;
                connection.execute("DELETE FROM entities WHERE id = 'loc-1';", [])?;
                Ok(())
            })
            .expect("placement constraint checks");
    }

    fn seed_version_twenty_eight(connection: &Connection) {
        seed_version_twenty_seven(connection);
        connection
            .execute_batch(include_str!("../../migrations/0028_publication_studio.sql"))
            .expect("apply v28");
        connection
            .pragma_update(None, "user_version", 28)
            .expect("set version");
    }

    fn seed_version_twenty_seven(connection: &Connection) {
        seed_version_twenty_five(connection);
        connection
            .execute_batch(include_str!("../../migrations/0026_creative_analysis.sql"))
            .expect("apply v26");
        connection
            .execute_batch(include_str!("../../migrations/0027_research_workspace.sql"))
            .expect("apply v27");
        connection
            .pragma_update(None, "user_version", 27)
            .expect("set version");
    }

    #[test]
    fn upgrades_schema_twenty_seven_and_creates_publication_settings() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v27");
            seed_version_twenty_seven(&connection);
        }
        let backup = dir.path().join("backups/pre-migration-v27.sqlite");
        backup_database(&path, &backup).expect("backup database");
        assert_eq!(read_schema_version(&backup).expect("backup version"), 27);
        let database = Database::open(&path).expect("upgrade database");
        database
            .with_writer(|connection| {
                let foreign_keys: i64 =
                    connection.query_row("PRAGMA foreign_keys;", [], |row| row.get(0))?;
                assert_eq!(foreign_keys, 1);
                let tables: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'
                     AND name = 'publication_settings';",
                    [],
                    |row| row.get(0),
                )?;
                assert_eq!(tables, 1);
                let existing: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM research_sources;",
                    [],
                    |row| row.get(0),
                )?;
                assert_eq!(existing, 0);
                connection.execute(
                    "INSERT INTO publication_settings
                        (project_id, title, author, language, publisher, rights,
                         trim_size, body_font_size, line_height, updated_at)
                     VALUES ('project-1', 'The Salt Road', 'A. Author', 'en-GB', '', '',
                             'trade', 11, 150, 'now');",
                    [],
                )?;
                assert!(
                    connection
                        .execute(
                            "INSERT INTO publication_settings
                                (project_id, title, trim_size, updated_at)
                             VALUES ('project-2', 'Bad trim', 'pocket', 'now');",
                            [],
                        )
                        .is_err()
                );
                assert!(
                    connection
                        .execute(
                            "INSERT INTO publication_settings
                                (project_id, title, body_font_size, updated_at)
                             VALUES ('project-3', 'Bad font', 24, 'now');",
                            [],
                        )
                        .is_err()
                );
                assert!(
                    connection
                        .execute(
                            "INSERT INTO publication_settings
                                (project_id, title, updated_at)
                             VALUES ('project-4', '   ', 'now');",
                            [],
                        )
                        .is_err()
                );
                connection.execute(
                    "UPDATE publication_settings SET line_height = 165 WHERE project_id = 'project-1';",
                    [],
                )?;
                let line_height: i64 = connection.query_row(
                    "SELECT line_height FROM publication_settings WHERE project_id = 'project-1';",
                    [],
                    |row| row.get(0),
                )?;
                assert_eq!(line_height, 165);
                Ok(())
            })
            .expect("schema 28 checks");
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }

    #[test]
    fn upgrades_schema_twenty_eight_with_publication_matter_defaults_and_checks() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("database.sqlite");
        {
            let connection = Connection::open(&path).expect("open v28");
            seed_version_twenty_eight(&connection);
            connection
                .execute(
                    "INSERT INTO publication_settings
                        (project_id, title, author, language, publisher, rights,
                         trim_size, body_font_size, line_height, updated_at)
                     VALUES ('project-1', 'The Salt Road', 'A. Author', 'en-GB', '', '',
                             'trade', 11, 150, 'now');",
                    [],
                )
                .expect("seed v28 settings");
        }
        let backup = dir.path().join("backups/pre-migration-v28.sqlite");
        backup_database(&path, &backup).expect("backup database");
        assert_eq!(read_schema_version(&backup).expect("backup version"), 28);
        let database = Database::open(&path).expect("upgrade database");
        database
            .with_writer(|connection| {
                let row: (String, String, String, i64) = connection.query_row(
                    "SELECT dedication, acknowledgments, about_author, include_table_of_contents
                     FROM publication_settings WHERE project_id = 'project-1';",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                )?;
                assert_eq!(row, (String::new(), String::new(), String::new(), 1));
                assert!(
                    connection
                        .execute(
                            "UPDATE publication_settings
                             SET include_table_of_contents = 2
                             WHERE project_id = 'project-1';",
                            [],
                        )
                        .is_err()
                );
                assert!(
                    connection
                        .execute(
                            "UPDATE publication_settings
                             SET dedication = ?1
                             WHERE project_id = 'project-1';",
                            params!["x".repeat(1001)],
                        )
                        .is_err()
                );
                connection.execute(
                    "UPDATE publication_settings
                     SET dedication = 'For the map makers.', acknowledgments = 'Thanks.',
                         about_author = 'A. Author writes by the harbour.',
                         include_table_of_contents = 0
                     WHERE project_id = 'project-1';",
                    [],
                )?;
                Ok(())
            })
            .expect("schema 29 checks");
        assert_eq!(read_schema_version(&path).expect("version"), 29);
    }
}

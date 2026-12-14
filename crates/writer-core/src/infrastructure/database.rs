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
pub const LATEST_SCHEMA_VERSION: u32 = 3;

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
        apply_writer_pragmas(&writer)?;
        let migrations = migrations();
        migrations
            .to_latest(&mut writer)
            .map_err(CoreError::Migration)?;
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

fn apply_writer_pragmas(connection: &Connection) -> CoreResult<()> {
    connection.busy_timeout(BUSY_TIMEOUT)?;
    connection.pragma_update(None, "foreign_keys", "ON")?;
    connection.pragma_update(None, "journal_mode", "WAL")?;
    connection.pragma_update(None, "synchronous", "NORMAL")?;
    Ok(())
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
        assert_eq!(read_schema_version(&path).expect("version"), 3);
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
        assert_eq!(read_schema_version(&path).expect("version"), 3);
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
    }
}

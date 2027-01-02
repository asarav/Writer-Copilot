//! Project archive export, inspection, and non-destructive import.

use std::collections::{BTreeMap, BTreeSet, HashSet};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

use rusqlite::OpenFlags;
use sha2::{Digest, Sha256};
use tempfile::TempDir;
use zip::write::SimpleFileOptions;
use zip::{ZipArchive, ZipWriter};

use crate::application::project_service::{ProjectService, ProjectSession};
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::ProjectId;
use crate::domain::project::{ProjectManifest, now_rfc3339, validate_project_name};
use crate::domain::project_archive::{
    ARCHIVE_EXTENSION, ARCHIVE_FORMAT, ARCHIVE_MANIFEST_FILE, ARCHIVE_VERSION, MAX_ARCHIVE_ENTRIES,
    MAX_ARCHIVE_ENTRY_BYTES, MAX_ARCHIVE_TOTAL_BYTES, ProjectArchiveEntry, ProjectArchiveManifest,
    archive_file_slug, validate_archive_path,
};
use crate::dto::{
    ImportProjectArchiveInput, ProjectArchiveExportResult, ProjectArchiveImportResult,
    ProjectArchivePreview,
};
use crate::infrastructure::database::{
    LATEST_SCHEMA_VERSION, backup_database, read_schema_version,
};
use crate::infrastructure::filesystem::sha256_hex;

impl ProjectSession {
    pub fn export_project_archive(&self) -> CoreResult<ProjectArchiveExportResult> {
        let project_id = self.manifest.project_id.to_string();
        let mut relative_paths = BTreeSet::new();
        relative_paths.insert("project.json".to_string());
        relative_paths.insert("database.sqlite".to_string());

        let rows = self.database.with_reader(|connection| {
            let mut paths = Vec::new();
            for query in [
                "SELECT storage_path FROM revisions WHERE project_id = ?1",
                "SELECT source_path FROM imports WHERE project_id = ?1",
                "SELECT file_path FROM visual_assets WHERE project_id = ?1",
            ] {
                let mut statement = connection.prepare(query)?;
                let values = statement
                    .query_map([&project_id], |row| row.get::<_, String>(0))?
                    .collect::<Result<Vec<_>, _>>()?;
                paths.extend(values);
            }
            Ok(paths)
        })?;
        for path in rows {
            validate_archive_path(&path)?;
            relative_paths.insert(path);
        }

        let mut missing = Vec::new();
        for path in &relative_paths {
            if *path == "database.sqlite" {
                continue;
            }
            let full = self.paths.root.join(path);
            if !full.is_file() {
                missing.push(path.clone());
            }
        }
        if !missing.is_empty() {
            return Err(CoreError::Validation(format!(
                "Archive export could not find these project files: {}. No archive was written.",
                missing.join(", ")
            )));
        }

        let backup_dir = TempDir::new()?;
        let backup_path = backup_dir.path().join("database.sqlite");
        backup_database(&self.paths.database, &backup_path)?;

        let mut payload: BTreeMap<String, Vec<u8>> = BTreeMap::new();
        for path in &relative_paths {
            let full = if path == "database.sqlite" {
                backup_path.clone()
            } else {
                self.paths.root.join(path)
            };
            let bytes = fs::read(&full)?;
            payload.insert(path.clone(), bytes);
        }

        let mut entries = Vec::new();
        let mut total_bytes = 0u64;
        for (path, bytes) in &payload {
            let size = bytes.len() as u64;
            if size > MAX_ARCHIVE_ENTRY_BYTES {
                return Err(CoreError::Validation(format!(
                    "Archive file '{path}' is larger than the per-file limit."
                )));
            }
            total_bytes = total_bytes.saturating_add(size);
            if total_bytes > MAX_ARCHIVE_TOTAL_BYTES {
                return Err(CoreError::Validation(
                    "The project is larger than the archive size limit.".to_string(),
                ));
            }
            entries.push(ProjectArchiveEntry {
                path: path.clone(),
                sha256: sha256_hex(bytes),
                bytes: size,
            });
        }
        if entries.len() > MAX_ARCHIVE_ENTRIES {
            return Err(CoreError::Validation(
                "The project has too many files for a project archive.".to_string(),
            ));
        }

        let manifest = ProjectArchiveManifest {
            format: ARCHIVE_FORMAT.to_string(),
            version: ARCHIVE_VERSION,
            exported_at: now_rfc3339(),
            app_version: self.manifest.app_version.clone(),
            project_id: project_id.clone(),
            project_name: self.manifest.name.clone(),
            database_schema_version: LATEST_SCHEMA_VERSION,
            entries,
        };
        let manifest_bytes = {
            let mut bytes = serde_json::to_vec_pretty(&manifest)?;
            bytes.push(b'\n');
            bytes
        };

        fs::create_dir_all(&self.paths.exports)?;
        let timestamp = time::OffsetDateTime::now_utc().unix_timestamp();
        let suffix = ProjectId::new().to_string();
        let file_name = format!(
            "{}-{timestamp}-{}.{ARCHIVE_EXTENSION}",
            archive_file_slug(&self.manifest.name),
            &suffix[..8]
        );
        let target = self.paths.exports.join(&file_name);
        let staging = self
            .paths
            .exports
            .join(format!(".staging-{}.tmp", ProjectId::new()));
        let write_result = (|| -> CoreResult<()> {
            let file = File::create(&staging)?;
            let mut writer = ZipWriter::new(file);
            let options = SimpleFileOptions::default();
            writer
                .start_file(ARCHIVE_MANIFEST_FILE, options)
                .map_err(|error| {
                    CoreError::Validation(format!("could not write archive: {error}"))
                })?;
            writer.write_all(&manifest_bytes)?;
            for entry in &manifest.entries {
                let bytes = payload
                    .get(&entry.path)
                    .ok_or_else(|| CoreError::Internal("archive payload missing".to_string()))?;
                writer.start_file(&entry.path, options).map_err(|error| {
                    CoreError::Validation(format!("could not write archive: {error}"))
                })?;
                writer.write_all(bytes)?;
            }
            writer.finish().map_err(|error| {
                CoreError::Validation(format!("could not finish archive: {error}"))
            })?;
            Ok(())
        })();
        if let Err(error) = write_result {
            let _ = fs::remove_file(&staging);
            return Err(error);
        }
        fs::rename(&staging, &target).map_err(|error| {
            let _ = fs::remove_file(&staging);
            CoreError::Io(error)
        })?;

        let total_bytes = total_bytes.saturating_add(manifest_bytes.len() as u64);
        let entry_count = u32::try_from(manifest.entries.len() + 1).unwrap_or(u32::MAX);
        let relative = format!("exports/{file_name}");
        let _ = self.record_audit(
            "project.archive_exported",
            Some("project"),
            Some(&project_id),
            serde_json::json!({
                "path": relative,
                "entryCount": entry_count,
                "totalBytes": total_bytes,
            }),
        );
        Ok(ProjectArchiveExportResult {
            path: relative,
            entry_count,
            total_bytes,
        })
    }
}

impl ProjectService {
    pub fn inspect_project_archive(&self, archive_path: &str) -> CoreResult<ProjectArchivePreview> {
        let archive_path = validate_archive_file(archive_path)?;
        let temp = TempDir::new()?;
        let (manifest, project_manifest) = validate_and_extract(&archive_path, temp.path())?;
        let database_path = temp.path().join("database.sqlite");
        let db_schema = read_schema_version(&database_path)?;
        let compatible = project_manifest.schema_version == 1 && db_schema <= LATEST_SCHEMA_VERSION;
        let (document_count, entity_count, asset_count) = count_database_records(&database_path)?;
        let (missing_assets, missing_required_files) =
            missing_referenced_files(temp.path(), &database_path)?;
        let mut warnings = Vec::new();
        if !missing_assets.is_empty() {
            warnings.push(format!(
                "{} visual asset file(s) are missing from the archive. They will remain unavailable after import.",
                missing_assets.len()
            ));
        }
        if !compatible {
            warnings.push(format!(
                "This archive uses database schema {db_schema}; this build supports schema {LATEST_SCHEMA_VERSION} or older."
            ));
        }
        if db_schema < LATEST_SCHEMA_VERSION && db_schema > 0 {
            warnings.push(format!(
                "This archive will be upgraded from schema {db_schema} to schema {LATEST_SCHEMA_VERSION} with a pre-migration backup."
            ));
        }
        Ok(ProjectArchivePreview {
            format: manifest.format,
            archive_version: manifest.version,
            project_id: manifest.project_id,
            name: project_manifest.name,
            schema_version: project_manifest.schema_version,
            database_schema_version: db_schema,
            compatible,
            document_count,
            entity_count,
            asset_count,
            entry_count: u32::try_from(manifest.entries.len() + 1).unwrap_or(u32::MAX),
            total_bytes: manifest.entries.iter().map(|entry| entry.bytes).sum(),
            missing_assets,
            missing_required_files,
            warnings,
        })
    }

    pub fn import_project_archive(
        &self,
        input: ImportProjectArchiveInput,
    ) -> CoreResult<ProjectArchiveImportResult> {
        if self.current_project()?.is_some() {
            return Err(CoreError::ProjectAlreadyOpen);
        }
        let archive_path = validate_archive_file(&input.archive_path)?;
        let destination_parent = PathBuf::from(input.destination_parent.trim());
        if !destination_parent.is_dir() {
            return Err(CoreError::Validation(
                "Choose an existing folder for the restored project.".to_string(),
            ));
        }
        let destination_parent = dunce::canonicalize(&destination_parent).map_err(|_| {
            CoreError::Validation("Choose an existing folder for the restored project.".to_string())
        })?;

        let inspect_temp = TempDir::new()?;
        let (_manifest, project_manifest) =
            validate_and_extract(&archive_path, inspect_temp.path())?;
        let database_path = inspect_temp.path().join("database.sqlite");
        let db_schema = read_schema_version(&database_path)?;
        if db_schema > LATEST_SCHEMA_VERSION {
            return Err(CoreError::UnsupportedSchema {
                found: db_schema,
                supported: LATEST_SCHEMA_VERSION,
            });
        }
        let (missing_assets, missing_required_files) =
            missing_referenced_files(inspect_temp.path(), &database_path)?;
        if !missing_required_files.is_empty() {
            return Err(CoreError::Validation(format!(
                "This archive is missing required project files: {}. Import was stopped.",
                missing_required_files.join(", ")
            )));
        }
        let project_name = validate_project_name(&project_manifest.name)?;
        let target = destination_parent.join(&project_name);
        if target.exists() {
            return Err(CoreError::Validation(format!(
                "A file or folder named '{project_name}' already exists in that location."
            )));
        }

        let staging = destination_parent.join(format!(".coauthor-import-{}", ProjectId::new()));
        let result = (|| -> CoreResult<ProjectArchiveImportResult> {
            fs::create_dir_all(&staging)?;
            validate_and_extract(&archive_path, &staging)?;
            let session = ProjectSession::open(staging.clone())?;
            let _ = session.record_audit(
                "project.archive_imported",
                Some("project"),
                Some(&session.manifest.project_id.to_string()),
                serde_json::json!({
                    "archiveFile": archive_path.file_name().and_then(|name| name.to_str()).unwrap_or("archive.coauthorarchive"),
                    "missingAssetCount": missing_assets.len(),
                }),
            );
            session.close()?;
            fs::rename(&staging, &target)?;
            let summary = self.open_project(&target.display().to_string())?;
            let mut warnings = Vec::new();
            if !missing_assets.is_empty() {
                warnings.push(format!(
                    "{} visual asset file(s) were missing from the archive and remain unavailable.",
                    missing_assets.len()
                ));
            }
            Ok(ProjectArchiveImportResult {
                project: summary,
                warnings,
                missing_assets,
            })
        })();
        if result.is_err() {
            let _ = fs::remove_dir_all(&staging);
        }
        result
    }
}

fn validate_archive_file(path: &str) -> CoreResult<PathBuf> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err(CoreError::Validation(
            "Choose a project archive to import.".to_string(),
        ));
    }
    let path = dunce::canonicalize(PathBuf::from(trimmed)).map_err(|_| {
        CoreError::Validation("That project archive could not be found.".to_string())
    })?;
    if !path.is_file() {
        return Err(CoreError::Validation(
            "The selected archive path is not a file.".to_string(),
        ));
    }
    Ok(path)
}

fn validate_and_extract(
    archive_path: &Path,
    target_dir: &Path,
) -> CoreResult<(ProjectArchiveManifest, ProjectManifest)> {
    fs::create_dir_all(target_dir)?;
    let file = File::open(archive_path)?;
    let mut archive = ZipArchive::new(file).map_err(|_| {
        CoreError::Validation("That project archive could not be opened as a ZIP file.".to_string())
    })?;
    if archive.len() > MAX_ARCHIVE_ENTRIES + 1 {
        return Err(CoreError::Validation(
            "The archive contains too many entries.".to_string(),
        ));
    }

    let manifest: ProjectArchiveManifest = {
        let mut entry = archive.by_name(ARCHIVE_MANIFEST_FILE).map_err(|_| {
            CoreError::Validation(
                "The archive has no archive.json manifest. It may be damaged.".to_string(),
            )
        })?;
        if entry.size() > 4 * 1024 * 1024 {
            return Err(CoreError::Validation(
                "The archive manifest is too large.".to_string(),
            ));
        }
        let mut text = String::new();
        entry.read_to_string(&mut text)?;
        serde_json::from_str(&text).map_err(|_| {
            CoreError::Validation("The archive manifest is not valid JSON.".to_string())
        })?
    };
    manifest.validate()?;

    let expected: BTreeMap<String, &ProjectArchiveEntry> = manifest
        .entries
        .iter()
        .map(|entry| (entry.path.clone(), entry))
        .collect();
    if expected.len() != manifest.entries.len() {
        return Err(CoreError::Validation(
            "The archive manifest lists the same file more than once.".to_string(),
        ));
    }

    let mut seen = HashSet::new();
    let mut total_bytes = 0u64;
    let mut project_manifest_bytes: Option<Vec<u8>> = None;
    for index in 0..archive.len() {
        let mut entry = archive.by_index(index).map_err(|_| {
            CoreError::Validation("The archive contains an unreadable entry.".to_string())
        })?;
        let name = entry.name().to_string();
        if entry.is_dir() || name.ends_with('/') {
            return Err(CoreError::Validation(format!(
                "The archive contains an unexpected directory entry: {name}"
            )));
        }
        if name == ARCHIVE_MANIFEST_FILE {
            continue;
        }
        validate_archive_path(&name)?;
        if !seen.insert(name.clone()) {
            return Err(CoreError::Validation(format!(
                "The archive contains duplicate entry: {name}"
            )));
        }
        let Some(declared) = expected.get(&name) else {
            return Err(CoreError::Validation(format!(
                "The archive contains a file not listed in its manifest: {name}"
            )));
        };
        if let Some(mode) = entry.unix_mode()
            && mode & 0o170000 == 0o120000
        {
            return Err(CoreError::Validation(format!(
                "The archive contains a symbolic link: {name}"
            )));
        }
        if entry.size() != declared.bytes || entry.size() > MAX_ARCHIVE_ENTRY_BYTES {
            return Err(CoreError::Validation(format!(
                "The archive entry size for '{name}' does not match its manifest."
            )));
        }
        total_bytes = total_bytes.saturating_add(declared.bytes);
        if total_bytes > MAX_ARCHIVE_TOTAL_BYTES {
            return Err(CoreError::Validation(
                "The archive is larger than the supported size limit.".to_string(),
            ));
        }

        let output_path = target_dir.join(&name);
        if let Some(parent) = output_path.parent() {
            fs::create_dir_all(parent)?;
        }
        let mut output = File::create(&output_path)?;
        let mut hasher = Sha256::new();
        let mut buffer = [0u8; 64 * 1024];
        let mut actual = 0u64;
        if name == "project.json" {
            let mut bytes = Vec::new();
            loop {
                let read = entry.read(&mut buffer)?;
                if read == 0 {
                    break;
                }
                actual = actual.saturating_add(read as u64);
                hasher.update(&buffer[..read]);
                bytes.extend_from_slice(&buffer[..read]);
                output.write_all(&buffer[..read])?;
            }
            if bytes.len() > 2 * 1024 * 1024 {
                return Err(CoreError::Validation(
                    "The project manifest is too large.".to_string(),
                ));
            }
            project_manifest_bytes = Some(bytes);
        } else {
            loop {
                let read = entry.read(&mut buffer)?;
                if read == 0 {
                    break;
                }
                actual = actual.saturating_add(read as u64);
                hasher.update(&buffer[..read]);
                output.write_all(&buffer[..read])?;
            }
        }
        output.flush()?;
        drop(output);
        if actual != declared.bytes {
            return Err(CoreError::Validation(format!(
                "The archive entry '{name}' is truncated."
            )));
        }
        let hash = hex::encode(hasher.finalize());
        if !hash.eq_ignore_ascii_case(&declared.sha256) {
            return Err(CoreError::Validation(format!(
                "The archive checksum for '{name}' does not match. The archive may be damaged or changed."
            )));
        }
    }
    if seen.len() != expected.len() {
        let missing: Vec<String> = expected
            .keys()
            .filter(|path| !seen.contains(*path))
            .cloned()
            .collect();
        return Err(CoreError::Validation(format!(
            "The archive is missing files listed in its manifest: {}",
            missing.join(", ")
        )));
    }
    let project_bytes = project_manifest_bytes
        .ok_or_else(|| CoreError::Validation("The archive is missing project.json.".to_string()))?;
    let project_manifest: ProjectManifest =
        serde_json::from_slice(&project_bytes).map_err(|_| {
            CoreError::Validation(
                "The project manifest in the archive is not valid JSON.".to_string(),
            )
        })?;
    project_manifest.validate()?;
    if project_manifest.project_id.to_string() != manifest.project_id {
        return Err(CoreError::Validation(
            "The archive manifest and project manifest disagree about project identity."
                .to_string(),
        ));
    }
    Ok((manifest, project_manifest))
}

fn count_database_records(database_path: &Path) -> CoreResult<(u32, u32, u32)> {
    let connection =
        rusqlite::Connection::open_with_flags(database_path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    let count = |table: &str| -> CoreResult<u32> {
        let exists: i64 = connection.query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?1;",
            [table],
            |row| row.get(0),
        )?;
        if exists == 0 {
            return Ok(0);
        }
        let value: i64 =
            connection.query_row(&format!("SELECT COUNT(*) FROM {table};"), [], |row| {
                row.get(0)
            })?;
        Ok(u32::try_from(value).unwrap_or(u32::MAX))
    };
    Ok((
        count("documents")?,
        count("entities")?,
        count("visual_assets")?,
    ))
}

fn missing_referenced_files(
    root: &Path,
    database_path: &Path,
) -> CoreResult<(Vec<String>, Vec<String>)> {
    let connection =
        rusqlite::Connection::open_with_flags(database_path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    let query_paths = |query: &str| -> CoreResult<Vec<String>> {
        let exists: i64 = connection.query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'visual_assets';",
            [],
            |row| row.get(0),
        )?;
        if query.contains("visual_assets") && exists == 0 {
            return Ok(Vec::new());
        }
        let mut statement = connection.prepare(query)?;
        let values = statement
            .query_map([], |row| row.get::<_, String>(0))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(values)
    };
    let mut required = Vec::new();
    for value in query_paths("SELECT storage_path FROM revisions;")? {
        if value != "database.sqlite" && !root.join(&value).is_file() {
            required.push(value);
        }
    }
    for value in query_paths("SELECT source_path FROM imports;")? {
        if !root.join(&value).is_file() {
            required.push(value);
        }
    }
    let mut assets = Vec::new();
    for value in query_paths("SELECT file_path FROM visual_assets;")? {
        if !root.join(&value).is_file() {
            assets.push(value);
        }
    }
    required.sort();
    required.dedup();
    assets.sort();
    assets.dedup();
    Ok((assets, required))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::visual_assets::VisualAssetType;
    use crate::dto::{
        CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateProjectInput,
        ExportProjectInput, HealthStatus, ImportVisualAssetInput,
    };

    #[test]
    fn exports_inspects_and_imports_a_project_archive_without_overwriting() {
        let dir = tempfile::tempdir().expect("temp dir");
        let app = dir.path().join("app-data");
        let service = ProjectService::new(&app, "0.1.0-test").expect("service");
        let project = service
            .create_project(CreateProjectInput {
                parent_directory: dir.path().display().to_string(),
                name: "Archive Test".to_string(),
            })
            .expect("create");
        let book = service
            .with_session(|session| {
                session.create_book(CreateBookInput {
                    title: "Book One".into(),
                })
            })
            .expect("book");
        let document = service
            .with_session(|session| {
                session.create_document(CreateDocumentInput {
                    book_id: book.id,
                    parent_id: None,
                    kind: "chapter".to_string(),
                    title: "The Salt Road".to_string(),
                })
            })
            .expect("document");
        let content = serde_json::json!({
            "type": "doc",
            "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "The tide went out." }] }]
        })
        .to_string();
        service
            .with_session(|session| {
                let loaded = session.load_document(&document.id)?;
                session.commit_revision(CommitRevisionInput {
                    document_id: document.id.clone(),
                    content_json: content,
                    base_revision_id: loaded.revision_id,
                    reason: "manual".to_string(),
                })
            })
            .expect("commit");
        let exported = service
            .with_session(|session| session.export_project_archive())
            .expect("archive export");
        assert!(exported.path.ends_with(".coauthorarchive"));
        assert!(exported.entry_count >= 4);
        let archive_path = dir.path().join(&project.path).join(&exported.path);
        assert!(archive_path.is_file());
        let preview = service
            .inspect_project_archive(&archive_path.display().to_string())
            .expect("preview");
        assert_eq!(preview.name, "Archive Test");
        assert!(preview.compatible);
        assert_eq!(preview.document_count, 1);
        assert!(preview.missing_required_files.is_empty());

        let open_error = service
            .import_project_archive(ImportProjectArchiveInput {
                archive_path: archive_path.display().to_string(),
                destination_parent: dir.path().display().to_string(),
            })
            .expect_err("open project must block import");
        assert_eq!(open_error.code(), "project_already_open");
        service.close_project().expect("close");

        let destination = dir.path().join("restore");
        fs::create_dir_all(&destination).expect("dest");
        let imported = service
            .import_project_archive(ImportProjectArchiveInput {
                archive_path: archive_path.display().to_string(),
                destination_parent: destination.display().to_string(),
            })
            .expect("import");
        assert_eq!(imported.project.name, "Archive Test");
        let documents = service
            .with_session(|session| session.workspace())
            .expect("workspace")
            .documents;
        assert_eq!(documents.len(), 1);
        assert_eq!(documents[0].title, "The Salt Road");
        service.close_project().expect("close");
        let duplicate = service
            .import_project_archive(ImportProjectArchiveInput {
                archive_path: archive_path.display().to_string(),
                destination_parent: destination.display().to_string(),
            })
            .expect_err("must not overwrite");
        assert_eq!(duplicate.code(), "validation_error");
    }

    #[test]
    fn imports_legacy_writer_copilot_archive_format_and_extension() {
        use crate::domain::project_archive::{LEGACY_ARCHIVE_EXTENSION, LEGACY_ARCHIVE_FORMAT};

        let dir = tempfile::tempdir().expect("temp dir");
        let (service, archive_path) = archive_fixture(dir.path(), "Legacy Archive");
        let (mut manifest, mut entries) = read_archive(&archive_path);
        manifest.format = LEGACY_ARCHIVE_FORMAT.to_string();
        let project_bytes = entries.get("project.json").expect("project manifest");
        let mut project_json: serde_json::Value =
            serde_json::from_slice(project_bytes).expect("project json");
        project_json["format"] = serde_json::json!(crate::domain::project::LEGACY_PROJECT_FORMAT);
        let legacy_project_bytes =
            serde_json::to_vec_pretty(&project_json).expect("legacy project json");
        entries.insert("project.json".to_string(), legacy_project_bytes.clone());
        for entry in &mut manifest.entries {
            if entry.path == "project.json" {
                entry.sha256 = sha256_hex(&legacy_project_bytes);
                entry.bytes = legacy_project_bytes.len() as u64;
            }
        }
        let legacy_archive = dir
            .path()
            .join(format!("legacy.{LEGACY_ARCHIVE_EXTENSION}"));
        write_archive(&legacy_archive, &manifest, &entries, &[]);
        service.close_project().expect("close");

        let preview = service
            .inspect_project_archive(&legacy_archive.display().to_string())
            .expect("inspect legacy archive");
        assert_eq!(preview.format, LEGACY_ARCHIVE_FORMAT);
        assert_eq!(preview.name, "Legacy Archive");

        let destination = dir.path().join("legacy-restore");
        fs::create_dir_all(&destination).expect("dest");
        let imported = service
            .import_project_archive(ImportProjectArchiveInput {
                archive_path: legacy_archive.display().to_string(),
                destination_parent: destination.display().to_string(),
            })
            .expect("import legacy archive");
        assert_eq!(imported.project.name, "Legacy Archive");
    }

    fn archive_fixture(dir: &Path, name: &str) -> (ProjectService, PathBuf) {
        let service = ProjectService::new(dir.join("app-data"), "0.1.0-test").expect("service");
        let project = service
            .create_project(CreateProjectInput {
                parent_directory: dir.display().to_string(),
                name: name.to_string(),
            })
            .expect("create");
        let book = service
            .with_session(|session| {
                session.create_book(CreateBookInput {
                    title: "Book One".into(),
                })
            })
            .expect("book");
        let document = service
            .with_session(|session| {
                session.create_document(CreateDocumentInput {
                    book_id: book.id,
                    parent_id: None,
                    kind: "chapter".to_string(),
                    title: "The Salt Road".to_string(),
                })
            })
            .expect("document");
        let content = serde_json::json!({
            "type": "doc",
            "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "The tide went out." }] }]
        })
        .to_string();
        service
            .with_session(|session| {
                let loaded = session.load_document(&document.id)?;
                session.commit_revision(CommitRevisionInput {
                    document_id: document.id.clone(),
                    content_json: content,
                    base_revision_id: loaded.revision_id,
                    reason: "manual".to_string(),
                })
            })
            .expect("commit");
        let exported = service
            .with_session(|session| session.export_project_archive())
            .expect("archive export");
        let archive_path = dir.join(&project.path).join(&exported.path);
        (service, archive_path)
    }

    fn read_archive(path: &Path) -> (ProjectArchiveManifest, BTreeMap<String, Vec<u8>>) {
        let file = File::open(path).expect("open archive");
        let mut zip = ZipArchive::new(file).expect("zip");
        let manifest_text = {
            let mut entry = zip.by_name(ARCHIVE_MANIFEST_FILE).expect("manifest");
            let mut text = String::new();
            entry.read_to_string(&mut text).expect("read manifest");
            text
        };
        let manifest: ProjectArchiveManifest =
            serde_json::from_str(&manifest_text).expect("parse manifest");
        let mut entries = BTreeMap::new();
        for index in 0..zip.len() {
            let mut entry = zip.by_index(index).expect("entry");
            let name = entry.name().to_string();
            if name == ARCHIVE_MANIFEST_FILE {
                continue;
            }
            let mut bytes = Vec::new();
            entry.read_to_end(&mut bytes).expect("read entry");
            entries.insert(name, bytes);
        }
        (manifest, entries)
    }

    fn write_archive(
        path: &Path,
        manifest: &ProjectArchiveManifest,
        entries: &BTreeMap<String, Vec<u8>>,
        extras: &[(&str, &[u8])],
    ) {
        let file = File::create(path).expect("create archive");
        let mut writer = ZipWriter::new(file);
        let options = SimpleFileOptions::default();
        let manifest_bytes = serde_json::to_vec_pretty(manifest).expect("manifest json");
        writer
            .start_file(ARCHIVE_MANIFEST_FILE, options)
            .expect("manifest entry");
        writer.write_all(&manifest_bytes).expect("write manifest");
        let mut written = HashSet::new();
        for entry in &manifest.entries {
            let Some(bytes) = entries.get(&entry.path) else {
                continue;
            };
            if !written.insert(entry.path.clone()) {
                continue;
            }
            writer
                .start_file(&entry.path, options)
                .expect("start entry");
            writer.write_all(bytes).expect("write entry");
        }
        for (name, bytes) in extras {
            writer.start_file(*name, options).expect("extra entry");
            writer.write_all(bytes).expect("write extra");
        }
        writer.finish().expect("finish archive");
    }

    #[test]
    fn archive_export_fails_on_missing_files_and_import_blocks_missing_revisions() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, archive_path) = archive_fixture(dir.path(), "Missing Files");
        let (manifest, mut entries) = read_archive(&archive_path);
        let revision_path = manifest
            .entries
            .iter()
            .map(|entry| entry.path.clone())
            .find(|path| path.starts_with("documents/"))
            .expect("revision entry");
        entries.remove(&revision_path);
        let mut missing_manifest = manifest.clone();
        missing_manifest
            .entries
            .retain(|entry| entry.path != revision_path);
        let missing_archive = dir.path().join("missing.coauthorarchive");
        write_archive(&missing_archive, &missing_manifest, &entries, &[]);

        let preview = service
            .inspect_project_archive(&missing_archive.display().to_string())
            .expect("inspect missing required");
        assert!(preview.missing_required_files.contains(&revision_path));
        service.close_project().expect("close");
        let destination = dir.path().join("dest");
        fs::create_dir_all(&destination).expect("dest");
        let error = service
            .import_project_archive(ImportProjectArchiveInput {
                archive_path: missing_archive.display().to_string(),
                destination_parent: destination.display().to_string(),
            })
            .expect_err("missing revision blocks import");
        assert_eq!(error.code(), "validation_error");
        assert!(!destination.join("Missing Files").exists());

        let (service, source_archive) = archive_fixture(dir.path(), "Missing Source");
        let project = service
            .current_project()
            .expect("current")
            .expect("project");
        let database = Path::new(&project.path).join("database.sqlite");
        let revision = {
            let connection = rusqlite::Connection::open(&database).expect("db");
            connection
                .query_row("SELECT storage_path FROM revisions LIMIT 1;", [], |row| {
                    row.get::<_, String>(0)
                })
                .expect("revision path")
        };
        let source_file = Path::new(&project.path).join(&revision);
        let source_bytes = fs::read(&source_file).expect("revision bytes");
        let exports_dir = Path::new(&project.path).join("exports");
        let archives_before = fs::read_dir(&exports_dir)
            .expect("exports")
            .filter_map(|entry| entry.ok())
            .filter(|entry| {
                entry.path().extension().and_then(|value| value.to_str()) == Some("coauthorarchive")
            })
            .count();
        fs::remove_file(&source_file).expect("remove revision");
        let export_error = service
            .with_session(|session| session.export_project_archive())
            .expect_err("missing revision blocks export");
        assert_eq!(export_error.code(), "validation_error");
        assert!(export_error.to_string().contains(&revision));
        assert!(source_archive.exists());
        let archives_after = fs::read_dir(&exports_dir)
            .expect("exports")
            .filter_map(|entry| entry.ok())
            .filter(|entry| {
                entry.path().extension().and_then(|value| value.to_str()) == Some("coauthorarchive")
            })
            .count();
        assert_eq!(archives_after, archives_before);
        fs::write(&source_file, source_bytes).expect("restore revision");
    }

    #[test]
    fn archive_import_rejects_corruption_missing_entries_and_unsafe_paths() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, archive_path) = archive_fixture(dir.path(), "Bad Archives");
        let (manifest, entries) = read_archive(&archive_path);

        let mut corrupted_entries = entries.clone();
        {
            let database = corrupted_entries
                .get_mut("database.sqlite")
                .expect("database");
            let middle = database.len() / 2;
            database[middle] ^= 0xff;
        }
        let corrupted = dir.path().join("corrupted.coauthorarchive");
        write_archive(&corrupted, &manifest, &corrupted_entries, &[]);
        let error = service
            .inspect_project_archive(&corrupted.display().to_string())
            .expect_err("checksum mismatch");
        assert!(error.to_string().contains("checksum"));

        let mut missing_entries = entries.clone();
        missing_entries.remove("project.json");
        let missing = dir.path().join("missing-entry.coauthorarchive");
        write_archive(&missing, &manifest, &missing_entries, &[]);
        let error = service
            .inspect_project_archive(&missing.display().to_string())
            .expect_err("missing manifest file");
        assert!(error.to_string().contains("missing files"));

        let traversal = dir.path().join("traversal.coauthorarchive");
        write_archive(
            &traversal,
            &manifest,
            &entries,
            &[("../escape.txt", b"nope")],
        );
        let error = service
            .inspect_project_archive(&traversal.display().to_string())
            .expect_err("traversal");
        assert!(error.to_string().contains("unsafe path"));

        let mut duplicate_manifest = manifest.clone();
        let first_entry = duplicate_manifest.entries[0].clone();
        duplicate_manifest.entries.push(first_entry);
        let duplicate = dir.path().join("duplicate.coauthorarchive");
        write_archive(&duplicate, &duplicate_manifest, &entries, &[]);
        let error = service
            .inspect_project_archive(&duplicate.display().to_string())
            .expect_err("duplicate entry");
        assert!(error.to_string().contains("same file more than once"));

        let mut unsafe_manifest = manifest.clone();
        unsafe_manifest.entries.push(ProjectArchiveEntry {
            path: "../escape.txt".to_string(),
            sha256: sha256_hex(b"x"),
            bytes: 1,
        });
        let mut unsafe_entries = entries.clone();
        unsafe_entries.insert("../escape.txt".to_string(), b"x".to_vec());
        let unsafe_path = dir.path().join("unsafe-manifest.coauthorarchive");
        write_archive(&unsafe_path, &unsafe_manifest, &unsafe_entries, &[]);
        let error = service
            .inspect_project_archive(&unsafe_path.display().to_string())
            .expect_err("unsafe path in manifest");
        assert!(error.to_string().contains("unsafe path"));
    }

    #[test]
    fn archive_import_migrates_older_schema_with_backup_and_keeps_archive_unchanged() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, archive_path) = archive_fixture(dir.path(), "Migrate Archive");
        let (mut manifest, mut entries) = read_archive(&archive_path);
        let database_path = dir.path().join("schema21.sqlite");
        fs::write(&database_path, entries.get("database.sqlite").expect("db")).expect("write db");
        {
            let connection = rusqlite::Connection::open(&database_path).expect("open db");
            connection
                .execute_batch(
                    "PRAGMA user_version = 21; DROP TABLE editorial_signals; DROP TABLE publication_settings;",
                )
                .expect("downgrade schema");
        }
        let schema21 = fs::read(&database_path).expect("read schema21 db");
        entries.insert("database.sqlite".to_string(), schema21.clone());
        for entry in &mut manifest.entries {
            if entry.path == "database.sqlite" {
                entry.sha256 = sha256_hex(&schema21);
                entry.bytes = schema21.len() as u64;
            }
        }
        manifest.database_schema_version = 21;
        let older_archive = dir.path().join("schema21.coauthorarchive");
        write_archive(&older_archive, &manifest, &entries, &[]);
        let archive_bytes = fs::read(&older_archive).expect("archive bytes");

        let preview = service
            .inspect_project_archive(&older_archive.display().to_string())
            .expect("inspect older schema");
        assert_eq!(preview.database_schema_version, 21);
        assert!(preview.compatible);
        assert!(
            preview
                .warnings
                .iter()
                .any(|warning| warning.contains("upgraded"))
        );
        service.close_project().expect("close");

        let destination = dir.path().join("restore");
        fs::create_dir_all(&destination).expect("dest");
        let imported = service
            .import_project_archive(ImportProjectArchiveInput {
                archive_path: older_archive.display().to_string(),
                destination_parent: destination.display().to_string(),
            })
            .expect("import older schema");
        let project_root = PathBuf::from(&imported.project.path);
        assert_eq!(
            read_schema_version(&project_root.join("database.sqlite")).expect("schema"),
            LATEST_SCHEMA_VERSION
        );
        let backups: Vec<_> = fs::read_dir(project_root.join("backups"))
            .expect("backups")
            .filter_map(|entry| entry.ok())
            .map(|entry| entry.file_name().to_string_lossy().to_string())
            .collect();
        assert!(
            backups
                .iter()
                .any(|name| name.starts_with("pre-migration-v21-")),
            "expected pre-migration backup, found {backups:?}"
        );
        assert_eq!(
            fs::read(&older_archive).expect("archive bytes"),
            archive_bytes
        );
        let documents = service
            .with_session(|session| session.workspace())
            .expect("workspace")
            .documents;
        assert_eq!(documents.len(), 1);
    }

    #[test]
    fn archive_roundtrip_excludes_locks_drafts_backups_and_exports() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, archive_path) = archive_fixture(dir.path(), "Excludes");
        let project = service
            .current_project()
            .expect("current")
            .expect("project");
        let project_root = PathBuf::from(&project.path);
        fs::create_dir_all(project_root.join("documents/.recovery")).expect("recovery");
        fs::write(project_root.join("documents/.recovery/draft.json"), b"{}").expect("draft");
        fs::write(project_root.join("backups/old.sqlite"), b"old").expect("backup");
        let (manifest, entries) = read_archive(&archive_path);
        assert!(!entries.keys().any(|path| path.contains(".recovery")));
        assert!(!entries.keys().any(|path| path.contains("backups/")));
        assert!(!entries.keys().any(|path| path.contains("exports/")));
        assert!(!entries.keys().any(|path| path.contains(".coauthor.lock")));
        let revision_relative = manifest
            .entries
            .iter()
            .map(|entry| entry.path.clone())
            .find(|path| path.starts_with("documents/"))
            .expect("revision path");
        let revision_before = entries
            .get(&revision_relative)
            .expect("revision bytes")
            .clone();
        assert!(entries.contains_key("project.json"));
        assert!(entries.contains_key("database.sqlite"));
        service.close_project().expect("close");
        let destination = dir.path().join("restore");
        fs::create_dir_all(&destination).expect("dest");
        service
            .import_project_archive(ImportProjectArchiveInput {
                archive_path: archive_path.display().to_string(),
                destination_parent: destination.display().to_string(),
            })
            .expect("import");
        let imported_project = service
            .current_project()
            .expect("current")
            .expect("project");
        let imported_root = PathBuf::from(&imported_project.path);
        assert!(
            !imported_root
                .join("documents/.recovery/draft.json")
                .exists()
        );
        assert!(!imported_root.join("backups/old.sqlite").exists());
        let restored_revision =
            fs::read(imported_root.join(&revision_relative)).expect("restored revision");
        assert_eq!(restored_revision, revision_before);
    }

    #[test]
    fn archive_reports_missing_assets_and_project_health_keeps_them_visible() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, _) = archive_fixture(dir.path(), "Missing Asset");
        let image_path = dir.path().join("harbour.png");
        fs::write(
            &image_path,
            [
                0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48,
                0x44, 0x52,
            ],
        )
        .expect("write image");
        service
            .with_session(|session| {
                session.import_visual_asset(ImportVisualAssetInput {
                    path: image_path.display().to_string(),
                    title: "Harbour plate".to_string(),
                    asset_type: VisualAssetType::Location,
                    description: "A working harbour at dawn.".to_string(),
                    alt_text: Some("Fishing boats beside a stone quay.".to_string()),
                    source_url: None,
                    creator: None,
                    attribution: None,
                    license: None,
                    restrictions: None,
                    entity_ids: vec![],
                })
            })
            .expect("import asset");
        let exported = service
            .with_session(|session| session.export_project_archive())
            .expect("archive export");
        let project = service
            .current_project()
            .expect("current")
            .expect("project");
        let archive_path = PathBuf::from(&project.path).join(&exported.path);
        let (manifest, entries) = read_archive(&archive_path);
        let asset_path = manifest
            .entries
            .iter()
            .map(|entry| entry.path.clone())
            .find(|path| path.starts_with("assets/"))
            .expect("asset entry");
        let mut missing_manifest = manifest.clone();
        missing_manifest
            .entries
            .retain(|entry| entry.path != asset_path);
        let mut missing_entries = entries;
        missing_entries.remove(&asset_path);
        let missing_archive = dir.path().join("missing-asset.coauthorarchive");
        write_archive(&missing_archive, &missing_manifest, &missing_entries, &[]);

        let preview = service
            .inspect_project_archive(&missing_archive.display().to_string())
            .expect("inspect missing asset");
        assert_eq!(preview.missing_assets, vec![asset_path.clone()]);
        assert!(preview.missing_required_files.is_empty());
        assert!(
            preview
                .warnings
                .iter()
                .any(|warning| warning.contains("visual asset"))
        );

        service.close_project().expect("close");
        let destination = dir.path().join("restore");
        fs::create_dir_all(&destination).expect("dest");
        let imported = service
            .import_project_archive(ImportProjectArchiveInput {
                archive_path: missing_archive.display().to_string(),
                destination_parent: destination.display().to_string(),
            })
            .expect("import with missing asset");
        assert_eq!(imported.missing_assets, vec![asset_path.clone()]);
        assert!(
            imported
                .warnings
                .iter()
                .any(|warning| warning.contains("visual asset"))
        );
        let health = service.project_health().expect("health");
        let asset_check = health
            .checks
            .iter()
            .find(|check| check.id == "asset-files")
            .expect("asset-files check");
        assert!(matches!(asset_check.status, HealthStatus::Warning));
        assert!(
            asset_check
                .detail
                .as_deref()
                .unwrap_or_default()
                .contains(&asset_path)
        );
    }

    #[test]
    fn archive_import_rejects_symlinks_and_oversized_manifests() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, archive_path) = archive_fixture(dir.path(), "Unsafe Entries");
        let (manifest, entries) = read_archive(&archive_path);

        let link_path = "documents/symlink";
        let link_bytes = b"target";
        let mut link_manifest = manifest.clone();
        link_manifest.entries.push(ProjectArchiveEntry {
            path: link_path.to_string(),
            sha256: sha256_hex(link_bytes),
            bytes: link_bytes.len() as u64,
        });
        let link_archive = dir.path().join("symlink.coauthorarchive");
        {
            let file = File::create(&link_archive).expect("create symlink archive");
            let mut writer = ZipWriter::new(file);
            let manifest_bytes = serde_json::to_vec_pretty(&link_manifest).expect("manifest json");
            writer
                .start_file(ARCHIVE_MANIFEST_FILE, SimpleFileOptions::default())
                .expect("manifest entry");
            writer.write_all(&manifest_bytes).expect("write manifest");
            for entry in &link_manifest.entries {
                let bytes: &[u8] = if entry.path == link_path {
                    link_bytes
                } else {
                    entries.get(&entry.path).expect("entry").as_slice()
                };
                writer
                    .start_file(&entry.path, SimpleFileOptions::default())
                    .expect("start entry");
                writer.write_all(bytes).expect("write entry");
            }
            writer.finish().expect("finish symlink archive");
        }
        // ZipWriter masks external file-type bits. Patch the central directory so the
        // entry carries the UNIX symbolic-link mode that an attacker-crafted ZIP can set.
        let mut zip_bytes = fs::read(&link_archive).expect("read symlink archive");
        let eocd = zip_bytes
            .windows(4)
            .rposition(|window| window == [0x50, 0x4b, 0x05, 0x06])
            .expect("end of central directory");
        let mut offset = u32::from_le_bytes(
            zip_bytes[eocd + 16..eocd + 20]
                .try_into()
                .expect("cd offset"),
        ) as usize;
        let total_entries = u16::from_le_bytes(
            zip_bytes[eocd + 10..eocd + 12]
                .try_into()
                .expect("cd count"),
        );
        let mut patched = false;
        for _ in 0..total_entries {
            let name_len = u16::from_le_bytes(
                zip_bytes[offset + 28..offset + 30]
                    .try_into()
                    .expect("name len"),
            ) as usize;
            let extra_len = u16::from_le_bytes(
                zip_bytes[offset + 30..offset + 32]
                    .try_into()
                    .expect("extra len"),
            ) as usize;
            let comment_len = u16::from_le_bytes(
                zip_bytes[offset + 32..offset + 34]
                    .try_into()
                    .expect("comment len"),
            ) as usize;
            let name_start = offset + 46;
            if zip_bytes[name_start..name_start + name_len] == *link_path.as_bytes() {
                let symlink_mode: u32 = 0o120777 << 16;
                zip_bytes[offset + 38..offset + 42].copy_from_slice(&symlink_mode.to_le_bytes());
                patched = true;
            }
            offset = name_start + name_len + extra_len + comment_len;
        }
        assert!(patched, "symlink entry must be in central directory");
        fs::write(&link_archive, zip_bytes).expect("write patched symlink archive");
        let error = service
            .inspect_project_archive(&link_archive.display().to_string())
            .expect_err("symlink must be rejected");
        assert!(
            error.to_string().contains("symbolic link"),
            "unexpected error: {error}"
        );

        let mut oversized_manifest = manifest.clone();
        oversized_manifest.entries.push(ProjectArchiveEntry {
            path: "assets/large.bin".to_string(),
            sha256: sha256_hex(b""),
            bytes: MAX_ARCHIVE_ENTRY_BYTES + 1,
        });
        let oversized = dir.path().join("oversized.coauthorarchive");
        write_archive(&oversized, &oversized_manifest, &entries, &[]);
        let error = service
            .inspect_project_archive(&oversized.display().to_string())
            .expect_err("oversized archive must be rejected");
        assert!(
            error.to_string().contains("per-file size limit"),
            "unexpected error: {error}"
        );
    }

    #[test]
    fn docx_export_uses_committed_chapters() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service =
            ProjectService::new(dir.path().join("app-data"), "0.1.0-test").expect("service");
        let project = service
            .create_project(CreateProjectInput {
                parent_directory: dir.path().display().to_string(),
                name: "Docx Test".to_string(),
            })
            .expect("create");
        let book = service
            .with_session(|session| {
                session.create_book(CreateBookInput {
                    title: "Book One".into(),
                })
            })
            .expect("book");
        let document = service
            .with_session(|session| {
                session.create_document(CreateDocumentInput {
                    book_id: book.id,
                    parent_id: None,
                    kind: "chapter".to_string(),
                    title: "The Salt Road".to_string(),
                })
            })
            .expect("document");
        let content = serde_json::json!({
            "type": "doc",
            "content": [
                { "type": "heading", "attrs": { "level": 2 }, "content": [{ "type": "text", "text": "Scene One" }] },
                { "type": "paragraph", "content": [{ "type": "text", "text": "The tide " }, { "type": "text", "text": "went out", "marks": [{ "type": "bold" }] }] }
            ]
        })
        .to_string();
        service
            .with_session(|session| {
                let loaded = session.load_document(&document.id)?;
                session.commit_revision(CommitRevisionInput {
                    document_id: document.id.clone(),
                    content_json: content,
                    base_revision_id: loaded.revision_id,
                    reason: "manual".to_string(),
                })?;
                session.export_project(ExportProjectInput {
                    format: "docx".to_string(),
                })
            })
            .expect("export docx");
        let export_dir = dir.path().join(&project.path).join("exports");
        let mut found = None;
        for entry in fs::read_dir(export_dir).expect("exports") {
            let path = entry.expect("entry").path();
            if path.extension().and_then(|value| value.to_str()) == Some("docx") {
                found = Some(path);
            }
        }
        let bytes = fs::read(found.expect("docx file")).expect("read docx");
        let (blocks, _) = crate::infrastructure::docx::parse_docx(&bytes).expect("valid docx");
        let text = blocks
            .iter()
            .map(|block| format!("{block:?}"))
            .collect::<Vec<_>>()
            .join(" ");
        assert!(text.contains("Book One"));
        assert!(text.contains("The Salt Road"));
        assert!(text.contains("went out"));
    }
}

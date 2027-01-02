use std::fs;
use std::path::{Path, PathBuf};

use rusqlite::params;

use crate::application::project_service::ProjectSession;
use crate::domain::document_formats::{
    Block, CONVERTER_VERSION, MAX_IMPORT_BYTES, SourceFormat, blocks_to_document,
    document_headings, parse_markdown, parse_text, push_warning, render_markdown, render_text,
};
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::ImportId;
use crate::domain::manuscript::{normalize_content_json, validate_document_title};
use crate::domain::project::now_rfc3339;
use crate::dto::{
    CommitRevisionInput, CreateBookInput, CreateDocumentInput, ExportProjectInput, ExportResult,
    ImportManuscriptInput, ImportPreview, ImportResult,
};
use crate::infrastructure::docx_writer::write_docx;
use crate::infrastructure::epub_writer::write_epub;
use crate::infrastructure::filesystem::{atomic_write, sha256_hex};
use crate::infrastructure::pdf_writer::write_pdf;
use crate::infrastructure::revision_store::read_revision;

struct SourceFile {
    path: PathBuf,
    bytes: Vec<u8>,
}

impl ProjectSession {
    pub fn preview_import(&self, path: &str) -> CoreResult<ImportPreview> {
        let source = read_source(path)?;
        let format = source_format(&source.path)?;
        let (blocks, warnings) = parse_source(format, &source.bytes)?;
        let document = blocks_to_document(&blocks);
        let normalized = normalize_content_json(&serde_json::to_string(&document)?)?;

        Ok(ImportPreview {
            path: source.path.display().to_string(),
            format: format.as_str().to_string(),
            title: title_from_path(&source.path)?,
            headings: document_headings(&document),
            word_count: normalized.word_count,
            warnings,
        })
    }

    pub fn import_manuscript(&self, input: ImportManuscriptInput) -> CoreResult<ImportResult> {
        let source = read_source(&input.path)?;
        let format = source_format(&source.path)?;
        let (blocks, warnings) = parse_source(format, &source.bytes)?;
        let document = blocks_to_document(&blocks);
        let normalized = normalize_content_json(&serde_json::to_string(&document)?)?;
        let title = match input.title.as_deref().map(str::trim) {
            Some(title) if !title.is_empty() => validate_document_title(title)?,
            _ => title_from_path(&source.path)?,
        };

        let book_id = match input.book_id {
            Some(book_id) => book_id,
            None => self.ensure_book()?,
        };

        let import_id = ImportId::new().to_string();
        let extension = source
            .path
            .extension()
            .and_then(|value| value.to_str())
            .unwrap_or("txt")
            .to_ascii_lowercase();
        let relative_source = format!("imports/{import_id}/source.{extension}");
        let source_copy = self.paths.root.join(&relative_source);
        atomic_write(&source_copy, &source.bytes)?;

        let summary = self.create_document(CreateDocumentInput {
            book_id,
            parent_id: None,
            kind: "chapter".to_string(),
            title,
        })?;

        let revision = match self.commit_revision(CommitRevisionInput {
            document_id: summary.id.clone(),
            content_json: normalized.json,
            base_revision_id: None,
            reason: "import".to_string(),
        }) {
            Ok(revision) => revision,
            Err(error) => {
                let _ = self.database.with_writer(|connection| {
                    connection
                        .execute("DELETE FROM documents WHERE id = ?1;", params![summary.id])?;
                    Ok(())
                });
                let _ = fs::remove_dir_all(self.paths.imports.join(&import_id));
                return Err(error);
            }
        };

        let source_hash = sha256_hex(&source.bytes);
        self.database.with_writer(|connection| {
            connection.execute(
                "INSERT INTO imports
                    (id, project_id, document_id, source_path, source_format,
                     source_hash, converter_version, warnings_json, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9);",
                params![
                    import_id,
                    self.manifest.project_id.to_string(),
                    summary.id,
                    relative_source,
                    format.as_str(),
                    source_hash,
                    CONVERTER_VERSION,
                    serde_json::to_string(&warnings)?,
                    now_rfc3339(),
                ],
            )?;
            Ok(())
        })?;

        let _ = self.record_audit(
            "document.imported",
            Some("document"),
            Some(&summary.id),
            serde_json::json!({
                "importId": import_id,
                "format": format.as_str(),
                "sourceHash": source_hash,
                "wordCount": normalized.word_count,
                "warnings": warnings,
            }),
        );

        Ok(ImportResult {
            document: summary,
            revision,
            source_copy_path: relative_source,
            format: format.as_str().to_string(),
            word_count: normalized.word_count,
            warnings,
        })
    }

    pub fn export_project(&self, input: ExportProjectInput) -> CoreResult<ExportResult> {
        let format = input.format.as_str();
        if !matches!(format, "markdown" | "text" | "docx" | "pdf" | "epub") {
            return Err(CoreError::Validation(
                "Export format must be markdown, text, docx, pdf, or epub.".to_string(),
            ));
        }
        let project_id = self.manifest.project_id.to_string();

        let rows = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT b.title, d.title, d.current_revision_id, r.storage_path, d.id, r.created_at
                 FROM documents d
                 JOIN books b ON b.id = d.book_id
                 JOIN revisions r ON r.id = d.current_revision_id
                 WHERE d.project_id = ?1 AND d.status = 'active'
                   AND d.current_revision_id IS NOT NULL
                 ORDER BY b.position ASC, b.title ASC, d.position ASC, d.title ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, String>(3)?,
                        row.get::<_, String>(4)?,
                        row.get::<_, String>(5)?,
                    ))
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;

        if rows.is_empty() {
            return Err(CoreError::Validation(
                "This project has no committed chapters to export.".to_string(),
            ));
        }

        let mut output = String::new();
        let mut chapters: Vec<(String, String, serde_json::Value)> = Vec::new();
        let mut warnings = Vec::new();
        let mut previous_book = String::new();
        let mut document_count = 0u32;
        let mut word_count = 0u32;
        let mut revision_ids = Vec::new();
        let mut latest_modified = String::new();

        for (
            book_title,
            document_title,
            revision_id,
            storage_path,
            document_id,
            revision_created_at,
        ) in &rows
        {
            let envelope = read_revision(&self.paths, storage_path, document_id)?;
            if matches!(format, "docx" | "pdf" | "epub") {
                chapters.push((
                    book_title.clone(),
                    document_title.clone(),
                    envelope.content.clone(),
                ));
                if *revision_created_at > latest_modified {
                    latest_modified.clone_from(revision_created_at);
                }
            } else {
                if *book_title != previous_book {
                    if format == "markdown" {
                        output.push_str(&format!("# {}\n\n", escape_heading(book_title)));
                    } else {
                        output.push_str(&format!("{}\n\n", book_title.trim()));
                    }
                    previous_book.clone_from(book_title);
                }
                if format == "markdown" {
                    output.push_str(&format!("## {}\n\n", escape_heading(document_title)));
                    let (body, mut body_warnings) = render_markdown(&envelope.content);
                    output.push_str(&body);
                    for warning in body_warnings.drain(..) {
                        push_warning(&mut warnings, warning);
                    }
                } else {
                    output.push_str(&format!("{}\n\n", document_title.trim()));
                    let (body, mut body_warnings) = render_text(&envelope.content);
                    output.push_str(&body);
                    for warning in body_warnings.drain(..) {
                        push_warning(&mut warnings, warning);
                    }
                }
                output.push('\n');
            }
            document_count = document_count.saturating_add(1);
            word_count = word_count.saturating_add(envelope.word_count);
            revision_ids.push(revision_id.clone());
        }

        let output_bytes = match format {
            "docx" => {
                let (bytes, docx_warnings) = write_docx(&chapters)?;
                for warning in docx_warnings {
                    push_warning(&mut warnings, warning);
                }
                bytes
            }
            "pdf" => {
                let settings = self.get_publication_settings()?;
                let (bytes, pdf_warnings) = write_pdf(&chapters, &settings)?;
                for warning in pdf_warnings {
                    push_warning(&mut warnings, warning);
                }
                bytes
            }
            "epub" => {
                let settings = self.get_publication_settings()?;
                let (bytes, epub_warnings) =
                    write_epub(&chapters, &settings, &latest_modified, &project_id)?;
                for warning in epub_warnings {
                    push_warning(&mut warnings, warning);
                }
                bytes
            }
            _ => output.into_bytes(),
        };

        fs::create_dir_all(&self.paths.exports)?;
        let extension = match format {
            "markdown" => "md",
            "docx" => "docx",
            "pdf" => "pdf",
            "epub" => "epub",
            _ => "txt",
        };
        let timestamp = time::OffsetDateTime::now_utc().unix_timestamp();
        let suffix = ImportId::new().to_string();
        let file_name = format!(
            "{}-{timestamp}-{}.{extension}",
            slug(&self.manifest.name),
            &suffix[..8]
        );
        let target = self.paths.exports.join(&file_name);
        let staging = self
            .paths
            .exports
            .join(format!(".staging-{}.tmp", ImportId::new()));
        atomic_write(&staging, &output_bytes)?;
        fs::rename(&staging, &target).map_err(|error| {
            let _ = fs::remove_file(&staging);
            CoreError::Io(error)
        })?;

        let export_hash = sha256_hex(&output_bytes);
        let relative_path = format!("exports/{file_name}");
        let _ = self.record_audit(
            "project.exported",
            Some("project"),
            Some(&project_id),
            serde_json::json!({
                "path": relative_path,
                "format": format,
                "documentCount": document_count,
                "wordCount": word_count,
                "contentHash": export_hash,
                "revisions": revision_ids,
            }),
        );

        Ok(ExportResult {
            path: relative_path,
            format: format.to_string(),
            document_count,
            word_count,
            warnings,
        })
    }

    fn ensure_book(&self) -> CoreResult<String> {
        let project_id = self.manifest.project_id.to_string();
        let existing: Option<String> = self.database.with_reader(|connection| {
            let id: Option<String> = connection
                .query_row(
                    "SELECT id FROM books WHERE project_id = ?1
                     ORDER BY position ASC, title ASC LIMIT 1;",
                    params![project_id],
                    |row| row.get(0),
                )
                .ok();
            Ok(id)
        })?;
        match existing {
            Some(id) => Ok(id),
            None => Ok(self
                .create_book(CreateBookInput {
                    title: "Book One".to_string(),
                })?
                .id),
        }
    }
}

fn read_source(path: &str) -> CoreResult<SourceFile> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err(CoreError::Validation(
            "Choose a file to import.".to_string(),
        ));
    }
    let path = dunce::canonicalize(PathBuf::from(trimmed))
        .map_err(|_| CoreError::Validation("That import file could not be found.".to_string()))?;
    if !path.is_file() {
        return Err(CoreError::Validation(
            "The import path is not a file.".to_string(),
        ));
    }
    let metadata = fs::metadata(&path)?;
    if metadata.len() > MAX_IMPORT_BYTES {
        return Err(CoreError::Validation(
            "That file is larger than the 64 MB import limit.".to_string(),
        ));
    }
    let bytes = fs::read(&path)?;
    Ok(SourceFile { path, bytes })
}

fn parse_source(format: SourceFormat, bytes: &[u8]) -> CoreResult<(Vec<Block>, Vec<String>)> {
    match format {
        SourceFormat::Text => {
            let text = std::str::from_utf8(bytes).map_err(|_| {
                CoreError::Validation("The text file is not valid UTF-8.".to_string())
            })?;
            Ok(parse_text(text))
        }
        SourceFormat::Markdown => {
            let text = std::str::from_utf8(bytes).map_err(|_| {
                CoreError::Validation("The Markdown file is not valid UTF-8.".to_string())
            })?;
            Ok(parse_markdown(text))
        }
        SourceFormat::Docx => crate::infrastructure::docx::parse_docx(bytes),
    }
}

fn source_format(path: &Path) -> CoreResult<SourceFormat> {
    SourceFormat::from_path(path).ok_or_else(|| {
        CoreError::Validation(
            "Choose a .txt, .md, .markdown, or .docx manuscript file.".to_string(),
        )
    })
}

fn title_from_path(path: &Path) -> CoreResult<String> {
    let stem = path
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("Imported manuscript");
    validate_document_title(&stem.replace(['_', '-'], " "))
}

fn slug(name: &str) -> String {
    let mut slug = String::new();
    for character in name.chars() {
        if character.is_ascii_alphanumeric() {
            slug.push(character.to_ascii_lowercase());
        } else if (character.is_whitespace() || character == '-') && !slug.ends_with('-') {
            slug.push('-');
        }
    }
    let slug = slug.trim_matches('-').to_string();
    if slug.is_empty() {
        "manuscript".to_string()
    } else {
        slug
    }
}

fn escape_heading(text: &str) -> String {
    text.replace('\n', " ").trim().to_string()
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::io::{Cursor, Write};
    use std::path::Path;

    use zip::ZipWriter;
    use zip::write::SimpleFileOptions;

    use crate::application::ProjectService;
    use crate::dto::{
        CreateBookInput, CreateDocumentInput, CreateProjectInput, ExportProjectInput,
        ImportManuscriptInput, SaveDraftInput,
    };

    fn setup(directory: &Path) -> ProjectService {
        let service =
            ProjectService::new(directory.join("app-data"), "0.1.0-test").expect("service");
        service
            .create_project(CreateProjectInput {
                parent_directory: directory.display().to_string(),
                name: "Import Tests".to_string(),
            })
            .expect("create project");
        service
    }

    #[test]
    fn imports_markdown_and_keeps_the_original_source() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service = setup(dir.path());
        let source = dir.path().join("salt-road.md");
        fs::write(
            &source,
            "# The Salt Road\n\nThe tide went out *at dawn*.\n\n---\n",
        )
        .expect("write source");

        let preview = service
            .with_session(|session| session.preview_import(&source.display().to_string()))
            .expect("preview");
        assert_eq!(preview.format, "markdown");
        assert_eq!(preview.headings, vec!["The Salt Road"]);
        assert_eq!(preview.word_count, 9);

        let result = service
            .with_session(|session| {
                session.import_manuscript(ImportManuscriptInput {
                    path: source.display().to_string(),
                    book_id: None,
                    title: Some("The Salt Road".to_string()),
                })
            })
            .expect("import");
        assert_eq!(result.format, "markdown");
        assert_eq!(result.revision.reason, "import");
        let copy = service
            .with_session(|session| Ok(session.paths.root.join(&result.source_copy_path)))
            .expect("path");
        assert_eq!(
            fs::read(&copy).expect("source copy"),
            fs::read(&source).expect("source")
        );
        assert!(result.warnings.is_empty());

        let loaded = service
            .with_session(|session| session.load_document(&result.document.id))
            .expect("load");
        assert_eq!(loaded.word_count, 9);
        assert!(loaded.content_json.contains("at dawn"));
    }

    #[test]
    fn import_failure_leaves_no_document_or_source_copy() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service = setup(dir.path());
        let source = dir.path().join("broken.docx");
        fs::write(&source, b"this is not a zip").expect("write");

        let error = service
            .with_session(|session| {
                session.import_manuscript(ImportManuscriptInput {
                    path: source.display().to_string(),
                    book_id: None,
                    title: None,
                })
            })
            .expect_err("malformed docx must fail");
        assert_eq!(error.code(), "validation_error");

        let workspace = service
            .with_session(|session| session.workspace())
            .expect("workspace");
        assert!(workspace.documents.is_empty());

        let imports = service
            .with_session(|session| Ok(session.paths.imports.clone()))
            .expect("imports dir");
        let entries = fs::read_dir(imports)
            .expect("read imports")
            .collect::<Result<Vec<_>, _>>()
            .expect("entries");
        assert!(entries.is_empty());
    }

    #[test]
    fn export_uses_committed_revisions_only() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service = setup(dir.path());
        let book = service
            .with_session(|session| {
                session.create_book(CreateBookInput {
                    title: "Book One".to_string(),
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
            "content": [{ "type": "paragraph", "content": [
                { "type": "text", "text": "The committed tide." }
            ]}]
        })
        .to_string();
        service
            .with_session(|session| {
                let loaded = session.load_document(&document.id)?;
                session.commit_revision(crate::dto::CommitRevisionInput {
                    document_id: document.id.clone(),
                    content_json: content,
                    base_revision_id: loaded.revision_id,
                    reason: "manual".to_string(),
                })
            })
            .expect("commit");
        service
            .with_session(|session| {
                session.save_draft(SaveDraftInput {
                    document_id: document.id.clone(),
                    content_json: serde_json::json!({
                        "type": "doc",
                        "content": [{ "type": "paragraph", "content": [
                            { "type": "text", "text": "An uncommitted draft." }
                        ]}]
                    })
                    .to_string(),
                    base_revision_id: None,
                })
            })
            .expect("draft");

        let exported = service
            .with_session(|session| {
                session.export_project(ExportProjectInput {
                    format: "markdown".to_string(),
                })
            })
            .expect("export");
        let path = service
            .with_session(|session| Ok(session.paths.root.join(&exported.path)))
            .expect("path");
        let text = fs::read_to_string(path).expect("read export");
        assert!(text.contains("# Book One"));
        assert!(text.contains("## The Salt Road"));
        assert!(text.contains("The committed tide."));
        assert!(!text.contains("An uncommitted draft."));
        assert_eq!(exported.document_count, 1);
    }

    #[test]
    fn imports_docx_headings_and_emphasis() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service = setup(dir.path());
        let source = dir.path().join("salt-road.docx");
        fs::write(&source, docx_bytes()).expect("write docx");

        let preview = service
            .with_session(|session| session.preview_import(&source.display().to_string()))
            .expect("preview docx");
        assert_eq!(preview.format, "docx");
        assert_eq!(preview.headings, vec!["The Salt Road"]);

        let result = service
            .with_session(|session| {
                session.import_manuscript(ImportManuscriptInput {
                    path: source.display().to_string(),
                    book_id: None,
                    title: None,
                })
            })
            .expect("import docx");
        assert_eq!(result.format, "docx");
        assert_eq!(result.revision.reason, "import");
        let loaded = service
            .with_session(|session| session.load_document(&result.document.id))
            .expect("load");
        assert!(loaded.content_json.contains("The Salt Road"));
        assert!(loaded.content_json.contains("\"bold\""));
    }

    #[test]
    fn export_reimport_round_trip_preserves_structure_within_tolerance() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service = setup(dir.path());
        let source = dir.path().join("salt-road.md");
        fs::write(
            &source,
            "# The Salt Road\n\nThe tide went out *at dawn*.\n\n---\n",
        )
        .expect("write source");
        let imported = service
            .with_session(|session| {
                session.import_manuscript(ImportManuscriptInput {
                    path: source.display().to_string(),
                    book_id: None,
                    title: Some("The Salt Road".to_string()),
                })
            })
            .expect("import");

        let exported = service
            .with_session(|session| {
                session.export_project(ExportProjectInput {
                    format: "markdown".to_string(),
                })
            })
            .expect("export");
        let exported_path = service
            .with_session(|session| Ok(session.paths.root.join(&exported.path)))
            .expect("export path");

        let round_trip = service
            .with_session(|session| {
                session.import_manuscript(ImportManuscriptInput {
                    path: exported_path.display().to_string(),
                    book_id: None,
                    title: Some("Round Trip".to_string()),
                })
            })
            .expect("re-import");
        let loaded = service
            .with_session(|session| session.load_document(&round_trip.document.id))
            .expect("load round trip");
        // The export adds book and chapter headings, so a small word-count
        // difference is expected and declared here.
        let difference = loaded.word_count.abs_diff(imported.word_count);
        assert!(difference <= 6, "word count differed by {difference}");
        assert!(loaded.content_json.contains("The Salt Road"));
        assert!(loaded.content_json.contains("horizontalRule"));
        assert!(loaded.content_json.contains("\"italic\""));
    }

    #[test]
    fn rejects_unsupported_extensions() {
        let dir = tempfile::tempdir().expect("temp dir");
        let service = setup(dir.path());
        let source = dir.path().join("notes.epub");
        fs::write(&source, b"data").expect("write");
        let error = service
            .with_session(|session| session.preview_import(&source.display().to_string()))
            .expect_err("unsupported format");
        assert_eq!(error.code(), "validation_error");
    }

    fn docx_bytes() -> Vec<u8> {
        let xml = r#"<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>The Salt Road</w:t></w:r></w:p>
    <w:p><w:r><w:t>The tide </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>went out</w:t></w:r><w:r><w:t> at dawn.</w:t></w:r></w:p>
  </w:body>
</w:document>"#;
        let mut buffer = Cursor::new(Vec::new());
        {
            let mut writer = ZipWriter::new(&mut buffer);
            writer
                .start_file("word/document.xml", SimpleFileOptions::default())
                .expect("start document");
            writer.write_all(xml.as_bytes()).expect("write xml");
            writer.finish().expect("finish zip");
        }
        buffer.into_inner()
    }
}

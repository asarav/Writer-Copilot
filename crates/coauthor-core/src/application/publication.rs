use rusqlite::{OptionalExtension, params};

use crate::application::project_service::ProjectSession;
use crate::domain::error::CoreResult;
use crate::domain::project::now_rfc3339;
use crate::domain::publication::{
    TrimSize, collect_publication_warnings, document_is_empty, page_metrics,
    validate_body_font_size, validate_line_height, validate_publication_about_author,
    validate_publication_acknowledgments, validate_publication_author,
    validate_publication_dedication, validate_publication_language, validate_publication_publisher,
    validate_publication_rights, validate_publication_title,
};
use crate::dto::{
    HealthStatus, PublicationPreflight, PublicationPreflightCheck, PublicationSettings,
    SavePublicationSettingsInput,
};
use crate::infrastructure::revision_store::read_revision;

fn check(
    id: &str,
    label: &str,
    status: HealthStatus,
    detail: impl Into<String>,
) -> PublicationPreflightCheck {
    PublicationPreflightCheck {
        id: id.to_string(),
        label: label.to_string(),
        status,
        detail: detail.into(),
    }
}

fn count_label(count: u32, singular: &str, plural: &str) -> String {
    if count == 1 {
        format!("1 {singular}")
    } else {
        format!("{count} {plural}")
    }
}

impl ProjectSession {
    /// Returns saved publication settings, or deterministic defaults derived
    /// from the project manifest when nothing has been saved yet.
    pub fn get_publication_settings(&self) -> CoreResult<PublicationSettings> {
        let project_id = self.manifest.project_id.to_string();
        let row = self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT title, author, language, publisher, rights, trim_size,
                            body_font_size, line_height, dedication, acknowledgments,
                            about_author, include_table_of_contents, updated_at
                     FROM publication_settings
                     WHERE project_id = ?1;",
                    params![project_id],
                    |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, String>(2)?,
                            row.get::<_, String>(3)?,
                            row.get::<_, String>(4)?,
                            row.get::<_, String>(5)?,
                            row.get::<_, u32>(6)?,
                            row.get::<_, u32>(7)?,
                            row.get::<_, String>(8)?,
                            row.get::<_, String>(9)?,
                            row.get::<_, String>(10)?,
                            row.get::<_, bool>(11)?,
                            row.get::<_, String>(12)?,
                        ))
                    },
                )
                .optional()?;
            Ok(row)
        })?;

        Ok(match row {
            Some((
                title,
                author,
                language,
                publisher,
                rights,
                trim_size,
                body_font_size,
                line_height,
                dedication,
                acknowledgments,
                about_author,
                include_table_of_contents,
                updated_at,
            )) => PublicationSettings {
                title,
                author,
                language,
                publisher,
                rights,
                trim_size: TrimSize::parse(&trim_size).unwrap_or(TrimSize::Trade),
                body_font_size,
                line_height,
                dedication,
                acknowledgments,
                about_author,
                include_table_of_contents,
                updated_at,
            },
            None => PublicationSettings {
                title: self.manifest.name.clone(),
                author: String::new(),
                language: "en".to_string(),
                publisher: String::new(),
                rights: String::new(),
                trim_size: TrimSize::Trade,
                body_font_size: 11,
                line_height: 150,
                dedication: String::new(),
                acknowledgments: String::new(),
                about_author: String::new(),
                include_table_of_contents: true,
                updated_at: String::new(),
            },
        })
    }

    pub fn save_publication_settings(
        &self,
        input: SavePublicationSettingsInput,
    ) -> CoreResult<PublicationSettings> {
        let title = validate_publication_title(&input.title)?;
        let author = validate_publication_author(&input.author)?;
        let language = validate_publication_language(&input.language)?;
        let publisher = validate_publication_publisher(&input.publisher)?;
        let rights = validate_publication_rights(&input.rights)?;
        let dedication = validate_publication_dedication(&input.dedication)?;
        let acknowledgments = validate_publication_acknowledgments(&input.acknowledgments)?;
        let about_author = validate_publication_about_author(&input.about_author)?;
        let body_font_size = validate_body_font_size(input.body_font_size)?;
        let line_height = validate_line_height(input.line_height)?;
        let include_table_of_contents = input.include_table_of_contents;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();

        self.database.with_writer(|connection| {
            connection.execute(
                "INSERT INTO publication_settings
                    (project_id, title, author, language, publisher, rights, trim_size,
                     body_font_size, line_height, dedication, acknowledgments, about_author,
                     include_table_of_contents, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
                 ON CONFLICT(project_id) DO UPDATE SET
                    title = excluded.title,
                    author = excluded.author,
                    language = excluded.language,
                    publisher = excluded.publisher,
                    rights = excluded.rights,
                    trim_size = excluded.trim_size,
                    body_font_size = excluded.body_font_size,
                    line_height = excluded.line_height,
                    dedication = excluded.dedication,
                    acknowledgments = excluded.acknowledgments,
                    about_author = excluded.about_author,
                    include_table_of_contents = excluded.include_table_of_contents,
                    updated_at = excluded.updated_at;",
                params![
                    &project_id,
                    &title,
                    &author,
                    &language,
                    &publisher,
                    &rights,
                    input.trim_size.as_str(),
                    body_font_size,
                    line_height,
                    &dedication,
                    &acknowledgments,
                    &about_author,
                    include_table_of_contents,
                    &now,
                ],
            )?;
            Ok(())
        })?;

        let _ = self.record_audit(
            "publication.settings_updated",
            Some("publication_settings"),
            Some(&project_id),
            serde_json::json!({
                "trimSize": input.trim_size.as_str(),
                "bodyFontSize": body_font_size,
                "lineHeight": line_height,
                "language": language,
                "hasAuthor": !author.is_empty(),
                "hasPublisher": !publisher.is_empty(),
                "hasRights": !rights.is_empty(),
                "hasDedication": !dedication.is_empty(),
                "hasAcknowledgments": !acknowledgments.is_empty(),
                "hasAboutAuthor": !about_author.is_empty(),
                "includeTableOfContents": include_table_of_contents,
            }),
        );

        Ok(PublicationSettings {
            title,
            author,
            language,
            publisher,
            rights,
            trim_size: input.trim_size,
            body_font_size,
            line_height,
            dedication,
            acknowledgments,
            about_author,
            include_table_of_contents,
            updated_at: now,
        })
    }

    /// Builds the read-only preflight report for PDF and EPUB export from
    /// committed revisions only. Warnings do not block export; missing
    /// committed chapters do.
    pub fn get_publication_preflight(&self) -> CoreResult<PublicationPreflight> {
        let project_id = self.manifest.project_id.to_string();
        let settings = self.get_publication_settings()?;
        let rows = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT b.title, d.title, r.storage_path, d.id, r.word_count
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
                        row.get::<_, u32>(4)?,
                    ))
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        let uncommitted: u32 = self.database.with_reader(|connection| {
            let count: i64 = connection.query_row(
                "SELECT COUNT(*) FROM documents
                 WHERE project_id = ?1 AND status = 'active'
                   AND current_revision_id IS NULL;",
                params![project_id],
                |row| row.get(0),
            )?;
            Ok(count.max(0) as u32)
        })?;

        let mut empty_chapters = 0u32;
        let mut recovery_drafts = 0u32;
        let mut formatting_warnings: Vec<String> = Vec::new();
        let mut chapter_word_counts: Vec<u32> = Vec::new();
        for (_, _, storage_path, document_id, word_count) in &rows {
            let envelope = read_revision(&self.paths, storage_path, document_id)?;
            if document_is_empty(&envelope.content) {
                empty_chapters += 1;
            }
            collect_publication_warnings(&envelope.content, true, &mut formatting_warnings);
            chapter_word_counts.push(*word_count);
            if self
                .paths
                .recovery
                .join(format!("{document_id}.json"))
                .is_file()
            {
                recovery_drafts += 1;
            }
        }
        let chapter_count = rows.len() as u32;
        let word_count: u32 = chapter_word_counts.iter().sum();

        let metrics = page_metrics(settings.trim_size);
        let usable_width = metrics.content_width;
        let usable_height = metrics.content_height;
        let leading = settings.body_font_size as f32 * settings.line_height as f32 / 100.0;
        let lines_per_page = (usable_height / leading).floor().max(1.0);
        let chars_per_line = (usable_width / (settings.body_font_size as f32 * 0.48))
            .floor()
            .max(10.0);
        let words_per_page = (lines_per_page * (chars_per_line / 6.0)).floor().max(1.0);
        let mut estimated_pages = 1.0f32; // title page
        if settings.include_table_of_contents {
            estimated_pages += 1.0;
        }
        if !settings.dedication.is_empty() {
            estimated_pages += 1.0;
        }
        if !settings.acknowledgments.is_empty() {
            estimated_pages += 1.0;
        }
        if !settings.about_author.is_empty() {
            estimated_pages += 1.0;
        }
        for chapter_words in &chapter_word_counts {
            estimated_pages += ((*chapter_words as f32) / words_per_page).ceil().max(1.0);
        }
        let estimated_pages = estimated_pages.round().max(1.0) as u32;

        let mut checks = Vec::new();
        checks.push(if chapter_count == 0 {
            check(
                "chapters",
                "Committed chapters",
                HealthStatus::Error,
                "This project has no committed chapters to export.",
            )
        } else {
            check(
                "chapters",
                "Committed chapters",
                HealthStatus::Ok,
                format!(
                    "{} in reading order.",
                    count_label(chapter_count, "committed chapter", "committed chapters")
                ),
            )
        });
        checks.push(if chapter_count == 0 {
            check(
                "chapter_text",
                "Chapter text",
                HealthStatus::Ok,
                "Nothing to check yet.",
            )
        } else if empty_chapters > 0 {
            check(
                "chapter_text",
                "Chapter text",
                HealthStatus::Warning,
                format!(
                    "{} with no text will export as a title-only page.",
                    count_label(empty_chapters, "committed chapter", "committed chapters")
                ),
            )
        } else {
            check(
                "chapter_text",
                "Chapter text",
                HealthStatus::Ok,
                "Every committed chapter has text.",
            )
        });
        checks.push(if uncommitted > 0 {
            let detail = if uncommitted == 1 {
                "1 active document has no committed revision and will be skipped. Commit it before export.".to_string()
            } else {
                format!("{uncommitted} active documents have no committed revision and will be skipped. Commit them before export.")
            };
            check(
                "uncommitted",
                "Uncommitted chapters",
                HealthStatus::Warning,
                detail,
            )
        } else {
            check(
                "uncommitted",
                "Uncommitted chapters",
                HealthStatus::Ok,
                "Every active chapter has a committed revision.",
            )
        });
        checks.push(if recovery_drafts > 0 {
            let detail = if recovery_drafts == 1 {
                "1 chapter has an unsaved recovery draft. Export uses the last committed revision.".to_string()
            } else {
                format!("{recovery_drafts} chapters have an unsaved recovery draft. Export uses the last committed revision.")
            };
            check(
                "recovery_drafts",
                "Unsaved recovery drafts",
                HealthStatus::Warning,
                detail,
            )
        } else {
            check(
                "recovery_drafts",
                "Unsaved recovery drafts",
                HealthStatus::Ok,
                "No unsaved recovery drafts found.",
            )
        });
        checks.push(if settings.author.trim().is_empty() {
            check(
                "author",
                "Author metadata",
                HealthStatus::Warning,
                "Add an author name for the PDF title page and EPUB metadata.",
            )
        } else {
            check(
                "author",
                "Author metadata",
                HealthStatus::Ok,
                "Author name is set.",
            )
        });
        checks.push(check(
            "metadata",
            "Publication metadata",
            HealthStatus::Ok,
            format!(
                "Language {}. Publisher {}. Rights notice {}.",
                settings.language,
                if settings.publisher.trim().is_empty() {
                    "not set"
                } else {
                    "set"
                },
                if settings.rights.trim().is_empty() {
                    "not set"
                } else {
                    "set"
                }
            ),
        ));
        checks.push(check(
            "layout",
            "Page setup",
            HealthStatus::Ok,
            format!(
                "{}; {} pt body; {}% line spacing. PDF uses built-in Times fonts; EPUB reflows to the reader's screen.",
                settings.trim_size.label(),
                settings.body_font_size,
                settings.line_height
            ),
        ));
        checks.push(if formatting_warnings.is_empty() {
            check(
                "formatting",
                "Formatting",
                HealthStatus::Ok,
                "Bold, italic, headings, lists, quotes, scene breaks, and code blocks are supported. Links and underlines are kept as plain text.",
            )
        } else {
            check(
                "formatting",
                "Formatting",
                HealthStatus::Warning,
                formatting_warnings.join(" "),
            )
        });
        let mut matter = Vec::new();
        if !settings.dedication.is_empty() {
            matter.push("dedication");
        }
        if !settings.acknowledgments.is_empty() {
            matter.push("acknowledgments");
        }
        if !settings.about_author.is_empty() {
            matter.push("about the author");
        }
        let toc_detail = if settings.include_table_of_contents {
            format!(
                "Table of contents will list {} in reading order.",
                count_label(chapter_count, "committed chapter", "committed chapters")
            )
        } else {
            "Table of contents is turned off.".to_string()
        };
        let matter_detail = if matter.is_empty() {
            "No dedication, acknowledgments, or about the author page set.".to_string()
        } else {
            format!("Included: {}.", matter.join(", "))
        };
        checks.push(check(
            "contents",
            "Contents and book matter",
            HealthStatus::Ok,
            format!("{toc_detail} {matter_detail}"),
        ));
        checks.push(check(
            "length",
            "Length",
            HealthStatus::Ok,
            format!(
                "{}; about {}.",
                count_label(word_count, "word", "words"),
                if estimated_pages == 1 {
                    "1 estimated page".to_string()
                } else {
                    format!("{estimated_pages} estimated pages")
                }
            ),
        ));

        let warning_count = checks
            .iter()
            .filter(|item| item.status == HealthStatus::Warning)
            .count() as u32;
        let error_count = checks
            .iter()
            .filter(|item| item.status == HealthStatus::Error)
            .count() as u32;

        Ok(PublicationPreflight {
            checks,
            chapter_count,
            word_count,
            estimated_pages,
            warning_count,
            error_count,
            can_export: error_count == 0,
        })
    }
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::io::Read;
    use std::path::Path;

    use crate::application::ProjectService;
    use crate::domain::publication::TrimSize;
    use crate::dto::{
        CommitRevisionInput, CreateBookInput, CreateDocumentInput, CreateProjectInput,
        ExportProjectInput, SaveDraftInput, SavePublicationSettingsInput,
    };

    fn setup(directory: &Path) -> (ProjectService, String) {
        let service =
            ProjectService::new(directory.join("app-data"), "0.1.0-test").expect("service");
        service
            .create_project(CreateProjectInput {
                parent_directory: directory.display().to_string(),
                name: "Publication Tests".to_string(),
            })
            .expect("create project");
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
        (service, document.id)
    }

    fn document_json(text: &str) -> String {
        serde_json::json!({
            "type": "doc",
            "content": [
                { "type": "paragraph", "content": [
                    { "type": "text", "text": text }
                ]}
            ]
        })
        .to_string()
    }

    fn commit(service: &ProjectService, document_id: &str, content_json: String) {
        service
            .with_session(|session| {
                let loaded = session.load_document(document_id)?;
                session.commit_revision(CommitRevisionInput {
                    document_id: document_id.to_string(),
                    content_json,
                    base_revision_id: loaded.revision_id,
                    reason: "manual".to_string(),
                })
            })
            .expect("commit");
    }

    fn valid_input() -> SavePublicationSettingsInput {
        SavePublicationSettingsInput {
            title: "The Salt Road".to_string(),
            author: "A. Author".to_string(),
            language: "en-GB".to_string(),
            publisher: "Harbour Press".to_string(),
            rights: "All rights reserved.".to_string(),
            trim_size: TrimSize::A5,
            body_font_size: 12,
            line_height: 160,
            dedication: "For the map makers.".to_string(),
            acknowledgments: "Thanks to the harbour crew.".to_string(),
            about_author: "A. Author writes by the harbour.".to_string(),
            include_table_of_contents: true,
        }
    }

    #[test]
    fn publication_settings_default_and_validate() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, _) = setup(dir.path());
        let defaults = service
            .with_session(|session| session.get_publication_settings())
            .expect("defaults");
        assert_eq!(defaults.title, "Publication Tests");
        assert_eq!(defaults.author, "");
        assert_eq!(defaults.language, "en");
        assert_eq!(defaults.trim_size, TrimSize::Trade);
        assert_eq!(defaults.body_font_size, 11);
        assert_eq!(defaults.line_height, 150);
        assert_eq!(defaults.dedication, "");
        assert_eq!(defaults.acknowledgments, "");
        assert_eq!(defaults.about_author, "");
        assert!(defaults.include_table_of_contents);
        assert_eq!(defaults.updated_at, "");

        for invalid in [
            SavePublicationSettingsInput {
                title: "   ".to_string(),
                ..valid_input()
            },
            SavePublicationSettingsInput {
                language: "english".to_string(),
                ..valid_input()
            },
            SavePublicationSettingsInput {
                body_font_size: 22,
                ..valid_input()
            },
            SavePublicationSettingsInput {
                line_height: 400,
                ..valid_input()
            },
            SavePublicationSettingsInput {
                author: "A\nAuthor".to_string(),
                ..valid_input()
            },
            SavePublicationSettingsInput {
                dedication: "x".repeat(1001),
                ..valid_input()
            },
            SavePublicationSettingsInput {
                acknowledgments: "Bad\u{0007}text".to_string(),
                ..valid_input()
            },
            SavePublicationSettingsInput {
                about_author: "x".repeat(2001),
                ..valid_input()
            },
        ] {
            let error = service
                .with_session(|session| session.save_publication_settings(invalid))
                .expect_err("invalid settings");
            assert_eq!(error.code(), "validation_error");
        }

        let saved = service
            .with_session(|session| session.save_publication_settings(valid_input()))
            .expect("save");
        assert_eq!(saved.title, "The Salt Road");
        assert_eq!(saved.trim_size, TrimSize::A5);
        assert!(!saved.updated_at.is_empty());
        let loaded = service
            .with_session(|session| session.get_publication_settings())
            .expect("load");
        assert_eq!(loaded.title, "The Salt Road");
        assert_eq!(loaded.author, "A. Author");
        assert_eq!(loaded.body_font_size, 12);
        assert_eq!(loaded.line_height, 160);
        assert_eq!(loaded.dedication, "For the map makers.");
        assert_eq!(loaded.acknowledgments, "Thanks to the harbour crew.");
        assert_eq!(loaded.about_author, "A. Author writes by the harbour.");
        assert!(loaded.include_table_of_contents);

        let payloads = service
            .with_session(|session| {
                session.database.with_reader(|connection| {
                    let mut statement = connection.prepare(
                        "SELECT payload_json FROM audit_events
                         WHERE event_type = 'publication.settings_updated';",
                    )?;
                    let rows = statement
                        .query_map([], |row| row.get::<_, String>(0))?
                        .collect::<Result<Vec<_>, _>>()?;
                    Ok(rows)
                })
            })
            .expect("audit payloads");
        assert_eq!(payloads.len(), 1);
        assert!(payloads[0].contains("trimSize"));
        assert!(payloads[0].contains("hasDedication\":true"));
        assert!(payloads[0].contains("includeTableOfContents\":true"));
        assert!(!payloads[0].contains("A. Author"));
        assert!(!payloads[0].contains("The Salt Road"));
        assert!(!payloads[0].contains("For the map makers."));
    }

    #[test]
    fn preflight_requires_committed_chapters_and_reports_warnings() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, document_id) = setup(dir.path());
        let empty = service
            .with_session(|session| session.get_publication_preflight())
            .expect("preflight");
        assert_eq!(empty.chapter_count, 0);
        assert!(!empty.can_export);
        assert_eq!(empty.error_count, 1);
        let chapters = empty
            .checks
            .iter()
            .find(|check| check.id == "chapters")
            .expect("chapters check");
        assert_eq!(chapters.status, crate::dto::HealthStatus::Error);

        commit(&service, &document_id, document_json("The tide went out."));
        let warnings = service
            .with_session(|session| session.get_publication_preflight())
            .expect("preflight");
        assert_eq!(warnings.chapter_count, 1);
        assert_eq!(warnings.word_count, 4);
        assert_eq!(warnings.estimated_pages, 3);
        let contents = warnings
            .checks
            .iter()
            .find(|check| check.id == "contents")
            .expect("contents check");
        assert_eq!(contents.status, crate::dto::HealthStatus::Ok);
        assert_eq!(
            contents.detail,
            "Table of contents will list 1 committed chapter in reading order. No dedication, acknowledgments, or about the author page set."
        );
        assert!(warnings.can_export);
        assert_eq!(warnings.error_count, 0);
        let author = warnings
            .checks
            .iter()
            .find(|check| check.id == "author")
            .expect("author check");
        assert_eq!(author.status, crate::dto::HealthStatus::Warning);
        assert_eq!(warnings.warning_count, 1);

        service
            .with_session(|session| session.save_publication_settings(valid_input()))
            .expect("save");
        let ready = service
            .with_session(|session| session.get_publication_preflight())
            .expect("preflight ready");
        assert_eq!(ready.warning_count, 0);
        assert!(ready.can_export);

        service
            .with_session(|session| {
                session.save_draft(SaveDraftInput {
                    document_id: document_id.clone(),
                    content_json: document_json("An unsaved draft."),
                    base_revision_id: None,
                })
            })
            .expect("draft");
        let drafted = service
            .with_session(|session| session.get_publication_preflight())
            .expect("preflight draft");
        let recovery = drafted
            .checks
            .iter()
            .find(|check| check.id == "recovery_drafts")
            .expect("recovery check");
        assert_eq!(recovery.status, crate::dto::HealthStatus::Warning);
        assert!(recovery.detail.contains("unsaved recovery draft"));
        assert!(drafted.can_export, "warnings must not block export");

        let second = service
            .with_session(|session| {
                session.create_document(CreateDocumentInput {
                    book_id: session.workspace()?.books[0].id.clone(),
                    parent_id: None,
                    kind: "chapter".to_string(),
                    title: "Unwritten".to_string(),
                })
            })
            .expect("second document");
        commit(&service, &second.id, document_json("   "));
        let with_empty = service
            .with_session(|session| session.get_publication_preflight())
            .expect("preflight empty");
        let text_check = with_empty
            .checks
            .iter()
            .find(|check| check.id == "chapter_text")
            .expect("text check");
        assert_eq!(text_check.status, crate::dto::HealthStatus::Warning);
        assert_eq!(with_empty.chapter_count, 2);
    }

    #[test]
    fn exports_pdf_and_epub_from_committed_revisions_only() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, document_id) = setup(dir.path());
        let content = serde_json::json!({
            "type": "doc",
            "content": [
                { "type": "paragraph", "content": [
                    { "type": "text", "text": "The tide went out " },
                    { "type": "text", "text": "at dawn", "marks": [{ "type": "italic" }] },
                    { "type": "text", "text": "." }
                ]},
                { "type": "horizontalRule" },
                { "type": "blockquote", "content": [{ "type": "paragraph", "content": [
                    { "type": "text", "text": "A quoted line." }
                ]}]},
                { "type": "bulletList", "content": [{ "type": "listItem", "content": [
                    { "type": "paragraph", "content": [{ "type": "text", "text": "First item" }] }
                ]}]}
            ]
        })
        .to_string();
        commit(&service, &document_id, content);
        service
            .with_session(|session| {
                session.save_draft(SaveDraftInput {
                    document_id: document_id.clone(),
                    content_json: document_json("Draft words must not export."),
                    base_revision_id: None,
                })
            })
            .expect("draft");
        service
            .with_session(|session| session.save_publication_settings(valid_input()))
            .expect("save settings");

        let pdf = service
            .with_session(|session| {
                session.export_project(ExportProjectInput {
                    format: "pdf".to_string(),
                })
            })
            .expect("export pdf");
        assert_eq!(pdf.format, "pdf");
        assert!(pdf.path.ends_with(".pdf"));
        assert_eq!(pdf.document_count, 1);
        assert!(pdf.warnings.is_empty(), "warnings: {:?}", pdf.warnings);
        let pdf_path = service
            .with_session(|session| Ok(session.paths.root.join(&pdf.path)))
            .expect("pdf path");
        let pdf_bytes = fs::read(&pdf_path).expect("read pdf");
        assert!(pdf_bytes.starts_with(b"%PDF-1.4"));
        let pdf_text = String::from_utf8_lossy(&pdf_bytes);
        assert!(pdf_text.contains("(Salt) Tj"));
        assert!(pdf_text.contains("(Author) Tj"));
        assert!(pdf_text.contains("(Contents) Tj"));
        assert!(pdf_text.contains("(Dedication) Tj"));
        assert!(pdf_text.contains("(Acknowledgments) Tj"));
        assert!(pdf_text.contains("(harbour) Tj"));
        assert!(!pdf_text.contains("Draft"));
        assert!(!pdf_text.contains("words"));

        let epub = service
            .with_session(|session| {
                session.export_project(ExportProjectInput {
                    format: "epub".to_string(),
                })
            })
            .expect("export epub");
        assert_eq!(epub.format, "epub");
        assert!(epub.path.ends_with(".epub"));
        assert!(epub.warnings.is_empty(), "warnings: {:?}", epub.warnings);
        let epub_path = service
            .with_session(|session| Ok(session.paths.root.join(&epub.path)))
            .expect("epub path");
        let epub_bytes = fs::read(&epub_path).expect("read epub");
        assert_eq!(&epub_bytes[..2], b"PK");
        let mut archive = zip::ZipArchive::new(std::io::Cursor::new(&epub_bytes)).expect("zip");
        {
            let mut mimetype = archive.by_name("mimetype").expect("mimetype");
            let mut value = String::new();
            mimetype.read_to_string(&mut value).expect("read");
            assert_eq!(value, "application/epub+zip");
        }
        {
            let mut chapter = archive.by_name("OEBPS/chapter-1.xhtml").expect("chapter");
            let mut value = String::new();
            chapter.read_to_string(&mut value).expect("read");
            assert!(value.contains("<em>at dawn</em>"));
            assert!(value.contains("A quoted line."));
            assert!(!value.contains("Draft words"));
        }
        {
            let mut package = archive.by_name("OEBPS/content.opf").expect("package");
            let mut value = String::new();
            package.read_to_string(&mut value).expect("read");
            assert!(value.contains("<dc:creator>A. Author</dc:creator>"));
            assert!(value.contains("<dc:language>en-GB</dc:language>"));
            assert!(value.contains("urn:coauthor:project:"));
            assert!(value.contains("dcterms:modified"));
        }
        {
            let mut dedication = archive
                .by_name("OEBPS/dedication.xhtml")
                .expect("dedication");
            let mut value = String::new();
            dedication.read_to_string(&mut value).expect("read");
            assert!(value.contains("For the map makers."));
        }
        {
            let mut about = archive
                .by_name("OEBPS/about-author.xhtml")
                .expect("about-author");
            let mut value = String::new();
            about.read_to_string(&mut value).expect("read");
            assert!(value.contains("writes by the harbour"));
        }
        {
            let mut nav = archive.by_name("OEBPS/nav.xhtml").expect("nav");
            let mut value = String::new();
            nav.read_to_string(&mut value).expect("read");
            assert!(value.contains("href=\"dedication.xhtml\""));
            assert!(value.contains("href=\"acknowledgments.xhtml\""));
            assert!(value.contains("href=\"about-author.xhtml\""));
        }

        let error = service
            .with_session(|session| {
                session.export_project(ExportProjectInput {
                    format: "rtf".to_string(),
                })
            })
            .expect_err("unsupported format");
        assert!(
            error
                .to_string()
                .contains("markdown, text, docx, pdf, or epub")
        );
    }
}

//! Minimal deterministic EPUB 3 writer for committed manuscript chapters.
//!
//! The package is built locally with the ZIP stack. It includes a fixed
//! `mimetype` entry, container, package document, navigation document, title
//! page, one XHTML file per chapter, and a small reading stylesheet. No
//! timestamps or generator strings are written except the required
//! `dcterms:modified` value supplied by the caller.

use std::io::{Cursor, Write};

use serde_json::Value;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

use crate::domain::error::{CoreError, CoreResult};
use crate::domain::publication::collect_publication_warnings;
use crate::dto::PublicationSettings;

fn xml_escape(text: &str) -> String {
    let mut output = String::with_capacity(text.len());
    for character in text.chars() {
        match character {
            '&' => output.push_str("&amp;"),
            '<' => output.push_str("&lt;"),
            '>' => output.push_str("&gt;"),
            '"' => output.push_str("&quot;"),
            '\'' => output.push_str("&apos;"),
            c if c.is_control() && !matches!(c, '\n' | '\t') => {}
            c => output.push(c),
        }
    }
    output
}

fn inline_html(node: &Value, force_italic: bool) -> String {
    let node_type = node.get("type").and_then(Value::as_str).unwrap_or_default();
    if node_type == "hardBreak" {
        return "<br/>".to_string();
    }
    if let Some(text) = node.get("text").and_then(Value::as_str) {
        let mut bold = false;
        let mut italic = force_italic;
        if let Some(marks) = node.get("marks").and_then(Value::as_array) {
            for mark in marks {
                match mark.get("type").and_then(Value::as_str) {
                    Some("bold") | Some("strong") => bold = true,
                    Some("italic") | Some("em") => italic = true,
                    _ => {}
                }
            }
        }
        let escaped = xml_escape(text).replace('\n', "<br/>");
        let mut output = escaped;
        if italic {
            output = format!("<em>{output}</em>");
        }
        if bold {
            output = format!("<strong>{output}</strong>");
        }
        return output;
    }
    let mut output = String::new();
    if let Some(children) = node.get("content").and_then(Value::as_array) {
        for child in children {
            output.push_str(&inline_html(child, force_italic));
        }
    }
    output
}

fn blocks_html(blocks: &[Value], first_paragraph: &mut bool, force_italic: bool) -> String {
    let mut output = String::new();
    for block in blocks {
        output.push_str(&block_html(block, first_paragraph, force_italic));
    }
    output
}

fn block_html(node: &Value, first_paragraph: &mut bool, force_italic: bool) -> String {
    let node_type = node.get("type").and_then(Value::as_str).unwrap_or_default();
    match node_type {
        "paragraph" => {
            let inner = inline_html(node, force_italic);
            if inner.trim().is_empty() {
                return String::new();
            }
            let class = if *first_paragraph { "first" } else { "" };
            *first_paragraph = false;
            if class.is_empty() {
                format!("<p>{inner}</p>\n")
            } else {
                format!("<p class=\"first\">{inner}</p>\n")
            }
        }
        "heading" => {
            let level = node
                .get("attrs")
                .and_then(|attrs| attrs.get("level"))
                .and_then(Value::as_u64)
                .unwrap_or(1);
            let tag = if level <= 2 { "h2" } else { "h3" };
            *first_paragraph = true;
            format!("<{tag}>{}</{tag}>\n", inline_html(node, false))
        }
        "blockquote" => {
            let inner = node
                .get("content")
                .and_then(Value::as_array)
                .map(|children| blocks_html(children, first_paragraph, true))
                .unwrap_or_default();
            *first_paragraph = true;
            format!("<blockquote>\n{inner}</blockquote>\n")
        }
        "bulletList" | "orderedList" => {
            let ordered = node_type == "orderedList";
            let tag = if ordered { "ol" } else { "ul" };
            let mut items = String::new();
            if let Some(children) = node.get("content").and_then(Value::as_array) {
                for item in children {
                    let mut inner = String::new();
                    if let Some(blocks) = item.get("content").and_then(Value::as_array) {
                        for block in blocks {
                            let block_type = block
                                .get("type")
                                .and_then(Value::as_str)
                                .unwrap_or_default();
                            if block_type == "paragraph" {
                                inner.push_str(&inline_html(block, false));
                            } else {
                                let mut ignore = false;
                                inner.push_str(&block_html(block, &mut ignore, false));
                            }
                        }
                    }
                    items.push_str(&format!("<li>{inner}</li>\n"));
                }
            }
            *first_paragraph = true;
            format!("<{tag}>\n{items}</{tag}>\n")
        }
        "codeBlock" => {
            let text = crate::domain::document_formats::node_text(node);
            *first_paragraph = true;
            format!("<pre>{}</pre>\n", xml_escape(&text))
        }
        "horizontalRule" => {
            *first_paragraph = true;
            "<p class=\"scene-break\">* * *</p>\n".to_string()
        }
        _ => {
            let text = crate::domain::document_formats::node_text(node);
            if text.trim().is_empty() {
                return String::new();
            }
            *first_paragraph = false;
            format!("<p>{}</p>\n", xml_escape(&text))
        }
    }
}

fn add_file(
    writer: &mut ZipWriter<&mut Cursor<Vec<u8>>>,
    name: &str,
    bytes: &[u8],
    compression: CompressionMethod,
) -> CoreResult<()> {
    let options = SimpleFileOptions::default()
        .compression_method(compression)
        .last_modified_time(zip::DateTime::default());
    writer.start_file(name, options).map_err(|error| {
        CoreError::Validation(format!(
            "The EPUB entry {name} could not be written: {error}"
        ))
    })?;
    writer.write_all(bytes)?;
    Ok(())
}

fn sanitized_modified(value: &str) -> String {
    let prefix: String = value.trim().chars().take(19).collect();
    let bytes = prefix.as_bytes();
    if prefix.chars().count() == 19
        && bytes.get(4) == Some(&b'-')
        && bytes.get(10) == Some(&b'T')
        && prefix
            .chars()
            .all(|character| character.is_ascii_digit() || matches!(character, '-' | 'T' | ':'))
    {
        format!("{prefix}Z")
    } else {
        "2000-01-01T00:00:00Z".to_string()
    }
}

pub fn write_epub(
    chapters: &[(String, String, Value)],
    settings: &PublicationSettings,
    modified: &str,
    project_id: &str,
) -> CoreResult<(Vec<u8>, Vec<String>)> {
    let mut warnings = Vec::new();
    for (_, _, content) in chapters {
        collect_publication_warnings(content, false, &mut warnings);
    }

    let language = xml_escape(&settings.language);
    let title = xml_escape(&settings.title);
    let modified = sanitized_modified(modified);
    let mut chapter_documents = Vec::with_capacity(chapters.len());
    let mut previous_book = String::new();
    for (index, (book_title, document_title, content)) in chapters.iter().enumerate() {
        let escaped_title = xml_escape(document_title);
        let mut body = String::new();
        if *book_title != previous_book {
            previous_book.clone_from(book_title);
            body.push_str(&format!(
                "<p class=\"book-title\">{}</p>\n",
                xml_escape(&book_title.to_uppercase())
            ));
        }
        body.push_str(&format!("<h1>{escaped_title}</h1>\n"));
        let mut first_paragraph = true;
        if let Some(children) = content.get("content").and_then(Value::as_array) {
            body.push_str(&blocks_html(children, &mut first_paragraph, false));
        }
        let xhtml = format!(
            "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n<!DOCTYPE html>\n<html xmlns=\"http://www.w3.org/1999/xhtml\" xmlns:epub=\"http://www.idpf.org/2007/ops\" xml:lang=\"{language}\" lang=\"{language}\">\n<head>\n<meta charset=\"utf-8\"/>\n<title>{escaped_title}</title>\n<link rel=\"stylesheet\" type=\"text/css\" href=\"styles.css\"/>\n</head>\n<body>\n<section epub:type=\"chapter\">\n{body}</section>\n</body>\n</html>\n"
        );
        chapter_documents.push((format!("chapter-{}.xhtml", index + 1), xhtml));
    }

    let mut title_page = String::from(
        "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n<!DOCTYPE html>\n<html xmlns=\"http://www.w3.org/1999/xhtml\" xmlns:epub=\"http://www.idpf.org/2007/ops\" xml:lang=\"",
    );
    title_page.push_str(&language);
    title_page.push_str("\" lang=\"");
    title_page.push_str(&language);
    title_page.push_str(
        "\">\n<head>\n<meta charset=\"utf-8\"/>\n<title>Title page</title>\n<link rel=\"stylesheet\" type=\"text/css\" href=\"styles.css\"/>\n</head>\n<body>\n<section epub:type=\"titlepage\" class=\"titlepage\">\n",
    );
    title_page.push_str(&format!("<h1>{title}</h1>\n"));
    if !settings.author.is_empty() {
        title_page.push_str(&format!(
            "<p class=\"author\">{}</p>\n",
            xml_escape(&settings.author)
        ));
    }
    if !settings.publisher.is_empty() {
        title_page.push_str(&format!(
            "<p class=\"publisher\">{}</p>\n",
            xml_escape(&settings.publisher)
        ));
    }
    if !settings.rights.is_empty() {
        title_page.push_str(&format!(
            "<p class=\"rights\">{}</p>\n",
            xml_escape(&settings.rights)
        ));
    }
    title_page.push_str("</section>\n</body>\n</html>\n");

    let mut nav_items = String::new();
    if chapters.len() == 1 {
        nav_items.push_str(&format!(
            "<li><a href=\"chapter-1.xhtml\">{}</a></li>\n",
            xml_escape(&chapters[0].1)
        ));
    } else {
        let mut index = 0usize;
        while index < chapters.len() {
            let book = &chapters[index].0;
            let mut group = String::new();
            let mut cursor = index;
            while cursor < chapters.len() && &chapters[cursor].0 == book {
                let item_title = xml_escape(&chapters[cursor].1);
                group.push_str(&format!(
                    "<li><a href=\"chapter-{}.xhtml\">{}</a></li>\n",
                    cursor + 1,
                    item_title
                ));
                cursor += 1;
            }
            nav_items.push_str(&format!(
                "<li><span>{}</span>\n<ol>\n{group}</ol>\n</li>\n",
                xml_escape(book)
            ));
            index = cursor;
        }
    }
    let nav = format!(
        "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n<!DOCTYPE html>\n<html xmlns=\"http://www.w3.org/1999/xhtml\" xmlns:epub=\"http://www.idpf.org/2007/ops\" xml:lang=\"{language}\" lang=\"{language}\">\n<head>\n<meta charset=\"utf-8\"/>\n<title>Contents</title>\n<link rel=\"stylesheet\" type=\"text/css\" href=\"styles.css\"/>\n</head>\n<body>\n<nav epub:type=\"toc\" id=\"toc\">\n<h1>Contents</h1>\n<ol>\n{nav_items}</ol>\n</nav>\n</body>\n</html>\n"
    );

    let body_size = settings.body_font_size;
    let line_height = settings.line_height as f32 / 100.0;
    let styles = format!(
        "body {{ font-family: Georgia, \"Times New Roman\", serif; font-size: {body_size}pt; line-height: {line_height:.2}; margin: 0 5%; }}\nh1 {{ font-size: 1.6em; text-align: center; margin: 2em 0 1.4em; line-height: 1.25; }}\nh2 {{ font-size: 1.25em; margin: 1.4em 0 0.6em; }}\nh3 {{ font-size: 1.1em; margin: 1.2em 0 0.5em; }}\np {{ margin: 0; text-indent: 1.25em; }}\np.first {{ text-indent: 0; }}\nh1 + p, h2 + p, h3 + p, blockquote p, li p {{ text-indent: 0; }}\n.book-title {{ text-align: center; text-indent: 0; text-transform: uppercase; letter-spacing: 0.12em; font-size: 0.8em; margin: 2em 0 0.5em; }}\n.scene-break {{ text-align: center; text-indent: 0; margin: 1.2em 0; }}\nblockquote {{ margin: 1em 2em; font-style: italic; }}\nblockquote p {{ margin: 0; }}\npre {{ white-space: pre-wrap; font-family: \"Courier New\", monospace; font-size: 0.9em; margin: 1em 1.5em; }}\n.titlepage {{ text-align: center; margin-top: 25%; }}\n.titlepage h1 {{ margin: 0 0 1em; }}\n.titlepage p {{ text-indent: 0; margin: 0.4em 0; }}\n.titlepage .author {{ font-size: 1.2em; }}\n.titlepage .publisher, .titlepage .rights {{ font-size: 0.9em; color: #555; }}\n"
    );
    let mut metadata = format!(
        "    <dc:identifier id=\"pub-id\">urn:coauthor:project:{}</dc:identifier>\n    <dc:title>{title}</dc:title>\n",
        xml_escape(project_id)
    );
    if !settings.author.is_empty() {
        metadata.push_str(&format!(
            "    <dc:creator>{}</dc:creator>\n",
            xml_escape(&settings.author)
        ));
    }
    metadata.push_str(&format!("    <dc:language>{language}</dc:language>\n"));
    if !settings.publisher.is_empty() {
        metadata.push_str(&format!(
            "    <dc:publisher>{}</dc:publisher>\n",
            xml_escape(&settings.publisher)
        ));
    }
    if !settings.rights.is_empty() {
        metadata.push_str(&format!(
            "    <dc:rights>{}</dc:rights>\n",
            xml_escape(&settings.rights)
        ));
    }
    metadata.push_str(&format!(
        "    <meta property=\"dcterms:modified\">{modified}</meta>\n"
    ));

    let mut manifest = String::from(
        "    <item id=\"nav\" href=\"nav.xhtml\" media-type=\"application/xhtml+xml\" properties=\"nav\"/>\n    <item id=\"css\" href=\"styles.css\" media-type=\"text/css\"/>\n    <item id=\"titlepage\" href=\"titlepage.xhtml\" media-type=\"application/xhtml+xml\"/>\n",
    );
    let mut spine = String::from("    <itemref idref=\"titlepage\"/>\n");
    for (index, (file_name, _)) in chapter_documents.iter().enumerate() {
        manifest.push_str(&format!(
            "    <item id=\"chapter-{}\" href=\"{}\" media-type=\"application/xhtml+xml\"/>\n",
            index + 1,
            file_name
        ));
        spine.push_str(&format!("    <itemref idref=\"chapter-{}\"/>\n", index + 1));
    }

    let package = format!(
        "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n<package xmlns=\"http://www.idpf.org/2007/opf\" version=\"3.0\" unique-identifier=\"pub-id\" xml:lang=\"{language}\">\n  <metadata xmlns:dc=\"http://purl.org/dc/elements/1.1/\">\n{metadata}  </metadata>\n  <manifest>\n{manifest}  </manifest>\n  <spine>\n{spine}  </spine>\n</package>\n"
    );
    let container = "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n<container version=\"1.0\" xmlns=\"urn:oasis:names:tc:opendocument:xmlns:container\">\n  <rootfiles>\n    <rootfile full-path=\"OEBPS/content.opf\" media-type=\"application/oebps-package+xml\"/>\n  </rootfiles>\n</container>\n";

    let mut buffer = Cursor::new(Vec::new());
    {
        let mut writer = ZipWriter::new(&mut buffer);
        add_file(
            &mut writer,
            "mimetype",
            b"application/epub+zip",
            CompressionMethod::Stored,
        )?;
        add_file(
            &mut writer,
            "META-INF/container.xml",
            container.as_bytes(),
            CompressionMethod::Deflated,
        )?;
        add_file(
            &mut writer,
            "OEBPS/content.opf",
            package.as_bytes(),
            CompressionMethod::Deflated,
        )?;
        add_file(
            &mut writer,
            "OEBPS/nav.xhtml",
            nav.as_bytes(),
            CompressionMethod::Deflated,
        )?;
        add_file(
            &mut writer,
            "OEBPS/titlepage.xhtml",
            title_page.as_bytes(),
            CompressionMethod::Deflated,
        )?;
        add_file(
            &mut writer,
            "OEBPS/styles.css",
            styles.as_bytes(),
            CompressionMethod::Deflated,
        )?;
        for (file_name, xhtml) in &chapter_documents {
            add_file(
                &mut writer,
                &format!("OEBPS/{file_name}"),
                xhtml.as_bytes(),
                CompressionMethod::Deflated,
            )?;
        }
        writer.finish().map_err(|error| {
            CoreError::Validation(format!("The EPUB package could not be finished: {error}"))
        })?;
    }
    Ok((buffer.into_inner(), warnings))
}

#[cfg(test)]
mod tests {
    use std::io::Read;

    use super::*;
    use crate::domain::publication::TrimSize;

    fn settings() -> PublicationSettings {
        PublicationSettings {
            title: "The Cartographer's Daughter".to_string(),
            author: "A. Author".to_string(),
            language: "en-GB".to_string(),
            publisher: "Harbour Press".to_string(),
            rights: "All rights reserved.".to_string(),
            trim_size: TrimSize::Trade,
            body_font_size: 11,
            line_height: 150,
            updated_at: String::new(),
        }
    }

    fn read_entry(bytes: &[u8], name: &str) -> String {
        let mut archive = zip::ZipArchive::new(Cursor::new(bytes)).expect("zip archive");
        let mut file = archive.by_name(name).expect("entry");
        let mut content = String::new();
        file.read_to_string(&mut content).expect("read");
        content
    }

    #[test]
    fn modified_timestamp_rejects_invalid_values_without_panicking() {
        assert_eq!(
            sanitized_modified("2027-01-02T03:04:05Z"),
            "2027-01-02T03:04:05Z"
        );
        assert_eq!(sanitized_modified("short"), "2000-01-01T00:00:00Z");
        assert_eq!(
            sanitized_modified("éééééééééééééééééééééé"),
            "2000-01-01T00:00:00Z"
        );
        assert_eq!(
            sanitized_modified("2027-01-02T03:04:05é"),
            "2027-01-02T03:04:05Z"
        );
    }

    #[test]
    fn writes_an_epub3_package_with_mimetype_first() {
        let content = serde_json::json!({
            "type": "doc",
            "content": [
                { "type": "paragraph", "content": [
                    { "type": "text", "text": "The tide went out " },
                    { "type": "text", "text": "at dawn", "marks": [{ "type": "bold" }] },
                    { "type": "text", "text": "." }
                ]},
                { "type": "mystery", "content": [{ "type": "text", "text": "Hidden" }] }
            ]
        });
        let chapters = vec![
            (
                "Book One".to_string(),
                "The Salt Road".to_string(),
                content.clone(),
            ),
            ("Book One".to_string(), "Harbour Light".to_string(), content),
        ];
        let (bytes, warnings) =
            write_epub(&chapters, &settings(), "2026-05-01T10:20:30Z", "project-1").expect("epub");
        assert_eq!(warnings.len(), 1);
        assert!(warnings[0].contains("Unsupported block"));

        let mut archive = zip::ZipArchive::new(Cursor::new(&bytes)).expect("archive");
        let first_names: Vec<String> = (0..archive.len())
            .map(|index| archive.by_index(index).expect("entry").name().to_string())
            .collect();
        assert_eq!(first_names[0], "mimetype");
        assert!(first_names.contains(&"OEBPS/content.opf".to_string()));
        drop(archive);

        let mimetype = {
            let mut reader = zip::ZipArchive::new(Cursor::new(&bytes)).expect("archive");
            let mut file = reader.by_name("mimetype").expect("mimetype");
            let mut value = String::new();
            file.read_to_string(&mut value).expect("read mimetype");
            value
        };
        assert_eq!(mimetype, "application/epub+zip");

        let package = read_entry(&bytes, "OEBPS/content.opf");
        assert!(package.contains("version=\"3.0\""));
        assert!(package.contains(
            "<dc:identifier id=\"pub-id\">urn:coauthor:project:project-1</dc:identifier>"
        ));
        assert!(package.contains("<dc:title>The Cartographer&apos;s Daughter</dc:title>"));
        assert!(package.contains("<dc:creator>A. Author</dc:creator>"));
        assert!(package.contains("<dc:language>en-GB</dc:language>"));
        assert!(package.contains("<dc:publisher>Harbour Press</dc:publisher>"));
        assert!(
            package.contains("<meta property=\"dcterms:modified\">2026-05-01T10:20:30Z</meta>")
        );
        assert!(package.contains("properties=\"nav\""));
        let nav = read_entry(&bytes, "OEBPS/nav.xhtml");
        assert!(nav.contains("The Salt Road"));
        assert!(nav.contains("Harbour Light"));
        let chapter = read_entry(&bytes, "OEBPS/chapter-1.xhtml");
        assert!(chapter.contains("<strong>at dawn</strong>"));
        assert!(chapter.contains("<h1>The Salt Road</h1>"));
        let chapter_two = read_entry(&bytes, "OEBPS/chapter-2.xhtml");
        assert!(chapter_two.contains("<h1>Harbour Light</h1>"));
        assert!(!chapter_two.contains("book-title"));
    }

    #[test]
    fn epub_output_is_deterministic() {
        let content = serde_json::json!({
            "type": "doc",
            "content": [{ "type": "paragraph", "content": [
                { "type": "text", "text": "Same bytes." }
            ]}]
        });
        let chapters = vec![("Book One".to_string(), "Chapter".to_string(), content)];
        let (first, _) = write_epub(&chapters, &settings(), "", "project-1").expect("epub");
        let (second, _) = write_epub(&chapters, &settings(), "", "project-1").expect("epub");
        assert_eq!(first, second);
        assert!(read_entry(&first, "OEBPS/content.opf").contains("2000-01-01T00:00:00Z"));
    }
}

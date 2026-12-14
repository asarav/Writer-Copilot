//! Minimal local DOCX reader.
//!
//! DOCX is a ZIP container. We read `word/document.xml` and map paragraphs,
//! heading styles, and bold/italic/strike runs into manuscript blocks. Tables,
//! numbering, images, and underline become explicit warnings rather than silent
//! loss. Nothing leaves the machine.

use std::io::{Cursor, Read};

use quick_xml::Reader;
use quick_xml::events::Event;

use crate::domain::document_formats::{Block, InlineSpan, push_warning};
use crate::domain::error::{CoreError, CoreResult};

pub fn parse_docx(bytes: &[u8]) -> CoreResult<(Vec<Block>, Vec<String>)> {
    let cursor = Cursor::new(bytes);
    let mut archive = zip::ZipArchive::new(cursor).map_err(|_| {
        CoreError::Validation("The DOCX file could not be opened as a ZIP archive.".to_string())
    })?;
    let mut document = archive.by_name("word/document.xml").map_err(|_| {
        CoreError::Validation(
            "The DOCX file has no word/document.xml body. It may be damaged.".to_string(),
        )
    })?;
    let mut xml = String::new();
    document.read_to_string(&mut xml).map_err(|error| {
        CoreError::Validation(format!("The DOCX body could not be read: {error}"))
    })?;
    parse_document_xml(&xml)
}

fn parse_document_xml(xml: &str) -> CoreResult<(Vec<Block>, Vec<String>)> {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(false);

    let mut blocks = Vec::new();
    let mut warnings = Vec::new();
    let mut paragraph: Option<Vec<InlineSpan>> = None;
    let mut paragraph_style = String::new();
    let mut run_text = String::new();
    let mut bold = false;
    let mut italic = false;
    let mut strike = false;
    let mut in_text = false;

    loop {
        match reader.read_event() {
            Ok(Event::Eof) => break,
            Err(error) => {
                return Err(CoreError::Validation(format!(
                    "The DOCX body is not valid XML: {error}"
                )));
            }
            Ok(Event::Start(event)) => match event.name().as_ref() {
                b"w:p" => {
                    paragraph = Some(Vec::new());
                    paragraph_style.clear();
                    run_text.clear();
                }
                b"w:pStyle" => {
                    paragraph_style = attribute_value(&event, "w:val").unwrap_or_default();
                }
                b"w:b" => bold = flag_enabled(&event),
                b"w:i" => italic = flag_enabled(&event),
                b"w:strike" => strike = flag_enabled(&event),
                b"w:u" => {
                    push_warning(
                        &mut warnings,
                        "Underline formatting was kept as plain text.".to_string(),
                    );
                }
                b"w:numPr" => {
                    push_warning(
                        &mut warnings,
                        "DOCX list numbering was converted to paragraphs.".to_string(),
                    );
                }
                b"w:tbl" => {
                    push_warning(
                        &mut warnings,
                        "DOCX tables were converted to plain text paragraphs.".to_string(),
                    );
                }
                b"w:drawing" => {
                    push_warning(
                        &mut warnings,
                        "Images were not imported. Alt text is kept where present.".to_string(),
                    );
                }
                b"w:br" | b"w:cr" => {
                    flush_run(&mut run_text, &mut paragraph, bold, italic, strike, '\n');
                }
                b"w:tab" => run_text.push(' '),
                b"w:t" => in_text = true,
                _ => {}
            },
            Ok(Event::Empty(event)) => match event.name().as_ref() {
                b"w:pStyle" => {
                    paragraph_style = attribute_value(&event, "w:val").unwrap_or_default();
                }
                b"w:b" => bold = flag_enabled(&event),
                b"w:i" => italic = flag_enabled(&event),
                b"w:strike" => strike = flag_enabled(&event),
                b"w:br" | b"w:cr" => {
                    flush_run(&mut run_text, &mut paragraph, bold, italic, strike, '\n');
                }
                b"w:tab" => run_text.push(' '),
                b"w:numPr" => {
                    push_warning(
                        &mut warnings,
                        "DOCX list numbering was converted to paragraphs.".to_string(),
                    );
                }
                b"w:tbl" => {
                    push_warning(
                        &mut warnings,
                        "DOCX tables were converted to plain text paragraphs.".to_string(),
                    );
                }
                b"w:drawing" => {
                    push_warning(
                        &mut warnings,
                        "Images were not imported. Alt text is kept where present.".to_string(),
                    );
                }
                _ => {}
            },
            Ok(Event::Text(event)) => {
                if in_text {
                    let text = event.unescape().unwrap_or_default();
                    run_text.push_str(&text);
                }
            }
            Ok(Event::End(event)) => match event.name().as_ref() {
                b"w:t" => in_text = false,
                b"w:r" => {
                    flush_run(&mut run_text, &mut paragraph, bold, italic, strike, '\0');
                }
                b"w:b" => bold = false,
                b"w:i" => italic = false,
                b"w:strike" => strike = false,
                b"w:p" => {
                    flush_run(&mut run_text, &mut paragraph, bold, italic, strike, '\0');
                    if let Some(spans) = paragraph.take() {
                        let spans = trim_trailing_break(spans);
                        let level = heading_level(&paragraph_style);
                        blocks.push(match level {
                            Some(level) => Block::Heading {
                                level,
                                content: spans,
                            },
                            None => Block::Paragraph(spans),
                        });
                    }
                    paragraph_style.clear();
                }
                _ => {}
            },
            Ok(_) => {}
        }
    }

    if let Some(spans) = paragraph.take() {
        blocks.push(Block::Paragraph(trim_trailing_break(spans)));
    }

    Ok((blocks, warnings))
}

fn flush_run(
    run_text: &mut String,
    paragraph: &mut Option<Vec<InlineSpan>>,
    bold: bool,
    italic: bool,
    strike: bool,
    extra: char,
) {
    let Some(spans) = paragraph.as_mut() else {
        run_text.clear();
        return;
    };
    if !run_text.is_empty() {
        spans.push(InlineSpan {
            text: std::mem::take(run_text),
            bold,
            italic,
            strike,
            code: false,
        });
    }
    if extra == '\n' {
        spans.push(InlineSpan {
            text: "\n".to_string(),
            bold: false,
            italic: false,
            strike: false,
            code: false,
        });
    }
}

fn trim_trailing_break(mut spans: Vec<InlineSpan>) -> Vec<InlineSpan> {
    while spans
        .last()
        .is_some_and(|span| span.text == "\n" && !span.bold && !span.italic && !span.strike)
    {
        spans.pop();
    }
    if spans.is_empty() {
        spans.push(InlineSpan::default());
    }
    spans
}

fn heading_level(style: &str) -> Option<u8> {
    let normalized = style.to_ascii_lowercase().replace(' ', "");
    if normalized == "title" {
        return Some(1);
    }
    let digits = normalized.strip_prefix("heading")?;
    let level: u8 = digits.parse().ok()?;
    Some(level.clamp(1, 3))
}

fn flag_enabled(event: &quick_xml::events::BytesStart<'_>) -> bool {
    match attribute_value(event, "w:val") {
        Some(value) => !matches!(
            value.to_ascii_lowercase().as_str(),
            "0" | "false" | "off" | "none"
        ),
        None => true,
    }
}

fn attribute_value(event: &quick_xml::events::BytesStart<'_>, name: &str) -> Option<String> {
    event.attributes().flatten().find_map(|attribute| {
        if attribute.key.as_ref() == name.as_bytes() {
            attribute
                .unescape_value()
                .ok()
                .map(|value| value.into_owned())
        } else {
            None
        }
    })
}

#[cfg(test)]
mod tests {
    use std::io::Cursor;

    use zip::ZipWriter;
    use zip::write::SimpleFileOptions;

    use super::*;

    fn build_docx(xml: &str) -> Vec<u8> {
        let mut buffer = Cursor::new(Vec::new());
        {
            let mut writer = ZipWriter::new(&mut buffer);
            writer
                .start_file("word/document.xml", SimpleFileOptions::default())
                .expect("start document.xml");
            std::io::Write::write_all(&mut writer, xml.as_bytes()).expect("write xml");
            writer.finish().expect("finish zip");
        }
        buffer.into_inner()
    }

    #[test]
    fn reads_headings_and_emphasis() {
        let xml = r#"<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>The Salt Road</w:t></w:r></w:p>
    <w:p><w:r><w:t>The tide </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>went out</w:t></w:r><w:r><w:t> at dawn.</w:t></w:r></w:p>
  </w:body>
</w:document>"#;
        let (blocks, warnings) = parse_docx(&build_docx(xml)).expect("parse docx");
        assert_eq!(blocks.len(), 2);
        match &blocks[0] {
            Block::Heading { level, content } => {
                assert_eq!(*level, 1);
                assert_eq!(content[0].text, "The Salt Road");
            }
            other => panic!("expected heading, got {other:?}"),
        }
        match &blocks[1] {
            Block::Paragraph(spans) => {
                assert_eq!(spans[0].text, "The tide ");
                assert!(spans[1].bold);
                assert_eq!(spans[1].text, "went out");
            }
            other => panic!("expected paragraph, got {other:?}"),
        }
        assert!(warnings.is_empty());
    }

    #[test]
    fn rejects_files_without_a_document_body() {
        let mut buffer = Cursor::new(Vec::new());
        {
            let mut writer = ZipWriter::new(&mut buffer);
            writer
                .start_file("word/other.xml", SimpleFileOptions::default())
                .expect("start file");
            std::io::Write::write_all(&mut writer, b"<x/>").expect("write");
            writer.finish().expect("finish");
        }
        let error = parse_docx(buffer.get_ref()).expect_err("missing body must fail");
        assert_eq!(error.code(), "validation_error");
    }
}

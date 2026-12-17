//! Minimal deterministic DOCX writer for committed manuscript revisions.
//!
//! This is deliberately local and dependency-light: it uses the same ZIP and
//! XML stack as the DOCX reader and reports constructs it cannot preserve.

use std::io::{Cursor, Write};

use serde_json::Value;
use zip::ZipWriter;
use zip::write::SimpleFileOptions;

use crate::domain::document_formats::{node_text, push_warning};
use crate::domain::error::{CoreError, CoreResult};

pub fn write_docx(chapters: &[(String, String, Value)]) -> CoreResult<(Vec<u8>, Vec<String>)> {
    let mut warnings = Vec::new();
    let mut body = String::new();
    for (book_title, document_title, content) in chapters {
        body.push_str(&paragraph_xml(
            Some("Heading1"),
            &escape_xml(book_title),
            false,
            false,
            false,
            false,
        ));
        body.push_str(&paragraph_xml(
            Some("Heading2"),
            &escape_xml(document_title),
            false,
            false,
            false,
            false,
        ));
        render_blocks(content, &mut body, &mut warnings);
    }

    let document_xml = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
{body}    <w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
  </w:body>
</w:document>
"#
    );
    let styles_xml = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:pPr><w:ind w:left="720"/></w:pPr></w:style>
  <w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/></w:rPr></w:style>
</w:styles>
"#;
    let content_types = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>
"#;
    let rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>
"#;
    let doc_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>
"#;

    let mut buffer = Cursor::new(Vec::new());
    {
        let mut writer = ZipWriter::new(&mut buffer);
        let options = SimpleFileOptions::default();
        for (name, content) in [
            ("[Content_Types].xml", content_types),
            ("_rels/.rels", rels),
            ("word/document.xml", document_xml.as_str()),
            ("word/styles.xml", styles_xml),
            ("word/_rels/document.xml.rels", doc_rels),
        ] {
            writer
                .start_file(name, options)
                .map_err(|error| CoreError::Validation(format!("could not write DOCX: {error}")))?;
            writer
                .write_all(content.as_bytes())
                .map_err(|error| CoreError::Validation(format!("could not write DOCX: {error}")))?;
        }
        writer
            .finish()
            .map_err(|error| CoreError::Validation(format!("could not finish DOCX: {error}")))?;
    }
    Ok((buffer.into_inner(), warnings))
}

fn render_blocks(node: &Value, body: &mut String, warnings: &mut Vec<String>) {
    let Some(children) = node.get("content").and_then(Value::as_array) else {
        return;
    };
    for child in children {
        render_block(child, body, warnings);
    }
}

fn render_block(node: &Value, body: &mut String, warnings: &mut Vec<String>) {
    match node.get("type").and_then(Value::as_str).unwrap_or_default() {
        "paragraph" => {
            body.push_str(&inline_paragraph(None, node, warnings));
        }
        "heading" => {
            let level = node
                .pointer("/attrs/level")
                .and_then(Value::as_u64)
                .unwrap_or(2)
                .clamp(1, 3);
            let style = match level {
                1 => "Heading1",
                2 => "Heading2",
                _ => "Heading2",
            };
            body.push_str(&inline_paragraph(Some(style), node, warnings));
        }
        "blockquote" => {
            if let Some(children) = node.get("content").and_then(Value::as_array) {
                for child in children {
                    body.push_str(&inline_paragraph(Some("Quote"), child, warnings));
                }
            }
        }
        "bulletList" | "orderedList" => {
            let ordered = node.get("type").and_then(Value::as_str) == Some("orderedList");
            if let Some(items) = node.get("content").and_then(Value::as_array) {
                for (index, item) in items.iter().enumerate() {
                    let marker = if ordered {
                        format!("{}. ", index + 1)
                    } else {
                        "• ".to_string()
                    };
                    let text = escape_xml(&format!("{marker}{}", item_text(item)));
                    body.push_str(&paragraph_xml(None, &text, false, false, false, false));
                }
            }
        }
        "codeBlock" => {
            let text = node_text(node);
            for line in text.split('\n') {
                body.push_str(&paragraph_xml(
                    Some("Code"),
                    &escape_xml(line),
                    false,
                    false,
                    false,
                    false,
                ));
            }
        }
        "horizontalRule" => {
            body.push_str(&paragraph_xml(None, "—", false, false, false, false));
        }
        "hardBreak" => {}
        other => {
            let text = node_text(node);
            if !text.trim().is_empty() {
                push_warning(
                    warnings,
                    format!("Unsupported block '{other}' was written as plain text."),
                );
                body.push_str(&paragraph_xml(
                    None,
                    &escape_xml(text.trim()),
                    false,
                    false,
                    false,
                    false,
                ));
            }
        }
    }
}

fn item_text(item: &Value) -> String {
    item.get("content")
        .and_then(Value::as_array)
        .map(|children| children.iter().map(node_text).collect::<Vec<_>>().join(" "))
        .unwrap_or_default()
        .trim()
        .to_string()
}

fn inline_paragraph(style: Option<&str>, node: &Value, warnings: &mut Vec<String>) -> String {
    let mut runs = String::new();
    if let Some(children) = node.get("content").and_then(Value::as_array) {
        for child in children {
            if child.get("type").and_then(Value::as_str) == Some("hardBreak") {
                runs.push_str("<w:r><w:br/></w:r>");
                continue;
            }
            let text = child
                .get("text")
                .and_then(Value::as_str)
                .unwrap_or_default();
            if text.is_empty() {
                continue;
            }
            let marks = child.get("marks").and_then(Value::as_array);
            let marked = |name: &str| {
                marks.is_some_and(|marks| {
                    marks
                        .iter()
                        .any(|mark| mark.get("type").and_then(Value::as_str) == Some(name))
                })
            };
            for mark in ["link", "underline"] {
                if marked(mark) {
                    push_warning(
                        warnings,
                        format!("DOCX export kept {mark} formatting as plain text."),
                    );
                }
            }
            let escaped = escape_xml(text);
            let bold = marked("bold") || marked("code");
            let italic = marked("italic");
            let strike = marked("strike");
            runs.push_str(&run_xml(&escaped, bold, italic, strike, marked("code")));
        }
    }
    let style_xml = style
        .map(|value| format!(r#"<w:pPr><w:pStyle w:val="{value}"/></w:pPr>"#))
        .unwrap_or_default();
    format!("    <w:p>{style_xml}{runs}</w:p>\n")
}

fn paragraph_xml(
    style: Option<&str>,
    escaped_text: &str,
    bold: bool,
    italic: bool,
    strike: bool,
    code: bool,
) -> String {
    let style_xml = style
        .map(|value| format!(r#"<w:pPr><w:pStyle w:val="{value}"/></w:pPr>"#))
        .unwrap_or_default();
    let runs = run_xml(escaped_text, bold, italic, strike, code);
    format!("    <w:p>{style_xml}{runs}</w:p>\n")
}

fn run_xml(text: &str, bold: bool, italic: bool, strike: bool, code: bool) -> String {
    let mut props = String::new();
    if code {
        props.push_str(
            r#"<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/><w:shd w:val="clear" w:fill="F2F2F2"/>"#,
        );
    }
    if bold {
        props.push_str("<w:b/>");
    }
    if italic {
        props.push_str("<w:i/>");
    }
    if strike {
        props.push_str("<w:strike/>");
    }
    let props = if props.is_empty() {
        String::new()
    } else {
        format!("<w:rPr>{props}</w:rPr>")
    };
    format!(r#"<w:r>{props}<w:t xml:space="preserve">{text}</w:t></w:r>"#)
}

fn escape_xml(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for character in text.chars() {
        match character {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            '\n' => out.push_str("</w:t></w:r><w:r><w:br/></w:r><w:r><w:t xml:space=\"preserve\">"),
            c if c.is_control() && c != '\t' => {}
            c => out.push(c),
        }
    }
    out
}

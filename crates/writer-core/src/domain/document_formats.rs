//! Local manuscript import and export formats.
//!
//! The canonical representation stays ProseMirror JSON. These helpers convert
//! plain text, Markdown, and DOCX blocks into that representation and render
//! committed revisions back out. Conversion is local and deterministic; any
//! construct that cannot be preserved becomes a warning.

use std::path::Path;

use serde_json::{Value, json};

pub const CONVERTER_VERSION: &str = "1";
pub const MAX_IMPORT_BYTES: u64 = 64 * 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SourceFormat {
    Text,
    Markdown,
    Docx,
}

impl SourceFormat {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Text => "text",
            Self::Markdown => "markdown",
            Self::Docx => "docx",
        }
    }

    pub fn from_path(path: &Path) -> Option<Self> {
        let extension = path.extension()?.to_str()?.to_ascii_lowercase();
        match extension.as_str() {
            "txt" | "text" => Some(Self::Text),
            "md" | "markdown" | "mdown" => Some(Self::Markdown),
            "docx" => Some(Self::Docx),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct InlineSpan {
    pub text: String,
    pub bold: bool,
    pub italic: bool,
    pub strike: bool,
    pub code: bool,
}

impl InlineSpan {
    fn new(text: impl Into<String>) -> Self {
        Self {
            text: text.into(),
            ..Self::default()
        }
    }

    fn plain(&self) -> bool {
        !self.bold && !self.italic && !self.strike && !self.code
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Block {
    Paragraph(Vec<InlineSpan>),
    Heading { level: u8, content: Vec<InlineSpan> },
    Blockquote(Vec<Block>),
    BulletList(Vec<Vec<InlineSpan>>),
    OrderedList(Vec<Vec<InlineSpan>>),
    CodeBlock(String),
    HorizontalRule,
}

pub fn push_warning(warnings: &mut Vec<String>, message: impl Into<String>) {
    let message = message.into();
    if !warnings.iter().any(|existing| existing == &message) {
        warnings.push(message);
    }
}

pub fn upsert_warning_line(warnings: &mut Vec<String>, message: &str, line_number: usize) {
    let message = format!("{message} (line {line_number}).");
    push_warning(warnings, message);
}

// --- Parsing ---------------------------------------------------------------

pub fn parse_text(source: &str) -> (Vec<Block>, Vec<String>) {
    let mut blocks = Vec::new();
    let mut paragraph = Vec::new();
    for line in source.replace("\r\n", "\n").replace('\r', "\n").split('\n') {
        if line.trim().is_empty() {
            flush_paragraph(&mut paragraph, &mut blocks);
        } else {
            paragraph.push(line.trim().to_string());
        }
    }
    flush_paragraph(&mut paragraph, &mut blocks);
    (blocks, Vec::new())
}

fn flush_paragraph(paragraph: &mut Vec<String>, blocks: &mut Vec<Block>) {
    if paragraph.is_empty() {
        return;
    }
    let text = paragraph.join(" ");
    paragraph.clear();
    blocks.push(Block::Paragraph(vec![InlineSpan::new(text)]));
}

pub fn parse_markdown(source: &str) -> (Vec<Block>, Vec<String>) {
    let normalized = source.replace("\r\n", "\n").replace('\r', "\n");
    let lines: Vec<&str> = normalized.split('\n').collect();
    let mut warnings = Vec::new();
    let blocks = parse_markdown_lines(&lines, &mut warnings);
    (blocks, warnings)
}

fn parse_markdown_lines(lines: &[&str], warnings: &mut Vec<String>) -> Vec<Block> {
    let mut blocks = Vec::new();
    let mut index = 0;
    let mut paragraph: Vec<&str> = Vec::new();

    while index < lines.len() {
        let line = lines[index];
        let trimmed = line.trim();
        let line_number = index + 1;

        if trimmed.is_empty() {
            flush_markdown_paragraph(&mut paragraph, &mut blocks, warnings);
            index += 1;
            continue;
        }

        if let Some(fence) = trimmed.strip_prefix("```") {
            flush_markdown_paragraph(&mut paragraph, &mut blocks, warnings);
            let language = fence.trim();
            if !language.is_empty() {
                push_warning(
                    warnings,
                    format!("Code block language '{language}' was not preserved."),
                );
            }
            index += 1;
            let mut code = Vec::new();
            while index < lines.len() && !lines[index].trim().starts_with("```") {
                code.push(lines[index]);
                index += 1;
            }
            if index < lines.len() {
                index += 1;
            }
            blocks.push(Block::CodeBlock(code.join("\n")));
            continue;
        }

        if let Some((level, text)) = parse_heading(trimmed) {
            flush_markdown_paragraph(&mut paragraph, &mut blocks, warnings);
            let level = if level > 3 {
                push_warning(
                    warnings,
                    "Heading levels below three were converted to level three.".to_string(),
                );
                3
            } else {
                level
            };
            blocks.push(Block::Heading {
                level,
                content: parse_inline(text, warnings),
            });
            index += 1;
            continue;
        }

        if is_horizontal_rule(trimmed) {
            flush_markdown_paragraph(&mut paragraph, &mut blocks, warnings);
            blocks.push(Block::HorizontalRule);
            index += 1;
            continue;
        }

        if let Some(rest) = trimmed.strip_prefix('>') {
            flush_markdown_paragraph(&mut paragraph, &mut blocks, warnings);
            let mut quote_lines = vec![rest.trim_start()];
            index += 1;
            while index < lines.len() {
                let next = lines[index].trim();
                if let Some(next_rest) = next.strip_prefix('>') {
                    quote_lines.push(next_rest.trim_start());
                    index += 1;
                } else {
                    break;
                }
            }
            let inner = parse_markdown_lines(&quote_lines, warnings);
            blocks.push(Block::Blockquote(inner));
            continue;
        }

        if is_bullet_item(trimmed) {
            flush_markdown_paragraph(&mut paragraph, &mut blocks, warnings);
            let mut items = Vec::new();
            while index < lines.len() {
                let Some(item) = bullet_item_text(lines[index].trim()) else {
                    break;
                };
                items.push(parse_inline(&item, warnings));
                index += 1;
            }
            blocks.push(Block::BulletList(items));
            continue;
        }

        if is_ordered_item(trimmed) {
            flush_markdown_paragraph(&mut paragraph, &mut blocks, warnings);
            let mut items = Vec::new();
            while index < lines.len() {
                let Some(item) = ordered_item_text(lines[index].trim()) else {
                    break;
                };
                items.push(parse_inline(&item, warnings));
                index += 1;
            }
            blocks.push(Block::OrderedList(items));
            continue;
        }

        if trimmed.starts_with('<') {
            push_warning(warnings, "Inline HTML was kept as plain text.".to_string());
        }

        if trimmed.starts_with("![") {
            push_warning(
                warnings,
                "Images were kept as their alt text; image files are not imported.".to_string(),
            );
        }

        if trimmed.contains("](") {
            push_warning(
                warnings,
                "Links were kept as text; link targets are not imported.".to_string(),
            );
        }

        paragraph.push(line);
        index += 1;
        let _ = line_number;
    }

    flush_markdown_paragraph(&mut paragraph, &mut blocks, warnings);
    blocks
}

fn flush_markdown_paragraph(
    paragraph: &mut Vec<&str>,
    blocks: &mut Vec<Block>,
    warnings: &mut Vec<String>,
) {
    if paragraph.is_empty() {
        return;
    }
    let text = paragraph
        .iter()
        .map(|line| line.trim())
        .collect::<Vec<_>>()
        .join(" ");
    paragraph.clear();
    blocks.push(Block::Paragraph(parse_inline(&text, warnings)));
}

fn parse_heading(line: &str) -> Option<(u8, &str)> {
    let hashes = line
        .chars()
        .take_while(|character| *character == '#')
        .count();
    if !(1..=6).contains(&hashes) {
        return None;
    }
    let rest = line[hashes..].trim_start();
    if !line[hashes..].starts_with(' ') {
        return None;
    }
    Some((hashes as u8, rest.trim_end_matches('#').trim()))
}

fn is_horizontal_rule(line: &str) -> bool {
    let compact: String = line
        .chars()
        .filter(|character| !character.is_whitespace())
        .collect();
    matches!(compact.as_str(), "---" | "***" | "___")
        && compact
            .chars()
            .all(|character| character == compact.chars().next().unwrap_or('-'))
}

fn is_bullet_item(line: &str) -> bool {
    bullet_item_text(line).is_some()
}

fn bullet_item_text(line: &str) -> Option<String> {
    let rest = line
        .strip_prefix("- ")
        .or_else(|| line.strip_prefix("* "))
        .or_else(|| line.strip_prefix("+ "))?;
    Some(rest.trim().to_string())
}

fn is_ordered_item(line: &str) -> bool {
    ordered_item_text(line).is_some()
}

fn ordered_item_text(line: &str) -> Option<String> {
    let digits = line.chars().take_while(char::is_ascii_digit).count();
    if digits == 0 {
        return None;
    }
    let rest = &line[digits..];
    let rest = rest
        .strip_prefix(". ")
        .or_else(|| rest.strip_prefix(") "))?;
    Some(rest.trim().to_string())
}

fn parse_inline(text: &str, warnings: &mut Vec<String>) -> Vec<InlineSpan> {
    let mut spans = Vec::new();
    parse_inline_into(text, InlineSpan::default(), &mut spans, warnings);
    if spans.is_empty() {
        spans.push(InlineSpan::new(""));
    }
    spans
}

fn parse_inline_into(
    text: &str,
    style: InlineSpan,
    spans: &mut Vec<InlineSpan>,
    warnings: &mut Vec<String>,
) {
    let mut remaining = text;
    let mut literal = String::new();

    while !remaining.is_empty() {
        if let Some(rest) = remaining.strip_prefix('\\') {
            let mut chars = rest.chars();
            if let Some(escaped) = chars.next() {
                literal.push(escaped);
                remaining = chars.as_str();
            } else {
                literal.push('\\');
                remaining = "";
            }
            continue;
        }

        if remaining.starts_with("![")
            && let Some((label, after)) = parse_link_like(remaining)
        {
            push_warning(
                warnings,
                "Images were kept as their alt text; image files are not imported.".to_string(),
            );
            let styled = InlineSpan {
                text: label,
                ..style.clone()
            };
            flush_literal(&mut literal, &style, spans);
            push_span(spans, styled);
            remaining = after;
            continue;
        }

        if remaining.starts_with('[')
            && let Some((label, after)) = parse_link_like(remaining)
        {
            push_warning(
                warnings,
                "Links were kept as text; link targets are not imported.".to_string(),
            );
            flush_literal(&mut literal, &style, spans);
            parse_inline_into(&label, style.clone(), spans, warnings);
            remaining = after;
            continue;
        }

        if (remaining.starts_with("**") || remaining.starts_with("__"))
            && let Some(end) = remaining[2..].find(&remaining[..2]).map(|value| value + 2)
        {
            flush_literal(&mut literal, &style, spans);
            let inner = &remaining[2..end];
            let mut bold = style.clone();
            bold.bold = true;
            parse_inline_into(inner, bold, spans, warnings);
            remaining = &remaining[end + 2..];
            continue;
        }

        if remaining.starts_with("~~")
            && let Some(end) = remaining[2..].find("~~").map(|value| value + 2)
        {
            flush_literal(&mut literal, &style, spans);
            let mut strike = style.clone();
            strike.strike = true;
            parse_inline_into(&remaining[2..end], strike, spans, warnings);
            remaining = &remaining[end + 2..];
            continue;
        }

        if remaining.starts_with('`')
            && let Some(end) = remaining[1..].find('`').map(|value| value + 1)
        {
            flush_literal(&mut literal, &style, spans);
            let mut code = style.clone();
            code.code = true;
            parse_inline_into(&remaining[1..end], code, spans, warnings);
            remaining = &remaining[end + 1..];
            continue;
        }

        if let Some(marker) = emphasis_marker(remaining)
            && let Some(end) = remaining[1..].find(marker).map(|value| value + 1)
        {
            flush_literal(&mut literal, &style, spans);
            let mut italic = style.clone();
            italic.italic = true;
            parse_inline_into(&remaining[1..end], italic, spans, warnings);
            remaining = &remaining[end + 1..];
            continue;
        }

        let character = remaining.chars().next().unwrap_or(' ');
        if character == '\n' {
            literal.push('\n');
        } else {
            literal.push(character);
        }
        remaining = &remaining[character.len_utf8()..];
    }

    flush_literal(&mut literal, &style, spans);
}

fn emphasis_marker(text: &str) -> Option<char> {
    let first = text.chars().next()?;
    if first != '*' && first != '_' {
        return None;
    }
    if text.starts_with("**") || text.starts_with("__") {
        return None;
    }
    if first == '_' {
        let before_is_word = false;
        let after = text[1..].chars().next();
        if after.is_some_and(|character| character.is_whitespace()) || before_is_word {
            return None;
        }
    }
    Some(first)
}

fn parse_link_like(text: &str) -> Option<(String, &str)> {
    let closing = text.find(']')?;
    let rest = &text[closing + 1..];
    if !rest.starts_with('(') {
        return None;
    }
    let end = rest.find(')')?;
    Some((text[1..closing].to_string(), &rest[end + 1..]))
}

fn flush_literal(literal: &mut String, style: &InlineSpan, spans: &mut Vec<InlineSpan>) {
    if literal.is_empty() {
        return;
    }
    let text = std::mem::take(literal);
    push_span(
        spans,
        InlineSpan {
            text,
            ..style.clone()
        },
    );
}

fn push_span(spans: &mut Vec<InlineSpan>, span: InlineSpan) {
    if span.text.is_empty() && !span.plain() {
        return;
    }
    if span.plain()
        && let Some(last) = spans.last_mut()
        && last.plain()
    {
        last.text.push_str(&span.text);
        return;
    }
    spans.push(span);
}

// --- ProseMirror conversion ------------------------------------------------

pub fn blocks_to_document(blocks: &[Block]) -> Value {
    let content: Vec<Value> = blocks.iter().map(block_to_node).collect();
    let content = if content.is_empty() {
        vec![json!({ "type": "paragraph" })]
    } else {
        content
    };
    json!({ "type": "doc", "content": content })
}

fn block_to_node(block: &Block) -> Value {
    match block {
        Block::Paragraph(spans) => text_block("paragraph", None, spans),
        Block::Heading { level, content } => text_block("heading", Some(*level), content),
        Block::Blockquote(inner) => {
            let content: Vec<Value> = inner
                .iter()
                .map(block_to_node)
                .filter(|node| node.get("type").and_then(Value::as_str) != Some("horizontalRule"))
                .collect();
            json!({
                "type": "blockquote",
                "content": if content.is_empty() {
                    vec![json!({ "type": "paragraph" })]
                } else {
                    content
                }
            })
        }
        Block::BulletList(items) => list_node("bulletList", items),
        Block::OrderedList(items) => list_node("orderedList", items),
        Block::CodeBlock(code) => json!({
            "type": "codeBlock",
            "content": if code.is_empty() {
                Vec::<Value>::new()
            } else {
                vec![json!({ "type": "text", "text": code })]
            }
        }),
        Block::HorizontalRule => json!({ "type": "horizontalRule" }),
    }
}

fn text_block(node_type: &str, level: Option<u8>, spans: &[InlineSpan]) -> Value {
    let content: Vec<Value> = spans.iter().filter_map(span_to_nodes).flatten().collect();
    let mut node = json!({ "type": node_type });
    if let Some(level) = level {
        node["attrs"] = json!({ "level": level });
    }
    if !content.is_empty() {
        node["content"] = Value::Array(content);
    }
    node
}

fn list_node(node_type: &str, items: &[Vec<InlineSpan>]) -> Value {
    let content: Vec<Value> = items
        .iter()
        .map(|spans| {
            json!({
                "type": "listItem",
                "content": [text_block("paragraph", None, spans)]
            })
        })
        .collect();
    json!({ "type": node_type, "content": content })
}

fn span_to_nodes(span: &InlineSpan) -> Option<Vec<Value>> {
    if span.text.is_empty() {
        return None;
    }
    let mut marks = Vec::new();
    if span.bold {
        marks.push(json!({ "type": "bold" }));
    }
    if span.italic {
        marks.push(json!({ "type": "italic" }));
    }
    if span.strike {
        marks.push(json!({ "type": "strike" }));
    }
    if span.code {
        marks.push(json!({ "type": "code" }));
    }

    let mut nodes = Vec::new();
    let mut parts = span.text.split('\n').peekable();
    while let Some(part) = parts.next() {
        if !part.is_empty() {
            let mut node = json!({ "type": "text", "text": part });
            if !marks.is_empty() {
                node["marks"] = Value::Array(marks.clone());
            }
            nodes.push(node);
        }
        if parts.peek().is_some() {
            nodes.push(json!({ "type": "hardBreak" }));
        }
    }
    Some(nodes)
}

// --- Rendering -------------------------------------------------------------

pub fn document_headings(document: &Value) -> Vec<String> {
    let mut headings = Vec::new();
    if let Some(content) = document.get("content").and_then(Value::as_array) {
        for node in content {
            if node.get("type").and_then(Value::as_str) == Some("heading") {
                let text = node_text(node).trim().to_string();
                if !text.is_empty() {
                    headings.push(text);
                }
            }
        }
    }
    headings
}

pub fn node_text(node: &Value) -> String {
    if let Some(text) = node.get("text").and_then(Value::as_str) {
        return text.to_string();
    }
    if node.get("type").and_then(Value::as_str) == Some("hardBreak") {
        return "\n".to_string();
    }
    node.get("content")
        .and_then(Value::as_array)
        .map(|children| children.iter().map(node_text).collect::<Vec<_>>().join(""))
        .unwrap_or_default()
}

/// Top-level text blocks for the search index.
pub fn document_blocks(document: &Value) -> Vec<String> {
    document
        .get("content")
        .and_then(Value::as_array)
        .map(|children| {
            children
                .iter()
                .map(|node| node_text(node).trim().to_string())
                .filter(|text| !text.is_empty())
                .collect()
        })
        .unwrap_or_default()
}

pub fn render_markdown(document: &Value) -> (String, Vec<String>) {
    let mut warnings = Vec::new();
    let mut lines = Vec::new();
    if let Some(children) = document.get("content").and_then(Value::as_array) {
        for node in children {
            render_markdown_block(node, &mut lines, &mut warnings, 0);
        }
    }
    while lines.last().is_some_and(|line| line.is_empty()) {
        lines.pop();
    }
    let mut output = lines.join("\n");
    if !output.is_empty() {
        output.push('\n');
    }
    (output, warnings)
}

fn render_markdown_block(
    node: &Value,
    lines: &mut Vec<String>,
    warnings: &mut Vec<String>,
    depth: usize,
) {
    let indent = "  ".repeat(depth);
    match node.get("type").and_then(Value::as_str).unwrap_or_default() {
        "paragraph" => {
            lines.push(format!("{indent}{}", render_inline(node, warnings)));
            lines.push(String::new());
        }
        "heading" => {
            let level = node
                .pointer("/attrs/level")
                .and_then(Value::as_u64)
                .unwrap_or(1)
                .clamp(1, 6) as usize;
            lines.push(format!(
                "{indent}{} {}",
                "#".repeat(level),
                render_inline(node, warnings)
            ));
            lines.push(String::new());
        }
        "blockquote" => {
            let mut inner = Vec::new();
            if let Some(children) = node.get("content").and_then(Value::as_array) {
                for child in children {
                    render_markdown_block(child, &mut inner, warnings, 0);
                }
            }
            for line in inner {
                if line.is_empty() {
                    lines.push(format!("{indent}>"));
                } else {
                    lines.push(format!("{indent}> {line}"));
                }
            }
            lines.push(String::new());
        }
        "bulletList" | "orderedList" => {
            let ordered = node.get("type").and_then(Value::as_str) == Some("orderedList");
            if let Some(items) = node.get("content").and_then(Value::as_array) {
                for (index, item) in items.iter().enumerate() {
                    let marker = if ordered {
                        format!("{}.", index + 1)
                    } else {
                        "-".to_string()
                    };
                    let text = item_text(item);
                    lines.push(format!("{indent}{marker} {}", escape_markdown(&text)));
                }
            }
            lines.push(String::new());
        }
        "codeBlock" => {
            lines.push(format!("{indent}```"));
            for line in node_text(node).split('\n') {
                lines.push(format!("{indent}{line}"));
            }
            lines.push(format!("{indent}```"));
            lines.push(String::new());
        }
        "horizontalRule" => {
            lines.push(format!("{indent}---"));
            lines.push(String::new());
        }
        _ => {
            let text = node_text(node);
            if !text.trim().is_empty() {
                lines.push(format!("{indent}{}", escape_markdown(text.trim())));
                lines.push(String::new());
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

fn render_inline(node: &Value, warnings: &mut Vec<String>) -> String {
    let Some(children) = node.get("content").and_then(Value::as_array) else {
        return String::new();
    };
    let mut output = String::new();
    for child in children {
        if child.get("type").and_then(Value::as_str) == Some("hardBreak") {
            output.push_str("  \n");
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
        let mut rendered = escape_markdown(text);
        if marked("code") {
            rendered = format!("`{rendered}`");
        }
        if marked("strike") {
            rendered = format!("~~{rendered}~~");
        }
        if marked("italic") {
            rendered = format!("*{rendered}*");
        }
        if marked("bold") {
            rendered = format!("**{rendered}**");
        }
        if marked("underline") {
            push_warning(
                warnings,
                "Underline formatting was exported as plain text.".to_string(),
            );
        }
        if marked("link")
            && let Some(marks) = marks
            && let Some(href) = marks
                .iter()
                .find(|mark| mark.get("type").and_then(Value::as_str) == Some("link"))
                .and_then(|mark| mark.pointer("/attrs/href"))
                .and_then(Value::as_str)
        {
            rendered = format!("[{rendered}]({href})");
        }
        output.push_str(&rendered);
    }
    output
}

fn escape_markdown(text: &str) -> String {
    let mut output = String::with_capacity(text.len());
    for character in text.chars() {
        if matches!(character, '\\' | '*' | '_' | '`' | '[' | ']') {
            output.push('\\');
        }
        output.push(character);
    }
    output
}

pub fn render_text(document: &Value) -> (String, Vec<String>) {
    let mut warnings = Vec::new();
    let mut lines = Vec::new();
    if let Some(children) = document.get("content").and_then(Value::as_array) {
        for node in children {
            match node.get("type").and_then(Value::as_str).unwrap_or_default() {
                "heading" => {
                    push_warning(
                        &mut warnings,
                        "Plain text does not preserve heading levels.".to_string(),
                    );
                    lines.push(node_text(node).trim().to_string());
                }
                "horizontalRule" => {
                    lines.push("***".to_string());
                }
                "bulletList" | "orderedList" => {
                    push_warning(
                        &mut warnings,
                        "Plain text does not preserve list formatting.".to_string(),
                    );
                    if let Some(items) = node.get("content").and_then(Value::as_array) {
                        for item in items {
                            lines.push(format!("- {}", item_text(item)));
                        }
                    }
                }
                "codeBlock" => {
                    push_warning(
                        &mut warnings,
                        "Plain text does not preserve code block formatting.".to_string(),
                    );
                    lines.push(node_text(node).trim_end().to_string());
                }
                _ => lines.push(node_text(node).trim_end().to_string()),
            }
            lines.push(String::new());
        }
    }
    push_warning(
        &mut warnings,
        "Plain text does not preserve emphasis or links.".to_string(),
    );
    while lines.last().is_some_and(|line| line.is_empty()) {
        lines.pop();
    }
    let mut output = lines.join("\n");
    if !output.is_empty() {
        output.push('\n');
    }
    (output, warnings)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_document() -> Value {
        json!({
            "type": "doc",
            "content": [
                { "type": "heading", "attrs": { "level": 2 }, "content": [
                    { "type": "text", "text": "The Salt Road" }
                ]},
                { "type": "paragraph", "content": [
                    { "type": "text", "text": "The tide went out " },
                    { "type": "text", "text": "at dawn", "marks": [{ "type": "italic" }] },
                    { "type": "text", "text": " and did not come back." }
                ]},
                { "type": "horizontalRule" }
            ]
        })
    }

    #[test]
    fn markdown_keeps_headings_emphasis_and_scene_breaks() {
        let (blocks, warnings) = parse_markdown(
            "## The Salt Road\n\nThe tide went out *at dawn* and did not come back.\n\n---\n",
        );
        assert!(warnings.is_empty());
        let document = blocks_to_document(&blocks);
        assert_eq!(document["content"][0]["type"], "heading");
        assert_eq!(
            document["content"][1]["content"][1]["marks"][0]["type"],
            "italic"
        );
        assert_eq!(document["content"][2]["type"], "horizontalRule");
    }

    #[test]
    fn markdown_round_trip_preserves_text_and_structure() {
        let document = sample_document();
        let (markdown, warnings) = render_markdown(&document);
        assert!(warnings.is_empty());
        let (blocks, parse_warnings) = parse_markdown(&markdown);
        assert!(parse_warnings.is_empty());
        let round_tripped = blocks_to_document(&blocks);
        assert_eq!(node_text(&round_tripped), node_text(&document));
        assert_eq!(round_tripped["content"][0]["type"], "heading");
        assert_eq!(round_tripped["content"][2]["type"], "horizontalRule");
        assert_eq!(
            round_tripped["content"][1]["content"][1]["marks"][0]["type"],
            "italic"
        );
    }

    #[test]
    fn text_import_splits_paragraphs_on_blank_lines() {
        let (blocks, _) = parse_text("First line\ncontinues.\n\nSecond paragraph.");
        assert_eq!(
            blocks,
            vec![
                Block::Paragraph(vec![InlineSpan::new("First line continues.")]),
                Block::Paragraph(vec![InlineSpan::new("Second paragraph.")]),
            ]
        );
    }

    #[test]
    fn links_and_images_become_text_with_warnings() {
        let (blocks, warnings) =
            parse_markdown("See [the map](https://example.com) and ![alt](image.png).");
        let text = node_text(&blocks_to_document(&blocks));
        assert!(text.contains("the map"));
        assert!(text.contains("alt"));
        assert_eq!(warnings.len(), 2);
    }

    #[test]
    fn plain_text_export_reports_lost_formatting() {
        let (text, warnings) = render_text(&sample_document());
        assert!(text.contains("The Salt Road"));
        assert!(warnings.iter().any(|warning| warning.contains("heading")));
        assert!(warnings.iter().any(|warning| warning.contains("emphasis")));
    }
}

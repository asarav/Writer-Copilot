//! Minimal deterministic PDF 1.4 writer for committed manuscript chapters.
//!
//! The writer uses the built-in PDF Times fonts (no font embedding, no
//! external tools, no timestamps). It supports title page, chapter pages,
//! headings, paragraphs with bold/italic, block quotes, lists, scene breaks,
//! and code blocks as plain text. Unsupported constructs are reported as
//! warnings by the shared publication rules.

use serde_json::Value;

use crate::domain::document_formats::node_text;
use crate::domain::error::CoreResult;
use crate::domain::publication::{collect_publication_warnings, win_ansi_byte};
use crate::dto::PublicationSettings;

const TIMES_ROMAN: [u16; 95] = [
    250, 333, 408, 500, 500, 833, 778, 180, 333, 333, // 32-41
    500, 564, 250, 333, 250, 278, 500, 500, 500, 500, // 42-51
    500, 500, 500, 500, 500, 500, 278, 278, 564, 564, // 52-61
    564, 444, 921, 722, 667, 667, 722, 611, 556, 722, // 62-71
    722, 333, 389, 722, 611, 889, 722, 722, 556, 722, // 72-81
    667, 556, 611, 722, 722, 944, 722, 722, 611, 333, // 82-91
    278, 333, 469, 500, 333, 444, 500, 444, 500, 444, // 92-101
    333, 500, 500, 278, 278, 500, 278, 778, 500, 500, // 102-111
    500, 500, 500, 333, 389, 278, 500, 500, 722, 500, // 112-121
    444, 480, 200, 480, 541, // 122-126
];

const TIMES_BOLD: [u16; 95] = [
    250, 333, 555, 500, 500, 1000, 833, 278, 333, 333, // 32-41
    500, 570, 250, 333, 250, 278, 500, 500, 500, 500, // 42-51
    500, 500, 500, 500, 500, 500, 333, 333, 570, 570, // 52-61
    570, 500, 930, 722, 667, 722, 722, 667, 611, 778, // 62-71
    778, 389, 500, 778, 667, 944, 722, 778, 611, 778, // 72-81
    722, 556, 667, 722, 722, 1000, 722, 722, 667, 333, // 82-91
    278, 333, 581, 500, 333, 500, 556, 444, 556, 444, // 92-101
    333, 500, 556, 278, 333, 556, 278, 833, 556, 500, // 102-111
    556, 556, 444, 389, 333, 556, 500, 722, 500, 500, // 112-121
    444, 394, 220, 394, 520, // 122-126
];

#[derive(Clone, Copy, PartialEq, Eq)]
enum Font {
    Roman,
    Bold,
    Italic,
    BoldItalic,
}

impl Font {
    fn resource(self) -> &'static str {
        match self {
            Self::Roman => "F1",
            Self::Bold => "F2",
            Self::Italic => "F3",
            Self::BoldItalic => "F4",
        }
    }

    fn width_units(self, character: char) -> u32 {
        let byte = win_ansi_byte(character).unwrap_or(b'?');
        if !(32..=126).contains(&byte) {
            return 500;
        }
        let index = (byte - 32) as usize;
        match self {
            Self::Roman | Self::Italic => TIMES_ROMAN[index] as u32,
            Self::Bold | Self::BoldItalic => TIMES_BOLD[index] as u32,
        }
    }
}

fn measure(text: &str, font: Font, size: f32) -> f32 {
    text.chars()
        .filter(|character| !character.is_control())
        .map(|character| font.width_units(character) as f32)
        .sum::<f32>()
        * size
        / 1000.0
}

#[derive(Clone)]
enum Token {
    Word {
        text: String,
        font: Font,
        space_before: bool,
    },
    Break,
}

struct TokenBuilder {
    tokens: Vec<Token>,
    word: String,
    word_font: Font,
    pending_space: bool,
}

impl TokenBuilder {
    fn new() -> Self {
        Self {
            tokens: Vec::new(),
            word: String::new(),
            word_font: Font::Roman,
            pending_space: false,
        }
    }

    fn push_text(&mut self, text: &str, font: Font) {
        for character in text.chars() {
            if character == '\n' || character == '\r' {
                self.flush_word();
                self.tokens.push(Token::Break);
                self.pending_space = false;
            } else if character.is_whitespace() {
                self.flush_word();
                self.pending_space = true;
            } else {
                if self.word.is_empty() {
                    self.word_font = font;
                } else if self.word_font != font {
                    let piece = std::mem::take(&mut self.word);
                    let space_before = std::mem::take(&mut self.pending_space);
                    self.tokens.push(Token::Word {
                        text: piece,
                        font: self.word_font,
                        space_before,
                    });
                    self.word_font = font;
                }
                self.word.push(character);
            }
        }
    }

    fn flush_word(&mut self) {
        if self.word.is_empty() {
            return;
        }
        let text = std::mem::take(&mut self.word);
        let space_before =
            self.pending_space && !matches!(self.tokens.last(), None | Some(Token::Break));
        self.pending_space = false;
        self.tokens.push(Token::Word {
            text,
            font: self.word_font,
            space_before,
        });
    }

    fn hard_break(&mut self) {
        self.flush_word();
        self.tokens.push(Token::Break);
        self.pending_space = false;
    }

    fn finish(mut self) -> Vec<Token> {
        self.flush_word();
        self.tokens
    }
}

fn collect_inline_tokens(node: &Value, force_italic: bool, builder: &mut TokenBuilder) {
    let node_type = node.get("type").and_then(Value::as_str).unwrap_or_default();
    if node_type == "hardBreak" {
        builder.hard_break();
        return;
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
        let font = match (bold, italic) {
            (true, true) => Font::BoldItalic,
            (true, false) => Font::Bold,
            (false, true) => Font::Italic,
            (false, false) => Font::Roman,
        };
        builder.push_text(text, font);
        return;
    }
    if let Some(children) = node.get("content").and_then(Value::as_array) {
        for child in children {
            collect_inline_tokens(child, force_italic, builder);
        }
    }
}

fn paragraph_tokens(node: &Value, force_italic: bool) -> Vec<Token> {
    let mut builder = TokenBuilder::new();
    collect_inline_tokens(node, force_italic, &mut builder);
    builder.finish()
}

#[derive(Clone)]
struct WordPiece {
    text: String,
    font: Font,
    gap: f32,
    width: f32,
}

fn split_word(text: &str, font: Font, size: f32, limit: f32) -> Vec<String> {
    let mut parts = Vec::new();
    let mut current = String::new();
    let mut width = 0.0f32;
    for character in text.chars() {
        let character_width = measure(&character.to_string(), font, size);
        if !current.is_empty() && width + character_width > limit {
            parts.push(std::mem::take(&mut current));
            width = 0.0;
        }
        current.push(character);
        width += character_width;
    }
    if !current.is_empty() {
        parts.push(current);
    }
    parts
}

#[allow(clippy::too_many_arguments)]
fn push_word(
    lines: &mut Vec<Vec<WordPiece>>,
    text: &str,
    font: Font,
    width: f32,
    gap: f32,
    line_width: &mut f32,
    limit: f32,
    font_size: f32,
) {
    let line_empty = lines.last().is_some_and(Vec::is_empty);
    if line_empty && width > limit {
        let parts = split_word(text, font, font_size, limit);
        let count = parts.len();
        for (index, part) in parts.into_iter().enumerate() {
            let part_width = measure(&part, font, font_size);
            lines.last_mut().expect("line").push(WordPiece {
                text: part,
                font,
                gap: 0.0,
                width: part_width,
            });
            *line_width = part_width;
            if index + 1 < count {
                lines.push(Vec::new());
                *line_width = 0.0;
            }
        }
    } else {
        lines.last_mut().expect("line").push(WordPiece {
            text: text.to_string(),
            font,
            gap,
            width,
        });
        *line_width += gap + width;
    }
}

fn wrap_tokens(
    tokens: &[Token],
    font_size: f32,
    width_first: f32,
    width_rest: f32,
) -> Vec<Vec<WordPiece>> {
    let mut lines: Vec<Vec<WordPiece>> = vec![Vec::new()];
    let mut line_width = 0.0f32;
    let rest_limit = width_rest.max(font_size * 2.0);
    let mut limit = width_first.max(font_size * 2.0);
    let space = font_size * 0.25;

    for token in tokens {
        match token {
            Token::Break => {
                lines.push(Vec::new());
                line_width = 0.0;
                limit = rest_limit;
            }
            Token::Word {
                text,
                font,
                space_before,
            } => {
                let width = measure(text, *font, font_size);
                let line_empty = lines.last().is_some_and(Vec::is_empty);
                let gap = if !line_empty && *space_before {
                    space
                } else {
                    0.0
                };
                if !line_empty && line_width + gap + width > limit {
                    lines.push(Vec::new());
                    line_width = 0.0;
                    limit = rest_limit;
                    push_word(
                        &mut lines,
                        text,
                        *font,
                        width,
                        0.0,
                        &mut line_width,
                        limit,
                        font_size,
                    );
                } else {
                    push_word(
                        &mut lines,
                        text,
                        *font,
                        width,
                        gap,
                        &mut line_width,
                        limit,
                        font_size,
                    );
                }
            }
        }
    }
    if lines.len() > 1 && lines.last().is_some_and(Vec::is_empty) {
        lines.pop();
    }
    lines
}

fn pdf_string(text: &str) -> String {
    let mut output = String::from("(");
    for character in text.chars() {
        let byte = win_ansi_byte(character).unwrap_or(b'?');
        match byte {
            b'(' | b')' | b'\\' => {
                output.push('\\');
                output.push(byte as char);
            }
            0x20..=0x7e => output.push(byte as char),
            0x09 | 0x0a | 0x0d => output.push(' '),
            _ => output.push_str(&format!("\\{byte:03o}")),
        }
    }
    output.push(')');
    output
}

struct PdfWriter {
    width: f32,
    height: f32,
    margin_x: f32,
    top: f32,
    bottom: f32,
    content_width: f32,
    body_size: f32,
    leading: f32,
    pages: Vec<Vec<String>>,
    y: f32,
}

impl PdfWriter {
    fn new(settings: &PublicationSettings) -> Self {
        let (width, height) = settings.trim_size.points();
        let margin_x = (width * 0.11).max(36.0);
        let top = (height * 0.095).max(42.0);
        let bottom = (height * 0.11).max(46.0);
        let body_size = settings.body_font_size as f32;
        let leading = body_size * settings.line_height as f32 / 100.0;
        Self {
            width,
            height,
            margin_x,
            top,
            bottom,
            content_width: width - 2.0 * margin_x,
            body_size,
            leading,
            pages: vec![Vec::new()],
            y: height - top,
        }
    }

    fn draw_at(&mut self, text: &str, font: Font, size: f32, x: f32, baseline: f32) {
        if text.is_empty() {
            return;
        }
        let operation = format!(
            "BT /{} {:.2} Tf 1 0 0 1 {:.2} {:.2} Tm {} Tj ET",
            font.resource(),
            size,
            x,
            baseline,
            pdf_string(text)
        );
        self.pages.last_mut().expect("page").push(operation);
    }

    fn new_page(&mut self) {
        self.pages.push(Vec::new());
        self.y = self.height - self.top;
    }

    fn ensure_space(&mut self, needed: f32) {
        if self.y - needed < self.bottom {
            self.new_page();
        }
    }

    fn draw_line(&mut self, line: &[WordPiece], x: f32, baseline: f32, size: f32) {
        let mut cursor = x;
        for piece in line {
            cursor += piece.gap;
            self.draw_at(&piece.text, piece.font, size, cursor, baseline);
            cursor += piece.width;
        }
    }

    fn draw_flow(
        &mut self,
        lines: &[Vec<WordPiece>],
        first_indent: f32,
        left_indent: f32,
        leading: f32,
        size: f32,
        center: bool,
    ) {
        for (index, line) in lines.iter().enumerate() {
            self.ensure_space(leading);
            self.y -= leading;
            if line.is_empty() {
                continue;
            }
            let x = if center {
                let line_width: f32 = line.iter().map(|piece| piece.gap + piece.width).sum();
                self.margin_x
                    + left_indent
                    + ((self.content_width - left_indent - line_width) / 2.0).max(0.0)
            } else if index == 0 {
                self.margin_x + left_indent + first_indent
            } else {
                self.margin_x + left_indent
            };
            self.draw_line(line, x, self.y, size);
        }
    }

    fn draw_centered_absolute(
        &mut self,
        text: &str,
        font: Font,
        size: f32,
        leading: f32,
        baseline: &mut f32,
    ) {
        let mut builder = TokenBuilder::new();
        builder.push_text(text, font);
        let tokens = builder.finish();
        let lines = wrap_tokens(&tokens, size, self.content_width, self.content_width);
        for line in lines {
            let line_width: f32 = line.iter().map(|piece| piece.gap + piece.width).sum();
            let mut cursor = self.margin_x + ((self.content_width - line_width) / 2.0).max(0.0);
            for piece in &line {
                cursor += piece.gap;
                self.draw_at(&piece.text, piece.font, size, cursor, *baseline);
                cursor += piece.width;
            }
            *baseline -= leading;
        }
    }

    fn render_title_page(&mut self, settings: &PublicationSettings) {
        let mut baseline = self.height * 0.60;
        let title_size = if settings.title.chars().count() > 48 {
            20.0
        } else {
            26.0
        };
        self.draw_centered_absolute(
            &settings.title,
            Font::Bold,
            title_size,
            title_size * 1.25,
            &mut baseline,
        );
        if !settings.author.is_empty() {
            baseline -= 10.0;
            self.draw_centered_absolute(&settings.author, Font::Roman, 13.0, 18.0, &mut baseline);
        }
        let mut footer = self.height * 0.2;
        if !settings.publisher.is_empty() {
            self.draw_centered_absolute(&settings.publisher, Font::Roman, 10.0, 14.0, &mut footer);
        }
        if !settings.rights.is_empty() {
            footer -= 6.0;
            self.draw_centered_absolute(&settings.rights, Font::Roman, 8.5, 12.0, &mut footer);
        }
    }

    fn render_chapter(&mut self, book_title: Option<&str>, document_title: &str, content: &Value) {
        self.new_page();
        if let Some(book_title) = book_title {
            let mut builder = TokenBuilder::new();
            builder.push_text(&book_title.to_uppercase(), Font::Roman);
            let tokens = builder.finish();
            let lines = wrap_tokens(&tokens, 8.5, self.content_width, self.content_width);
            self.draw_flow(&lines, 0.0, 0.0, 15.0, 8.5, true);
            if self.y > self.bottom {
                self.y -= 4.0;
            }
        }
        let title_size = 19.0;
        let mut builder = TokenBuilder::new();
        builder.push_text(document_title, Font::Bold);
        let tokens = builder.finish();
        let lines = wrap_tokens(&tokens, title_size, self.content_width, self.content_width);
        self.draw_flow(&lines, 0.0, 0.0, title_size * 1.25, title_size, true);
        self.y -= self.leading * 0.35;

        let mut first_paragraph = true;
        if let Some(children) = content.get("content").and_then(Value::as_array) {
            for child in children {
                self.render_block(child, &mut first_paragraph);
            }
        }
    }

    fn render_block(&mut self, node: &Value, first_paragraph: &mut bool) {
        let node_type = node.get("type").and_then(Value::as_str).unwrap_or_default();
        match node_type {
            "paragraph" => {
                let tokens = paragraph_tokens(node, false);
                if tokens.is_empty() {
                    return;
                }
                let indent = if *first_paragraph {
                    0.0
                } else {
                    (self.body_size * 1.45).min(20.0)
                };
                let lines = wrap_tokens(
                    &tokens,
                    self.body_size,
                    self.content_width - indent,
                    self.content_width,
                );
                self.draw_flow(&lines, indent, 0.0, self.leading, self.body_size, false);
                *first_paragraph = false;
            }
            "heading" => {
                let level = node
                    .get("attrs")
                    .and_then(|attrs| attrs.get("level"))
                    .and_then(Value::as_u64)
                    .unwrap_or(1);
                let size = match level {
                    1 => self.body_size + 4.0,
                    2 => self.body_size + 2.0,
                    _ => self.body_size + 1.0,
                };
                self.ensure_space(size * 1.25);
                self.y -= self.leading * 0.55;
                let tokens = paragraph_tokens(node, false);
                let lines = wrap_tokens(&tokens, size, self.content_width, self.content_width);
                self.draw_flow(&lines, 0.0, 0.0, size * 1.25, size, false);
                self.y -= self.leading * 0.2;
                *first_paragraph = true;
            }
            "blockquote" => {
                self.ensure_space(self.leading * 0.5);
                self.y -= self.leading * 0.3;
                let left_indent = 24.0f32.min(self.content_width * 0.2);
                if let Some(children) = node.get("content").and_then(Value::as_array) {
                    for child in children {
                        let child_type = child
                            .get("type")
                            .and_then(Value::as_str)
                            .unwrap_or_default();
                        if child_type == "paragraph" {
                            let tokens = paragraph_tokens(child, true);
                            let width = self.content_width - 2.0 * left_indent;
                            let lines = wrap_tokens(&tokens, self.body_size, width, width);
                            self.draw_flow(
                                &lines,
                                0.0,
                                left_indent,
                                self.leading,
                                self.body_size,
                                false,
                            );
                        } else {
                            self.render_block(child, first_paragraph);
                        }
                    }
                }
                self.ensure_space(self.leading * 0.4);
                self.y -= self.leading * 0.3;
                *first_paragraph = true;
            }
            "bulletList" | "orderedList" => {
                let ordered = node_type == "orderedList";
                let start = node
                    .get("attrs")
                    .and_then(|attrs| attrs.get("start"))
                    .and_then(Value::as_u64)
                    .unwrap_or(1);
                let left_indent = (self.body_size * 1.6).min(22.0);
                let item_width = self.content_width - left_indent;
                let mut number = start;
                if let Some(items) = node.get("content").and_then(Value::as_array) {
                    for item in items {
                        let marker = if ordered {
                            let marker = format!("{number}.");
                            number += 1;
                            marker
                        } else {
                            "•".to_string()
                        };
                        let mut marker_builder = TokenBuilder::new();
                        marker_builder.push_text(&marker, Font::Roman);
                        let mut tokens = marker_builder.finish();
                        let mut item_blocks: Vec<&Value> = item
                            .get("content")
                            .and_then(Value::as_array)
                            .map(|blocks| blocks.iter().collect())
                            .unwrap_or_default();
                        let mut inline_done = false;
                        for block in item_blocks.drain(..) {
                            let block_type = block
                                .get("type")
                                .and_then(Value::as_str)
                                .unwrap_or_default();
                            if block_type == "paragraph" && !inline_done {
                                let mut child_tokens = paragraph_tokens(block, false);
                                if let Some(Token::Word { space_before, .. }) = child_tokens
                                    .iter_mut()
                                    .find(|token| matches!(token, Token::Word { .. }))
                                {
                                    *space_before = true;
                                }
                                tokens.extend(child_tokens);
                                inline_done = true;
                            } else {
                                if inline_done {
                                    let lines = wrap_tokens(
                                        &tokens,
                                        self.body_size,
                                        item_width,
                                        item_width,
                                    );
                                    self.draw_flow(
                                        &lines,
                                        0.0,
                                        left_indent,
                                        self.leading,
                                        self.body_size,
                                        false,
                                    );
                                    tokens.clear();
                                    inline_done = false;
                                }
                                self.render_block(block, first_paragraph);
                            }
                        }
                        if !tokens.is_empty() {
                            let lines =
                                wrap_tokens(&tokens, self.body_size, item_width, item_width);
                            self.draw_flow(
                                &lines,
                                0.0,
                                left_indent,
                                self.leading,
                                self.body_size,
                                false,
                            );
                        }
                    }
                }
                *first_paragraph = true;
            }
            "codeBlock" => {
                let size = (self.body_size - 1.0).max(8.0);
                let leading = size * 1.3;
                self.ensure_space(leading * 0.5);
                self.y -= self.leading * 0.3;
                let text = node_text(node).replace('\t', "    ");
                let mut builder = TokenBuilder::new();
                builder.push_text(&text, Font::Roman);
                let tokens = builder.finish();
                let left_indent = 18.0f32.min(self.content_width * 0.15);
                let width = self.content_width - left_indent;
                let lines = wrap_tokens(&tokens, size, width, width);
                self.draw_flow(&lines, 0.0, left_indent, leading, size, false);
                self.ensure_space(self.leading * 0.3);
                self.y -= self.leading * 0.2;
                *first_paragraph = true;
            }
            "horizontalRule" => {
                self.ensure_space(self.leading * 2.4);
                self.y -= self.leading * 0.9;
                let mut builder = TokenBuilder::new();
                builder.push_text("* * *", Font::Roman);
                let tokens = builder.finish();
                let lines = wrap_tokens(
                    &tokens,
                    self.body_size,
                    self.content_width,
                    self.content_width,
                );
                self.draw_flow(&lines, 0.0, 0.0, self.leading, self.body_size, true);
                self.y -= self.leading * 0.5;
                *first_paragraph = true;
            }
            _ => {
                let text = node_text(node);
                if text.trim().is_empty() {
                    return;
                }
                let mut builder = TokenBuilder::new();
                builder.push_text(&text, Font::Roman);
                let tokens = builder.finish();
                let lines = wrap_tokens(
                    &tokens,
                    self.body_size,
                    self.content_width,
                    self.content_width,
                );
                self.draw_flow(&lines, 0.0, 0.0, self.leading, self.body_size, false);
                *first_paragraph = false;
            }
        }
    }

    fn add_page_numbers(&mut self) {
        let size = 9.0;
        for index in 1..self.pages.len() {
            let label = (index + 1).to_string();
            let width = measure(&label, Font::Roman, size);
            let x = self.width / 2.0 - width / 2.0;
            let y = self.bottom - 20.0;
            let operation = format!(
                "BT /F1 {:.2} Tf 1 0 0 1 {:.2} {:.2} Tm {} Tj ET",
                size,
                x,
                y,
                pdf_string(&label)
            );
            self.pages[index].push(operation);
        }
    }

    fn build(&self) -> Vec<u8> {
        let page_count = self.pages.len();
        let mut objects: Vec<Vec<u8>> = Vec::new();
        let font_object = |base_font: &str| -> Vec<u8> {
            format!(
                "<< /Type /Font /Subtype /Type1 /BaseFont /{base_font} /Encoding /WinAnsiEncoding >>"
            )
            .into_bytes()
        };
        let media_box = format!("[0 0 {:.2} {:.2}]", self.width, self.height);

        // 1: catalog, 2: pages, 3-6: fonts.
        let mut kids = Vec::new();
        let mut page_objects: Vec<(usize, Vec<u8>)> = Vec::new();
        let mut content_objects: Vec<(usize, Vec<u8>)> = Vec::new();
        for (index, page) in self.pages.iter().enumerate() {
            let page_object = 8 + 2 * index;
            let content_object = 7 + 2 * index;
            kids.push(format!("{page_object} 0 R"));
            let content = page.join("\n");
            let mut stream = format!("<< /Length {} >>\nstream\n", content.len()).into_bytes();
            stream.extend_from_slice(content.as_bytes());
            stream.extend_from_slice(b"\nendstream");
            content_objects.push((content_object, stream));
            let page = format!(
                "<< /Type /Page /Parent 2 0 R /MediaBox {media_box} /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> >> /Contents {content_object} 0 R >>"
            )
            .into_bytes();
            page_objects.push((page_object, page));
        }

        objects.push(b"<< /Type /Catalog /Pages 2 0 R >>".to_vec());
        objects.push(
            format!(
                "<< /Type /Pages /Kids [{}] /Count {page_count} /MediaBox {media_box} >>",
                kids.join(" ")
            )
            .into_bytes(),
        );
        objects.push(font_object("Times-Roman"));
        objects.push(font_object("Times-Bold"));
        objects.push(font_object("Times-Italic"));
        objects.push(font_object("Times-BoldItalic"));

        let total_objects = 6 + page_count * 2;
        let mut slots: Vec<Option<Vec<u8>>> = vec![None; total_objects];
        for (index, object) in objects.into_iter().enumerate() {
            slots[index] = Some(object);
        }
        for (number, object) in content_objects.into_iter().chain(page_objects) {
            slots[number - 1] = Some(object);
        }

        let mut output: Vec<u8> = b"%PDF-1.4\n%\xE2\xE3\xCF\xD3\n".to_vec();
        let mut offsets = Vec::with_capacity(total_objects);
        for (index, object) in slots.into_iter().enumerate() {
            let number = index + 1;
            offsets.push(output.len());
            output.extend_from_slice(format!("{number} 0 obj\n").as_bytes());
            output.extend_from_slice(&object.unwrap_or_else(|| b"<< >>".to_vec()));
            output.extend_from_slice(b"\nendobj\n");
        }
        let xref_offset = output.len();
        output.extend_from_slice(format!("xref\n0 {}\n", total_objects + 1).as_bytes());
        output.extend_from_slice(b"0000000000 65535 f \n");
        for offset in offsets {
            output.extend_from_slice(format!("{offset:010} 00000 n \n").as_bytes());
        }
        output.extend_from_slice(
            format!(
                "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n",
                total_objects + 1
            )
            .as_bytes(),
        );
        output
    }
}

pub fn write_pdf(
    chapters: &[(String, String, Value)],
    settings: &PublicationSettings,
) -> CoreResult<(Vec<u8>, Vec<String>)> {
    let mut warnings = Vec::new();
    for (_, _, content) in chapters {
        collect_publication_warnings(content, true, &mut warnings);
    }

    let mut writer = PdfWriter::new(settings);
    writer.render_title_page(settings);
    let mut previous_book = String::new();
    for (book_title, document_title, content) in chapters {
        let book = if *book_title != previous_book {
            previous_book.clone_from(book_title);
            Some(book_title.as_str())
        } else {
            None
        };
        writer.render_chapter(book, document_title, content);
    }
    writer.add_page_numbers();
    Ok((writer.build(), warnings))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::publication::TrimSize;

    fn settings() -> PublicationSettings {
        PublicationSettings {
            title: "The Cartographer's Daughter".to_string(),
            author: "A. Author".to_string(),
            language: "en".to_string(),
            publisher: "Harbour Press".to_string(),
            rights: "All rights reserved.".to_string(),
            trim_size: TrimSize::Trade,
            body_font_size: 11,
            line_height: 150,
            updated_at: String::new(),
        }
    }

    #[test]
    fn writes_a_valid_pdf_structure_with_title_and_chapters() {
        let content = serde_json::json!({
            "type": "doc",
            "content": [
                { "type": "paragraph", "content": [
                    { "type": "text", "text": "The tide went out " },
                    { "type": "text", "text": "at dawn", "marks": [{ "type": "italic" }] },
                    { "type": "text", "text": "." }
                ]},
                { "type": "horizontalRule" },
                { "type": "paragraph", "content": [{ "type": "text", "text": "A new scene began." }] }
            ]
        });
        let chapters = vec![("Book One".to_string(), "The Salt Road".to_string(), content)];
        let (bytes, warnings) = write_pdf(&chapters, &settings()).expect("pdf");
        assert!(warnings.is_empty(), "warnings: {warnings:?}");
        let text = String::from_utf8_lossy(&bytes);
        assert!(text.starts_with("%PDF-1.4\n"));
        assert!(text.contains("/Type /Catalog"));
        assert!(text.contains("/BaseFont /Times-Roman"));
        assert!(text.contains("/BaseFont /Times-Bold"));
        assert!(text.contains("(The) Tj"));
        assert!(text.contains("(Cartographer's) Tj"));
        assert!(text.contains("(Daughter) Tj"));
        assert!(text.contains("(Salt) Tj"));
        assert!(text.contains("(Road) Tj"));
        assert!(text.contains("(tide) Tj"));
        assert!(text.matches("(*) Tj").count() >= 3);
        assert!(text.trim_end().ends_with("%%EOF"));
        assert!(text.contains("startxref"));
    }

    #[test]
    fn output_is_deterministic_and_reports_unsupported_formatting() {
        let content = serde_json::json!({
            "type": "doc",
            "content": [
                { "type": "paragraph", "content": [
                    { "type": "text", "text": "A link", "marks": [{ "type": "link" }] },
                    { "type": "text", "text": " and a character 漢." }
                ]},
                { "type": "codeBlock", "content": [{ "type": "text", "text": "let x = 1;" }] }
            ]
        });
        let chapters = vec![("Book One".to_string(), "Encoded".to_string(), content)];
        let (first, warnings) = write_pdf(&chapters, &settings()).expect("pdf");
        let (second, _) = write_pdf(&chapters, &settings()).expect("pdf again");
        assert_eq!(first, second);
        assert!(warnings.iter().any(|warning| warning.contains("Links")));
        assert!(
            warnings
                .iter()
                .any(|warning| warning.contains("Code blocks"))
        );
        assert!(warnings.iter().any(|warning| warning.contains("replaced")));
        let text = String::from_utf8_lossy(&first);
        assert!(text.contains('?'));
    }

    #[test]
    fn wraps_long_paragraphs_across_pages() {
        let paragraph = "word ".repeat(3000);
        let content = serde_json::json!({
            "type": "doc",
            "content": [{ "type": "paragraph", "content": [
                { "type": "text", "text": paragraph.trim() }
            ]}]
        });
        let chapters = vec![("Book One".to_string(), "Long".to_string(), content)];
        let (bytes, warnings) = write_pdf(&chapters, &settings()).expect("pdf");
        assert!(warnings.is_empty());
        let text = String::from_utf8_lossy(&bytes);
        let page_count = text.matches("/Type /Page ").count();
        assert!(page_count > 2, "expected multiple pages, got {page_count}");
    }
}

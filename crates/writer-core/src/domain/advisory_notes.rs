//! Pure parsing and bounds for cited advisory notes extracted from local drafts.
//!
//! Model output is untrusted plain text. This module separates observation
//! from suggestion, collects citation labels, strips citation tokens from
//! display text, enforces fixed bounds, and never interprets markup or URLs.

use crate::domain::local_assistant::LocalAssistantTemplateId;

pub const ADVISORY_MAX_NOTES_PER_RUN: usize = 6;
pub const ADVISORY_MAX_ANCHORS_PER_NOTE: usize = 8;
pub const ADVISORY_MAX_TITLE_CHARS: usize = 120;
pub const ADVISORY_MAX_BODY_CHARS: usize = 1200;
pub const ADVISORY_MAX_DIMENSION_CHARS: usize = 80;
pub const ADVISORY_MAX_ALTERNATIVES_CHARS: usize = 1200;
pub const ADVISORY_MAX_UNCERTAINTY_CHARS: usize = 600;
pub const ADVISORY_MAX_EXCERPT_CHARS: usize = 600;
pub const ADVISORY_NOT_STATED: &str = "Not stated by the model";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedAdvisoryNote {
    pub title: String,
    pub observation: String,
    pub suggestion: String,
    pub dimension: Option<String>,
    pub alternatives: Option<String>,
    pub uncertainty: Option<String>,
    pub labels: Vec<String>,
}

pub fn is_creative_template(template_id: LocalAssistantTemplateId) -> bool {
    matches!(
        template_id,
        LocalAssistantTemplateId::ExploreCreativeAngles
            | LocalAssistantTemplateId::SuggestStoryDirections
    )
}

fn clean_text(value: &str, max_chars: usize) -> String {
    let mut cleaned = String::new();
    let normalized = value.replace("\r\n", "\n").replace('\r', "\n");
    for character in normalized.chars() {
        if character == '\n' {
            cleaned.push('\n');
        } else if character == '\t' {
            cleaned.push(' ');
        } else if !character.is_control() {
            cleaned.push(character);
        }
    }
    let lines: Vec<&str> = cleaned
        .lines()
        .map(|line| line.trim_end())
        .collect::<Vec<_>>();
    let mut result = lines.join("\n");
    while result.contains("\n\n\n") {
        result = result.replace("\n\n\n", "\n\n");
    }
    let trimmed = result.trim();
    if trimmed.chars().count() > max_chars {
        let mut cut: String = trimmed.chars().take(max_chars.saturating_sub(1)).collect();
        cut.push('…');
        cut
    } else {
        trimmed.to_string()
    }
}

/// Collect `[C#]` labels in order, remove them from display text, and dedupe.
fn extract_citations(value: &str, labels: &mut Vec<String>) -> String {
    let chars: Vec<char> = value.chars().collect();
    let mut output = String::new();
    let mut index = 0usize;
    while index < chars.len() {
        if chars[index] == '[' {
            let mut cursor = index + 1;
            if cursor < chars.len() && (chars[cursor] == 'C' || chars[cursor] == 'c') {
                cursor += 1;
                let start = cursor;
                while cursor < chars.len() && chars[cursor].is_ascii_digit() {
                    cursor += 1;
                }
                if cursor > start && cursor < chars.len() && chars[cursor] == ']' {
                    let number: String = chars[start..cursor].iter().collect();
                    let label = format!("C{}", number.trim_start_matches('0'));
                    let label = if label == "C" {
                        "C0".to_string()
                    } else {
                        label
                    };
                    if !labels.contains(&label) && labels.len() < ADVISORY_MAX_ANCHORS_PER_NOTE {
                        labels.push(label);
                    }
                    index = cursor + 1;
                    while output.ends_with(' ') {
                        output.pop();
                    }
                    continue;
                }
            }
        }
        output.push(chars[index]);
        index += 1;
    }
    output
}

fn field_value(line: &str, prefix: &str) -> Option<String> {
    let trimmed = line
        .trim()
        .trim_start_matches(['#', '*', '-', '_', ' ', '\t'])
        .trim_start();
    if trimmed.len() <= prefix.len() {
        return None;
    }
    let (head, rest) = trimmed.split_at(prefix.len());
    if head.eq_ignore_ascii_case(prefix) {
        Some(
            rest.trim_start_matches(['*', '_', ' ', '\t'])
                .trim()
                .to_string(),
        )
    } else {
        None
    }
}

#[derive(Default)]
struct DraftNote {
    title: String,
    observation: String,
    suggestion: String,
    dimension: String,
    alternatives: String,
    uncertainty: String,
    sources: Vec<String>,
}

impl DraftNote {
    fn push(&mut self, value: &str) {
        append_line(&mut self.observation, value);
    }
}

fn append_line(target: &mut String, value: &str) {
    if !target.is_empty() {
        target.push('\n');
    }
    target.push_str(value);
}

fn finish_note(
    draft: DraftNote,
    fallback_title: &str,
    creative: bool,
    labels: &mut Vec<String>,
) -> Option<ParsedAdvisoryNote> {
    let mut local_labels = Vec::new();
    let title = extract_citations(&draft.title, &mut local_labels);
    let observation = extract_citations(&draft.observation, &mut local_labels);
    let suggestion = extract_citations(&draft.suggestion, &mut local_labels);
    let dimension = extract_citations(&draft.dimension, &mut local_labels);
    let alternatives = extract_citations(&draft.alternatives, &mut local_labels);
    let uncertainty = extract_citations(&draft.uncertainty, &mut local_labels);
    for source in &draft.sources {
        let _ = extract_citations(source, &mut local_labels);
    }
    for label in &draft.sources {
        for token in label.split(|character: char| !character.is_ascii_alphanumeric()) {
            if token.len() >= 2
                && token.starts_with(['C', 'c'])
                && token[1..]
                    .chars()
                    .all(|character| character.is_ascii_digit())
            {
                let normalized = format!("C{}", token[1..].trim_start_matches('0'));
                if !local_labels.contains(&normalized) {
                    local_labels.push(normalized);
                }
            }
        }
    }
    let observation = clean_text(&observation, ADVISORY_MAX_BODY_CHARS);
    if observation.is_empty() {
        return None;
    }
    let title = clean_text(&title, ADVISORY_MAX_TITLE_CHARS);
    let title = if title.is_empty() {
        clean_text(fallback_title, ADVISORY_MAX_TITLE_CHARS)
    } else {
        title
    };
    let suggestion = clean_text(&suggestion, ADVISORY_MAX_BODY_CHARS);
    let dimension = clean_text(&dimension, ADVISORY_MAX_DIMENSION_CHARS);
    let alternatives = clean_text(&alternatives, ADVISORY_MAX_ALTERNATIVES_CHARS);
    let uncertainty = clean_text(&uncertainty, ADVISORY_MAX_UNCERTAINTY_CHARS);
    let field_or_default = |value: String| {
        if value.is_empty() {
            if creative {
                Some(ADVISORY_NOT_STATED.to_string())
            } else {
                None
            }
        } else {
            Some(value)
        }
    };
    let dimension = field_or_default(dimension);
    let alternatives = field_or_default(alternatives);
    let uncertainty = field_or_default(uncertainty);
    for label in local_labels {
        if !labels.contains(&label) && labels.len() < ADVISORY_MAX_ANCHORS_PER_NOTE {
            labels.push(label);
        }
    }
    Some(ParsedAdvisoryNote {
        title,
        observation,
        suggestion,
        dimension,
        alternatives,
        uncertainty,
        labels: labels.clone(),
    })
}

pub fn parse_advisory_notes(
    content: &str,
    template_id: LocalAssistantTemplateId,
    fallback_title: &str,
) -> Vec<ParsedAdvisoryNote> {
    let creative = is_creative_template(template_id);
    let mut notes = Vec::new();
    let mut current: Option<DraftNote> = None;
    let mut active_field: Option<&'static str> = None;
    let mut saw_structured = false;

    let flush = |draft: Option<DraftNote>,
                 labels: &mut Vec<String>,
                 notes: &mut Vec<ParsedAdvisoryNote>| {
        if let Some(draft) = draft {
            let mut note_labels = Vec::new();
            let finished = finish_note(draft, fallback_title, creative, &mut note_labels);
            if let Some(mut note) = finished {
                for label in note_labels {
                    if !labels.contains(&label) && labels.len() < ADVISORY_MAX_ANCHORS_PER_NOTE {
                        labels.push(label.clone());
                    }
                    if !note.labels.contains(&label)
                        && note.labels.len() < ADVISORY_MAX_ANCHORS_PER_NOTE
                    {
                        note.labels.push(label);
                    }
                }
                notes.push(note);
            }
        }
    };
    let mut labels: Vec<String> = Vec::new();

    for raw_line in content.lines() {
        if let Some(title) = field_value(raw_line, "NOTE:") {
            saw_structured = true;
            flush(current.take(), &mut labels, &mut notes);
            if notes.len() >= ADVISORY_MAX_NOTES_PER_RUN {
                break;
            }
            current = Some(DraftNote {
                title,
                ..Default::default()
            });
            active_field = Some("title");
            continue;
        }
        if let Some(observation) = field_value(raw_line, "OBSERVATION:") {
            saw_structured = true;
            if current.is_none() {
                current = Some(DraftNote::default());
            }
            if let Some(draft) = current.as_mut() {
                draft.push(&observation);
            }
            active_field = Some("observation");
            continue;
        }
        if let Some(dimension) = field_value(raw_line, "DIMENSION:") {
            saw_structured = true;
            if current.is_none() {
                current = Some(DraftNote::default());
            }
            if let Some(draft) = current.as_mut() {
                append_line(&mut draft.dimension, &dimension);
            }
            active_field = Some("dimension");
            continue;
        }
        if let Some(suggestion) = field_value(raw_line, "SUGGESTION:") {
            saw_structured = true;
            if current.is_none() {
                current = Some(DraftNote::default());
            }
            if let Some(draft) = current.as_mut() {
                append_line(&mut draft.suggestion, &suggestion);
            }
            active_field = Some("suggestion");
            continue;
        }
        if let Some(alternatives) = field_value(raw_line, "ALTERNATIVES:") {
            saw_structured = true;
            if current.is_none() {
                current = Some(DraftNote::default());
            }
            if let Some(draft) = current.as_mut() {
                append_line(&mut draft.alternatives, &alternatives);
            }
            active_field = Some("alternatives");
            continue;
        }
        if let Some(uncertainty) = field_value(raw_line, "UNCERTAINTY:") {
            saw_structured = true;
            if current.is_none() {
                current = Some(DraftNote::default());
            }
            if let Some(draft) = current.as_mut() {
                append_line(&mut draft.uncertainty, &uncertainty);
            }
            active_field = Some("uncertainty");
            continue;
        }
        if let Some(sources) = field_value(raw_line, "SOURCES:") {
            saw_structured = true;
            if let Some(draft) = current.as_mut() {
                draft.sources.push(sources);
            }
            active_field = Some("sources");
            continue;
        }
        if let Some(draft) = current.as_mut() {
            let trimmed = raw_line.trim_end();
            if trimmed.is_empty() {
                continue;
            }
            match active_field {
                Some("dimension") => append_line(&mut draft.dimension, trimmed.trim()),
                Some("suggestion") => append_line(&mut draft.suggestion, trimmed.trim()),
                Some("alternatives") => append_line(&mut draft.alternatives, trimmed.trim()),
                Some("uncertainty") => append_line(&mut draft.uncertainty, trimmed.trim()),
                Some("sources") => draft.sources.push(trimmed.trim().to_string()),
                _ => draft.push(trimmed.trim()),
            }
        }
    }
    flush(current.take(), &mut labels, &mut notes);

    if !saw_structured || notes.is_empty() {
        let mut fallback = DraftNote::default();
        fallback.push(content);
        let mut fallback_labels = Vec::new();
        if let Some(note) = finish_note(fallback, fallback_title, creative, &mut fallback_labels) {
            return vec![note];
        }
        return Vec::new();
    }
    notes.truncate(ADVISORY_MAX_NOTES_PER_RUN);
    notes
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_notes_and_strips_citations() {
        let content = "NOTE: Opening pace\nOBSERVATION: The first block names the harbour [C1].\nSUGGESTION: Ask what the reader learns first [C1], [C2].\nSOURCES: [C1], [C2], [C1]\n\n**NOTE:** Second note\n**OBSERVATION:** Another point [C3].\n**SUGGESTION:** Question?\n**SOURCES:** [C3]";
        let notes = parse_advisory_notes(
            content,
            LocalAssistantTemplateId::RevisionQuestions,
            "Revision notes",
        );
        assert_eq!(notes.len(), 2);
        assert_eq!(notes[0].title, "Opening pace");
        assert_eq!(notes[0].observation, "The first block names the harbour.");
        assert_eq!(notes[0].labels, vec!["C1", "C2"]);
        assert_eq!(notes[0].dimension, None);
        assert_eq!(notes[0].alternatives, None);
        assert_eq!(notes[0].uncertainty, None);
        assert_eq!(notes[1].title, "Second note");
        assert_eq!(notes[1].labels, vec!["C3"]);
    }

    #[test]
    fn falls_back_to_one_plain_note_and_bounds_output() {
        let long = "a".repeat(2000);
        let notes = parse_advisory_notes(
            &format!("Plain summary with [C2] and [c99]. {long}"),
            LocalAssistantTemplateId::SummarizeScope,
            "Summary",
        );
        assert_eq!(notes.len(), 1);
        assert_eq!(notes[0].title, "Summary");
        assert!(notes[0].observation.chars().count() <= ADVISORY_MAX_BODY_CHARS);
        assert!(!notes[0].observation.contains("[C2]"));
        assert_eq!(notes[0].labels, vec!["C2", "C99"]);
    }

    #[test]
    fn parses_creative_fields_with_tolerance_bounds_and_defaults() {
        let content = "**note:** Lantern quay [C1]\n**dimension:** Creative combinations [C1]\n**observation:** The quay combines familiar lanterns with a tidal map. [C1]\n**suggestion:** Ask which detail could be made stranger. [C1]\n**alternatives:** Keep the warm quay; or make the lanterns a warning. [C2]\n**uncertainty:** Limited to the selected chapter. [C1]\n**sources:** [C1], [C2]\n\nNOTE: Missing fields\nOBSERVATION: A cited point only. [C1]\nSOURCES: [C1]";
        let notes = parse_advisory_notes(
            content,
            LocalAssistantTemplateId::ExploreCreativeAngles,
            "Creative angles",
        );
        assert_eq!(notes.len(), 2);
        assert_eq!(notes[0].title, "Lantern quay");
        assert_eq!(notes[0].dimension.as_deref(), Some("Creative combinations"));
        assert_eq!(notes[0].labels, vec!["C1", "C2"]);
        assert!(!notes[0].observation.contains("[C1]"));
        assert_eq!(notes[1].dimension.as_deref(), Some(ADVISORY_NOT_STATED));
        assert_eq!(notes[1].alternatives.as_deref(), Some(ADVISORY_NOT_STATED));
        assert_eq!(notes[1].uncertainty.as_deref(), Some(ADVISORY_NOT_STATED));

        let long = "a".repeat(2000);
        let bounded = parse_advisory_notes(
            &format!(
                "NOTE: Long\nDIMENSION: {long}\nOBSERVATION: Point [C1]\nALTERNATIVES: {long}\nUNCERTAINTY: {long}\nSOURCES: [C1]"
            ),
            LocalAssistantTemplateId::SuggestStoryDirections,
            "Directions",
        );
        assert_eq!(bounded.len(), 1);
        assert!(bounded[0].dimension.as_ref().unwrap().chars().count() <= 80);
        assert!(
            bounded[0].alternatives.as_ref().unwrap().chars().count()
                <= ADVISORY_MAX_ALTERNATIVES_CHARS
        );
        assert!(
            bounded[0].uncertainty.as_ref().unwrap().chars().count()
                <= ADVISORY_MAX_UNCERTAINTY_CHARS
        );
    }
}

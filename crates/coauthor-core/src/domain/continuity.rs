//! Deterministic continuity checks over author-confirmed records.
//!
//! These rules compare facts, scenes, and events without a model. Inputs are
//! expected to be confirmed, active, non-archived records loaded by the
//! application service. Nothing here edits canon or manuscript text.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::domain::error::{CoreError, CoreResult};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum ContinuityRule {
    FactValueConflict,
    SceneEventLocation,
    ParticipantDoubleBooking,
}

impl ContinuityRule {
    pub const ALL: [Self; 3] = [
        Self::FactValueConflict,
        Self::SceneEventLocation,
        Self::ParticipantDoubleBooking,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::FactValueConflict => "fact_value_conflict",
            Self::SceneEventLocation => "scene_event_location",
            Self::ParticipantDoubleBooking => "participant_double_booking",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|rule| rule.as_str() == value)
            .ok_or_else(|| CoreError::Validation("Choose a valid continuity rule.".to_string()))
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::FactValueConflict => "Fact value conflict",
            Self::SceneEventLocation => "Scene and event locations",
            Self::ParticipantDoubleBooking => "Participant double booking",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum ContinuityStatus {
    Possible,
    Likely,
    Confirmed,
    Dismissed,
}

impl ContinuityStatus {
    pub const ALL: [Self; 4] = [
        Self::Possible,
        Self::Likely,
        Self::Confirmed,
        Self::Dismissed,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Possible => "possible",
            Self::Likely => "likely",
            Self::Confirmed => "confirmed",
            Self::Dismissed => "dismissed",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        Self::ALL
            .into_iter()
            .find(|status| status.as_str() == value)
            .ok_or_else(|| CoreError::Validation("Choose a valid continuity status.".to_string()))
    }

    pub fn is_open(self) -> bool {
        matches!(self, Self::Possible | Self::Likely)
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Possible => "Possible",
            Self::Likely => "Likely",
            Self::Confirmed => "Confirmed",
            Self::Dismissed => "Dismissed",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum ContinuityStatusFilter {
    Open,
    Possible,
    Likely,
    Confirmed,
    Dismissed,
}

impl ContinuityStatusFilter {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Open => "open",
            Self::Possible => "possible",
            Self::Likely => "likely",
            Self::Confirmed => "confirmed",
            Self::Dismissed => "dismissed",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "open" => Ok(Self::Open),
            "possible" => Ok(Self::Possible),
            "likely" => Ok(Self::Likely),
            "confirmed" => Ok(Self::Confirmed),
            "dismissed" => Ok(Self::Dismissed),
            _ => Err(CoreError::Validation(
                "Choose a valid continuity status filter.".to_string(),
            )),
        }
    }

    pub fn matches(self, status: ContinuityStatus) -> bool {
        match self {
            Self::Open => status.is_open(),
            Self::Possible => status == ContinuityStatus::Possible,
            Self::Likely => status == ContinuityStatus::Likely,
            Self::Confirmed => status == ContinuityStatus::Confirmed,
            Self::Dismissed => status == ContinuityStatus::Dismissed,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum ContinuityResolutionAction {
    Confirm,
    Dismiss,
}

impl ContinuityResolutionAction {
    pub fn result_status(self) -> ContinuityStatus {
        match self {
            Self::Confirm => ContinuityStatus::Confirmed,
            Self::Dismiss => ContinuityStatus::Dismissed,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../../../packages/contracts/src/generated/")]
pub enum ContinuityRecordKind {
    Fact,
    Scene,
    Event,
}

impl ContinuityRecordKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Fact => "fact",
            Self::Scene => "scene",
            Self::Event => "event",
        }
    }

    pub fn parse(value: &str) -> CoreResult<Self> {
        match value {
            "fact" => Ok(Self::Fact),
            "scene" => Ok(Self::Scene),
            "event" => Ok(Self::Event),
            _ => Err(CoreError::Validation(
                "Choose a valid continuity record kind.".to_string(),
            )),
        }
    }
}

/// A valid `YYYY-MM-DD` calendar date.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct IsoDate {
    pub year: u16,
    pub month: u8,
    pub day: u8,
}

impl IsoDate {
    pub fn parse(value: &str) -> Option<Self> {
        let bytes = value.as_bytes();
        if bytes.len() != 10 || bytes[4] != b'-' || bytes[7] != b'-' {
            return None;
        }
        let year = value[0..4].parse::<u16>().ok()?;
        let month = value[5..7].parse::<u8>().ok()?;
        let day = value[8..10].parse::<u8>().ok()?;
        if month == 0 || month > 12 || day == 0 || day > days_in_month(year, month) {
            return None;
        }
        Some(Self { year, month, day })
    }

    pub fn display(self) -> String {
        format!("{:04}-{:02}-{:02}", self.year, self.month, self.day)
    }
}

fn days_in_month(year: u16, month: u8) -> u8 {
    match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if is_leap_year(year) => 29,
        2 => 28,
        _ => 0,
    }
}

fn is_leap_year(year: u16) -> bool {
    (year.is_multiple_of(4) && !year.is_multiple_of(100)) || year.is_multiple_of(400)
}

/// A parsed, ordered ISO validity window. Both bounds must be valid explicit
/// `YYYY-MM-DD` dates and the start must not be after the end.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct IsoWindow {
    pub from: IsoDate,
    pub to: IsoDate,
}

impl IsoWindow {
    pub fn parse(from: Option<&str>, to: Option<&str>) -> Option<Self> {
        let from = IsoDate::parse(from?)?;
        let to = IsoDate::parse(to?)?;
        if from > to {
            return None;
        }
        Some(Self { from, to })
    }

    pub fn overlaps(&self, other: &Self) -> bool {
        self.from <= other.to && other.from <= self.to
    }
}

/// Trim, collapse whitespace, and lowercase text for rule comparisons.
pub fn normalize_compare(value: &str) -> String {
    value
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

pub fn normalize_timeline(value: Option<&str>) -> Option<String> {
    let normalized = normalize_compare(value?);
    if normalized.is_empty() {
        None
    } else {
        Some(normalized)
    }
}

pub fn same_timeline(left: Option<&str>, right: Option<&str>) -> bool {
    normalize_timeline(left) == normalize_timeline(right)
}

#[derive(Debug, Clone)]
pub struct FactCandidate {
    pub id: String,
    pub subject_id: String,
    pub subject_name: String,
    pub predicate: String,
    pub object_entity_id: Option<String>,
    pub object_entity_name: Option<String>,
    pub object_value: Option<String>,
    pub frame: String,
    pub timeline: Option<String>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
}

impl FactCandidate {
    fn value_key(&self) -> String {
        match self.object_entity_id.as_deref() {
            Some(entity_id) => format!("entity:{entity_id}"),
            None => format!(
                "value:{}",
                normalize_compare(self.object_value.as_deref().unwrap_or(""))
            ),
        }
    }

    fn value_display(&self) -> String {
        if let Some(name) = self.object_entity_name.as_deref() {
            return name.trim().to_string();
        }
        if let Some(entity_id) = self.object_entity_id.as_deref() {
            return entity_id.to_string();
        }
        let raw = self.object_value.as_deref().unwrap_or("").trim();
        if raw.is_empty() {
            "(empty value)".to_string()
        } else {
            raw.to_string()
        }
    }
}

#[derive(Debug, Clone)]
pub struct SceneCandidate {
    pub id: String,
    pub title: String,
    pub location_id: Option<String>,
    pub location_name: Option<String>,
    pub frame_id: String,
    pub timeline_id: Option<String>,
}

#[derive(Debug, Clone)]
pub struct EventCandidate {
    pub id: String,
    pub title: String,
    pub location_id: Option<String>,
    pub location_name: Option<String>,
    pub frame_id: String,
    pub timeline_id: Option<String>,
    /// Active participants as `(entity_id, display_name)`.
    pub participants: Vec<(String, String)>,
    pub valid_from: Option<String>,
    pub valid_to: Option<String>,
}

#[derive(Debug, Clone)]
pub struct SceneEventLink {
    pub scene_id: String,
    pub event_id: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FindingDraft {
    pub rule: ContinuityRule,
    pub status: ContinuityStatus,
    pub fingerprint: String,
    pub title: String,
    pub explanation: String,
    pub record_a_kind: ContinuityRecordKind,
    pub record_a_id: String,
    pub record_b_kind: ContinuityRecordKind,
    pub record_b_id: String,
}

fn sorted_refs(
    left: &(ContinuityRecordKind, &str),
    right: &(ContinuityRecordKind, &str),
) -> (
    (ContinuityRecordKind, String),
    (ContinuityRecordKind, String),
) {
    let left = (left.0, left.1.to_string());
    let right = (right.0, right.1.to_string());
    if left <= right {
        (left, right)
    } else {
        (right, left)
    }
}

pub fn fingerprint_for(
    rule: ContinuityRule,
    left_kind: ContinuityRecordKind,
    left_id: &str,
    right_kind: ContinuityRecordKind,
    right_id: &str,
) -> String {
    let (left, right) = sorted_refs(&(left_kind, left_id), &(right_kind, right_id));
    format!(
        "{}|{}:{}|{}:{}",
        rule.as_str(),
        left.0.as_str(),
        left.1,
        right.0.as_str(),
        right.1
    )
}

#[allow(clippy::too_many_arguments)]
fn make_draft(
    rule: ContinuityRule,
    status: ContinuityStatus,
    left_kind: ContinuityRecordKind,
    left_id: &str,
    right_kind: ContinuityRecordKind,
    right_id: &str,
    title: String,
    explanation: String,
) -> FindingDraft {
    let (left, right) = sorted_refs(&(left_kind, left_id), &(right_kind, right_id));
    let fingerprint = format!(
        "{}|{}:{}|{}:{}",
        rule.as_str(),
        left.0.as_str(),
        left.1,
        right.0.as_str(),
        right.1
    );
    FindingDraft {
        rule,
        status,
        fingerprint,
        title,
        explanation,
        record_a_kind: left.0,
        record_a_id: left.1,
        record_b_kind: right.0,
        record_b_id: right.1,
    }
}

fn fact_value_conflict(a: &FactCandidate, b: &FactCandidate) -> Option<FindingDraft> {
    if a.subject_id != b.subject_id {
        return None;
    }
    if normalize_compare(&a.predicate) != normalize_compare(&b.predicate) {
        return None;
    }
    if a.frame != b.frame || !same_timeline(a.timeline.as_deref(), b.timeline.as_deref()) {
        return None;
    }
    if a.value_key() == b.value_key() {
        return None;
    }
    let window_a = IsoWindow::parse(a.valid_from.as_deref(), a.valid_to.as_deref());
    let window_b = IsoWindow::parse(b.valid_from.as_deref(), b.valid_to.as_deref());
    let (status, range_note) = match (window_a, window_b) {
        (Some(left), Some(right)) => {
            if !left.overlaps(&right) {
                return None;
            }
            (
                ContinuityStatus::Likely,
                "Their date ranges overlap, so both cannot be true at once.",
            )
        }
        _ => (
            ContinuityStatus::Possible,
            "At least one fact has no usable date range, so this is a possible conflict.",
        ),
    };
    let (first, second) = if (&a.id, &a.subject_id) <= (&b.id, &b.subject_id) {
        (a, b)
    } else {
        (b, a)
    };
    let predicate = first
        .predicate
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let title = format!("Conflicting {} for {}", predicate, first.subject_name);
    let explanation = format!(
        "Confirmed facts give {}'s {} as \"{}\" and \"{}\". {}",
        first.subject_name,
        predicate,
        first.value_display(),
        second.value_display(),
        range_note
    );
    Some(make_draft(
        ContinuityRule::FactValueConflict,
        status,
        ContinuityRecordKind::Fact,
        &a.id,
        ContinuityRecordKind::Fact,
        &b.id,
        title,
        explanation,
    ))
}

fn scene_event_location(
    link: &SceneEventLink,
    scene: &SceneCandidate,
    event: &EventCandidate,
) -> Option<FindingDraft> {
    if scene.frame_id != event.frame_id
        || !same_timeline(scene.timeline_id.as_deref(), event.timeline_id.as_deref())
    {
        return None;
    }
    let scene_location = scene.location_id.as_deref()?;
    let event_location = event.location_id.as_deref()?;
    if scene_location == event_location {
        return None;
    }
    let scene_name = scene
        .location_name
        .as_deref()
        .filter(|name| !name.trim().is_empty())
        .unwrap_or(scene_location);
    let event_name = event
        .location_name
        .as_deref()
        .filter(|name| !name.trim().is_empty())
        .unwrap_or(event_location);
    let title = "Scene and event name different locations".to_string();
    let explanation = format!(
        "Scene \"{}\" is set in {}, but its linked event \"{}\" places it in {}.",
        scene.title, scene_name, event.title, event_name
    );
    Some(make_draft(
        ContinuityRule::SceneEventLocation,
        ContinuityStatus::Likely,
        ContinuityRecordKind::Scene,
        &link.scene_id,
        ContinuityRecordKind::Event,
        &event.id,
        title,
        explanation,
    ))
}

fn participant_double_booking(a: &EventCandidate, b: &EventCandidate) -> Option<FindingDraft> {
    if a.frame_id != b.frame_id
        || !same_timeline(a.timeline_id.as_deref(), b.timeline_id.as_deref())
    {
        return None;
    }
    let location_a = a.location_id.as_deref()?;
    let location_b = b.location_id.as_deref()?;
    if location_a == location_b {
        return None;
    }
    let window_a = IsoWindow::parse(a.valid_from.as_deref(), a.valid_to.as_deref())?;
    let window_b = IsoWindow::parse(b.valid_from.as_deref(), b.valid_to.as_deref())?;
    if !window_a.overlaps(&window_b) {
        return None;
    }
    let shared: Vec<(String, String)> = a
        .participants
        .iter()
        .filter(|(id, _)| b.participants.iter().any(|(other_id, _)| other_id == id))
        .cloned()
        .collect();
    if shared.is_empty() {
        return None;
    }
    let location_a_name = a
        .location_name
        .as_deref()
        .filter(|name| !name.trim().is_empty())
        .unwrap_or(location_a);
    let location_b_name = b
        .location_name
        .as_deref()
        .filter(|name| !name.trim().is_empty())
        .unwrap_or(location_b);
    let mut names: Vec<String> = shared
        .into_iter()
        .map(|(_, name)| name.trim().to_string())
        .collect();
    names.sort();
    names.dedup();
    let participant_names = names.join(", ");
    let title = format!("Double booking for {participant_names}");
    let explanation = format!(
        "Events \"{}\" and \"{}\" both include {} in {} and {} during overlapping dates ({} to {} and {} to {}).",
        a.title,
        b.title,
        participant_names,
        location_a_name,
        location_b_name,
        window_a.from.display(),
        window_a.to.display(),
        window_b.from.display(),
        window_b.to.display()
    );
    Some(make_draft(
        ContinuityRule::ParticipantDoubleBooking,
        ContinuityStatus::Likely,
        ContinuityRecordKind::Event,
        &a.id,
        ContinuityRecordKind::Event,
        &b.id,
        title,
        explanation,
    ))
}

/// Generate all deterministic findings for the provided confirmed candidates.
///
/// Results are unique by fingerprint and ordered by rule then fingerprint so
/// repeated scans over the same records produce identical drafts.
pub fn generate_findings(
    facts: &[FactCandidate],
    scenes: &[SceneCandidate],
    events: &[EventCandidate],
    links: &[SceneEventLink],
) -> Vec<FindingDraft> {
    let mut drafts: BTreeMap<String, FindingDraft> = BTreeMap::new();

    for (index, first) in facts.iter().enumerate() {
        for second in &facts[index + 1..] {
            if let Some(draft) = fact_value_conflict(first, second) {
                drafts.insert(draft.fingerprint.clone(), draft);
            }
        }
    }

    let scene_by_id: BTreeMap<&str, &SceneCandidate> = scenes
        .iter()
        .map(|scene| (scene.id.as_str(), scene))
        .collect();
    let event_by_id: BTreeMap<&str, &EventCandidate> = events
        .iter()
        .map(|event| (event.id.as_str(), event))
        .collect();
    for link in links {
        let (Some(scene), Some(event)) = (
            scene_by_id.get(link.scene_id.as_str()),
            event_by_id.get(link.event_id.as_str()),
        ) else {
            continue;
        };
        if let Some(draft) = scene_event_location(link, scene, event) {
            drafts.insert(draft.fingerprint.clone(), draft);
        }
    }

    for (index, first) in events.iter().enumerate() {
        for second in &events[index + 1..] {
            if let Some(draft) = participant_double_booking(first, second) {
                drafts.insert(draft.fingerprint.clone(), draft);
            }
        }
    }

    let mut results: Vec<FindingDraft> = drafts.into_values().collect();
    results.sort_by(|left, right| {
        left.rule
            .as_str()
            .cmp(right.rule.as_str())
            .then_with(|| left.fingerprint.cmp(&right.fingerprint))
    });
    results
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fact(id: &str, predicate: &str, value: &str) -> FactCandidate {
        FactCandidate {
            id: id.to_string(),
            subject_id: "subject-1".to_string(),
            subject_name: "Mara".to_string(),
            predicate: predicate.to_string(),
            object_entity_id: None,
            object_entity_name: None,
            object_value: Some(value.to_string()),
            frame: "objective".to_string(),
            timeline: Some("main".to_string()),
            valid_from: Some("2024-01-01".to_string()),
            valid_to: Some("2024-12-31".to_string()),
        }
    }

    fn scene(id: &str, location: &str) -> SceneCandidate {
        SceneCandidate {
            id: id.to_string(),
            title: "Arrival".to_string(),
            location_id: Some(location.to_string()),
            location_name: Some(format!("{location} name")),
            frame_id: "frame-1".to_string(),
            timeline_id: Some("timeline-1".to_string()),
        }
    }

    fn event(id: &str, location: &str, participant: &str) -> EventCandidate {
        EventCandidate {
            id: id.to_string(),
            title: "Summit".to_string(),
            location_id: Some(location.to_string()),
            location_name: Some(format!("{location} name")),
            frame_id: "frame-1".to_string(),
            timeline_id: Some("timeline-1".to_string()),
            participants: vec![(participant.to_string(), "Mara".to_string())],
            valid_from: Some("2024-01-01".to_string()),
            valid_to: Some("2024-06-30".to_string()),
        }
    }

    #[test]
    fn parses_and_compares_iso_windows() {
        assert_eq!(
            IsoDate::parse("2024-02-29"),
            Some(IsoDate {
                year: 2024,
                month: 2,
                day: 29
            })
        );
        assert_eq!(IsoDate::parse("1900-02-29"), None);
        assert_eq!(
            IsoDate::parse("2000-02-29"),
            Some(IsoDate {
                year: 2000,
                month: 2,
                day: 29
            })
        );
        assert_eq!(IsoDate::parse("2023-02-29"), None);
        assert_eq!(IsoDate::parse("2024-13-01"), None);
        assert_eq!(IsoDate::parse("2024-1-01"), None);
        assert_eq!(IsoDate::parse("2024-04-31"), None);
        assert_eq!(IsoDate::parse("2024-01-01x"), None);
        let left = IsoWindow::parse(Some("2024-01-01"), Some("2024-01-31")).expect("window");
        let right = IsoWindow::parse(Some("2024-01-31"), Some("2024-02-28")).expect("window");
        let disjoint = IsoWindow::parse(Some("2024-02-01"), Some("2024-02-28")).expect("window");
        assert!(left.overlaps(&right));
        assert!(!left.overlaps(&disjoint));
        assert!(IsoWindow::parse(Some("2024-02-01"), Some("2024-01-01")).is_none());
        assert!(IsoWindow::parse(None, Some("2024-01-01")).is_none());
        assert!(IsoWindow::parse(Some("2024-01-01"), Some("soon")).is_none());
    }

    #[test]
    fn normalizes_text_timelines_and_fingerprints() {
        assert_eq!(normalize_compare("  The   Gate \n"), "the gate");
        assert_eq!(normalize_timeline(Some("   ")), None);
        assert!(same_timeline(Some("Main  Line"), Some("main line")));
        assert!(same_timeline(None, Some("  ")));
        assert!(!same_timeline(None, Some("main")));

        let first = fingerprint_for(
            ContinuityRule::FactValueConflict,
            ContinuityRecordKind::Fact,
            "b",
            ContinuityRecordKind::Fact,
            "a",
        );
        let second = fingerprint_for(
            ContinuityRule::FactValueConflict,
            ContinuityRecordKind::Fact,
            "a",
            ContinuityRecordKind::Fact,
            "b",
        );
        assert_eq!(first, "fact_value_conflict|fact:a|fact:b");
        assert_eq!(first, second);
    }

    #[test]
    fn fact_conflicts_require_same_context_and_different_values() {
        let mut base = fact("fact-1", "Title", "Queen");
        let mut other = fact("fact-2", " title ", "KING");
        base.valid_from = Some("2024-01-01".to_string());
        base.valid_to = Some("2024-03-01".to_string());
        other.frame = "objective".to_string();
        other.timeline = Some("MAIN".to_string());
        other.valid_from = Some("2024-02-01".to_string());
        other.valid_to = Some("2024-04-01".to_string());
        let drafts = generate_findings(&[base.clone(), other.clone()], &[], &[], &[]);
        assert_eq!(drafts.len(), 1);
        let draft = &drafts[0];
        assert_eq!(draft.rule, ContinuityRule::FactValueConflict);
        assert_eq!(draft.status, ContinuityStatus::Likely);
        assert_eq!(draft.record_a_id, "fact-1");
        assert_eq!(draft.record_b_id, "fact-2");
        assert!(draft.title.contains("Title"));
        assert!(draft.explanation.contains("Queen"));
        assert!(draft.explanation.contains("KING"));
        assert!(draft.explanation.contains("overlap"));

        // Same value after normalization, different predicate, frame, timeline,
        // or explicit disjoint windows do not produce findings.
        let same = fact("fact-2", "TITLE", "  queen ");
        assert!(generate_findings(&[base.clone(), same], &[], &[], &[]).is_empty());
        let mut different_predicate = other.clone();
        different_predicate.predicate = "Status".to_string();
        assert!(generate_findings(&[base.clone(), different_predicate], &[], &[], &[]).is_empty());
        let mut different_frame = other.clone();
        different_frame.frame = "legend".to_string();
        assert!(generate_findings(&[base.clone(), different_frame], &[], &[], &[]).is_empty());
        let mut different_timeline = other.clone();
        different_timeline.timeline = Some("other".to_string());
        assert!(generate_findings(&[base.clone(), different_timeline], &[], &[], &[]).is_empty());
        let mut disjoint = other.clone();
        disjoint.valid_from = Some("2024-05-01".to_string());
        disjoint.valid_to = Some("2024-06-01".to_string());
        assert!(generate_findings(&[base.clone(), disjoint], &[], &[], &[]).is_empty());
    }

    #[test]
    fn fact_conflicts_without_usable_windows_are_possible() {
        let mut base = fact("fact-1", "Title", "Queen");
        let other = fact("fact-2", "Title", "King");
        base.valid_from = None;
        base.valid_to = None;
        let drafts = generate_findings(&[base.clone(), other.clone()], &[], &[], &[]);
        assert_eq!(drafts.len(), 1);
        assert_eq!(drafts[0].status, ContinuityStatus::Possible);
        assert!(drafts[0].explanation.contains("possible conflict"));

        let mut partial = other.clone();
        partial.valid_from = Some("2024-01-01".to_string());
        partial.valid_to = None;
        let drafts = generate_findings(&[base.clone(), partial], &[], &[], &[]);
        assert_eq!(drafts[0].status, ContinuityStatus::Possible);

        let mut invalid = other.clone();
        invalid.valid_from = Some("2024-02-30".to_string());
        invalid.valid_to = Some("2024-03-01".to_string());
        let drafts = generate_findings(&[base.clone(), invalid], &[], &[], &[]);
        assert_eq!(drafts[0].status, ContinuityStatus::Possible);

        // A valid vs missing window is still possible, not skipped.
        let mut valid = other.clone();
        valid.valid_from = Some("2024-01-01".to_string());
        valid.valid_to = Some("2024-01-31".to_string());
        let drafts = generate_findings(&[base, valid], &[], &[], &[]);
        assert_eq!(drafts.len(), 1);
        assert_eq!(drafts[0].status, ContinuityStatus::Possible);
    }

    #[test]
    fn entity_valued_facts_compare_entity_ids() {
        let mut first = fact("fact-1", "Ally", "");
        first.object_entity_id = Some("entity-1".to_string());
        first.object_entity_name = Some("Arin".to_string());
        let mut same = fact("fact-2", "ally", "");
        same.object_entity_id = Some("entity-1".to_string());
        same.object_entity_name = Some("Arin the Brave".to_string());
        assert!(generate_findings(&[first.clone(), same], &[], &[], &[]).is_empty());

        let mut other = fact("fact-3", "Ally", "");
        other.object_entity_id = Some("entity-2".to_string());
        other.object_entity_name = Some("Bryn".to_string());
        let drafts = generate_findings(&[first, other], &[], &[], &[]);
        assert_eq!(drafts.len(), 1);
        assert_eq!(drafts[0].status, ContinuityStatus::Likely);
        assert!(drafts[0].explanation.contains("Arin"));
        assert!(drafts[0].explanation.contains("Bryn"));
    }

    #[test]
    fn scene_event_location_requires_same_context_and_different_locations() {
        let link = SceneEventLink {
            scene_id: "scene-1".to_string(),
            event_id: "event-1".to_string(),
        };
        let matching = generate_findings(
            &[],
            &[scene("scene-1", "loc-1")],
            &[event("event-1", "loc-2", "entity-1")],
            std::slice::from_ref(&link),
        );
        assert_eq!(matching.len(), 1);
        let draft = &matching[0];
        assert_eq!(draft.rule, ContinuityRule::SceneEventLocation);
        assert_eq!(draft.status, ContinuityStatus::Likely);
        assert_eq!(draft.record_a_kind, ContinuityRecordKind::Scene);
        assert_eq!(draft.record_b_kind, ContinuityRecordKind::Event);
        assert!(draft.explanation.contains("Arrival"));
        assert!(draft.explanation.contains("loc-1 name"));
        assert!(draft.explanation.contains("loc-2 name"));

        assert!(
            generate_findings(
                &[],
                &[scene("scene-1", "loc-1")],
                &[event("event-1", "loc-1", "entity-1")],
                std::slice::from_ref(&link),
            )
            .is_empty()
        );
        let mut missing_location = event("event-1", "loc-2", "entity-1");
        missing_location.location_id = None;
        assert!(
            generate_findings(
                &[],
                &[scene("scene-1", "loc-1")],
                &[missing_location],
                std::slice::from_ref(&link),
            )
            .is_empty()
        );
        let mut other_frame = event("event-1", "loc-2", "entity-1");
        other_frame.frame_id = "frame-2".to_string();
        assert!(
            generate_findings(
                &[],
                &[scene("scene-1", "loc-1")],
                &[other_frame],
                std::slice::from_ref(&link),
            )
            .is_empty()
        );
        let mut other_timeline = event("event-1", "loc-2", "entity-1");
        other_timeline.timeline_id = Some("timeline-2".to_string());
        assert!(
            generate_findings(
                &[],
                &[scene("scene-1", "loc-1")],
                &[other_timeline],
                std::slice::from_ref(&link),
            )
            .is_empty()
        );
        assert!(
            generate_findings(
                &[],
                &[scene("scene-1", "loc-1")],
                &[event("event-1", "loc-2", "entity-1")],
                &[],
            )
            .is_empty()
        );
    }

    #[test]
    fn double_booking_requires_overlap_locations_and_shared_participant() {
        let first = event("event-1", "loc-1", "entity-1");
        let second = event("event-2", "loc-2", "entity-1");
        let drafts = generate_findings(&[], &[], &[first.clone(), second.clone()], &[]);
        assert_eq!(drafts.len(), 1);
        let draft = &drafts[0];
        assert_eq!(draft.rule, ContinuityRule::ParticipantDoubleBooking);
        assert_eq!(draft.status, ContinuityStatus::Likely);
        assert_eq!(draft.record_a_id, "event-1");
        assert_eq!(draft.record_b_id, "event-2");
        assert!(draft.title.contains("Mara"));
        assert!(draft.explanation.contains("loc-1 name"));
        assert!(draft.explanation.contains("loc-2 name"));

        let different_participant = event("event-2", "loc-2", "entity-2");
        assert!(
            generate_findings(&[], &[], &[first.clone(), different_participant], &[]).is_empty()
        );

        let mut same_location = second.clone();
        same_location.location_id = Some("loc-1".to_string());
        assert!(generate_findings(&[], &[], &[first.clone(), same_location], &[]).is_empty());

        let mut no_location = second.clone();
        no_location.location_id = None;
        assert!(generate_findings(&[], &[], &[first.clone(), no_location], &[]).is_empty());

        let mut disjoint = second.clone();
        disjoint.valid_from = Some("2024-07-01".to_string());
        disjoint.valid_to = Some("2024-07-31".to_string());
        assert!(generate_findings(&[], &[], &[first.clone(), disjoint], &[]).is_empty());

        let mut missing_window = second.clone();
        missing_window.valid_to = None;
        assert!(generate_findings(&[], &[], &[first.clone(), missing_window], &[]).is_empty());

        let mut invalid_window = second.clone();
        invalid_window.valid_from = Some("2024-02-30".to_string());
        assert!(generate_findings(&[], &[], &[first.clone(), invalid_window], &[]).is_empty());

        let mut other_frame = second.clone();
        other_frame.frame_id = "frame-2".to_string();
        assert!(generate_findings(&[], &[], &[first.clone(), other_frame], &[]).is_empty());

        let mut other_timeline = second.clone();
        other_timeline.timeline_id = Some("timeline-2".to_string());
        assert!(generate_findings(&[], &[], &[first.clone(), other_timeline], &[]).is_empty());
    }

    #[test]
    fn multiple_shared_participants_produce_one_finding_sorted_by_name() {
        let mut first = event("event-1", "loc-1", "entity-2");
        first.participants = vec![
            ("entity-2".to_string(), "Zed".to_string()),
            ("entity-1".to_string(), "Ari".to_string()),
        ];
        let mut second = event("event-2", "loc-2", "entity-1");
        second.participants = vec![
            ("entity-1".to_string(), "Ari".to_string()),
            ("entity-2".to_string(), "Zed".to_string()),
        ];
        let drafts = generate_findings(&[], &[], &[first, second], &[]);
        assert_eq!(drafts.len(), 1);
        assert!(drafts[0].title.contains("Ari, Zed"));
    }

    #[test]
    fn generation_is_order_independent_and_deduplicates_links() {
        let link = SceneEventLink {
            scene_id: "scene-1".to_string(),
            event_id: "event-1".to_string(),
        };
        let first = fact("fact-1", "Title", "Queen");
        let second = fact("fact-2", "Title", "King");
        let forward = generate_findings(
            &[first.clone(), second.clone()],
            &[scene("scene-1", "loc-1")],
            &[event("event-1", "loc-2", "entity-1")],
            &[link.clone(), link.clone()],
        );
        let reverse = generate_findings(
            &[second, first],
            &[scene("scene-1", "loc-1")],
            &[event("event-1", "loc-2", "entity-1")],
            &[link],
        );
        assert_eq!(forward, reverse);
        assert_eq!(forward.len(), 2);
    }
}

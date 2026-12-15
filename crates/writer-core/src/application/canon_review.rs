//! Read-only canon review aggregation over authored narrative records.

use std::collections::HashMap;

use rusqlite::params;

use crate::application::project_service::ProjectSession;
use crate::domain::continuity::ContinuityStatusFilter;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::knowledge::{
    CharacterKnowledgeAccuracy, CharacterKnowledgeStance, knowledge_conflicts,
};
use crate::domain::narrative::{AnchorStatus, FactReviewStatus};
use crate::dto::{
    CanonReviewCategory, CanonReviewCategoryCount, CanonReviewCounts, CanonReviewIssue,
    CanonReviewItem, CanonReviewItemList, CanonReviewNavigation, CanonReviewSource,
    CanonReviewSummary, CanonReviewSurface, EntityEvidence, ListCanonReviewItemsInput,
    ListContinuityFindingsInput,
};

const DEFAULT_LIMIT: u32 = 50;
const MAX_LIMIT: u32 = 100;

#[derive(Clone)]
struct RecordSeed {
    id: String,
    title: String,
    review_status: String,
    category: CanonReviewCategory,
    record_kind: &'static str,
    navigation: CanonReviewNavigation,
    evidence_join: Option<&'static str>,
}

#[derive(Clone)]
struct KnowledgeSeed {
    id: String,
    claim: String,
    normalized_claim: String,
    stance: String,
    accuracy: String,
    review_status: String,
    character_entity_id: String,
}

fn nav(
    surface: CanonReviewSurface,
    entity_id: Option<&str>,
    event_id: Option<&str>,
    scene_id: Option<&str>,
    document_id: Option<&str>,
) -> CanonReviewNavigation {
    CanonReviewNavigation {
        surface,
        entity_id: entity_id.map(str::to_string),
        event_id: event_id.map(str::to_string),
        scene_id: scene_id.map(str::to_string),
        document_id: document_id.map(str::to_string),
    }
}

fn title_or_fallback(title: String) -> String {
    if title.trim().is_empty() {
        "(untitled record)".to_string()
    } else {
        title
    }
}

fn evidence_sources(evidence: &[EntityEvidence]) -> Vec<CanonReviewSource> {
    evidence
        .iter()
        .map(|entry| CanonReviewSource {
            label: format!(
                "{} · revision {}",
                entry.document_title, entry.revision_number
            ),
            document_id: entry.document_id.clone(),
            document_title: entry.document_title.clone(),
            revision_id: entry.revision_id.clone(),
            revision_number: entry.revision_number,
            block_index: entry.block_index,
            char_start: entry.char_start,
            char_end: entry.char_end,
            excerpt: entry.excerpt.clone(),
            stale: entry.status == AnchorStatus::Stale,
        })
        .collect()
}

fn provenance(evidence: &[EntityEvidence], sources: &[CanonReviewSource]) -> String {
    if !evidence.is_empty() {
        let count = evidence.len();
        return format!(
            "{count} source passage{} attached.",
            if count == 1 { "" } else { "s" }
        );
    }
    if !sources.is_empty() {
        return format!("{} recorded source passages.", sources.len());
    }
    "Author-entered. No source passage attached.".to_string()
}

fn record_review_items(
    seed: &RecordSeed,
    evidence: Vec<EntityEvidence>,
) -> CoreResult<Vec<CanonReviewItem>> {
    let status = if seed.review_status == "none" {
        None
    } else {
        Some(FactReviewStatus::parse(&seed.review_status)?)
    };
    let sources = evidence_sources(&evidence);
    let provenance_text = provenance(&evidence, &sources);
    let title = title_or_fallback(seed.title.clone());
    let mut items = Vec::new();
    let review_issue = match status {
        Some(FactReviewStatus::Unreviewed) => Some((
            CanonReviewIssue::Unreviewed,
            "This record has not been reviewed yet.",
        )),
        Some(FactReviewStatus::Deferred) => Some((
            CanonReviewIssue::Deferred,
            "This record is marked for later review.",
        )),
        _ => None,
    };
    if let Some((issue, reason)) = review_issue {
        items.push(CanonReviewItem {
            id: format!("{}:{}:{}", issue.as_str(), seed.category.as_str(), seed.id),
            record_id: seed.id.clone(),
            record_kind: seed.record_kind.to_string(),
            category: seed.category,
            issue,
            title: title.clone(),
            review_status: status,
            reason: reason.to_string(),
            provenance: provenance_text.clone(),
            evidence: evidence.clone(),
            sources: sources.clone(),
            navigation: seed.navigation.clone(),
        });
    }
    if let Some(stale) = evidence
        .iter()
        .find(|entry| entry.status == AnchorStatus::Stale)
    {
        items.push(CanonReviewItem {
            id: format!(
                "{}:{}:{}",
                CanonReviewIssue::StaleEvidence.as_str(),
                seed.category.as_str(),
                seed.id
            ),
            record_id: seed.id.clone(),
            record_kind: seed.record_kind.to_string(),
            category: seed.category,
            issue: CanonReviewIssue::StaleEvidence,
            title,
            review_status: status,
            reason: stale
                .stale_reason
                .clone()
                .unwrap_or_else(|| "A cited source passage is stale.".to_string()),
            provenance: provenance_text,
            evidence,
            sources,
            navigation: seed.navigation.clone(),
        });
    }
    Ok(items)
}

impl ProjectSession {
    fn collect_record_seeds(&self) -> CoreResult<(Vec<RecordSeed>, Vec<KnowledgeSeed>)> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let mut seeds = Vec::new();
            {
                let mut statement = connection.prepare(
                    "SELECT id, predicate || ' ' || COALESCE(object_value, object_entity_id, ''),
                            review_status, subject_entity_id
                     FROM narrative_facts
                     WHERE project_id = ?1
                     ORDER BY id ASC;",
                )?;
                let rows = statement
                    .query_map(params![project_id], |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, String>(2)?,
                            row.get::<_, String>(3)?,
                        ))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                for (id, title, review_status, entity_id) in rows {
                    seeds.push(RecordSeed {
                        id,
                        title,
                        review_status,
                        category: CanonReviewCategory::Facts,
                        record_kind: "fact",
                        navigation: nav(
                            CanonReviewSurface::Entities,
                            Some(&entity_id),
                            None,
                            None,
                            None,
                        ),
                        evidence_join: Some("fact_evidence"),
                    });
                }
            }
            {
                let mut statement = connection.prepare(
                    "SELECT id, label, review_status, source_entity_id
                     FROM relationships
                     WHERE project_id = ?1 AND archived_at IS NULL
                     ORDER BY id ASC;",
                )?;
                let rows = statement
                    .query_map(params![project_id], |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, String>(2)?,
                            row.get::<_, String>(3)?,
                        ))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                for (id, title, review_status, entity_id) in rows {
                    seeds.push(RecordSeed {
                        id,
                        title,
                        review_status,
                        category: CanonReviewCategory::Relationships,
                        record_kind: "relationship",
                        navigation: nav(
                            CanonReviewSurface::Entities,
                            Some(&entity_id),
                            None,
                            None,
                            None,
                        ),
                        evidence_join: Some("relationship_evidence"),
                    });
                }
            }
            {
                let mut statement = connection.prepare(
                    "SELECT id, title, review_status, document_id
                     FROM scenes
                     WHERE project_id = ?1 AND archived_at IS NULL
                     ORDER BY id ASC;",
                )?;
                let rows = statement
                    .query_map(params![project_id], |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, String>(2)?,
                            row.get::<_, String>(3)?,
                        ))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                for (id, title, review_status, document_id) in rows {
                    seeds.push(RecordSeed {
                        id: id.clone(),
                        title,
                        review_status,
                        category: CanonReviewCategory::Scenes,
                        record_kind: "scene",
                        navigation: nav(
                            CanonReviewSurface::ScenesEvents,
                            None,
                            None,
                            Some(&id),
                            Some(&document_id),
                        ),
                        evidence_join: None,
                    });
                }
            }
            {
                let mut statement = connection.prepare(
                    "SELECT id, title, review_status
                     FROM events
                     WHERE project_id = ?1 AND archived_at IS NULL
                     ORDER BY id ASC;",
                )?;
                let rows = statement
                    .query_map(params![project_id], |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, String>(2)?,
                        ))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                for (id, title, review_status) in rows {
                    seeds.push(RecordSeed {
                        id: id.clone(),
                        title,
                        review_status,
                        category: CanonReviewCategory::Events,
                        record_kind: "event",
                        navigation: nav(
                            CanonReviewSurface::ScenesEvents,
                            None,
                            Some(&id),
                            None,
                            None,
                        ),
                        evidence_join: Some("event_evidence"),
                    });
                }
            }
            {
                let mut statement = connection.prepare(
                    "SELECT wp.id, COALESCE(e.name, ''), wp.review_status, wp.entity_id
                     FROM world_profiles wp
                     LEFT JOIN entities e ON e.id = wp.entity_id AND e.project_id = wp.project_id
                     WHERE wp.project_id = ?1 AND wp.archived_at IS NULL
                     ORDER BY wp.id ASC;",
                )?;
                let rows = statement
                    .query_map(params![project_id], |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, String>(2)?,
                            row.get::<_, String>(3)?,
                        ))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                for (id, title, review_status, entity_id) in rows {
                    seeds.push(RecordSeed {
                        id,
                        title,
                        review_status,
                        category: CanonReviewCategory::WorldProfiles,
                        record_kind: "world_profile",
                        navigation: nav(
                            CanonReviewSurface::Entities,
                            Some(&entity_id),
                            None,
                            None,
                            None,
                        ),
                        evidence_join: Some("world_profile_evidence"),
                    });
                }
            }
            {
                let mut statement = connection.prepare(
                    "SELECT id, label, character_entity_id
                     FROM character_states
                     WHERE project_id = ?1 AND archived_at IS NULL
                     ORDER BY id ASC;",
                )?;
                let rows = statement
                    .query_map(params![project_id], |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, String>(2)?,
                        ))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                for (id, title, entity_id) in rows {
                    seeds.push(RecordSeed {
                        id,
                        title,
                        category: CanonReviewCategory::CharacterStates,
                        record_kind: "character_state",
                        review_status: "none".to_string(),
                        navigation: nav(
                            CanonReviewSurface::Entities,
                            Some(&entity_id),
                            None,
                            None,
                            None,
                        ),
                        evidence_join: Some("character_state_evidence"),
                    });
                }
            }
            let knowledge = {
                let mut statement = connection.prepare(
                    "SELECT id, claim, normalized_claim, stance, accuracy, review_status,
                            character_entity_id
                     FROM character_knowledge
                     WHERE project_id = ?1 AND archived_at IS NULL
                     ORDER BY id ASC;",
                )?;
                let rows = statement
                    .query_map(params![project_id], |row| {
                        Ok(KnowledgeSeed {
                            id: row.get(0)?,
                            claim: row.get(1)?,
                            normalized_claim: row.get(2)?,
                            stance: row.get(3)?,
                            accuracy: row.get(4)?,
                            review_status: row.get(5)?,
                            character_entity_id: row.get(6)?,
                        })
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                for row in &rows {
                    seeds.push(RecordSeed {
                        id: row.id.clone(),
                        title: row.claim.clone(),
                        review_status: row.review_status.clone(),
                        category: CanonReviewCategory::CharacterKnowledge,
                        record_kind: "character_knowledge",
                        navigation: nav(
                            CanonReviewSurface::Entities,
                            Some(&row.character_entity_id),
                            None,
                            None,
                            None,
                        ),
                        evidence_join: Some("character_knowledge_evidence"),
                    });
                }
                rows
            };
            {
                let mut statement = connection.prepare(
                    "SELECT id, prior_state || ' → ' || new_state, review_status, affected_entity_id
                     FROM world_transitions
                     WHERE project_id = ?1 AND archived_at IS NULL
                     ORDER BY id ASC;",
                )?;
                let rows = statement
                    .query_map(params![project_id], |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, String>(2)?,
                            row.get::<_, String>(3)?,
                        ))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                for (id, title, review_status, entity_id) in rows {
                    seeds.push(RecordSeed {
                        id,
                        title,
                        review_status,
                        category: CanonReviewCategory::WorldTransitions,
                        record_kind: "world_transition",
                        navigation: nav(
                            CanonReviewSurface::Entities,
                            Some(&entity_id),
                            None,
                            None,
                            None,
                        ),
                        evidence_join: Some("world_transition_evidence"),
                    });
                }
            }
            {
                let mut statement = connection.prepare(
                    "SELECT id, title, review_status
                     FROM world_rules
                     WHERE project_id = ?1 AND archived_at IS NULL
                     ORDER BY id ASC;",
                )?;
                let rows = statement
                    .query_map(params![project_id], |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, String>(2)?,
                        ))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                for (id, title, review_status) in rows {
                    seeds.push(RecordSeed {
                        id,
                        title,
                        review_status,
                        category: CanonReviewCategory::WorldRules,
                        record_kind: "world_rule",
                        navigation: nav(CanonReviewSurface::ProjectRules, None, None, None, None),
                        evidence_join: Some("world_rule_evidence"),
                    });
                }
            }
            {
                let mut statement = connection.prepare(
                    "SELECT id, responder_label, review_status, event_id
                     FROM social_responses
                     WHERE project_id = ?1 AND archived_at IS NULL
                     ORDER BY id ASC;",
                )?;
                let rows = statement
                    .query_map(params![project_id], |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, String>(2)?,
                            row.get::<_, String>(3)?,
                        ))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                for (id, title, review_status, event_id) in rows {
                    seeds.push(RecordSeed {
                        id,
                        title,
                        review_status,
                        category: CanonReviewCategory::SocialResponses,
                        record_kind: "social_response",
                        navigation: nav(
                            CanonReviewSurface::ScenesEvents,
                            None,
                            Some(&event_id),
                            None,
                            None,
                        ),
                        evidence_join: Some("social_response_evidence"),
                    });
                }
            }
            {
                let mut statement = connection.prepare(
                    "SELECT id, title, review_status
                     FROM meaning_records
                     WHERE project_id = ?1 AND archived_at IS NULL
                     ORDER BY id ASC;",
                )?;
                let rows = statement
                    .query_map(params![project_id], |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, String>(2)?,
                        ))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                for (id, title, review_status) in rows {
                    seeds.push(RecordSeed {
                        id,
                        title,
                        review_status,
                        category: CanonReviewCategory::MeaningRecords,
                        record_kind: "meaning_record",
                        navigation: nav(CanonReviewSurface::ProjectMeaning, None, None, None, None),
                        evidence_join: Some("meaning_record_evidence"),
                    });
                }
            }
            Ok((seeds, knowledge))
        })
    }

    fn collect_canon_items(&self) -> CoreResult<Vec<CanonReviewItem>> {
        let (seeds, knowledge) = self.collect_record_seeds()?;
        let mut items = Vec::new();
        for seed in &seeds {
            let evidence = match seed.evidence_join {
                Some(table) => self.load_joined_evidence(table, &seed.id)?,
                None => Vec::new(),
            };
            let mut built = record_review_items(seed, evidence.clone())?;
            if seed.category == CanonReviewCategory::CharacterKnowledge
                && let Some(knowledge_seed) = knowledge.iter().find(|entry| entry.id == seed.id)
            {
                let conflicts: Vec<&KnowledgeSeed> = knowledge
                    .iter()
                    .filter(|other| {
                        if other.id == knowledge_seed.id
                            || other.normalized_claim != knowledge_seed.normalized_claim
                        {
                            return false;
                        }
                        let left_status = FactReviewStatus::parse(&knowledge_seed.review_status);
                        let right_status = FactReviewStatus::parse(&other.review_status);
                        if matches!(
                            left_status,
                            Ok(FactReviewStatus::Rejected | FactReviewStatus::Superseded)
                        ) || matches!(
                            right_status,
                            Ok(FactReviewStatus::Rejected | FactReviewStatus::Superseded)
                        ) {
                            return false;
                        }
                        let left_stance = CharacterKnowledgeStance::parse(&knowledge_seed.stance);
                        let left_accuracy =
                            CharacterKnowledgeAccuracy::parse(&knowledge_seed.accuracy);
                        let right_stance = CharacterKnowledgeStance::parse(&other.stance);
                        let right_accuracy = CharacterKnowledgeAccuracy::parse(&other.accuracy);
                        match (left_stance, left_accuracy, right_stance, right_accuracy) {
                            (Ok(ls), Ok(la), Ok(rs), Ok(ra)) => knowledge_conflicts(ls, la, rs, ra),
                            _ => false,
                        }
                    })
                    .collect();
                if !conflicts.is_empty() {
                    let status = FactReviewStatus::parse(&knowledge_seed.review_status)?;
                    let sources = evidence_sources(&evidence);
                    built.push(CanonReviewItem {
                        id: format!(
                            "{}:{}:{}",
                            CanonReviewIssue::KnowledgeConflict.as_str(),
                            seed.category.as_str(),
                            seed.id
                        ),
                        record_id: seed.id.clone(),
                        record_kind: seed.record_kind.to_string(),
                        category: seed.category,
                        issue: CanonReviewIssue::KnowledgeConflict,
                        title: title_or_fallback(seed.title.clone()),
                        review_status: Some(status),
                        reason: format!(
                            "This claim conflicts with {} other recorded claim{}.",
                            conflicts.len(),
                            if conflicts.len() == 1 { "" } else { "s" }
                        ),
                        provenance: provenance(&evidence, &sources),
                        evidence: evidence.clone(),
                        sources,
                        navigation: seed.navigation.clone(),
                    });
                }
            }
            items.extend(built);
        }

        let mut offset = 0_u32;
        loop {
            let page = self.list_continuity_findings(ListContinuityFindingsInput {
                rule: None,
                status: Some(ContinuityStatusFilter::Open),
                limit: Some(100),
                offset: Some(offset),
            })?;
            for finding in &page.items {
                let mut sources = Vec::new();
                for (side_label, side) in [("Side A", &finding.side_a), ("Side B", &finding.side_b)]
                {
                    for passage in &side.passages {
                        if passage.is_stale {
                            continue;
                        }
                        sources.push(CanonReviewSource {
                            label: format!(
                                "{side_label} · {} · revision {}",
                                passage.document_title, passage.revision_number
                            ),
                            document_id: passage.document_id.clone(),
                            document_title: passage.document_title.clone(),
                            revision_id: passage.revision_id.clone(),
                            revision_number: passage.revision_number,
                            block_index: passage.block_index,
                            char_start: passage.char_start,
                            char_end: passage.char_end,
                            excerpt: passage.excerpt.clone(),
                            stale: false,
                        });
                    }
                }
                items.push(CanonReviewItem {
                    id: format!(
                        "{}:{}:{}",
                        CanonReviewIssue::OpenContinuity.as_str(),
                        CanonReviewCategory::Continuity.as_str(),
                        finding.id
                    ),
                    record_id: finding.id.clone(),
                    record_kind: "continuity_finding".to_string(),
                    category: CanonReviewCategory::Continuity,
                    issue: CanonReviewIssue::OpenContinuity,
                    title: finding.title.clone(),
                    review_status: None,
                    reason: finding.explanation.clone(),
                    provenance: if sources.is_empty() {
                        "No current source passages available. Open continuity for details."
                            .to_string()
                    } else {
                        format!("{} source passages on linked records.", sources.len())
                    },
                    evidence: Vec::new(),
                    sources,
                    navigation: nav(
                        CanonReviewSurface::ProjectContinuity,
                        None,
                        None,
                        None,
                        None,
                    ),
                });
            }
            offset += page.items.len() as u32;
            if offset >= page.total || page.items.is_empty() {
                break;
            }
        }

        items.sort_by(|left, right| {
            left.issue
                .priority()
                .cmp(&right.issue.priority())
                .then_with(|| left.category.as_str().cmp(right.category.as_str()))
                .then_with(|| left.title.to_lowercase().cmp(&right.title.to_lowercase()))
                .then_with(|| left.id.cmp(&right.id))
        });
        Ok(items)
    }

    pub fn get_canon_review_summary(&self) -> CoreResult<CanonReviewSummary> {
        let items = self.collect_canon_items()?;
        let mut total_counts = CanonReviewCounts::default();
        let mut by_category: HashMap<CanonReviewCategory, CanonReviewCounts> = HashMap::new();
        for item in &items {
            total_counts.add_issue(item.issue);
            let entry = by_category.entry(item.category).or_default();
            entry.add_issue(item.issue);
        }
        let mut categories = Vec::new();
        for category in CanonReviewCategory::ALL {
            let counts = by_category.remove(&category).unwrap_or_default();
            categories.push(CanonReviewCategoryCount { category, counts });
        }
        Ok(CanonReviewSummary {
            counts: total_counts,
            categories,
        })
    }

    pub fn list_canon_review_items(
        &self,
        input: ListCanonReviewItemsInput,
    ) -> CoreResult<CanonReviewItemList> {
        if let Some(issue) = input.filter
            && !CanonReviewIssue::ALL.contains(&issue)
        {
            return Err(CoreError::Validation(
                "Choose a valid canon review filter.".to_string(),
            ));
        }
        if let Some(category) = input.category
            && !CanonReviewCategory::ALL.contains(&category)
        {
            return Err(CoreError::Validation(
                "Choose a valid canon review category.".to_string(),
            ));
        }
        let limit = input.limit.unwrap_or(DEFAULT_LIMIT).clamp(1, MAX_LIMIT);
        let offset = input.offset.unwrap_or(0);
        let mut items = self.collect_canon_items()?;
        items.retain(|item| {
            input.filter.is_none_or(|issue| item.issue == issue)
                && input
                    .category
                    .is_none_or(|category| item.category == category)
        });
        let total = u32::try_from(items.len()).unwrap_or(u32::MAX);
        let start = usize::try_from(offset).unwrap_or(usize::MAX);
        let end = start.saturating_add(limit as usize).min(items.len());
        let page = if start >= items.len() {
            Vec::new()
        } else {
            items[start..end].to_vec()
        };
        let has_more = offset.saturating_add(page.len() as u32) < total;
        Ok(CanonReviewItemList {
            items: page,
            total,
            limit,
            offset,
            has_more,
        })
    }
}

#[cfg(test)]
mod tests;

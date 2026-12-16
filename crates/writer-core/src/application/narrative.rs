use rusqlite::{Connection, OptionalExtension, Row, params};

use crate::application::project_service::ProjectSession;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::{AliasId, EntityId, EvidenceId, FactId, RelationshipId};
use crate::domain::narrative::{
    AnchorStatus, EntityKind, FactFrame, FactOrigin, FactReviewStatus, FactValueType,
    RelationshipDirection, RelationshipReviewStatus, block_label, block_text_at, committed_blocks,
    excerpt_for_range, excerpt_hash, normalize_name, validate_alias_name, validate_confidence,
    validate_description, validate_entity_name, validate_fact_value, validate_optional_line,
    validate_optional_relationship_label, validate_predicate, validate_relation_kind,
    validate_relationship_label, validate_review_note,
};
use crate::domain::project::now_rfc3339;
use crate::dto::{
    AddEntityAliasInput, CommittedBlocks, CreateEntityInput, CreateFactInput,
    CreateRelationshipInput, DocumentBlock, EntityAlias, EntityDetail, EntityEvidence, EntityFact,
    EntityFilter, EntityReference, EntityRelationship, EntityRelationships, EntitySummary,
    LinkEvidenceInput, LinkRelationshipEvidenceInput, RelationshipEntityRef, ReviewFactInput,
    ReviewRelationshipInput, UpdateEntityInput, UpdateFactInput, UpdateRelationshipInput,
};
use crate::infrastructure::revision_store::read_revision;

struct FactFields {
    predicate: String,
    object_entity_id: Option<String>,
    object_value: Option<String>,
    value_type: FactValueType,
    frame: FactFrame,
    timeline: Option<String>,
    valid_from: Option<String>,
    valid_to: Option<String>,
    temporal_note: Option<String>,
    confidence: Option<f64>,
}

struct FactFieldInput<'a> {
    project_id: &'a str,
    subject_entity_id: &'a str,
    predicate: &'a str,
    object_entity_id: Option<&'a str>,
    object_value: Option<&'a str>,
    value_type: FactValueType,
    frame: FactFrame,
    timeline: Option<&'a str>,
    valid_from: Option<&'a str>,
    valid_to: Option<&'a str>,
    temporal_note: Option<&'a str>,
    confidence: Option<f64>,
}

struct FactRow {
    id: String,
    subject_entity_id: String,
    predicate: String,
    object_entity_id: Option<String>,
    object_entity_name: Option<String>,
    object_value: Option<String>,
    value_type: String,
    frame: String,
    timeline: Option<String>,
    valid_from: Option<String>,
    valid_to: Option<String>,
    temporal_note: Option<String>,
    origin: String,
    review_status: String,
    review_note: String,
    confidence: Option<f64>,
    created_at: String,
    updated_at: String,
    reviewed_at: Option<String>,
}

struct EvidenceRow {
    id: String,
    document_id: String,
    document_title: String,
    revision_id: String,
    revision_number: u32,
    block_index: u32,
    char_start: Option<u32>,
    char_end: Option<u32>,
    excerpt: String,
    excerpt_hash: String,
    created_at: String,
}

struct RelationshipFields {
    target_entity_id: String,
    relation_kind: String,
    label: String,
    inverse_label: Option<String>,
    direction: RelationshipDirection,
    frame: FactFrame,
    timeline: Option<String>,
    valid_from: Option<String>,
    valid_to: Option<String>,
    confidence: Option<f64>,
}

struct RelationshipFieldInput<'a> {
    project_id: &'a str,
    source_entity_id: &'a str,
    target_entity_id: &'a str,
    relation_kind: &'a str,
    label: &'a str,
    inverse_label: Option<&'a str>,
    direction: RelationshipDirection,
    frame: FactFrame,
    timeline: Option<&'a str>,
    valid_from: Option<&'a str>,
    valid_to: Option<&'a str>,
    confidence: Option<f64>,
}

struct RelationshipRow {
    id: String,
    source_id: String,
    source_name: String,
    source_kind: String,
    target_id: String,
    target_name: String,
    target_kind: String,
    relation_kind: String,
    label: String,
    inverse_label: Option<String>,
    direction: String,
    frame: String,
    timeline: Option<String>,
    valid_from: Option<String>,
    valid_to: Option<String>,
    confidence: Option<f64>,
    origin: String,
    review_status: String,
    review_note: String,
    created_at: String,
    updated_at: String,
    reviewed_at: Option<String>,
    archived_at: Option<String>,
}

impl ProjectSession {
    pub fn list_entities(&self, filter: EntityFilter) -> CoreResult<Vec<EntitySummary>> {
        let project_id = self.manifest.project_id.to_string();
        let query = filter
            .query
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty());
        let kind = filter.kind.map(EntityKind::as_str);

        self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT e.id, e.kind, e.name, e.description, e.status,
                        e.created_at, e.updated_at,
                        (SELECT COUNT(*) FROM entity_aliases a
                         WHERE a.entity_id = e.id AND a.project_id = e.project_id),
                        (SELECT COUNT(*) FROM narrative_facts f
                         WHERE f.subject_entity_id = e.id AND f.project_id = e.project_id)
                 FROM entities e
                 WHERE e.project_id = ?1 AND e.status = 'active'
                   AND (?2 IS NULL OR e.kind = ?2)
                   AND (
                       ?3 IS NULL
                       OR instr(lower(e.name), lower(?3)) > 0
                       OR EXISTS (
                           SELECT 1 FROM entity_aliases a
                           WHERE a.entity_id = e.id
                             AND instr(lower(a.name), lower(?3)) > 0
                       )
                   )
                 ORDER BY e.name COLLATE NOCASE, e.id;",
            )?;
            let rows = statement
                .query_map(params![project_id, kind, query], read_entity_summary)?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    pub fn get_entity(&self, entity_id: &str) -> CoreResult<EntityDetail> {
        let entity = self.load_entity_summary(entity_id)?;
        let aliases = self.load_aliases(entity_id)?;
        let project_id = self.manifest.project_id.to_string();
        let fact_ids = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT id FROM narrative_facts
                 WHERE project_id = ?1 AND subject_entity_id = ?2
                 ORDER BY created_at ASC, id ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id, entity_id], |row| row.get(0))?
                .collect::<Result<Vec<String>, _>>()?;
            Ok(rows)
        })?;
        let facts = fact_ids
            .iter()
            .map(|fact_id| self.load_fact(fact_id))
            .collect::<CoreResult<Vec<_>>>()?;
        Ok(EntityDetail {
            entity,
            aliases,
            facts,
        })
    }

    pub fn create_entity(&self, input: CreateEntityInput) -> CoreResult<EntitySummary> {
        let name = validate_entity_name(&input.name)?;
        let description = validate_description(input.description.as_deref())?;
        let normalized = normalize_name(&name);
        let id = EntityId::new().to_string();
        let alias_id = AliasId::new().to_string();
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();

        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            transaction.execute(
                "INSERT INTO entities
                    (id, project_id, kind, name, description, status, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, 'active', ?6, ?6);",
                params![id, project_id, input.kind.as_str(), name, description, now],
            )?;
            transaction.execute(
                "INSERT INTO entity_aliases
                    (id, project_id, entity_id, name, normalized_name, is_primary, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6);",
                params![alias_id, project_id, id, name, normalized, now],
            )?;
            transaction.commit()?;
            Ok(())
        })?;

        let _ = self.record_audit(
            "entity.created",
            Some("entity"),
            Some(&id),
            serde_json::json!({ "name": name, "kind": input.kind.as_str() }),
        );
        self.load_entity_summary(&id)
    }

    pub fn update_entity(&self, input: UpdateEntityInput) -> CoreResult<EntitySummary> {
        let name = validate_entity_name(&input.name)?;
        let description = validate_description(input.description.as_deref())?;
        let normalized = normalize_name(&name);
        let project_id = self.manifest.project_id.to_string();
        let entity_id = input.entity_id;
        let now = now_rfc3339();

        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let exists: i64 = transaction.query_row(
                "SELECT COUNT(*) FROM entities
                 WHERE id = ?1 AND project_id = ?2 AND status = 'active';",
                params![entity_id, project_id],
                |row| row.get(0),
            )?;
            if exists == 0 {
                return Err(CoreError::Validation(
                    "That entity no longer exists in this project.".to_string(),
                ));
            }
            let current_kind: String = transaction.query_row(
                "SELECT kind FROM entities WHERE id = ?1 AND project_id = ?2;",
                params![entity_id, project_id],
                |row| row.get(0),
            )?;
            if current_kind != input.kind.as_str() {
                let active_profiles: i64 = transaction.query_row(
                    "SELECT COUNT(*) FROM world_profiles
                     WHERE project_id = ?1 AND entity_id = ?2 AND archived_at IS NULL;",
                    params![project_id, entity_id],
                    |row| row.get(0),
                )?;
                if active_profiles > 0 {
                    return Err(CoreError::Validation(
                        "A world profile locks this entity kind. Archive the profile before changing the kind."
                            .to_string(),
                    ));
                }
            }
            let conflict: Option<String> = transaction
                .query_row(
                    "SELECT id FROM entity_aliases
                     WHERE entity_id = ?1 AND normalized_name = ?2 AND is_primary = 0;",
                    params![entity_id, normalized],
                    |row| row.get(0),
                )
                .optional()?;
            if conflict.is_some() {
                return Err(CoreError::Validation(
                    "An alias with this name already exists on this entity.".to_string(),
                ));
            }

            transaction.execute(
                "UPDATE entities
                 SET kind = ?1, name = ?2, description = ?3, updated_at = ?4
                 WHERE id = ?5 AND project_id = ?6;",
                params![
                    input.kind.as_str(),
                    name,
                    description,
                    now,
                    entity_id,
                    project_id
                ],
            )?;
            let updated = transaction.execute(
                "UPDATE entity_aliases
                 SET name = ?1, normalized_name = ?2
                 WHERE entity_id = ?3 AND project_id = ?4 AND is_primary = 1;",
                params![name, normalized, entity_id, project_id],
            )?;
            if updated == 0 {
                transaction.execute(
                    "INSERT INTO entity_aliases
                        (id, project_id, entity_id, name, normalized_name, is_primary, created_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6);",
                    params![
                        AliasId::new().to_string(),
                        project_id,
                        entity_id,
                        name,
                        normalized,
                        now
                    ],
                )?;
            }
            transaction.commit()?;
            Ok(())
        })?;

        let _ = self.record_audit(
            "entity.updated",
            Some("entity"),
            Some(&entity_id),
            serde_json::json!({ "name": name, "kind": input.kind.as_str() }),
        );
        self.load_entity_summary(&entity_id)
    }

    pub fn archive_entity(&self, entity_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let changed = self.database.with_writer(|connection| {
            let changed = connection.execute(
                "UPDATE entities
                 SET status = 'archived', archived_at = ?1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3 AND status = 'active';",
                params![now, entity_id, project_id],
            )?;
            Ok(changed)
        })?;
        if changed == 0 {
            return Err(CoreError::Validation(
                "That entity no longer exists in this project.".to_string(),
            ));
        }
        let _ = self.record_audit(
            "entity.archived",
            Some("entity"),
            Some(entity_id),
            serde_json::json!({}),
        );
        Ok(())
    }

    pub fn add_entity_alias(&self, input: AddEntityAliasInput) -> CoreResult<EntityAlias> {
        let name = validate_alias_name(&input.name)?;
        let normalized = normalize_name(&name);
        let project_id = self.manifest.project_id.to_string();
        let alias_id = AliasId::new().to_string();
        let now = now_rfc3339();

        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let active: i64 = transaction.query_row(
                "SELECT COUNT(*) FROM entities
                 WHERE id = ?1 AND project_id = ?2 AND status = 'active';",
                params![input.entity_id, project_id],
                |row| row.get(0),
            )?;
            if active == 0 {
                return Err(CoreError::Validation(
                    "That entity no longer exists in this project.".to_string(),
                ));
            }
            let duplicate: Option<String> = transaction
                .query_row(
                    "SELECT id FROM entity_aliases
                     WHERE entity_id = ?1 AND normalized_name = ?2;",
                    params![input.entity_id, normalized],
                    |row| row.get(0),
                )
                .optional()?;
            if duplicate.is_some() {
                return Err(CoreError::Validation(
                    "This entity already uses that name or alias.".to_string(),
                ));
            }
            transaction.execute(
                "INSERT INTO entity_aliases
                    (id, project_id, entity_id, name, normalized_name, is_primary, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6);",
                params![alias_id, project_id, input.entity_id, name, normalized, now],
            )?;
            transaction.commit()?;
            Ok(())
        })?;

        let _ = self.record_audit(
            "entity.alias_added",
            Some("entity"),
            Some(&input.entity_id),
            serde_json::json!({ "name": name }),
        );
        self.load_alias(&alias_id)
    }

    pub fn remove_entity_alias(&self, alias_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let entity_id = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let row: Option<(String, bool)> = transaction
                .query_row(
                    "SELECT entity_id, is_primary FROM entity_aliases
                     WHERE id = ?1 AND project_id = ?2;",
                    params![alias_id, project_id],
                    |row| Ok((row.get(0)?, row.get::<_, i64>(1)? != 0)),
                )
                .optional()?;
            let Some((entity_id, is_primary)) = row else {
                return Err(CoreError::Validation(
                    "That alias no longer exists.".to_string(),
                ));
            };
            if is_primary {
                return Err(CoreError::Validation(
                    "Rename the entity instead of removing its primary name.".to_string(),
                ));
            }
            transaction.execute(
                "DELETE FROM entity_aliases WHERE id = ?1 AND project_id = ?2;",
                params![alias_id, project_id],
            )?;
            transaction.commit()?;
            Ok(entity_id)
        })?;
        let _ = self.record_audit(
            "entity.alias_removed",
            Some("entity"),
            Some(&entity_id),
            serde_json::json!({ "aliasId": alias_id }),
        );
        Ok(())
    }

    pub fn create_fact(&self, input: CreateFactInput) -> CoreResult<EntityFact> {
        let project_id = self.manifest.project_id.to_string();
        let fact_id = FactId::new().to_string();
        let now = now_rfc3339();

        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let fields = validate_fact_fields(
                &transaction,
                FactFieldInput {
                    project_id: &project_id,
                    subject_entity_id: &input.subject_entity_id,
                    predicate: &input.predicate,
                    object_entity_id: input.object_entity_id.as_deref(),
                    object_value: input.object_value.as_deref(),
                    value_type: input.value_type,
                    frame: input.frame,
                    timeline: input.timeline.as_deref(),
                    valid_from: input.valid_from.as_deref(),
                    valid_to: input.valid_to.as_deref(),
                    temporal_note: input.temporal_note.as_deref(),
                    confidence: input.confidence,
                },
            )?;
            transaction.execute(
                "INSERT INTO narrative_facts
                    (id, project_id, subject_entity_id, predicate, object_entity_id, object_value,
                     value_type, frame, timeline, valid_from, valid_to, temporal_note, origin,
                     review_status, review_note, confidence, created_at, updated_at, reviewed_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 'author',
                         'unreviewed', '', ?13, ?14, ?14, NULL);",
                params![
                    fact_id,
                    project_id,
                    input.subject_entity_id,
                    fields.predicate,
                    fields.object_entity_id,
                    fields.object_value,
                    fields.value_type.as_str(),
                    fields.frame.as_str(),
                    fields.timeline,
                    fields.valid_from,
                    fields.valid_to,
                    fields.temporal_note,
                    fields.confidence,
                    now
                ],
            )?;
            transaction.commit()?;
            Ok(())
        })?;

        let _ = self.record_audit(
            "fact.created",
            Some("fact"),
            Some(&fact_id),
            serde_json::json!({ "subjectId": input.subject_entity_id }),
        );
        self.load_fact(&fact_id)
    }

    pub fn update_fact(&self, input: UpdateFactInput) -> CoreResult<EntityFact> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let previous = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let row: Option<(String, String)> = transaction
                .query_row(
                    "SELECT subject_entity_id, review_status FROM narrative_facts
                     WHERE id = ?1 AND project_id = ?2;",
                    params![input.fact_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?;
            let Some((subject_id, previous_status)) = row else {
                return Err(CoreError::Validation(
                    "That fact no longer exists in this project.".to_string(),
                ));
            };
            if previous_status == "superseded" {
                return Err(CoreError::Validation(
                    "A superseded fact cannot be edited.".to_string(),
                ));
            }
            let fields = validate_fact_fields(
                &transaction,
                FactFieldInput {
                    project_id: &project_id,
                    subject_entity_id: &subject_id,
                    predicate: &input.predicate,
                    object_entity_id: input.object_entity_id.as_deref(),
                    object_value: input.object_value.as_deref(),
                    value_type: input.value_type,
                    frame: input.frame,
                    timeline: input.timeline.as_deref(),
                    valid_from: input.valid_from.as_deref(),
                    valid_to: input.valid_to.as_deref(),
                    temporal_note: input.temporal_note.as_deref(),
                    confidence: input.confidence,
                },
            )?;
            transaction.execute(
                "UPDATE narrative_facts
                 SET predicate = ?1, object_entity_id = ?2, object_value = ?3,
                     value_type = ?4, frame = ?5, timeline = ?6, valid_from = ?7,
                     valid_to = ?8, temporal_note = ?9, review_status = 'unreviewed',
                     review_note = '', confidence = ?10, updated_at = ?11, reviewed_at = NULL
                 WHERE id = ?12 AND project_id = ?13;",
                params![
                    fields.predicate,
                    fields.object_entity_id,
                    fields.object_value,
                    fields.value_type.as_str(),
                    fields.frame.as_str(),
                    fields.timeline,
                    fields.valid_from,
                    fields.valid_to,
                    fields.temporal_note,
                    fields.confidence,
                    now,
                    input.fact_id,
                    project_id
                ],
            )?;
            transaction.commit()?;
            Ok(previous_status)
        })?;

        let _ = self.record_audit(
            "fact.updated",
            Some("fact"),
            Some(&input.fact_id),
            serde_json::json!({ "previousReviewStatus": previous }),
        );
        self.load_fact(&input.fact_id)
    }

    pub fn review_fact(&self, input: ReviewFactInput) -> CoreResult<EntityFact> {
        let project_id = self.manifest.project_id.to_string();
        let note = validate_review_note(input.note.as_deref())?;
        let current_status: String = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT review_status FROM narrative_facts
                     WHERE id = ?1 AND project_id = ?2;",
                    params![input.fact_id, project_id],
                    |row| row.get(0),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation("That fact no longer exists in this project.".to_string())
                })
        })?;
        if current_status == "superseded" {
            return Err(CoreError::Validation(
                "A superseded fact cannot be reviewed again.".to_string(),
            ));
        }
        let now = now_rfc3339();
        let reviewed_at = input.status.is_reviewed().then_some(now.as_str());
        let changed = self.database.with_writer(|connection| {
            let changed = connection.execute(
                "UPDATE narrative_facts
                 SET review_status = ?1, review_note = ?2, reviewed_at = ?3, updated_at = ?4
                 WHERE id = ?5 AND project_id = ?6;",
                params![
                    input.status.as_str(),
                    note,
                    reviewed_at,
                    now,
                    input.fact_id,
                    project_id
                ],
            )?;
            Ok(changed)
        })?;
        if changed == 0 {
            return Err(CoreError::Validation(
                "That fact no longer exists in this project.".to_string(),
            ));
        }
        let _ = self.record_audit(
            "fact.reviewed",
            Some("fact"),
            Some(&input.fact_id),
            serde_json::json!({ "status": input.status.as_str(), "note": note }),
        );
        self.load_fact(&input.fact_id)
    }

    pub fn link_evidence(&self, input: LinkEvidenceInput) -> CoreResult<EntityFact> {
        let project_id = self.manifest.project_id.to_string();
        let fact_id = input.fact_id.clone();
        let subject_id: String = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT subject_entity_id FROM narrative_facts
                     WHERE id = ?1 AND project_id = ?2;",
                    params![fact_id, project_id],
                    |row| row.get(0),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation("That fact no longer exists in this project.".to_string())
                })
        })?;

        let storage_path: String = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT r.storage_path
                     FROM documents d
                     JOIN revisions r ON r.document_id = d.id
                     WHERE d.id = ?1 AND d.project_id = ?2 AND d.status = 'active'
                       AND r.id = ?3 AND r.project_id = ?2;",
                    params![input.document_id, project_id, input.revision_id],
                    |row| row.get(0),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "Choose a committed revision from this project.".to_string(),
                    )
                })
        })?;

        let envelope = read_revision(&self.paths, &storage_path, &input.document_id)?;
        let block =
            block_text_at(&envelope.content, input.block_index as usize).ok_or_else(|| {
                CoreError::Validation("The selected source block no longer exists.".to_string())
            })?;
        let excerpt = excerpt_for_range(&block, input.char_start, input.char_end)?;
        let hash = excerpt_hash(&excerpt);
        let evidence_id = EvidenceId::new().to_string();
        let now = now_rfc3339();

        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            transaction.execute(
                "INSERT INTO evidence
                    (id, project_id, document_id, revision_id, block_index, char_start, char_end,
                     excerpt, excerpt_hash, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10);",
                params![
                    evidence_id,
                    project_id,
                    input.document_id,
                    input.revision_id,
                    input.block_index,
                    input.char_start,
                    input.char_end,
                    excerpt,
                    hash,
                    now
                ],
            )?;
            transaction.execute(
                "INSERT INTO fact_evidence (project_id, fact_id, evidence_id, created_at)
                 VALUES (?1, ?2, ?3, ?4);",
                params![project_id, fact_id, evidence_id, now],
            )?;
            transaction.commit()?;
            Ok(())
        })?;

        let _ = self.record_audit(
            "fact.evidence_linked",
            Some("fact"),
            Some(&fact_id),
            serde_json::json!({
                "documentId": input.document_id,
                "revisionId": input.revision_id,
                "blockIndex": input.block_index,
            }),
        );
        let _ = subject_id;
        self.load_fact(&fact_id)
    }

    pub fn unlink_evidence(&self, fact_id: &str, evidence_id: &str) -> CoreResult<EntityFact> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let linked: i64 = transaction.query_row(
                "SELECT COUNT(*) FROM fact_evidence
                 WHERE project_id = ?1 AND fact_id = ?2 AND evidence_id = ?3;",
                params![project_id, fact_id, evidence_id],
                |row| row.get(0),
            )?;
            if linked == 0 {
                return Err(CoreError::Validation(
                    "That evidence is not linked to this fact.".to_string(),
                ));
            }
            transaction.execute(
                "DELETE FROM fact_evidence
                 WHERE project_id = ?1 AND fact_id = ?2 AND evidence_id = ?3;",
                params![project_id, fact_id, evidence_id],
            )?;
            let remaining: i64 = transaction.query_row(
                "SELECT (SELECT COUNT(*) FROM fact_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM relationship_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM event_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM world_profile_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM character_profile_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM character_state_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM character_knowledge_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM world_transition_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM world_rule_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM social_response_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM meaning_record_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2);",
                params![project_id, evidence_id],
                |row| row.get(0),
            )?;
            if remaining == 0 {
                transaction.execute(
                    "DELETE FROM evidence WHERE id = ?1 AND project_id = ?2;",
                    params![evidence_id, project_id],
                )?;
            }
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "fact.evidence_unlinked",
            Some("fact"),
            Some(fact_id),
            serde_json::json!({ "evidenceId": evidence_id }),
        );
        self.load_fact(fact_id)
    }

    pub fn list_entity_relationships(&self, entity_id: &str) -> CoreResult<EntityRelationships> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            let exists: i64 = connection.query_row(
                "SELECT COUNT(*) FROM entities WHERE id = ?1 AND project_id = ?2;",
                params![entity_id, project_id],
                |row| row.get(0),
            )?;
            if exists == 0 {
                return Err(CoreError::Validation(
                    "That entity no longer exists in this project.".to_string(),
                ));
            }
            Ok(())
        })?;

        let ids = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT id FROM relationships
                 WHERE project_id = ?1 AND archived_at IS NULL
                   AND (source_entity_id = ?2 OR target_entity_id = ?2)
                 ORDER BY created_at ASC, id ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id, entity_id], |row| row.get(0))?
                .collect::<Result<Vec<String>, _>>()?;
            Ok(rows)
        })?;

        let mut outgoing = Vec::new();
        let mut incoming = Vec::new();
        let mut symmetric = Vec::new();
        for relationship_id in ids {
            let relationship = self.load_relationship(&relationship_id)?;
            match relationship.direction {
                RelationshipDirection::Symmetric => symmetric.push(relationship),
                RelationshipDirection::Directed if relationship.source.id == entity_id => {
                    outgoing.push(relationship)
                }
                RelationshipDirection::Directed => incoming.push(relationship),
            }
        }
        Ok(EntityRelationships {
            outgoing,
            incoming,
            symmetric,
        })
    }

    pub fn create_relationship(
        &self,
        input: CreateRelationshipInput,
    ) -> CoreResult<EntityRelationship> {
        let project_id = self.manifest.project_id.to_string();
        let relationship_id = RelationshipId::new().to_string();
        let now = now_rfc3339();

        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let fields = validate_relationship_fields(
                &transaction,
                RelationshipFieldInput {
                    project_id: &project_id,
                    source_entity_id: &input.source_entity_id,
                    target_entity_id: &input.target_entity_id,
                    relation_kind: &input.relation_kind,
                    label: &input.label,
                    inverse_label: input.inverse_label.as_deref(),
                    direction: input.direction,
                    frame: input.frame,
                    timeline: input.timeline.as_deref(),
                    valid_from: input.valid_from.as_deref(),
                    valid_to: input.valid_to.as_deref(),
                    confidence: input.confidence,
                },
            )?;
            transaction.execute(
                "INSERT INTO relationships
                    (id, project_id, source_entity_id, target_entity_id, relation_kind, label,
                     inverse_label, direction, frame, timeline, valid_from, valid_to, confidence,
                     origin, review_status, review_note, created_at, updated_at, reviewed_at,
                     archived_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, 'author',
                         'unreviewed', '', ?14, ?14, NULL, NULL);",
                params![
                    relationship_id,
                    project_id,
                    input.source_entity_id,
                    fields.target_entity_id,
                    fields.relation_kind,
                    fields.label,
                    fields.inverse_label,
                    fields.direction.as_str(),
                    fields.frame.as_str(),
                    fields.timeline,
                    fields.valid_from,
                    fields.valid_to,
                    fields.confidence,
                    now
                ],
            )?;
            transaction.commit()?;
            Ok(())
        })?;

        let _ = self.record_audit(
            "relationship.created",
            Some("relationship"),
            Some(&relationship_id),
            serde_json::json!({ "sourceId": input.source_entity_id }),
        );
        self.load_relationship(&relationship_id)
    }

    pub fn update_relationship(
        &self,
        input: UpdateRelationshipInput,
    ) -> CoreResult<EntityRelationship> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let previous = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let row: Option<(String, String)> = transaction
                .query_row(
                    "SELECT source_entity_id, review_status FROM relationships
                     WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
                    params![input.relationship_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?;
            let Some((source_id, previous_status)) = row else {
                return Err(CoreError::Validation(
                    "That relationship no longer exists in this project.".to_string(),
                ));
            };
            if previous_status == "superseded" {
                return Err(CoreError::Validation(
                    "A superseded relationship cannot be edited.".to_string(),
                ));
            }
            let fields = validate_relationship_fields(
                &transaction,
                RelationshipFieldInput {
                    project_id: &project_id,
                    source_entity_id: &source_id,
                    target_entity_id: &input.target_entity_id,
                    relation_kind: &input.relation_kind,
                    label: &input.label,
                    inverse_label: input.inverse_label.as_deref(),
                    direction: input.direction,
                    frame: input.frame,
                    timeline: input.timeline.as_deref(),
                    valid_from: input.valid_from.as_deref(),
                    valid_to: input.valid_to.as_deref(),
                    confidence: input.confidence,
                },
            )?;
            transaction.execute(
                "UPDATE relationships
                 SET target_entity_id = ?1, relation_kind = ?2, label = ?3, inverse_label = ?4,
                     direction = ?5, frame = ?6, timeline = ?7, valid_from = ?8, valid_to = ?9,
                     review_status = 'unreviewed', review_note = '', confidence = ?10,
                     updated_at = ?11, reviewed_at = NULL
                 WHERE id = ?12 AND project_id = ?13;",
                params![
                    fields.target_entity_id,
                    fields.relation_kind,
                    fields.label,
                    fields.inverse_label,
                    fields.direction.as_str(),
                    fields.frame.as_str(),
                    fields.timeline,
                    fields.valid_from,
                    fields.valid_to,
                    fields.confidence,
                    now,
                    input.relationship_id,
                    project_id
                ],
            )?;
            transaction.commit()?;
            Ok(previous_status)
        })?;

        let _ = self.record_audit(
            "relationship.updated",
            Some("relationship"),
            Some(&input.relationship_id),
            serde_json::json!({ "previousReviewStatus": previous }),
        );
        self.load_relationship(&input.relationship_id)
    }

    pub fn review_relationship(
        &self,
        input: ReviewRelationshipInput,
    ) -> CoreResult<EntityRelationship> {
        let project_id = self.manifest.project_id.to_string();
        let note = validate_review_note(input.note.as_deref())?;
        let current_status: String = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT review_status FROM relationships
                     WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
                    params![input.relationship_id, project_id],
                    |row| row.get(0),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That relationship no longer exists in this project.".to_string(),
                    )
                })
        })?;
        if current_status == "superseded" {
            return Err(CoreError::Validation(
                "A superseded relationship cannot be reviewed again.".to_string(),
            ));
        }
        let now = now_rfc3339();
        let reviewed_at = input.status.is_reviewed().then_some(now.as_str());
        let changed = self.database.with_writer(|connection| {
            let changed = connection.execute(
                "UPDATE relationships
                 SET review_status = ?1, review_note = ?2, reviewed_at = ?3, updated_at = ?4
                 WHERE id = ?5 AND project_id = ?6 AND archived_at IS NULL;",
                params![
                    input.status.as_str(),
                    note,
                    reviewed_at,
                    now,
                    input.relationship_id,
                    project_id
                ],
            )?;
            Ok(changed)
        })?;
        if changed == 0 {
            return Err(CoreError::Validation(
                "That relationship no longer exists in this project.".to_string(),
            ));
        }
        let _ = self.record_audit(
            "relationship.reviewed",
            Some("relationship"),
            Some(&input.relationship_id),
            serde_json::json!({ "status": input.status.as_str(), "note": note }),
        );
        self.load_relationship(&input.relationship_id)
    }

    pub fn archive_relationship(&self, relationship_id: &str) -> CoreResult<()> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let changed = self.database.with_writer(|connection| {
            let changed = connection.execute(
                "UPDATE relationships
                 SET archived_at = ?1, updated_at = ?1
                 WHERE id = ?2 AND project_id = ?3 AND archived_at IS NULL;",
                params![now, relationship_id, project_id],
            )?;
            Ok(changed)
        })?;
        if changed == 0 {
            return Err(CoreError::Validation(
                "That relationship no longer exists in this project.".to_string(),
            ));
        }
        let _ = self.record_audit(
            "relationship.archived",
            Some("relationship"),
            Some(relationship_id),
            serde_json::json!({}),
        );
        Ok(())
    }

    pub fn link_relationship_evidence(
        &self,
        input: LinkRelationshipEvidenceInput,
    ) -> CoreResult<EntityRelationship> {
        let project_id = self.manifest.project_id.to_string();
        let relationship_id = input.relationship_id.clone();
        self.database.with_reader(|connection| {
            let exists: i64 = connection.query_row(
                "SELECT COUNT(*) FROM relationships
                 WHERE id = ?1 AND project_id = ?2 AND archived_at IS NULL;",
                params![relationship_id, project_id],
                |row| row.get(0),
            )?;
            if exists == 0 {
                return Err(CoreError::Validation(
                    "That relationship no longer exists in this project.".to_string(),
                ));
            }
            Ok(())
        })?;

        let (evidence_id, excerpt, hash, now) = self.prepare_evidence(
            &project_id,
            &input.document_id,
            &input.revision_id,
            input.block_index,
            input.char_start,
            input.char_end,
        )?;

        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            transaction.execute(
                "INSERT INTO evidence
                    (id, project_id, document_id, revision_id, block_index, char_start, char_end,
                     excerpt, excerpt_hash, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10);",
                params![
                    evidence_id,
                    project_id,
                    input.document_id,
                    input.revision_id,
                    input.block_index,
                    input.char_start,
                    input.char_end,
                    excerpt,
                    hash,
                    now
                ],
            )?;
            transaction.execute(
                "INSERT INTO relationship_evidence
                    (project_id, relationship_id, evidence_id, created_at)
                 VALUES (?1, ?2, ?3, ?4);",
                params![project_id, relationship_id, evidence_id, now],
            )?;
            transaction.commit()?;
            Ok(())
        })?;

        let _ = self.record_audit(
            "relationship.evidence_linked",
            Some("relationship"),
            Some(&relationship_id),
            serde_json::json!({
                "documentId": input.document_id,
                "revisionId": input.revision_id,
                "blockIndex": input.block_index,
            }),
        );
        self.load_relationship(&relationship_id)
    }

    pub fn unlink_relationship_evidence(
        &self,
        relationship_id: &str,
        evidence_id: &str,
    ) -> CoreResult<EntityRelationship> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let linked: i64 = transaction.query_row(
                "SELECT COUNT(*) FROM relationship_evidence
                 WHERE project_id = ?1 AND relationship_id = ?2 AND evidence_id = ?3;",
                params![project_id, relationship_id, evidence_id],
                |row| row.get(0),
            )?;
            if linked == 0 {
                return Err(CoreError::Validation(
                    "That evidence is not linked to this relationship.".to_string(),
                ));
            }
            transaction.execute(
                "DELETE FROM relationship_evidence
                 WHERE project_id = ?1 AND relationship_id = ?2 AND evidence_id = ?3;",
                params![project_id, relationship_id, evidence_id],
            )?;
            let remaining: i64 = transaction.query_row(
                "SELECT (SELECT COUNT(*) FROM fact_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM relationship_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM event_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM world_profile_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM character_profile_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM character_state_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM character_knowledge_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM world_transition_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM world_rule_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM social_response_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2)
                      + (SELECT COUNT(*) FROM meaning_record_evidence
                         WHERE project_id = ?1 AND evidence_id = ?2);",
                params![project_id, evidence_id],
                |row| row.get(0),
            )?;
            if remaining == 0 {
                transaction.execute(
                    "DELETE FROM evidence WHERE id = ?1 AND project_id = ?2;",
                    params![evidence_id, project_id],
                )?;
            }
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "relationship.evidence_unlinked",
            Some("relationship"),
            Some(relationship_id),
            serde_json::json!({ "evidenceId": evidence_id }),
        );
        self.load_relationship(relationship_id)
    }

    pub(crate) fn load_relationship(
        &self,
        relationship_id: &str,
    ) -> CoreResult<EntityRelationship> {
        let project_id = self.manifest.project_id.to_string();
        let row: Option<RelationshipRow> = self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT r.id, r.source_entity_id, s.name, s.kind,
                            r.target_entity_id, t.name, t.kind, r.relation_kind, r.label,
                            r.inverse_label, r.direction, r.frame, r.timeline, r.valid_from,
                            r.valid_to, r.confidence, r.origin, r.review_status, r.review_note,
                            r.created_at, r.updated_at, r.reviewed_at, r.archived_at
                     FROM relationships r
                     JOIN entities s ON s.id = r.source_entity_id AND s.project_id = r.project_id
                     JOIN entities t ON t.id = r.target_entity_id AND t.project_id = r.project_id
                     WHERE r.id = ?1 AND r.project_id = ?2;",
                    params![relationship_id, project_id],
                    |row| {
                        Ok(RelationshipRow {
                            id: row.get(0)?,
                            source_id: row.get(1)?,
                            source_name: row.get(2)?,
                            source_kind: row.get(3)?,
                            target_id: row.get(4)?,
                            target_name: row.get(5)?,
                            target_kind: row.get(6)?,
                            relation_kind: row.get(7)?,
                            label: row.get(8)?,
                            inverse_label: row.get(9)?,
                            direction: row.get(10)?,
                            frame: row.get(11)?,
                            timeline: row.get(12)?,
                            valid_from: row.get(13)?,
                            valid_to: row.get(14)?,
                            confidence: row.get(15)?,
                            origin: row.get(16)?,
                            review_status: row.get(17)?,
                            review_note: row.get(18)?,
                            created_at: row.get(19)?,
                            updated_at: row.get(20)?,
                            reviewed_at: row.get(21)?,
                            archived_at: row.get(22)?,
                        })
                    },
                )
                .optional()?;
            Ok(row)
        })?;
        let Some(row) = row else {
            return Err(CoreError::Validation(
                "That relationship no longer exists in this project.".to_string(),
            ));
        };
        let evidence = self.load_relationship_evidence(relationship_id)?;
        Ok(EntityRelationship {
            id: row.id,
            source: RelationshipEntityRef {
                id: row.source_id,
                name: row.source_name,
                kind: EntityKind::parse(&row.source_kind)?,
            },
            target: RelationshipEntityRef {
                id: row.target_id,
                name: row.target_name,
                kind: EntityKind::parse(&row.target_kind)?,
            },
            relation_kind: row.relation_kind,
            label: row.label,
            inverse_label: row.inverse_label,
            direction: RelationshipDirection::parse(&row.direction)?,
            frame: FactFrame::parse(&row.frame)?,
            timeline: row.timeline,
            valid_from: row.valid_from,
            valid_to: row.valid_to,
            confidence: row.confidence,
            origin: FactOrigin::parse(&row.origin)?,
            review_status: RelationshipReviewStatus::parse(&row.review_status)?,
            review_note: row.review_note,
            created_at: row.created_at,
            updated_at: row.updated_at,
            reviewed_at: row.reviewed_at,
            archived_at: row.archived_at,
            evidence,
        })
    }

    fn load_relationship_evidence(&self, relationship_id: &str) -> CoreResult<Vec<EntityEvidence>> {
        let project_id = self.manifest.project_id.to_string();
        let rows = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT e.id, e.document_id, d.title, e.revision_id, r.revision_number,
                        e.block_index, e.char_start, e.char_end, e.excerpt, e.excerpt_hash,
                        e.created_at
                 FROM evidence e
                 JOIN relationship_evidence re ON re.evidence_id = e.id AND re.relationship_id = ?1
                 JOIN documents d ON d.id = e.document_id
                 JOIN revisions r ON r.id = e.revision_id
                 WHERE e.project_id = ?2
                 ORDER BY e.created_at ASC, e.id ASC;",
            )?;
            let rows = statement
                .query_map(params![relationship_id, project_id], |row| {
                    Ok(EvidenceRow {
                        id: row.get(0)?,
                        document_id: row.get(1)?,
                        document_title: row.get(2)?,
                        revision_id: row.get(3)?,
                        revision_number: count_u32(row, 4)?,
                        block_index: count_u32(row, 5)?,
                        char_start: row.get(6)?,
                        char_end: row.get(7)?,
                        excerpt: row.get(8)?,
                        excerpt_hash: row.get(9)?,
                        created_at: row.get(10)?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;

        rows.into_iter()
            .map(|row| {
                let (status, stale_reason, is_current_revision) = self.evaluate_anchor(&row);
                Ok(EntityEvidence {
                    id: row.id,
                    document_id: row.document_id,
                    document_title: row.document_title,
                    revision_id: row.revision_id,
                    revision_number: row.revision_number,
                    block_index: row.block_index,
                    block_id: block_label(row.block_index as usize),
                    excerpt: row.excerpt,
                    char_start: row.char_start,
                    char_end: row.char_end,
                    status,
                    stale_reason,
                    is_current_revision,
                    created_at: row.created_at,
                })
            })
            .collect()
    }

    pub(crate) fn prepare_evidence(
        &self,
        project_id: &str,
        document_id: &str,
        revision_id: &str,
        block_index: u32,
        char_start: Option<u32>,
        char_end: Option<u32>,
    ) -> CoreResult<(String, String, String, String)> {
        let storage_path: String = self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT r.storage_path
                     FROM documents d
                     JOIN revisions r ON r.document_id = d.id
                     WHERE d.id = ?1 AND d.project_id = ?2 AND d.status = 'active'
                       AND r.id = ?3 AND r.project_id = ?2;",
                    params![document_id, project_id, revision_id],
                    |row| row.get(0),
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "Choose a committed revision from this project.".to_string(),
                    )
                })
        })?;
        let envelope = read_revision(&self.paths, &storage_path, document_id)?;
        let block = block_text_at(&envelope.content, block_index as usize).ok_or_else(|| {
            CoreError::Validation("The selected source block no longer exists.".to_string())
        })?;
        let excerpt = excerpt_for_range(&block, char_start, char_end)?;
        let hash = excerpt_hash(&excerpt);
        Ok((EvidenceId::new().to_string(), excerpt, hash, now_rfc3339()))
    }

    pub(crate) fn load_joined_evidence(
        &self,
        join_table: &str,
        owner_id: &str,
    ) -> CoreResult<Vec<EntityEvidence>> {
        let (join_table, owner_column) = match join_table {
            "fact_evidence" => ("fact_evidence", "fact_id"),
            "relationship_evidence" => ("relationship_evidence", "relationship_id"),
            "event_evidence" => ("event_evidence", "event_id"),
            "world_profile_evidence" => ("world_profile_evidence", "profile_id"),
            "character_profile_evidence" => ("character_profile_evidence", "profile_id"),
            "character_state_evidence" => ("character_state_evidence", "state_id"),
            "character_knowledge_evidence" => ("character_knowledge_evidence", "knowledge_id"),
            "world_transition_evidence" => ("world_transition_evidence", "transition_id"),
            "world_rule_evidence" => ("world_rule_evidence", "rule_id"),
            "social_response_evidence" => ("social_response_evidence", "response_id"),
            "meaning_record_evidence" => ("meaning_record_evidence", "meaning_record_id"),
            _ => {
                return Err(CoreError::Internal(
                    "Unknown evidence link table.".to_string(),
                ));
            }
        };
        let project_id = self.manifest.project_id.to_string();
        let rows = self.database.with_reader(|connection| {
            let sql = format!(
                "SELECT e.id, e.document_id, d.title, e.revision_id, r.revision_number,
                        e.block_index, e.char_start, e.char_end, e.excerpt, e.excerpt_hash,
                        e.created_at
                 FROM evidence e
                 JOIN {join_table} je ON je.evidence_id = e.id AND je.{owner_column} = ?1
                 JOIN documents d ON d.id = e.document_id
                 JOIN revisions r ON r.id = e.revision_id
                 WHERE e.project_id = ?2
                 ORDER BY e.created_at ASC, e.id ASC;"
            );
            let mut statement = connection.prepare(&sql)?;
            let rows = statement
                .query_map(params![owner_id, project_id], |row| {
                    Ok(EvidenceRow {
                        id: row.get(0)?,
                        document_id: row.get(1)?,
                        document_title: row.get(2)?,
                        revision_id: row.get(3)?,
                        revision_number: count_u32(row, 4)?,
                        block_index: count_u32(row, 5)?,
                        char_start: row.get(6)?,
                        char_end: row.get(7)?,
                        excerpt: row.get(8)?,
                        excerpt_hash: row.get(9)?,
                        created_at: row.get(10)?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;

        rows.into_iter()
            .map(|row| {
                let (status, stale_reason, is_current_revision) = self.evaluate_anchor(&row);
                Ok(EntityEvidence {
                    id: row.id,
                    document_id: row.document_id,
                    document_title: row.document_title,
                    revision_id: row.revision_id,
                    revision_number: row.revision_number,
                    block_index: row.block_index,
                    block_id: block_label(row.block_index as usize),
                    excerpt: row.excerpt,
                    char_start: row.char_start,
                    char_end: row.char_end,
                    status,
                    stale_reason,
                    is_current_revision,
                    created_at: row.created_at,
                })
            })
            .collect()
    }

    pub fn committed_blocks(
        &self,
        document_id: &str,
        revision_id: Option<&str>,
    ) -> CoreResult<CommittedBlocks> {
        let project_id = self.manifest.project_id.to_string();
        let (storage_path, chosen_revision, revision_number): (String, String, i64) =
            self.database.with_reader(|connection| {
                let current: Option<String> = connection
                    .query_row(
                        "SELECT current_revision_id FROM documents
                     WHERE id = ?1 AND project_id = ?2 AND status = 'active';",
                        params![document_id, project_id],
                        |row| row.get(0),
                    )
                    .optional()?
                    .ok_or_else(|| {
                        CoreError::Validation(
                            "That document is not active in this project.".to_string(),
                        )
                    })?;
                let chosen = revision_id
                    .map(ToString::to_string)
                    .or_else(|| current.clone())
                    .ok_or_else(|| {
                        CoreError::Validation(
                            "This document has no committed revision yet.".to_string(),
                        )
                    })?;
                let (storage_path, revision_number): (String, i64) = connection
                    .query_row(
                        "SELECT storage_path, revision_number FROM revisions
                     WHERE id = ?1 AND document_id = ?2 AND project_id = ?3;",
                        params![chosen, document_id, project_id],
                        |row| Ok((row.get(0)?, row.get(1)?)),
                    )
                    .optional()?
                    .ok_or_else(|| {
                        CoreError::Validation(
                            "Choose a committed revision from this project.".to_string(),
                        )
                    })?;
                Ok((storage_path, chosen, revision_number))
            })?;

        let envelope = read_revision(&self.paths, &storage_path, document_id)?;
        let blocks = committed_blocks(&envelope.content)
            .into_iter()
            .map(|block| DocumentBlock {
                block_id: block_label(block.index),
                block_index: u32::try_from(block.index).unwrap_or(u32::MAX),
                text: block.text,
            })
            .collect();
        Ok(CommittedBlocks {
            document_id: document_id.to_string(),
            revision_id: chosen_revision,
            revision_number: u32::try_from(revision_number).unwrap_or(u32::MAX),
            blocks,
        })
    }

    fn load_entity_summary(&self, entity_id: &str) -> CoreResult<EntitySummary> {
        let project_id = self.manifest.project_id.to_string();
        self.database.with_reader(|connection| {
            connection
                .query_row(
                    "SELECT e.id, e.kind, e.name, e.description, e.status,
                            e.created_at, e.updated_at,
                            (SELECT COUNT(*) FROM entity_aliases a
                             WHERE a.entity_id = e.id AND a.project_id = e.project_id),
                            (SELECT COUNT(*) FROM narrative_facts f
                             WHERE f.subject_entity_id = e.id AND f.project_id = e.project_id)
                     FROM entities e
                     WHERE e.id = ?1 AND e.project_id = ?2;",
                    params![entity_id, project_id],
                    read_entity_summary,
                )
                .optional()?
                .ok_or_else(|| {
                    CoreError::Validation(
                        "That entity no longer exists in this project.".to_string(),
                    )
                })
        })
    }

    fn load_aliases(&self, entity_id: &str) -> CoreResult<Vec<EntityAlias>> {
        let project_id = self.manifest.project_id.to_string();
        let aliases = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT id, entity_id, name, is_primary, created_at
                 FROM entity_aliases
                 WHERE project_id = ?1 AND entity_id = ?2
                 ORDER BY is_primary DESC, name COLLATE NOCASE;",
            )?;
            let rows = statement
                .query_map(params![project_id, entity_id], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, i64>(3)? != 0,
                        row.get::<_, String>(4)?,
                    ))
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;

        aliases
            .into_iter()
            .map(|(id, entity_id, name, is_primary, created_at)| {
                let other_entities = self.alias_owners(&name, &entity_id)?;
                Ok(EntityAlias {
                    id,
                    entity_id,
                    name,
                    is_primary,
                    other_entities,
                    created_at,
                })
            })
            .collect()
    }

    fn load_alias(&self, alias_id: &str) -> CoreResult<EntityAlias> {
        let project_id = self.manifest.project_id.to_string();
        let row: (String, String, String, bool, String) =
            self.database.with_reader(|connection| {
                connection
                    .query_row(
                        "SELECT id, entity_id, name, is_primary, created_at
                     FROM entity_aliases WHERE id = ?1 AND project_id = ?2;",
                        params![alias_id, project_id],
                        |row| {
                            Ok((
                                row.get(0)?,
                                row.get(1)?,
                                row.get(2)?,
                                row.get::<_, i64>(3)? != 0,
                                row.get(4)?,
                            ))
                        },
                    )
                    .optional()?
                    .ok_or_else(|| {
                        CoreError::Validation("That alias no longer exists.".to_string())
                    })
            })?;
        let other_entities = self.alias_owners(&row.2, &row.1)?;
        Ok(EntityAlias {
            id: row.0,
            entity_id: row.1,
            name: row.2,
            is_primary: row.3,
            other_entities,
            created_at: row.4,
        })
    }

    fn alias_owners(&self, name: &str, entity_id: &str) -> CoreResult<Vec<EntityReference>> {
        let project_id = self.manifest.project_id.to_string();
        let normalized = normalize_name(name);
        self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT DISTINCT e.id, e.name, e.kind
                 FROM entity_aliases a
                 JOIN entities e ON e.id = a.entity_id
                 WHERE a.project_id = ?1 AND a.normalized_name = ?2
                   AND a.entity_id <> ?3 AND e.status = 'active'
                 ORDER BY e.name COLLATE NOCASE;",
            )?;
            let rows = statement
                .query_map(params![project_id, normalized, entity_id], |row| {
                    Ok(EntityReference {
                        id: row.get(0)?,
                        name: row.get(1)?,
                        kind: EntityKind::parse(&row.get::<_, String>(2)?).map_err(to_sql_error)?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    fn load_fact(&self, fact_id: &str) -> CoreResult<EntityFact> {
        let project_id = self.manifest.project_id.to_string();
        let row: Option<FactRow> = self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT f.id, f.subject_entity_id, f.predicate, f.object_entity_id,
                            oe.name, f.object_value, f.value_type, f.frame, f.timeline,
                            f.valid_from, f.valid_to, f.temporal_note, f.origin,
                            f.review_status, f.review_note, f.confidence, f.created_at,
                            f.updated_at, f.reviewed_at
                     FROM narrative_facts f
                     LEFT JOIN entities oe ON oe.id = f.object_entity_id
                         AND oe.project_id = f.project_id
                     WHERE f.id = ?1 AND f.project_id = ?2;",
                    params![fact_id, project_id],
                    |row| {
                        Ok(FactRow {
                            id: row.get(0)?,
                            subject_entity_id: row.get(1)?,
                            predicate: row.get(2)?,
                            object_entity_id: row.get(3)?,
                            object_entity_name: row.get(4)?,
                            object_value: row.get(5)?,
                            value_type: row.get(6)?,
                            frame: row.get(7)?,
                            timeline: row.get(8)?,
                            valid_from: row.get(9)?,
                            valid_to: row.get(10)?,
                            temporal_note: row.get(11)?,
                            origin: row.get(12)?,
                            review_status: row.get(13)?,
                            review_note: row.get(14)?,
                            confidence: row.get(15)?,
                            created_at: row.get(16)?,
                            updated_at: row.get(17)?,
                            reviewed_at: row.get(18)?,
                        })
                    },
                )
                .optional()?;
            Ok(row)
        })?;
        let Some(row) = row else {
            return Err(CoreError::Validation(
                "That fact no longer exists in this project.".to_string(),
            ));
        };
        let evidence = self.load_evidence(fact_id)?;
        Ok(EntityFact {
            id: row.id,
            subject_entity_id: row.subject_entity_id,
            predicate: row.predicate,
            object_entity_id: row.object_entity_id,
            object_entity_name: row.object_entity_name,
            object_value: row.object_value,
            value_type: FactValueType::parse(&row.value_type)?,
            frame: FactFrame::parse(&row.frame)?,
            timeline: row.timeline,
            valid_from: row.valid_from,
            valid_to: row.valid_to,
            temporal_note: row.temporal_note,
            origin: FactOrigin::parse(&row.origin)?,
            review_status: FactReviewStatus::parse(&row.review_status)?,
            review_note: row.review_note,
            confidence: row.confidence,
            created_at: row.created_at,
            updated_at: row.updated_at,
            reviewed_at: row.reviewed_at,
            evidence,
        })
    }

    fn load_evidence(&self, fact_id: &str) -> CoreResult<Vec<EntityEvidence>> {
        let project_id = self.manifest.project_id.to_string();
        let rows = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT e.id, e.document_id, d.title, e.revision_id, r.revision_number,
                        e.block_index, e.char_start, e.char_end, e.excerpt, e.excerpt_hash,
                        e.created_at
                 FROM evidence e
                 JOIN fact_evidence fe ON fe.evidence_id = e.id AND fe.fact_id = ?1
                 JOIN documents d ON d.id = e.document_id
                 JOIN revisions r ON r.id = e.revision_id
                 WHERE e.project_id = ?2
                 ORDER BY e.created_at ASC, e.id ASC;",
            )?;
            let rows = statement
                .query_map(params![fact_id, project_id], |row| {
                    Ok(EvidenceRow {
                        id: row.get(0)?,
                        document_id: row.get(1)?,
                        document_title: row.get(2)?,
                        revision_id: row.get(3)?,
                        revision_number: count_u32(row, 4)?,
                        block_index: count_u32(row, 5)?,
                        char_start: row.get(6)?,
                        char_end: row.get(7)?,
                        excerpt: row.get(8)?,
                        excerpt_hash: row.get(9)?,
                        created_at: row.get(10)?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;

        rows.into_iter()
            .map(|row| {
                let (status, stale_reason, is_current_revision) = self.evaluate_anchor(&row);
                Ok(EntityEvidence {
                    id: row.id,
                    document_id: row.document_id,
                    document_title: row.document_title,
                    revision_id: row.revision_id,
                    revision_number: row.revision_number,
                    block_index: row.block_index,
                    block_id: block_label(row.block_index as usize),
                    excerpt: row.excerpt,
                    char_start: row.char_start,
                    char_end: row.char_end,
                    status,
                    stale_reason,
                    is_current_revision,
                    created_at: row.created_at,
                })
            })
            .collect()
    }

    fn evaluate_anchor(&self, evidence: &EvidenceRow) -> (AnchorStatus, Option<String>, bool) {
        let EvidenceRow {
            document_id,
            revision_id,
            block_index,
            char_start,
            char_end,
            excerpt,
            excerpt_hash: expected_hash,
            ..
        } = evidence;
        let project_id = self.manifest.project_id.to_string();
        let (current_revision, storage_path) = match self.database.with_reader(|connection| {
            let current: Option<String> = connection
                .query_row(
                    "SELECT current_revision_id FROM documents
                     WHERE id = ?1 AND project_id = ?2;",
                    params![document_id, project_id],
                    |row| row.get(0),
                )
                .optional()?
                .flatten();
            let storage_path: Option<String> = connection
                .query_row(
                    "SELECT storage_path FROM revisions
                     WHERE id = ?1 AND document_id = ?2 AND project_id = ?3;",
                    params![revision_id, document_id, project_id],
                    |row| row.get(0),
                )
                .optional()?;
            Ok((current, storage_path))
        }) {
            Ok(values) => values,
            Err(_) => {
                return (
                    AnchorStatus::Stale,
                    Some("The source metadata could not be read.".to_string()),
                    false,
                );
            }
        };
        let block_index = *block_index;
        let char_start = *char_start;
        let char_end = *char_end;
        let is_current_revision = current_revision.as_deref() == Some(revision_id.as_str());
        if !is_current_revision {
            return (
                AnchorStatus::Stale,
                Some("The document has a newer revision.".to_string()),
                false,
            );
        }
        let Some(storage_path) = storage_path else {
            return (
                AnchorStatus::Stale,
                Some("The source revision is missing.".to_string()),
                false,
            );
        };
        let envelope = match read_revision(&self.paths, &storage_path, document_id) {
            Ok(envelope) => envelope,
            Err(_) => {
                return (
                    AnchorStatus::Stale,
                    Some("The source revision could not be read.".to_string()),
                    is_current_revision,
                );
            }
        };
        let Some(block) = block_text_at(&envelope.content, block_index as usize) else {
            return (
                AnchorStatus::Stale,
                Some("The anchored block no longer exists.".to_string()),
                is_current_revision,
            );
        };
        let actual = match excerpt_for_range(&block, char_start, char_end) {
            Ok(value) => value,
            Err(_) => {
                return (
                    AnchorStatus::Stale,
                    Some("The anchored range is outside the block.".to_string()),
                    is_current_revision,
                );
            }
        };
        if actual != excerpt.as_str() || excerpt_hash(&actual) != expected_hash.as_str() {
            return (
                AnchorStatus::Stale,
                Some("The source text changed.".to_string()),
                is_current_revision,
            );
        }
        (AnchorStatus::Current, None, is_current_revision)
    }
}

fn read_entity_summary(row: &Row<'_>) -> rusqlite::Result<EntitySummary> {
    Ok(EntitySummary {
        id: row.get(0)?,
        kind: EntityKind::parse(&row.get::<_, String>(1)?).map_err(to_sql_error)?,
        name: row.get(2)?,
        description: row.get(3)?,
        status: row.get(4)?,
        created_at: row.get(5)?,
        updated_at: row.get(6)?,
        alias_count: count_u32(row, 7)?,
        fact_count: count_u32(row, 8)?,
    })
}

fn validate_fact_fields(
    connection: &Connection,
    input: FactFieldInput<'_>,
) -> CoreResult<FactFields> {
    let FactFieldInput {
        project_id,
        subject_entity_id,
        predicate,
        object_entity_id,
        object_value,
        value_type,
        frame,
        timeline,
        valid_from,
        valid_to,
        temporal_note,
        confidence,
    } = input;
    let subject_active: i64 = connection.query_row(
        "SELECT COUNT(*) FROM entities
         WHERE id = ?1 AND project_id = ?2 AND status = 'active';",
        params![subject_entity_id, project_id],
        |row| row.get(0),
    )?;
    if subject_active == 0 {
        return Err(CoreError::Validation(
            "That entity no longer exists in this project.".to_string(),
        ));
    }
    let predicate = validate_predicate(predicate)?;
    let object_value = validate_fact_value(object_value)?;
    let timeline = validate_optional_line(timeline, "The timeline label")?;
    let valid_from = validate_optional_line(valid_from, "The valid-from value")?;
    let valid_to = validate_optional_line(valid_to, "The valid-to value")?;
    let temporal_note = validate_optional_line(temporal_note, "The temporal note")?;
    let confidence = validate_confidence(confidence)?;

    let object_entity_id = match value_type {
        FactValueType::Entity => {
            let Some(object_entity_id) = object_entity_id else {
                return Err(CoreError::Validation(
                    "Choose the entity that is the object of this fact.".to_string(),
                ));
            };
            if object_value.is_some() {
                return Err(CoreError::Validation(
                    "An entity object uses the entity name, not a separate value.".to_string(),
                ));
            }
            let active: i64 = connection.query_row(
                "SELECT COUNT(*) FROM entities
                 WHERE id = ?1 AND project_id = ?2 AND status = 'active';",
                params![object_entity_id, project_id],
                |row| row.get(0),
            )?;
            if active == 0 {
                return Err(CoreError::Validation(
                    "The object entity no longer exists in this project.".to_string(),
                ));
            }
            Some(object_entity_id.to_string())
        }
        _ => {
            if object_entity_id.is_some() {
                return Err(CoreError::Validation(
                    "Choose one object: an entity or a value, not both.".to_string(),
                ));
            }
            let Some(value) = object_value.as_deref() else {
                return Err(CoreError::Validation(
                    "Enter the value for this fact.".to_string(),
                ));
            };
            match value_type {
                FactValueType::Number if value.parse::<f64>().is_err() => {
                    return Err(CoreError::Validation(
                        "Enter a number for this fact.".to_string(),
                    ));
                }
                FactValueType::Boolean if value != "true" && value != "false" => {
                    return Err(CoreError::Validation(
                        "Enter true or false for this fact.".to_string(),
                    ));
                }
                _ => {}
            }
            None
        }
    };

    Ok(FactFields {
        predicate,
        object_entity_id,
        object_value,
        value_type,
        frame,
        timeline,
        valid_from,
        valid_to,
        temporal_note,
        confidence,
    })
}

fn validate_relationship_fields(
    connection: &Connection,
    input: RelationshipFieldInput<'_>,
) -> CoreResult<RelationshipFields> {
    let RelationshipFieldInput {
        project_id,
        source_entity_id,
        target_entity_id,
        relation_kind,
        label,
        inverse_label,
        direction,
        frame,
        timeline,
        valid_from,
        valid_to,
        confidence,
    } = input;
    if source_entity_id == target_entity_id {
        return Err(CoreError::Validation(
            "A relationship must connect two different entities.".to_string(),
        ));
    }
    for entity_id in [source_entity_id, target_entity_id] {
        let active: i64 = connection.query_row(
            "SELECT COUNT(*) FROM entities
             WHERE id = ?1 AND project_id = ?2 AND status = 'active';",
            params![entity_id, project_id],
            |row| row.get(0),
        )?;
        if active == 0 {
            return Err(CoreError::Validation(
                "Choose active entities from this project.".to_string(),
            ));
        }
    }
    let relation_kind = validate_relation_kind(relation_kind)?;
    let label = validate_relationship_label(label)?;
    let inverse_label = validate_optional_relationship_label(inverse_label)?;
    let timeline = validate_optional_line(timeline, "The timeline label")?;
    let valid_from = validate_optional_line(valid_from, "The valid-from value")?;
    let valid_to = validate_optional_line(valid_to, "The valid-to value")?;
    let confidence = validate_confidence(confidence)?;
    Ok(RelationshipFields {
        target_entity_id: target_entity_id.to_string(),
        relation_kind,
        label,
        inverse_label: if direction == RelationshipDirection::Symmetric {
            None
        } else {
            inverse_label
        },
        direction,
        frame,
        timeline,
        valid_from,
        valid_to,
        confidence,
    })
}

fn count_u32(row: &Row<'_>, index: usize) -> rusqlite::Result<u32> {
    let value: i64 = row.get(index)?;
    Ok(u32::try_from(value).unwrap_or(u32::MAX))
}

fn to_sql_error(error: CoreError) -> rusqlite::Error {
    rusqlite::Error::ToSqlConversionFailure(Box::new(error))
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use crate::application::ProjectService;
    use crate::dto::{
        AddEntityAliasInput, CommitRevisionInput, CreateBookInput, CreateDocumentInput,
        CreateEntityInput, CreateFactInput, CreateProjectInput, CreateRelationshipInput,
        LinkRelationshipEvidenceInput, ReviewFactInput, ReviewRelationshipInput, UpdateFactInput,
        UpdateRelationshipInput,
    };

    use super::*;

    fn setup(directory: &Path) -> (ProjectService, String, String) {
        let service =
            ProjectService::new(directory.join("app-data"), "0.1.0-test").expect("service");
        service
            .create_project(CreateProjectInput {
                parent_directory: directory.display().to_string(),
                name: "Narrative Tests".to_string(),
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
                    title: "One".to_string(),
                })
            })
            .expect("document");
        let content = serde_json::json!({
            "type": "doc",
            "content": [
                { "type": "paragraph", "content": [{ "type": "text", "text": "Anna walks into the hall." }] },
                { "type": "paragraph", "content": [{ "type": "text", "text": "The rain has stopped." }] }
            ]
        })
        .to_string();
        let revision = service
            .with_session(|session| {
                session.commit_revision(CommitRevisionInput {
                    document_id: document.id.clone(),
                    content_json: content,
                    base_revision_id: None,
                    reason: "manual".to_string(),
                })
            })
            .expect("revision");
        (service, document.id, revision.id)
    }

    fn entity(service: &ProjectService, name: &str, kind: EntityKind) -> String {
        service
            .with_session(|session| {
                session.create_entity(CreateEntityInput {
                    name: name.to_string(),
                    kind,
                    description: Some("Author-entered canon.".to_string()),
                })
            })
            .expect("entity")
            .id
    }

    fn fact(service: &ProjectService, subject_id: &str, predicate: &str, value: &str) -> String {
        service
            .with_session(|session| {
                session.create_fact(CreateFactInput {
                    subject_entity_id: subject_id.to_string(),
                    predicate: predicate.to_string(),
                    object_entity_id: None,
                    object_value: Some(value.to_string()),
                    value_type: FactValueType::Text,
                    frame: FactFrame::Objective,
                    timeline: None,
                    valid_from: None,
                    valid_to: None,
                    temporal_note: None,
                    confidence: None,
                })
            })
            .expect("fact")
            .id
    }

    #[test]
    fn duplicate_names_and_aliases_stay_separate() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, _, _) = setup(dir.path());
        let first = entity(&service, "Anna", EntityKind::Character);
        let second = entity(&service, "Anna", EntityKind::Character);

        for entity_id in [&first, &second] {
            service
                .with_session(|session| {
                    session.add_entity_alias(AddEntityAliasInput {
                        entity_id: (*entity_id).clone(),
                        name: "The Bear".to_string(),
                    })
                })
                .expect("shared alias");
        }

        let detail = service
            .with_session(|session| session.get_entity(&first))
            .expect("detail");
        let alias = detail
            .aliases
            .iter()
            .find(|alias| alias.name == "The Bear")
            .expect("alias");
        assert_eq!(alias.other_entities.len(), 1);
        assert_eq!(alias.other_entities[0].id, second);

        let all = service
            .with_session(|session| {
                session.list_entities(EntityFilter {
                    query: None,
                    kind: None,
                })
            })
            .expect("list");
        assert_eq!(all.len(), 2);
    }

    #[test]
    fn one_entity_cannot_repeat_a_normalized_alias() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, _, _) = setup(dir.path());
        let id = entity(&service, "Anna", EntityKind::Character);
        service
            .with_session(|session| {
                session.add_entity_alias(AddEntityAliasInput {
                    entity_id: id.clone(),
                    name: "Annie".to_string(),
                })
            })
            .expect("first alias");
        let error = service
            .with_session(|session| {
                session.add_entity_alias(AddEntityAliasInput {
                    entity_id: id,
                    name: "  annie  ".to_string(),
                })
            })
            .expect_err("duplicate alias");
        assert_eq!(error.code(), "validation_error");
    }

    #[test]
    fn contradictory_facts_coexist() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, _, _) = setup(dir.path());
        let id = entity(&service, "Anna", EntityKind::Character);
        fact(&service, &id, "is alive", "true");
        fact(&service, &id, "is alive", "false");
        let detail = service
            .with_session(|session| session.get_entity(&id))
            .expect("detail");
        assert_eq!(detail.facts.len(), 2);
        assert!(
            detail
                .facts
                .iter()
                .all(|fact| fact.review_status == FactReviewStatus::Unreviewed)
        );
    }

    #[test]
    fn editing_a_confirmed_fact_resets_review() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, _, _) = setup(dir.path());
        let id = entity(&service, "Anna", EntityKind::Character);
        let fact_id = fact(&service, &id, "carries", "a knife");
        let confirmed = service
            .with_session(|session| {
                session.review_fact(ReviewFactInput {
                    fact_id: fact_id.clone(),
                    status: FactReviewStatus::Confirmed,
                    note: Some("Canon.".to_string()),
                })
            })
            .expect("confirm");
        assert_eq!(confirmed.review_status, FactReviewStatus::Confirmed);
        assert!(confirmed.reviewed_at.is_some());

        let updated = service
            .with_session(|session| {
                session.update_fact(UpdateFactInput {
                    fact_id,
                    predicate: "carries a blade".to_string(),
                    object_entity_id: None,
                    object_value: Some("a knife".to_string()),
                    value_type: FactValueType::Text,
                    frame: FactFrame::Objective,
                    timeline: None,
                    valid_from: None,
                    valid_to: None,
                    temporal_note: None,
                    confidence: None,
                })
            })
            .expect("update");
        assert_eq!(updated.review_status, FactReviewStatus::Unreviewed);
        assert_eq!(updated.review_note, "");
        assert!(updated.reviewed_at.is_none());
    }

    #[test]
    fn a_superseded_fact_is_terminal() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, _, _) = setup(dir.path());
        let id = entity(&service, "Anna", EntityKind::Character);
        let fact_id = fact(&service, &id, "carries", "a knife");
        service
            .with_session(|session| {
                session.review_fact(ReviewFactInput {
                    fact_id: fact_id.clone(),
                    status: FactReviewStatus::Superseded,
                    note: Some("Replaced by a later claim.".to_string()),
                })
            })
            .expect("supersede");
        let error = service
            .with_session(|session| {
                session.review_fact(ReviewFactInput {
                    fact_id: fact_id.clone(),
                    status: FactReviewStatus::Confirmed,
                    note: None,
                })
            })
            .expect_err("superseded is terminal");
        assert_eq!(error.code(), "validation_error");

        let edit_error = service
            .with_session(|session| {
                session.update_fact(UpdateFactInput {
                    fact_id,
                    predicate: "carries a blade".to_string(),
                    object_entity_id: None,
                    object_value: Some("a knife".to_string()),
                    value_type: FactValueType::Text,
                    frame: FactFrame::Objective,
                    timeline: None,
                    valid_from: None,
                    valid_to: None,
                    temporal_note: None,
                    confidence: None,
                })
            })
            .expect_err("a superseded fact cannot be edited");
        assert_eq!(edit_error.code(), "validation_error");
    }

    #[test]
    fn evidence_is_current_and_becomes_stale_after_a_new_revision() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, document_id, revision_id) = setup(dir.path());
        let id = entity(&service, "Anna", EntityKind::Character);
        let fact_id = fact(&service, &id, "walks into", "the hall");

        let blocks = service
            .with_session(|session| session.committed_blocks(&document_id, Some(&revision_id)))
            .expect("blocks");
        assert_eq!(blocks.blocks[0].block_id, "block-0");
        assert_eq!(blocks.blocks[0].text, "Anna walks into the hall.");

        let linked = service
            .with_session(|session| {
                session.link_evidence(LinkEvidenceInput {
                    fact_id: fact_id.clone(),
                    document_id: document_id.clone(),
                    revision_id: revision_id.clone(),
                    block_index: 0,
                    char_start: None,
                    char_end: None,
                })
            })
            .expect("link evidence");
        assert_eq!(linked.evidence[0].status, AnchorStatus::Current);
        assert!(linked.evidence[0].is_current_revision);

        let content = serde_json::json!({
            "type": "doc",
            "content": [
                { "type": "paragraph", "content": [{ "type": "text", "text": "Anna runs into the hall." }] }
            ]
        })
        .to_string();
        service
            .with_session(|session| {
                session.commit_revision(CommitRevisionInput {
                    document_id: document_id.clone(),
                    content_json: content,
                    base_revision_id: Some(revision_id),
                    reason: "manual".to_string(),
                })
            })
            .expect("second revision");

        let detail = service
            .with_session(|session| session.get_entity(&id))
            .expect("detail");
        let evidence = &detail.facts[0].evidence[0];
        assert_eq!(evidence.status, AnchorStatus::Stale);
        assert_eq!(
            evidence.stale_reason.as_deref(),
            Some("The document has a newer revision.")
        );
        assert!(!evidence.is_current_revision);
    }

    #[test]
    fn archived_entities_leave_the_list_but_keep_their_history() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, _, _) = setup(dir.path());
        let id = entity(&service, "Anna", EntityKind::Character);
        fact(&service, &id, "carries", "a knife");

        service
            .with_session(|session| session.archive_entity(&id))
            .expect("archive");
        let list = service
            .with_session(|session| {
                session.list_entities(EntityFilter {
                    query: None,
                    kind: None,
                })
            })
            .expect("list");
        assert!(list.is_empty());
        let detail = service
            .with_session(|session| session.get_entity(&id))
            .expect("detail");
        assert_eq!(detail.facts.len(), 1);
        assert_eq!(detail.entity.status, "archived");
    }

    fn relationship(
        service: &ProjectService,
        source_id: &str,
        target_id: &str,
        label: &str,
    ) -> String {
        service
            .with_session(|session| {
                session.create_relationship(CreateRelationshipInput {
                    source_entity_id: source_id.to_string(),
                    target_entity_id: target_id.to_string(),
                    relation_kind: "ally".to_string(),
                    label: label.to_string(),
                    inverse_label: Some("allied with".to_string()),
                    direction: RelationshipDirection::Directed,
                    frame: FactFrame::Objective,
                    timeline: None,
                    valid_from: None,
                    valid_to: None,
                    confidence: None,
                })
            })
            .expect("relationship")
            .id
    }

    #[test]
    fn relationships_group_by_direction_and_keep_same_name_targets() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, _, _) = setup(dir.path());
        let anna = entity(&service, "Anna", EntityKind::Character);
        let other_anna = entity(&service, "Anna", EntityKind::Character);
        let relationship_id = relationship(&service, &anna, &other_anna, "trusts");

        let outgoing = service
            .with_session(|session| session.list_entity_relationships(&anna))
            .expect("outgoing");
        assert_eq!(outgoing.outgoing.len(), 1);
        assert_eq!(outgoing.outgoing[0].id, relationship_id);
        assert_eq!(outgoing.outgoing[0].target.id, other_anna);
        assert!(outgoing.incoming.is_empty());

        let incoming = service
            .with_session(|session| session.list_entity_relationships(&other_anna))
            .expect("incoming");
        assert_eq!(incoming.incoming.len(), 1);
        assert_eq!(incoming.incoming[0].source.id, anna);
    }

    #[test]
    fn editing_a_confirmed_relationship_resets_review() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, _, _) = setup(dir.path());
        let anna = entity(&service, "Anna", EntityKind::Character);
        let place = entity(&service, "Hall", EntityKind::Location);
        let relationship_id = relationship(&service, &anna, &place, "knows");
        service
            .with_session(|session| {
                session.review_relationship(ReviewRelationshipInput {
                    relationship_id: relationship_id.clone(),
                    status: RelationshipReviewStatus::Confirmed,
                    note: Some("Canon.".to_string()),
                })
            })
            .expect("confirm");
        let updated = service
            .with_session(|session| {
                session.update_relationship(UpdateRelationshipInput {
                    relationship_id,
                    target_entity_id: place,
                    relation_kind: "visits".to_string(),
                    label: "visits".to_string(),
                    inverse_label: None,
                    direction: RelationshipDirection::Directed,
                    frame: FactFrame::Objective,
                    timeline: None,
                    valid_from: None,
                    valid_to: None,
                    confidence: None,
                })
            })
            .expect("update");
        assert_eq!(updated.review_status, RelationshipReviewStatus::Unreviewed);
        assert!(updated.reviewed_at.is_none());
    }

    #[test]
    fn a_superseded_relationship_is_terminal() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, _, _) = setup(dir.path());
        let anna = entity(&service, "Anna", EntityKind::Character);
        let place = entity(&service, "Hall", EntityKind::Location);
        let relationship_id = relationship(&service, &anna, &place, "knows");
        service
            .with_session(|session| {
                session.review_relationship(ReviewRelationshipInput {
                    relationship_id: relationship_id.clone(),
                    status: RelationshipReviewStatus::Superseded,
                    note: None,
                })
            })
            .expect("supersede");

        let review_error = service
            .with_session(|session| {
                session.review_relationship(ReviewRelationshipInput {
                    relationship_id: relationship_id.clone(),
                    status: RelationshipReviewStatus::Confirmed,
                    note: None,
                })
            })
            .expect_err("terminal review");
        assert_eq!(review_error.code(), "validation_error");

        let edit_error = service
            .with_session(|session| {
                session.update_relationship(UpdateRelationshipInput {
                    relationship_id,
                    target_entity_id: place,
                    relation_kind: "visits".to_string(),
                    label: "visits".to_string(),
                    inverse_label: None,
                    direction: RelationshipDirection::Directed,
                    frame: FactFrame::Objective,
                    timeline: None,
                    valid_from: None,
                    valid_to: None,
                    confidence: None,
                })
            })
            .expect_err("terminal edit");
        assert_eq!(edit_error.code(), "validation_error");
    }

    #[test]
    fn relationship_evidence_is_stale_after_a_new_revision() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, document_id, revision_id) = setup(dir.path());
        let anna = entity(&service, "Anna", EntityKind::Character);
        let place = entity(&service, "Hall", EntityKind::Location);
        let relationship_id = relationship(&service, &anna, &place, "walks into");
        let linked = service
            .with_session(|session| {
                session.link_relationship_evidence(LinkRelationshipEvidenceInput {
                    relationship_id: relationship_id.clone(),
                    document_id: document_id.clone(),
                    revision_id: revision_id.clone(),
                    block_index: 0,
                    char_start: None,
                    char_end: None,
                })
            })
            .expect("link evidence");
        assert_eq!(linked.evidence[0].status, AnchorStatus::Current);

        let content = serde_json::json!({
            "type": "doc",
            "content": [
                { "type": "paragraph", "content": [{ "type": "text", "text": "Anna runs into the hall." }] }
            ]
        })
        .to_string();
        service
            .with_session(|session| {
                session.commit_revision(CommitRevisionInput {
                    document_id,
                    content_json: content,
                    base_revision_id: Some(revision_id),
                    reason: "manual".to_string(),
                })
            })
            .expect("second revision");

        let listed = service
            .with_session(|session| session.list_entity_relationships(&anna))
            .expect("list");
        assert_eq!(listed.outgoing[0].evidence[0].status, AnchorStatus::Stale);
        assert!(!listed.outgoing[0].evidence[0].is_current_revision);
    }

    #[test]
    fn self_relationships_are_rejected_and_archive_keeps_history() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, _, _) = setup(dir.path());
        let anna = entity(&service, "Anna", EntityKind::Character);
        let place = entity(&service, "Hall", EntityKind::Location);
        let error = service
            .with_session(|session| {
                session.create_relationship(CreateRelationshipInput {
                    source_entity_id: anna.clone(),
                    target_entity_id: anna.clone(),
                    relation_kind: "self".to_string(),
                    label: "self".to_string(),
                    inverse_label: None,
                    direction: RelationshipDirection::Symmetric,
                    frame: FactFrame::Objective,
                    timeline: None,
                    valid_from: None,
                    valid_to: None,
                    confidence: None,
                })
            })
            .expect_err("self link");
        assert_eq!(error.code(), "validation_error");

        let relationship_id = relationship(&service, &anna, &place, "knows");
        service
            .with_session(|session| session.archive_relationship(&relationship_id))
            .expect("archive");
        let listed = service
            .with_session(|session| session.list_entity_relationships(&anna))
            .expect("list");
        assert!(listed.outgoing.is_empty());
        assert!(listed.incoming.is_empty());
        assert!(listed.symmetric.is_empty());
    }

    #[test]
    fn narrative_records_are_scoped_to_one_project() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, _, _) = setup(dir.path());
        let id = entity(&service, "Anna", EntityKind::Character);
        service.close_project().expect("close");
        service
            .create_project(CreateProjectInput {
                parent_directory: dir.path().display().to_string(),
                name: "Other Project".to_string(),
            })
            .expect("create other project");
        let error = service
            .with_session(|session| session.get_entity(&id))
            .expect_err("cross-project read");
        assert_eq!(error.code(), "validation_error");
    }

    #[test]
    fn evidence_rejects_a_revision_from_another_document() {
        let dir = tempfile::tempdir().expect("temp dir");
        let (service, document_id, revision_id) = setup(dir.path());
        let id = entity(&service, "Anna", EntityKind::Character);
        let fact_id = fact(&service, &id, "carries", "a knife");
        let other = service
            .with_session(|session| {
                session.create_document(CreateDocumentInput {
                    book_id: session.workspace().expect("workspace").books[0].id.clone(),
                    parent_id: None,
                    kind: "chapter".to_string(),
                    title: "Two".to_string(),
                })
            })
            .expect("other document");
        let error = service
            .with_session(|session| {
                session.link_evidence(LinkEvidenceInput {
                    fact_id,
                    document_id: other.id,
                    revision_id,
                    block_index: 0,
                    char_start: None,
                    char_end: None,
                })
            })
            .expect_err("wrong document");
        assert_eq!(error.code(), "validation_error");
        assert!(!document_id.is_empty());
    }
}

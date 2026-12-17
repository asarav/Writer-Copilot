//! Local visual asset library, provenance, lifecycle, and publication rights.

use std::collections::HashSet;
use std::fs;
use std::path::{Component, Path, PathBuf};

use base64::Engine as _;
use rusqlite::{OptionalExtension, Row, Transaction, params};

use crate::application::project_service::ProjectSession;
use crate::domain::error::{CoreError, CoreResult};
use crate::domain::ids::VisualAssetId;
use crate::domain::narrative::EntityKind;
use crate::domain::project::now_rfc3339;
use crate::domain::visual_assets::{
    MAX_VISUAL_ALT_TEXT_CHARS, MAX_VISUAL_ATTRIBUTION_CHARS, MAX_VISUAL_BYTES,
    MAX_VISUAL_CREATOR_CHARS, MAX_VISUAL_LICENSE_CHARS, MAX_VISUAL_RESTRICTIONS_CHARS,
    MAX_VISUAL_TITLE_CHARS, VisualAssetLifecycleStatus, VisualAssetOrigin,
    VisualAssetPublicationStatus, VisualAssetType, validate_image_bytes,
    validate_optional_visual_text, validate_original_file_name, validate_publication_note,
    validate_visual_description, validate_visual_source_url, validate_visual_text,
};
use crate::dto::{
    ImportVisualAssetInput, ReviewVisualAssetPublicationInput, SetVisualAssetLifecycleInput,
    UpdateVisualAssetInput, VisualAsset, VisualAssetContent, VisualAssetEntityLink,
};
use crate::infrastructure::filesystem::{atomic_write, sha256_hex};

struct VisualAssetRow {
    id: String,
    title: String,
    asset_type: String,
    origin: String,
    lifecycle_status: String,
    publication_status: String,
    publication_note: String,
    publication_reviewed_at: Option<String>,
    description: String,
    alt_text: Option<String>,
    file_path: String,
    original_file_name: String,
    content_hash: String,
    mime_type: String,
    byte_size: i64,
    source_url: Option<String>,
    creator: Option<String>,
    attribution: Option<String>,
    license: Option<String>,
    restrictions: Option<String>,
    provider: Option<String>,
    model: Option<String>,
    prompt: Option<String>,
    generation_settings: Option<String>,
    created_at: String,
    updated_at: String,
}

struct VisualAssetFields {
    title: String,
    asset_type: VisualAssetType,
    description: String,
    alt_text: Option<String>,
    source_url: Option<String>,
    creator: Option<String>,
    attribution: Option<String>,
    license: Option<String>,
    restrictions: Option<String>,
}

const VISUAL_ASSET_SELECT: &str = "SELECT va.id, va.title, va.asset_type, va.origin,
            va.lifecycle_status, va.publication_status, va.publication_note,
            va.publication_reviewed_at, va.description, va.alt_text, va.file_path,
            va.original_file_name, va.content_hash, va.mime_type, va.byte_size, va.source_url,
            va.creator, va.attribution, va.license, va.restrictions, va.provider, va.model,
            va.prompt, va.generation_settings, va.created_at, va.updated_at
     FROM visual_assets va";

const VISUAL_ASSET_ORDER: &str =
    "ORDER BY va.title COLLATE NOCASE ASC, va.created_at ASC, va.id ASC";

fn read_visual_asset_row(row: &Row<'_>) -> rusqlite::Result<VisualAssetRow> {
    Ok(VisualAssetRow {
        id: row.get(0)?,
        title: row.get(1)?,
        asset_type: row.get(2)?,
        origin: row.get(3)?,
        lifecycle_status: row.get(4)?,
        publication_status: row.get(5)?,
        publication_note: row.get(6)?,
        publication_reviewed_at: row.get(7)?,
        description: row.get(8)?,
        alt_text: row.get(9)?,
        file_path: row.get(10)?,
        original_file_name: row.get(11)?,
        content_hash: row.get(12)?,
        mime_type: row.get(13)?,
        byte_size: row.get(14)?,
        source_url: row.get(15)?,
        creator: row.get(16)?,
        attribution: row.get(17)?,
        license: row.get(18)?,
        restrictions: row.get(19)?,
        provider: row.get(20)?,
        model: row.get(21)?,
        prompt: row.get(22)?,
        generation_settings: row.get(23)?,
        created_at: row.get(24)?,
        updated_at: row.get(25)?,
    })
}

struct VisualAssetFieldInput<'a> {
    title: &'a str,
    asset_type: VisualAssetType,
    description: &'a str,
    alt_text: Option<&'a str>,
    source_url: Option<&'a str>,
    creator: Option<&'a str>,
    attribution: Option<&'a str>,
    license: Option<&'a str>,
    restrictions: Option<&'a str>,
}

fn validate_visual_fields(input: VisualAssetFieldInput<'_>) -> CoreResult<VisualAssetFields> {
    Ok(VisualAssetFields {
        title: validate_visual_text(input.title, "visual title", MAX_VISUAL_TITLE_CHARS)?,
        asset_type: input.asset_type,
        description: validate_visual_description(input.description)?,
        alt_text: validate_optional_visual_text(
            input.alt_text,
            "alt text",
            MAX_VISUAL_ALT_TEXT_CHARS,
        )?,
        source_url: validate_visual_source_url(input.source_url)?,
        creator: validate_optional_visual_text(input.creator, "creator", MAX_VISUAL_CREATOR_CHARS)?,
        attribution: validate_optional_visual_text(
            input.attribution,
            "attribution",
            MAX_VISUAL_ATTRIBUTION_CHARS,
        )?,
        license: validate_optional_visual_text(input.license, "license", MAX_VISUAL_LICENSE_CHARS)?,
        restrictions: validate_optional_visual_text(
            input.restrictions,
            "restrictions",
            MAX_VISUAL_RESTRICTIONS_CHARS,
        )?,
    })
}

struct ProvenanceSnapshot {
    lifecycle_status: String,
    source_url: Option<String>,
    creator: Option<String>,
    attribution: Option<String>,
    license: Option<String>,
    restrictions: Option<String>,
}

fn validate_entity_ids(raw: &[String]) -> CoreResult<Vec<String>> {
    let mut seen = HashSet::new();
    let mut ids = Vec::with_capacity(raw.len());
    for value in raw {
        let id = value.trim();
        if id.is_empty() {
            return Err(CoreError::Validation(
                "Choose an entity before linking it.".to_string(),
            ));
        }
        if !seen.insert(id.to_string()) {
            return Err(CoreError::Validation(
                "Each entity can be linked only once.".to_string(),
            ));
        }
        ids.push(id.to_string());
    }
    Ok(ids)
}

fn require_active_entities(
    transaction: &Transaction<'_>,
    project_id: &str,
    entity_ids: &[String],
) -> CoreResult<()> {
    for entity_id in entity_ids {
        let exists: Option<i64> = transaction
            .query_row(
                "SELECT 1 FROM entities
                 WHERE id = ?1 AND project_id = ?2 AND status = 'active';",
                params![entity_id, project_id],
                |row| row.get(0),
            )
            .optional()?;
        if exists.is_none() {
            return Err(CoreError::Validation(
                "Choose an active story entity.".to_string(),
            ));
        }
    }
    Ok(())
}

fn insert_entity_links(
    transaction: &Transaction<'_>,
    project_id: &str,
    asset_id: &str,
    entity_ids: &[String],
    now: &str,
) -> CoreResult<()> {
    for entity_id in entity_ids {
        transaction.execute(
            "INSERT INTO visual_asset_entities (project_id, asset_id, entity_id, created_at)
             VALUES (?1, ?2, ?3, ?4);",
            params![project_id, asset_id, entity_id, now],
        )?;
    }
    Ok(())
}

fn asset_relative_path_is_safe(relative: &str) -> bool {
    let path = Path::new(relative);
    !path.is_absolute()
        && path
            .components()
            .all(|component| matches!(component, Component::Normal(_)))
        && path
            .components()
            .next()
            .is_some_and(|component| component.as_os_str() == "assets")
        && path
            .components()
            .nth(1)
            .is_some_and(|component| component.as_os_str() == "images")
}

fn safe_asset_path(root: &Path, relative: &str) -> CoreResult<PathBuf> {
    if !asset_relative_path_is_safe(relative) {
        return Err(CoreError::Validation(
            "The stored visual asset path is not valid.".to_string(),
        ));
    }
    Ok(root.join(relative))
}

fn ensure_mutable_asset(
    lifecycle_status: Option<String>,
) -> CoreResult<VisualAssetLifecycleStatus> {
    let Some(value) = lifecycle_status else {
        return Err(CoreError::Validation(
            "That visual asset no longer exists in this project.".to_string(),
        ));
    };
    let status = VisualAssetLifecycleStatus::parse(&value)?;
    if status.is_superseded() {
        return Err(CoreError::Validation(
            "A superseded visual asset cannot be changed.".to_string(),
        ));
    }
    Ok(status)
}

impl ProjectSession {
    pub fn list_visual_assets(&self) -> CoreResult<Vec<VisualAsset>> {
        let project_id = self.manifest.project_id.to_string();
        let rows = self.database.with_reader(|connection| {
            let sql =
                format!("{VISUAL_ASSET_SELECT} WHERE va.project_id = ?1 {VISUAL_ASSET_ORDER};");
            let mut statement = connection.prepare(&sql)?;
            let rows = statement
                .query_map(params![project_id], read_visual_asset_row)?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        rows.into_iter()
            .map(|row| self.build_visual_asset(row))
            .collect()
    }

    pub fn import_visual_asset(&self, input: ImportVisualAssetInput) -> CoreResult<VisualAsset> {
        let fields = validate_visual_fields(VisualAssetFieldInput {
            title: &input.title,
            asset_type: input.asset_type,
            description: &input.description,
            alt_text: input.alt_text.as_deref(),
            source_url: input.source_url.as_deref(),
            creator: input.creator.as_deref(),
            attribution: input.attribution.as_deref(),
            license: input.license.as_deref(),
            restrictions: input.restrictions.as_deref(),
        })?;
        let entity_ids = validate_entity_ids(&input.entity_ids)?;
        let source_text = input.path.trim();
        if source_text.is_empty() {
            return Err(CoreError::Validation(
                "Choose an image file before importing.".to_string(),
            ));
        }
        let source_path = Path::new(source_text);
        let metadata = fs::metadata(source_path).map_err(|_| {
            CoreError::Validation("Could not read the chosen image file.".to_string())
        })?;
        if !metadata.is_file() {
            return Err(CoreError::Validation(
                "Choose an image file before importing.".to_string(),
            ));
        }
        if metadata.len() > MAX_VISUAL_BYTES as u64 {
            return Err(CoreError::Validation(
                "Choose an image file of 12 MiB or less.".to_string(),
            ));
        }
        let bytes = fs::read(source_path).map_err(|_| {
            CoreError::Validation("Could not read the chosen image file.".to_string())
        })?;
        let format = validate_image_bytes(&bytes)?;
        let original_file_name = validate_original_file_name(
            &source_path
                .file_name()
                .map(|value| value.to_string_lossy().to_string())
                .unwrap_or_else(|| "image".to_string()),
        )?;
        let project_id = self.manifest.project_id.to_string();
        let asset_id = VisualAssetId::new().to_string();
        let relative_path = format!("assets/images/{asset_id}/{asset_id}.{}", format.extension);
        let destination = self.paths.root.join(&relative_path);
        let asset_directory = self.paths.assets.join("images").join(&asset_id);
        let content_hash = sha256_hex(&bytes);
        let byte_size = u32::try_from(bytes.len()).map_err(|_| {
            CoreError::Validation("Choose an image file of 12 MiB or less.".to_string())
        })?;
        let now = now_rfc3339();

        if let Err(error) = atomic_write(&destination, &bytes) {
            let _ = fs::remove_dir_all(&asset_directory);
            return Err(error);
        }

        let insert_result = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            require_active_entities(&transaction, &project_id, &entity_ids)?;
            transaction.execute(
                "INSERT INTO visual_assets
                    (id, project_id, title, asset_type, origin, lifecycle_status,
                     publication_status, publication_note, publication_reviewed_at,
                     description, alt_text, file_path, original_file_name, content_hash,
                     mime_type, byte_size, source_url, creator, attribution, license,
                     restrictions, provider, model, prompt, generation_settings,
                     created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, 'reference', 'unreviewed', '', NULL, ?6, ?7,
                         ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, NULL, NULL, NULL,
                         NULL, ?18, ?18);",
                params![
                    asset_id,
                    project_id,
                    fields.title.as_str(),
                    fields.asset_type.as_str(),
                    VisualAssetOrigin::Imported.as_str(),
                    fields.description.as_str(),
                    fields.alt_text.as_deref(),
                    relative_path,
                    original_file_name,
                    content_hash,
                    format.mime_type,
                    byte_size,
                    fields.source_url.as_deref(),
                    fields.creator.as_deref(),
                    fields.attribution.as_deref(),
                    fields.license.as_deref(),
                    fields.restrictions.as_deref(),
                    now
                ],
            )?;
            insert_entity_links(&transaction, &project_id, &asset_id, &entity_ids, &now)?;
            transaction.commit()?;
            Ok(())
        });

        if let Err(error) = insert_result {
            let _ = fs::remove_dir_all(&asset_directory);
            return Err(error);
        }

        let _ = self.record_audit(
            "visual_asset.imported",
            Some("visual_asset"),
            Some(&asset_id),
            serde_json::json!({
                "assetType": fields.asset_type.as_str(),
                "mimeType": format.mime_type,
                "byteSize": byte_size,
                "entityCount": entity_ids.len()
            }),
        );
        self.load_visual_asset(&asset_id)
    }

    pub fn update_visual_asset(&self, input: UpdateVisualAssetInput) -> CoreResult<VisualAsset> {
        let fields = validate_visual_fields(VisualAssetFieldInput {
            title: &input.title,
            asset_type: input.asset_type,
            description: &input.description,
            alt_text: input.alt_text.as_deref(),
            source_url: input.source_url.as_deref(),
            creator: input.creator.as_deref(),
            attribution: input.attribution.as_deref(),
            license: input.license.as_deref(),
            restrictions: input.restrictions.as_deref(),
        })?;
        let entity_ids = validate_entity_ids(&input.entity_ids)?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let publication_reset = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let existing = transaction
                .query_row(
                    "SELECT lifecycle_status, source_url, creator, attribution, license,
                            restrictions
                     FROM visual_assets
                     WHERE id = ?1 AND project_id = ?2;",
                    params![input.asset_id, project_id],
                    |row| {
                        Ok(ProvenanceSnapshot {
                            lifecycle_status: row.get(0)?,
                            source_url: row.get(1)?,
                            creator: row.get(2)?,
                            attribution: row.get(3)?,
                            license: row.get(4)?,
                            restrictions: row.get(5)?,
                        })
                    },
                )
                .optional()?;
            let Some(existing) = existing else {
                return Err(CoreError::Validation(
                    "That visual asset no longer exists in this project.".to_string(),
                ));
            };
                        let current_lifecycle = ensure_mutable_asset(Some(existing.lifecycle_status))?;
            require_active_entities(&transaction, &project_id, &entity_ids)?;
            let provenance_changed = existing.source_url.as_deref()
                != fields.source_url.as_deref()
                || existing.creator.as_deref() != fields.creator.as_deref()
                || existing.attribution.as_deref() != fields.attribution.as_deref()
                || existing.license.as_deref() != fields.license.as_deref()
                || existing.restrictions.as_deref() != fields.restrictions.as_deref();
            if provenance_changed
                && current_lifecycle == VisualAssetLifecycleStatus::Published
            {
                return Err(CoreError::Validation(
                    "Change the lifecycle status before editing provenance on a published visual asset."
                        .to_string(),
                ));
            }
            if provenance_changed {
                transaction.execute(
                    "UPDATE visual_assets
                     SET title = ?1, asset_type = ?2, description = ?3, alt_text = ?4,
                         source_url = ?5, creator = ?6, attribution = ?7, license = ?8,
                         restrictions = ?9, publication_status = 'unreviewed',
                         publication_note = '', publication_reviewed_at = NULL,
                         updated_at = ?10
                     WHERE id = ?11 AND project_id = ?12;",
                    params![
                        fields.title.as_str(),
                        fields.asset_type.as_str(),
                        fields.description.as_str(),
                        fields.alt_text.as_deref(),
                        fields.source_url.as_deref(),
                        fields.creator.as_deref(),
                        fields.attribution.as_deref(),
                        fields.license.as_deref(),
                        fields.restrictions.as_deref(),
                        now,
                        input.asset_id,
                        project_id
                    ],
                )?;
            } else {
                transaction.execute(
                    "UPDATE visual_assets
                     SET title = ?1, asset_type = ?2, description = ?3, alt_text = ?4,
                         source_url = ?5, creator = ?6, attribution = ?7, license = ?8,
                         restrictions = ?9, updated_at = ?10
                     WHERE id = ?11 AND project_id = ?12;",
                    params![
                        fields.title.as_str(),
                        fields.asset_type.as_str(),
                        fields.description.as_str(),
                        fields.alt_text.as_deref(),
                        fields.source_url.as_deref(),
                        fields.creator.as_deref(),
                        fields.attribution.as_deref(),
                        fields.license.as_deref(),
                        fields.restrictions.as_deref(),
                        now,
                        input.asset_id,
                        project_id
                    ],
                )?;
            }
            transaction.execute(
                "DELETE FROM visual_asset_entities
                 WHERE asset_id = ?1 AND project_id = ?2;",
                params![input.asset_id, project_id],
            )?;
            insert_entity_links(
                &transaction,
                &project_id,
                &input.asset_id,
                &entity_ids,
                &now,
            )?;
            transaction.commit()?;
            Ok(provenance_changed)
        })?;
        let _ = self.record_audit(
            "visual_asset.updated",
            Some("visual_asset"),
            Some(&input.asset_id),
            serde_json::json!({
                "assetType": fields.asset_type.as_str(),
                "entityCount": entity_ids.len(),
                "publicationReset": publication_reset
            }),
        );
        self.load_visual_asset(&input.asset_id)
    }

    pub fn set_visual_asset_lifecycle(
        &self,
        input: SetVisualAssetLifecycleInput,
    ) -> CoreResult<VisualAsset> {
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let previous = self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let existing: Option<(String, String)> = transaction
                .query_row(
                    "SELECT lifecycle_status, publication_status
                     FROM visual_assets
                     WHERE id = ?1 AND project_id = ?2;",
                    params![input.asset_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?;
            let Some((lifecycle_status, publication)) = existing else {
                return Err(CoreError::Validation(
                    "That visual asset no longer exists in this project.".to_string(),
                ));
            };
            let current = ensure_mutable_asset(Some(lifecycle_status))?;
            let publication_status = VisualAssetPublicationStatus::parse(&publication)?;
            if current == input.status {
                return Err(CoreError::Validation(
                    "That visual asset already has this status.".to_string(),
                ));
            }
            match input.status {
                VisualAssetLifecycleStatus::Superseded => {
                    if !current.is_approved() {
                        return Err(CoreError::Validation(
                            "Only an approved visual asset can be superseded.".to_string(),
                        ));
                    }
                }
                VisualAssetLifecycleStatus::ProductionReady => {
                    if !matches!(
                        current,
                        VisualAssetLifecycleStatus::Approved
                            | VisualAssetLifecycleStatus::ProductionReady
                            | VisualAssetLifecycleStatus::Published
                    ) {
                        return Err(CoreError::Validation(
                            "Approve the visual asset before marking it production ready."
                                .to_string(),
                        ));
                    }
                }
                VisualAssetLifecycleStatus::Published => {
                    if !matches!(
                        current,
                        VisualAssetLifecycleStatus::Approved
                            | VisualAssetLifecycleStatus::ProductionReady
                    ) {
                        return Err(CoreError::Validation(
                            "Approve the visual asset before publishing it.".to_string(),
                        ));
                    }
                    if publication_status != VisualAssetPublicationStatus::Approved {
                        return Err(CoreError::Validation(
                            "Approve publication rights before marking this visual asset published."
                                .to_string(),
                        ));
                    }
                }
                _ => {}
            }
            transaction.execute(
                "UPDATE visual_assets
                 SET lifecycle_status = ?1, updated_at = ?2
                 WHERE id = ?3 AND project_id = ?4;",
                params![input.status.as_str(), now, input.asset_id, project_id],
            )?;
            transaction.commit()?;
            Ok(current)
        })?;
        let _ = self.record_audit(
            "visual_asset.lifecycle_changed",
            Some("visual_asset"),
            Some(&input.asset_id),
            serde_json::json!({
                "from": previous.as_str(),
                "to": input.status.as_str()
            }),
        );
        self.load_visual_asset(&input.asset_id)
    }

    pub fn review_visual_asset_publication(
        &self,
        input: ReviewVisualAssetPublicationInput,
    ) -> CoreResult<VisualAsset> {
        let note = validate_publication_note(input.note.as_deref())?;
        let project_id = self.manifest.project_id.to_string();
        let now = now_rfc3339();
        let reviewed_at =
            (input.status != VisualAssetPublicationStatus::Unreviewed).then_some(now.as_str());
        self.database.with_writer(|connection| {
            let transaction = connection.transaction()?;
            let existing: Option<String> = transaction
                .query_row(
                    "SELECT lifecycle_status FROM visual_assets
                     WHERE id = ?1 AND project_id = ?2;",
                    params![input.asset_id, project_id],
                    |row| row.get(0),
                )
                .optional()?;
            let current = ensure_mutable_asset(existing)?;
            if current == VisualAssetLifecycleStatus::Published
                && input.status != VisualAssetPublicationStatus::Approved
            {
                return Err(CoreError::Validation(
                    "Change the lifecycle status before removing publication clearance from a published asset."
                        .to_string(),
                ));
            }
            transaction.execute(
                "UPDATE visual_assets
                 SET publication_status = ?1, publication_note = ?2,
                     publication_reviewed_at = ?3, updated_at = ?4
                 WHERE id = ?5 AND project_id = ?6;",
                params![
                    input.status.as_str(),
                    note,
                    reviewed_at,
                    now,
                    input.asset_id,
                    project_id
                ],
            )?;
            transaction.commit()?;
            Ok(())
        })?;
        let _ = self.record_audit(
            "visual_asset.publication_reviewed",
            Some("visual_asset"),
            Some(&input.asset_id),
            serde_json::json!({ "status": input.status.as_str() }),
        );
        self.load_visual_asset(&input.asset_id)
    }

    pub fn get_visual_asset_content(&self, asset_id: &str) -> CoreResult<VisualAssetContent> {
        let project_id = self.manifest.project_id.to_string();
        let row: Option<(String, String)> = self.database.with_reader(|connection| {
            let row = connection
                .query_row(
                    "SELECT file_path, mime_type FROM visual_assets
                     WHERE id = ?1 AND project_id = ?2;",
                    params![asset_id, project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?;
            Ok(row)
        })?;
        let Some((file_path, mime_type)) = row else {
            return Err(CoreError::Validation(
                "That visual asset no longer exists in this project.".to_string(),
            ));
        };
        let path = safe_asset_path(&self.paths.root, &file_path)?;
        let bytes = fs::read(&path).map_err(|_| {
            CoreError::Validation(
                "The image file for this visual asset is missing from the project.".to_string(),
            )
        })?;
        if bytes.is_empty() {
            return Err(CoreError::Validation(
                "The image file for this visual asset is empty.".to_string(),
            ));
        }
        Ok(VisualAssetContent {
            mime_type,
            data_base64: base64::engine::general_purpose::STANDARD.encode(bytes),
        })
    }

    fn load_visual_asset(&self, asset_id: &str) -> CoreResult<VisualAsset> {
        let project_id = self.manifest.project_id.to_string();
        let row = self.database.with_reader(|connection| {
            let sql = format!("{VISUAL_ASSET_SELECT} WHERE va.project_id = ?1 AND va.id = ?2;");
            let row = connection
                .query_row(&sql, params![project_id, asset_id], read_visual_asset_row)
                .optional()?;
            Ok(row)
        })?;
        let Some(row) = row else {
            return Err(CoreError::Validation(
                "That visual asset no longer exists in this project.".to_string(),
            ));
        };
        self.build_visual_asset(row)
    }

    fn build_visual_asset(&self, row: VisualAssetRow) -> CoreResult<VisualAsset> {
        let project_id = self.manifest.project_id.to_string();
        let linked_entities = self.database.with_reader(|connection| {
            let mut statement = connection.prepare(
                "SELECT e.id, e.name, e.kind, (e.status != 'active')
                 FROM visual_asset_entities link
                 JOIN entities e ON e.id = link.entity_id AND e.project_id = link.project_id
                 WHERE link.project_id = ?1 AND link.asset_id = ?2
                 ORDER BY e.name COLLATE NOCASE ASC, e.id ASC;",
            )?;
            let rows = statement
                .query_map(params![project_id, row.id], |entity_row| {
                    Ok((
                        entity_row.get::<_, String>(0)?,
                        entity_row.get::<_, String>(1)?,
                        entity_row.get::<_, String>(2)?,
                        entity_row.get::<_, i64>(3)? != 0,
                    ))
                })?
                .collect::<Result<Vec<_>, _>>()?;
            let mut links = Vec::with_capacity(rows.len());
            for (entity_id, name, kind, archived) in rows {
                links.push(VisualAssetEntityLink {
                    entity_id,
                    name,
                    kind: EntityKind::parse(&kind)?,
                    archived,
                });
            }
            Ok(links)
        })?;
        let file_available = safe_asset_path(&self.paths.root, &row.file_path)
            .map(|path| path.is_file())
            .unwrap_or(false);
        Ok(VisualAsset {
            id: row.id,
            title: row.title,
            asset_type: VisualAssetType::parse(&row.asset_type)?,
            origin: VisualAssetOrigin::parse(&row.origin)?,
            lifecycle_status: VisualAssetLifecycleStatus::parse(&row.lifecycle_status)?,
            publication_status: VisualAssetPublicationStatus::parse(&row.publication_status)?,
            publication_note: row.publication_note,
            publication_reviewed_at: row.publication_reviewed_at,
            description: row.description,
            alt_text: row.alt_text,
            file_path: row.file_path,
            original_file_name: row.original_file_name,
            content_hash: row.content_hash,
            mime_type: row.mime_type,
            byte_size: u32::try_from(row.byte_size).unwrap_or(0),
            file_available,
            source_url: row.source_url,
            creator: row.creator,
            attribution: row.attribution,
            license: row.license,
            restrictions: row.restrictions,
            provider: row.provider,
            model: row.model,
            prompt: row.prompt,
            generation_settings: row.generation_settings,
            created_at: row.created_at,
            updated_at: row.updated_at,
            linked_entities,
        })
    }
}

#[cfg(test)]
mod tests;

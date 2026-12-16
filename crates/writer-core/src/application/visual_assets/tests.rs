use std::fs;
use std::path::{Path, PathBuf};

use base64::Engine as _;

use crate::application::project_service::ProjectService;
use crate::domain::narrative::EntityKind;
use crate::domain::visual_assets::{
    VisualAssetLifecycleStatus, VisualAssetOrigin, VisualAssetPublicationStatus, VisualAssetType,
};
use crate::dto::{
    CreateEntityInput, CreateProjectInput, ImportVisualAssetInput,
    ReviewVisualAssetPublicationInput, SetVisualAssetLifecycleInput, UpdateVisualAssetInput,
};
use crate::infrastructure::filesystem::sha256_hex;

const PNG_BYTES: &[u8] = &[
    0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
];
const JPEG_BYTES: &[u8] = &[0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46];
const WEBP_BYTES: &[u8] = b"RIFF\x10\x00\x00\x00WEBPVP8 ";

struct Fixture {
    service: ProjectService,
    character_id: String,
    location_id: String,
    project_root: PathBuf,
}

fn setup(directory: &Path, name: &str) -> Fixture {
    let service = ProjectService::new(directory.join("app-data"), "0.1.0-test").expect("service");
    service
        .create_project(CreateProjectInput {
            parent_directory: directory.display().to_string(),
            name: name.to_string(),
        })
        .expect("create project");
    let character_id = service
        .with_session(|session| {
            session.create_entity(CreateEntityInput {
                name: "Mara".to_string(),
                kind: EntityKind::Character,
                description: None,
            })
        })
        .expect("character")
        .id;
    let location_id = service
        .with_session(|session| {
            session.create_entity(CreateEntityInput {
                name: "Harbour".to_string(),
                kind: EntityKind::Location,
                description: None,
            })
        })
        .expect("location")
        .id;
    let project_root = service
        .with_session(|session| Ok(session.paths.root.clone()))
        .expect("root");
    Fixture {
        service,
        character_id,
        location_id,
        project_root,
    }
}

fn image_file(directory: &Path, name: &str, bytes: &[u8]) -> PathBuf {
    let path = directory.join(name);
    fs::write(&path, bytes).expect("write image");
    path
}

fn import_input(path: &Path, entity_ids: Vec<String>) -> ImportVisualAssetInput {
    ImportVisualAssetInput {
        path: path.display().to_string(),
        title: "Harbour plate".to_string(),
        asset_type: VisualAssetType::Location,
        description: "A working harbour at dawn.".to_string(),
        alt_text: Some("Fishing boats beside a stone quay.".to_string()),
        source_url: Some("https://example.com/reference/harbour".to_string()),
        creator: Some("The author".to_string()),
        attribution: Some("Author reference".to_string()),
        license: Some("CC-BY-4.0".to_string()),
        restrictions: Some("Reference only until publication review.".to_string()),
        entity_ids,
    }
}

fn update_input(asset_id: &str, entity_ids: Vec<String>) -> UpdateVisualAssetInput {
    UpdateVisualAssetInput {
        asset_id: asset_id.to_string(),
        title: "Harbour plate revised".to_string(),
        asset_type: VisualAssetType::Location,
        description: "A harbour at dawn, revised.".to_string(),
        alt_text: Some("Boats beside the quay.".to_string()),
        source_url: Some("https://example.com/reference/harbour".to_string()),
        creator: Some("The author".to_string()),
        attribution: Some("Author reference".to_string()),
        license: Some("CC-BY-4.0".to_string()),
        restrictions: None,
        entity_ids,
    }
}

#[test]
fn imports_png_jpeg_webp_and_validates_files_metadata_and_images() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path(), "Visual Import");
    let png_path = image_file(dir.path(), "harbour.png", PNG_BYTES);
    let input = import_input(&png_path, vec![fixture.location_id.clone()]);

    let created = fixture
        .service
        .with_session(|session| session.import_visual_asset(input.clone()))
        .expect("import png");
    assert_eq!(created.origin, VisualAssetOrigin::Imported);
    assert_eq!(
        created.lifecycle_status,
        VisualAssetLifecycleStatus::Reference
    );
    assert_eq!(
        created.publication_status,
        VisualAssetPublicationStatus::Unreviewed
    );
    assert_eq!(created.asset_type, VisualAssetType::Location);
    assert_eq!(created.original_file_name, "harbour.png");
    assert_eq!(created.mime_type, "image/png");
    assert_eq!(created.byte_size as usize, PNG_BYTES.len());
    assert_eq!(created.content_hash, sha256_hex(PNG_BYTES));
    assert_eq!(
        created.file_path,
        format!("assets/images/{0}/{0}.png", created.id)
    );
    assert!(created.file_available);
    assert_eq!(created.provider, None);
    assert_eq!(created.prompt, None);
    assert_eq!(created.linked_entities.len(), 1);
    assert_eq!(created.linked_entities[0].name, "Harbour");
    assert_eq!(created.linked_entities[0].kind, EntityKind::Location);
    assert!(!created.linked_entities[0].archived);
    assert_eq!(
        fs::read(fixture.project_root.join(&created.file_path)).expect("stored image"),
        PNG_BYTES
    );

    let content = fixture
        .service
        .with_session(|session| session.get_visual_asset_content(&created.id))
        .expect("content");
    assert_eq!(content.mime_type, "image/png");
    assert_eq!(
        base64::engine::general_purpose::STANDARD
            .decode(&content.data_base64)
            .expect("decode base64"),
        PNG_BYTES
    );

    for (name, bytes, mime) in [
        ("harbour.jpg", JPEG_BYTES, "image/jpeg"),
        ("harbour.webp", WEBP_BYTES, "image/webp"),
    ] {
        let path = image_file(dir.path(), name, bytes);
        let asset = fixture
            .service
            .with_session(|session| session.import_visual_asset(import_input(&path, vec![])))
            .expect("import format");
        assert_eq!(asset.mime_type, mime);
        assert!(asset.file_path.ends_with(if mime == "image/jpeg" {
            ".jpg"
        } else {
            ".webp"
        }));
    }

    let before = fs::read_dir(fixture.project_root.join("assets/images"))
        .expect("images dir")
        .count();
    for invalid in [
        ImportVisualAssetInput {
            title: " ".to_string(),
            ..input.clone()
        },
        ImportVisualAssetInput {
            source_url: Some("javascript:alert(1)".to_string()),
            ..input.clone()
        },
        ImportVisualAssetInput {
            entity_ids: vec![fixture.location_id.clone(), fixture.location_id.clone()],
            ..input.clone()
        },
        ImportVisualAssetInput {
            entity_ids: vec!["missing".to_string()],
            ..input.clone()
        },
        ImportVisualAssetInput {
            path: " ".to_string(),
            ..input.clone()
        },
        ImportVisualAssetInput {
            path: dir.path().display().to_string(),
            ..input.clone()
        },
    ] {
        assert!(
            fixture
                .service
                .with_session(|session| session.import_visual_asset(invalid))
                .is_err()
        );
    }
    let svg = image_file(dir.path(), "drawing.svg", b"<svg></svg>");
    let gif = image_file(dir.path(), "drawing.gif", b"GIF89a");
    let empty = image_file(dir.path(), "empty.png", b"");
    let oversized = image_file(dir.path(), "big.png", &vec![0u8; 12 * 1024 * 1024 + 1]);
    for path in [svg, gif, empty, oversized] {
        assert!(
            fixture
                .service
                .with_session(|session| session.import_visual_asset(import_input(&path, vec![])))
                .is_err()
        );
    }
    let after = fs::read_dir(fixture.project_root.join("assets/images"))
        .expect("images dir")
        .count();
    assert_eq!(before, after, "failed imports must not leave files behind");
}

#[test]
fn updates_links_and_resets_publication_only_when_provenance_changes() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path(), "Visual Update");
    let png_path = image_file(dir.path(), "harbour.png", PNG_BYTES);
    let created = fixture
        .service
        .with_session(|session| {
            session.import_visual_asset(import_input(&png_path, vec![fixture.location_id.clone()]))
        })
        .expect("import");

    fixture
        .service
        .with_session(|session| {
            session.review_visual_asset_publication(ReviewVisualAssetPublicationInput {
                asset_id: created.id.clone(),
                status: VisualAssetPublicationStatus::Approved,
                note: Some("Rights checked.".to_string()),
            })
        })
        .expect("approve publication");

    let mut safe_edit = update_input(&created.id, vec![fixture.character_id.clone()]);
    safe_edit.source_url = created.source_url.clone();
    safe_edit.creator = created.creator.clone();
    safe_edit.attribution = created.attribution.clone();
    safe_edit.license = created.license.clone();
    safe_edit.restrictions = created.restrictions.clone();
    let edited = fixture
        .service
        .with_session(|session| session.update_visual_asset(safe_edit))
        .expect("safe edit");
    assert_eq!(
        edited.publication_status,
        VisualAssetPublicationStatus::Approved
    );
    assert_eq!(edited.publication_note, "Rights checked.");
    assert!(edited.publication_reviewed_at.is_some());
    assert_eq!(edited.linked_entities.len(), 1);
    assert_eq!(edited.linked_entities[0].entity_id, fixture.character_id);

    let mut provenance_edit = update_input(&created.id, vec![fixture.character_id.clone()]);
    provenance_edit.license = Some("All rights reserved".to_string());
    let reset = fixture
        .service
        .with_session(|session| session.update_visual_asset(provenance_edit))
        .expect("provenance edit");
    assert_eq!(
        reset.publication_status,
        VisualAssetPublicationStatus::Unreviewed
    );
    assert_eq!(reset.publication_note, "");
    assert_eq!(reset.publication_reviewed_at, None);

    fixture
        .service
        .with_session(|session| session.archive_entity(&fixture.location_id))
        .expect("archive entity");
    let relinked = fixture
        .service
        .with_session(|session| session.import_visual_asset(import_input(&png_path, vec![])))
        .expect("second import");
    let archived_view = fixture
        .service
        .with_session(|session| {
            session.update_visual_asset(UpdateVisualAssetInput {
                asset_id: relinked.id.clone(),
                ..update_input(&relinked.id, vec![])
            })
        })
        .expect("update empty");
    assert!(archived_view.linked_entities.is_empty());

    // A direct archived link remains readable with an archived flag, but cannot be re-saved.
    fixture
        .service
        .with_session(|session| {
            session.database.with_writer(|connection| {
                connection.execute(
                    "INSERT INTO visual_asset_entities (project_id, asset_id, entity_id, created_at)
                     SELECT project_id, ?1, ?2, 'now' FROM visual_assets WHERE id = ?1;",
                    rusqlite::params![relinked.id, fixture.location_id],
                )?;
                Ok(())
            })
        })
        .expect("insert archived link");
    let listed = fixture
        .service
        .with_session(|session| session.list_visual_assets())
        .expect("list");
    let with_archived = listed
        .iter()
        .find(|asset| asset.id == relinked.id)
        .expect("asset");
    assert_eq!(with_archived.linked_entities.len(), 1);
    assert!(with_archived.linked_entities[0].archived);
    assert_eq!(with_archived.linked_entities[0].name, "Harbour");
    assert!(
        fixture
            .service
            .with_session(|session| {
                session.update_visual_asset(update_input(
                    &relinked.id,
                    vec![fixture.location_id.clone()],
                ))
            })
            .is_err()
    );
}

#[test]
fn enforces_lifecycle_transitions_and_publication_approval_rules() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path(), "Visual Lifecycle");
    let png_path = image_file(dir.path(), "harbour.png", PNG_BYTES);
    let created = fixture
        .service
        .with_session(|session| session.import_visual_asset(import_input(&png_path, vec![])))
        .expect("import");

    for blocked in [
        VisualAssetLifecycleStatus::ProductionReady,
        VisualAssetLifecycleStatus::Published,
        VisualAssetLifecycleStatus::Superseded,
    ] {
        assert!(
            fixture
                .service
                .with_session(|session| {
                    session.set_visual_asset_lifecycle(SetVisualAssetLifecycleInput {
                        asset_id: created.id.clone(),
                        status: blocked,
                    })
                })
                .is_err()
        );
    }
    assert!(
        fixture
            .service
            .with_session(|session| {
                session.set_visual_asset_lifecycle(SetVisualAssetLifecycleInput {
                    asset_id: created.id.clone(),
                    status: VisualAssetLifecycleStatus::Reference,
                })
            })
            .is_err()
    );

    let approved = fixture
        .service
        .with_session(|session| {
            session.set_visual_asset_lifecycle(SetVisualAssetLifecycleInput {
                asset_id: created.id.clone(),
                status: VisualAssetLifecycleStatus::Approved,
            })
        })
        .expect("approve");
    assert_eq!(
        approved.lifecycle_status,
        VisualAssetLifecycleStatus::Approved
    );
    assert_eq!(
        approved.publication_status,
        VisualAssetPublicationStatus::Unreviewed
    );

    assert!(
        fixture
            .service
            .with_session(|session| {
                session.set_visual_asset_lifecycle(SetVisualAssetLifecycleInput {
                    asset_id: created.id.clone(),
                    status: VisualAssetLifecycleStatus::Published,
                })
            })
            .is_err(),
        "publication rights must be approved before publishing"
    );

    let cleared = fixture
        .service
        .with_session(|session| {
            session.review_visual_asset_publication(ReviewVisualAssetPublicationInput {
                asset_id: created.id.clone(),
                status: VisualAssetPublicationStatus::Approved,
                note: Some("Cleared for interior use.".to_string()),
            })
        })
        .expect("clear publication");
    assert_eq!(
        cleared.publication_status,
        VisualAssetPublicationStatus::Approved
    );
    assert!(cleared.publication_reviewed_at.is_some());

    let production = fixture
        .service
        .with_session(|session| {
            session.set_visual_asset_lifecycle(SetVisualAssetLifecycleInput {
                asset_id: created.id.clone(),
                status: VisualAssetLifecycleStatus::ProductionReady,
            })
        })
        .expect("production ready");
    assert_eq!(
        production.lifecycle_status,
        VisualAssetLifecycleStatus::ProductionReady
    );
    let published = fixture
        .service
        .with_session(|session| {
            session.set_visual_asset_lifecycle(SetVisualAssetLifecycleInput {
                asset_id: created.id.clone(),
                status: VisualAssetLifecycleStatus::Published,
            })
        })
        .expect("published");
    assert_eq!(
        published.lifecycle_status,
        VisualAssetLifecycleStatus::Published
    );

    assert!(
        fixture
            .service
            .with_session(|session| {
                session.review_visual_asset_publication(ReviewVisualAssetPublicationInput {
                    asset_id: created.id.clone(),
                    status: VisualAssetPublicationStatus::NotApproved,
                    note: None,
                })
            })
            .is_err(),
        "published asset cannot lose publication clearance without a lifecycle change"
    );

    let mut provenance_edit = update_input(&created.id, vec![]);
    provenance_edit.license = Some("Changed while published".to_string());
    assert!(
        fixture
            .service
            .with_session(|session| session.update_visual_asset(provenance_edit))
            .is_err(),
        "published asset provenance cannot reset clearance without a lifecycle change"
    );

    // Move back out of published, withdraw clearance, then supersede.
    fixture
        .service
        .with_session(|session| {
            session.set_visual_asset_lifecycle(SetVisualAssetLifecycleInput {
                asset_id: created.id.clone(),
                status: VisualAssetLifecycleStatus::Approved,
            })
        })
        .expect("back to approved");
    let withdrawn = fixture
        .service
        .with_session(|session| {
            session.review_visual_asset_publication(ReviewVisualAssetPublicationInput {
                asset_id: created.id.clone(),
                status: VisualAssetPublicationStatus::NotApproved,
                note: Some("License expired.".to_string()),
            })
        })
        .expect("not approved");
    assert_eq!(
        withdrawn.publication_status,
        VisualAssetPublicationStatus::NotApproved
    );

    let superseded = fixture
        .service
        .with_session(|session| {
            session.set_visual_asset_lifecycle(SetVisualAssetLifecycleInput {
                asset_id: created.id.clone(),
                status: VisualAssetLifecycleStatus::Superseded,
            })
        })
        .expect("supersede");
    assert_eq!(
        superseded.lifecycle_status,
        VisualAssetLifecycleStatus::Superseded
    );
    assert!(
        fixture
            .service
            .with_session(|session| {
                session.update_visual_asset(update_input(&created.id, vec![]))
            })
            .is_err()
    );
    assert!(
        fixture
            .service
            .with_session(|session| {
                session.review_visual_asset_publication(ReviewVisualAssetPublicationInput {
                    asset_id: created.id.clone(),
                    status: VisualAssetPublicationStatus::Unreviewed,
                    note: None,
                })
            })
            .is_err()
    );
    assert!(
        fixture
            .service
            .with_session(|session| {
                session.set_visual_asset_lifecycle(SetVisualAssetLifecycleInput {
                    asset_id: created.id.clone(),
                    status: VisualAssetLifecycleStatus::Approved,
                })
            })
            .is_err()
    );
    assert!(
        fixture
            .service
            .with_session(|session| session.get_visual_asset_content(&created.id))
            .is_ok(),
        "superseded assets stay readable"
    );

    let audit_count: i64 = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM audit_events WHERE event_type LIKE 'visual_asset.%';",
                    [],
                    |row| row.get(0),
                )?)
            })
        })
        .expect("audit");
    assert!(audit_count >= 6);
}

#[test]
fn lists_alphabetically_isolates_projects_and_reports_missing_files() {
    let dir = tempfile::tempdir().expect("temp dir");
    let fixture = setup(dir.path(), "Visual List");
    let png_path = image_file(dir.path(), "harbour.png", PNG_BYTES);
    let zebra = fixture
        .service
        .with_session(|session| {
            session.import_visual_asset(ImportVisualAssetInput {
                title: "Zebra sketch".to_string(),
                ..import_input(&png_path, vec![])
            })
        })
        .expect("zebra");
    let alpha = fixture
        .service
        .with_session(|session| {
            session.import_visual_asset(ImportVisualAssetInput {
                title: "alpha map".to_string(),
                ..import_input(&png_path, vec![])
            })
        })
        .expect("alpha");
    let listed = fixture
        .service
        .with_session(|session| session.list_visual_assets())
        .expect("list");
    assert_eq!(listed.len(), 2);
    assert_eq!(listed[0].id, alpha.id);
    assert_eq!(listed[1].id, zebra.id);

    let image_path = fixture.project_root.join(&alpha.file_path);
    fs::remove_file(&image_path).expect("remove stored image");
    let after_delete = fixture
        .service
        .with_session(|session| session.list_visual_assets())
        .expect("list missing file");
    let missing = after_delete
        .iter()
        .find(|asset| asset.id == alpha.id)
        .expect("missing asset");
    assert!(!missing.file_available);
    let error = fixture
        .service
        .with_session(|session| session.get_visual_asset_content(&alpha.id))
        .expect_err("missing content");
    assert!(error.to_string().contains("missing from the project"));
    assert!(
        fixture
            .service
            .with_session(|session| session.get_visual_asset_content("not-an-asset"))
            .is_err()
    );

    let other_dir = tempfile::tempdir().expect("temp dir 2");
    let other = setup(other_dir.path(), "Other Visual Project");
    let other_list = other
        .service
        .with_session(|session| session.list_visual_assets())
        .expect("other list");
    assert!(other_list.is_empty());
    assert!(
        other
            .service
            .with_session(|session| session.get_visual_asset_content(&zebra.id))
            .is_err()
    );
    assert!(
        other
            .service
            .with_session(|session| session.update_visual_asset(update_input(&zebra.id, vec![])))
            .is_err()
    );
    let entities = fixture
        .service
        .with_session(|session| {
            session.list_entities(crate::dto::EntityFilter {
                query: None,
                kind: None,
            })
        })
        .expect("entities");
    assert_eq!(entities.len(), 2);
}

use std::path::Path;

use crate::application::project_service::ProjectService;
use crate::domain::narrative::EntityKind;
use crate::domain::style_profile::{
    MAX_AUDIENCE_CHARS, MAX_FREE_TEXT_CHARS, MAX_GENRE_CHARS, MAX_GENRES, NarrativeDistance,
    NarrativeTense, PointOfView,
};
use crate::dto::{CreateEntityInput, CreateProjectInput, UpdateProjectStyleProfileInput};

struct Fixture {
    service: ProjectService,
    path: String,
}

fn setup(directory: &Path) -> Fixture {
    let service = ProjectService::new(directory.join("app-data"), "0.1.0-test").expect("service");
    let project = service
        .create_project(CreateProjectInput {
            parent_directory: directory.display().to_string(),
            name: "Style Tests".to_string(),
        })
        .expect("create project");
    service
        .with_session(|session| {
            session.create_entity(CreateEntityInput {
                name: "Anna".to_string(),
                kind: EntityKind::Character,
                description: None,
            })
        })
        .expect("entity");
    Fixture {
        service,
        path: project.path,
    }
}

fn input() -> UpdateProjectStyleProfileInput {
    UpdateProjectStyleProfileInput {
        audience: "Adult".to_string(),
        genres: vec!["Fantasy".to_string(), "Mystery".to_string()],
        point_of_view: PointOfView::ThirdLimited,
        tense: NarrativeTense::Past,
        narrative_distance: NarrativeDistance::Close,
        voice_notes: "Dry, precise, and quietly warm.".to_string(),
        style_preferences: "Concrete verbs. Short paragraphs in action.".to_string(),
        avoid_list: "Purple prose. Speaker tags after every line.".to_string(),
        content_boundaries: "No on-page torture.".to_string(),
    }
}

#[test]
fn creates_updates_and_audits_one_profile() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    assert!(
        fixture
            .service
            .with_session(|session| session.get_project_style_profile())
            .expect("empty profile")
            .is_none()
    );

    let created = fixture
        .service
        .with_session(|session| session.update_project_style_profile(input()))
        .expect("create profile");
    assert_eq!(created.audience, "Adult");
    assert_eq!(created.genres, vec!["Fantasy", "Mystery"]);
    assert_eq!(created.point_of_view, PointOfView::ThirdLimited);
    assert_eq!(created.tense, NarrativeTense::Past);
    assert_eq!(created.narrative_distance, NarrativeDistance::Close);

    let mut changed = input();
    changed.audience = "  Young adult  ".to_string();
    changed.genres = vec![
        " fantasy ".to_string(),
        "FANTASY".to_string(),
        "Adventure".to_string(),
        "".to_string(),
    ];
    changed.voice_notes = "  Warmer.\nStill precise.  ".to_string();
    let updated = fixture
        .service
        .with_session(|session| session.update_project_style_profile(changed))
        .expect("update profile");
    assert_eq!(updated.audience, "Young adult");
    assert_eq!(updated.genres, vec!["fantasy", "Adventure"]);
    assert_eq!(updated.voice_notes, "Warmer.\nStill precise.");
    assert_eq!(updated.created_at, created.created_at);

    let (rows, audits, payloads): (i64, i64, Vec<String>) = fixture
        .service
        .with_session(|session| {
            session.database.with_reader(|connection| {
                let rows = connection.query_row(
                    "SELECT COUNT(*) FROM project_style_profiles;",
                    [],
                    |row| row.get(0),
                )?;
                let audits = connection.query_row(
                    "SELECT COUNT(*) FROM audit_events
                     WHERE event_type = 'project.style_profile.updated';",
                    [],
                    |row| row.get(0),
                )?;
                let mut statement = connection.prepare(
                    "SELECT payload_json FROM audit_events
                     WHERE event_type = 'project.style_profile.updated'
                     ORDER BY created_at;",
                )?;
                let payloads = statement
                    .query_map([], |row| row.get(0))?
                    .collect::<Result<Vec<String>, _>>()?;
                Ok((rows, audits, payloads))
            })
        })
        .expect("audit rows");
    assert_eq!(rows, 1);
    assert_eq!(audits, 2);
    assert!(payloads[0].contains("fields"));
    assert!(!payloads[0].contains("No on-page torture"));
}

#[test]
fn rejects_invalid_values_and_limits() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());

    let mut invalid = input();
    invalid.audience = "   ".to_string();
    let error = fixture
        .service
        .with_session(|session| session.update_project_style_profile(invalid))
        .expect_err("empty audience");
    assert_eq!(error.code(), "validation_error");

    let mut invalid = input();
    invalid.audience = "x".repeat(MAX_AUDIENCE_CHARS + 1);
    let error = fixture
        .service
        .with_session(|session| session.update_project_style_profile(invalid))
        .expect_err("long audience");
    assert_eq!(error.code(), "validation_error");

    let mut invalid = input();
    invalid.genres = (0..=MAX_GENRES)
        .map(|index| format!("Genre {index}"))
        .collect();
    let error = fixture
        .service
        .with_session(|session| session.update_project_style_profile(invalid))
        .expect_err("too many genres");
    assert_eq!(error.code(), "validation_error");

    let mut invalid = input();
    invalid.genres = vec!["x".repeat(MAX_GENRE_CHARS + 1)];
    let error = fixture
        .service
        .with_session(|session| session.update_project_style_profile(invalid))
        .expect_err("long genre");
    assert_eq!(error.code(), "validation_error");

    let mut invalid = input();
    invalid.genres = vec!["bad\u{0}genre".to_string()];
    let error = fixture
        .service
        .with_session(|session| session.update_project_style_profile(invalid))
        .expect_err("genre control character");
    assert_eq!(error.code(), "validation_error");

    for field in 0..4 {
        let mut invalid = input();
        match field {
            0 => invalid.voice_notes = "x".repeat(MAX_FREE_TEXT_CHARS + 1),
            1 => invalid.style_preferences = "x".repeat(MAX_FREE_TEXT_CHARS + 1),
            2 => invalid.avoid_list = "x".repeat(MAX_FREE_TEXT_CHARS + 1),
            _ => invalid.content_boundaries = "x".repeat(MAX_FREE_TEXT_CHARS + 1),
        }
        let error = fixture
            .service
            .with_session(|session| session.update_project_style_profile(invalid))
            .expect_err("long free text");
        assert_eq!(error.code(), "validation_error");
    }

    let mut invalid = input();
    invalid.voice_notes = "bad\u{0}text".to_string();
    let error = fixture
        .service
        .with_session(|session| session.update_project_style_profile(invalid))
        .expect_err("free text control character");
    assert_eq!(error.code(), "validation_error");

    assert!(PointOfView::parse("first_person").is_err());
    assert!(NarrativeTense::parse("future_perfect").is_err());
    assert!(NarrativeDistance::parse("far").is_err());
}

#[test]
fn keeps_profiles_inside_one_project() {
    let directory = tempfile::tempdir().expect("temp dir");
    let fixture = setup(directory.path());
    fixture
        .service
        .with_session(|session| session.update_project_style_profile(input()))
        .expect("first project profile");
    fixture.service.close_project().expect("close project");
    fixture
        .service
        .create_project(CreateProjectInput {
            parent_directory: directory.path().display().to_string(),
            name: "Second Style Project".to_string(),
        })
        .expect("second project");
    assert!(
        fixture
            .service
            .with_session(|session| session.get_project_style_profile())
            .expect("second project profile")
            .is_none()
    );
    let mut second = input();
    second.audience = "Children".to_string();
    fixture
        .service
        .with_session(|session| session.update_project_style_profile(second))
        .expect("second project save");

    fixture
        .service
        .close_project()
        .expect("close second project");
    fixture
        .service
        .open_project(&fixture.path)
        .expect("reopen first project");
    let first = fixture
        .service
        .with_session(|session| session.get_project_style_profile())
        .expect("first project profile")
        .expect("saved profile");
    assert_eq!(first.audience, "Adult");
}

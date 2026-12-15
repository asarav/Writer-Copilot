mod commands;

use std::sync::Arc;

use tauri::Manager;
use tracing_subscriber::EnvFilter;
use writer_core::application::ProjectService;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new("writer_copilot=info,writer_core=info"));
    let _ = tracing_subscriber::fmt()
        .with_env_filter(filter)
        .with_target(false)
        .try_init();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let app_data_directory = app.path().app_data_dir()?;
            let service = Arc::new(ProjectService::new(
                app_data_directory,
                env!("CARGO_PKG_VERSION"),
            )?);
            app.manage(service);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::app_info,
            commands::default_project_parent,
            commands::list_recent_projects,
            commands::remove_recent_project,
            commands::create_project,
            commands::open_project,
            commands::close_project,
            commands::current_project,
            commands::check_project_health,
            commands::get_workspace,
            commands::create_book,
            commands::create_document,
            commands::rename_document,
            commands::archive_document,
            commands::restore_document,
            commands::reorder_document,
            commands::search_project,
            commands::rebuild_search_index,
            commands::preview_import,
            commands::import_manuscript,
            commands::export_project,
            commands::load_document,
            commands::save_draft,
            commands::discard_draft,
            commands::commit_revision,
            commands::list_revisions,
            commands::get_revision_content,
            commands::create_snapshot,
            commands::list_snapshots,
            commands::restore_snapshot,
            commands::list_entities,
            commands::get_entity,
            commands::create_entity,
            commands::update_entity,
            commands::archive_entity,
            commands::add_entity_alias,
            commands::remove_entity_alias,
            commands::create_fact,
            commands::update_fact,
            commands::review_fact,
            commands::link_fact_evidence,
            commands::unlink_fact_evidence,
            commands::list_committed_blocks,
            commands::get_narrative_structure,
            commands::create_narrative_frame,
            commands::update_narrative_frame,
            commands::set_default_narrative_frame,
            commands::archive_narrative_frame,
            commands::create_narrative_timeline,
            commands::update_narrative_timeline,
            commands::archive_narrative_timeline,
            commands::list_entity_relationships,
            commands::create_relationship,
            commands::update_relationship,
            commands::review_relationship,
            commands::archive_relationship,
            commands::link_relationship_evidence,
            commands::unlink_relationship_evidence,
            commands::scan_entity_mentions,
            commands::list_entity_mentions,
            commands::resolve_entity_mention,
            commands::scan_scene_event_proposals,
            commands::list_scene_event_proposals,
            commands::resolve_scene_proposal,
            commands::resolve_event_proposal,
            commands::scan_dialogue_attributions,
            commands::list_dialogue_attributions,
            commands::list_review_queue,
            commands::scan_continuity,
            commands::list_continuity_findings,
            commands::resolve_continuity_finding,
            commands::resolve_dialogue_attribution,
            commands::get_project_style_profile,
            commands::update_project_style_profile,
            commands::get_world_profile,
            commands::create_world_profile,
            commands::update_world_profile,
            commands::review_world_profile,
            commands::archive_world_profile,
            commands::link_world_profile_evidence,
            commands::unlink_world_profile_evidence,
            commands::get_character_profile,
            commands::save_character_profile,
            commands::link_character_profile_evidence,
            commands::unlink_character_profile_evidence,
            commands::list_character_states,
            commands::save_character_state,
            commands::archive_character_state,
            commands::link_character_state_evidence,
            commands::unlink_character_state_evidence,
            commands::list_character_knowledge,
            commands::save_character_knowledge,
            commands::review_character_knowledge,
            commands::archive_character_knowledge,
            commands::link_character_knowledge_evidence,
            commands::unlink_character_knowledge_evidence,
            commands::list_world_transitions,
            commands::save_world_transition,
            commands::review_world_transition,
            commands::archive_world_transition,
            commands::link_world_transition_evidence,
            commands::unlink_world_transition_evidence,
            commands::list_reader_reveals,
            commands::save_reader_reveal,
            commands::archive_reader_reveal,
            commands::list_scenes,
            commands::create_scene,
            commands::update_scene,
            commands::review_scene,
            commands::archive_scene,
            commands::link_scene_participant,
            commands::unlink_scene_participant,
            commands::list_events,
            commands::create_event,
            commands::update_event,
            commands::review_event,
            commands::archive_event,
            commands::link_event_scene,
            commands::unlink_event_scene,
            commands::link_event_participant,
            commands::unlink_event_participant,
            commands::link_event_evidence,
            commands::unlink_event_evidence,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Writer Copilot");
}

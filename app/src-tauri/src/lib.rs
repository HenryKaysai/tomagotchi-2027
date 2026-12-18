pub mod active_window;
pub mod overlay;
pub mod storage;
pub mod tray;

use crate::active_window::{query_active_window_rect, ActiveWindowRect};

use crate::overlay::{
    configure_overlay_window, spawn_cursor_tracker, sync_window_to_primary_work_area, HitboxRect,
    OverlayState, WorkAreaBounds,
};
use crate::storage::{
    load_or_init_profile_at, profile_file_path, save_profile_at, ChaosLevel, PetProfile,
};
use crate::tray::{
    apply_chaos_level, apply_focus_mode, setup_tray, TrayAppStateDto, TrayState,
};
use std::path::PathBuf;
use tauri::{AppHandle, Manager, State, WebviewWindow, WindowEvent};

fn resolve_profile_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|err| format!("failed to resolve app_data_dir: {err}"))?;
    Ok(profile_file_path(&dir))
}

#[tauri::command]
fn load_pet_profile(app: AppHandle) -> Result<PetProfile, String> {
    let path = resolve_profile_path(&app)?;
    let result = load_or_init_profile_at(&path);
    Ok(result.profile)
}

#[tauri::command]
fn save_pet_profile(app: AppHandle, profile: PetProfile) -> Result<PetProfile, String> {
    let path = resolve_profile_path(&app)?;
    let saved = save_profile_at(&path, &profile)?;
    if app.try_state::<TrayState>().is_some() {
        let _ = apply_chaos_level(&app, saved.chaos_level, false);
    }
    Ok(saved)
}

#[tauri::command]
fn get_app_state(tray_state: State<'_, TrayState>) -> Result<TrayAppStateDto, String> {
    let guard = tray_state
        .0
        .lock()
        .map_err(|_| "tray state lock poisoned".to_string())?;
    Ok(guard.snapshot())
}

#[tauri::command]
fn set_focus_mode(app: AppHandle, focus_mode: bool) -> Result<bool, String> {
    apply_focus_mode(&app, focus_mode)?;
    Ok(focus_mode)
}

#[tauri::command]
fn set_chaos_level(app: AppHandle, chaos_level: ChaosLevel) -> Result<ChaosLevel, String> {
    apply_chaos_level(&app, chaos_level, true)?;
    Ok(chaos_level)
}

#[tauri::command]
fn set_ignore_cursor_events(
    window: WebviewWindow,
    state: State<'_, OverlayState>,
    ignore: bool,
) -> Result<(), String> {
    let changed = {
        let mut guard = state
            .0
            .lock()
            .map_err(|_| "overlay state lock poisoned".to_string())?;
        if guard.focus_mode_paused && !ignore {
            return Ok(());
        }
        guard.set_ignore_cursor_explicit(ignore)
    };

    if changed {
        window
            .set_ignore_cursor_events(ignore)
            .map_err(|err| format!("failed to update ignore cursor events: {err}"))?;
    }

    Ok(())
}

#[tauri::command]
fn update_hitboxes(
    window: WebviewWindow,
    state: State<'_, OverlayState>,
    hitboxes: Vec<HitboxRect>,
) -> Result<(), String> {
    let next_ignore = {
        let mut guard = state
            .0
            .lock()
            .map_err(|_| "overlay state lock poisoned".to_string())?;
        guard.set_hitboxes(hitboxes);

        if let Ok(cursor) = window.cursor_position() {
            guard.evaluate_physical_cursor(cursor.x, cursor.y)
        } else {
            None
        }
    };

    if let Some(ignore) = next_ignore {
        window
            .set_ignore_cursor_events(ignore)
            .map_err(|err| format!("failed to update click-through after hitbox sync: {err}"))?;
    }

    Ok(())
}

#[tauri::command]
fn set_interactive_lock(
    window: WebviewWindow,
    state: State<'_, OverlayState>,
    locked: bool,
) -> Result<(), String> {
    let next_ignore = {
        let mut guard = state
            .0
            .lock()
            .map_err(|_| "overlay state lock poisoned".to_string())?;
        guard.set_locked_interactive(locked)
    };

    if let Some(ignore) = next_ignore {
        window
            .set_ignore_cursor_events(ignore)
            .map_err(|err| format!("failed to update interactive lock: {err}"))?;
    }

    Ok(())
}

#[tauri::command]
fn sync_overlay_bounds(
    window: WebviewWindow,
    state: State<'_, OverlayState>,
) -> Result<Option<WorkAreaBounds>, String> {
    sync_window_to_primary_work_area(&window, &state)
}

#[tauri::command]
fn get_active_window_rect(
    window: WebviewWindow,
    state: State<'_, OverlayState>,
) -> Result<Option<ActiveWindowRect>, String> {
    let bounds = state
        .0
        .lock()
        .map_err(|_| "overlay state lock poisoned".to_string())?
        .bounds;

    #[cfg(target_os = "windows")]
    let self_hwnd = window.hwnd().ok().map(|hwnd| hwnd.0 as usize as u64);
    #[cfg(not(target_os = "windows"))]
    let self_hwnd = {
        let _ = &window;
        None
    };

    Ok(query_active_window_rect(self_hwnd, bounds))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .manage(OverlayState::default())
        .invoke_handler(tauri::generate_handler![
            load_pet_profile,
            save_pet_profile,
            set_ignore_cursor_events,
            update_hitboxes,
            set_interactive_lock,
            sync_overlay_bounds,
            get_active_window_rect,
            get_app_state,
            set_focus_mode,
            set_chaos_level
        ])
        .setup(|app| {
            let initial_profile = if let Ok(path) = resolve_profile_path(app.handle()) {
                load_or_init_profile_at(&path).profile
            } else {
                PetProfile::default()
            };

            setup_tray(app, initial_profile.chaos_level)?;

            if let Some(window) = app.get_webview_window("main") {
                let state = app.state::<OverlayState>();
                configure_overlay_window(&window, &state)?;
            }

            spawn_cursor_tracker(app.handle().clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            if matches!(event, WindowEvent::ScaleFactorChanged { .. }) {
                if let Some(webview) = window.app_handle().get_webview_window(window.label()) {
                    let state = window.app_handle().state::<OverlayState>();
                    let _ = sync_window_to_primary_work_area(&webview, &state);
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tomagotchi-2027 tauri application");
}

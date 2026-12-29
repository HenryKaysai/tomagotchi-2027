pub mod active_window;
pub mod autostart;
pub mod overlay;
pub mod settings_window;
pub mod storage;
pub mod tray;

use crate::active_window::{query_active_window_rect, ActiveWindowRect};
use crate::autostart::{
    apply_autostart_preference, read_autostart_status, AutostartStatusResult,
    AutostartUpdateResult, TauriAutostartBackend,
};
use crate::overlay::{
    apply_always_on_top, configure_overlay_window, enumerate_display_options, spawn_cursor_tracker,
    sync_click_through_region, sync_window_to_primary_work_area, DisplayOptionDto, HitboxRect,
    OverlayState, WorkAreaBounds,
};
use crate::settings_window::open_or_focus_settings_window;
use crate::storage::{
    load_or_init_profile_at, profile_file_path, save_profile_at, ChaosLevel, PetProfile,
};
use crate::tray::{
    apply_chaos_level, apply_focus_mode, setup_tray, update_tray_tooltip, TrayAppStateDto,
    TrayState,
};
use std::path::PathBuf;
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow, WindowEvent};

pub const EVENT_PROFILE_UPDATED: &str = "profile://updated";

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
    if let Some(overlay_state) = app.try_state::<OverlayState>() {
        let (target_changed, on_top_changed) = overlay_state
            .0
            .lock()
            .map(|mut guard| {
                (
                    guard.set_display_target(&saved.display_target),
                    guard.set_always_on_top(saved.always_on_top),
                )
            })
            .unwrap_or((false, false));
        if target_changed {
            if let Some(main_win) = app.get_webview_window("main") {
                let _ = sync_window_to_primary_work_area(&main_win, &overlay_state);
            }
        }
        if on_top_changed {
            let handle = app.clone();
            let always_on_top = saved.always_on_top;
            let _ = app.run_on_main_thread(move || {
                if let Some(main_win) = handle.get_webview_window("main") {
                    let st = handle.state::<OverlayState>();
                    apply_always_on_top(&main_win, &st, always_on_top);
                }
            });
        }
    }
    update_tray_tooltip(&app, &saved.name);
    let _ = app.emit(EVENT_PROFILE_UPDATED, &saved);
    Ok(saved)
}

#[tauri::command]
fn list_available_displays(app: AppHandle) -> Result<Vec<DisplayOptionDto>, String> {
    let Some(main_win) = app.get_webview_window("main") else {
        return Ok(vec![DisplayOptionDto {
            id: "all".to_string(),
            label_pt_br: "Todas as telas".to_string(),
            description_pt_br: "Área total do sistema".to_string(),
        }]);
    };
    enumerate_display_options(&main_win)
}

#[tauri::command]
fn get_autostart_enabled(app: AppHandle) -> AutostartStatusResult {
    let fallback = resolve_profile_path(&app)
        .map(|path| load_or_init_profile_at(&path).profile.autostart)
        .unwrap_or(false);
    let backend = TauriAutostartBackend::new(&app);
    read_autostart_status(&backend, fallback)
}

#[tauri::command]
fn set_autostart_enabled(app: AppHandle, enabled: bool) -> AutostartUpdateResult {
    let backend = TauriAutostartBackend::new(&app);
    apply_autostart_preference(&backend, enabled)
}

// Must stay async: on Windows, building a webview window in a synchronous command deadlocks the main thread.
#[tauri::command]
async fn open_settings_window(app: AppHandle) -> Result<(), String> {
    open_or_focus_settings_window(&app)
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
        sync_click_through_region(&window, &state, Some(ignore));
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

    sync_click_through_region(&window, &state, next_ignore);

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

    sync_click_through_region(&window, &state, next_ignore);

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
            list_available_displays,
            get_active_window_rect,
            get_app_state,
            set_focus_mode,
            set_chaos_level,
            get_autostart_enabled,
            set_autostart_enabled,
            open_settings_window
        ])
        .setup(|app| {
            let initial_profile = if let Ok(path) = resolve_profile_path(app.handle()) {
                load_or_init_profile_at(&path).profile
            } else {
                PetProfile::default()
            };

            setup_tray(app, initial_profile.chaos_level, &initial_profile.name)?;

            if let Some(window) = app.get_webview_window("main") {
                let state = app.state::<OverlayState>();
                if let Ok(mut guard) = state.0.lock() {
                    guard.set_display_target(&initial_profile.display_target);
                    guard.set_always_on_top(initial_profile.always_on_top);
                }
                configure_overlay_window(&window, &state)?;
            }

            spawn_cursor_tracker(app.handle().clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" && matches!(event, WindowEvent::ScaleFactorChanged { .. }) {
                if let Some(webview) = window.app_handle().get_webview_window("main") {
                    let state = window.app_handle().state::<OverlayState>();
                    let _ = sync_window_to_primary_work_area(&webview, &state);
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tomagotchi-2027 tauri application");
}

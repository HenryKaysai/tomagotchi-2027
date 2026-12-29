use crate::overlay::{sync_click_through_region, OverlayState};
use crate::storage::{load_or_init_profile_at, profile_file_path, save_profile_at, ChaosLevel};
use serde::Serialize;
use std::sync::Mutex;
use tauri::menu::{CheckMenuItem, IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::TrayIconBuilder;
use tauri::{App, AppHandle, Emitter, Manager, Runtime};

pub const TRAY_ICON_ID: &str = "main-tray";
pub const TRAY_TOOLTIP: &str = "tomagotchi-2027";

pub const MENU_ID_FEED_TREAT: &str = "tray.feed_treat";
pub const MENU_ID_FOCUS_MODE: &str = "tray.focus_mode";
pub const MENU_ID_CHAOS_CALM: &str = "tray.chaos.calm";
pub const MENU_ID_CHAOS_NORMAL: &str = "tray.chaos.normal";
pub const MENU_ID_CHAOS_MISCHIEVOUS: &str = "tray.chaos.mischievous";
pub const MENU_ID_SETTINGS: &str = "tray.settings";
pub const MENU_ID_QUIT: &str = "tray.quit";

pub const LABEL_FEED_TREAT: &str = "Dar petisco";
pub const LABEL_FOCUS_MODE: &str = "Modo Foco (pausar)";
pub const LABEL_CHAOS_SUBMENU: &str = "Nível de Caos";
pub const LABEL_CHAOS_CALM: &str = "Calmo";
pub const LABEL_CHAOS_NORMAL: &str = "Normal";
pub const LABEL_CHAOS_MISCHIEVOUS: &str = "Travesso";
pub const LABEL_SETTINGS: &str = "Configurações";
pub const LABEL_QUIT: &str = "Sair";

pub const EVENT_FOCUS_MODE_CHANGED: &str = "tray://focus-mode-changed";
pub const EVENT_CHAOS_LEVEL_CHANGED: &str = "tray://chaos-level-changed";
pub const EVENT_FEED_TREAT_REQUESTED: &str = "tray://feed-treat-requested";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TrayAction {
    FeedTreat,
    ToggleFocusMode,
    SetChaosLevel(ChaosLevel),
    OpenSettings,
    Quit,
}

impl TrayAction {
    #[must_use]
    pub fn from_menu_id(id: &str) -> Option<Self> {
        match id {
            MENU_ID_FEED_TREAT => Some(Self::FeedTreat),
            MENU_ID_FOCUS_MODE => Some(Self::ToggleFocusMode),
            MENU_ID_CHAOS_CALM => Some(Self::SetChaosLevel(ChaosLevel::Calm)),
            MENU_ID_CHAOS_NORMAL => Some(Self::SetChaosLevel(ChaosLevel::Normal)),
            MENU_ID_CHAOS_MISCHIEVOUS => Some(Self::SetChaosLevel(ChaosLevel::Mischievous)),
            MENU_ID_SETTINGS => Some(Self::OpenSettings),
            MENU_ID_QUIT => Some(Self::Quit),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FocusModeEventPayload {
    pub focus_mode: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChaosLevelEventPayload {
    pub chaos_level: ChaosLevel,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrayAppStateDto {
    pub focus_mode: bool,
    pub chaos_level: ChaosLevel,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TrayRuntimeState {
    pub focus_mode: bool,
    pub chaos_level: ChaosLevel,
    pub settings_enabled: bool,
}

impl Default for TrayRuntimeState {
    fn default() -> Self {
        Self {
            focus_mode: false,
            chaos_level: ChaosLevel::Normal,
            settings_enabled: true,
        }
    }
}

impl TrayRuntimeState {
    #[must_use]
    pub fn new(chaos_level: ChaosLevel) -> Self {
        Self {
            focus_mode: false,
            chaos_level,
            settings_enabled: true,
        }
    }

    pub fn toggle_focus_mode(&mut self) -> bool {
        self.focus_mode = !self.focus_mode;
        self.focus_mode
    }

    pub fn set_focus_mode(&mut self, enabled: bool) -> bool {
        let changed = self.focus_mode != enabled;
        self.focus_mode = enabled;
        changed
    }

    pub fn set_chaos_level(&mut self, level: ChaosLevel) -> bool {
        let changed = self.chaos_level != level;
        self.chaos_level = level;
        changed
    }

    #[must_use]
    pub fn chaos_check_states(&self) -> (bool, bool, bool) {
        (
            self.chaos_level == ChaosLevel::Calm,
            self.chaos_level == ChaosLevel::Normal,
            self.chaos_level == ChaosLevel::Mischievous,
        )
    }

    #[must_use]
    pub fn snapshot(&self) -> TrayAppStateDto {
        TrayAppStateDto {
            focus_mode: self.focus_mode,
            chaos_level: self.chaos_level,
        }
    }
}

pub struct TrayState(pub Mutex<TrayRuntimeState>);

impl TrayState {
    #[must_use]
    pub fn new(chaos_level: ChaosLevel) -> Self {
        Self(Mutex::new(TrayRuntimeState::new(chaos_level)))
    }
}

pub struct TrayMenuHandles<R: Runtime> {
    pub feed_treat: MenuItem<R>,
    pub focus_mode: CheckMenuItem<R>,
    pub chaos_calm: CheckMenuItem<R>,
    pub chaos_normal: CheckMenuItem<R>,
    pub chaos_mischievous: CheckMenuItem<R>,
}

impl<R: Runtime> TrayMenuHandles<R> {
    pub fn sync_from_state(&self, state: &TrayRuntimeState) {
        let (calm, normal, mischievous) = state.chaos_check_states();
        let _ = self.feed_treat.set_enabled(!state.focus_mode);
        let _ = self.focus_mode.set_checked(state.focus_mode);
        let _ = self.chaos_calm.set_checked(calm);
        let _ = self.chaos_normal.set_checked(normal);
        let _ = self.chaos_mischievous.set_checked(mischievous);
    }
}

#[must_use]
pub fn format_tray_tooltip(pet_name: &str) -> String {
    let trimmed = pet_name.trim();
    if trimmed.is_empty() {
        TRAY_TOOLTIP.to_string()
    } else {
        format!("{TRAY_TOOLTIP} — {trimmed}")
    }
}

pub fn update_tray_tooltip<R: Runtime>(app: &AppHandle<R>, pet_name: &str) {
    if let Some(tray) = app.tray_by_id(TRAY_ICON_ID) {
        let _ = tray.set_tooltip(Some(format_tray_tooltip(pet_name)));
    }
}

#[must_use]
pub fn all_tray_labels() -> [&'static str; 8] {
    [
        LABEL_FEED_TREAT,
        LABEL_FOCUS_MODE,
        LABEL_CHAOS_SUBMENU,
        LABEL_CHAOS_CALM,
        LABEL_CHAOS_NORMAL,
        LABEL_CHAOS_MISCHIEVOUS,
        LABEL_SETTINGS,
        LABEL_QUIT,
    ]
}

pub fn apply_focus_mode<R: Runtime>(app: &AppHandle<R>, enabled: bool) -> Result<bool, String> {
    let (changed, state_snapshot) = {
        let tray_state = app.state::<TrayState>();
        let mut guard = tray_state
            .0
            .lock()
            .map_err(|_| "tray state lock poisoned".to_string())?;
        let changed = guard.set_focus_mode(enabled);
        (changed, *guard)
    };

    if let Some(handles) = app.try_state::<TrayMenuHandles<R>>() {
        handles.sync_from_state(&state_snapshot);
    }

    let next_ignore = {
        let overlay_state = app.state::<OverlayState>();
        let mut guard = overlay_state
            .0
            .lock()
            .map_err(|_| "overlay state lock poisoned".to_string())?;
        guard.set_focus_mode_paused(enabled)
    };

    if let Some(window) = app.get_webview_window("main") {
        let overlay_state = app.state::<OverlayState>();
        let fallback = if enabled { Some(true) } else { next_ignore };
        sync_click_through_region(&window, &overlay_state, fallback);
    }

    if changed {
        let _ = app.emit(
            EVENT_FOCUS_MODE_CHANGED,
            FocusModeEventPayload {
                focus_mode: enabled,
            },
        );
    }

    Ok(changed)
}

fn persist_chaos_level<R: Runtime>(app: &AppHandle<R>, level: ChaosLevel) {
    if let Ok(app_data_dir) = app.path().app_data_dir() {
        let path = profile_file_path(&app_data_dir);
        let mut profile = load_or_init_profile_at(&path).profile;
        if profile.chaos_level != level {
            profile.chaos_level = level;
            let _ = save_profile_at(&path, &profile);
        }
    }
}

pub fn apply_chaos_level<R: Runtime>(
    app: &AppHandle<R>,
    level: ChaosLevel,
    persist_to_disk: bool,
) -> Result<bool, String> {
    let (changed, state_snapshot) = {
        let tray_state = app.state::<TrayState>();
        let mut guard = tray_state
            .0
            .lock()
            .map_err(|_| "tray state lock poisoned".to_string())?;
        let changed = guard.set_chaos_level(level);
        (changed, *guard)
    };

    if let Some(handles) = app.try_state::<TrayMenuHandles<R>>() {
        handles.sync_from_state(&state_snapshot);
    }

    if persist_to_disk {
        persist_chaos_level(app, level);
    }

    if changed {
        let _ = app.emit(
            EVENT_CHAOS_LEVEL_CHANGED,
            ChaosLevelEventPayload { chaos_level: level },
        );
    }

    Ok(changed)
}

fn persist_state_on_quit<R: Runtime>(app: &AppHandle<R>) {
    let chaos_level = {
        let tray_state = app.state::<TrayState>();
        tray_state.0.lock().map(|guard| guard.chaos_level).ok()
    };

    if let Ok(app_data_dir) = app.path().app_data_dir() {
        let path = profile_file_path(&app_data_dir);
        let mut profile = load_or_init_profile_at(&path).profile;
        if let Some(level) = chaos_level {
            profile.chaos_level = level;
        }
        let _ = save_profile_at(&path, &profile);
    }
}

fn handle_tray_action<R: Runtime>(app: &AppHandle<R>, action: TrayAction) {
    match action {
        TrayAction::FeedTreat => {
            let is_focus_mode = {
                let tray_state = app.state::<TrayState>();
                tray_state
                    .0
                    .lock()
                    .map(|guard| guard.focus_mode)
                    .unwrap_or(false)
            };
            if !is_focus_mode {
                let _ = app.emit(EVENT_FEED_TREAT_REQUESTED, ());
            }
        }
        TrayAction::ToggleFocusMode => {
            let next_focus = {
                let tray_state = app.state::<TrayState>();
                let Ok(guard) = tray_state.0.lock() else {
                    return;
                };
                !guard.focus_mode
            };
            let _ = apply_focus_mode(app, next_focus);
        }
        TrayAction::SetChaosLevel(level) => {
            let _ = apply_chaos_level(app, level, true);
        }
        TrayAction::OpenSettings => {
            // On Windows, building a webview window inside a menu event handler deadlocks the main thread.
            let app = app.clone();
            std::thread::spawn(move || {
                let _ = crate::settings_window::open_or_focus_settings_window(&app);
            });
        }
        TrayAction::Quit => {
            persist_state_on_quit(app);
            app.exit(0);
        }
    }
}

pub fn setup_tray<R: Runtime>(
    app: &App<R>,
    initial_chaos: ChaosLevel,
    initial_pet_name: &str,
) -> tauri::Result<()> {
    let initial_state = TrayRuntimeState::new(initial_chaos);
    let (calm_checked, normal_checked, mischievous_checked) = initial_state.chaos_check_states();

    let feed_treat_item = MenuItem::with_id(
        app,
        MENU_ID_FEED_TREAT,
        LABEL_FEED_TREAT,
        !initial_state.focus_mode,
        None::<&str>,
    )?;
    let sep_after_feed = PredefinedMenuItem::separator(app)?;
    let focus_item = CheckMenuItem::with_id(
        app,
        MENU_ID_FOCUS_MODE,
        LABEL_FOCUS_MODE,
        true,
        initial_state.focus_mode,
        None::<&str>,
    )?;
    let chaos_calm = CheckMenuItem::with_id(
        app,
        MENU_ID_CHAOS_CALM,
        LABEL_CHAOS_CALM,
        true,
        calm_checked,
        None::<&str>,
    )?;
    let chaos_normal = CheckMenuItem::with_id(
        app,
        MENU_ID_CHAOS_NORMAL,
        LABEL_CHAOS_NORMAL,
        true,
        normal_checked,
        None::<&str>,
    )?;
    let chaos_mischievous = CheckMenuItem::with_id(
        app,
        MENU_ID_CHAOS_MISCHIEVOUS,
        LABEL_CHAOS_MISCHIEVOUS,
        true,
        mischievous_checked,
        None::<&str>,
    )?;

    let chaos_items: [&dyn IsMenuItem<R>; 3] = [&chaos_calm, &chaos_normal, &chaos_mischievous];
    let chaos_submenu = Submenu::with_items(app, LABEL_CHAOS_SUBMENU, true, &chaos_items)?;

    let sep_before_settings = PredefinedMenuItem::separator(app)?;
    let settings_item = MenuItem::with_id(
        app,
        MENU_ID_SETTINGS,
        LABEL_SETTINGS,
        initial_state.settings_enabled,
        None::<&str>,
    )?;
    let sep_before_quit = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, MENU_ID_QUIT, LABEL_QUIT, true, None::<&str>)?;

    let top_items: [&dyn IsMenuItem<R>; 8] = [
        &feed_treat_item,
        &sep_after_feed,
        &focus_item,
        &chaos_submenu,
        &sep_before_settings,
        &settings_item,
        &sep_before_quit,
        &quit_item,
    ];
    let menu = Menu::with_items(app, &top_items)?;

    app.manage(TrayState::new(initial_chaos));
    app.manage(TrayMenuHandles {
        feed_treat: feed_treat_item,
        focus_mode: focus_item,
        chaos_calm,
        chaos_normal,
        chaos_mischievous,
    });

    let mut builder = TrayIconBuilder::with_id(TRAY_ICON_ID)
        .menu(&menu)
        .tooltip(format_tray_tooltip(initial_pet_name))
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| {
            if let Some(action) = TrayAction::from_menu_id(event.id().as_ref()) {
                handle_tray_action(app, action);
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::overlay::{HitboxRect, OverlayRuntimeState};

    #[test]
    fn tray_labels_are_in_portuguese_pt_br() {
        let labels = all_tray_labels();
        assert_eq!(
            labels,
            [
                "Dar petisco",
                "Modo Foco (pausar)",
                "Nível de Caos",
                "Calmo",
                "Normal",
                "Travesso",
                "Configurações",
                "Sair",
            ]
        );
    }

    #[test]
    fn maps_menu_ids_to_tray_actions_and_ignores_unknown() {
        assert_eq!(
            TrayAction::from_menu_id(MENU_ID_FEED_TREAT),
            Some(TrayAction::FeedTreat)
        );
        assert_eq!(
            TrayAction::from_menu_id(MENU_ID_FOCUS_MODE),
            Some(TrayAction::ToggleFocusMode)
        );
        assert_eq!(
            TrayAction::from_menu_id(MENU_ID_CHAOS_CALM),
            Some(TrayAction::SetChaosLevel(ChaosLevel::Calm))
        );
        assert_eq!(
            TrayAction::from_menu_id(MENU_ID_CHAOS_NORMAL),
            Some(TrayAction::SetChaosLevel(ChaosLevel::Normal))
        );
        assert_eq!(
            TrayAction::from_menu_id(MENU_ID_CHAOS_MISCHIEVOUS),
            Some(TrayAction::SetChaosLevel(ChaosLevel::Mischievous))
        );
        assert_eq!(
            TrayAction::from_menu_id(MENU_ID_SETTINGS),
            Some(TrayAction::OpenSettings)
        );
        assert_eq!(TrayAction::from_menu_id(MENU_ID_QUIT), Some(TrayAction::Quit));
        assert_eq!(TrayAction::from_menu_id("unknown.item"), None);
    }

    #[test]
    fn formats_tray_tooltip_with_pet_name() {
        assert_eq!(format_tray_tooltip(""), "tomagotchi-2027");
        assert_eq!(format_tray_tooltip("   "), "tomagotchi-2027");
        assert_eq!(format_tray_tooltip("Pipoca"), "tomagotchi-2027 — Pipoca");
    }

    #[test]
    fn toggles_focus_mode_and_chaos_level_check_states() {
        let mut state = TrayRuntimeState::new(ChaosLevel::Normal);
        assert!(!state.focus_mode);
        assert!(state.settings_enabled);
        assert_eq!(state.chaos_check_states(), (false, true, false));

        assert!(state.toggle_focus_mode());
        assert!(state.focus_mode);
        assert!(!state.set_focus_mode(true));
        assert!(!state.toggle_focus_mode());
        assert!(!state.focus_mode);

        assert!(state.set_chaos_level(ChaosLevel::Mischievous));
        assert_eq!(state.chaos_check_states(), (false, false, true));
        assert!(!state.set_chaos_level(ChaosLevel::Mischievous));

        assert!(state.set_chaos_level(ChaosLevel::Calm));
        assert_eq!(state.chaos_check_states(), (true, false, false));
    }

    #[test]
    fn focus_mode_releases_clicks_across_screen_and_restores_on_resume() {
        let mut tray = TrayRuntimeState::default();
        let mut overlay = OverlayRuntimeState::default();
        overlay.set_hitboxes(vec![HitboxRect {
            x: 100.0,
            y: 100.0,
            width: 80.0,
            height: 80.0,
        }]);

        // Cursor inside pet hitbox -> interactive (ignore_cursor = false)
        assert_eq!(overlay.evaluate_physical_cursor(140.0, 140.0), Some(false));
        assert!(!overlay.ignore_cursor);

        // Activate Focus Mode -> screen becomes completely click-through
        let paused = tray.toggle_focus_mode();
        assert!(paused);
        assert_eq!(overlay.set_focus_mode_paused(paused), Some(true));
        assert!(overlay.ignore_cursor);

        // Deactivate Focus Mode while cursor is over hitbox -> resumes interactivity
        let resumed = !tray.toggle_focus_mode();
        assert!(resumed);
        assert_eq!(overlay.set_focus_mode_paused(false), Some(false));
        assert!(!overlay.ignore_cursor);
    }
}

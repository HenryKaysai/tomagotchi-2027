use tauri::{AppHandle, Manager, Runtime, WebviewUrl, WebviewWindowBuilder};

pub const SETTINGS_WINDOW_LABEL: &str = "settings";
pub const SETTINGS_WINDOW_TITLE: &str = "Configurações — tomagotchi-2027";
pub const SETTINGS_WINDOW_URL: &str = "settings.html";
pub const SETTINGS_WINDOW_WIDTH: f64 = 460.0;
pub const SETTINGS_WINDOW_HEIGHT: f64 = 660.0;

pub fn open_or_focus_settings_window<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window(SETTINGS_WINDOW_LABEL) {
        let _ = existing.unminimize();
        existing
            .show()
            .map_err(|err| format!("failed to show settings window: {err}"))?;
        existing
            .set_focus()
            .map_err(|err| format!("failed to focus settings window: {err}"))?;
        return Ok(());
    }

    let window = WebviewWindowBuilder::new(
        app,
        SETTINGS_WINDOW_LABEL,
        WebviewUrl::App(SETTINGS_WINDOW_URL.into()),
    )
    .title(SETTINGS_WINDOW_TITLE)
    .inner_size(SETTINGS_WINDOW_WIDTH, SETTINGS_WINDOW_HEIGHT)
    .resizable(false)
    .maximizable(false)
    .minimizable(true)
    .center()
    .build()
    .map_err(|err| format!("failed to create settings window: {err}"))?;

    let _ = window.set_focus();
    Ok(())
}

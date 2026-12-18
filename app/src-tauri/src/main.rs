#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    #[cfg(target_os = "linux")]
    {
        let keep_backend = std::env::var_os("TOMAGOTCHI_KEEP_GDK_BACKEND").is_some();
        let current = std::env::var("GDK_BACKEND").unwrap_or_default();
        if !keep_backend && std::env::var_os("DISPLAY").is_some() && current != "x11" {
            // XWayland/X11 allows global overlay positioning, click-through, and override-redirect stacking on Wayland compositors (e.g. COSMIC).
            std::env::set_var("GDK_BACKEND", "x11");
        }
    }

    tomagotchi_2027_lib::run();
}

use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{Emitter, Manager, PhysicalPosition, PhysicalSize, Position, Runtime, Size, WebviewWindow};

pub const DEFAULT_HITBOX_PADDING: f64 = 10.0;
const CURSOR_POLL_INTERVAL: Duration = Duration::from_millis(32);
const BOUNDS_RESYNC_TICKS: u32 = 60;

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HitboxRect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

impl HitboxRect {
    #[must_use]
    pub fn is_valid(&self) -> bool {
        self.x.is_finite()
            && self.y.is_finite()
            && self.width.is_finite()
            && self.height.is_finite()
            && self.width > 0.0
            && self.height > 0.0
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CursorMovedPayload {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkAreaBounds {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub scale_factor: f64,
}

impl Default for WorkAreaBounds {
    fn default() -> Self {
        Self {
            x: 0,
            y: 0,
            width: 800,
            height: 600,
            scale_factor: 1.0,
        }
    }
}

#[must_use]
pub fn is_point_in_hitbox(x: f64, y: f64, hitbox: &HitboxRect, padding: f64) -> bool {
    if !x.is_finite() || !y.is_finite() || !hitbox.is_valid() {
        return false;
    }

    let safe_padding = if padding.is_finite() && padding > 0.0 {
        padding
    } else {
        0.0
    };

    let min_x = hitbox.x - safe_padding;
    let max_x = hitbox.x + hitbox.width + safe_padding;
    let min_y = hitbox.y - safe_padding;
    let max_y = hitbox.y + hitbox.height + safe_padding;

    x >= min_x && x <= max_x && y >= min_y && y <= max_y
}

#[must_use]
pub fn is_point_in_any_hitbox(
    x: f64,
    y: f64,
    hitboxes: &[HitboxRect],
    padding: f64,
) -> bool {
    hitboxes
        .iter()
        .any(|hitbox| is_point_in_hitbox(x, y, hitbox, padding))
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DisplayOptionDto {
    pub id: String,
    pub label_pt_br: String,
    pub description_pt_br: String,
}

#[derive(Debug, Clone, PartialEq)]
pub struct MonitorDescriptor {
    pub id: String,
    pub display_name: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub scale_factor: f64,
    pub is_primary: bool,
}

#[derive(Debug)]
pub struct OverlayRuntimeState {
    pub hitboxes: Vec<HitboxRect>,
    pub bounds: WorkAreaBounds,
    pub display_target: String,
    pub always_on_top: bool,
    pub padding: f64,
    pub ignore_cursor: bool,
    pub locked_interactive: bool,
    pub focus_mode_paused: bool,
    last_logical_cursor: Option<(f64, f64)>,
}

impl Default for OverlayRuntimeState {
    fn default() -> Self {
        Self {
            hitboxes: Vec::new(),
            bounds: WorkAreaBounds::default(),
            display_target: "all".to_string(),
            always_on_top: true,
            padding: DEFAULT_HITBOX_PADDING,
            ignore_cursor: true,
            locked_interactive: false,
            focus_mode_paused: false,
            last_logical_cursor: None,
        }
    }
}

impl OverlayRuntimeState {
    pub fn set_hitboxes(&mut self, hitboxes: Vec<HitboxRect>) {
        self.hitboxes = hitboxes.into_iter().filter(HitboxRect::is_valid).collect();
    }

    pub fn set_bounds(&mut self, next_bounds: WorkAreaBounds) -> bool {
        let changed = self.bounds != next_bounds;
        self.bounds = next_bounds;
        changed
    }

    pub fn set_display_target(&mut self, target: &str) -> bool {
        let trimmed = target.trim();
        let next = if trimmed.is_empty() { "all" } else { trimmed };
        if self.display_target == next {
            false
        } else {
            self.display_target = next.to_string();
            true
        }
    }

    pub fn set_always_on_top(&mut self, enabled: bool) -> bool {
        if self.always_on_top == enabled {
            false
        } else {
            self.always_on_top = enabled;
            true
        }
    }

    pub fn set_ignore_cursor_explicit(&mut self, ignore: bool) -> bool {
        let changed = self.ignore_cursor != ignore;
        self.ignore_cursor = ignore;
        changed
    }

    pub fn set_locked_interactive(&mut self, locked: bool) -> Option<bool> {
        self.locked_interactive = locked;
        self.recompute_ignore_cursor()
    }

    pub fn set_focus_mode_paused(&mut self, paused: bool) -> Option<bool> {
        self.focus_mode_paused = paused;
        self.recompute_ignore_cursor()
    }

    #[must_use]
    pub fn logical_cursor(&self) -> Option<(f64, f64)> {
        self.last_logical_cursor
    }

    #[must_use]
    pub fn is_focus_mode_paused(&self) -> bool {
        self.focus_mode_paused
    }

    pub fn evaluate_physical_cursor(&mut self, physical_x: f64, physical_y: f64) -> Option<bool> {
        if !physical_x.is_finite() || !physical_y.is_finite() {
            return None;
        }

        let scale = if self.bounds.scale_factor.is_finite() && self.bounds.scale_factor > 0.0 {
            self.bounds.scale_factor
        } else {
            1.0
        };

        let logical_x = (physical_x - f64::from(self.bounds.x)) / scale;
        let logical_y = (physical_y - f64::from(self.bounds.y)) / scale;
        self.last_logical_cursor = Some((logical_x, logical_y));
        self.recompute_ignore_cursor()
    }

    fn recompute_ignore_cursor(&mut self) -> Option<bool> {
        let next_ignore = if self.focus_mode_paused {
            true
        } else if self.locked_interactive {
            false
        } else if let Some((lx, ly)) = self.last_logical_cursor {
            !is_point_in_any_hitbox(lx, ly, &self.hitboxes, self.padding)
        } else {
            true
        };

        if next_ignore != self.ignore_cursor {
            self.ignore_cursor = next_ignore;
            Some(next_ignore)
        } else {
            None
        }
    }
}

#[derive(Default)]
pub struct OverlayState(pub Mutex<OverlayRuntimeState>);

#[must_use]
pub fn compute_virtual_desktop_bounds(
    monitor_rects: &[(i32, i32, u32, u32)],
    scale_factor: f64,
) -> Option<WorkAreaBounds> {
    let valid_rects: Vec<(i32, i32, i32, i32)> = monitor_rects
        .iter()
        .filter_map(|&(x, y, w, h)| {
            if w == 0 || h == 0 {
                return None;
            }
            let right = x.saturating_add(i32::try_from(w).unwrap_or(i32::MAX));
            let bottom = y.saturating_add(i32::try_from(h).unwrap_or(i32::MAX));
            Some((x, y, right, bottom))
        })
        .collect();

    if valid_rects.is_empty() {
        return None;
    }

    let min_x = valid_rects.iter().map(|r| r.0).min()?;
    let min_y = valid_rects.iter().map(|r| r.1).min()?;
    let max_x = valid_rects.iter().map(|r| r.2).max()?;
    let max_y = valid_rects.iter().map(|r| r.3).max()?;

    let width = u32::try_from((max_x - min_x).max(1)).unwrap_or(1);
    let height = u32::try_from((max_y - min_y).max(1)).unwrap_or(1);

    Some(WorkAreaBounds {
        x: min_x,
        y: min_y,
        width,
        height,
        scale_factor: if scale_factor.is_finite() && scale_factor > 0.0 {
            scale_factor
        } else {
            1.0
        },
    })
}

#[must_use]
pub fn build_display_options(monitors: &[MonitorDescriptor]) -> Vec<DisplayOptionDto> {
    let mut options = vec![
        DisplayOptionDto {
            id: "all".to_string(),
            label_pt_br: "Todas as telas".to_string(),
            description_pt_br: if monitors.len() > 1 {
                format!("Área combinada ({} monitores)", monitors.len())
            } else {
                "Área total do sistema".to_string()
            },
        },
        DisplayOptionDto {
            id: "primary".to_string(),
            label_pt_br: "Tela principal".to_string(),
            description_pt_br: monitors
                .iter()
                .find(|m| m.is_primary)
                .map(|m| format!("{} ({}×{})", m.display_name, m.width, m.height))
                .unwrap_or_else(|| "Monitor principal do sistema".to_string()),
        },
    ];

    for (idx, monitor) in monitors.iter().enumerate() {
        let suffix = if monitor.is_primary {
            " · Principal"
        } else {
            ""
        };
        options.push(DisplayOptionDto {
            id: monitor.id.clone(),
            label_pt_br: format!("Tela {} · {}", idx + 1, monitor.display_name),
            description_pt_br: format!("{}×{}{}", monitor.width, monitor.height, suffix),
        });
    }

    options
}

#[must_use]
pub fn resolve_target_bounds(
    monitors: &[MonitorDescriptor],
    target: &str,
    fallback_scale: f64,
) -> Option<WorkAreaBounds> {
    if monitors.is_empty() {
        return None;
    }

    let trimmed = target.trim();
    if trimmed.is_empty() || trimmed == "all" {
        let rects: Vec<(i32, i32, u32, u32)> = monitors
            .iter()
            .map(|m| (m.x, m.y, m.width, m.height))
            .collect();
        let scale = monitors
            .iter()
            .find(|m| m.is_primary)
            .map(|m| m.scale_factor)
            .unwrap_or(fallback_scale);
        return compute_virtual_desktop_bounds(&rects, scale);
    }

    if trimmed == "primary" {
        if let Some(primary) = monitors.iter().find(|m| m.is_primary).or_else(|| monitors.first()) {
            return compute_virtual_desktop_bounds(
                &[(primary.x, primary.y, primary.width, primary.height)],
                primary.scale_factor,
            );
        }
    }

    if let Some(matched) = monitors.iter().find(|m| m.id == trimmed) {
        return compute_virtual_desktop_bounds(
            &[(matched.x, matched.y, matched.width, matched.height)],
            matched.scale_factor,
        );
    }

    // Fallback when a previously selected monitor is disconnected
    let rects: Vec<(i32, i32, u32, u32)> = monitors
        .iter()
        .map(|m| (m.x, m.y, m.width, m.height))
        .collect();
    compute_virtual_desktop_bounds(&rects, fallback_scale)
}

pub fn collect_monitor_descriptors<R: Runtime>(
    window: &WebviewWindow<R>,
) -> Result<(Vec<MonitorDescriptor>, f64), String> {
    let primary = window
        .primary_monitor()
        .map_err(|err| format!("failed to query primary monitor: {err}"))?
        .or_else(|| window.current_monitor().ok().flatten());

    let primary_key = primary.as_ref().map(|m| {
        let p = m.position();
        let s = m.size();
        (m.name().cloned(), p.x, p.y, s.width, s.height)
    });

    let fallback_scale = primary
        .as_ref()
        .map(|m| m.scale_factor())
        .or_else(|| window.scale_factor().ok())
        .unwrap_or(1.0);

    let mut monitors: Vec<MonitorDescriptor> = window
        .available_monitors()
        .map_err(|err| format!("failed to enumerate monitors: {err}"))?
        .into_iter()
        .enumerate()
        .map(|(idx, m)| {
            let pos = m.position();
            let size = m.size();
            let raw_name = m.name().cloned();
            let id = raw_name
                .clone()
                .filter(|n| !n.trim().is_empty())
                .unwrap_or_else(|| format!("monitor:{idx}"));
            let display_name = raw_name
                .filter(|n| !n.trim().is_empty())
                .unwrap_or_else(|| format!("Monitor {}", idx + 1));
            let is_primary = primary_key.as_ref().is_some_and(|pk| {
                pk.1 == pos.x && pk.2 == pos.y && pk.3 == size.width && pk.4 == size.height
            });
            MonitorDescriptor {
                id,
                display_name,
                x: pos.x,
                y: pos.y,
                width: size.width,
                height: size.height,
                scale_factor: m.scale_factor(),
                is_primary,
            }
        })
        .collect();

    if monitors.is_empty() {
        if let Some(m) = primary {
            let pos = m.position();
            let size = m.size();
            let id = m
                .name()
                .cloned()
                .filter(|n| !n.trim().is_empty())
                .unwrap_or_else(|| "monitor:0".to_string());
            let display_name = m
                .name()
                .cloned()
                .filter(|n| !n.trim().is_empty())
                .unwrap_or_else(|| "Monitor 1".to_string());
            monitors.push(MonitorDescriptor {
                id,
                display_name,
                x: pos.x,
                y: pos.y,
                width: size.width,
                height: size.height,
                scale_factor: m.scale_factor(),
                is_primary: true,
            });
        }
    }

    Ok((monitors, fallback_scale))
}

pub fn enumerate_display_options<R: Runtime>(
    window: &WebviewWindow<R>,
) -> Result<Vec<DisplayOptionDto>, String> {
    let (monitors, _) = collect_monitor_descriptors(window)?;
    Ok(build_display_options(&monitors))
}

pub fn sync_window_to_primary_work_area<R: Runtime>(
    window: &WebviewWindow<R>,
    state: &OverlayState,
) -> Result<Option<WorkAreaBounds>, String> {
    let (monitors, fallback_scale) = collect_monitor_descriptors(window)?;
    let target = {
        let guard = state
            .0
            .lock()
            .map_err(|_| "overlay state lock poisoned".to_string())?;
        guard.display_target.clone()
    };

    let Some(next_bounds) = resolve_target_bounds(&monitors, &target, fallback_scale) else {
        return Ok(None);
    };

    let changed = {
        let mut guard = state
            .0
            .lock()
            .map_err(|_| "overlay state lock poisoned".to_string())?;
        guard.set_bounds(next_bounds)
    };

    if changed {
        window
            .set_position(Position::Physical(PhysicalPosition::new(
                next_bounds.x,
                next_bounds.y,
            )))
            .map_err(|err| format!("failed to position overlay window: {err}"))?;
        window
            .set_size(Size::Physical(PhysicalSize::new(
                next_bounds.width,
                next_bounds.height,
            )))
            .map_err(|err| format!("failed to resize overlay window: {err}"))?;
        let _ = window.emit("overlay://bounds-changed", next_bounds);
    }

    Ok(Some(next_bounds))
}

#[cfg(target_os = "linux")]
fn apply_linux_input_shape_on_main<R: Runtime>(
    gtk_win: &gtk::ApplicationWindow,
    focus_paused: bool,
    locked_interactive: bool,
    hitboxes: &[HitboxRect],
    padding: f64,
    _bounds: WorkAreaBounds,
) {
    use gtk::prelude::*;

    if focus_paused {
        let empty = gtk::cairo::Region::create();
        gtk_win.input_shape_combine_region(Some(&empty));
        return;
    }

    if locked_interactive {
        gtk_win.input_shape_combine_region(None);
        return;
    }

    let region = gtk::cairo::Region::create();
    let safe_pad = if padding.is_finite() && padding > 0.0 {
        padding
    } else {
        0.0
    };

    for hitbox in hitboxes {
        if !hitbox.is_valid() {
            continue;
        }
        let rx = (hitbox.x - safe_pad).floor() as i32;
        let ry = (hitbox.y - safe_pad).floor() as i32;
        let rw = (hitbox.width + safe_pad * 2.0).ceil().max(1.0) as i32;
        let rh = (hitbox.height + safe_pad * 2.0).ceil().max(1.0) as i32;
        let _ = region.union_rectangle(&gtk::cairo::RectangleInt::new(rx, ry, rw, rh));
    }

    gtk_win.input_shape_combine_region(Some(&region));
}

pub fn sync_click_through_region<R: Runtime>(
    window: &WebviewWindow<R>,
    state: &OverlayState,
    fallback_ignore: Option<bool>,
) {
    #[cfg(target_os = "linux")]
    {
        let (focus_paused, locked_interactive, hitboxes, padding, bounds) = {
            let Ok(guard) = state.0.lock() else {
                return;
            };
            (
                guard.focus_mode_paused,
                guard.locked_interactive,
                guard.hitboxes.clone(),
                guard.padding,
                guard.bounds,
            )
        };
        let handle = window.app_handle().clone();
        let _ = window.app_handle().run_on_main_thread(move || {
            if let Some(main_win) = handle.get_webview_window("main") {
                if let Ok(gtk_win) = main_win.gtk_window() {
                    apply_linux_input_shape_on_main::<R>(
                        &gtk_win,
                        focus_paused,
                        locked_interactive,
                        &hitboxes,
                        padding,
                        bounds,
                    );
                }
            }
        });
        let _ = fallback_ignore;
    }

    #[cfg(not(target_os = "linux"))]
    {
        let _ = state;
        if let Some(ignore) = fallback_ignore {
            let _ = window.set_ignore_cursor_events(ignore);
        }
    }
}

#[cfg(target_os = "linux")]
fn configure_linux_overlay_window<R: Runtime>(window: &WebviewWindow<R>, always_on_top: bool) {
    use gdk::prelude::*;
    use gtk::prelude::*;

    if let Ok(gtk_win) = window.gtk_window() {
        gtk_win.set_decorated(false);
        gtk_win.set_keep_above(always_on_top);
        gtk_win.set_keep_below(!always_on_top);
        gtk_win.set_accept_focus(false);
        gtk_win.set_skip_taskbar_hint(true);
        gtk_win.set_skip_pager_hint(true);
        gtk_win.set_resizable(true);
        gtk_win.stick();
        gtk_win.realize();
        if let Some(gdk_win) = gtk_win.window() {
            if matches!(gdk_win.display().backend(), gdk::Backend::X11) {
                gdk_win.set_override_redirect(always_on_top);
                if always_on_top {
                    gdk_win.raise();
                } else {
                    gdk_win.lower();
                }
            }
        }
    }
}

pub fn apply_always_on_top<R: Runtime>(
    window: &WebviewWindow<R>,
    state: &OverlayState,
    always_on_top: bool,
) {
    let _ = window.set_always_on_top(always_on_top);
    #[cfg(target_os = "linux")]
    {
        use gdk::prelude::*;
        use gtk::prelude::*;
        let bounds = state.0.lock().map(|g| g.bounds).unwrap_or_default();
        if let Ok(gtk_win) = window.gtk_window() {
            if let Some(gdk_win) = gtk_win.window() {
                if matches!(gdk_win.display().backend(), gdk::Backend::X11) {
                    gtk_win.hide();
                    gdk_win.set_override_redirect(always_on_top);
                    gtk_win.set_keep_above(always_on_top);
                    gtk_win.set_keep_below(!always_on_top);
                    if always_on_top {
                        let scale = if bounds.scale_factor.is_finite() && bounds.scale_factor > 0.0
                        {
                            bounds.scale_factor
                        } else {
                            1.0
                        };
                        let lw = (f64::from(bounds.width) / scale).round().max(1.0) as i32;
                        let lh = (f64::from(bounds.height) / scale).round().max(1.0) as i32;
                        let lx = (f64::from(bounds.x) / scale).round() as i32;
                        let ly = (f64::from(bounds.y) / scale).round() as i32;
                        gtk_win.move_(lx, ly);
                        gtk_win.resize(lw, lh);
                    }
                    gtk_win.show_all();
                    if always_on_top {
                        gdk_win.raise();
                    } else {
                        gdk_win.lower();
                    }
                }
            } else {
                gtk_win.set_keep_above(always_on_top);
                gtk_win.set_keep_below(!always_on_top);
            }
        }
        sync_click_through_region(window, state, None);
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = state;
    }
}

pub fn configure_overlay_window<R: Runtime>(
    window: &WebviewWindow<R>,
    state: &OverlayState,
) -> Result<(), String> {
    let always_on_top = state
        .0
        .lock()
        .map(|guard| guard.always_on_top)
        .unwrap_or(true);

    let _ = window.set_always_on_top(always_on_top);
    let _ = window.set_skip_taskbar(true);
    let _ = window.set_focusable(false);

    #[cfg(target_os = "linux")]
    configure_linux_overlay_window(window, always_on_top);

    let _ = sync_window_to_primary_work_area(window, state)?;
    window
        .show()
        .map_err(|err| format!("failed to show overlay window: {err}"))?;

    // Must run after `show()` so GTK/tao has realized the underlying GDK window on Linux.
    #[cfg(not(target_os = "linux"))]
    window
        .set_ignore_cursor_events(true)
        .map_err(|err| format!("failed to initialize click-through mode: {err}"))?;

    sync_click_through_region(window, state, Some(true));

    Ok(())
}

pub fn spawn_cursor_tracker<R: Runtime>(app: tauri::AppHandle<R>) {
    let _ = std::thread::Builder::new()
        .name("overlay-cursor-tracker".to_string())
        .spawn(move || {
            let mut ticks: u32 = 0;
            let mut last_emitted_cursor: Option<(f64, f64)> = None;

            loop {
                std::thread::sleep(CURSOR_POLL_INTERVAL);

                let Some(window) = app.get_webview_window("main") else {
                    break;
                };

                let state = app.state::<OverlayState>();

                ticks = ticks.wrapping_add(1);
                if ticks % BOUNDS_RESYNC_TICKS == 0 {
                    let _ = sync_window_to_primary_work_area(&window, &state);
                    #[cfg(target_os = "linux")]
                    {
                        let keep_on_top = state
                            .0
                            .lock()
                            .map(|guard| guard.always_on_top)
                            .unwrap_or(true);
                        if keep_on_top {
                            let handle = app.clone();
                            let _ = app.run_on_main_thread(move || {
                                use gdk::prelude::*;
                                use gtk::prelude::*;
                                if let Some(main_win) = handle.get_webview_window("main") {
                                    if let Ok(gtk_win) = main_win.gtk_window() {
                                        if let Some(gdk_win) = gtk_win.window() {
                                            if matches!(
                                                gdk_win.display().backend(),
                                                gdk::Backend::X11
                                            ) {
                                                gdk_win.raise();
                                            }
                                        }
                                    }
                                }
                            });
                        }
                    }
                }

                if let Ok(cursor) = window.cursor_position() {
                    let (next_ignore, logical_cursor, focus_paused) = {
                        let Ok(mut guard) = state.0.lock() else {
                            continue;
                        };
                        let next_ignore = guard.evaluate_physical_cursor(cursor.x, cursor.y);
                        (
                            next_ignore,
                            guard.logical_cursor(),
                            guard.is_focus_mode_paused(),
                        )
                    };

                    #[cfg(not(target_os = "linux"))]
                    if let Some(ignore) = next_ignore {
                        let _ = window.set_ignore_cursor_events(ignore);
                    }
                    #[cfg(target_os = "linux")]
                    let _ = next_ignore;

                    if !focus_paused {
                        if let Some((lx, ly)) = logical_cursor {
                            let moved_enough = match last_emitted_cursor {
                                Some((px, py)) => {
                                    (lx - px).abs() >= 1.0 || (ly - py).abs() >= 1.0
                                }
                                None => true,
                            };
                            if moved_enough {
                                last_emitted_cursor = Some((lx, ly));
                                let _ = window.emit(
                                    "overlay://cursor-moved",
                                    CursorMovedPayload { x: lx, y: ly },
                                );
                            }
                        }
                    }
                }
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hitbox_contains_points_with_padding_and_rejects_outside() {
        let box_rect = HitboxRect {
            x: 100.0,
            y: 150.0,
            width: 120.0,
            height: 80.0,
        };

        assert!(is_point_in_hitbox(150.0, 180.0, &box_rect, 0.0));
        assert!(!is_point_in_hitbox(95.0, 180.0, &box_rect, 0.0));
        assert!(is_point_in_hitbox(95.0, 180.0, &box_rect, 10.0));
        assert!(!is_point_in_hitbox(235.0, 180.0, &box_rect, 10.0));
    }

    #[test]
    fn rejects_invalid_hitboxes_and_non_finite_coordinates() {
        let zero_box = HitboxRect {
            x: 0.0,
            y: 0.0,
            width: 0.0,
            height: 50.0,
        };
        assert!(!zero_box.is_valid());
        assert!(!is_point_in_hitbox(0.0, 10.0, &zero_box, 10.0));
        assert!(!is_point_in_hitbox(
            f64::NAN,
            10.0,
            &HitboxRect {
                x: 0.0,
                y: 0.0,
                width: 50.0,
                height: 50.0
            },
            0.0
        ));
    }

    #[test]
    fn overlay_state_toggles_click_through_across_dpi_and_work_area_origin() {
        let mut state = OverlayRuntimeState::default();
        state.set_bounds(WorkAreaBounds {
            x: 100,
            y: 40,
            width: 1920,
            height: 1040,
            scale_factor: 2.0,
        });
        state.set_hitboxes(vec![HitboxRect {
            x: 200.0,
            y: 300.0,
            width: 100.0,
            height: 80.0,
        }]);

        // Outside hitbox: (100 + 50*2, 40 + 50*2) = (200, 140) -> logical (50, 50)
        assert_eq!(state.evaluate_physical_cursor(200.0, 140.0), None);
        assert!(state.ignore_cursor);

        // Inside hitbox: (100 + 250*2, 40 + 340*2) = (600, 720) -> logical (250, 340)
        assert_eq!(state.evaluate_physical_cursor(600.0, 720.0), Some(false));
        assert!(!state.ignore_cursor);

        // Still inside -> no redundant event toggle
        assert_eq!(state.evaluate_physical_cursor(610.0, 720.0), None);

        // Leaves hitbox -> back to click-through
        assert_eq!(state.evaluate_physical_cursor(200.0, 140.0), Some(true));
        assert!(state.ignore_cursor);
    }

    #[test]
    fn interactive_lock_and_focus_mode_override_hitbox_testing() {
        let mut state = OverlayRuntimeState::default();
        state.set_hitboxes(vec![HitboxRect {
            x: 10.0,
            y: 10.0,
            width: 50.0,
            height: 50.0,
        }]);

        // Cursor outside, then drag lock engaged
        assert_eq!(state.evaluate_physical_cursor(400.0, 400.0), None);
        assert_eq!(state.set_locked_interactive(true), Some(false));
        assert!(!state.ignore_cursor);

        // Focus mode pauses everything and forces click-through
        assert_eq!(state.set_focus_mode_paused(true), Some(true));
        assert!(state.ignore_cursor);
        assert_eq!(state.evaluate_physical_cursor(25.0, 25.0), None);
        assert!(state.ignore_cursor);
    }

    #[test]
    fn computes_virtual_desktop_union_across_multiple_monitors() {
        let bounds = compute_virtual_desktop_bounds(
            &[(0, 216, 1536, 864), (1536, 0, 1920, 1080)],
            1.0,
        )
        .expect("should compute union bounds");
        assert_eq!(
            bounds,
            WorkAreaBounds {
                x: 0,
                y: 0,
                width: 3456,
                height: 1080,
                scale_factor: 1.0,
            }
        );
    }

    #[test]
    fn resolves_target_bounds_for_all_primary_and_specific_monitors() {
        let monitors = vec![
            MonitorDescriptor {
                id: "eDP-1".to_string(),
                display_name: "eDP-1".to_string(),
                x: 0,
                y: 216,
                width: 1536,
                height: 864,
                scale_factor: 1.0,
                is_primary: false,
            },
            MonitorDescriptor {
                id: "HDMI-A-1".to_string(),
                display_name: "HDMI-A-1".to_string(),
                x: 1536,
                y: 0,
                width: 1920,
                height: 1080,
                scale_factor: 1.0,
                is_primary: true,
            },
        ];

        let all = resolve_target_bounds(&monitors, "all", 1.0).expect("all");
        assert_eq!(all.width, 3456);
        assert_eq!(all.height, 1080);

        let primary = resolve_target_bounds(&monitors, "primary", 1.0).expect("primary");
        assert_eq!(primary.x, 1536);
        assert_eq!(primary.width, 1920);

        let laptop = resolve_target_bounds(&monitors, "eDP-1", 1.0).expect("eDP-1");
        assert_eq!(laptop.x, 0);
        assert_eq!(laptop.y, 216);
        assert_eq!(laptop.width, 1536);

        let options = build_display_options(&monitors);
        assert_eq!(options.len(), 4);
        assert_eq!(options[0].id, "all");
        assert_eq!(options[2].id, "eDP-1");
    }
}

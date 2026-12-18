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

#[derive(Debug)]
pub struct OverlayRuntimeState {
    pub hitboxes: Vec<HitboxRect>,
    pub bounds: WorkAreaBounds,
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

pub fn sync_window_to_primary_work_area<R: Runtime>(
    window: &WebviewWindow<R>,
    state: &OverlayState,
) -> Result<Option<WorkAreaBounds>, String> {
    let monitor = window
        .primary_monitor()
        .map_err(|err| format!("failed to query primary monitor: {err}"))?
        .or_else(|| window.current_monitor().ok().flatten());

    let Some(monitor) = monitor else {
        return Ok(None);
    };

    let work_area = monitor.work_area();
    let scale_factor = monitor.scale_factor();

    let next_bounds = WorkAreaBounds {
        x: work_area.position.x,
        y: work_area.position.y,
        width: work_area.size.width.max(1),
        height: work_area.size.height.max(1),
        scale_factor: if scale_factor.is_finite() && scale_factor > 0.0 {
            scale_factor
        } else {
            1.0
        },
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

pub fn configure_overlay_window<R: Runtime>(
    window: &WebviewWindow<R>,
    state: &OverlayState,
) -> Result<(), String> {
    let _ = window.set_always_on_top(true);
    let _ = window.set_skip_taskbar(true);
    let _ = window.set_focusable(false);

    window
        .set_ignore_cursor_events(true)
        .map_err(|err| format!("failed to initialize click-through mode: {err}"))?;

    let _ = sync_window_to_primary_work_area(window, state)?;
    window
        .show()
        .map_err(|err| format!("failed to show overlay window: {err}"))?;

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

                    if let Some(ignore) = next_ignore {
                        let _ = window.set_ignore_cursor_events(ignore);
                    }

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
}

use crate::overlay::WorkAreaBounds;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveWindowRect {
    pub id: u64,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub is_maximized: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct RawWindowRect {
    pub hwnd: u64,
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
    pub is_visible: bool,
    pub is_minimized: bool,
    pub is_maximized: bool,
}

#[must_use]
pub fn normalize_window_rect(
    raw: RawWindowRect,
    self_hwnd: Option<u64>,
    bounds: WorkAreaBounds,
) -> Option<ActiveWindowRect> {
    if raw.hwnd == 0 || Some(raw.hwnd) == self_hwnd {
        return None;
    }

    if !raw.is_visible || raw.is_minimized {
        return None;
    }

    let raw_width = i64::from(raw.right) - i64::from(raw.left);
    let raw_height = i64::from(raw.bottom) - i64::from(raw.top);
    if raw_width <= 0 || raw_height <= 0 {
        return None;
    }

    let scale = if bounds.scale_factor.is_finite() && bounds.scale_factor > 0.0 {
        bounds.scale_factor
    } else {
        1.0
    };

    let x = (f64::from(raw.left) - f64::from(bounds.x)) / scale;
    let y = (f64::from(raw.top) - f64::from(bounds.y)) / scale;
    let width = (raw_width as f64) / scale;
    let height = (raw_height as f64) / scale;

    if !x.is_finite() || !y.is_finite() || !width.is_finite() || !height.is_finite() {
        return None;
    }

    Some(ActiveWindowRect {
        id: raw.hwnd,
        x,
        y,
        width,
        height,
        is_maximized: raw.is_maximized,
    })
}

#[cfg(target_os = "windows")]
mod win32 {
    use super::RawWindowRect;

    #[repr(C)]
    struct Rect {
        left: i32,
        top: i32,
        right: i32,
        bottom: i32,
    }

    #[link(name = "user32")]
    extern "system" {
        fn GetForegroundWindow() -> isize;
        fn GetWindowRect(hwnd: isize, lp_rect: *mut Rect) -> i32;
        fn IsWindowVisible(hwnd: isize) -> i32;
        fn IsIconic(hwnd: isize) -> i32;
        fn IsZoomed(hwnd: isize) -> i32;
    }

    pub(super) fn query_foreground_window() -> Option<RawWindowRect> {
        // SAFETY: Read-only Win32 user32 queries on the active foreground HWND;
        // GetWindowRect writes into a valid stack-allocated Rect.
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd == 0 {
                return None;
            }

            let is_visible = IsWindowVisible(hwnd) != 0;
            let is_minimized = IsIconic(hwnd) != 0;
            let is_maximized = IsZoomed(hwnd) != 0;

            let mut rect = Rect {
                left: 0,
                top: 0,
                right: 0,
                bottom: 0,
            };

            if GetWindowRect(hwnd, &mut rect) == 0 {
                return None;
            }

            Some(RawWindowRect {
                hwnd: hwnd as usize as u64,
                left: rect.left,
                top: rect.top,
                right: rect.right,
                bottom: rect.bottom,
                is_visible,
                is_minimized,
                is_maximized,
            })
        }
    }
}

#[must_use]
pub fn query_active_window_rect(
    self_hwnd: Option<u64>,
    bounds: WorkAreaBounds,
) -> Option<ActiveWindowRect> {
    #[cfg(target_os = "windows")]
    {
        let raw = win32::query_foreground_window()?;
        normalize_window_rect(raw, self_hwnd, bounds)
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = (self_hwnd, bounds);
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_bounds() -> WorkAreaBounds {
        WorkAreaBounds {
            x: 100,
            y: 40,
            width: 1920,
            height: 1040,
            scale_factor: 2.0,
        }
    }

    #[test]
    fn converts_physical_foreground_rect_to_logical_overlay_coordinates() {
        let raw = RawWindowRect {
            hwnd: 42,
            left: 300,
            top: 280,
            right: 1500,
            bottom: 1080,
            is_visible: true,
            is_minimized: false,
            is_maximized: false,
        };

        let rect = normalize_window_rect(raw, Some(7), sample_bounds());
        assert_eq!(
            rect,
            Some(ActiveWindowRect {
                id: 42,
                x: 100.0,
                y: 120.0,
                width: 600.0,
                height: 400.0,
                is_maximized: false,
            })
        );
    }

    #[test]
    fn ignores_pet_own_window_minimized_invisible_and_invalid_rects() {
        let bounds = sample_bounds();

        let self_win = RawWindowRect {
            hwnd: 7,
            left: 100,
            top: 40,
            right: 900,
            bottom: 640,
            is_visible: true,
            is_minimized: false,
            is_maximized: false,
        };
        assert_eq!(normalize_window_rect(self_win, Some(7), bounds), None);

        let minimized = RawWindowRect {
            hwnd: 42,
            is_minimized: true,
            ..self_win
        };
        assert_eq!(normalize_window_rect(minimized, Some(7), bounds), None);

        let invisible = RawWindowRect {
            hwnd: 42,
            is_visible: false,
            ..self_win
        };
        assert_eq!(normalize_window_rect(invisible, Some(7), bounds), None);

        let empty = RawWindowRect {
            hwnd: 42,
            left: 500,
            right: 500,
            ..self_win
        };
        assert_eq!(normalize_window_rect(empty, Some(7), bounds), None);
    }

    #[test]
    fn preserves_maximized_flag_and_defaults_invalid_scale_factor() {
        let raw = RawWindowRect {
            hwnd: 99,
            left: 0,
            top: 0,
            right: 1280,
            bottom: 720,
            is_visible: true,
            is_minimized: false,
            is_maximized: true,
        };

        let bounds = WorkAreaBounds {
            x: 0,
            y: 0,
            width: 1280,
            height: 720,
            scale_factor: 0.0,
        };

        let rect = normalize_window_rect(raw, Some(7), bounds);
        assert_eq!(
            rect,
            Some(ActiveWindowRect {
                id: 99,
                x: 0.0,
                y: 0.0,
                width: 1280.0,
                height: 720.0,
                is_maximized: true,
            })
        );
    }

    #[cfg(not(target_os = "windows"))]
    #[test]
    fn returns_none_safely_on_unsupported_platforms() {
        assert_eq!(query_active_window_rect(Some(7), sample_bounds()), None);
    }
}

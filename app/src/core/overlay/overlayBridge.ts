import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { ActiveWindowRect } from "../motion/index.ts";
import type { HitboxRect, Point, WorkAreaBounds } from "./clickThrough.ts";

export interface OverlayBridge {
  setIgnoreCursorEvents(ignore: boolean): Promise<void>;
  updateHitboxes(hitboxes: readonly HitboxRect[]): Promise<void>;
  setInteractiveLock(locked: boolean): Promise<void>;
  syncBounds(): Promise<WorkAreaBounds | null>;
  getActiveWindowRect(): Promise<ActiveWindowRect | null>;
  onBoundsChanged(handler: (bounds: WorkAreaBounds) => void): Promise<UnlistenFn>;
  onCursorMoved(handler: (point: Point) => void): Promise<UnlistenFn>;
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export class TauriOverlayBridge implements OverlayBridge {
  async setIgnoreCursorEvents(ignore: boolean): Promise<void> {
    await invoke("set_ignore_cursor_events", { ignore });
  }

  async updateHitboxes(hitboxes: readonly HitboxRect[]): Promise<void> {
    await invoke("update_hitboxes", { hitboxes });
  }

  async setInteractiveLock(locked: boolean): Promise<void> {
    await invoke("set_interactive_lock", { locked });
  }

  async syncBounds(): Promise<WorkAreaBounds | null> {
    return invoke<WorkAreaBounds | null>("sync_overlay_bounds");
  }

  async getActiveWindowRect(): Promise<ActiveWindowRect | null> {
    return invoke<ActiveWindowRect | null>("get_active_window_rect");
  }

  async onBoundsChanged(handler: (bounds: WorkAreaBounds) => void): Promise<UnlistenFn> {
    return listen<WorkAreaBounds>("overlay://bounds-changed", (event) => {
      handler(event.payload);
    });
  }

  async onCursorMoved(handler: (point: Point) => void): Promise<UnlistenFn> {
    return listen<Point>("overlay://cursor-moved", (event) => {
      handler(event.payload);
    });
  }
}

export class BrowserFallbackOverlayBridge implements OverlayBridge {
  async setIgnoreCursorEvents(_ignore: boolean): Promise<void> {}

  async updateHitboxes(_hitboxes: readonly HitboxRect[]): Promise<void> {}

  async setInteractiveLock(_locked: boolean): Promise<void> {}

  async syncBounds(): Promise<WorkAreaBounds | null> {
    if (typeof window === "undefined") {
      return null;
    }
    return {
      x: 0,
      y: 0,
      width: window.innerWidth,
      height: window.innerHeight,
      scaleFactor: window.devicePixelRatio || 1,
    };
  }

  async getActiveWindowRect(): Promise<ActiveWindowRect | null> {
    return null;
  }

  async onBoundsChanged(_handler: (bounds: WorkAreaBounds) => void): Promise<UnlistenFn> {
    return () => {};
  }

  async onCursorMoved(_handler: (point: Point) => void): Promise<UnlistenFn> {
    return () => {};
  }
}

export function createOverlayBridge(): OverlayBridge {
  return isTauriRuntime() ? new TauriOverlayBridge() : new BrowserFallbackOverlayBridge();
}

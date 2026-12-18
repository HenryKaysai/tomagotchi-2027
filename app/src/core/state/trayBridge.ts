import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { isTauriRuntime } from "../overlay/overlayBridge.ts";
import type { ChaosLevel } from "../storage/petProfile.ts";

export interface TrayAppStatePayload {
  focusMode: boolean;
  chaosLevel: ChaosLevel;
}

export interface FocusModeEventPayload {
  focusMode: boolean;
}

export interface ChaosLevelEventPayload {
  chaosLevel: ChaosLevel;
}

export interface TrayBridge {
  getAppState(): Promise<TrayAppStatePayload>;
  setFocusMode(focusMode: boolean): Promise<boolean>;
  setChaosLevel(chaosLevel: ChaosLevel): Promise<ChaosLevel>;
  onFocusModeChanged(handler: (focusMode: boolean) => void): Promise<UnlistenFn>;
  onChaosLevelChanged(handler: (chaosLevel: ChaosLevel) => void): Promise<UnlistenFn>;
  onFeedTreatRequested(handler: () => void): Promise<UnlistenFn>;
}

export class TauriTrayBridge implements TrayBridge {
  async getAppState(): Promise<TrayAppStatePayload> {
    return invoke<TrayAppStatePayload>("get_app_state");
  }

  async setFocusMode(focusMode: boolean): Promise<boolean> {
    return invoke<boolean>("set_focus_mode", { focusMode });
  }

  async setChaosLevel(chaosLevel: ChaosLevel): Promise<ChaosLevel> {
    return invoke<ChaosLevel>("set_chaos_level", { chaosLevel });
  }

  async onFocusModeChanged(handler: (focusMode: boolean) => void): Promise<UnlistenFn> {
    return listen<FocusModeEventPayload>("tray://focus-mode-changed", (event) => {
      handler(event.payload.focusMode);
    });
  }

  async onChaosLevelChanged(handler: (chaosLevel: ChaosLevel) => void): Promise<UnlistenFn> {
    return listen<ChaosLevelEventPayload>("tray://chaos-level-changed", (event) => {
      handler(event.payload.chaosLevel);
    });
  }

  async onFeedTreatRequested(handler: () => void): Promise<UnlistenFn> {
    return listen("tray://feed-treat-requested", () => {
      handler();
    });
  }
}

export class BrowserFallbackTrayBridge implements TrayBridge {
  private focusMode = false;
  private chaosLevel: ChaosLevel = "normal";

  async getAppState(): Promise<TrayAppStatePayload> {
    return {
      focusMode: this.focusMode,
      chaosLevel: this.chaosLevel,
    };
  }

  async setFocusMode(focusMode: boolean): Promise<boolean> {
    this.focusMode = focusMode;
    return this.focusMode;
  }

  async setChaosLevel(chaosLevel: ChaosLevel): Promise<ChaosLevel> {
    this.chaosLevel = chaosLevel;
    return this.chaosLevel;
  }

  async onFocusModeChanged(_handler: (focusMode: boolean) => void): Promise<UnlistenFn> {
    return () => {};
  }

  async onChaosLevelChanged(_handler: (chaosLevel: ChaosLevel) => void): Promise<UnlistenFn> {
    return () => {};
  }

  async onFeedTreatRequested(_handler: () => void): Promise<UnlistenFn> {
    return () => {};
  }
}

export function createTrayBridge(): TrayBridge {
  return isTauriRuntime() ? new TauriTrayBridge() : new BrowserFallbackTrayBridge();
}

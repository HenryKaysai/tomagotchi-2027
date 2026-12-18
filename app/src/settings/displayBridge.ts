import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "../core/overlay/overlayBridge.ts";

export interface DisplayOption {
  id: string;
  labelPtBr: string;
  descriptionPtBr: string;
}

export interface DisplayBridge {
  listDisplays(): Promise<readonly DisplayOption[]>;
}

export const DEFAULT_DISPLAY_OPTIONS: readonly DisplayOption[] = Object.freeze([
  Object.freeze({
    id: "all",
    labelPtBr: "Todas as telas",
    descriptionPtBr: "Área total do sistema",
  }),
  Object.freeze({
    id: "primary",
    labelPtBr: "Tela principal",
    descriptionPtBr: "Monitor principal do sistema",
  }),
]);

export class TauriDisplayBridge implements DisplayBridge {
  async listDisplays(): Promise<readonly DisplayOption[]> {
    try {
      const options = await invoke<DisplayOption[]>("list_available_displays");
      if (Array.isArray(options) && options.length > 0) {
        return options;
      }
    } catch {
      // Fallback to default display options if command fails.
    }
    return DEFAULT_DISPLAY_OPTIONS;
  }
}

export class BrowserFallbackDisplayBridge implements DisplayBridge {
  async listDisplays(): Promise<readonly DisplayOption[]> {
    return DEFAULT_DISPLAY_OPTIONS;
  }
}

export function createDisplayBridge(): DisplayBridge {
  return isTauriRuntime() ? new TauriDisplayBridge() : new BrowserFallbackDisplayBridge();
}

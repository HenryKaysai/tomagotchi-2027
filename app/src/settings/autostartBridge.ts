import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "../core/overlay/overlayBridge.ts";

export interface AutostartStatusResult {
  enabled: boolean;
  errorMessage: string | null;
}

export interface AutostartUpdateResult {
  enabled: boolean;
  errorMessage: string | null;
}

export interface AutostartBridge {
  getEnabled(): Promise<AutostartStatusResult>;
  setEnabled(enabled: boolean): Promise<AutostartUpdateResult>;
}

const GENERIC_AUTOSTART_ERROR_PT_BR =
  "Não foi possível configurar o início automático neste sistema.";

export class TauriAutostartBridge implements AutostartBridge {
  private readonly invokeFn: <T>(command: string, args?: Record<string, unknown>) => Promise<T>;

  constructor(
    invokeFn: <T>(command: string, args?: Record<string, unknown>) => Promise<T> = invoke,
  ) {
    this.invokeFn = invokeFn;
  }

  async getEnabled(): Promise<AutostartStatusResult> {
    try {
      return await this.invokeFn<AutostartStatusResult>("get_autostart_enabled");
    } catch {
      return {
        enabled: false,
        errorMessage: "Não foi possível verificar o início automático neste sistema.",
      };
    }
  }

  async setEnabled(enabled: boolean): Promise<AutostartUpdateResult> {
    try {
      return await this.invokeFn<AutostartUpdateResult>("set_autostart_enabled", { enabled });
    } catch {
      return {
        enabled: false,
        errorMessage: GENERIC_AUTOSTART_ERROR_PT_BR,
      };
    }
  }
}

export class BrowserFallbackAutostartBridge implements AutostartBridge {
  private enabled: boolean;

  constructor(initialEnabled = false) {
    this.enabled = initialEnabled;
  }

  async getEnabled(): Promise<AutostartStatusResult> {
    return {
      enabled: this.enabled,
      errorMessage: null,
    };
  }

  async setEnabled(enabled: boolean): Promise<AutostartUpdateResult> {
    this.enabled = enabled;
    return {
      enabled: this.enabled,
      errorMessage: null,
    };
  }
}

export function createAutostartBridge(initialEnabled = false): AutostartBridge {
  return isTauriRuntime()
    ? new TauriAutostartBridge()
    : new BrowserFallbackAutostartBridge(initialEnabled);
}

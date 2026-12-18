import type { ChaosLevel } from "../core/storage/petProfile.ts";

export interface ChaosQuickMenuCallbacks {
  onFeedTreat?: (() => void) | undefined;
  onSelectChaosLevel: (level: ChaosLevel) => void;
  onToggleFocusMode: () => void;
  onOpenSettings?: (() => void) | undefined;
  onVisibilityChange?: ((open: boolean) => void) | undefined;
}

const CHAOS_OPTIONS: ReadonlyArray<{ level: ChaosLevel; label: string }> = [
  { level: "calm", label: "Calmo" },
  { level: "normal", label: "Normal" },
  { level: "mischievous", label: "Travesso" },
];

export class ChaosQuickMenu {
  private readonly callbacks: ChaosQuickMenuCallbacks;
  private readonly container: HTMLDivElement;
  private readonly chaosButtons = new Map<ChaosLevel, HTMLButtonElement>();
  private openState = false;

  constructor(callbacks: ChaosQuickMenuCallbacks) {
    this.callbacks = callbacks;
    this.container = document.createElement("div");
    this.container.setAttribute("role", "menu");
    this.container.setAttribute("aria-label", "Menu rápido do pet");
    Object.assign(this.container.style, {
      position: "fixed",
      zIndex: "1000",
      display: "none",
      minWidth: "168px",
      padding: "6px",
      borderRadius: "12px",
      background: "rgba(24, 24, 37, 0.94)",
      border: "1px solid rgba(244, 114, 182, 0.45)",
      boxShadow: "0 10px 28px rgba(15, 23, 42, 0.35)",
      color: "#fdf2f8",
      fontFamily: '"Segoe UI", system-ui, sans-serif',
      fontSize: "13px",
      backdropFilter: "blur(8px)",
    });

    const feedButton = this.createMenuButton("Dar petisco", () => {
      this.callbacks.onFeedTreat?.();
      this.close();
    });
    this.container.appendChild(feedButton);

    const feedDivider = document.createElement("div");
    Object.assign(feedDivider.style, {
      height: "1px",
      margin: "6px 4px",
      background: "rgba(255, 255, 255, 0.14)",
    });
    this.container.appendChild(feedDivider);

    const title = document.createElement("div");
    title.textContent = "Nível de Caos";
    Object.assign(title.style, {
      padding: "4px 8px 6px",
      fontSize: "11px",
      fontWeight: "600",
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "#f9a8d4",
    });
    this.container.appendChild(title);

    for (const option of CHAOS_OPTIONS) {
      const button = this.createMenuButton(option.label, () => {
        this.callbacks.onSelectChaosLevel(option.level);
        this.close();
      });
      this.chaosButtons.set(option.level, button);
      this.container.appendChild(button);
    }

    const divider = document.createElement("div");
    Object.assign(divider.style, {
      height: "1px",
      margin: "6px 4px",
      background: "rgba(255, 255, 255, 0.14)",
    });
    this.container.appendChild(divider);

    const focusButton = this.createMenuButton("Modo Foco (pausar)", () => {
      this.callbacks.onToggleFocusMode();
      this.close();
    });
    this.container.appendChild(focusButton);

    const settingsDivider = document.createElement("div");
    Object.assign(settingsDivider.style, {
      height: "1px",
      margin: "6px 4px",
      background: "rgba(255, 255, 255, 0.14)",
    });
    this.container.appendChild(settingsDivider);

    const settingsButton = this.createMenuButton("Configurações...", () => {
      this.callbacks.onOpenSettings?.();
      this.close();
    });
    this.container.appendChild(settingsButton);

    document.body.appendChild(this.container);
    this.bindGlobalDismissHandlers();
  }

  isOpen(): boolean {
    return this.openState;
  }

  open(clientX: number, clientY: number, currentChaos: ChaosLevel): void {
    this.updateActiveChaos(currentChaos);
    this.container.style.display = "block";
    this.openState = true;

    const menuRect = this.container.getBoundingClientRect();
    const maxX = Math.max(8, window.innerWidth - menuRect.width - 8);
    const maxY = Math.max(8, window.innerHeight - menuRect.height - 8);
    const left = Math.min(maxX, Math.max(8, clientX));
    const top = Math.min(maxY, Math.max(8, clientY));

    this.container.style.left = `${left}px`;
    this.container.style.top = `${top}px`;
    this.callbacks.onVisibilityChange?.(true);
  }

  close(): void {
    if (!this.openState) {
      return;
    }
    this.container.style.display = "none";
    this.openState = false;
    this.callbacks.onVisibilityChange?.(false);
  }

  updateActiveChaos(currentChaos: ChaosLevel): void {
    for (const [level, button] of this.chaosButtons) {
      const active = level === currentChaos;
      button.dataset.active = active ? "true" : "false";
      button.textContent = `${active ? "● " : "○ "}${
        CHAOS_OPTIONS.find((item) => item.level === level)?.label ?? level
      }`;
      button.style.background = active ? "rgba(244, 114, 182, 0.24)" : "transparent";
      button.style.fontWeight = active ? "600" : "400";
    }
  }

  private createMenuButton(label: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    Object.assign(button.style, {
      display: "block",
      width: "100%",
      textAlign: "left",
      padding: "6px 10px",
      border: "none",
      borderRadius: "8px",
      background: "transparent",
      color: "#fdf2f8",
      cursor: "pointer",
      fontSize: "13px",
    });

    button.addEventListener("pointerenter", () => {
      if (button.dataset.active !== "true") {
        button.style.background = "rgba(255, 255, 255, 0.1)";
      }
    });
    button.addEventListener("pointerleave", () => {
      if (button.dataset.active !== "true") {
        button.style.background = "transparent";
      }
    });
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      onClick();
    });

    return button;
  }

  private bindGlobalDismissHandlers(): void {
    window.addEventListener("pointerdown", (event) => {
      if (!this.openState) {
        return;
      }
      if (event.target instanceof Node && this.container.contains(event.target)) {
        return;
      }
      this.close();
    });

    window.addEventListener("keydown", (event) => {
      if (this.openState && event.key === "Escape") {
        this.close();
      }
    });

    window.addEventListener("blur", () => {
      this.close();
    });
  }
}

import type { ChaosLevel } from "../storage/petProfile.ts";

export const DEFAULT_RESUME_DURATION_MS = 350;

const VALID_CHAOS_LEVELS: ReadonlySet<string> = new Set(["calm", "normal", "mischievous"]);

export function isValidChaosLevel(value: unknown): value is ChaosLevel {
  return typeof value === "string" && VALID_CHAOS_LEVELS.has(value);
}

export interface AppStateSnapshot {
  focusMode: boolean;
  petVisible: boolean;
  chaosLevel: ChaosLevel;
  schedulerPaused: boolean;
  animationPaused: boolean;
  visibilityAlpha: number;
  resumingSmoothly: boolean;
}

export interface AppStateChange {
  changed: boolean;
  snapshot: AppStateSnapshot;
}

export interface AppStateOptions {
  chaosLevel?: ChaosLevel;
  focusMode?: boolean;
  resumeDurationMs?: number;
}

export type AppStateListener = (snapshot: AppStateSnapshot) => void;

export class AppStateController {
  private focusMode: boolean;
  private chaosLevel: ChaosLevel;
  private readonly resumeDurationMs: number;
  private visibilityAlpha: number;
  private resumingSmoothly = false;
  private readonly listeners = new Set<AppStateListener>();

  constructor(options?: AppStateOptions) {
    this.chaosLevel =
      options?.chaosLevel && isValidChaosLevel(options.chaosLevel) ? options.chaosLevel : "normal";
    this.focusMode = options?.focusMode ?? false;
    const rawDuration = options?.resumeDurationMs ?? DEFAULT_RESUME_DURATION_MS;
    this.resumeDurationMs = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 0;
    this.visibilityAlpha = this.focusMode ? 0 : 1;
  }

  getSnapshot(): AppStateSnapshot {
    return {
      focusMode: this.focusMode,
      petVisible: !this.focusMode,
      chaosLevel: this.chaosLevel,
      schedulerPaused: this.focusMode,
      animationPaused: this.focusMode,
      visibilityAlpha: this.visibilityAlpha,
      resumingSmoothly: this.resumingSmoothly,
    };
  }

  isFocusMode(): boolean {
    return this.focusMode;
  }

  isPetVisible(): boolean {
    return !this.focusMode;
  }

  isSchedulerPaused(): boolean {
    return this.focusMode;
  }

  isAnimationPaused(): boolean {
    return this.focusMode;
  }

  getChaosLevel(): ChaosLevel {
    return this.chaosLevel;
  }

  setFocusMode(enabled: boolean): AppStateChange {
    if (this.focusMode === enabled) {
      return { changed: false, snapshot: this.getSnapshot() };
    }

    this.focusMode = enabled;
    if (enabled) {
      this.visibilityAlpha = 0;
      this.resumingSmoothly = false;
    } else if (this.resumeDurationMs > 0) {
      this.visibilityAlpha = 0;
      this.resumingSmoothly = true;
    } else {
      this.visibilityAlpha = 1;
      this.resumingSmoothly = false;
    }

    const snapshot = this.getSnapshot();
    this.notify(snapshot);
    return { changed: true, snapshot };
  }

  toggleFocusMode(): AppStateChange {
    return this.setFocusMode(!this.focusMode);
  }

  setChaosLevel(chaosLevel: ChaosLevel): AppStateChange {
    if (!isValidChaosLevel(chaosLevel) || this.chaosLevel === chaosLevel) {
      return { changed: false, snapshot: this.getSnapshot() };
    }

    this.chaosLevel = chaosLevel;
    const snapshot = this.getSnapshot();
    this.notify(snapshot);
    return { changed: true, snapshot };
  }

  advanceResumeTransition(deltaMs: number): AppStateSnapshot {
    if (this.focusMode) {
      this.visibilityAlpha = 0;
      this.resumingSmoothly = false;
      return this.getSnapshot();
    }

    if (!this.resumingSmoothly) {
      return this.getSnapshot();
    }

    if (this.resumeDurationMs <= 0) {
      this.visibilityAlpha = 1;
      this.resumingSmoothly = false;
      return this.getSnapshot();
    }

    if (Number.isFinite(deltaMs) && deltaMs > 0) {
      const nextAlpha = Math.min(1, this.visibilityAlpha + deltaMs / this.resumeDurationMs);
      this.visibilityAlpha = nextAlpha;
      if (nextAlpha >= 1) {
        this.resumingSmoothly = false;
      }
    }

    return this.getSnapshot();
  }

  subscribe(listener: AppStateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(snapshot: AppStateSnapshot): void {
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}

export interface UpdateTickContext {
  deltaMs: number;
  chaosLevel: ChaosLevel;
  visibilityAlpha: number;
}

export interface UpdateLoopHandlers {
  onAnimationTick?: ((context: UpdateTickContext) => void) | undefined;
  onSchedulerTick?: ((context: UpdateTickContext) => void) | undefined;
  onFocusModeIdle?: (() => void) | undefined;
}

export interface UpdateTickResult {
  executed: boolean;
  animationDispatched: boolean;
  mischiefScheduled: boolean;
  snapshot: AppStateSnapshot;
}

export class UpdateLoopCoordinator {
  private readonly appState: AppStateController;
  private readonly handlers: UpdateLoopHandlers;

  constructor(appState: AppStateController, handlers: UpdateLoopHandlers = {}) {
    this.appState = appState;
    this.handlers = handlers;
  }

  step(deltaMs: number): UpdateTickResult {
    const safeDeltaMs = Number.isFinite(deltaMs) && deltaMs >= 0 ? deltaMs : 0;

    if (this.appState.isFocusMode()) {
      this.handlers.onFocusModeIdle?.();
      return {
        executed: false,
        animationDispatched: false,
        mischiefScheduled: false,
        snapshot: this.appState.getSnapshot(),
      };
    }

    const snapshot = this.appState.advanceResumeTransition(safeDeltaMs);
    const context: UpdateTickContext = {
      deltaMs: safeDeltaMs,
      chaosLevel: snapshot.chaosLevel,
      visibilityAlpha: snapshot.visibilityAlpha,
    };

    this.handlers.onSchedulerTick?.(context);
    this.handlers.onAnimationTick?.(context);

    return {
      executed: true,
      animationDispatched: true,
      mischiefScheduled: true,
      snapshot,
    };
  }
}

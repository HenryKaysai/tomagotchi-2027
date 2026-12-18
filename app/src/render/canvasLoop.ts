import type { AppStateController, UpdateLoopCoordinator } from "../core/state/index.ts";

export const DEFAULT_MAX_FRAME_DELTA_MS = 100;
export const DEFAULT_INITIAL_FRAME_DELTA_MS = 16;
export const MAX_CANVAS_DPR = 2;

export interface ViewportSize {
  width: number;
  height: number;
}

export interface CanvasLoopOptions {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  appState: AppStateController;
  updateLoop: UpdateLoopCoordinator;
  maxDeltaMs?: number | undefined;
}

export function clampFrameDeltaMs(
  rawDeltaMs: number,
  maxDeltaMs = DEFAULT_MAX_FRAME_DELTA_MS,
): number {
  const safeMax =
    Number.isFinite(maxDeltaMs) && maxDeltaMs > 0 ? maxDeltaMs : DEFAULT_MAX_FRAME_DELTA_MS;
  if (!Number.isFinite(rawDeltaMs) || rawDeltaMs <= 0) {
    return 0;
  }
  return Math.min(safeMax, rawDeltaMs);
}

export function resizeHiDpiCanvas(
  canvas: HTMLCanvasElement,
  maxDpr = MAX_CANVAS_DPR,
): ViewportSize {
  const width = Math.max(1, window.innerWidth);
  const height = Math.max(1, window.innerHeight);
  const safeMaxDpr = Number.isFinite(maxDpr) && maxDpr >= 1 ? maxDpr : MAX_CANVAS_DPR;
  const dpr = Math.min(safeMaxDpr, Math.max(1, window.devicePixelRatio || 1));

  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);

  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  return { width, height };
}

export class PetCanvasLoop {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly appState: AppStateController;
  private readonly updateLoop: UpdateLoopCoordinator;
  private readonly maxDeltaMs: number;

  private viewport: ViewportSize;
  private rafId: number | null = null;
  private lastFrameTime: number | null = null;

  constructor(options: CanvasLoopOptions) {
    this.canvas = options.canvas;
    this.ctx = options.ctx;
    this.appState = options.appState;
    this.updateLoop = options.updateLoop;
    this.maxDeltaMs =
      options.maxDeltaMs && Number.isFinite(options.maxDeltaMs) && options.maxDeltaMs > 0
        ? options.maxDeltaMs
        : DEFAULT_MAX_FRAME_DELTA_MS;
    this.viewport = resizeHiDpiCanvas(this.canvas);
  }

  getViewport(): ViewportSize {
    return { ...this.viewport };
  }

  isRunning(): boolean {
    return this.rafId !== null;
  }

  resize(): ViewportSize {
    this.viewport = resizeHiDpiCanvas(this.canvas);
    return this.getViewport();
  }

  clear(): void {
    this.ctx.clearRect(0, 0, this.viewport.width, this.viewport.height);
  }

  renderSingleFrame(deltaMs = 0): void {
    if (this.appState.isFocusMode()) {
      this.clear();
      return;
    }
    const safeDeltaMs = clampFrameDeltaMs(deltaMs, this.maxDeltaMs);
    this.updateLoop.step(safeDeltaMs);
  }

  start(): void {
    if (this.rafId !== null || this.appState.isFocusMode()) {
      return;
    }

    const tick = (now: number): void => {
      this.rafId = null;

      if (this.appState.isFocusMode()) {
        this.clear();
        this.lastFrameTime = null;
        return;
      }

      const deltaMs =
        this.lastFrameTime === null
          ? DEFAULT_INITIAL_FRAME_DELTA_MS
          : clampFrameDeltaMs(now - this.lastFrameTime, this.maxDeltaMs);
      this.lastFrameTime = now;

      this.updateLoop.step(deltaMs);

      if (!this.appState.isFocusMode()) {
        this.rafId = window.requestAnimationFrame(tick);
      }
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  stop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastFrameTime = null;
  }
}

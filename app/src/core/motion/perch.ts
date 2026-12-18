import {
  clampPointToUsableBounds,
  DEFAULT_PET_SIZE,
  type MotionPoint,
  type PetSize,
  type UsableMotionBounds,
} from "./petMotionEngine.ts";

export interface ActiveWindowRect {
  id?: number | undefined;
  x: number;
  y: number;
  width: number;
  height: number;
  isMaximized?: boolean | undefined;
}

export type PerchMode = "inactive" | "window_top" | "screen_edge_fallback";
export type PerchEdgeSide = "top" | "bottom";

export type PerchPlanReason =
  | "window_top_margin"
  | "window_unavailable"
  | "window_maximized"
  | "insufficient_top_margin"
  | "window_offscreen";

export type PerchReleaseReason =
  | "none"
  | "window_lost_focus"
  | "window_moved"
  | "window_maximized"
  | "insufficient_top_margin"
  | "duration_elapsed"
  | "cancelled";

export interface PerchPlan {
  mode: Exclude<PerchMode, "inactive">;
  target: MotionPoint;
  edgeSide: PerchEdgeSide;
  anchorWindow: ActiveWindowRect | null;
  reason: PerchPlanReason;
}

export interface PerchState {
  mode: PerchMode;
  target: MotionPoint | null;
  edgeSide: PerchEdgeSide | null;
  anchorWindow: ActiveWindowRect | null;
  remainingMs: number;
  arrived: boolean;
}

export interface WindowPerchPlannerOptions {
  petSize?: PetSize | undefined;
  minTopMarginPx?: number | undefined;
  perchVerticalOffsetPx?: number | undefined;
  windowMoveTolerancePx?: number | undefined;
  defaultDurationMs?: number | undefined;
  arrivalRadiusPx?: number | undefined;
  rng?: (() => number) | undefined;
}

export interface PlanPerchOptions {
  petPosition?: MotionPoint | undefined;
  preferredFallbackEdge?: PerchEdgeSide | undefined;
}

export interface BeginPerchOptions extends PlanPerchOptions {
  durationMs?: number | undefined;
}

export interface PerchStepInput {
  deltaMs: number;
  activeWindow: ActiveWindowRect | null;
  bounds: UsableMotionBounds;
  petPosition?: MotionPoint | undefined;
}

export interface PerchStepOutcome {
  active: boolean;
  released: boolean;
  releaseReason: PerchReleaseReason;
  mode: PerchMode;
  target: MotionPoint | null;
  edgeSide: PerchEdgeSide | null;
  arrived: boolean;
}

const DEFAULT_MOVE_TOLERANCE_PX = 6;
const DEFAULT_PERCH_DURATION_MS = 4_500;
const DEFAULT_ARRIVAL_RADIUS_PX = 24;
const MIN_PERCHABLE_WINDOW_WIDTH_PX = 64;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function sanitizePositive(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : fallback;
}

function sanitizeNonNegative(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) && value >= 0 ? value : fallback;
}

export function isValidWindowRect(
  rect: ActiveWindowRect | null | undefined,
): rect is ActiveWindowRect {
  if (!rect) {
    return false;
  }
  return (
    Number.isFinite(rect.x) &&
    Number.isFinite(rect.y) &&
    Number.isFinite(rect.width) &&
    Number.isFinite(rect.height) &&
    rect.width > 0 &&
    rect.height > 0
  );
}

type WindowEligibility =
  | { perchable: true; rect: ActiveWindowRect; spanMinX: number; spanMaxX: number }
  | { perchable: false; reason: Exclude<PerchPlanReason, "window_top_margin"> };

export class WindowPerchPlanner {
  private readonly petSize: PetSize;
  private readonly minTopMarginPx: number;
  private readonly perchVerticalOffsetPx: number;
  private readonly windowMoveTolerancePx: number;
  private readonly defaultDurationMs: number;
  private readonly arrivalRadiusPx: number;
  private readonly rng: () => number;

  private mode: PerchMode = "inactive";
  private target: MotionPoint | null = null;
  private edgeSide: PerchEdgeSide | null = null;
  private anchorWindow: ActiveWindowRect | null = null;
  private remainingMs = 0;
  private arrived = false;

  constructor(options: WindowPerchPlannerOptions = {}) {
    this.petSize = {
      width: sanitizePositive(options.petSize?.width, DEFAULT_PET_SIZE.width),
      height: sanitizePositive(options.petSize?.height, DEFAULT_PET_SIZE.height),
    };
    this.minTopMarginPx = sanitizeNonNegative(
      options.minTopMarginPx,
      Math.round(this.petSize.height * 0.9),
    );
    this.perchVerticalOffsetPx = sanitizeNonNegative(
      options.perchVerticalOffsetPx,
      Math.round(this.petSize.height * 0.3),
    );
    this.windowMoveTolerancePx = sanitizeNonNegative(
      options.windowMoveTolerancePx,
      DEFAULT_MOVE_TOLERANCE_PX,
    );
    this.defaultDurationMs = sanitizePositive(options.defaultDurationMs, DEFAULT_PERCH_DURATION_MS);
    this.arrivalRadiusPx = sanitizePositive(options.arrivalRadiusPx, DEFAULT_ARRIVAL_RADIUS_PX);
    this.rng = options.rng ?? Math.random;
  }

  getState(): PerchState {
    return {
      mode: this.mode,
      target: this.target ? { ...this.target } : null,
      edgeSide: this.edgeSide,
      anchorWindow: this.anchorWindow ? { ...this.anchorWindow } : null,
      remainingMs: this.remainingMs,
      arrived: this.arrived,
    };
  }

  isActive(): boolean {
    return this.mode !== "inactive";
  }

  isPerchedOnWindow(): boolean {
    return this.mode === "window_top" && this.arrived;
  }

  planPerch(
    activeWindow: ActiveWindowRect | null | undefined,
    bounds: UsableMotionBounds,
    options: PlanPerchOptions = {},
  ): PerchPlan {
    const eligibility = this.evaluateWindowEligibility(activeWindow, bounds);
    if (eligibility.perchable) {
      const { rect, spanMinX, spanMaxX } = eligibility;
      const insetSpan = Math.min(24, (spanMaxX - spanMinX) * 0.2);
      const safeMinX = spanMinX + insetSpan;
      const safeMaxX = spanMaxX - insetSpan;

      const targetX =
        options.petPosition && Number.isFinite(options.petPosition.x)
          ? clamp(options.petPosition.x, safeMinX, safeMaxX)
          : this.randomRange(safeMinX, safeMaxX);

      const rawTargetY = rect.y - this.perchVerticalOffsetPx;
      const target = clampPointToUsableBounds({ x: targetX, y: rawTargetY }, bounds);

      return {
        mode: "window_top",
        target,
        edgeSide: "top",
        anchorWindow: { ...rect },
        reason: "window_top_margin",
      };
    }

    const fallbackEdge: PerchEdgeSide =
      options.preferredFallbackEdge ?? (this.nextRandom() < 0.5 ? "top" : "bottom");
    const insetX = Math.min(10, (bounds.maxX - bounds.minX) * 0.1);
    const insetY = Math.min(10, (bounds.maxY - bounds.minY) * 0.1);

    const targetX = this.randomRange(bounds.minX + insetX, bounds.maxX - insetX);
    const targetY = fallbackEdge === "top" ? bounds.minY + insetY : bounds.maxY - insetY;

    return {
      mode: "screen_edge_fallback",
      target: clampPointToUsableBounds({ x: targetX, y: targetY }, bounds),
      edgeSide: fallbackEdge,
      anchorWindow: null,
      reason: eligibility.reason,
    };
  }

  beginPerch(
    activeWindow: ActiveWindowRect | null | undefined,
    bounds: UsableMotionBounds,
    options: BeginPerchOptions = {},
  ): PerchPlan {
    const plan = this.planPerch(activeWindow, bounds, options);
    this.mode = plan.mode;
    this.target = { ...plan.target };
    this.edgeSide = plan.edgeSide;
    this.anchorWindow = plan.anchorWindow ? { ...plan.anchorWindow } : null;
    this.remainingMs = sanitizePositive(options.durationMs, this.defaultDurationMs);
    this.arrived =
      options.petPosition !== undefined &&
      Math.hypot(plan.target.x - options.petPosition.x, plan.target.y - options.petPosition.y) <=
        this.arrivalRadiusPx;
    return plan;
  }

  step(input: PerchStepInput): PerchStepOutcome {
    if (this.mode === "inactive" || !this.target) {
      return this.inactiveOutcome("none", false);
    }

    if (!Number.isFinite(input.deltaMs) || input.deltaMs < 0) {
      return {
        active: true,
        released: false,
        releaseReason: "none",
        mode: this.mode,
        target: { ...this.target },
        edgeSide: this.edgeSide,
        arrived: this.arrived,
      };
    }

    this.remainingMs = Math.max(0, this.remainingMs - input.deltaMs);

    if (this.mode === "window_top") {
      const windowRelease = this.checkWindowStillValid(input.activeWindow, input.bounds);
      if (windowRelease !== "none") {
        return this.release(windowRelease);
      }
    }

    if (this.remainingMs <= 0) {
      return this.release("duration_elapsed");
    }

    this.target = clampPointToUsableBounds(this.target, input.bounds);

    if (
      input.petPosition &&
      Number.isFinite(input.petPosition.x) &&
      Number.isFinite(input.petPosition.y) &&
      Math.hypot(this.target.x - input.petPosition.x, this.target.y - input.petPosition.y) <=
        this.arrivalRadiusPx
    ) {
      this.arrived = true;
    }

    return {
      active: true,
      released: false,
      releaseReason: "none",
      mode: this.mode,
      target: { ...this.target },
      edgeSide: this.edgeSide,
      arrived: this.arrived,
    };
  }

  cancel(): PerchStepOutcome {
    if (this.mode === "inactive") {
      return this.inactiveOutcome("none", false);
    }
    return this.release("cancelled");
  }

  private evaluateWindowEligibility(
    rect: ActiveWindowRect | null | undefined,
    bounds: UsableMotionBounds,
  ): WindowEligibility {
    if (!isValidWindowRect(rect)) {
      return { perchable: false, reason: "window_unavailable" };
    }

    if (
      rect.isMaximized === true ||
      (rect.y <= 4 && rect.width >= bounds.width - 16 && rect.height >= bounds.height - 16)
    ) {
      return { perchable: false, reason: "window_maximized" };
    }

    if (
      rect.y > bounds.maxY ||
      rect.y + rect.height <= 0 ||
      rect.width < MIN_PERCHABLE_WINDOW_WIDTH_PX
    ) {
      return { perchable: false, reason: "window_offscreen" };
    }

    const horizontalPad = Math.min(this.petSize.width * 0.35, rect.width * 0.25);
    const spanMinX = Math.max(bounds.minX, rect.x + horizontalPad);
    const spanMaxX = Math.min(bounds.maxX, rect.x + rect.width - horizontalPad);

    if (spanMaxX < spanMinX) {
      return { perchable: false, reason: "window_offscreen" };
    }

    if (rect.y < this.minTopMarginPx) {
      return { perchable: false, reason: "insufficient_top_margin" };
    }

    return { perchable: true, rect, spanMinX, spanMaxX };
  }

  private checkWindowStillValid(
    currentWindow: ActiveWindowRect | null,
    bounds: UsableMotionBounds,
  ): PerchReleaseReason {
    if (!isValidWindowRect(currentWindow) || !this.anchorWindow) {
      return "window_lost_focus";
    }

    if (
      this.anchorWindow.id !== undefined &&
      currentWindow.id !== undefined &&
      currentWindow.id !== this.anchorWindow.id
    ) {
      return "window_lost_focus";
    }

    if (currentWindow.isMaximized === true) {
      return "window_maximized";
    }

    const movedOrResized =
      Math.abs(currentWindow.x - this.anchorWindow.x) > this.windowMoveTolerancePx ||
      Math.abs(currentWindow.y - this.anchorWindow.y) > this.windowMoveTolerancePx ||
      Math.abs(currentWindow.width - this.anchorWindow.width) > this.windowMoveTolerancePx ||
      Math.abs(currentWindow.height - this.anchorWindow.height) > this.windowMoveTolerancePx;

    if (movedOrResized) {
      return "window_moved";
    }

    const eligibility = this.evaluateWindowEligibility(currentWindow, bounds);
    if (!eligibility.perchable) {
      if (eligibility.reason === "window_maximized") {
        return "window_maximized";
      }
      return "insufficient_top_margin";
    }

    return "none";
  }

  private release(reason: PerchReleaseReason): PerchStepOutcome {
    const wasArrived = this.arrived;
    this.mode = "inactive";
    this.target = null;
    this.edgeSide = null;
    this.anchorWindow = null;
    this.remainingMs = 0;
    this.arrived = false;
    return this.inactiveOutcome(reason, wasArrived);
  }

  private inactiveOutcome(reason: PerchReleaseReason, wasArrived: boolean): PerchStepOutcome {
    return {
      active: false,
      released: reason !== "none",
      releaseReason: reason,
      mode: "inactive",
      target: null,
      edgeSide: null,
      arrived: wasArrived,
    };
  }

  private nextRandom(): number {
    const raw = this.rng();
    if (!Number.isFinite(raw)) {
      return 0.5;
    }
    return clamp(raw, 0, 0.999999);
  }

  private randomRange(min: number, max: number): number {
    if (max <= min) {
      return min;
    }
    return min + (max - min) * this.nextRandom();
  }
}

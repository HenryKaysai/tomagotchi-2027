import type { HitboxRect } from "../overlay/clickThrough.ts";
import type { MovementMode } from "../storage/petProfile.ts";
import { getMovementModeProfile, type MovementModeProfile } from "./movementMode.ts";

export type PetMotionBehaviorState = "swimming" | "floating" | "edge_peek";

export interface MotionPoint {
  x: number;
  y: number;
}

export interface MotionBounds {
  width: number;
  height: number;
}

export interface PetSize {
  width: number;
  height: number;
}

export interface UsableMotionBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
}

export interface PetMotionState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  tilt: number;
  /**
   * Angle of the swim path above/below the horizontal (radians, + = heading down on screen),
   * smoothed. Renderers turn the model by `facing * pitch` so it points where it is going.
   * Optional so hand-built states (previews, tests) can leave it out.
   */
  pitch?: number;
  state: PetMotionBehaviorState;
  target: MotionPoint | null;
  phase: number;
  speed: number;
}

export interface PetMotionEngineOptions {
  bounds: MotionBounds;
  petSize?: PetSize;
  edgeMargin?: number;
  initialPosition?: MotionPoint;
  initialState?: PetMotionBehaviorState;
  initialFacing?: number;
  movementMode?: MovementMode;
  rng?: () => number;
}

export const DEFAULT_PET_SIZE: Readonly<PetSize> = Object.freeze({
  width: 120,
  height: 84,
});

export const DEFAULT_EDGE_MARGIN = 16;

const MAX_SUBSTEP_MS = 50;
const MAX_STEP_TOTAL_MS = 10_000;
const SWIM_MIN_SPEED = 78;
const SWIM_MAX_SPEED = 122;
const EDGE_PEEK_SPEED = 74;
const STEERING_RATE = 3.4;
const FLOAT_DAMPING_RATE = 3.2;
const FACING_SMOOTH_RATE = 7.5;
const TILT_SMOOTH_RATE = 6.0;
const PITCH_SMOOTH_RATE = 4.5;
/** Below this speed (px/s) the pet levels out instead of pointing along its path */
const PITCH_MIN_SPEED = 20;
/** Never quite vertical, so the side-view model never reads as upside down */
const PITCH_MAX_RAD = 1.4;
const BORDER_AVOIDANCE_DISTANCE = 68;
const BORDER_AVOIDANCE_STRENGTH = 140;
const SWIM_ARRIVAL_RADIUS = 24;
const EDGE_ARRIVAL_RADIUS = 20;

export type EdgeSide = "left" | "right" | "top" | "bottom";

export interface SetTargetOptions {
  speed?: number | undefined;
  durationSec?: number | undefined;
  edgeSide?: EdgeSide | undefined;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function sanitizePositive(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function sanitizeNonNegative(value: number, fallback: number): number {
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

export function computeUsableBounds(
  bounds: MotionBounds,
  petSize: PetSize = DEFAULT_PET_SIZE,
  edgeMargin = DEFAULT_EDGE_MARGIN,
): UsableMotionBounds {
  const width = sanitizePositive(bounds.width, 1);
  const height = sanitizePositive(bounds.height, 1);
  const safePetWidth = sanitizePositive(petSize.width, DEFAULT_PET_SIZE.width);
  const safePetHeight = sanitizePositive(petSize.height, DEFAULT_PET_SIZE.height);
  const safeMargin = sanitizeNonNegative(edgeMargin, DEFAULT_EDGE_MARGIN);

  const padX = safePetWidth / 2 + safeMargin;
  const padY = safePetHeight / 2 + safeMargin;

  const minX = Math.min(padX, width / 2);
  const maxX = Math.max(minX, width - padX);
  const minY = Math.min(padY, height / 2);
  const maxY = Math.max(minY, height - padY);

  return {
    minX,
    maxX,
    minY,
    maxY,
    width,
    height,
  };
}

export function clampPointToUsableBounds(
  point: MotionPoint,
  usable: UsableMotionBounds,
): MotionPoint {
  const safeX = Number.isFinite(point.x) ? point.x : (usable.minX + usable.maxX) / 2;
  const safeY = Number.isFinite(point.y) ? point.y : (usable.minY + usable.maxY) / 2;
  return {
    x: clamp(safeX, usable.minX, usable.maxX),
    y: clamp(safeY, usable.minY, usable.maxY),
  };
}

export function computePetHitbox(
  state: Pick<PetMotionState, "x" | "y">,
  petSize: PetSize = DEFAULT_PET_SIZE,
): HitboxRect {
  const width = sanitizePositive(petSize.width, DEFAULT_PET_SIZE.width);
  const height = sanitizePositive(petSize.height, DEFAULT_PET_SIZE.height);
  return {
    x: Math.round(state.x - width / 2),
    y: Math.round(state.y - height / 2),
    width,
    height,
  };
}

export class PetMotionEngine {
  private petSize: PetSize;
  private readonly edgeMargin: number;
  private readonly rng: () => number;

  private rawBounds: MotionBounds;
  private usableBounds: UsableMotionBounds;
  private modeProfile: MovementModeProfile;
  /** Where the user last left the pet: centre of the "still" spot, picks the "corner" */
  private anchor: MotionPoint;
  /** Direction of the walk around the screen border in the "edges" mode */
  private edgeDirection = 1;
  private x: number;
  private y: number;
  private vx = 0;
  private vy = 0;
  private facing: number;
  private targetFacing: number;
  private tilt = 0;
  private pitch = 0;
  private state: PetMotionBehaviorState;
  private target: MotionPoint | null = null;
  private phase = 0;

  private desiredSpeed = SWIM_MIN_SPEED;
  private stateRemainingSec = 0;
  private edgeLingering = false;
  private consecutiveSwims = 0;
  private activePeekSide: EdgeSide | null = null;
  private hasExplicitTarget = false;

  constructor(options: PetMotionEngineOptions) {
    this.petSize = {
      width: sanitizePositive(
        options.petSize?.width ?? DEFAULT_PET_SIZE.width,
        DEFAULT_PET_SIZE.width,
      ),
      height: sanitizePositive(
        options.petSize?.height ?? DEFAULT_PET_SIZE.height,
        DEFAULT_PET_SIZE.height,
      ),
    };
    this.edgeMargin = sanitizeNonNegative(
      options.edgeMargin ?? DEFAULT_EDGE_MARGIN,
      DEFAULT_EDGE_MARGIN,
    );
    this.rng = options.rng ?? Math.random;
    this.rawBounds = { ...options.bounds };
    this.modeProfile = getMovementModeProfile(options.movementMode);
    this.usableBounds = computeUsableBounds(options.bounds, this.petSize, this.edgeMargin);

    const center: MotionPoint = {
      x: (this.usableBounds.minX + this.usableBounds.maxX) / 2,
      y: (this.usableBounds.minY + this.usableBounds.maxY) / 2,
    };
    const start = clampPointToUsableBounds(options.initialPosition ?? center, this.usableBounds);

    this.x = start.x;
    this.y = start.y;
    this.anchor = { ...start };

    const initialFacing = options.initialFacing ?? 1;
    this.facing = initialFacing >= 0 ? 1 : -1;
    this.targetFacing = this.facing;
    this.state = options.initialState ?? "swimming";

    this.enterState(this.state);
  }

  getState(): PetMotionState {
    return {
      x: this.x,
      y: this.y,
      vx: this.vx,
      vy: this.vy,
      facing: this.facing,
      tilt: this.tilt,
      pitch: this.pitch,
      state: this.state,
      target: this.target ? { ...this.target } : null,
      phase: this.phase,
      speed: Math.hypot(this.vx, this.vy),
    };
  }

  getUsableBounds(): UsableMotionBounds {
    return { ...this.usableBounds };
  }

  getHitbox(): HitboxRect {
    return computePetHitbox({ x: this.x, y: this.y }, this.petSize);
  }

  getMovementMode(): MovementMode {
    return this.modeProfile.mode;
  }

  /** Switches how the pet roams; the current spot becomes the anchor of the new mode */
  setMovementMode(mode: MovementMode): void {
    const next = getMovementModeProfile(mode);
    if (next.mode === this.modeProfile.mode) {
      return;
    }
    this.modeProfile = next;
    this.anchor = { x: this.x, y: this.y };
    this.consecutiveSwims = 0;
    this.enterState(this.idleState());
  }

  getPetSize(): PetSize {
    return { ...this.petSize };
  }

  /** Resizes the pet (hitbox and the margins it keeps from the screen borders) */
  setPetSize(size: PetSize): void {
    this.petSize = {
      width: sanitizePositive(size.width, this.petSize.width),
      height: sanitizePositive(size.height, this.petSize.height),
    };
    this.setBounds(this.rawBounds);
  }

  setBounds(bounds: MotionBounds): void {
    this.rawBounds = { ...bounds };
    this.usableBounds = computeUsableBounds(bounds, this.petSize, this.edgeMargin);
    this.anchor = clampPointToUsableBounds(this.anchor, this.usableBounds);
    const clampedPos = clampPointToUsableBounds({ x: this.x, y: this.y }, this.usableBounds);
    const wasClamped = clampedPos.x !== this.x || clampedPos.y !== this.y;

    this.x = clampedPos.x;
    this.y = clampedPos.y;
    this.clampOutwardVelocity();

    if (this.target) {
      this.target = clampPointToUsableBounds(this.target, this.usableBounds);
    }

    if (wasClamped && this.state !== "floating") {
      this.enterState(this.idleState());
    }
  }

  setPosition(x: number, y: number): void {
    const clamped = clampPointToUsableBounds({ x, y }, this.usableBounds);
    this.x = clamped.x;
    this.y = clamped.y;
    this.clampOutwardVelocity();
  }

  /** Called when the user drops the pet: that spot becomes the anchor of the movement mode */
  resumeSwimming(position?: MotionPoint): PetMotionState {
    if (position) {
      const clamped = clampPointToUsableBounds(position, this.usableBounds);
      this.x = clamped.x;
      this.y = clamped.y;
    }
    this.anchor = { x: this.x, y: this.y };
    this.vx = 0;
    this.vy = 0;
    this.consecutiveSwims = 0;
    this.enterState(this.idleState());
    return this.getState();
  }

  setTarget(
    target: MotionPoint | null,
    nextState?: PetMotionBehaviorState,
    options?: SetTargetOptions,
  ): void {
    if (nextState) {
      this.state = nextState;
      this.edgeLingering = false;
      this.activePeekSide = nextState === "edge_peek" ? (options?.edgeSide ?? null) : null;
      this.stateRemainingSec =
        options?.durationSec && Number.isFinite(options.durationSec) && options.durationSec > 0
          ? options.durationSec
          : this.randomRange(2.4, 4.8);
    }
    if (options?.speed && Number.isFinite(options.speed) && options.speed > 0) {
      this.desiredSpeed = options.speed;
    }
    this.target = target ? clampPointToUsableBounds(target, this.usableBounds) : null;
    this.hasExplicitTarget = this.target !== null;
  }

  step(deltaMs: number): PetMotionState {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) {
      return this.getState();
    }

    let remainingMs = Math.min(deltaMs, MAX_STEP_TOTAL_MS);
    while (remainingMs > 0) {
      const sliceMs = Math.min(remainingMs, MAX_SUBSTEP_MS);
      this.stepSlice(sliceMs / 1000);
      remainingMs -= sliceMs;
    }

    return this.getState();
  }

  private stepSlice(dt: number): void {
    const speedRatio = clamp(Math.hypot(this.vx, this.vy) / SWIM_MAX_SPEED, 0, 1.2);
    const phaseRate = this.state === "floating" ? 2.2 : 3.4 + speedRatio * 4.2;
    this.phase += dt * phaseRate;

    this.stateRemainingSec -= dt;

    if (this.state === "swimming") {
      this.updateSwimming(dt);
    } else if (this.state === "floating") {
      this.updateFloating(dt);
    } else {
      this.updateEdgePeek(dt);
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    const clamped = clampPointToUsableBounds({ x: this.x, y: this.y }, this.usableBounds);
    this.x = clamped.x;
    this.y = clamped.y;
    this.clampOutwardVelocity();

    this.updateOrientation(dt);
  }

  private updateSwimming(dt: number): void {
    if (!this.target) {
      this.target = this.pickSwimTarget();
    }

    const dx = this.target.x - this.x;
    const dy = this.target.y - this.y;
    const distance = Math.hypot(dx, dy);

    if (distance <= SWIM_ARRIVAL_RADIUS) {
      // Explicit targets (such as cursor summon) settle into floating near the destination
      // instead of immediately rolling a new autonomous swim away from the user.
      if (this.hasExplicitTarget) {
        // The user brought the pet here (summon, treat): this becomes its new spot
        this.anchor = { x: this.x, y: this.y };
        this.enterState("floating");
      } else {
        this.transitionAfterSwim();
      }
      return;
    }

    if (this.stateRemainingSec <= 0) {
      this.transitionAfterSwim();
      return;
    }

    const dirX = dx / distance;
    const dirY = dy / distance;
    const perpX = -dirY;
    const perpY = dirX;
    const weave = Math.sin(this.phase * 0.9) * 0.24;

    const slowDownDistance = this.desiredSpeed > SWIM_MAX_SPEED ? 96 : 64;
    const minSlowDownFactor = this.desiredSpeed > SWIM_MAX_SPEED ? 0.25 : 0.45;
    const slowDownFactor =
      distance < slowDownDistance ? clamp(distance / slowDownDistance, minSlowDownFactor, 1) : 1;
    const cruiseSpeed = this.desiredSpeed * slowDownFactor;

    let desiredVx = (dirX + perpX * weave) * cruiseSpeed;
    let desiredVy = (dirY + perpY * weave) * cruiseSpeed;

    const avoidance = this.computeBorderAvoidance(null);
    desiredVx += avoidance.x;
    desiredVy += avoidance.y;

    const steerAlpha = 1 - Math.exp(-STEERING_RATE * dt);
    this.vx += (desiredVx - this.vx) * steerAlpha;
    this.vy += (desiredVy - this.vy) * steerAlpha;
  }

  private updateFloating(dt: number): void {
    const dampAlpha = 1 - Math.exp(-FLOAT_DAMPING_RATE * dt);
    const gentleDriftY = Math.sin(this.phase * 0.85) * 4;
    let desiredVx = 0;
    let desiredVy = gentleDriftY;
    if (this.modeProfile.region === "anchor") {
      // Quietinho: a soft spring keeps the pet on its spot
      desiredVx += clamp((this.anchor.x - this.x) * 1.2, -40, 40);
      desiredVy += clamp((this.anchor.y - this.y) * 1.2, -40, 40);
    }
    this.vx += (desiredVx - this.vx) * dampAlpha;
    this.vy += (desiredVy - this.vy) * dampAlpha;

    if (this.stateRemainingSec <= 0) {
      if (this.modeProfile.region === "anchor") {
        this.stateRemainingSec = this.floatDuration();
        return;
      }
      const next: PetMotionBehaviorState =
        this.modeProfile.allowEdgePeek && this.nextRandom() >= 0.78 ? "edge_peek" : "swimming";
      this.enterState(next);
    }
  }

  private updateEdgePeek(dt: number): void {
    if (!this.target) {
      this.target = this.pickEdgePeekTarget();
    }

    const dx = this.target.x - this.x;
    const dy = this.target.y - this.y;
    const distance = Math.hypot(dx, dy);

    if (!this.edgeLingering && distance <= EDGE_ARRIVAL_RADIUS) {
      this.edgeLingering = true;
      if (!this.hasExplicitTarget) {
        this.stateRemainingSec = Math.min(this.stateRemainingSec, this.randomRange(1.0, 2.0));
      }
    }

    if (this.stateRemainingSec <= 0) {
      const next: PetMotionBehaviorState = this.nextRandom() < 0.7 ? this.idleState() : "floating";
      this.enterState(next);
      return;
    }

    if (this.edgeLingering) {
      const dampAlpha = 1 - Math.exp(-FLOAT_DAMPING_RATE * dt);
      this.vx += (0 - this.vx) * dampAlpha;
      this.vy += (Math.sin(this.phase * 0.9) * 3 - this.vy) * dampAlpha;
      return;
    }

    const dirX = distance > 0.001 ? dx / distance : 0;
    const dirY = distance > 0.001 ? dy / distance : 0;
    const approachScale = distance < 52 ? clamp(distance / 52, 0.35, 1) : 1;
    const peekSpeed = this.hasExplicitTarget
      ? this.desiredSpeed
      : EDGE_PEEK_SPEED * this.modeProfile.speedScale;

    let desiredVx = dirX * peekSpeed * approachScale;
    let desiredVy = dirY * peekSpeed * approachScale;

    const avoidance = this.computeBorderAvoidance(this.activePeekSide);
    desiredVx += avoidance.x;
    desiredVy += avoidance.y;

    const steerAlpha = 1 - Math.exp(-STEERING_RATE * dt);
    this.vx += (desiredVx - this.vx) * steerAlpha;
    this.vy += (desiredVy - this.vy) * steerAlpha;
  }

  /** State the pet returns to on its own: "still" only floats, the others swim */
  private idleState(): PetMotionBehaviorState {
    return this.modeProfile.region === "anchor" ? "floating" : "swimming";
  }

  private floatDuration(): number {
    return this.randomRange(1.4, 2.8) * this.modeProfile.floatScale;
  }

  private transitionAfterSwim(): void {
    this.consecutiveSwims += 1;

    if (this.consecutiveSwims >= 2) {
      this.consecutiveSwims = 0;
      this.enterState(this.nextRandom() < 0.72 ? "floating" : "edge_peek");
      return;
    }

    const roll = this.nextRandom();
    if (roll < 0.55) {
      this.consecutiveSwims = 0;
      this.enterState("floating");
    } else if (roll < 0.78) {
      this.consecutiveSwims = 0;
      this.enterState("edge_peek");
    } else {
      this.enterState("swimming");
    }
  }

  private enterState(requestedState: PetMotionBehaviorState): void {
    let nextState = requestedState;
    if (nextState === "edge_peek" && !this.modeProfile.allowEdgePeek) {
      nextState = "floating";
    }
    if (nextState === "swimming" && this.modeProfile.region === "anchor") {
      nextState = "floating";
    }
    this.state = nextState;
    this.edgeLingering = false;
    this.activePeekSide = null;
    this.hasExplicitTarget = false;

    if (nextState === "swimming") {
      this.desiredSpeed =
        this.randomRange(SWIM_MIN_SPEED, SWIM_MAX_SPEED) * this.modeProfile.speedScale;
      this.stateRemainingSec =
        this.randomRange(2.4, 5.2) / Math.max(0.5, this.modeProfile.speedScale);
      this.target = this.pickSwimTarget();
      return;
    }

    if (nextState === "floating") {
      this.target = null;
      this.stateRemainingSec = this.floatDuration();
      return;
    }

    this.desiredSpeed = EDGE_PEEK_SPEED * this.modeProfile.speedScale;
    this.stateRemainingSec = this.randomRange(3.2, 5.4);
    this.target = this.pickEdgePeekTarget();
  }

  private pickSwimTarget(): MotionPoint {
    const region = this.modeProfile.region;
    if (region === "edges") {
      return this.pickBorderWalkTarget();
    }
    if (region === "corner" || region === "anchor") {
      return this.pickTargetInBox(this.regionBox());
    }
    return this.pickTargetInBox(this.usableBounds, true);
  }

  /**
   * Box the pet may roam in the "corner" mode (around the screen corner closest to its
   * anchor) or the "still" mode (a small area around the anchor); the full screen otherwise.
   */
  getRoamBox(): { minX: number; maxX: number; minY: number; maxY: number } {
    return this.modeProfile.region === "corner" || this.modeProfile.region === "anchor"
      ? this.regionBox()
      : {
          minX: this.usableBounds.minX,
          maxX: this.usableBounds.maxX,
          minY: this.usableBounds.minY,
          maxY: this.usableBounds.maxY,
        };
  }

  private regionBox(): { minX: number; maxX: number; minY: number; maxY: number } {
    const { minX, maxX, minY, maxY } = this.usableBounds;
    const spanX = maxX - minX;
    const spanY = maxY - minY;
    if (this.modeProfile.region === "anchor") {
      const rx = Math.min(this.petSize.width * 0.3, spanX / 2);
      const ry = Math.min(this.petSize.height * 0.3, spanY / 2);
      return {
        minX: clamp(this.anchor.x - rx, minX, maxX),
        maxX: clamp(this.anchor.x + rx, minX, maxX),
        minY: clamp(this.anchor.y - ry, minY, maxY),
        maxY: clamp(this.anchor.y + ry, minY, maxY),
      };
    }
    const boxW = Math.min(Math.max(this.petSize.width * 2.4, 200), spanX * 0.4);
    const boxH = Math.min(Math.max(this.petSize.height * 2.6, 170), spanY * 0.45);
    const right = this.anchor.x >= (minX + maxX) / 2;
    const bottom = this.anchor.y >= (minY + maxY) / 2;
    return {
      minX: right ? maxX - boxW : minX,
      maxX: right ? maxX : minX + boxW,
      minY: bottom ? maxY - boxH : minY,
      maxY: bottom ? maxY : minY + boxH,
    };
  }

  /** Next point along the screen border, a few hundred pixels from the current one */
  private pickBorderWalkTarget(): MotionPoint {
    const { minX, maxX, minY, maxY } = this.usableBounds;
    const w = Math.max(1, maxX - minX);
    const h = Math.max(1, maxY - minY);
    const perimeter = 2 * (w + h);
    // Position of the pet along the border, measured clockwise from the top-left corner
    const toLeft = this.x - minX;
    const toRight = maxX - this.x;
    const toTop = this.y - minY;
    const toBottom = maxY - this.y;
    const nearest = Math.min(toLeft, toRight, toTop, toBottom);
    let t: number;
    if (nearest === toTop) {
      t = toLeft;
    } else if (nearest === toRight) {
      t = w + toTop;
    } else if (nearest === toBottom) {
      t = w + h + toRight;
    } else {
      t = 2 * w + h + toBottom;
    }
    if (this.nextRandom() < 0.2) {
      this.edgeDirection = -this.edgeDirection;
    }
    const step = Math.min(this.randomRange(160, 380), perimeter * 0.3);
    const next = (((t + this.edgeDirection * step) % perimeter) + perimeter) % perimeter;
    const inset = this.randomRange(0, Math.min(40, w * 0.1, h * 0.1));
    let point: MotionPoint;
    if (next < w) {
      point = { x: minX + next, y: minY + inset };
    } else if (next < w + h) {
      point = { x: maxX - inset, y: minY + (next - w) };
    } else if (next < 2 * w + h) {
      point = { x: maxX - (next - w - h), y: maxY - inset };
    } else {
      point = { x: minX + inset, y: maxY - (next - 2 * w - h) };
    }
    return clampPointToUsableBounds(point, this.usableBounds);
  }

  private pickTargetInBox(
    box: { minX: number; maxX: number; minY: number; maxY: number },
    insetFromBorders = false,
  ): MotionPoint {
    const { minX, maxX, minY, maxY } = box;
    const spanX = maxX - minX;
    const spanY = maxY - minY;
    const insetX = insetFromBorders ? Math.min(28, spanX * 0.14) : 0;
    const insetY = insetFromBorders ? Math.min(24, spanY * 0.14) : 0;

    const safeMinX = minX + insetX;
    const safeMaxX = maxX - insetX;
    const safeMinY = minY + insetY;
    const safeMaxY = maxY - insetY;

    let best: MotionPoint = {
      x: this.randomRange(safeMinX, safeMaxX),
      y: this.randomRange(safeMinY, safeMaxY),
    };

    // Small boxes (corner, still) need a smaller hop so a target is actually found
    const desiredMinDist = insetFromBorders
      ? Math.min(120, Math.hypot(spanX, spanY) * 0.35)
      : Math.min(Math.hypot(spanX, spanY) * 0.35, SWIM_ARRIVAL_RADIUS * 3);
    for (let attempt = 0; attempt < 4; attempt++) {
      const candidate = {
        x: this.randomRange(safeMinX, safeMaxX),
        y: this.randomRange(safeMinY, safeMaxY),
      };
      if (Math.hypot(candidate.x - this.x, candidate.y - this.y) >= desiredMinDist) {
        best = candidate;
        break;
      }
    }

    return clampPointToUsableBounds(best, this.usableBounds);
  }

  private pickEdgePeekTarget(): MotionPoint {
    const { minX, maxX, minY, maxY } = this.usableBounds;
    const sides: readonly EdgeSide[] = ["left", "right", "top", "bottom"];
    const sideIndex = Math.floor(this.nextRandom() * sides.length) % sides.length;
    // Along the borders the pet peeks on the side it is already on, never across the screen
    const side =
      this.modeProfile.region === "edges" ? this.nearestSide() : (sides[sideIndex] ?? "right");
    this.activePeekSide = side;

    const insetX = Math.min(10, (maxX - minX) * 0.1);
    const insetY = Math.min(10, (maxY - minY) * 0.1);

    if (side === "left") {
      return { x: minX + insetX, y: this.randomRange(minY + insetY, maxY - insetY) };
    }
    if (side === "right") {
      return { x: maxX - insetX, y: this.randomRange(minY + insetY, maxY - insetY) };
    }
    if (side === "top") {
      return { x: this.randomRange(minX + insetX, maxX - insetX), y: minY + insetY };
    }
    return { x: this.randomRange(minX + insetX, maxX - insetX), y: maxY - insetY };
  }

  private nearestSide(): EdgeSide {
    const { minX, maxX, minY, maxY } = this.usableBounds;
    const distances: Array<[EdgeSide, number]> = [
      ["left", this.x - minX],
      ["right", maxX - this.x],
      ["top", this.y - minY],
      ["bottom", maxY - this.y],
    ];
    distances.sort((a, b) => a[1] - b[1]);
    return distances[0]?.[0] ?? "bottom";
  }

  private computeBorderAvoidance(ignoredSide: EdgeSide | null): MotionPoint {
    const { minX, maxX, minY, maxY } = this.usableBounds;
    const strength = BORDER_AVOIDANCE_STRENGTH * this.modeProfile.borderAvoidanceScale;
    if (strength <= 0) {
      return { x: 0, y: 0 };
    }
    let ax = 0;
    let ay = 0;

    if (ignoredSide !== "left") {
      const distLeft = this.x - minX;
      if (distLeft < BORDER_AVOIDANCE_DISTANCE) {
        const ratio = 1 - clamp(distLeft / BORDER_AVOIDANCE_DISTANCE, 0, 1);
        ax += ratio * ratio * strength;
      }
    }

    if (ignoredSide !== "right") {
      const distRight = maxX - this.x;
      if (distRight < BORDER_AVOIDANCE_DISTANCE) {
        const ratio = 1 - clamp(distRight / BORDER_AVOIDANCE_DISTANCE, 0, 1);
        ax -= ratio * ratio * strength;
      }
    }

    if (ignoredSide !== "top") {
      const distTop = this.y - minY;
      if (distTop < BORDER_AVOIDANCE_DISTANCE) {
        const ratio = 1 - clamp(distTop / BORDER_AVOIDANCE_DISTANCE, 0, 1);
        ay += ratio * ratio * strength;
      }
    }

    if (ignoredSide !== "bottom") {
      const distBottom = maxY - this.y;
      if (distBottom < BORDER_AVOIDANCE_DISTANCE) {
        const ratio = 1 - clamp(distBottom / BORDER_AVOIDANCE_DISTANCE, 0, 1);
        ay -= ratio * ratio * strength;
      }
    }

    return { x: ax, y: ay };
  }

  private clampOutwardVelocity(): void {
    const { minX, maxX, minY, maxY } = this.usableBounds;

    if (this.x <= minX && this.vx < 0) {
      this.vx = 0;
    } else if (this.x >= maxX && this.vx > 0) {
      this.vx = 0;
    }

    if (this.y <= minY && this.vy < 0) {
      this.vy = 0;
    } else if (this.y >= maxY && this.vy > 0) {
      this.vy = 0;
    }
  }

  private updateOrientation(dt: number): void {
    if (Math.abs(this.vx) > 6) {
      this.targetFacing = this.vx >= 0 ? 1 : -1;
    } else if (this.state === "edge_peek" && this.activePeekSide === "left") {
      this.targetFacing = -1;
    } else if (this.state === "edge_peek" && this.activePeekSide === "right") {
      this.targetFacing = 1;
    }

    const facingAlpha = 1 - Math.exp(-FACING_SMOOTH_RATE * dt);
    this.facing = clamp(this.facing + (this.targetFacing - this.facing) * facingAlpha, -1, 1);

    const speed = Math.hypot(this.vx, this.vy);
    const isPerchingTop =
      this.state === "edge_peek" && this.edgeLingering && this.activePeekSide === "top";
    const desiredTilt = isPerchingTop
      ? 0.14
      : this.state === "floating" || speed < 4
        ? 0
        : clamp((this.vy / Math.max(40, this.desiredSpeed)) * 0.28, -0.32, 0.32);

    const tiltAlpha = 1 - Math.exp(-TILT_SMOOTH_RATE * dt);
    this.tilt += (desiredTilt - this.tilt) * tiltAlpha;

    // Heading pitch: the model points along its real path, up to almost vertical
    const desiredPitch =
      this.state === "floating" ||
      (this.state === "edge_peek" && this.edgeLingering) ||
      speed < PITCH_MIN_SPEED
        ? 0
        : clamp(Math.atan2(this.vy, Math.abs(this.vx)), -PITCH_MAX_RAD, PITCH_MAX_RAD);
    const pitchAlpha = 1 - Math.exp(-PITCH_SMOOTH_RATE * dt);
    this.pitch += (desiredPitch - this.pitch) * pitchAlpha;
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

import type { MotionPoint } from "../motion/index.ts";
import {
  type CircleHitbox,
  circleToHitboxRect,
  type HitboxRect,
  isPointInCircleHitbox,
} from "../overlay/clickThrough.ts";
import type {
  Bubble,
  BubbleParticle,
  BubblePopResult,
  BubbleSplashParticle,
  NeedyBubbleState,
} from "./types.ts";

const DEFAULT_BUBBLE_LIFETIME_MIN_MS = 1100;
const DEFAULT_BUBBLE_LIFETIME_MAX_MS = 1900;
const MAX_ACTIVE_BUBBLES = 48;
const MAX_ACTIVE_SPLASH_PARTICLES = 64;
const MAX_SUBSTEP_MS = 50;
const MAX_STEP_TOTAL_MS = 30_000;

export const DEFAULT_INTERACTIVE_BUBBLE_MIN_RADIUS_PX = 11;
export const DEFAULT_INTERACTIVE_BUBBLE_MAX_RADIUS_PX = 19;
export const DEFAULT_INTERACTIVE_BUBBLE_MIN_SPEED_PX_PER_SEC = 42;
export const DEFAULT_INTERACTIVE_BUBBLE_MAX_SPEED_PX_PER_SEC = 74;
export const DEFAULT_INTERACTIVE_BUBBLE_MAX_LIFETIME_MS = 30_000;
export const DEFAULT_BUBBLE_TOP_FADE_DISTANCE_PX = 48;

const SPLASH_COLORS: readonly string[] = [
  "rgba(186, 230, 253, 0.95)",
  "rgba(125, 211, 252, 0.95)",
  "rgba(255, 255, 255, 0.95)",
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function nextRandomUnit(rng: () => number): number {
  const raw = rng();
  if (!Number.isFinite(raw)) {
    return 0.5;
  }
  return clamp(raw, 0, 0.999999);
}

function randomRange(min: number, max: number, rng: () => number): number {
  if (max <= min) {
    return min;
  }
  return min + (max - min) * nextRandomUnit(rng);
}

function sanitizePositive(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : fallback;
}

function sanitizeNonNegative(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) && value >= 0 ? value : fallback;
}

export interface SpawnBubblesOptions {
  rng?: (() => number) | undefined;
  createId?: (() => number) | undefined;
  minRadiusPx?: number | undefined;
  maxRadiusPx?: number | undefined;
  minSpeedPxPerSec?: number | undefined;
  maxSpeedPxPerSec?: number | undefined;
  minLifetimeMs?: number | undefined;
  maxLifetimeMs?: number | undefined;
}

let sequentialBubbleId = 1;

function defaultNextId(): number {
  const id = sequentialBubbleId;
  sequentialBubbleId += 1;
  return id;
}

export function spawnBubbles(
  origin: MotionPoint,
  count: number,
  options: SpawnBubblesOptions = {},
): BubbleParticle[] {
  if (!Number.isFinite(count) || count <= 0) {
    return [];
  }

  const rng = options.rng ?? Math.random;
  const createId = options.createId ?? defaultNextId;
  const safeOriginX = Number.isFinite(origin.x) ? origin.x : 0;
  const safeOriginY = Number.isFinite(origin.y) ? origin.y : 0;
  const safeCount = Math.min(20, Math.floor(count));

  const minRadius = sanitizePositive(options.minRadiusPx, 3.2);
  const maxRadius = Math.max(minRadius, sanitizePositive(options.maxRadiusPx, 8.2));
  const minSpeed = sanitizePositive(options.minSpeedPxPerSec, 42);
  const maxSpeed = Math.max(minSpeed, sanitizePositive(options.maxSpeedPxPerSec, 78));
  const minLifetime = sanitizePositive(options.minLifetimeMs, DEFAULT_BUBBLE_LIFETIME_MIN_MS);
  const maxLifetime = Math.max(
    minLifetime,
    sanitizePositive(options.maxLifetimeMs, DEFAULT_BUBBLE_LIFETIME_MAX_MS),
  );

  const created: BubbleParticle[] = [];
  for (let i = 0; i < safeCount; i++) {
    const lifetimeMs = randomRange(minLifetime, maxLifetime, rng);
    created.push({
      id: createId(),
      x: safeOriginX + randomRange(-20, 20, rng),
      y: safeOriginY + randomRange(-12, 10, rng),
      vx: randomRange(-14, 14, rng),
      vy: -randomRange(minSpeed, maxSpeed, rng),
      radius: randomRange(minRadius, maxRadius, rng),
      alpha: 0,
      ageMs: 0,
      lifetimeMs,
      wobblePhase: randomRange(0, Math.PI * 2, rng),
      wobbleAmplitude: randomRange(8, 18, rng),
      popped: false,
    });
  }

  return created;
}

function advanceBubble(
  bubble: BubbleParticle,
  deltaMs: number,
  dt: number,
  topBoundY: number | null,
  topFadeDistancePx: number,
): BubbleParticle | null {
  if (bubble.popped) {
    return null;
  }

  const ageMs = bubble.ageMs + deltaMs;
  if (ageMs >= bubble.lifetimeMs) {
    return null;
  }

  const wobblePhase = bubble.wobblePhase + dt * 5.2;
  const wobbleVx = Math.cos(wobblePhase) * bubble.wobbleAmplitude;

  const x = bubble.x + (bubble.vx + wobbleVx) * dt;
  const y = bubble.y + bubble.vy * dt;

  if (topBoundY !== null) {
    if (y + bubble.radius <= topBoundY) {
      return null;
    }
  } else if (y < -24) {
    return null;
  }

  const fadeInWindow = Math.min(180, Math.max(1, bubble.lifetimeMs * 0.14));
  const fadeOutWindow = Math.min(450, Math.max(1, bubble.lifetimeMs * 0.28));
  const fadeIn = clamp(ageMs / fadeInWindow, 0, 1);
  const fadeOut = clamp((bubble.lifetimeMs - ageMs) / fadeOutWindow, 0, 1);
  const topFade =
    topBoundY !== null && topFadeDistancePx > 0
      ? clamp((y + bubble.radius - topBoundY) / (topFadeDistancePx + bubble.radius), 0, 1)
      : 1;
  const alpha = Math.min(fadeIn, fadeOut, topFade) * 0.88;

  return {
    ...bubble,
    x,
    y,
    ageMs,
    wobblePhase,
    alpha,
  };
}

export function stepBubbles(bubbles: readonly BubbleParticle[], deltaMs: number): BubbleParticle[] {
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) {
    return bubbles.slice(-MAX_ACTIVE_BUBBLES);
  }

  const dt = Math.min(deltaMs, 250) / 1000;
  const next: BubbleParticle[] = [];

  for (const bubble of bubbles) {
    const updated = advanceBubble(bubble, deltaMs, dt, null, 0);
    if (updated) {
      next.push(updated);
    }
  }

  return next.slice(-MAX_ACTIVE_BUBBLES);
}

export function isPointInBubble(
  point: MotionPoint,
  bubble: Pick<Bubble, "x" | "y" | "radius">,
  padding = 0,
): boolean {
  return isPointInCircleHitbox(point, bubble, padding);
}

export interface BubbleSystemOptions {
  maxActiveBubbles?: number | undefined;
  maxSplashParticles?: number | undefined;
  minRadiusPx?: number | undefined;
  maxRadiusPx?: number | undefined;
  minSpeedPxPerSec?: number | undefined;
  maxSpeedPxPerSec?: number | undefined;
  maxLifetimeMs?: number | undefined;
  topFadeDistancePx?: number | undefined;
  hitTolerancePx?: number | undefined;
  rng?: (() => number) | undefined;
  createBubbleId?: (() => number) | undefined;
  createSplashId?: (() => number) | undefined;
}

export class BubbleSystem {
  private readonly maxActiveBubbles: number;
  private readonly maxSplashParticles: number;
  private readonly minRadiusPx: number;
  private readonly maxRadiusPx: number;
  private readonly minSpeedPxPerSec: number;
  private readonly maxSpeedPxPerSec: number;
  private readonly maxLifetimeMs: number;
  private readonly topFadeDistancePx: number;
  private readonly hitTolerancePx: number;
  private radiusScale = 1;
  private readonly rng: () => number;
  private readonly createBubbleId: () => number;
  private readonly createSplashId: () => number;

  private bubbles: Bubble[] = [];
  private splashParticles: BubbleSplashParticle[] = [];
  private nextSequentialBubbleId = 1;
  private nextSequentialSplashId = 1;

  constructor(options: BubbleSystemOptions = {}) {
    this.maxActiveBubbles = Math.max(
      1,
      Math.floor(sanitizePositive(options.maxActiveBubbles, MAX_ACTIVE_BUBBLES)),
    );
    this.maxSplashParticles = Math.max(
      1,
      Math.floor(sanitizePositive(options.maxSplashParticles, MAX_ACTIVE_SPLASH_PARTICLES)),
    );
    this.minRadiusPx = sanitizePositive(
      options.minRadiusPx,
      DEFAULT_INTERACTIVE_BUBBLE_MIN_RADIUS_PX,
    );
    this.maxRadiusPx = Math.max(
      this.minRadiusPx,
      sanitizePositive(options.maxRadiusPx, DEFAULT_INTERACTIVE_BUBBLE_MAX_RADIUS_PX),
    );
    this.minSpeedPxPerSec = sanitizePositive(
      options.minSpeedPxPerSec,
      DEFAULT_INTERACTIVE_BUBBLE_MIN_SPEED_PX_PER_SEC,
    );
    this.maxSpeedPxPerSec = Math.max(
      this.minSpeedPxPerSec,
      sanitizePositive(options.maxSpeedPxPerSec, DEFAULT_INTERACTIVE_BUBBLE_MAX_SPEED_PX_PER_SEC),
    );
    this.maxLifetimeMs = sanitizePositive(
      options.maxLifetimeMs,
      DEFAULT_INTERACTIVE_BUBBLE_MAX_LIFETIME_MS,
    );
    this.topFadeDistancePx = sanitizeNonNegative(
      options.topFadeDistancePx,
      DEFAULT_BUBBLE_TOP_FADE_DISTANCE_PX,
    );
    this.hitTolerancePx = sanitizeNonNegative(options.hitTolerancePx, 0);
    this.rng = options.rng ?? Math.random;
    this.createBubbleId =
      options.createBubbleId ??
      (() => {
        const id = this.nextSequentialBubbleId;
        this.nextSequentialBubbleId += 1;
        return id;
      });
    this.createSplashId =
      options.createSplashId ??
      (() => {
        const id = this.nextSequentialSplashId;
        this.nextSequentialSplashId += 1;
        return id;
      });
  }

  /** Scales the radius of bubbles spawned from now on (user "bubble size" preference) */
  setRadiusScale(scale: number): void {
    this.radiusScale = Number.isFinite(scale) ? clamp(scale, 0.1, 2) : 1;
  }

  getRadiusScale(): number {
    return this.radiusScale;
  }

  spawn(origin: MotionPoint, count: number): Bubble[] {
    const spawned = spawnBubbles(origin, count, {
      rng: this.rng,
      createId: this.createBubbleId,
      minRadiusPx: this.minRadiusPx * this.radiusScale,
      maxRadiusPx: this.maxRadiusPx * this.radiusScale,
      minSpeedPxPerSec: this.minSpeedPxPerSec,
      maxSpeedPxPerSec: this.maxSpeedPxPerSec,
      minLifetimeMs: this.maxLifetimeMs,
      maxLifetimeMs: this.maxLifetimeMs,
    });

    if (spawned.length === 0) {
      return [];
    }

    this.bubbles = [...this.bubbles, ...spawned].slice(-this.maxActiveBubbles);
    return spawned.map((bubble) => ({ ...bubble }));
  }

  step(deltaMs: number, topBoundY = 0): void {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) {
      return;
    }

    const safeTopBoundY = Number.isFinite(topBoundY) ? topBoundY : 0;
    let remainingMs = Math.min(deltaMs, MAX_STEP_TOTAL_MS);

    while (remainingMs > 0) {
      const sliceMs = Math.min(remainingMs, MAX_SUBSTEP_MS);
      const dt = sliceMs / 1000;
      this.stepBubblesSlice(sliceMs, dt, safeTopBoundY);
      this.stepSplashSlice(sliceMs, dt);
      remainingMs -= sliceMs;
    }
  }

  findBubbleAt(point: MotionPoint, tolerancePx = this.hitTolerancePx): Bubble | null {
    const safeTolerance = sanitizeNonNegative(tolerancePx, 0);
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const bubble = this.bubbles[i];
      if (bubble && !bubble.popped && isPointInBubble(point, bubble, safeTolerance)) {
        return { ...bubble };
      }
    }
    return null;
  }

  popAtPoint(point: MotionPoint, tolerancePx = this.hitTolerancePx): BubblePopResult {
    const safeTolerance = sanitizeNonNegative(tolerancePx, 0);
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const bubble = this.bubbles[i];
      if (bubble && !bubble.popped && isPointInBubble(point, bubble, safeTolerance)) {
        return this.popAtIndex(i);
      }
    }

    return {
      popped: false,
      bubble: null,
      splashParticles: [],
    };
  }

  popById(id: number): BubblePopResult {
    const index = this.bubbles.findIndex((bubble) => bubble.id === id && !bubble.popped);
    if (index < 0) {
      return {
        popped: false,
        bubble: null,
        splashParticles: [],
      };
    }
    return this.popAtIndex(index);
  }

  getBubbles(): readonly Bubble[] {
    return this.bubbles.map((bubble) => ({ ...bubble }));
  }

  getSplashParticles(): readonly BubbleSplashParticle[] {
    return this.splashParticles.map((particle) => ({ ...particle }));
  }

  getActiveBubbleCount(): number {
    return this.bubbles.length;
  }

  getCircleHitboxes(): CircleHitbox[] {
    return this.bubbles
      .filter((bubble) => !bubble.popped)
      .map((bubble) => ({
        x: bubble.x,
        y: bubble.y,
        radius: bubble.radius,
      }));
  }

  getHitboxRects(): HitboxRect[] {
    return this.getCircleHitboxes().map(circleToHitboxRect);
  }

  clear(): void {
    this.bubbles = [];
    this.splashParticles = [];
  }

  private popAtIndex(index: number): BubblePopResult {
    const target = this.bubbles[index];
    if (!target) {
      return {
        popped: false,
        bubble: null,
        splashParticles: [],
      };
    }

    this.bubbles.splice(index, 1);
    const poppedBubble: Bubble = {
      ...target,
      popped: true,
    };

    const splashParticles = this.createSplashBurst(poppedBubble);
    this.splashParticles = [...this.splashParticles, ...splashParticles].slice(
      -this.maxSplashParticles,
    );

    return {
      popped: true,
      bubble: poppedBubble,
      splashParticles: splashParticles.map((particle) => ({ ...particle })),
    };
  }

  private createSplashBurst(bubble: Bubble): BubbleSplashParticle[] {
    const dropletCount = 8;
    const created: BubbleSplashParticle[] = [];

    for (let i = 0; i < dropletCount; i++) {
      const baseAngle = (i / dropletCount) * Math.PI * 2;
      const angle = baseAngle + randomRange(-0.28, 0.28, this.rng);
      const speed = randomRange(52, 118, this.rng);
      const startOffset = bubble.radius * randomRange(0.55, 0.95, this.rng);
      const colorIndex = Math.floor(nextRandomUnit(this.rng) * SPLASH_COLORS.length);
      const color = SPLASH_COLORS[colorIndex] ?? "rgba(186, 230, 253, 0.95)";

      created.push({
        id: this.createSplashId(),
        x: bubble.x + Math.cos(angle) * startOffset,
        y: bubble.y + Math.sin(angle) * startOffset,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 18,
        radius: randomRange(1.8, 3.6, this.rng),
        alpha: 0.95,
        ageMs: 0,
        lifetimeMs: randomRange(320, 520, this.rng),
        color,
      });
    }

    return created;
  }

  private stepBubblesSlice(sliceMs: number, dt: number, topBoundY: number): void {
    if (this.bubbles.length === 0) {
      return;
    }

    const next: Bubble[] = [];
    for (const bubble of this.bubbles) {
      const updated = advanceBubble(bubble, sliceMs, dt, topBoundY, this.topFadeDistancePx);
      if (updated) {
        next.push(updated);
      }
    }
    this.bubbles = next.slice(-this.maxActiveBubbles);
  }

  private stepSplashSlice(sliceMs: number, dt: number): void {
    if (this.splashParticles.length === 0) {
      return;
    }

    const drag = Math.exp(-2.8 * dt);
    const next: BubbleSplashParticle[] = [];

    for (const particle of this.splashParticles) {
      const ageMs = particle.ageMs + sliceMs;
      if (ageMs >= particle.lifetimeMs) {
        continue;
      }

      const progress = clamp(ageMs / particle.lifetimeMs, 0, 1);
      const vx = particle.vx * drag;
      const vy = particle.vy * drag + 190 * dt;

      next.push({
        ...particle,
        x: particle.x + vx * dt,
        y: particle.y + vy * dt,
        vx,
        vy,
        ageMs,
        alpha: clamp(1 - progress, 0, 1) * 0.95,
      });
    }

    this.splashParticles = next.slice(-this.maxSplashParticles);
  }
}

export function createNeedyBubbleState(text: string, durationMs = 4200): NeedyBubbleState {
  const safeDuration = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 4200;
  return {
    text,
    elapsedMs: 0,
    durationMs: safeDuration,
    alpha: 0,
  };
}

export function stepNeedyBubble(
  current: NeedyBubbleState | null,
  deltaMs: number,
): NeedyBubbleState | null {
  if (!current) {
    return null;
  }
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) {
    return current;
  }

  const elapsedMs = current.elapsedMs + deltaMs;
  if (elapsedMs >= current.durationMs) {
    return null;
  }

  const fadeIn = clamp(elapsedMs / 280, 0, 1);
  const fadeOut = clamp((current.durationMs - elapsedMs) / 450, 0, 1);

  return {
    ...current,
    elapsedMs,
    alpha: Math.min(fadeIn, fadeOut),
  };
}

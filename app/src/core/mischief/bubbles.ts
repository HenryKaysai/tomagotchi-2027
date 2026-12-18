import type { MotionPoint } from "../motion/index.ts";
import type { BubbleParticle, NeedyBubbleState } from "./types.ts";

const DEFAULT_BUBBLE_LIFETIME_MIN_MS = 1100;
const DEFAULT_BUBBLE_LIFETIME_MAX_MS = 1900;
const MAX_ACTIVE_BUBBLES = 48;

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
  return min + (max - min) * nextRandomUnit(rng);
}

export interface SpawnBubblesOptions {
  rng?: (() => number) | undefined;
  createId?: (() => number) | undefined;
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

  const created: BubbleParticle[] = [];
  for (let i = 0; i < safeCount; i++) {
    const lifetimeMs = randomRange(
      DEFAULT_BUBBLE_LIFETIME_MIN_MS,
      DEFAULT_BUBBLE_LIFETIME_MAX_MS,
      rng,
    );
    created.push({
      id: createId(),
      x: safeOriginX + randomRange(-20, 20, rng),
      y: safeOriginY + randomRange(-12, 10, rng),
      vx: randomRange(-14, 14, rng),
      vy: randomRange(-78, -42, rng),
      radius: randomRange(3.2, 8.2, rng),
      alpha: 0,
      ageMs: 0,
      lifetimeMs,
      wobblePhase: randomRange(0, Math.PI * 2, rng),
      wobbleAmplitude: randomRange(8, 18, rng),
    });
  }

  return created;
}

export function stepBubbles(bubbles: readonly BubbleParticle[], deltaMs: number): BubbleParticle[] {
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) {
    return bubbles.slice(-MAX_ACTIVE_BUBBLES);
  }

  const dt = Math.min(deltaMs, 250) / 1000;
  const next: BubbleParticle[] = [];

  for (const bubble of bubbles) {
    const ageMs = bubble.ageMs + deltaMs;
    if (ageMs >= bubble.lifetimeMs) {
      continue;
    }

    const progress = clamp(ageMs / bubble.lifetimeMs, 0, 1);
    const wobblePhase = bubble.wobblePhase + dt * 5.2;
    const wobbleVx = Math.cos(wobblePhase) * bubble.wobbleAmplitude;

    const x = bubble.x + (bubble.vx + wobbleVx) * dt;
    const y = bubble.y + bubble.vy * dt;
    if (y < -24) {
      continue;
    }

    const fadeIn = clamp(progress / 0.14, 0, 1);
    const fadeOut = clamp((1 - progress) / 0.28, 0, 1);
    const alpha = Math.min(fadeIn, fadeOut) * 0.88;

    next.push({
      ...bubble,
      x,
      y,
      ageMs,
      wobblePhase,
      alpha,
    });
  }

  return next.slice(-MAX_ACTIVE_BUBBLES);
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

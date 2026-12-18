import {
  clampPointToUsableBounds,
  type MotionPoint,
  type UsableMotionBounds,
} from "../motion/index.ts";
import { type HitboxRect, isPointInHitbox } from "../overlay/clickThrough.ts";
import { spawnInteractionParticles } from "./particles.ts";
import type {
  InteractionParticle,
  PetExpression,
  PetInteractionControllerOptions,
  PetInteractionEventKind,
  PetInteractionResult,
  PetInteractionState,
  PetSource,
  PointerInteractionContext,
  PointerMoveContext,
} from "./types.ts";

export const DEFAULT_POKE_THRESHOLD = 4;
export const DEFAULT_POKE_WINDOW_MS = 2_000;
export const DEFAULT_DRAG_THRESHOLD_PX = 5;
export const DEFAULT_PET_STROKE_DISTANCE_PX = 28;
export const DEFAULT_PET_STROKE_COOLDOWN_MS = 320;
export const DEFAULT_PETTED_DURATION_MS = 1_800;
export const DEFAULT_GRUMPY_CUTE_DURATION_MS = 2_400;
export const GRUMPY_CALM_DOWN_FADE_MS = 500;

function sanitizePositiveInt(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return Math.max(1, Math.floor(value));
}

function sanitizePositiveNumber(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return value;
}

function sanitizeNonNegativeNumber(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

function getHitboxCenter(hitbox: HitboxRect): MotionPoint {
  return {
    x: hitbox.x + hitbox.width / 2,
    y: hitbox.y + hitbox.height / 2,
  };
}

function isValidPoint(point: MotionPoint): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}

export class PetInteractionController {
  private readonly hitboxPadding: number;
  private readonly pokeThreshold: number;
  private readonly pokeWindowMs: number;
  private readonly dragThresholdPx: number;
  private readonly petStrokeDistancePx: number;
  private readonly petStrokeCooldownMs: number;
  private readonly pettedDurationMs: number;
  private readonly grumpyCuteDurationMs: number;
  private readonly rng: () => number;
  private readonly createParticleId: (() => number) | undefined;

  private state: PetInteractionState = "idle";
  private stateRemainingMs = 0;

  private pressed = false;
  private pressStartPoint: MotionPoint | null = null;
  private dragOffset: MotionPoint = { x: 0, y: 0 };

  private lastHoverPoint: MotionPoint | null = null;
  private strokeDistancePx = 0;
  private lastStrokePetAtMs: number | null = null;

  private pokeTimestamps: number[] = [];

  constructor(options: PetInteractionControllerOptions = {}) {
    this.hitboxPadding = sanitizeNonNegativeNumber(options.hitboxPadding, 0);
    this.pokeThreshold = sanitizePositiveInt(options.pokeThreshold, DEFAULT_POKE_THRESHOLD);
    this.pokeWindowMs = sanitizePositiveNumber(options.pokeWindowMs, DEFAULT_POKE_WINDOW_MS);
    this.dragThresholdPx = sanitizePositiveNumber(
      options.dragThresholdPx,
      DEFAULT_DRAG_THRESHOLD_PX,
    );
    this.petStrokeDistancePx = sanitizePositiveNumber(
      options.petStrokeDistancePx,
      DEFAULT_PET_STROKE_DISTANCE_PX,
    );
    this.petStrokeCooldownMs = sanitizeNonNegativeNumber(
      options.petStrokeCooldownMs,
      DEFAULT_PET_STROKE_COOLDOWN_MS,
    );
    this.pettedDurationMs = sanitizePositiveNumber(
      options.pettedDurationMs,
      DEFAULT_PETTED_DURATION_MS,
    );
    this.grumpyCuteDurationMs = sanitizePositiveNumber(
      options.grumpyCuteDurationMs,
      DEFAULT_GRUMPY_CUTE_DURATION_MS,
    );
    this.rng = options.rng ?? Math.random;
    this.createParticleId = options.createParticleId;
  }

  getState(): PetInteractionState {
    return this.state;
  }

  isActive(): boolean {
    return this.state !== "idle";
  }

  isDragging(): boolean {
    return this.state === "dragging";
  }

  getExpression(): PetExpression {
    if (this.state === "petted") {
      return "happy";
    }
    if (this.state === "grumpy_cute") {
      return "grumpy_cute";
    }
    if (this.state === "dragging") {
      return "curious";
    }
    return "neutral";
  }

  getGrumpyIntensity(): number {
    if (this.state !== "grumpy_cute" || this.stateRemainingMs <= 0) {
      return 0;
    }
    const fadeMs = Math.min(GRUMPY_CALM_DOWN_FADE_MS, this.grumpyCuteDurationMs);
    if (this.stateRemainingMs >= fadeMs) {
      return 1;
    }
    return Math.max(0, Math.min(1, this.stateRemainingMs / fadeMs));
  }

  getPokeCount(referenceTimestampMs?: number): number {
    if (referenceTimestampMs !== undefined && Number.isFinite(referenceTimestampMs)) {
      this.prunePokeTimestamps(referenceTimestampMs);
    }
    return this.pokeTimestamps.length;
  }

  pointerDown(ctx: PointerInteractionContext): PetInteractionResult {
    if (
      (ctx.button !== undefined && ctx.button !== 0) ||
      !isValidPoint(ctx.point) ||
      !Number.isFinite(ctx.timestampMs)
    ) {
      return this.buildResult(null, null, null, []);
    }

    if (!isPointInHitbox(ctx.point, ctx.hitbox, this.hitboxPadding)) {
      this.pressed = false;
      this.pressStartPoint = null;
      return this.buildResult(null, null, null, []);
    }

    const center = getHitboxCenter(ctx.hitbox);
    this.pressed = true;
    this.pressStartPoint = { x: ctx.point.x, y: ctx.point.y };
    this.dragOffset = {
      x: center.x - ctx.point.x,
      y: center.y - ctx.point.y,
    };

    return this.buildResult(null, null, null, []);
  }

  pointerMove(ctx: PointerMoveContext): PetInteractionResult {
    if (!isValidPoint(ctx.point) || !Number.isFinite(ctx.timestampMs)) {
      return this.buildResult(null, null, null, []);
    }

    if (this.pressed && this.pressStartPoint) {
      if (this.state === "dragging") {
        const position = this.computeClampedDragPosition(ctx.point, ctx.bounds);
        return this.buildResult("dragMove", null, position, []);
      }

      const movedPx = Math.hypot(
        ctx.point.x - this.pressStartPoint.x,
        ctx.point.y - this.pressStartPoint.y,
      );
      if (movedPx >= this.dragThresholdPx) {
        this.state = "dragging";
        this.stateRemainingMs = 0;
        this.pokeTimestamps = [];
        this.lastHoverPoint = null;
        this.strokeDistancePx = 0;
        const position = this.computeClampedDragPosition(ctx.point, ctx.bounds);
        return this.buildResult("dragStart", null, position, []);
      }

      return this.buildResult(null, null, null, []);
    }

    // Hover petting does not immediately override an active grumpy_cute reaction.
    if (this.state === "grumpy_cute" || this.state === "dragging") {
      return this.buildResult(null, null, null, []);
    }

    if (!isPointInHitbox(ctx.point, ctx.hitbox, this.hitboxPadding)) {
      this.lastHoverPoint = null;
      this.strokeDistancePx = 0;
      return this.buildResult(null, null, null, []);
    }

    if (this.lastHoverPoint) {
      this.strokeDistancePx += Math.hypot(
        ctx.point.x - this.lastHoverPoint.x,
        ctx.point.y - this.lastHoverPoint.y,
      );
    }
    this.lastHoverPoint = { x: ctx.point.x, y: ctx.point.y };

    const cooldownElapsed =
      this.lastStrokePetAtMs === null ||
      ctx.timestampMs - this.lastStrokePetAtMs >= this.petStrokeCooldownMs;

    if (this.strokeDistancePx >= this.petStrokeDistancePx && cooldownElapsed) {
      this.strokeDistancePx = 0;
      this.lastStrokePetAtMs = ctx.timestampMs;
      return this.triggerPet("stroke", getHitboxCenter(ctx.hitbox));
    }

    return this.buildResult(null, null, null, []);
  }

  pointerUp(ctx: PointerInteractionContext): PetInteractionResult {
    if (
      (ctx.button !== undefined && ctx.button !== 0) ||
      !this.pressed ||
      !isValidPoint(ctx.point) ||
      !Number.isFinite(ctx.timestampMs)
    ) {
      return this.buildResult(null, null, null, []);
    }

    const wasDragging = this.state === "dragging";
    this.pressed = false;
    this.pressStartPoint = null;

    if (wasDragging) {
      const position = this.computeClampedDragPosition(ctx.point, ctx.bounds);
      this.dragOffset = { x: 0, y: 0 };
      this.state = "idle";
      this.stateRemainingMs = 0;
      return this.buildResult("dragEnd", null, position, []);
    }

    this.dragOffset = { x: 0, y: 0 };
    this.prunePokeTimestamps(ctx.timestampMs);
    this.pokeTimestamps.push(ctx.timestampMs);
    const pokeCount = this.pokeTimestamps.length;

    if (pokeCount >= this.pokeThreshold) {
      this.pokeTimestamps = [];
      this.state = "grumpy_cute";
      this.stateRemainingMs = this.grumpyCuteDurationMs;
      this.strokeDistancePx = 0;
      return this.buildResult("poke", null, null, [], pokeCount);
    }

    if (this.state === "grumpy_cute") {
      return this.buildResult("poke", null, null, [], pokeCount);
    }

    return this.triggerPet("click", getHitboxCenter(ctx.hitbox), pokeCount);
  }

  pointerCancel(): PetInteractionResult {
    this.pressed = false;
    this.pressStartPoint = null;
    this.dragOffset = { x: 0, y: 0 };
    this.lastHoverPoint = null;
    this.strokeDistancePx = 0;

    if (this.state === "dragging") {
      this.state = "idle";
      this.stateRemainingMs = 0;
    }

    return this.buildResult(null, null, null, []);
  }

  step(deltaMs: number): PetInteractionState {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) {
      return this.state;
    }

    if (this.state === "petted" || this.state === "grumpy_cute") {
      this.stateRemainingMs = Math.max(0, this.stateRemainingMs - deltaMs);
      if (this.stateRemainingMs === 0) {
        this.state = "idle";
      }
    }

    return this.state;
  }

  reset(): void {
    this.state = "idle";
    this.stateRemainingMs = 0;
    this.pressed = false;
    this.pressStartPoint = null;
    this.dragOffset = { x: 0, y: 0 };
    this.lastHoverPoint = null;
    this.strokeDistancePx = 0;
    this.lastStrokePetAtMs = null;
    this.pokeTimestamps = [];
  }

  private triggerPet(
    source: PetSource,
    origin: MotionPoint,
    pokeCountOverride?: number,
  ): PetInteractionResult {
    this.state = "petted";
    this.stateRemainingMs = this.pettedDurationMs;
    const spawned = spawnInteractionParticles(origin, source === "click" ? 6 : 5, {
      rng: this.rng,
      createId: this.createParticleId,
    });
    return this.buildResult("pet", source, null, spawned, pokeCountOverride);
  }

  private computeClampedDragPosition(point: MotionPoint, bounds: UsableMotionBounds): MotionPoint {
    return clampPointToUsableBounds(
      {
        x: point.x + this.dragOffset.x,
        y: point.y + this.dragOffset.y,
      },
      bounds,
    );
  }

  private prunePokeTimestamps(nowMs: number): void {
    const cutoff = nowMs - this.pokeWindowMs;
    this.pokeTimestamps = this.pokeTimestamps.filter((ts) => ts >= cutoff && ts <= nowMs);
  }

  private buildResult(
    event: PetInteractionEventKind | null,
    petSource: PetSource | null,
    position: MotionPoint | null,
    spawnedParticles: InteractionParticle[],
    pokeCountOverride?: number,
  ): PetInteractionResult {
    return {
      event,
      petSource,
      state: this.state,
      expression: this.getExpression(),
      position,
      pokeCount: pokeCountOverride ?? this.pokeTimestamps.length,
      spawnedParticles,
    };
  }
}

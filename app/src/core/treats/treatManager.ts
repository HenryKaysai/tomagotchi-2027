import { spawnInteractionParticles } from "../interaction/particles.ts";
import type { InteractionParticle } from "../interaction/types.ts";
import type { MotionPoint, UsableMotionBounds } from "../motion/index.ts";
import type {
  Treat,
  TreatBehaviorState,
  TreatManagerOptions,
  TreatStepInput,
  TreatStepResult,
} from "./types.ts";

export const DEFAULT_MAX_ACTIVE_TREATS = 3;
export const DEFAULT_EAT_RADIUS_PX = 28;
export const DEFAULT_EATING_DURATION_MS = 1_250;
export const DEFAULT_TREAT_CHASE_SPEED_PX_PER_SEC = 220;
export const DEFAULT_TREAT_FALL_MIN_PX_PER_SEC = 22;
export const DEFAULT_TREAT_FALL_MAX_PX_PER_SEC = 34;
export const DEFAULT_TREAT_RADIUS_PX = 10;

const MAX_STEP_DELTA_MS = 250;
const BOTTOM_REST_MARGIN_PX = 6;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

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

export class TreatManager {
  private readonly maxTreats: number;
  private readonly eatRadiusPx: number;
  private readonly eatingDurationMs: number;
  private readonly chaseSpeedPxPerSec: number;
  private readonly fallSpeedMinPxPerSec: number;
  private readonly fallSpeedMaxPxPerSec: number;
  private readonly rng: () => number;
  private readonly createTreatId: () => number;
  private readonly createParticleId: (() => number) | undefined;

  private treats: Treat[] = [];
  private state: TreatBehaviorState = "idle";
  private eatingRemainingMs = 0;
  private nextSequentialId = 1;

  constructor(options: TreatManagerOptions = {}) {
    this.maxTreats = sanitizePositiveInt(options.maxTreats, DEFAULT_MAX_ACTIVE_TREATS);
    this.eatRadiusPx = sanitizePositiveNumber(options.eatRadiusPx, DEFAULT_EAT_RADIUS_PX);
    this.eatingDurationMs = sanitizePositiveNumber(
      options.eatingDurationMs,
      DEFAULT_EATING_DURATION_MS,
    );
    this.chaseSpeedPxPerSec = sanitizePositiveNumber(
      options.chaseSpeedPxPerSec,
      DEFAULT_TREAT_CHASE_SPEED_PX_PER_SEC,
    );
    const minFall = sanitizePositiveNumber(
      options.fallSpeedMinPxPerSec,
      DEFAULT_TREAT_FALL_MIN_PX_PER_SEC,
    );
    const maxFall = sanitizePositiveNumber(
      options.fallSpeedMaxPxPerSec,
      DEFAULT_TREAT_FALL_MAX_PX_PER_SEC,
    );
    this.fallSpeedMinPxPerSec = Math.min(minFall, maxFall);
    this.fallSpeedMaxPxPerSec = Math.max(minFall, maxFall);
    this.rng = options.rng ?? Math.random;
    this.createTreatId =
      options.createTreatId ??
      (() => {
        const id = this.nextSequentialId;
        this.nextSequentialId += 1;
        return id;
      });
    this.createParticleId = options.createParticleId;
  }

  getState(): TreatBehaviorState {
    return this.state;
  }

  isActive(): boolean {
    return this.state !== "idle";
  }

  isEating(): boolean {
    return this.state === "eating";
  }

  getMaxTreats(): number {
    return this.maxTreats;
  }

  getChaseSpeedPxPerSec(): number {
    return this.chaseSpeedPxPerSec;
  }

  getEatingDurationMs(): number {
    return this.eatingDurationMs;
  }

  getActiveTreatCount(): number {
    return this.treats.length;
  }

  getTreats(): readonly Treat[] {
    return this.treats.map((treat) => ({ ...treat }));
  }

  clear(): void {
    this.treats = [];
    this.state = "idle";
    this.eatingRemainingMs = 0;
  }

  spawnTreat(bounds: UsableMotionBounds, position?: MotionPoint): Treat | null {
    if (this.treats.length >= this.maxTreats) {
      return null;
    }

    const spanX = Math.max(0, bounds.maxX - bounds.minX);
    const spanY = Math.max(0, bounds.maxY - bounds.minY);
    const insetX = Math.min(28, spanX * 0.14);

    let spawnX: number;
    let spawnY: number;
    if (position && Number.isFinite(position.x) && Number.isFinite(position.y)) {
      spawnX = clamp(position.x, bounds.minX, bounds.maxX);
      spawnY = clamp(position.y, bounds.minY, bounds.maxY);
    } else {
      spawnX = this.randomRange(bounds.minX + insetX, bounds.maxX - insetX);
      const topBand = Math.min(42, spanY * 0.2);
      spawnY = clamp(
        bounds.minY + this.randomRange(4, Math.max(4, topBand)),
        bounds.minY,
        bounds.maxY,
      );
    }

    const treat: Treat = {
      id: this.createTreatId(),
      x: spawnX,
      y: spawnY,
      vx: 0,
      vy: this.randomRange(this.fallSpeedMinPxPerSec, this.fallSpeedMaxPxPerSec),
      swayPhase: this.randomRange(0, Math.PI * 2),
      swayAmplitude: this.randomRange(8, 16),
      radius: DEFAULT_TREAT_RADIUS_PX,
      ageMs: 0,
    };

    this.treats.push(treat);
    if (this.state === "idle") {
      this.state = "chasing_treat";
    }

    return { ...treat };
  }

  selectClosestTreat(petPosition: MotionPoint): Treat | null {
    if (this.treats.length === 0) {
      return null;
    }
    const petX = Number.isFinite(petPosition.x) ? petPosition.x : 0;
    const petY = Number.isFinite(petPosition.y) ? petPosition.y : 0;

    let closest: Treat | null = null;
    let closestDist = Number.POSITIVE_INFINITY;

    for (const treat of this.treats) {
      const dist = Math.hypot(treat.x - petX, treat.y - petY);
      if (dist < closestDist) {
        closestDist = dist;
        closest = treat;
      }
    }

    return closest ? { ...closest } : null;
  }

  step(input: TreatStepInput): TreatStepResult {
    const safeDeltaMs = Number.isFinite(input.deltaMs) && input.deltaMs > 0 ? input.deltaMs : 0;
    const paused = input.paused ?? false;

    if (!paused && safeDeltaMs > 0) {
      this.advanceTreatsMotion(safeDeltaMs, input.bounds);
    }

    if (paused) {
      return {
        state: this.state,
        targetTreat:
          this.state === "chasing_treat" ? this.selectClosestTreat(input.petPosition) : null,
        consumedTreat: null,
        chaseTarget: null,
        chaseSpeedPxPerSec: null,
        expression:
          this.state === "eating" ? "happy" : this.state === "chasing_treat" ? "curious" : null,
        eatingProgress:
          this.state === "eating"
            ? clamp(1 - this.eatingRemainingMs / this.eatingDurationMs, 0, 1)
            : 0,
        spawnedParticles: [],
        treats: this.getTreats(),
      };
    }

    if (this.state === "eating") {
      this.eatingRemainingMs = Math.max(0, this.eatingRemainingMs - safeDeltaMs);
      if (this.eatingRemainingMs > 0) {
        return {
          state: "eating",
          targetTreat: null,
          consumedTreat: null,
          chaseTarget: null,
          chaseSpeedPxPerSec: null,
          expression: "happy",
          eatingProgress: clamp(1 - this.eatingRemainingMs / this.eatingDurationMs, 0, 1),
          spawnedParticles: [],
          treats: this.getTreats(),
        };
      }
    }

    if (this.treats.length === 0) {
      this.state = "idle";
      this.eatingRemainingMs = 0;
      return {
        state: "idle",
        targetTreat: null,
        consumedTreat: null,
        chaseTarget: null,
        chaseSpeedPxPerSec: null,
        expression: null,
        eatingProgress: 0,
        spawnedParticles: [],
        treats: [],
      };
    }

    const closest = this.selectClosestTreat(input.petPosition);
    if (!closest) {
      this.state = "idle";
      return {
        state: "idle",
        targetTreat: null,
        consumedTreat: null,
        chaseTarget: null,
        chaseSpeedPxPerSec: null,
        expression: null,
        eatingProgress: 0,
        spawnedParticles: [],
        treats: [],
      };
    }

    const petX = Number.isFinite(input.petPosition.x) ? input.petPosition.x : closest.x;
    const petY = Number.isFinite(input.petPosition.y) ? input.petPosition.y : closest.y;
    const distance = Math.hypot(closest.x - petX, closest.y - petY);

    if (distance <= this.eatRadiusPx) {
      this.treats = this.treats.filter((item) => item.id !== closest.id);
      this.state = "eating";
      this.eatingRemainingMs = this.eatingDurationMs;

      const spawnedParticles: InteractionParticle[] = spawnInteractionParticles(
        { x: closest.x, y: closest.y },
        8,
        {
          rng: this.rng,
          createId: this.createParticleId,
        },
      );

      return {
        state: "eating",
        targetTreat: null,
        consumedTreat: closest,
        chaseTarget: null,
        chaseSpeedPxPerSec: null,
        expression: "happy",
        eatingProgress: 0,
        spawnedParticles,
        treats: this.getTreats(),
      };
    }

    this.state = "chasing_treat";
    return {
      state: "chasing_treat",
      targetTreat: closest,
      consumedTreat: null,
      chaseTarget: { x: closest.x, y: closest.y },
      chaseSpeedPxPerSec: this.chaseSpeedPxPerSec,
      expression: "curious",
      eatingProgress: 0,
      spawnedParticles: [],
      treats: this.getTreats(),
    };
  }

  private advanceTreatsMotion(deltaMs: number, bounds: UsableMotionBounds): void {
    const dt = Math.min(deltaMs, MAX_STEP_DELTA_MS) / 1000;
    const restY = Math.max(bounds.minY, bounds.maxY - BOTTOM_REST_MARGIN_PX);

    for (const treat of this.treats) {
      treat.ageMs += deltaMs;
      treat.swayPhase += dt * 2.4;

      const swayVx = Math.cos(treat.swayPhase) * treat.swayAmplitude;
      treat.x = clamp(treat.x + (treat.vx + swayVx) * dt, bounds.minX, bounds.maxX);

      if (treat.y < restY && treat.vy > 0) {
        treat.y = Math.min(restY, treat.y + treat.vy * dt);
        if (treat.y >= restY) {
          treat.vy = 0;
        }
      } else {
        const bobY = restY + Math.sin(treat.swayPhase * 1.15) * 3;
        treat.y = clamp(bobY, bounds.minY, bounds.maxY);
        treat.vy = 0;
      }
    }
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

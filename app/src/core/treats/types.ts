import type { InteractionParticle } from "../interaction/types.ts";
import type { MotionPoint, UsableMotionBounds } from "../motion/index.ts";

export type TreatBehaviorState = "idle" | "chasing_treat" | "eating";

export interface Treat {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  swayPhase: number;
  swayAmplitude: number;
  radius: number;
  ageMs: number;
}

export interface TreatManagerOptions {
  maxTreats?: number | undefined;
  eatRadiusPx?: number | undefined;
  eatingDurationMs?: number | undefined;
  chaseSpeedPxPerSec?: number | undefined;
  fallSpeedMinPxPerSec?: number | undefined;
  fallSpeedMaxPxPerSec?: number | undefined;
  rng?: (() => number) | undefined;
  createTreatId?: (() => number) | undefined;
  createParticleId?: (() => number) | undefined;
}

export interface TreatStepInput {
  deltaMs: number;
  petPosition: MotionPoint;
  bounds: UsableMotionBounds;
  paused?: boolean | undefined;
}

export interface TreatStepResult {
  state: TreatBehaviorState;
  targetTreat: Treat | null;
  consumedTreat: Treat | null;
  chaseTarget: MotionPoint | null;
  chaseSpeedPxPerSec: number | null;
  expression: "curious" | "happy" | null;
  eatingProgress: number;
  spawnedParticles: InteractionParticle[];
  treats: readonly Treat[];
}

import type { MotionPoint, UsableMotionBounds } from "../motion/index.ts";
import type { HitboxRect } from "../overlay/clickThrough.ts";

export type PetInteractionState = "idle" | "petted" | "grumpy_cute" | "dragging";

export type PetExpression = "neutral" | "happy" | "curious" | "grumpy_cute";

export type PetInteractionEventKind = "pet" | "poke" | "dragStart" | "dragMove" | "dragEnd";

export type PetSource = "click" | "stroke";

export type InteractionParticleKind = "heart" | "sparkle";

export interface InteractionParticle {
  id: number;
  kind: InteractionParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  rotationSpeed: number;
  alpha: number;
  ageMs: number;
  lifetimeMs: number;
  swayPhase: number;
  swayAmplitude: number;
  color: string;
}

export interface PointerInteractionContext {
  point: MotionPoint;
  timestampMs: number;
  hitbox: HitboxRect;
  bounds: UsableMotionBounds;
  button?: number | undefined;
}

export interface PointerMoveContext {
  point: MotionPoint;
  timestampMs: number;
  hitbox: HitboxRect;
  bounds: UsableMotionBounds;
}

export interface PetInteractionResult {
  event: PetInteractionEventKind | null;
  petSource: PetSource | null;
  state: PetInteractionState;
  expression: PetExpression;
  position: MotionPoint | null;
  pokeCount: number;
  spawnedParticles: InteractionParticle[];
}

export interface PetInteractionControllerOptions {
  hitboxPadding?: number | undefined;
  pokeThreshold?: number | undefined;
  pokeWindowMs?: number | undefined;
  dragThresholdPx?: number | undefined;
  petStrokeDistancePx?: number | undefined;
  petStrokeCooldownMs?: number | undefined;
  pettedDurationMs?: number | undefined;
  grumpyCuteDurationMs?: number | undefined;
  rng?: (() => number) | undefined;
  createParticleId?: (() => number) | undefined;
}

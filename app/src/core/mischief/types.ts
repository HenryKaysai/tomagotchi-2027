import type { EdgeSide, MotionPoint, PetMotionBehaviorState } from "../motion/index.ts";
import type { ChaosLevel } from "../storage/petProfile.ts";

export type MischiefKind =
  | "chase_cursor"
  | "cross_front_bubbles"
  | "edge_peek"
  | "window_perch"
  | "needy_bubble"
  | "summoned";

export type PetExpressionHint = "neutral" | "happy" | "curious";

export interface ChaosProfile {
  level: ChaosLevel;
  intervalMinMs: number;
  intervalMaxMs: number;
  cursorDistancePx: number;
  edgePreference: number;
  swimSpeedPxPerSec: number;
  needyInactivityThresholdMs: number;
}

export interface MischiefEvent {
  kind: MischiefKind;
  target: MotionPoint | null;
  motionState: PetMotionBehaviorState | null;
  edgeSide: EdgeSide | null;
  speedPxPerSec: number | null;
  emitBubblesCount: number;
  speechText: string | null;
  expression: PetExpressionHint;
  durationMs: number;
}

export interface BubbleParticle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  ageMs: number;
  lifetimeMs: number;
  wobblePhase: number;
  wobbleAmplitude: number;
  popped: boolean;
}

export type Bubble = BubbleParticle;

export interface BubbleSplashParticle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  ageMs: number;
  lifetimeMs: number;
  color: string;
}

export interface BubblePopResult {
  popped: boolean;
  bubble: Bubble | null;
  splashParticles: BubbleSplashParticle[];
}

export interface NeedyBubbleState {
  text: string;
  elapsedMs: number;
  durationMs: number;
  alpha: number;
}

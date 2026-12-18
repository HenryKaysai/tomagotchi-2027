export {
  createNeedyBubbleState,
  type SpawnBubblesOptions,
  spawnBubbles,
  stepBubbles,
  stepNeedyBubble,
} from "./bubbles.ts";
export {
  CHAOS_PROFILES,
  MischiefScheduler,
  type MischiefSchedulerOptions,
  type MischiefStepInput,
  NEEDY_BUBBLE_COOLDOWN_MS,
  NEEDY_BUBBLE_DURATION_MS,
  NEEDY_PHRASES,
  SUMMON_CURSOR_OFFSET_PX,
  SUMMON_MIN_DURATION_MS,
  SUMMON_SWIM_SPEED_PX_PER_SEC,
} from "./mischiefScheduler.ts";
export {
  MouseShakeDetector,
  type MouseShakeDetectorOptions,
  type MouseShakeResult,
} from "./mouseShakeDetector.ts";
export type {
  BubbleParticle,
  ChaosProfile,
  MischiefEvent,
  MischiefKind,
  NeedyBubbleState,
  PetExpressionHint,
} from "./types.ts";

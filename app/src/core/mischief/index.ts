export {
  BubbleSystem,
  type BubbleSystemOptions,
  createNeedyBubbleState,
  DEFAULT_BUBBLE_TOP_FADE_DISTANCE_PX,
  DEFAULT_INTERACTIVE_BUBBLE_MAX_LIFETIME_MS,
  DEFAULT_INTERACTIVE_BUBBLE_MAX_RADIUS_PX,
  DEFAULT_INTERACTIVE_BUBBLE_MAX_SPEED_PX_PER_SEC,
  DEFAULT_INTERACTIVE_BUBBLE_MIN_RADIUS_PX,
  DEFAULT_INTERACTIVE_BUBBLE_MIN_SPEED_PX_PER_SEC,
  isPointInBubble,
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
  Bubble,
  BubbleParticle,
  BubblePopResult,
  BubbleSplashParticle,
  ChaosProfile,
  MischiefEvent,
  MischiefKind,
  NeedyBubbleState,
  PetExpressionHint,
} from "./types.ts";

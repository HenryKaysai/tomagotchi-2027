export {
  MAX_ACTIVE_INTERACTION_PARTICLES,
  type SpawnInteractionParticlesOptions,
  spawnInteractionParticles,
  stepInteractionParticles,
} from "./particles.ts";
export {
  DEFAULT_DRAG_THRESHOLD_PX,
  DEFAULT_GRUMPY_CUTE_DURATION_MS,
  DEFAULT_PET_STROKE_COOLDOWN_MS,
  DEFAULT_PET_STROKE_DISTANCE_PX,
  DEFAULT_PETTED_DURATION_MS,
  DEFAULT_POKE_THRESHOLD,
  DEFAULT_POKE_WINDOW_MS,
  GRUMPY_CALM_DOWN_FADE_MS,
  PetInteractionController,
} from "./petInteractionController.ts";
export type {
  InteractionParticle,
  InteractionParticleKind,
  PetExpression,
  PetInteractionControllerOptions,
  PetInteractionEventKind,
  PetInteractionResult,
  PetInteractionState,
  PetSource,
  PointerInteractionContext,
  PointerMoveContext,
} from "./types.ts";

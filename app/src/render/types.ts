import type { TentacleStrand } from "../core/species/index.ts";

export type PetRenderExpression = "neutral" | "happy" | "curious" | "grumpy_cute";

export interface PetRenderOptions {
  colorVariant?: string | undefined;
  visibilityAlpha?: number | undefined;
  timeSeconds?: number | undefined;
  expression?: PetRenderExpression | undefined;
  scale?: number | undefined;
  isDragging?: boolean | undefined;
  isEating?: boolean | undefined;
  isPerching?: boolean | undefined;
  grumpyIntensity?: number | undefined;
  yawnIntensity?: number | undefined;
  edgeClingIntensity?: number | undefined;
  spinAngleRad?: number | undefined;
  glideIntensity?: number | undefined;
  bioluminescenceIntensity?: number | undefined;
  shockIntensity?: number | undefined;
  hopIntensity?: number | undefined;
  croakIntensity?: number | undefined;
  specialIntensity?: number | undefined;
  tentacles?: readonly TentacleStrand[] | undefined;
}

import type { MotionPoint, PetMotionBehaviorState } from "../motion/index.ts";
import type { PetSpecies } from "../storage/petProfile.ts";

export interface SpeciesColorPalette {
  body: string;
  bodyShade: string;
  belly: string;
  fin: string;
  accent: string;
  accentTip: string;
  glow: string;
  outline: string;
  cheek: string;
  eye: string;
}

export interface SpeciesColorVariant {
  id: string;
  labelPtBr: string;
  swatchHex: string;
  palette: SpeciesColorPalette;
}

export type SpeciesExclusiveBehaviorId =
  | "yawn_and_edge_cling"
  | "broad_glide_pirouette"
  | "bioluminescent_pulse"
  | "hop_and_croak"
  | "fin_flare"
  | "puff_up"
  | "shell_hide"
  | "ink_puff"
  | "tail_curl"
  | "flipper_flap"
  | "float_back"
  | "spout";

export interface SpeciesDefinition {
  id: PetSpecies;
  displayNamePtBr: string;
  defaultNamePtBr: string;
  descriptionPtBr: string;
  exclusiveBehaviorId: SpeciesExclusiveBehaviorId;
  exclusiveBehaviorLabelPtBr: string;
  defaultColorVariant: string;
  colorVariants: readonly SpeciesColorVariant[];
}

export type ExclusiveBehaviorTrigger = "pet" | "poke" | "autonomous" | "edge_cling";

export type ActiveExclusiveBehaviorKind =
  | "idle"
  | "yawn"
  | "edge_cling"
  | "gill_flutter"
  | "cheek_puff"
  | "broad_glide"
  | "pirouette"
  | "rapid_spin"
  | "bell_pulse"
  | "bioluminescent_pulse"
  | "mini_shock"
  | "big_hop"
  | "croak"
  | "fin_flare"
  | "puff_up"
  | "shell_hide"
  | "ink_puff"
  | "tail_curl"
  | "flipper_flap"
  | "float_back"
  | "spout";

export interface ActiveExclusiveBehavior {
  kind: ActiveExclusiveBehaviorKind;
  trigger: ExclusiveBehaviorTrigger | null;
  elapsedMs: number;
  durationMs: number;
  intensity: number;
  progress: number;
}

export interface ExclusiveRenderParams {
  behaviorKind: ActiveExclusiveBehaviorKind;
  yawnIntensity: number;
  edgeClingIntensity: number;
  spinAngleRad: number;
  glideIntensity: number;
  bioluminescenceIntensity: number;
  shockIntensity: number;
  hopIntensity: number;
  croakIntensity: number;
  /** Strength (0..1) of the exclusive move of the newer species (puff up, spout, ink...) */
  specialIntensity: number;
}

export interface ActivePetSlot {
  species: PetSpecies;
  colorVariant: string;
  definition: SpeciesDefinition;
  palette: SpeciesColorPalette;
  position: MotionPoint;
  exclusiveBehavior: ActiveExclusiveBehavior;
}

export interface SpeciesSwitchResult {
  previousSpecies: PetSpecies;
  species: PetSpecies;
  colorVariant: string;
  colorFallbackApplied: boolean;
  definition: SpeciesDefinition;
  activeCount: 1;
}

export interface ColorVariantUpdateResult {
  species: PetSpecies;
  colorVariant: string;
  fallbackApplied: boolean;
  palette: SpeciesColorPalette;
}

export interface SpeciesCatalogOptions {
  initialSpecies?: PetSpecies | undefined;
  initialColorVariant?: string | undefined;
  initialPosition?: MotionPoint | undefined;
  autonomousCooldownMs?: number | undefined;
  rng?: (() => number) | undefined;
}

export interface SpeciesStepContext {
  allowAutonomous?: boolean | undefined;
  motionState?: PetMotionBehaviorState | undefined;
  position?: MotionPoint | undefined;
}

export interface TentacleNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface TentacleStrand {
  anchorOffsetX: number;
  anchorOffsetY: number;
  segmentLength: number;
  thickness: number;
  hasTipGlow: boolean;
  nodes: readonly TentacleNode[];
}

export interface TentacleChainOptions {
  strandCount?: number | undefined;
  nodesPerStrand?: number | undefined;
  baseSegmentLength?: number | undefined;
}

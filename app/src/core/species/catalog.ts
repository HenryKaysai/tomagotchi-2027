import type { MotionPoint } from "../motion/index.ts";
import type { PetSpecies } from "../storage/petProfile.ts";
import type {
  ActiveExclusiveBehavior,
  ActiveExclusiveBehaviorKind,
  ActivePetSlot,
  ColorVariantUpdateResult,
  ExclusiveBehaviorTrigger,
  ExclusiveRenderParams,
  SpeciesCatalogOptions,
  SpeciesColorPalette,
  SpeciesColorVariant,
  SpeciesDefinition,
  SpeciesStepContext,
  SpeciesSwitchResult,
} from "./types.ts";

const AXOLOTL_DEFAULT_VARIANT: SpeciesColorVariant = Object.freeze({
  id: "pink",
  labelPtBr: "Rosa Clássico",
  swatchHex: "#f9a8d4",
  palette: Object.freeze({
    body: "#fbcfe8",
    bodyShade: "#f9a8d4",
    belly: "#fdf2f8",
    fin: "rgba(244, 114, 182, 0.52)",
    accent: "#f472b6",
    accentTip: "#fb7185",
    glow: "rgba(244, 114, 182, 0.28)",
    outline: "#9d174d",
    cheek: "rgba(244, 63, 94, 0.34)",
    eye: "#1e1b2e",
  }),
});

const STINGRAY_DEFAULT_VARIANT: SpeciesColorVariant = Object.freeze({
  id: "ocean",
  labelPtBr: "Azul Oceano",
  swatchHex: "#38bdf8",
  palette: Object.freeze({
    body: "#7dd3fc",
    bodyShade: "#38bdf8",
    belly: "#e0f2fe",
    fin: "rgba(56, 189, 248, 0.42)",
    accent: "#bae6fd",
    accentTip: "#0284c7",
    glow: "rgba(125, 211, 252, 0.34)",
    outline: "#0c4a6e",
    cheek: "rgba(244, 114, 182, 0.32)",
    eye: "#0f172a",
  }),
});

const JELLYFISH_DEFAULT_VARIANT: SpeciesColorVariant = Object.freeze({
  id: "bioluminescent",
  labelPtBr: "Bioluminescente",
  swatchHex: "#22d3ee",
  palette: Object.freeze({
    body: "rgba(103, 232, 249, 0.78)",
    bodyShade: "rgba(34, 211, 238, 0.88)",
    belly: "rgba(236, 254, 255, 0.82)",
    fin: "rgba(165, 243, 252, 0.65)",
    accent: "#22d3ee",
    accentTip: "#a5f3fc",
    glow: "rgba(34, 211, 238, 0.56)",
    outline: "#155e75",
    cheek: "rgba(244, 114, 182, 0.34)",
    eye: "#083344",
  }),
});

export const SPECIES_DEFINITIONS: Readonly<Record<PetSpecies, SpeciesDefinition>> = Object.freeze({
  axolotl: Object.freeze({
    id: "axolotl",
    displayNamePtBr: "Axolote",
    defaultNamePtBr: "Axolote",
    descriptionPtBr: "Fofo e curioso, adora bocejar e grudar nas bordas da tela.",
    exclusiveBehaviorId: "yawn_and_edge_cling",
    exclusiveBehaviorLabelPtBr: "Bocejo e grudar na borda",
    defaultColorVariant: "pink",
    colorVariants: Object.freeze([
      AXOLOTL_DEFAULT_VARIANT,
      Object.freeze({
        id: "lavender",
        labelPtBr: "Lavanda",
        swatchHex: "#c4b5fd",
        palette: Object.freeze({
          body: "#ddd6fe",
          bodyShade: "#c4b5fd",
          belly: "#f5f3ff",
          fin: "rgba(167, 139, 250, 0.52)",
          accent: "#a78bfa",
          accentTip: "#8b5cf6",
          glow: "rgba(167, 139, 250, 0.28)",
          outline: "#5b21b6",
          cheek: "rgba(236, 72, 153, 0.28)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "golden",
        labelPtBr: "Dourado",
        swatchHex: "#fcd34d",
        palette: Object.freeze({
          body: "#fde68a",
          bodyShade: "#fcd34d",
          belly: "#fefce8",
          fin: "rgba(251, 191, 36, 0.52)",
          accent: "#f59e0b",
          accentTip: "#f97316",
          glow: "rgba(251, 191, 36, 0.28)",
          outline: "#92400e",
          cheek: "rgba(249, 115, 22, 0.3)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "mint",
        labelPtBr: "Menta",
        swatchHex: "#6ee7b7",
        palette: Object.freeze({
          body: "#a7f3d0",
          bodyShade: "#6ee7b7",
          belly: "#ecfdf5",
          fin: "rgba(52, 211, 153, 0.5)",
          accent: "#34d399",
          accentTip: "#10b981",
          glow: "rgba(52, 211, 153, 0.28)",
          outline: "#065f46",
          cheek: "rgba(244, 114, 182, 0.32)",
          eye: "#1e1b2e",
        }),
      }),
    ]),
  }),
  stingray: Object.freeze({
    id: "stingray",
    displayNamePtBr: "Arraia",
    defaultNamePtBr: "Arraia",
    descriptionPtBr: "Elegante e brincalhona, plana com asas fluidas e faz piruetas.",
    exclusiveBehaviorId: "broad_glide_pirouette",
    exclusiveBehaviorLabelPtBr: "Planar amplo e pirueta",
    defaultColorVariant: "ocean",
    colorVariants: Object.freeze([
      STINGRAY_DEFAULT_VARIANT,
      Object.freeze({
        id: "coral",
        labelPtBr: "Coral Suave",
        swatchHex: "#fb7185",
        palette: Object.freeze({
          body: "#fda4af",
          bodyShade: "#fb7185",
          belly: "#fff1f2",
          fin: "rgba(251, 113, 133, 0.42)",
          accent: "#fecdd3",
          accentTip: "#e11d48",
          glow: "rgba(253, 164, 175, 0.34)",
          outline: "#881337",
          cheek: "rgba(244, 63, 94, 0.34)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "midnight",
        labelPtBr: "Manta Noturna",
        swatchHex: "#818cf8",
        palette: Object.freeze({
          body: "#a5b4fc",
          bodyShade: "#818cf8",
          belly: "#eef2ff",
          fin: "rgba(129, 140, 248, 0.42)",
          accent: "#e0e7ff",
          accentTip: "#4f46e5",
          glow: "rgba(165, 180, 252, 0.34)",
          outline: "#312e81",
          cheek: "rgba(244, 114, 182, 0.32)",
          eye: "#1e1b2e",
        }),
      }),
    ]),
  }),
  jellyfish: Object.freeze({
    id: "jellyfish",
    displayNamePtBr: "Água-viva",
    defaultNamePtBr: "Água-viva",
    descriptionPtBr: "Luminosa e serena, pulsa a cúpula e brilha intensamente ao toque.",
    exclusiveBehaviorId: "bioluminescent_pulse",
    exclusiveBehaviorLabelPtBr: "Pulso bioluminescente",
    defaultColorVariant: "bioluminescent",
    colorVariants: Object.freeze([
      JELLYFISH_DEFAULT_VARIANT,
      Object.freeze({
        id: "amethyst",
        labelPtBr: "Ametista",
        swatchHex: "#c084fc",
        palette: Object.freeze({
          body: "rgba(216, 180, 254, 0.78)",
          bodyShade: "rgba(192, 132, 252, 0.88)",
          belly: "rgba(250, 245, 255, 0.82)",
          fin: "rgba(233, 213, 255, 0.65)",
          accent: "#c084fc",
          accentTip: "#f5d0fe",
          glow: "rgba(192, 132, 252, 0.56)",
          outline: "#581c87",
          cheek: "rgba(244, 114, 182, 0.34)",
          eye: "#2e1065",
        }),
      }),
      Object.freeze({
        id: "rose",
        labelPtBr: "Quartzo Rosa",
        swatchHex: "#f472b6",
        palette: Object.freeze({
          body: "rgba(249, 168, 212, 0.78)",
          bodyShade: "rgba(244, 114, 182, 0.88)",
          belly: "rgba(253, 242, 248, 0.84)",
          fin: "rgba(251, 207, 232, 0.65)",
          accent: "#f472b6",
          accentTip: "#fde68a",
          glow: "rgba(244, 114, 182, 0.56)",
          outline: "#831843",
          cheek: "rgba(244, 63, 94, 0.32)",
          eye: "#500724",
        }),
      }),
    ]),
  }),
});

export const ORDERED_SPECIES: readonly SpeciesDefinition[] = Object.freeze([
  SPECIES_DEFINITIONS.axolotl,
  SPECIES_DEFINITIONS.stingray,
  SPECIES_DEFINITIONS.jellyfish,
]);

export const DEFAULT_AUTONOMOUS_EXCLUSIVE_COOLDOWN_MS = 9_500;

const BEHAVIOR_DURATIONS_MS: Readonly<Record<ActiveExclusiveBehaviorKind, number>> = {
  idle: 0,
  yawn: 1_650,
  edge_cling: 2_400,
  gill_flutter: 1_200,
  cheek_puff: 2_200,
  broad_glide: 2_500,
  pirouette: 1_050,
  rapid_spin: 1_250,
  bell_pulse: 1_350,
  bioluminescent_pulse: 1_550,
  mini_shock: 1_150,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function createIdleBehavior(): ActiveExclusiveBehavior {
  return {
    kind: "idle",
    trigger: null,
    elapsedMs: 0,
    durationMs: 0,
    intensity: 0,
    progress: 0,
  };
}

function normalizeKey(value?: string | null): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function isValidSpecies(value: unknown): value is PetSpecies {
  return value === "axolotl" || value === "stingray" || value === "jellyfish";
}

export function getSpeciesDefinition(species: unknown): SpeciesDefinition {
  if (isValidSpecies(species)) {
    return SPECIES_DEFINITIONS[species];
  }
  return SPECIES_DEFINITIONS.axolotl;
}

export function listSpeciesDefinitions(): readonly SpeciesDefinition[] {
  return ORDERED_SPECIES;
}

export function hasColorVariant(species: PetSpecies, colorVariant?: string | null): boolean {
  const key = normalizeKey(colorVariant);
  if (!key) {
    return false;
  }
  const definition = getSpeciesDefinition(species);
  return definition.colorVariants.some((variant) => variant.id === key);
}

export function resolveColorVariant(
  species: PetSpecies,
  colorVariant?: string | null,
): SpeciesColorVariant {
  const definition = getSpeciesDefinition(species);
  const key = normalizeKey(colorVariant);
  const found = definition.colorVariants.find((variant) => variant.id === key);
  if (found) {
    return found;
  }
  const fallback = definition.colorVariants.find(
    (variant) => variant.id === definition.defaultColorVariant,
  );
  return fallback ?? definition.colorVariants[0] ?? AXOLOTL_DEFAULT_VARIANT;
}

export function getSpeciesPalette(
  species: PetSpecies,
  colorVariant?: string | null,
): SpeciesColorPalette {
  return resolveColorVariant(species, colorVariant).palette;
}

export function getSpeciesDefaultName(species: PetSpecies): string {
  return getSpeciesDefinition(species).defaultNamePtBr;
}

function mapTriggerToBehaviorKind(
  species: PetSpecies,
  trigger: ExclusiveBehaviorTrigger,
): ActiveExclusiveBehaviorKind {
  if (species === "axolotl") {
    switch (trigger) {
      case "pet":
        return "gill_flutter";
      case "poke":
        return "cheek_puff";
      case "edge_cling":
        return "edge_cling";
      case "autonomous":
        return "yawn";
    }
  }

  if (species === "stingray") {
    switch (trigger) {
      case "pet":
        return "pirouette";
      case "poke":
        return "rapid_spin";
      case "edge_cling":
      case "autonomous":
        return "broad_glide";
    }
  }

  switch (trigger) {
    case "pet":
      return "bioluminescent_pulse";
    case "poke":
      return "mini_shock";
    case "edge_cling":
    case "autonomous":
      return "bell_pulse";
  }
}

function computeBellCurveIntensity(progress: number): number {
  return Math.sin(clamp(progress, 0, 1) * Math.PI);
}

function computeBehaviorIntensity(kind: ActiveExclusiveBehaviorKind, progress: number): number {
  if (kind === "idle") {
    return 0;
  }
  const t = clamp(progress, 0, 1);
  if (kind === "bioluminescent_pulse" || kind === "mini_shock") {
    return t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);
  }
  return computeBellCurveIntensity(t);
}

export class SpeciesCatalog {
  private readonly autonomousCooldownMs: number;
  private readonly rng: () => number;

  private activeSpecies: PetSpecies;
  private activeColorVariant: string;
  private position: MotionPoint;
  private exclusiveBehavior: ActiveExclusiveBehavior = createIdleBehavior();
  private autonomousTimerMs: number;

  constructor(options: SpeciesCatalogOptions = {}) {
    this.rng = options.rng ?? Math.random;
    const rawCooldown = options.autonomousCooldownMs ?? DEFAULT_AUTONOMOUS_EXCLUSIVE_COOLDOWN_MS;
    this.autonomousCooldownMs =
      Number.isFinite(rawCooldown) && rawCooldown > 0
        ? rawCooldown
        : DEFAULT_AUTONOMOUS_EXCLUSIVE_COOLDOWN_MS;
    this.autonomousTimerMs = this.autonomousCooldownMs * 0.6;

    this.activeSpecies = isValidSpecies(options.initialSpecies)
      ? options.initialSpecies
      : "axolotl";
    this.activeColorVariant = resolveColorVariant(
      this.activeSpecies,
      options.initialColorVariant,
    ).id;
    this.position = options.initialPosition
      ? {
          x: Number.isFinite(options.initialPosition.x) ? options.initialPosition.x : 0,
          y: Number.isFinite(options.initialPosition.y) ? options.initialPosition.y : 0,
        }
      : { x: 0, y: 0 };
  }

  getActiveSpecies(): PetSpecies {
    return this.activeSpecies;
  }

  getActiveColorVariant(): string {
    return this.activeColorVariant;
  }

  getActivePet(): ActivePetSlot {
    const definition = getSpeciesDefinition(this.activeSpecies);
    const palette = getSpeciesPalette(this.activeSpecies, this.activeColorVariant);
    return {
      species: this.activeSpecies,
      colorVariant: this.activeColorVariant,
      definition,
      palette,
      position: { ...this.position },
      exclusiveBehavior: { ...this.exclusiveBehavior },
    };
  }

  /**
   * Always returns a single active pet slot in the MVP (RN-04).
   */
  getActivePets(): readonly [ActivePetSlot] {
    return [this.getActivePet()];
  }

  setPosition(position: MotionPoint): void {
    if (Number.isFinite(position.x) && Number.isFinite(position.y)) {
      this.position = { x: position.x, y: position.y };
    }
  }

  setColorVariant(colorVariant: string): ColorVariantUpdateResult {
    const resolved = resolveColorVariant(this.activeSpecies, colorVariant);
    const normalizedInput = normalizeKey(colorVariant);
    const fallbackApplied = normalizedInput !== resolved.id;
    this.activeColorVariant = resolved.id;
    return {
      species: this.activeSpecies,
      colorVariant: resolved.id,
      fallbackApplied,
      palette: resolved.palette,
    };
  }

  switchSpecies(
    nextSpecies: PetSpecies,
    preferredColorVariant?: string | null,
    options?: { position?: MotionPoint | undefined },
  ): SpeciesSwitchResult {
    const previousSpecies = this.activeSpecies;
    const targetSpecies: PetSpecies = isValidSpecies(nextSpecies) ? nextSpecies : "axolotl";
    const candidateColor =
      preferredColorVariant !== undefined ? preferredColorVariant : this.activeColorVariant;
    const resolvedVariant = resolveColorVariant(targetSpecies, candidateColor);
    const normalizedCandidate = normalizeKey(candidateColor);
    const colorFallbackApplied =
      normalizedCandidate.length > 0 && normalizedCandidate !== resolvedVariant.id;

    this.activeSpecies = targetSpecies;
    this.activeColorVariant = resolvedVariant.id;

    if (
      options?.position &&
      Number.isFinite(options.position.x) &&
      Number.isFinite(options.position.y)
    ) {
      this.position = { x: options.position.x, y: options.position.y };
    }

    if (previousSpecies !== targetSpecies) {
      this.exclusiveBehavior = createIdleBehavior();
      this.autonomousTimerMs = this.autonomousCooldownMs * 0.45;
    }

    return {
      previousSpecies,
      species: this.activeSpecies,
      colorVariant: this.activeColorVariant,
      colorFallbackApplied,
      definition: getSpeciesDefinition(this.activeSpecies),
      activeCount: 1,
    };
  }

  triggerExclusiveBehavior(trigger: ExclusiveBehaviorTrigger): ActiveExclusiveBehavior {
    const kind = mapTriggerToBehaviorKind(this.activeSpecies, trigger);
    const durationMs = BEHAVIOR_DURATIONS_MS[kind] || 1_400;
    this.exclusiveBehavior = {
      kind,
      trigger,
      elapsedMs: 0,
      durationMs,
      intensity: 0.05,
      progress: 0,
    };
    return { ...this.exclusiveBehavior };
  }

  resetBehavior(): void {
    this.exclusiveBehavior = createIdleBehavior();
  }

  step(deltaMs: number, context: SpeciesStepContext = {}): ActiveExclusiveBehavior {
    if (context.position) {
      this.setPosition(context.position);
    }

    if (!Number.isFinite(deltaMs) || deltaMs <= 0) {
      return { ...this.exclusiveBehavior };
    }

    if (this.exclusiveBehavior.kind !== "idle") {
      const nextElapsed = this.exclusiveBehavior.elapsedMs + deltaMs;
      const durationMs = Math.max(1, this.exclusiveBehavior.durationMs);
      if (nextElapsed >= durationMs) {
        this.exclusiveBehavior = createIdleBehavior();
      } else {
        const progress = clamp(nextElapsed / durationMs, 0, 1);
        this.exclusiveBehavior = {
          ...this.exclusiveBehavior,
          elapsedMs: nextElapsed,
          progress,
          intensity: computeBehaviorIntensity(this.exclusiveBehavior.kind, progress),
        };
      }
    } else if (context.allowAutonomous) {
      if (this.activeSpecies === "axolotl" && context.motionState === "edge_peek") {
        this.triggerExclusiveBehavior("edge_cling");
      } else {
        this.autonomousTimerMs -= deltaMs;
        if (this.autonomousTimerMs <= 0) {
          const jitter = 0.75 + clamp(this.rng(), 0, 1) * 0.5;
          this.autonomousTimerMs = this.autonomousCooldownMs * jitter;
          this.triggerExclusiveBehavior("autonomous");
        }
      }
    }

    return { ...this.exclusiveBehavior };
  }

  getExclusiveRenderParams(): ExclusiveRenderParams {
    const behavior = this.exclusiveBehavior;
    const progress = clamp(behavior.progress, 0, 1);
    const easedProgress = 0.5 - 0.5 * Math.cos(progress * Math.PI);

    let spinAngleRad = 0;
    if (behavior.kind === "pirouette") {
      spinAngleRad = easedProgress * Math.PI * 2;
    } else if (behavior.kind === "rapid_spin") {
      spinAngleRad = easedProgress * Math.PI * 6;
    }

    return {
      behaviorKind: behavior.kind,
      yawnIntensity: behavior.kind === "yawn" ? behavior.intensity : 0,
      edgeClingIntensity: behavior.kind === "edge_cling" ? behavior.intensity : 0,
      spinAngleRad,
      glideIntensity: behavior.kind === "broad_glide" ? behavior.intensity : 0,
      bioluminescenceIntensity:
        behavior.kind === "bioluminescent_pulse"
          ? behavior.intensity
          : behavior.kind === "bell_pulse"
            ? behavior.intensity * 0.45
            : 0,
      shockIntensity: behavior.kind === "mini_shock" ? behavior.intensity : 0,
    };
  }
}

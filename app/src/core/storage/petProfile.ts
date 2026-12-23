export type PetSpecies =
  | "axolotl"
  | "stingray"
  | "jellyfish"
  | "frog"
  | "fish"
  | "pufferfish"
  | "turtle"
  | "octopus"
  | "seahorse"
  | "penguin"
  | "otter"
  | "whale";

export type ChaosLevel = "calm" | "normal" | "mischievous";

/** How the pet moves around the screen, from the most to the least intrusive */
export type MovementMode = "explorer" | "relaxed" | "edges" | "corner" | "still";

export interface PetProfile {
  species: PetSpecies;
  colorVariant: string;
  name: string;
  chaosLevel: ChaosLevel;
  autostart: boolean;
  displayTarget?: string;
  alwaysOnTop?: boolean;
  /** Size of the screen bubbles, in percent of the original size */
  bubbleSizePercent?: number;
  /** Opacity of the screen bubbles, in percent */
  bubbleOpacityPercent?: number;
  /** How the pet roams the screen */
  movementMode?: MovementMode;
  /** Size of the pet model, in percent of the original size */
  petSizePercent?: number;
  version: number;
}

export interface ProfileValidationResult {
  profile: PetProfile;
  recovered: boolean;
}

export const CURRENT_PROFILE_VERSION = 1;
export const MAX_TEXT_FIELD_LENGTH = 32;
export const MAX_DISPLAY_TARGET_LENGTH = 64;
export const DEFAULT_DISPLAY_TARGET = "all";
export const DEFAULT_ALWAYS_ON_TOP = true;
export const MIN_BUBBLE_SIZE_PERCENT = 20;
export const MAX_BUBBLE_SIZE_PERCENT = 100;
export const DEFAULT_BUBBLE_SIZE_PERCENT = 35;
export const MIN_BUBBLE_OPACITY_PERCENT = 0;
export const MAX_BUBBLE_OPACITY_PERCENT = 100;
export const DEFAULT_BUBBLE_OPACITY_PERCENT = 20;
export const MIN_PET_SIZE_PERCENT = 50;
export const MAX_PET_SIZE_PERCENT = 200;
export const DEFAULT_PET_SIZE_PERCENT = 100;
export const DEFAULT_MOVEMENT_MODE: MovementMode = "explorer";
export const MOVEMENT_MODES: readonly MovementMode[] = Object.freeze([
  "explorer",
  "relaxed",
  "edges",
  "corner",
  "still",
]);

export function isMovementMode(value: unknown): value is MovementMode {
  return typeof value === "string" && (MOVEMENT_MODES as readonly string[]).includes(value);
}

/** Clamps a bubble percentage to an integer inside [min, max]; non-numbers fall back */
export function normalizeBubblePercent(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(value)));
}

const VALID_SPECIES: ReadonlySet<string> = new Set([
  "axolotl",
  "stingray",
  "jellyfish",
  "frog",
  "fish",
  "pufferfish",
  "turtle",
  "octopus",
  "seahorse",
  "penguin",
  "otter",
  "whale",
]);
const VALID_CHAOS_LEVELS: ReadonlySet<string> = new Set(["calm", "normal", "mischievous"]);

const SPECIES_PROFILE_DEFAULTS: Readonly<
  Record<PetSpecies, { name: string; colorVariant: string }>
> = Object.freeze({
  axolotl: { name: "Axolote", colorVariant: "pink" },
  stingray: { name: "Arraia", colorVariant: "ocean" },
  jellyfish: { name: "Água-viva", colorVariant: "bioluminescent" },
  frog: { name: "Perereco", colorVariant: "leaf" },
  fish: { name: "Beto", colorVariant: "royal" },
  pufferfish: { name: "Bolota", colorVariant: "sand" },
  turtle: { name: "Tuca", colorVariant: "green" },
  octopus: { name: "Polvilho", colorVariant: "coral" },
  seahorse: { name: "Pipoca", colorVariant: "yellow" },
  penguin: { name: "Picolé", colorVariant: "classic" },
  otter: { name: "Tita", colorVariant: "river" },
  whale: { name: "Jubinha", colorVariant: "blue" },
});

export function getDefaultNameForSpecies(species: PetSpecies): string {
  return SPECIES_PROFILE_DEFAULTS[species].name;
}

export function getDefaultColorVariantForSpecies(species: PetSpecies): string {
  return SPECIES_PROFILE_DEFAULTS[species].colorVariant;
}

export function normalizePetName(
  rawName: string,
  species: PetSpecies,
): { name: string; usedDefault: boolean } {
  const fallback = getDefaultNameForSpecies(species);
  const trimmed = rawName.trim();
  if (trimmed.length === 0) {
    return { name: fallback, usedDefault: true };
  }
  if (trimmed.length > MAX_TEXT_FIELD_LENGTH) {
    return { name: trimmed.slice(0, MAX_TEXT_FIELD_LENGTH), usedDefault: false };
  }
  return { name: trimmed, usedDefault: false };
}

export const DEFAULT_PET_PROFILE: Readonly<PetProfile> = Object.freeze({
  species: "axolotl",
  colorVariant: "pink",
  name: "Axolote",
  chaosLevel: "normal",
  autostart: false,
  displayTarget: DEFAULT_DISPLAY_TARGET,
  alwaysOnTop: DEFAULT_ALWAYS_ON_TOP,
  bubbleSizePercent: DEFAULT_BUBBLE_SIZE_PERCENT,
  bubbleOpacityPercent: DEFAULT_BUBBLE_OPACITY_PERCENT,
  movementMode: DEFAULT_MOVEMENT_MODE,
  petSizePercent: DEFAULT_PET_SIZE_PERCENT,
  version: CURRENT_PROFILE_VERSION,
});

export function createDefaultPetProfile(): PetProfile {
  return { ...DEFAULT_PET_PROFILE };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeLabel(value: unknown, fallback: string): { value: string; recovered: boolean } {
  if (typeof value !== "string") {
    return { value: fallback, recovered: true };
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return { value: fallback, recovered: true };
  }
  if (trimmed.length > MAX_TEXT_FIELD_LENGTH) {
    return { value: trimmed.slice(0, MAX_TEXT_FIELD_LENGTH), recovered: true };
  }
  return { value: trimmed, recovered: trimmed !== value };
}

export function validatePetProfile(raw: unknown): ProfileValidationResult {
  if (!isPlainRecord(raw)) {
    return { profile: createDefaultPetProfile(), recovered: true };
  }

  let recovered = false;

  let species: PetSpecies = DEFAULT_PET_PROFILE.species;
  if (typeof raw.species === "string" && VALID_SPECIES.has(raw.species)) {
    species = raw.species as PetSpecies;
  } else {
    recovered = true;
  }

  const colorResult = sanitizeLabel(raw.colorVariant, getDefaultColorVariantForSpecies(species));
  if (colorResult.recovered) {
    recovered = true;
  }

  const nameResult = sanitizeLabel(raw.name, getDefaultNameForSpecies(species));
  if (nameResult.recovered) {
    recovered = true;
  }

  let chaosLevel: ChaosLevel = DEFAULT_PET_PROFILE.chaosLevel;
  if (typeof raw.chaosLevel === "string" && VALID_CHAOS_LEVELS.has(raw.chaosLevel)) {
    chaosLevel = raw.chaosLevel as ChaosLevel;
  } else {
    recovered = true;
  }

  let autostart = DEFAULT_PET_PROFILE.autostart;
  if (typeof raw.autostart === "boolean") {
    autostart = raw.autostart;
  } else {
    recovered = true;
  }

  let displayTarget = DEFAULT_DISPLAY_TARGET;
  if (raw.displayTarget !== undefined) {
    if (typeof raw.displayTarget !== "string") {
      recovered = true;
    } else {
      const trimmed = raw.displayTarget.trim();
      if (trimmed.length === 0) {
        recovered = true;
      } else if (trimmed.length > MAX_DISPLAY_TARGET_LENGTH) {
        displayTarget = trimmed.slice(0, MAX_DISPLAY_TARGET_LENGTH);
        recovered = true;
      } else {
        if (trimmed !== raw.displayTarget) {
          recovered = true;
        }
        displayTarget = trimmed;
      }
    }
  }

  let alwaysOnTop = DEFAULT_ALWAYS_ON_TOP;
  if (raw.alwaysOnTop !== undefined) {
    if (typeof raw.alwaysOnTop === "boolean") {
      alwaysOnTop = raw.alwaysOnTop;
    } else {
      recovered = true;
    }
  }

  const readBubblePercent = (value: unknown, min: number, max: number, fallback: number) => {
    if (value === undefined) {
      return fallback;
    }
    const normalized = normalizeBubblePercent(value, min, max, fallback);
    if (normalized !== value) {
      recovered = true;
    }
    return normalized;
  };
  const bubbleSizePercent = readBubblePercent(
    raw.bubbleSizePercent,
    MIN_BUBBLE_SIZE_PERCENT,
    MAX_BUBBLE_SIZE_PERCENT,
    DEFAULT_BUBBLE_SIZE_PERCENT,
  );
  const bubbleOpacityPercent = readBubblePercent(
    raw.bubbleOpacityPercent,
    MIN_BUBBLE_OPACITY_PERCENT,
    MAX_BUBBLE_OPACITY_PERCENT,
    DEFAULT_BUBBLE_OPACITY_PERCENT,
  );
  const petSizePercent = readBubblePercent(
    raw.petSizePercent,
    MIN_PET_SIZE_PERCENT,
    MAX_PET_SIZE_PERCENT,
    DEFAULT_PET_SIZE_PERCENT,
  );

  let movementMode = DEFAULT_MOVEMENT_MODE;
  if (raw.movementMode !== undefined) {
    if (isMovementMode(raw.movementMode)) {
      movementMode = raw.movementMode;
    } else {
      recovered = true;
    }
  }

  let version = CURRENT_PROFILE_VERSION;
  if (typeof raw.version === "number" && Number.isInteger(raw.version) && raw.version >= 1) {
    version = raw.version;
  } else {
    recovered = true;
  }

  return {
    profile: {
      species,
      colorVariant: colorResult.value,
      name: nameResult.value,
      chaosLevel,
      autostart,
      displayTarget,
      alwaysOnTop,
      bubbleSizePercent,
      bubbleOpacityPercent,
      movementMode,
      petSizePercent,
      version,
    },
    recovered,
  };
}

export function parsePetProfileJson(rawJson: string): ProfileValidationResult {
  if (typeof rawJson !== "string" || rawJson.trim().length === 0) {
    return { profile: createDefaultPetProfile(), recovered: true };
  }

  try {
    const parsed: unknown = JSON.parse(rawJson);
    return validatePetProfile(parsed);
  } catch {
    return { profile: createDefaultPetProfile(), recovered: true };
  }
}

export function serializePetProfile(profile: PetProfile): string {
  const { profile: normalized } = validatePetProfile(profile);
  return JSON.stringify(normalized, null, 2);
}

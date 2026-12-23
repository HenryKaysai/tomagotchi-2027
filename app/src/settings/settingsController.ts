import {
  getSpeciesDefaultName,
  getSpeciesDefinition,
  ORDERED_SPECIES,
  resolveColorVariant,
  type SpeciesDefinition,
} from "../core/species/index.ts";
import {
  type ChaosLevel,
  createDefaultPetProfile,
  DEFAULT_BUBBLE_OPACITY_PERCENT,
  DEFAULT_BUBBLE_SIZE_PERCENT,
  DEFAULT_DISPLAY_TARGET,
  DEFAULT_PET_SIZE_PERCENT,
  isMovementMode,
  MAX_BUBBLE_OPACITY_PERCENT,
  MAX_BUBBLE_SIZE_PERCENT,
  MAX_PET_SIZE_PERCENT,
  MIN_BUBBLE_OPACITY_PERCENT,
  MIN_BUBBLE_SIZE_PERCENT,
  MIN_PET_SIZE_PERCENT,
  type MovementMode,
  normalizeBubblePercent,
  normalizePetName,
  type PetProfile,
  type PetSpecies,
  type ProfileValidationResult,
  validatePetProfile,
} from "../core/storage/petProfile.ts";
import type { AutostartBridge } from "./autostartBridge.ts";
import {
  BrowserFallbackDisplayBridge,
  DEFAULT_DISPLAY_OPTIONS,
  type DisplayBridge,
  type DisplayOption,
} from "./displayBridge.ts";

export interface SettingsProfileStore {
  load(): Promise<ProfileValidationResult>;
  save(profile: PetProfile): Promise<PetProfile>;
}

export interface ChaosLevelOption {
  level: ChaosLevel;
  labelPtBr: string;
  descriptionPtBr: string;
}

export const CHAOS_LEVEL_OPTIONS: readonly ChaosLevelOption[] = Object.freeze([
  Object.freeze({
    level: "calm",
    labelPtBr: "Calmo",
    descriptionPtBr: "Discreto nas bordas da tela",
  }),
  Object.freeze({
    level: "normal",
    labelPtBr: "Normal",
    descriptionPtBr: "Curioso e equilibrado",
  }),
  Object.freeze({
    level: "mischievous",
    labelPtBr: "Travesso",
    descriptionPtBr: "Bem ativo e sapeca",
  }),
]);

export interface SettingsSnapshot {
  profile: PetProfile;
  speciesList: readonly SpeciesDefinition[];
  displayOptions: readonly DisplayOption[];
  autostartError: string | null;
  saving: boolean;
  initialized: boolean;
}

export interface NameUpdateOutcome {
  profile: PetProfile;
  usedDefault: boolean;
}

export type SettingsChangeListener = (snapshot: SettingsSnapshot) => void;

const VALID_CHAOS_LEVELS: ReadonlySet<string> = new Set(["calm", "normal", "mischievous"]);

export class SettingsPanelController {
  private readonly profileStore: SettingsProfileStore;
  private readonly autostartBridge: AutostartBridge;
  private readonly displayBridge: DisplayBridge;
  private readonly listeners = new Set<SettingsChangeListener>();

  private profile: PetProfile = createDefaultPetProfile();
  private displayOptions: readonly DisplayOption[] = DEFAULT_DISPLAY_OPTIONS;
  private autostartError: string | null = null;
  private saving = false;
  private initialized = false;
  private saveSequence = 0;

  constructor(options: {
    profileStore: SettingsProfileStore;
    autostartBridge: AutostartBridge;
    displayBridge?: DisplayBridge;
    initialProfile?: PetProfile;
  }) {
    this.profileStore = options.profileStore;
    this.autostartBridge = options.autostartBridge;
    this.displayBridge = options.displayBridge ?? new BrowserFallbackDisplayBridge();
    if (options.initialProfile) {
      this.profile = validatePetProfile(options.initialProfile).profile;
    }
  }

  getSnapshot(): SettingsSnapshot {
    return {
      profile: { ...this.profile },
      speciesList: ORDERED_SPECIES,
      displayOptions: this.displayOptions,
      autostartError: this.autostartError,
      saving: this.saving,
      initialized: this.initialized,
    };
  }

  subscribe(listener: SettingsChangeListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snapshot = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  async initialize(): Promise<SettingsSnapshot> {
    const [loaded, autostartStatus, displays] = await Promise.all([
      this.profileStore.load(),
      this.autostartBridge.getEnabled(),
      this.displayBridge.listDisplays(),
    ]);
    this.profile = { ...loaded.profile };
    this.displayOptions = displays.length > 0 ? displays : DEFAULT_DISPLAY_OPTIONS;

    if (autostartStatus.errorMessage !== null) {
      this.autostartError = autostartStatus.errorMessage;
    } else {
      this.autostartError = null;
      this.profile = {
        ...this.profile,
        autostart: autostartStatus.enabled,
      };
    }

    this.initialized = true;
    this.emit();
    return this.getSnapshot();
  }

  private async persistProfile(nextProfile: PetProfile): Promise<PetProfile> {
    const validated = validatePetProfile(nextProfile).profile;
    this.profile = validated;
    const seq = ++this.saveSequence;
    this.saving = true;
    this.emit();

    try {
      const saved = await this.profileStore.save(validated);
      if (seq === this.saveSequence) {
        this.profile = { ...saved };
      }
      return this.profile;
    } finally {
      if (seq === this.saveSequence) {
        this.saving = false;
        this.emit();
      }
    }
  }

  async selectSpecies(species: PetSpecies): Promise<PetProfile> {
    const previousSpecies = this.profile.species;
    const definition = getSpeciesDefinition(species);
    const resolvedColor = resolveColorVariant(definition.id, this.profile.colorVariant).id;
    const previousDefaultName = getSpeciesDefaultName(previousSpecies);
    const currentTrimmedName = this.profile.name.trim();
    const shouldUseNewDefaultName =
      currentTrimmedName.length === 0 || currentTrimmedName === previousDefaultName;

    const nextName = shouldUseNewDefaultName ? definition.defaultNamePtBr : this.profile.name;

    return this.persistProfile({
      ...this.profile,
      species: definition.id,
      colorVariant: resolvedColor,
      name: nextName,
    });
  }

  async selectColorVariant(colorVariant: string): Promise<PetProfile> {
    const resolved = resolveColorVariant(this.profile.species, colorVariant);
    return this.persistProfile({
      ...this.profile,
      colorVariant: resolved.id,
    });
  }

  async updateName(rawName: string): Promise<NameUpdateOutcome> {
    const normalized = normalizePetName(rawName, this.profile.species);
    const saved = await this.persistProfile({
      ...this.profile,
      name: normalized.name,
    });
    return {
      profile: saved,
      usedDefault: normalized.usedDefault,
    };
  }

  async selectChaosLevel(chaosLevel: ChaosLevel): Promise<PetProfile> {
    const safeChaos: ChaosLevel = VALID_CHAOS_LEVELS.has(chaosLevel)
      ? chaosLevel
      : this.profile.chaosLevel;
    return this.persistProfile({
      ...this.profile,
      chaosLevel: safeChaos,
    });
  }

  async selectDisplayTarget(displayTarget: string): Promise<PetProfile> {
    const trimmed = displayTarget.trim();
    const nextTarget = trimmed.length > 0 ? trimmed : DEFAULT_DISPLAY_TARGET;
    return this.persistProfile({
      ...this.profile,
      displayTarget: nextTarget,
    });
  }

  async toggleAlwaysOnTop(enabled: boolean): Promise<PetProfile> {
    return this.persistProfile({
      ...this.profile,
      alwaysOnTop: Boolean(enabled),
    });
  }

  async setBubbleSize(percent: number): Promise<PetProfile> {
    return this.persistProfile({
      ...this.profile,
      bubbleSizePercent: normalizeBubblePercent(
        percent,
        MIN_BUBBLE_SIZE_PERCENT,
        MAX_BUBBLE_SIZE_PERCENT,
        DEFAULT_BUBBLE_SIZE_PERCENT,
      ),
    });
  }

  async setBubbleOpacity(percent: number): Promise<PetProfile> {
    return this.persistProfile({
      ...this.profile,
      bubbleOpacityPercent: normalizeBubblePercent(
        percent,
        MIN_BUBBLE_OPACITY_PERCENT,
        MAX_BUBBLE_OPACITY_PERCENT,
        DEFAULT_BUBBLE_OPACITY_PERCENT,
      ),
    });
  }

  async selectMovementMode(movementMode: MovementMode): Promise<PetProfile> {
    if (!isMovementMode(movementMode)) {
      return this.profile;
    }
    return this.persistProfile({
      ...this.profile,
      movementMode,
    });
  }

  async setPetSize(percent: number): Promise<PetProfile> {
    return this.persistProfile({
      ...this.profile,
      petSizePercent: normalizeBubblePercent(
        percent,
        MIN_PET_SIZE_PERCENT,
        MAX_PET_SIZE_PERCENT,
        DEFAULT_PET_SIZE_PERCENT,
      ),
    });
  }

  async toggleAutostart(desiredEnabled: boolean): Promise<SettingsSnapshot> {
    const result = await this.autostartBridge.setEnabled(desiredEnabled);
    this.autostartError = result.errorMessage;
    await this.persistProfile({
      ...this.profile,
      autostart: result.enabled,
    });
    return this.getSnapshot();
  }

  applyExternalProfile(nextProfile: PetProfile): void {
    const validated = validatePetProfile(nextProfile).profile;
    const resolvedColor = resolveColorVariant(validated.species, validated.colorVariant).id;
    this.profile = {
      ...validated,
      colorVariant: resolvedColor,
    };
    this.emit();
  }

  applyExternalChaosLevel(chaosLevel: ChaosLevel): void {
    if (!VALID_CHAOS_LEVELS.has(chaosLevel) || this.profile.chaosLevel === chaosLevel) {
      return;
    }
    this.profile = {
      ...this.profile,
      chaosLevel,
    };
    this.emit();
  }
}

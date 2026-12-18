import type { ChaosLevel, PetProfile } from "../storage/petProfile.ts";
import type { TrayBridge } from "./trayBridge.ts";

export interface ChaosProfileStore {
  save(profile: PetProfile): Promise<PetProfile>;
}

export interface ChaosLevelSyncOptions {
  initialProfile: PetProfile;
  initialChaosLevel?: ChaosLevel;
  tauriRuntime: boolean;
  repository: ChaosProfileStore;
  trayBridge: Pick<TrayBridge, "setChaosLevel">;
}

export type ChaosPersistenceTarget = "none" | "repository" | "repository_and_tray_fallback";

export interface ChaosSyncResult {
  persisted: boolean;
  target: ChaosPersistenceTarget;
  profile: PetProfile;
}

/**
 * Coordinates frontend-initiated ChaosLevel persistence between Tauri IPC and
 * browser localStorage fallback so Tauri never fires simultaneous writes to
 * pet-profile.json from both save_pet_profile and set_chaos_level.
 */
export class ChaosLevelSyncCoordinator {
  private profile: PetProfile;
  private persistedChaosLevel: ChaosLevel;
  private readonly tauriRuntime: boolean;
  private readonly repository: ChaosProfileStore;
  private readonly trayBridge: Pick<TrayBridge, "setChaosLevel">;

  constructor(options: ChaosLevelSyncOptions) {
    const initialChaos = options.initialChaosLevel ?? options.initialProfile.chaosLevel;
    this.profile = { ...options.initialProfile, chaosLevel: initialChaos };
    this.persistedChaosLevel = initialChaos;
    this.tauriRuntime = options.tauriRuntime;
    this.repository = options.repository;
    this.trayBridge = options.trayBridge;
  }

  getProfile(): PetProfile {
    return { ...this.profile };
  }

  getPersistedChaosLevel(): ChaosLevel {
    return this.persistedChaosLevel;
  }

  markExternalChaosLevel(chaosLevel: ChaosLevel): void {
    if (this.tauriRuntime) {
      this.persistedChaosLevel = chaosLevel;
    }
  }

  markExternalProfile(profile: PetProfile): void {
    this.profile = { ...profile };
    this.persistedChaosLevel = profile.chaosLevel;
  }

  syncFromAppState(nextChaosLevel: ChaosLevel): ChaosSyncResult {
    this.profile = { ...this.profile, chaosLevel: nextChaosLevel };

    if (nextChaosLevel === this.persistedChaosLevel) {
      return {
        persisted: false,
        target: "none",
        profile: this.getProfile(),
      };
    }

    this.persistedChaosLevel = nextChaosLevel;
    const profileToSave = this.getProfile();

    if (this.tauriRuntime) {
      // save_pet_profile persists pet-profile.json and syncs TrayState in one backend operation.
      void this.repository.save(profileToSave).catch(() => undefined);
      return {
        persisted: true,
        target: "repository",
        profile: profileToSave,
      };
    }

    void this.trayBridge.setChaosLevel(nextChaosLevel).catch(() => undefined);
    void this.repository.save(profileToSave).catch(() => undefined);
    return {
      persisted: true,
      target: "repository_and_tray_fallback",
      profile: profileToSave,
    };
  }
}

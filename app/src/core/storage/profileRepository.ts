import {
  createDefaultPetProfile,
  type PetProfile,
  type ProfileValidationResult,
  parsePetProfileJson,
  serializePetProfile,
  validatePetProfile,
} from "./petProfile.ts";

export interface ProfileTransport {
  load(): Promise<unknown>;
  save(profile: PetProfile): Promise<unknown>;
}

export class MemoryProfileTransport implements ProfileTransport {
  private stored: unknown;

  constructor(initial: unknown = null) {
    this.stored = initial;
  }

  async load(): Promise<unknown> {
    return this.stored;
  }

  async save(profile: PetProfile): Promise<unknown> {
    this.stored = { ...profile };
    return this.stored;
  }
}

export class LocalStorageProfileTransport implements ProfileTransport {
  private readonly key: string;
  private readonly storage: Pick<Storage, "getItem" | "setItem">;

  constructor(storage: Pick<Storage, "getItem" | "setItem">, key = "tomagotchi-2027.pet-profile") {
    this.storage = storage;
    this.key = key;
  }

  async load(): Promise<unknown> {
    const raw = this.storage.getItem(this.key);
    if (raw === null) {
      return null;
    }
    return parsePetProfileJson(raw).profile;
  }

  async save(profile: PetProfile): Promise<unknown> {
    this.storage.setItem(this.key, serializePetProfile(profile));
    return profile;
  }
}

export class TauriProfileTransport implements ProfileTransport {
  private readonly invokeFn: <T>(command: string, args?: Record<string, unknown>) => Promise<T>;

  constructor(invokeFn: <T>(command: string, args?: Record<string, unknown>) => Promise<T>) {
    this.invokeFn = invokeFn;
  }

  async load(): Promise<unknown> {
    return this.invokeFn<unknown>("load_pet_profile");
  }

  async save(profile: PetProfile): Promise<unknown> {
    return this.invokeFn<unknown>("save_pet_profile", { profile });
  }
}

export class ProfileRepository {
  private readonly transport: ProfileTransport;

  constructor(transport: ProfileTransport) {
    this.transport = transport;
  }

  async load(): Promise<ProfileValidationResult> {
    try {
      const raw = await this.transport.load();
      const result = validatePetProfile(raw);
      if (result.recovered) {
        try {
          await this.transport.save(result.profile);
        } catch {
          // Keep recovered default in memory even if persistence is temporarily unavailable.
        }
      }
      return result;
    } catch {
      const fallback = createDefaultPetProfile();
      try {
        await this.transport.save(fallback);
      } catch {
        // Ignore persistence errors during recovery so startup never crashes.
      }
      return { profile: fallback, recovered: true };
    }
  }

  async save(profile: PetProfile): Promise<PetProfile> {
    const { profile: validated } = validatePetProfile(profile);
    await this.transport.save(validated);
    return validated;
  }
}

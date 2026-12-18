import { describe, expect, it } from "vitest";
import {
  CURRENT_PROFILE_VERSION,
  createDefaultPetProfile,
  DEFAULT_PET_PROFILE,
  MAX_TEXT_FIELD_LENGTH,
  MemoryProfileTransport,
  type PetProfile,
  ProfileRepository,
  type ProfileTransport,
  parsePetProfileJson,
  serializePetProfile,
  validatePetProfile,
} from "../index.ts";

describe("petProfile validation and serialization", () => {
  it("returns default profile values matching UC-01.03", () => {
    const profile = createDefaultPetProfile();
    expect(profile).toEqual({
      species: "axolotl",
      colorVariant: "pink",
      name: "Axolote",
      chaosLevel: "normal",
      autostart: false,
      displayTarget: "all",
      alwaysOnTop: true,
      version: CURRENT_PROFILE_VERSION,
    });
    expect(profile).not.toBe(DEFAULT_PET_PROFILE);
  });

  it("serializes and parses a valid modified profile without marking recovered", () => {
    const custom: PetProfile = {
      species: "axolotl",
      colorVariant: "lavender",
      name: "Pipoca",
      chaosLevel: "mischievous",
      autostart: true,
      displayTarget: "all",
      alwaysOnTop: true,
      version: 1,
    };

    const json = serializePetProfile(custom);
    const parsed = parsePetProfileJson(json);

    expect(parsed.recovered).toBe(false);
    expect(parsed.profile).toEqual(custom);
  });

  it("recovers safely from corrupted or truncated JSON without throwing", () => {
    const corruptedInputs = [
      "",
      "   ",
      "{invalid json",
      '{"species": "axolotl", "name":',
      "null",
      "[]",
      '"just a string"',
      "42",
    ];

    for (const raw of corruptedInputs) {
      const result = parsePetProfileJson(raw);
      expect(result.recovered).toBe(true);
      expect(result.profile).toEqual(createDefaultPetProfile());
    }
  });

  it("preserves valid fields while restoring corrupted or invalid individual fields", () => {
    const partial = {
      species: "unknown_creature",
      colorVariant: "   ",
      name: "  Bolha  ",
      chaosLevel: "chaotic",
      autostart: "yes",
      version: -3,
    };

    const result = validatePetProfile(partial);
    expect(result.recovered).toBe(true);
    expect(result.profile).toEqual({
      species: "axolotl",
      colorVariant: "pink",
      name: "Bolha",
      chaosLevel: "normal",
      autostart: false,
      displayTarget: "all",
      alwaysOnTop: true,
      version: CURRENT_PROFILE_VERSION,
    });
  });

  it("truncates overly long names and marks profile as recovered", () => {
    const longName = "A".repeat(MAX_TEXT_FIELD_LENGTH + 15);
    const result = validatePetProfile({
      ...createDefaultPetProfile(),
      name: longName,
    });

    expect(result.recovered).toBe(true);
    expect(result.profile.name).toHaveLength(MAX_TEXT_FIELD_LENGTH);
  });

  it("uses the active species default name and color when fields are empty", () => {
    const stingray = validatePetProfile({
      species: "stingray",
      colorVariant: " ",
      name: "",
      chaosLevel: "normal",
      autostart: false,
      version: 1,
    });
    expect(stingray.recovered).toBe(true);
    expect(stingray.profile.name).toBe("Arraia");
    expect(stingray.profile.colorVariant).toBe("ocean");

    const jellyfish = validatePetProfile({
      species: "jellyfish",
      colorVariant: "",
      name: "   ",
      chaosLevel: "calm",
      autostart: true,
      version: 1,
    });
    expect(jellyfish.recovered).toBe(true);
    expect(jellyfish.profile.name).toBe("Água-viva");
    expect(jellyfish.profile.colorVariant).toBe("bioluminescent");
  });
});

describe("ProfileRepository", () => {
  it("loads and persists recovered default profile when stored value is missing or invalid", async () => {
    const transport = new MemoryProfileTransport("{broken");
    const repo = new ProfileRepository(transport);

    const firstLoad = await repo.load();
    expect(firstLoad.recovered).toBe(true);
    expect(firstLoad.profile).toEqual(createDefaultPetProfile());

    const secondLoad = await repo.load();
    expect(secondLoad.recovered).toBe(false);
    expect(secondLoad.profile).toEqual(createDefaultPetProfile());
  });

  it("persists user changes and restores them on subsequent load", async () => {
    const transport = new MemoryProfileTransport();
    const repo = new ProfileRepository(transport);

    const saved = await repo.save({
      species: "axolotl",
      colorVariant: "mint",
      name: "Nori",
      chaosLevel: "mischievous",
      autostart: true,
      displayTarget: "all",
      alwaysOnTop: true,
      version: 1,
    });

    const loaded = await repo.load();
    expect(loaded.recovered).toBe(false);
    expect(loaded.profile).toEqual(saved);
  });

  it("never throws on load when the transport fails", async () => {
    const failingTransport: ProfileTransport = {
      async load() {
        throw new Error("disk unreadable");
      },
      async save() {
        throw new Error("disk readonly");
      },
    };
    const repo = new ProfileRepository(failingTransport);

    const result = await repo.load();
    expect(result.recovered).toBe(true);
    expect(result.profile).toEqual(createDefaultPetProfile());
  });

  it("normalizes displayTarget to 'all' when missing or blank and preserves valid target", () => {
    const missing = parsePetProfileJson(
      JSON.stringify({
        species: "axolotl",
        colorVariant: "pink",
        name: "Axolote",
        chaosLevel: "normal",
        autostart: false,
        version: 1,
      }),
    );
    expect(missing.recovered).toBe(false);
    expect(missing.profile.displayTarget).toBe("all");

    const explicit = parsePetProfileJson(
      JSON.stringify({
        species: "axolotl",
        colorVariant: "pink",
        name: "Axolote",
        chaosLevel: "normal",
        autostart: false,
        displayTarget: "HDMI-A-1",
        version: 1,
      }),
    );
    expect(explicit.recovered).toBe(false);
    expect(explicit.profile.displayTarget).toBe("HDMI-A-1");
  });
});

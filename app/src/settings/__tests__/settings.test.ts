import { describe, expect, it, vi } from "vitest";
import {
  createDefaultPetProfile,
  MAX_TEXT_FIELD_LENGTH,
  MemoryProfileTransport,
  normalizePetName,
  type PetProfile,
  ProfileRepository,
} from "../../core/storage/index.ts";
import {
  type AutostartBridge,
  BrowserFallbackAutostartBridge,
  SettingsPanelController,
  TauriAutostartBridge,
} from "../index.ts";

describe("pet name validation and normalization", () => {
  it("falls back to the active species default name when empty or whitespace", () => {
    expect(normalizePetName("", "axolotl")).toEqual({ name: "Axolote", usedDefault: true });
    expect(normalizePetName("   \t ", "stingray")).toEqual({ name: "Arraia", usedDefault: true });
    expect(normalizePetName("  ", "jellyfish")).toEqual({
      name: "Água-viva",
      usedDefault: true,
    });
  });

  it("trims whitespace and truncates names exceeding the maximum length", () => {
    expect(normalizePetName("  Pipoca  ", "axolotl")).toEqual({
      name: "Pipoca",
      usedDefault: false,
    });

    const tooLong = `  ${"B".repeat(MAX_TEXT_FIELD_LENGTH + 10)}  `;
    const normalized = normalizePetName(tooLong, "stingray");
    expect(normalized.usedDefault).toBe(false);
    expect(normalized.name).toHaveLength(MAX_TEXT_FIELD_LENGTH);
  });
});

describe("SettingsPanelController", () => {
  it("loads profile, syncs autostart status, and persists species, color, name and chaos updates", async () => {
    const repo = new ProfileRepository(new MemoryProfileTransport());
    const autostart = new BrowserFallbackAutostartBridge(false);
    const controller = new SettingsPanelController({
      profileStore: repo,
      autostartBridge: autostart,
    });

    const initial = await controller.initialize();
    expect(initial.initialized).toBe(true);
    expect(initial.profile).toEqual(createDefaultPetProfile());

    // Switching species from default Axolote adopts Arraia default name and valid color
    await controller.selectSpecies("stingray");
    expect(controller.getSnapshot().profile.species).toBe("stingray");
    expect(controller.getSnapshot().profile.colorVariant).toBe("ocean");
    expect(controller.getSnapshot().profile.name).toBe("Arraia");

    // Selecting a valid color variant persists immediately
    await controller.selectColorVariant("coral");
    expect(controller.getSnapshot().profile.colorVariant).toBe("coral");

    // Saving a custom name preserves it even when switching species later
    const customNameOutcome = await controller.updateName("  Estrela  ");
    expect(customNameOutcome.usedDefault).toBe(false);
    expect(customNameOutcome.profile.name).toBe("Estrela");

    await controller.selectSpecies("jellyfish");
    expect(controller.getSnapshot().profile.species).toBe("jellyfish");
    expect(controller.getSnapshot().profile.colorVariant).toBe("bioluminescent");
    expect(controller.getSnapshot().profile.name).toBe("Estrela");

    // Clearing the name applies the active species default ("Água-viva")
    const emptyNameOutcome = await controller.updateName("   ");
    expect(emptyNameOutcome.usedDefault).toBe(true);
    expect(emptyNameOutcome.profile.name).toBe("Água-viva");

    // Changing chaos level and enabling autostart persists everything
    await controller.selectChaosLevel("mischievous");
    await controller.toggleAutostart(true);

    const reloaded = await repo.load();
    expect(reloaded.recovered).toBe(false);
    expect(reloaded.profile).toEqual({
      species: "jellyfish",
      colorVariant: "bioluminescent",
      name: "Água-viva",
      chaosLevel: "mischievous",
      autostart: true,
      displayTarget: "all",
      alwaysOnTop: true,
      bubbleSizePercent: 35,
      bubbleOpacityPercent: 20,
      movementMode: "explorer",
      petSizePercent: 100,
      version: 1,
    });
  });

  it("handles autostart OS permission denial with a friendly pt-BR error and keeps autostart unchecked", async () => {
    const repo = new ProfileRepository(new MemoryProfileTransport());
    const failingAutostart: AutostartBridge = {
      async getEnabled() {
        return { enabled: false, errorMessage: null };
      },
      async setEnabled() {
        return {
          enabled: false,
          errorMessage:
            "Não foi possível ativar o início automático: permissão negada pelo sistema.",
        };
      },
    };

    const controller = new SettingsPanelController({
      profileStore: repo,
      autostartBridge: failingAutostart,
    });
    await controller.initialize();

    const snapshot = await controller.toggleAutostart(true);
    expect(snapshot.profile.autostart).toBe(false);
    expect(snapshot.autostartError).toBe(
      "Não foi possível ativar o início automático: permissão negada pelo sistema.",
    );

    // Other preferences still work normally without freezing the panel
    await controller.selectColorVariant("lavender");
    expect(controller.getSnapshot().profile.colorVariant).toBe("lavender");

    const reloaded = await repo.load();
    expect(reloaded.profile.autostart).toBe(false);
    expect(reloaded.profile.colorVariant).toBe("lavender");
  });

  it("applies external profile updates without firing redundant saves", async () => {
    const saveSpy = vi.fn(async (profile: PetProfile) => profile);
    const controller = new SettingsPanelController({
      profileStore: {
        load: async () => ({ profile: createDefaultPetProfile(), recovered: false }),
        save: saveSpy,
      },
      autostartBridge: new BrowserFallbackAutostartBridge(false),
    });

    await controller.initialize();
    controller.applyExternalProfile({
      species: "stingray",
      colorVariant: "midnight",
      name: "Manta",
      chaosLevel: "calm",
      autostart: true,
      version: 1,
    });

    expect(saveSpy).not.toHaveBeenCalled();
    expect(controller.getSnapshot().profile).toEqual({
      species: "stingray",
      colorVariant: "midnight",
      name: "Manta",
      chaosLevel: "calm",
      autostart: true,
      displayTarget: "all",
      alwaysOnTop: true,
      bubbleSizePercent: 35,
      bubbleOpacityPercent: 20,
      movementMode: "explorer",
      petSizePercent: 100,
      version: 1,
    });
  });

  it("persists displayTarget selection and exposes display options from bridge", async () => {
    const repo = new ProfileRepository(new MemoryProfileTransport());
    const controller = new SettingsPanelController({
      profileStore: repo,
      autostartBridge: new BrowserFallbackAutostartBridge(false),
      displayBridge: {
        async listDisplays() {
          return [
            { id: "all", labelPtBr: "Todas as telas", descriptionPtBr: "Área combinada" },
            { id: "HDMI-A-1", labelPtBr: "Tela 1 · HDMI-A-1", descriptionPtBr: "1920×1080" },
          ];
        },
      },
    });

    const initial = await controller.initialize();
    expect(initial.displayOptions).toHaveLength(2);
    await controller.selectDisplayTarget("HDMI-A-1");

    expect(controller.getSnapshot().profile.displayTarget).toBe("HDMI-A-1");
    const reloaded = await repo.load();
    expect(reloaded.profile.displayTarget).toBe("HDMI-A-1");
  });

  it("persists alwaysOnTop toggle", async () => {
    const repo = new ProfileRepository(new MemoryProfileTransport());
    const controller = new SettingsPanelController({
      profileStore: repo,
      autostartBridge: new BrowserFallbackAutostartBridge(false),
    });

    await controller.initialize();
    expect(controller.getSnapshot().profile.alwaysOnTop).toBe(true);
    await controller.toggleAlwaysOnTop(false);
    expect(controller.getSnapshot().profile.alwaysOnTop).toBe(false);
    const reloaded = await repo.load();
    expect(reloaded.profile.alwaysOnTop).toBe(false);
  });

  it("persists bubble size and opacity, clamping out-of-range values", async () => {
    const repo = new ProfileRepository(new MemoryProfileTransport());
    const controller = new SettingsPanelController({
      profileStore: repo,
      autostartBridge: new BrowserFallbackAutostartBridge(false),
    });

    await controller.initialize();
    expect(controller.getSnapshot().profile.bubbleSizePercent).toBe(35);
    expect(controller.getSnapshot().profile.bubbleOpacityPercent).toBe(20);

    await controller.setBubbleSize(70);
    await controller.setBubbleOpacity(-10);
    const reloaded = await repo.load();
    expect(reloaded.profile.bubbleSizePercent).toBe(70);
    expect(reloaded.profile.bubbleOpacityPercent).toBe(0);
  });

  it("persists the movement mode and pet size, ignoring invalid input", async () => {
    const repo = new ProfileRepository(new MemoryProfileTransport());
    const controller = new SettingsPanelController({
      profileStore: repo,
      autostartBridge: new BrowserFallbackAutostartBridge(false),
    });

    await controller.initialize();
    expect(controller.getSnapshot().profile.movementMode).toBe("explorer");
    expect(controller.getSnapshot().profile.petSizePercent).toBe(100);

    await controller.selectMovementMode("corner");
    await controller.setPetSize(260);
    let reloaded = await repo.load();
    expect(reloaded.profile.movementMode).toBe("corner");
    expect(reloaded.profile.petSizePercent).toBe(200);

    await controller.selectMovementMode("teleport" as never);
    await controller.setPetSize(60);
    reloaded = await repo.load();
    expect(reloaded.profile.movementMode).toBe("corner");
    expect(reloaded.profile.petSizePercent).toBe(60);
  });
});

describe("TauriAutostartBridge", () => {
  it("delegates to IPC commands and falls back safely to pt-BR error when invoke rejects", async () => {
    const calls: Array<{ command: string; args?: Record<string, unknown> | undefined }> = [];
    const okInvoke = async <T>(command: string, args?: Record<string, unknown>): Promise<T> => {
      calls.push({ command, args });
      if (command === "get_autostart_enabled") {
        return { enabled: true, errorMessage: null } as T;
      }
      return { enabled: Boolean(args?.enabled), errorMessage: null } as T;
    };

    const bridge = new TauriAutostartBridge(okInvoke);
    expect(await bridge.getEnabled()).toEqual({ enabled: true, errorMessage: null });
    expect(await bridge.setEnabled(false)).toEqual({ enabled: false, errorMessage: null });
    expect(calls).toEqual([
      { command: "get_autostart_enabled", args: undefined },
      { command: "set_autostart_enabled", args: { enabled: false } },
    ]);

    const failingBridge = new TauriAutostartBridge(async () => {
      throw new Error("IPC error");
    });
    const failedToggle = await failingBridge.setEnabled(true);
    expect(failedToggle.enabled).toBe(false);
    expect(failedToggle.errorMessage).toContain("Não foi possível configurar o início automático");
  });
});

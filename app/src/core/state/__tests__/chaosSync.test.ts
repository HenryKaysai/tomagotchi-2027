import { describe, expect, it, vi } from "vitest";
import {
  createDefaultPetProfile,
  LocalStorageProfileTransport,
  type PetProfile,
  ProfileRepository,
  TauriProfileTransport,
} from "../../storage/index.ts";
import {
  AppStateController,
  BrowserFallbackTrayBridge,
  ChaosLevelSyncCoordinator,
  type TrayBridge,
} from "../index.ts";

describe("ChaosLevelSyncCoordinator", () => {
  it("triggers a single coordinated save_pet_profile IPC write in Tauri without calling set_chaos_level", async () => {
    const invokeCalls: Array<{ command: string; args?: Record<string, unknown> | undefined }> = [];
    const invokeFn = async <T>(command: string, args?: Record<string, unknown>): Promise<T> => {
      invokeCalls.push({ command, args });
      if (command === "save_pet_profile" && args?.profile) {
        return args.profile as T;
      }
      return undefined as T;
    };

    const repository = new ProfileRepository(new TauriProfileTransport(invokeFn));
    const traySetChaosLevel = vi.fn<TrayBridge["setChaosLevel"]>(async (level) => level);
    const initialProfile = createDefaultPetProfile();
    const appState = new AppStateController({ chaosLevel: initialProfile.chaosLevel });
    const coordinator = new ChaosLevelSyncCoordinator({
      initialProfile,
      initialChaosLevel: appState.getChaosLevel(),
      tauriRuntime: true,
      repository,
      trayBridge: { setChaosLevel: traySetChaosLevel },
    });

    appState.subscribe((snapshot) => {
      coordinator.syncFromAppState(snapshot.chaosLevel);
    });

    // Simulate selecting "Travesso" from ChaosQuickMenu
    appState.setChaosLevel("mischievous");
    await Promise.resolve();

    expect(traySetChaosLevel).not.toHaveBeenCalled();
    expect(invokeCalls).toHaveLength(1);
    expect(invokeCalls[0]?.command).toBe("save_pet_profile");
    expect((invokeCalls[0]?.args?.profile as PetProfile | undefined)?.chaosLevel).toBe(
      "mischievous",
    );
    expect(coordinator.getProfile().chaosLevel).toBe("mischievous");

    // Toggling focus mode without changing chaosLevel must not re-save profile
    appState.toggleFocusMode();
    await Promise.resolve();
    expect(invokeCalls).toHaveLength(1);
    expect(traySetChaosLevel).not.toHaveBeenCalled();
  });

  it("avoids redundant write when chaosLevel update originates from native tray event", async () => {
    const saveSpy = vi.fn(async (profile: PetProfile) => profile);
    const traySetChaosLevel = vi.fn<TrayBridge["setChaosLevel"]>(async (level) => level);
    const initialProfile = createDefaultPetProfile();
    const appState = new AppStateController({ chaosLevel: initialProfile.chaosLevel });
    const coordinator = new ChaosLevelSyncCoordinator({
      initialProfile,
      tauriRuntime: true,
      repository: { save: saveSpy },
      trayBridge: { setChaosLevel: traySetChaosLevel },
    });

    appState.subscribe((snapshot) => {
      coordinator.syncFromAppState(snapshot.chaosLevel);
    });

    // Native tray already persisted "calm" and notified frontend
    coordinator.markExternalChaosLevel("calm");
    appState.setChaosLevel("calm");
    await Promise.resolve();

    expect(saveSpy).not.toHaveBeenCalled();
    expect(traySetChaosLevel).not.toHaveBeenCalled();
    expect(coordinator.getProfile().chaosLevel).toBe("calm");
  });

  it("continues persisting chaosLevel in localStorage and fallback tray bridge in browser runtime", async () => {
    const store = new Map<string, string>();
    const fakeStorage: Pick<Storage, "getItem" | "setItem"> = {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => {
        store.set(key, value);
      },
    };

    const repository = new ProfileRepository(new LocalStorageProfileTransport(fakeStorage));
    const trayBridge = new BrowserFallbackTrayBridge();
    const initialProfile = createDefaultPetProfile();
    const appState = new AppStateController({ chaosLevel: initialProfile.chaosLevel });
    const coordinator = new ChaosLevelSyncCoordinator({
      initialProfile,
      tauriRuntime: false,
      repository,
      trayBridge,
    });

    appState.subscribe((snapshot) => {
      coordinator.syncFromAppState(snapshot.chaosLevel);
    });

    appState.setChaosLevel("calm");
    await new Promise((resolve) => setTimeout(resolve, 0));

    const reloaded = await repository.load();
    expect(reloaded.recovered).toBe(false);
    expect(reloaded.profile.chaosLevel).toBe("calm");
    expect((await trayBridge.getAppState()).chaosLevel).toBe("calm");
  });

  it("keeps full external profile updates without firing redundant saves", async () => {
    const saveSpy = vi.fn(async (profile: PetProfile) => profile);
    const initialProfile = createDefaultPetProfile();
    const appState = new AppStateController({ chaosLevel: initialProfile.chaosLevel });
    const coordinator = new ChaosLevelSyncCoordinator({
      initialProfile,
      tauriRuntime: true,
      repository: { save: saveSpy },
      trayBridge: { setChaosLevel: async (level) => level },
    });

    appState.subscribe((snapshot) => {
      coordinator.syncFromAppState(snapshot.chaosLevel);
    });

    coordinator.markExternalProfile({
      species: "stingray",
      colorVariant: "coral",
      name: "Maré",
      chaosLevel: "mischievous",
      autostart: true,
      version: 1,
    });
    appState.setChaosLevel("mischievous");
    await Promise.resolve();

    expect(saveSpy).not.toHaveBeenCalled();
    expect(coordinator.getProfile().name).toBe("Maré");
    expect(coordinator.getProfile().species).toBe("stingray");
  });
});

import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { isTauriRuntime } from "../core/overlay/overlayBridge.ts";
import { createTrayBridge } from "../core/state/trayBridge.ts";
import {
  LocalStorageProfileTransport,
  type PetProfile,
  ProfileRepository,
  TauriProfileTransport,
} from "../core/storage/index.ts";
import { createAutostartBridge } from "./autostartBridge.ts";
import { createDisplayBridge } from "./displayBridge.ts";
import { SettingsPanelController } from "./settingsController.ts";
import { SettingsView } from "./settingsView.ts";

const PROFILE_BROADCAST_CHANNEL = "tomagotchi-2027.profile";

async function bootstrapSettings(): Promise<void> {
  const root = document.getElementById("settings-root");
  if (!root) {
    return;
  }

  const tauriMode = isTauriRuntime();
  const baseRepository = tauriMode
    ? new ProfileRepository(new TauriProfileTransport(invoke))
    : new ProfileRepository(new LocalStorageProfileTransport(window.localStorage));

  const broadcastChannel =
    !tauriMode && typeof BroadcastChannel !== "undefined"
      ? new BroadcastChannel(PROFILE_BROADCAST_CHANNEL)
      : null;

  const repository = {
    load: () => baseRepository.load(),
    save: async (profile: PetProfile): Promise<PetProfile> => {
      const saved = await baseRepository.save(profile);
      if (broadcastChannel) {
        broadcastChannel.postMessage({ type: "profile-updated", profile: saved });
      }
      return saved;
    },
  };

  const autostartBridge = createAutostartBridge();
  const displayBridge = createDisplayBridge();
  const controller = new SettingsPanelController({
    profileStore: repository,
    autostartBridge,
    displayBridge,
  });

  const view = new SettingsView(root, {
    onSelectSpecies: (species) => {
      void controller.selectSpecies(species);
    },
    onSelectColorVariant: (colorVariant) => {
      void controller.selectColorVariant(colorVariant);
    },
    onCommitName: (rawName) => {
      void controller.updateName(rawName);
    },
    onSelectChaosLevel: (chaosLevel) => {
      void controller.selectChaosLevel(chaosLevel);
    },
    onSelectDisplayTarget: (displayTarget) => {
      void controller.selectDisplayTarget(displayTarget);
    },
    onToggleAlwaysOnTop: (enabled) => {
      void controller.toggleAlwaysOnTop(enabled);
    },
    onChangeBubbleSize: (percent) => {
      void controller.setBubbleSize(percent);
    },
    onChangeBubbleOpacity: (percent) => {
      void controller.setBubbleOpacity(percent);
    },
    onSelectMovementMode: (movementMode) => {
      void controller.selectMovementMode(movementMode);
    },
    onChangePetSize: (percent) => {
      void controller.setPetSize(percent);
    },
    onToggleAutostart: (enabled) => {
      void controller.toggleAutostart(enabled);
    },
  });

  controller.subscribe((snapshot) => {
    view.update(snapshot);
  });

  await controller.initialize();

  if (tauriMode) {
    await listen<PetProfile>("profile://updated", (event) => {
      controller.applyExternalProfile(event.payload);
    });
    const trayBridge = createTrayBridge();
    await trayBridge.onChaosLevelChanged((chaosLevel) => {
      controller.applyExternalChaosLevel(chaosLevel);
    });
  } else if (broadcastChannel) {
    broadcastChannel.addEventListener("message", (event: MessageEvent<unknown>) => {
      if (
        typeof event.data === "object" &&
        event.data !== null &&
        "type" in event.data &&
        event.data.type === "profile-updated" &&
        "profile" in event.data
      ) {
        controller.applyExternalProfile(event.data.profile as PetProfile);
      }
    });
  }

  window.addEventListener("beforeunload", () => {
    view.flushNameInput(true);
    view.dispose();
    broadcastChannel?.close();
  });
}

void bootstrapSettings();

import { invoke } from "@tauri-apps/api/core";
import { DEFAULT_PET_SIZE, PetMotionEngine } from "./core/motion/index.ts";
import {
  ClickThroughController,
  createOverlayBridge,
  type HitboxRect,
  isTauriRuntime,
} from "./core/overlay/index.ts";
import { AppStateController, createTrayBridge, UpdateLoopCoordinator } from "./core/state/index.ts";
import {
  LocalStorageProfileTransport,
  type PetProfile,
  ProfileRepository,
  TauriProfileTransport,
} from "./core/storage/index.ts";
import { PetCanvasLoop, renderAxolotl, resizeHiDpiCanvas } from "./render/index.ts";

const HITBOX_PADDING = 10;
const HITBOX_IPC_THRESHOLD_PX = 2;

interface OverlayApp {
  profile: PetProfile;
  clickThrough: ClickThroughController;
  appState: AppStateController;
  motionEngine: PetMotionEngine;
  updateLoop: UpdateLoopCoordinator;
  canvasLoop: PetCanvasLoop;
}

function createProfileRepository(): ProfileRepository {
  if (isTauriRuntime()) {
    return new ProfileRepository(new TauriProfileTransport(invoke));
  }
  return new ProfileRepository(new LocalStorageProfileTransport(window.localStorage));
}

function hitboxMovedEnough(next: HitboxRect, prev: HitboxRect | null): boolean {
  if (!prev) {
    return true;
  }
  return (
    Math.abs(next.x - prev.x) >= HITBOX_IPC_THRESHOLD_PX ||
    Math.abs(next.y - prev.y) >= HITBOX_IPC_THRESHOLD_PX ||
    next.width !== prev.width ||
    next.height !== prev.height
  );
}

async function bootstrap(): Promise<OverlayApp | null> {
  const canvas = document.getElementById("pet-canvas");
  if (!(canvas instanceof HTMLCanvasElement)) {
    return null;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }

  const repository = createProfileRepository();
  const loaded = await repository.load();
  let profile = loaded.profile;

  const overlayBridge = createOverlayBridge();
  const trayBridge = createTrayBridge();
  const clickThrough = new ClickThroughController({ padding: HITBOX_PADDING });
  const appState = new AppStateController({ chaosLevel: profile.chaosLevel });

  if (isTauriRuntime()) {
    try {
      const trayState = await trayBridge.getAppState();
      appState.setChaosLevel(trayState.chaosLevel);
      appState.setFocusMode(trayState.focusMode);
    } catch {
      // Keep local profile defaults if tray bridge is not ready yet.
    }
  }

  let viewport = resizeHiDpiCanvas(canvas);
  const motionEngine = new PetMotionEngine({
    bounds: viewport,
    petSize: DEFAULT_PET_SIZE,
  });

  let elapsedSeconds = 0;
  let lastSyncedHitbox: HitboxRect | null = null;

  const syncHitbox = async (hitbox: HitboxRect, force = false): Promise<void> => {
    clickThrough.setHitboxes([hitbox]);
    if (force || hitboxMovedEnough(hitbox, lastSyncedHitbox)) {
      lastSyncedHitbox = { ...hitbox };
      await overlayBridge.updateHitboxes([hitbox]);
    }
  };

  const clearScene = (): void => {
    ctx.clearRect(0, 0, viewport.width, viewport.height);
  };

  const updateLoop = new UpdateLoopCoordinator(appState, {
    onAnimationTick: ({ deltaMs, visibilityAlpha }) => {
      elapsedSeconds += deltaMs / 1000;
      const motionState = motionEngine.step(deltaMs);
      const hitbox = motionEngine.getHitbox();
      void syncHitbox(hitbox);

      clearScene();
      renderAxolotl(ctx, motionState, {
        colorVariant: profile.colorVariant,
        visibilityAlpha,
        timeSeconds: elapsedSeconds,
      });
    },
    onFocusModeIdle: () => {
      clearScene();
    },
  });

  const canvasLoop = new PetCanvasLoop({
    canvas,
    ctx,
    appState,
    updateLoop,
  });
  viewport = canvasLoop.getViewport();
  motionEngine.setBounds(viewport);

  appState.subscribe((snapshot) => {
    profile = { ...profile, chaosLevel: snapshot.chaosLevel };

    const focusEvaluation = clickThrough.setFocusModePaused(snapshot.focusMode);
    if (focusEvaluation.changed) {
      void overlayBridge.setIgnoreCursorEvents(focusEvaluation.ignoreCursor);
    }

    if (snapshot.focusMode) {
      canvasLoop.stop();
      canvasLoop.clear();
    } else {
      canvasLoop.start();
    }
  });

  await overlayBridge.syncBounds();
  await syncHitbox(motionEngine.getHitbox(), true);

  if (appState.isFocusMode()) {
    const focusEvaluation = clickThrough.setFocusModePaused(true);
    if (focusEvaluation.changed) {
      await overlayBridge.setIgnoreCursorEvents(true);
    }
    canvasLoop.clear();
  } else {
    canvasLoop.renderSingleFrame(0);
    canvasLoop.start();
  }

  const handleViewportResize = (): void => {
    viewport = canvasLoop.resize();
    motionEngine.setBounds(viewport);
    void syncHitbox(motionEngine.getHitbox(), true);
    canvasLoop.renderSingleFrame(0);
  };

  window.addEventListener("resize", handleViewportResize);

  await overlayBridge.onBoundsChanged(handleViewportResize);

  await trayBridge.onFocusModeChanged((focusMode) => {
    appState.setFocusMode(focusMode);
  });

  await trayBridge.onChaosLevelChanged((chaosLevel) => {
    appState.setChaosLevel(chaosLevel);
  });

  window.addEventListener("pointermove", (event) => {
    const evaluation = clickThrough.evaluateCursor({ x: event.clientX, y: event.clientY });
    if (evaluation.changed) {
      void overlayBridge.setIgnoreCursorEvents(evaluation.ignoreCursor);
    }
  });

  return { profile, clickThrough, appState, motionEngine, updateLoop, canvasLoop };
}

void bootstrap();

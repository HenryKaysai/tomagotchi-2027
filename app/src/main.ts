import { invoke } from "@tauri-apps/api/core";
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

const PET_WIDTH = 120;
const PET_HEIGHT = 84;
const HITBOX_PADDING = 10;
const MAX_FRAME_DELTA_MS = 100;

interface OverlayApp {
  profile: PetProfile;
  clickThrough: ClickThroughController;
  appState: AppStateController;
  updateLoop: UpdateLoopCoordinator;
}

function createProfileRepository(): ProfileRepository {
  if (isTauriRuntime()) {
    return new ProfileRepository(new TauriProfileTransport(invoke));
  }
  return new ProfileRepository(new LocalStorageProfileTransport(window.localStorage));
}

function resizeCanvas(canvas: HTMLCanvasElement): { width: number; height: number } {
  const width = Math.max(1, window.innerWidth);
  const height = Math.max(1, window.innerHeight);
  const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));

  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);

  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  return { width, height };
}

function computeCenterHitbox(width: number, height: number): HitboxRect {
  return {
    x: Math.round((width - PET_WIDTH) / 2),
    y: Math.round((height - PET_HEIGHT) / 2),
    width: PET_WIDTH,
    height: PET_HEIGHT,
  };
}

function drawBootstrapPlaceholder(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  hitbox: HitboxRect,
  profile: PetProfile,
  visibilityAlpha: number,
): void {
  ctx.clearRect(0, 0, width, height);
  if (visibilityAlpha <= 0) {
    return;
  }

  const centerX = hitbox.x + hitbox.width / 2;
  const centerY = hitbox.y + hitbox.height / 2;

  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, visibilityAlpha));
  ctx.translate(centerX, centerY);

  // Minimal placeholder silhouette until S01-AP-03 procedural Axolotl renderer lands.
  ctx.fillStyle = profile.colorVariant === "lavender" ? "#d5b8ff" : "#f9a8d4";
  ctx.beginPath();
  ctx.ellipse(0, 0, 42, 24, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f472b6";
  for (const side of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.ellipse(side * 34, i * 8, 12, 4, side * i * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = "#1f2937";
  ctx.beginPath();
  ctx.arc(-13, -4, 3.2, 0, Math.PI * 2);
  ctx.arc(13, -4, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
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

  let viewport = resizeCanvas(canvas);
  let hitbox = computeCenterHitbox(viewport.width, viewport.height);
  let rafId: number | null = null;
  let lastFrameTime: number | null = null;

  const clearScene = (): void => {
    ctx.clearRect(0, 0, viewport.width, viewport.height);
  };

  const updateLoop = new UpdateLoopCoordinator(appState, {
    onAnimationTick: ({ visibilityAlpha }) => {
      drawBootstrapPlaceholder(
        ctx,
        viewport.width,
        viewport.height,
        hitbox,
        profile,
        visibilityAlpha,
      );
    },
    onFocusModeIdle: () => {
      clearScene();
    },
  });

  const stopFrameLoop = (): void => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastFrameTime = null;
  };

  const scheduleFrameLoop = (): void => {
    if (rafId !== null || appState.isFocusMode()) {
      return;
    }

    const tick = (now: number): void => {
      rafId = null;
      if (appState.isFocusMode()) {
        clearScene();
        lastFrameTime = null;
        return;
      }

      const deltaMs =
        lastFrameTime === null
          ? 16
          : Math.min(MAX_FRAME_DELTA_MS, Math.max(0, now - lastFrameTime));
      lastFrameTime = now;

      updateLoop.step(deltaMs);

      if (!appState.isFocusMode()) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
  };

  const syncHitbox = async (): Promise<void> => {
    clickThrough.setHitboxes([hitbox]);
    await overlayBridge.updateHitboxes([hitbox]);
  };

  appState.subscribe((snapshot) => {
    profile = { ...profile, chaosLevel: snapshot.chaosLevel };

    const focusEvaluation = clickThrough.setFocusModePaused(snapshot.focusMode);
    if (focusEvaluation.changed) {
      void overlayBridge.setIgnoreCursorEvents(focusEvaluation.ignoreCursor);
    }

    if (snapshot.focusMode) {
      stopFrameLoop();
      clearScene();
    } else {
      scheduleFrameLoop();
    }
  });

  await overlayBridge.syncBounds();
  await syncHitbox();

  if (appState.isFocusMode()) {
    const focusEvaluation = clickThrough.setFocusModePaused(true);
    if (focusEvaluation.changed) {
      await overlayBridge.setIgnoreCursorEvents(true);
    }
    clearScene();
  } else {
    updateLoop.step(0);
    scheduleFrameLoop();
  }

  window.addEventListener("resize", () => {
    viewport = resizeCanvas(canvas);
    hitbox = computeCenterHitbox(viewport.width, viewport.height);
    void syncHitbox();
    if (!appState.isFocusMode()) {
      updateLoop.step(0);
    } else {
      clearScene();
    }
  });

  await overlayBridge.onBoundsChanged(() => {
    viewport = resizeCanvas(canvas);
    hitbox = computeCenterHitbox(viewport.width, viewport.height);
    void syncHitbox();
    if (!appState.isFocusMode()) {
      updateLoop.step(0);
    } else {
      clearScene();
    }
  });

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

  return { profile, clickThrough, appState, updateLoop };
}

void bootstrap();

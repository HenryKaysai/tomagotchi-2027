import { invoke } from "@tauri-apps/api/core";
import {
  type BubbleParticle,
  createNeedyBubbleState,
  type MischiefEvent,
  MischiefScheduler,
  MouseShakeDetector,
  type NeedyBubbleState,
  spawnBubbles,
  stepBubbles,
  stepNeedyBubble,
} from "./core/mischief/index.ts";
import { DEFAULT_PET_SIZE, type MotionPoint, PetMotionEngine } from "./core/motion/index.ts";
import {
  ClickThroughController,
  createOverlayBridge,
  type HitboxRect,
  isPointInAnyHitbox,
  isTauriRuntime,
} from "./core/overlay/index.ts";
import { AppStateController, createTrayBridge, UpdateLoopCoordinator } from "./core/state/index.ts";
import {
  type ChaosLevel,
  LocalStorageProfileTransport,
  type PetProfile,
  ProfileRepository,
  TauriProfileTransport,
} from "./core/storage/index.ts";
import {
  type AxolotlExpression,
  ChaosQuickMenu,
  PetCanvasLoop,
  renderAxolotl,
  renderBubbles,
  renderNeedySpeechBubble,
  resizeHiDpiCanvas,
} from "./render/index.ts";

const HITBOX_PADDING = 10;
const HITBOX_IPC_THRESHOLD_PX = 2;

interface OverlayApp {
  profile: PetProfile;
  clickThrough: ClickThroughController;
  appState: AppStateController;
  motionEngine: PetMotionEngine;
  mischiefScheduler: MischiefScheduler;
  shakeDetector: MouseShakeDetector;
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
  const mischiefScheduler = new MischiefScheduler({
    chaosLevel: appState.getChaosLevel(),
  });
  const shakeDetector = new MouseShakeDetector();

  let elapsedSeconds = 0;
  let lastSyncedHitbox: HitboxRect | null = null;
  let latestCursor: MotionPoint | null = null;
  let bubbles: BubbleParticle[] = [];
  let needyBubble: NeedyBubbleState | null = null;
  let activeExpression: AxolotlExpression = "neutral";
  let expressionRemainingMs = 0;
  let persistedChaosLevel: ChaosLevel = profile.chaosLevel;

  const applyMischiefEvent = (event: MischiefEvent): void => {
    if (event.target && event.motionState) {
      motionEngine.setTarget(event.target, event.motionState, {
        speed: event.speedPxPerSec ?? undefined,
        durationSec: event.durationMs / 1000,
        edgeSide: event.edgeSide ?? undefined,
      });
    }

    if (event.emitBubblesCount > 0) {
      const currentPet = motionEngine.getState();
      const spawned = spawnBubbles({ x: currentPet.x, y: currentPet.y }, event.emitBubblesCount);
      bubbles = [...bubbles, ...spawned].slice(-48);
    }

    if (event.speechText) {
      needyBubble = createNeedyBubbleState(event.speechText, event.durationMs);
    }

    activeExpression = event.expression;
    expressionRemainingMs = event.durationMs;
  };

  const quickMenu = new ChaosQuickMenu({
    onSelectChaosLevel: (chaosLevel) => {
      mischiefScheduler.notifyUserInteraction();
      needyBubble = null;
      appState.setChaosLevel(chaosLevel);
    },
    onToggleFocusMode: () => {
      appState.toggleFocusMode();
      void trayBridge.setFocusMode(appState.isFocusMode());
    },
    onVisibilityChange: (open) => {
      const lockEval = clickThrough.setLockedInteractive(open);
      void overlayBridge.setInteractiveLock(open);
      if (lockEval.changed) {
        void overlayBridge.setIgnoreCursorEvents(lockEval.ignoreCursor);
      }
    },
  });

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
    onSchedulerTick: ({ deltaMs }) => {
      bubbles = stepBubbles(bubbles, deltaMs);
      needyBubble = stepNeedyBubble(needyBubble, deltaMs);

      if (expressionRemainingMs > 0) {
        expressionRemainingMs = Math.max(0, expressionRemainingMs - deltaMs);
        if (expressionRemainingMs === 0) {
          activeExpression = "neutral";
        }
      }

      const event = mischiefScheduler.step({
        deltaMs,
        cursor: latestCursor,
        petPosition: motionEngine.getState(),
        bounds: motionEngine.getUsableBounds(),
      });
      if (event) {
        applyMischiefEvent(event);
      }
    },
    onAnimationTick: ({ deltaMs, visibilityAlpha }) => {
      elapsedSeconds += deltaMs / 1000;
      const motionState = motionEngine.step(deltaMs);
      const hitbox = motionEngine.getHitbox();
      void syncHitbox(hitbox);

      clearScene();
      renderBubbles(ctx, bubbles, visibilityAlpha);
      renderAxolotl(ctx, motionState, {
        colorVariant: profile.colorVariant,
        visibilityAlpha,
        timeSeconds: elapsedSeconds,
        expression: activeExpression,
      });
      renderNeedySpeechBubble(ctx, motionState, needyBubble, viewport, visibilityAlpha);
    },
    onFocusModeIdle: () => {
      quickMenu.close();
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
    mischiefScheduler.setChaosLevel(snapshot.chaosLevel);
    quickMenu.updateActiveChaos(snapshot.chaosLevel);
    profile = { ...profile, chaosLevel: snapshot.chaosLevel };

    if (snapshot.chaosLevel !== persistedChaosLevel) {
      persistedChaosLevel = snapshot.chaosLevel;
      void trayBridge.setChaosLevel(snapshot.chaosLevel);
      void repository.save(profile);
    }

    const focusEvaluation = clickThrough.setFocusModePaused(snapshot.focusMode);
    if (focusEvaluation.changed) {
      void overlayBridge.setIgnoreCursorEvents(focusEvaluation.ignoreCursor);
    }

    if (snapshot.focusMode) {
      bubbles = [];
      needyBubble = null;
      activeExpression = "neutral";
      expressionRemainingMs = 0;
      shakeDetector.reset();
      quickMenu.close();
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

  const handleCursorSample = (point: MotionPoint, timestampMs: number): void => {
    latestCursor = { x: point.x, y: point.y };
    if (appState.isFocusMode()) {
      return;
    }

    const shake = shakeDetector.recordSample(latestCursor, timestampMs);
    if (shake.summoned) {
      needyBubble = null;
      const summonEvent = mischiefScheduler.triggerSummon(
        latestCursor,
        motionEngine.getUsableBounds(),
      );
      applyMischiefEvent(summonEvent);
    }
  };

  window.addEventListener("resize", handleViewportResize);

  await overlayBridge.onBoundsChanged(handleViewportResize);
  await overlayBridge.onCursorMoved((point) => {
    handleCursorSample(point, performance.now());
  });

  await trayBridge.onFocusModeChanged((focusMode) => {
    appState.setFocusMode(focusMode);
  });

  await trayBridge.onChaosLevelChanged((chaosLevel) => {
    if (isTauriRuntime()) {
      persistedChaosLevel = chaosLevel;
    }
    appState.setChaosLevel(chaosLevel);
  });

  window.addEventListener("pointermove", (event) => {
    const point = { x: event.clientX, y: event.clientY };
    const evaluation = clickThrough.evaluateCursor(point);
    if (evaluation.changed) {
      void overlayBridge.setIgnoreCursorEvents(evaluation.ignoreCursor);
    }
    handleCursorSample(point, performance.now());
  });

  canvas.addEventListener("contextmenu", (event) => {
    if (appState.isFocusMode()) {
      return;
    }
    const point = { x: event.clientX, y: event.clientY };
    if (!isPointInAnyHitbox(point, clickThrough.getHitboxes(), HITBOX_PADDING)) {
      return;
    }
    event.preventDefault();
    mischiefScheduler.notifyUserInteraction();
    needyBubble = null;
    quickMenu.open(event.clientX, event.clientY, appState.getChaosLevel());
  });

  return {
    profile,
    clickThrough,
    appState,
    motionEngine,
    mischiefScheduler,
    shakeDetector,
    updateLoop,
    canvasLoop,
  };
}

void bootstrap();

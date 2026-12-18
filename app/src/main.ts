import { invoke } from "@tauri-apps/api/core";
import {
  type InteractionParticle,
  PetInteractionController,
  type PetInteractionResult,
  stepInteractionParticles,
} from "./core/interaction/index.ts";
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
import {
  AppStateController,
  ChaosLevelSyncCoordinator,
  createTrayBridge,
  UpdateLoopCoordinator,
} from "./core/state/index.ts";
import {
  LocalStorageProfileTransport,
  type PetProfile,
  ProfileRepository,
  TauriProfileTransport,
} from "./core/storage/index.ts";
import { TreatManager } from "./core/treats/index.ts";
import {
  type AxolotlExpression,
  ChaosQuickMenu,
  PetCanvasLoop,
  renderAxolotl,
  renderBubbles,
  renderInteractionParticles,
  renderNeedySpeechBubble,
  renderTreats,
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
  interactionController: PetInteractionController;
  treatManager: TreatManager;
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
  const interactionController = new PetInteractionController({
    hitboxPadding: HITBOX_PADDING,
  });
  const treatManager = new TreatManager();

  let elapsedSeconds = 0;
  let lastSyncedHitbox: HitboxRect | null = null;
  let latestCursor: MotionPoint | null = null;
  let bubbles: BubbleParticle[] = [];
  let interactionParticles: InteractionParticle[] = [];
  let needyBubble: NeedyBubbleState | null = null;
  let activeExpression: AxolotlExpression = "neutral";
  let expressionRemainingMs = 0;
  const chaosSync = new ChaosLevelSyncCoordinator({
    initialProfile: profile,
    initialChaosLevel: appState.getChaosLevel(),
    tauriRuntime: isTauriRuntime(),
    repository,
    trayBridge,
  });
  profile = chaosSync.getProfile();
  let quickMenuOpen = false;
  let interactiveLocked = false;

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

  const syncHitbox = async (hitbox: HitboxRect, force = false): Promise<void> => {
    clickThrough.setHitboxes([hitbox]);
    if (force || hitboxMovedEnough(hitbox, lastSyncedHitbox)) {
      lastSyncedHitbox = { ...hitbox };
      await overlayBridge.updateHitboxes([hitbox]);
    }
  };

  const syncInteractiveLock = (): void => {
    const shouldLock = quickMenuOpen || interactionController.isDragging();
    if (shouldLock === interactiveLocked) {
      return;
    }
    interactiveLocked = shouldLock;
    const lockEval = clickThrough.setLockedInteractive(shouldLock);
    void overlayBridge.setInteractiveLock(shouldLock);
    if (lockEval.changed) {
      void overlayBridge.setIgnoreCursorEvents(lockEval.ignoreCursor);
    }
  };

  const applyInteractionResult = (result: PetInteractionResult): void => {
    if (result.spawnedParticles.length > 0) {
      interactionParticles = [...interactionParticles, ...result.spawnedParticles].slice(-40);
    }

    if (result.event === null) {
      return;
    }

    mischiefScheduler.notifyUserInteraction();
    needyBubble = null;

    if (result.event === "dragStart" || result.event === "dragMove") {
      syncInteractiveLock();
      if (result.position) {
        motionEngine.setPosition(result.position.x, result.position.y);
        void syncHitbox(motionEngine.getHitbox(), result.event === "dragStart");
      }
      return;
    }

    if (result.event === "dragEnd") {
      motionEngine.resumeSwimming(result.position ?? undefined);
      syncInteractiveLock();
      void syncHitbox(motionEngine.getHitbox(), true);
      return;
    }

    if (result.event === "poke" && result.state === "grumpy_cute") {
      activeExpression = "neutral";
      expressionRemainingMs = 0;
    }
  };

  const spawnTreatFromUserAction = (): void => {
    if (appState.isFocusMode()) {
      return;
    }
    mischiefScheduler.notifyUserInteraction();
    needyBubble = null;
    activeExpression = "neutral";
    expressionRemainingMs = 0;

    const spawned = treatManager.spawnTreat(motionEngine.getUsableBounds());
    const target = spawned ? treatManager.selectClosestTreat(motionEngine.getState()) : null;
    if (
      target &&
      !interactionController.isDragging() &&
      treatManager.getState() === "chasing_treat"
    ) {
      motionEngine.setTarget({ x: target.x, y: target.y }, "swimming", {
        speed: treatManager.getChaseSpeedPxPerSec(),
        durationSec: 1.5,
      });
    }
  };

  const quickMenu = new ChaosQuickMenu({
    onFeedTreat: () => {
      spawnTreatFromUserAction();
    },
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
      quickMenuOpen = open;
      syncInteractiveLock();
    },
  });

  const clearScene = (): void => {
    ctx.clearRect(0, 0, viewport.width, viewport.height);
  };

  const updateLoop = new UpdateLoopCoordinator(appState, {
    onSchedulerTick: ({ deltaMs }) => {
      interactionController.step(deltaMs);
      interactionParticles = stepInteractionParticles(interactionParticles, deltaMs);
      bubbles = stepBubbles(bubbles, deltaMs);
      needyBubble = stepNeedyBubble(needyBubble, deltaMs);

      if (expressionRemainingMs > 0) {
        expressionRemainingMs = Math.max(0, expressionRemainingMs - deltaMs);
        if (expressionRemainingMs === 0) {
          activeExpression = "neutral";
        }
      }

      const isDragging = interactionController.isDragging();
      const treatResult = treatManager.step({
        deltaMs,
        petPosition: motionEngine.getState(),
        bounds: motionEngine.getUsableBounds(),
        paused: isDragging,
      });
      if (treatResult.spawnedParticles.length > 0) {
        interactionParticles = [...interactionParticles, ...treatResult.spawnedParticles].slice(
          -40,
        );
      }

      if (!isDragging) {
        if (treatResult.consumedTreat) {
          motionEngine.setTarget(null, "floating", {
            durationSec: treatManager.getEatingDurationMs() / 1000,
          });
        } else if (treatResult.state === "chasing_treat" && treatResult.chaseTarget) {
          motionEngine.setTarget(treatResult.chaseTarget, "swimming", {
            speed: treatResult.chaseSpeedPxPerSec ?? undefined,
            durationSec: 1.5,
          });
        }
      }

      const treatsActive = treatManager.isActive();
      const event = mischiefScheduler.step({
        deltaMs,
        cursor: latestCursor,
        petPosition: motionEngine.getState(),
        bounds: motionEngine.getUsableBounds(),
        paused: isDragging || treatsActive,
      });
      if (event && !isDragging && !treatsActive) {
        applyMischiefEvent(event);
      }
    },
    onAnimationTick: ({ deltaMs, visibilityAlpha }) => {
      elapsedSeconds += deltaMs / 1000;
      const isDragging = interactionController.isDragging();
      const motionState = isDragging ? motionEngine.getState() : motionEngine.step(deltaMs);
      const hitbox = motionEngine.getHitbox();
      void syncHitbox(hitbox);

      const treatState = treatManager.getState();
      const treatExpression: AxolotlExpression | null =
        treatState === "eating" ? "happy" : treatState === "chasing_treat" ? "curious" : null;
      const isEating = !interactionController.isActive() && treatState === "eating";

      const effectiveExpression = interactionController.isActive()
        ? interactionController.getExpression()
        : (treatExpression ?? activeExpression);

      clearScene();
      renderBubbles(ctx, bubbles, visibilityAlpha);
      renderTreats(ctx, treatManager.getTreats(), visibilityAlpha, elapsedSeconds);
      renderAxolotl(ctx, motionState, {
        colorVariant: profile.colorVariant,
        visibilityAlpha,
        timeSeconds: elapsedSeconds,
        expression: effectiveExpression,
        isDragging,
        isEating,
        grumpyIntensity: interactionController.getGrumpyIntensity(),
      });
      renderInteractionParticles(ctx, interactionParticles, visibilityAlpha);
      renderNeedySpeechBubble(ctx, motionState, needyBubble, viewport, visibilityAlpha);
    },
    onFocusModeIdle: () => {
      interactionController.reset();
      treatManager.clear();
      interactionParticles = [];
      quickMenu.close();
      syncInteractiveLock();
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
    profile = chaosSync.syncFromAppState(snapshot.chaosLevel).profile;

    const focusEvaluation = clickThrough.setFocusModePaused(snapshot.focusMode);
    if (focusEvaluation.changed) {
      void overlayBridge.setIgnoreCursorEvents(focusEvaluation.ignoreCursor);
    }

    if (snapshot.focusMode) {
      bubbles = [];
      interactionParticles = [];
      needyBubble = null;
      activeExpression = "neutral";
      expressionRemainingMs = 0;
      interactionController.reset();
      treatManager.clear();
      shakeDetector.reset();
      quickMenu.close();
      syncInteractiveLock();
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
    if (shake.summoned && !treatManager.isActive()) {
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
    chaosSync.markExternalChaosLevel(chaosLevel);
    appState.setChaosLevel(chaosLevel);
  });

  await trayBridge.onFeedTreatRequested(() => {
    spawnTreatFromUserAction();
  });

  canvas.addEventListener("pointerdown", (event) => {
    if (appState.isFocusMode() || quickMenuOpen || event.button !== 0) {
      return;
    }

    const point = { x: event.clientX, y: event.clientY };
    const hitbox = motionEngine.getHitbox();
    if (!isPointInAnyHitbox(point, [hitbox], HITBOX_PADDING)) {
      return;
    }

    if (typeof canvas.setPointerCapture === "function") {
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if synthetic/untracked pointer cannot be captured.
      }
    }

    const result = interactionController.pointerDown({
      point,
      timestampMs: performance.now(),
      hitbox,
      bounds: motionEngine.getUsableBounds(),
      button: event.button,
    });
    applyInteractionResult(result);
  });

  window.addEventListener("pointermove", (event) => {
    const point = { x: event.clientX, y: event.clientY };
    const now = performance.now();
    const evaluation = clickThrough.evaluateCursor(point);
    if (evaluation.changed) {
      void overlayBridge.setIgnoreCursorEvents(evaluation.ignoreCursor);
    }
    handleCursorSample(point, now);

    if (appState.isFocusMode()) {
      return;
    }
    if (interactionController.isDragging() || (!quickMenuOpen && event.target === canvas)) {
      const result = interactionController.pointerMove({
        point,
        timestampMs: now,
        hitbox: motionEngine.getHitbox(),
        bounds: motionEngine.getUsableBounds(),
      });
      applyInteractionResult(result);
    }
  });

  window.addEventListener("pointerup", (event) => {
    if (appState.isFocusMode()) {
      return;
    }
    const result = interactionController.pointerUp({
      point: { x: event.clientX, y: event.clientY },
      timestampMs: performance.now(),
      hitbox: motionEngine.getHitbox(),
      bounds: motionEngine.getUsableBounds(),
      button: event.button,
    });
    applyInteractionResult(result);

    if (
      typeof canvas.hasPointerCapture === "function" &&
      typeof canvas.releasePointerCapture === "function"
    ) {
      try {
        if (canvas.hasPointerCapture(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore pointer capture release failures.
      }
    }
  });

  window.addEventListener("pointercancel", () => {
    const wasDragging = interactionController.isDragging();
    interactionController.pointerCancel();
    if (wasDragging) {
      motionEngine.resumeSwimming();
      syncInteractiveLock();
      void syncHitbox(motionEngine.getHitbox(), true);
    }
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
    interactionController,
    treatManager,
    updateLoop,
    canvasLoop,
  };
}

void bootstrap();

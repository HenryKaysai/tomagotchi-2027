import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  type InteractionParticle,
  PetInteractionController,
  type PetInteractionResult,
  stepInteractionParticles,
} from "./core/interaction/index.ts";
import {
  BubbleSystem,
  createNeedyBubbleState,
  type MischiefEvent,
  MischiefScheduler,
  MouseShakeDetector,
  type NeedyBubbleState,
  stepNeedyBubble,
} from "./core/mischief/index.ts";
import {
  type ActiveWindowRect,
  DEFAULT_PET_SIZE,
  type MotionPoint,
  PetMotionEngine,
  WindowPerchPlanner,
} from "./core/motion/index.ts";
import {
  ClickThroughController,
  createOverlayBridge,
  type HitboxRect,
  isPointInAnyHitbox,
  isTauriRuntime,
} from "./core/overlay/index.ts";
import {
  SpeciesCatalog,
  type SpeciesSwitchResult,
  TentacleChainSimulation,
} from "./core/species/index.ts";
import {
  AppStateController,
  ChaosLevelSyncCoordinator,
  createTrayBridge,
  UpdateLoopCoordinator,
} from "./core/state/index.ts";
import {
  LocalStorageProfileTransport,
  type PetProfile,
  type PetSpecies,
  ProfileRepository,
  TauriProfileTransport,
} from "./core/storage/index.ts";
import { TreatManager } from "./core/treats/index.ts";
import {
  ChaosQuickMenu,
  PetCanvasLoop,
  type PetRenderExpression,
  renderBubbleSplashParticles,
  renderBubbles,
  renderInteractionParticles,
  renderNeedySpeechBubble,
  renderPet,
  renderTreats,
  resizeHiDpiCanvas,
} from "./render/index.ts";

const HITBOX_PADDING = 10;
const HITBOX_IPC_THRESHOLD_PX = 2;
const ACTIVE_WINDOW_POLL_INTERVAL_MS = 180;

interface OverlayApp {
  profile: PetProfile;
  clickThrough: ClickThroughController;
  appState: AppStateController;
  speciesCatalog: SpeciesCatalog;
  motionEngine: PetMotionEngine;
  windowPerchPlanner: WindowPerchPlanner;
  mischiefScheduler: MischiefScheduler;
  shakeDetector: MouseShakeDetector;
  interactionController: PetInteractionController;
  treatManager: TreatManager;
  bubbleSystem: BubbleSystem;
  updateLoop: UpdateLoopCoordinator;
  canvasLoop: PetCanvasLoop;
  setSpecies: (species: PetSpecies, colorVariant?: string) => SpeciesSwitchResult;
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

function hitboxesChangedEnough(
  next: readonly HitboxRect[],
  prev: readonly HitboxRect[] | null,
): boolean {
  if (!prev || next.length !== prev.length) {
    return true;
  }
  for (let i = 0; i < next.length; i++) {
    const nextBox = next[i];
    const prevBox = prev[i];
    if (!nextBox || !prevBox || hitboxMovedEnough(nextBox, prevBox)) {
      return true;
    }
  }
  return false;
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
  const speciesCatalog = new SpeciesCatalog({
    initialSpecies: profile.species,
    initialColorVariant: profile.colorVariant,
    initialPosition: motionEngine.getState(),
  });
  const tentacleChain = new TentacleChainSimulation();
  tentacleChain.reset(motionEngine.getState());
  profile = {
    ...profile,
    species: speciesCatalog.getActiveSpecies(),
    colorVariant: speciesCatalog.getActiveColorVariant(),
  };
  const windowPerchPlanner = new WindowPerchPlanner({
    petSize: DEFAULT_PET_SIZE,
  });
  const mischiefScheduler = new MischiefScheduler({
    chaosLevel: appState.getChaosLevel(),
    enableWindowPerch: true,
  });
  const shakeDetector = new MouseShakeDetector();
  const interactionController = new PetInteractionController({
    hitboxPadding: HITBOX_PADDING,
  });
  const treatManager = new TreatManager();

  let elapsedSeconds = 0;
  let lastSyncedHitboxes: HitboxRect[] | null = null;
  let latestCursor: MotionPoint | null = null;
  let latestActiveWindow: ActiveWindowRect | null = null;
  let activeWindowPollAccumMs = 0;
  let perchQueryPending = false;
  let perchRequestSeq = 0;
  const bubbleSystem = new BubbleSystem();
  let interactionParticles: InteractionParticle[] = [];
  let needyBubble: NeedyBubbleState | null = null;
  let activeExpression: PetRenderExpression = "neutral";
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

  const cancelWindowPerch = (): void => {
    perchRequestSeq += 1;
    activeWindowPollAccumMs = 0;
    windowPerchPlanner.cancel();
  };

  const applyMischiefEvent = (event: MischiefEvent): void => {
    if (event.kind === "window_perch") {
      const seq = ++perchRequestSeq;
      activeWindowPollAccumMs = 0;
      void overlayBridge
        .getActiveWindowRect()
        .catch(() => null)
        .then((activeRect) => {
          if (
            seq !== perchRequestSeq ||
            appState.isFocusMode() ||
            interactionController.isDragging() ||
            treatManager.isActive()
          ) {
            return;
          }
          latestActiveWindow = activeRect;
          const plan = windowPerchPlanner.beginPerch(activeRect, motionEngine.getUsableBounds(), {
            petPosition: motionEngine.getState(),
            durationMs: event.durationMs,
          });
          motionEngine.setTarget(plan.target, "edge_peek", {
            speed: event.speedPxPerSec ?? 96,
            durationSec: event.durationMs / 1000,
            edgeSide: plan.edgeSide,
          });
        });
    } else if (event.target && event.motionState) {
      cancelWindowPerch();
      motionEngine.setTarget(event.target, event.motionState, {
        speed: event.speedPxPerSec ?? undefined,
        durationSec: event.durationMs / 1000,
        edgeSide: event.edgeSide ?? undefined,
      });
    }

    if (event.emitBubblesCount > 0) {
      const currentPet = motionEngine.getState();
      bubbleSystem.spawn({ x: currentPet.x, y: currentPet.y }, event.emitBubblesCount);
      void syncHitboxes(motionEngine.getHitbox(), true);
    }

    if (event.speechText) {
      const displayName = profile.name.trim();
      const speechText =
        displayName.length > 0 ? `${displayName}: ${event.speechText}` : event.speechText;
      needyBubble = createNeedyBubbleState(speechText, event.durationMs);
    }

    if (event.kind === "edge_peek" || event.kind === "window_perch") {
      speciesCatalog.triggerExclusiveBehavior("edge_cling");
    }

    activeExpression = event.expression;
    expressionRemainingMs = event.durationMs;
  };

  const syncHitboxes = async (hitbox: HitboxRect, force = false): Promise<void> => {
    clickThrough.setHitboxes([hitbox]);
    clickThrough.setCircleHitboxes(bubbleSystem.getCircleHitboxes());
    const nextHitboxes = clickThrough.getInteractiveHitboxRects();
    if (force || hitboxesChangedEnough(nextHitboxes, lastSyncedHitboxes)) {
      lastSyncedHitboxes = nextHitboxes.map((box) => ({ ...box }));
      await overlayBridge.updateHitboxes(nextHitboxes);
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
      cancelWindowPerch();
      syncInteractiveLock();
      if (result.position) {
        motionEngine.setPosition(result.position.x, result.position.y);
        void syncHitboxes(motionEngine.getHitbox(), result.event === "dragStart");
      }
      return;
    }

    if (result.event === "dragEnd") {
      motionEngine.resumeSwimming(result.position ?? undefined);
      syncInteractiveLock();
      void syncHitboxes(motionEngine.getHitbox(), true);
      return;
    }

    if (result.event === "pet") {
      speciesCatalog.triggerExclusiveBehavior("pet");
      return;
    }

    if (result.event === "poke" && result.state === "grumpy_cute") {
      cancelWindowPerch();
      speciesCatalog.triggerExclusiveBehavior("poke");
      activeExpression = "neutral";
      expressionRemainingMs = 0;
    }
  };

  const spawnTreatFromUserAction = (): void => {
    if (appState.isFocusMode()) {
      return;
    }
    cancelWindowPerch();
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

  const openSettingsPanel = async (): Promise<void> => {
    if (isTauriRuntime()) {
      await invoke("open_settings_window");
      return;
    }
    window.open("/settings.html", "tomagotchi-settings", "width=460,height=660");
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
    onOpenSettings: () => {
      void openSettingsPanel();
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
      bubbleSystem.step(deltaMs);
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
      if (!isDragging && !treatsActive && windowPerchPlanner.isActive()) {
        activeWindowPollAccumMs += deltaMs;
        if (activeWindowPollAccumMs >= ACTIVE_WINDOW_POLL_INTERVAL_MS && !perchQueryPending) {
          activeWindowPollAccumMs = 0;
          perchQueryPending = true;
          const seq = perchRequestSeq;
          void overlayBridge
            .getActiveWindowRect()
            .catch(() => null)
            .then((rect) => {
              if (seq === perchRequestSeq) {
                latestActiveWindow = rect;
              }
            })
            .finally(() => {
              perchQueryPending = false;
            });
        }

        const perchOutcome = windowPerchPlanner.step({
          deltaMs,
          activeWindow: latestActiveWindow,
          bounds: motionEngine.getUsableBounds(),
          petPosition: motionEngine.getState(),
        });
        if (perchOutcome.released && perchOutcome.releaseReason !== "duration_elapsed") {
          motionEngine.resumeSwimming();
        }
      }

      const perchActive = windowPerchPlanner.isActive();
      const motionSnapshot = motionEngine.getState();
      speciesCatalog.step(deltaMs, {
        allowAutonomous: !isDragging && !treatsActive && !perchActive,
        motionState: motionSnapshot.state,
        position: motionSnapshot,
      });
      if (speciesCatalog.getActiveSpecies() === "jellyfish") {
        const exclusiveParams = speciesCatalog.getExclusiveRenderParams();
        tentacleChain.step({
          anchor: motionSnapshot,
          tilt: motionSnapshot.tilt,
          pulsePhase: motionSnapshot.phase,
          shockIntensity: exclusiveParams.shockIntensity,
          deltaMs,
        });
      }

      const event = mischiefScheduler.step({
        deltaMs,
        cursor: latestCursor,
        petPosition: motionSnapshot,
        bounds: motionEngine.getUsableBounds(),
        paused: isDragging || treatsActive || perchActive,
      });
      if (event && !isDragging && !treatsActive && !perchActive) {
        applyMischiefEvent(event);
      }
    },
    onAnimationTick: ({ deltaMs, visibilityAlpha }) => {
      elapsedSeconds += deltaMs / 1000;
      const isDragging = interactionController.isDragging();
      const motionState = isDragging ? motionEngine.getState() : motionEngine.step(deltaMs);
      const hitbox = motionEngine.getHitbox();
      void syncHitboxes(hitbox);

      const treatState = treatManager.getState();
      const treatExpression: PetRenderExpression | null =
        treatState === "eating" ? "happy" : treatState === "chasing_treat" ? "curious" : null;
      const isEating = !interactionController.isActive() && treatState === "eating";
      const perchState = windowPerchPlanner.getState();
      const isPerching =
        !isDragging &&
        treatState === "idle" &&
        perchState.mode !== "inactive" &&
        (perchState.arrived || motionState.state === "edge_peek");

      const effectiveExpression = interactionController.isActive()
        ? interactionController.getExpression()
        : (treatExpression ?? activeExpression);

      const activeSpecies = speciesCatalog.getActiveSpecies();
      const exclusiveParams = speciesCatalog.getExclusiveRenderParams();

      clearScene();
      renderTreats(ctx, treatManager.getTreats(), visibilityAlpha, elapsedSeconds);
      renderPet(ctx, activeSpecies, motionState, {
        colorVariant: speciesCatalog.getActiveColorVariant(),
        visibilityAlpha,
        timeSeconds: elapsedSeconds,
        expression: effectiveExpression,
        isDragging,
        isEating,
        isPerching,
        grumpyIntensity: interactionController.getGrumpyIntensity(),
        yawnIntensity: exclusiveParams.yawnIntensity,
        edgeClingIntensity: exclusiveParams.edgeClingIntensity,
        spinAngleRad: exclusiveParams.spinAngleRad,
        glideIntensity: exclusiveParams.glideIntensity,
        bioluminescenceIntensity: exclusiveParams.bioluminescenceIntensity,
        shockIntensity: exclusiveParams.shockIntensity,
        tentacles: activeSpecies === "jellyfish" ? tentacleChain.getStrands() : undefined,
      });
      renderBubbles(ctx, bubbleSystem.getBubbles(), visibilityAlpha);
      renderBubbleSplashParticles(ctx, bubbleSystem.getSplashParticles(), visibilityAlpha);
      renderInteractionParticles(ctx, interactionParticles, visibilityAlpha);
      renderNeedySpeechBubble(ctx, motionState, needyBubble, viewport, visibilityAlpha);
    },
    onFocusModeIdle: () => {
      cancelWindowPerch();
      latestActiveWindow = null;
      speciesCatalog.resetBehavior();
      tentacleChain.reset(motionEngine.getState());
      interactionController.reset();
      treatManager.clear();
      bubbleSystem.clear();
      interactionParticles = [];
      quickMenu.close();
      syncInteractiveLock();
      void syncHitboxes(motionEngine.getHitbox(), true);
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
      cancelWindowPerch();
      latestActiveWindow = null;
      speciesCatalog.resetBehavior();
      tentacleChain.reset(motionEngine.getState());
      bubbleSystem.clear();
      lastSyncedHitboxes = null;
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
      void syncHitboxes(motionEngine.getHitbox(), true);
      canvasLoop.start();
    }
  });

  await overlayBridge.syncBounds();
  await syncHitboxes(motionEngine.getHitbox(), true);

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
    void syncHitboxes(motionEngine.getHitbox(), true);
    canvasLoop.renderSingleFrame(0);
  };

  const handleCursorSample = (point: MotionPoint, timestampMs: number): void => {
    latestCursor = { x: point.x, y: point.y };
    if (appState.isFocusMode()) {
      return;
    }

    const shake = shakeDetector.recordSample(latestCursor, timestampMs);
    if (shake.summoned && !treatManager.isActive()) {
      cancelWindowPerch();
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

    const popResult = bubbleSystem.popAtPoint(point);
    if (popResult.popped && popResult.bubble) {
      cancelWindowPerch();
      mischiefScheduler.notifyUserInteraction();
      needyBubble = null;
      if (!interactionController.isDragging() && !treatManager.isActive()) {
        const currentPet = motionEngine.getState();
        const distanceToBubble = Math.hypot(
          popResult.bubble.x - currentPet.x,
          popResult.bubble.y - currentPet.y,
        );
        activeExpression = distanceToBubble > 90 ? "curious" : "happy";
        expressionRemainingMs = 900;
        motionEngine.setTarget({ x: popResult.bubble.x, y: popResult.bubble.y }, "swimming", {
          speed: 95,
          durationSec: 0.7,
        });
      }

      void syncHitboxes(hitbox, true);
      const evaluation = clickThrough.evaluateCursor(point);
      if (evaluation.changed) {
        void overlayBridge.setIgnoreCursorEvents(evaluation.ignoreCursor);
      }
      return;
    }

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
      void syncHitboxes(motionEngine.getHitbox(), true);
    }
  });

  canvas.addEventListener("contextmenu", (event) => {
    if (appState.isFocusMode()) {
      return;
    }
    const point = { x: event.clientX, y: event.clientY };
    if (!isPointInAnyHitbox(point, [motionEngine.getHitbox()], HITBOX_PADDING)) {
      return;
    }
    event.preventDefault();
    cancelWindowPerch();
    mischiefScheduler.notifyUserInteraction();
    needyBubble = null;
    quickMenu.open(event.clientX, event.clientY, appState.getChaosLevel());
  });

  const setSpecies = (species: PetSpecies, colorVariant?: string): SpeciesSwitchResult => {
    const result = speciesCatalog.switchSpecies(species, colorVariant, {
      position: motionEngine.getState(),
    });
    if (result.species === "jellyfish") {
      tentacleChain.reset(motionEngine.getState());
    }
    profile = {
      ...profile,
      species: result.species,
      colorVariant: result.colorVariant,
    };
    if (!appState.isFocusMode()) {
      canvasLoop.renderSingleFrame(0);
    }
    return result;
  };

  const applyExternalProfile = (nextProfile: PetProfile): void => {
    const prevSpecies = speciesCatalog.getActiveSpecies();
    const prevColor = speciesCatalog.getActiveColorVariant();

    if (nextProfile.species !== prevSpecies) {
      setSpecies(nextProfile.species, nextProfile.colorVariant);
    } else if (nextProfile.colorVariant !== prevColor) {
      speciesCatalog.setColorVariant(nextProfile.colorVariant);
      if (!appState.isFocusMode()) {
        canvasLoop.renderSingleFrame(0);
      }
    }

    const displayChanged = nextProfile.displayTarget !== profile.displayTarget;

    profile = {
      ...nextProfile,
      species: speciesCatalog.getActiveSpecies(),
      colorVariant: speciesCatalog.getActiveColorVariant(),
    };
    chaosSync.markExternalProfile(profile);
    appState.setChaosLevel(profile.chaosLevel);

    if (displayChanged) {
      void overlayBridge.syncBounds().then(() => {
        handleViewportResize();
      });
    }
  };

  if (isTauriRuntime()) {
    await listen<PetProfile>("profile://updated", (event) => {
      applyExternalProfile(event.payload);
    });
  } else if (typeof BroadcastChannel !== "undefined") {
    const profileChannel = new BroadcastChannel("tomagotchi-2027.profile");
    profileChannel.addEventListener("message", (event: MessageEvent<unknown>) => {
      if (
        typeof event.data === "object" &&
        event.data !== null &&
        "type" in event.data &&
        event.data.type === "profile-updated" &&
        "profile" in event.data
      ) {
        applyExternalProfile(event.data.profile as PetProfile);
      }
    });
  }

  return {
    profile,
    clickThrough,
    appState,
    speciesCatalog,
    motionEngine,
    windowPerchPlanner,
    mischiefScheduler,
    shakeDetector,
    interactionController,
    treatManager,
    bubbleSystem,
    updateLoop,
    canvasLoop,
    setSpecies,
  };
}

void bootstrap();

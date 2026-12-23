import { describe, expect, it } from "vitest";
import { computeUsableBounds, PetMotionEngine } from "../../motion/index.ts";
import { AppStateController, UpdateLoopCoordinator } from "../../state/index.ts";
import {
  createDefaultPetProfile,
  MemoryProfileTransport,
  ProfileRepository,
} from "../../storage/index.ts";
import {
  CHAOS_PROFILES,
  createNeedyBubbleState,
  MischiefScheduler,
  MouseShakeDetector,
  NEEDY_PHRASES,
  SUMMON_SWIM_SPEED_PX_PER_SEC,
  spawnBubbles,
  stepBubbles,
  stepNeedyBubble,
} from "../index.ts";

function createDeterministicRng(seed = 0x9e3779b9): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

const DEFAULT_USABLE = computeUsableBounds({ width: 1280, height: 720 });

describe("MischiefScheduler chaos profiles and behaviors", () => {
  it("orders intervals and cursor proximity proportionally across calm, normal, and mischievous", () => {
    expect(CHAOS_PROFILES.mischievous.intervalMinMs).toBeLessThan(
      CHAOS_PROFILES.normal.intervalMinMs,
    );
    expect(CHAOS_PROFILES.normal.intervalMinMs).toBeLessThan(CHAOS_PROFILES.calm.intervalMinMs);
    expect(CHAOS_PROFILES.mischievous.intervalMaxMs).toBeLessThan(
      CHAOS_PROFILES.normal.intervalMaxMs,
    );
    expect(CHAOS_PROFILES.normal.intervalMaxMs).toBeLessThan(CHAOS_PROFILES.calm.intervalMaxMs);

    expect(CHAOS_PROFILES.mischievous.cursorDistancePx).toBeLessThan(
      CHAOS_PROFILES.normal.cursorDistancePx,
    );
    expect(CHAOS_PROFILES.normal.cursorDistancePx).toBeLessThan(
      CHAOS_PROFILES.calm.cursorDistancePx,
    );
    expect(CHAOS_PROFILES.calm.edgePreference).toBeGreaterThan(
      CHAOS_PROFILES.normal.edgePreference,
    );
    expect(CHAOS_PROFILES.normal.edgePreference).toBeGreaterThan(
      CHAOS_PROFILES.mischievous.edgePreference,
    );
  });

  it("prefers screen edges in calm mode and frequently approaches cursor in mischievous mode", () => {
    const calmScheduler = new MischiefScheduler({
      chaosLevel: "calm",
      rng: createDeterministicRng(11),
      needyInactivityThresholdMs: 1_000_000,
    });
    const mischievousScheduler = new MischiefScheduler({
      chaosLevel: "mischievous",
      rng: createDeterministicRng(11),
      needyInactivityThresholdMs: 1_000_000,
    });

    const cursor = { x: 640, y: 360 };
    const petPosition = { x: 300, y: 240 };

    let calmEdgePeeks = 0;
    let calmEvents = 0;
    for (let i = 0; i < 400; i++) {
      const ev = calmScheduler.step({
        deltaMs: 1000,
        cursor,
        petPosition,
        bounds: DEFAULT_USABLE,
      });
      if (ev) {
        calmEvents += 1;
        if (ev.kind === "edge_peek") {
          calmEdgePeeks += 1;
        }
      }
    }

    let mischievousCursorEvents = 0;
    let mischievousEvents = 0;
    let sawBubbles = false;
    for (let i = 0; i < 400; i++) {
      const ev = mischievousScheduler.step({
        deltaMs: 1000,
        cursor,
        petPosition,
        bounds: DEFAULT_USABLE,
      });
      if (ev) {
        mischievousEvents += 1;
        if (ev.kind === "chase_cursor" || ev.kind === "cross_front_bubbles") {
          mischievousCursorEvents += 1;
        }
        if (ev.kind === "cross_front_bubbles" && ev.emitBubblesCount > 0) {
          sawBubbles = true;
        }
        if (ev.target) {
          expect(ev.target.x).toBeGreaterThanOrEqual(DEFAULT_USABLE.minX);
          expect(ev.target.x).toBeLessThanOrEqual(DEFAULT_USABLE.maxX);
          expect(ev.target.y).toBeGreaterThanOrEqual(DEFAULT_USABLE.minY);
          expect(ev.target.y).toBeLessThanOrEqual(DEFAULT_USABLE.maxY);
        }
      }
    }

    expect(calmEvents).toBeGreaterThan(10);
    expect(calmEdgePeeks / calmEvents).toBeGreaterThan(0.65);

    expect(mischievousEvents).toBeGreaterThan(calmEvents * 2);
    expect(mischievousCursorEvents / mischievousEvents).toBeGreaterThan(0.65);
    expect(sawBubbles).toBe(true);
  });

  it("updates scheduler timing immediately when ChaosLevel changes and persists via ProfileRepository", async () => {
    const transport = new MemoryProfileTransport(createDefaultPetProfile());
    const repository = new ProfileRepository(transport);
    const loaded = await repository.load();

    const appState = new AppStateController({ chaosLevel: loaded.profile.chaosLevel });
    appState.setChaosLevel("calm");

    const scheduler = new MischiefScheduler({
      chaosLevel: appState.getChaosLevel(),
      rng: createDeterministicRng(77),
    });

    expect(scheduler.getChaosLevel()).toBe("calm");
    expect(scheduler.getNextMischiefInMs()).toBeGreaterThanOrEqual(
      CHAOS_PROFILES.calm.intervalMinMs,
    );

    let savedProfile = loaded.profile;
    appState.subscribe((snapshot) => {
      scheduler.setChaosLevel(snapshot.chaosLevel);
      savedProfile = { ...savedProfile, chaosLevel: snapshot.chaosLevel };
    });

    appState.setChaosLevel("mischievous");
    await repository.save(savedProfile);

    expect(scheduler.getChaosLevel()).toBe("mischievous");
    expect(scheduler.getNextMischiefInMs()).toBeGreaterThanOrEqual(
      CHAOS_PROFILES.mischievous.intervalMinMs,
    );
    expect(scheduler.getNextMischiefInMs()).toBeLessThanOrEqual(
      CHAOS_PROFILES.mischievous.intervalMaxMs,
    );

    const reloaded = await repository.load();
    expect(reloaded.profile.chaosLevel).toBe("mischievous");
  });

  it("goes through every needy phrase in a shuffled order before repeating, never twice in a row", () => {
    const scheduler = new MischiefScheduler({
      chaosLevel: "normal",
      rng: createDeterministicRng(7),
      needyInactivityThresholdMs: 10_000,
    });
    const shown: string[] = [];
    for (let i = 0; i < 2000 && shown.length < NEEDY_PHRASES.length * 2; i++) {
      const event = scheduler.step({
        deltaMs: 30_000,
        cursor: null,
        petPosition: { x: 200, y: 200 },
        bounds: DEFAULT_USABLE,
      });
      if (event?.kind === "needy_bubble" && event.speechText) {
        shown.push(event.speechText);
      }
    }
    expect(shown).toHaveLength(NEEDY_PHRASES.length * 2);
    const firstDeck = shown.slice(0, NEEDY_PHRASES.length);
    expect(new Set(firstDeck).size).toBe(NEEDY_PHRASES.length);
    // Shuffled, not the list order
    expect(firstDeck).not.toEqual([...NEEDY_PHRASES]);
    for (let i = 1; i < shown.length; i++) {
      expect(shown[i]).not.toBe(shown[i - 1]);
    }
  });

  it("keeps needy phrases short so the balloon stays small", () => {
    expect(NEEDY_PHRASES.length).toBeGreaterThanOrEqual(50);
    expect(new Set(NEEDY_PHRASES).size).toBe(NEEDY_PHRASES.length);
    for (const phrase of NEEDY_PHRASES) {
      expect(phrase.length).toBeLessThanOrEqual(26);
    }
  });

  it("emits cute needy speech bubble after inactivity without punishment and pauses in Focus Mode", () => {
    const scheduler = new MischiefScheduler({
      chaosLevel: "normal",
      rng: createDeterministicRng(99),
      needyInactivityThresholdMs: 10_000,
    });

    // While paused (Focus Mode), neither timers nor inactivity advance
    const pausedEvent = scheduler.step({
      deltaMs: 20_000,
      cursor: { x: 500, y: 300 },
      petPosition: { x: 200, y: 200 },
      bounds: DEFAULT_USABLE,
      paused: true,
    });
    expect(pausedEvent).toBeNull();
    expect(scheduler.getInactivityMs()).toBe(0);

    // After prolonged inactivity (even simulating days), emits only cute needy_bubble
    const needyEvent = scheduler.step({
      deltaMs: 86_400_000,
      cursor: null,
      petPosition: { x: 200, y: 200 },
      bounds: DEFAULT_USABLE,
    });
    expect(needyEvent).not.toBeNull();
    expect(needyEvent?.kind).toBe("needy_bubble");
    expect(NEEDY_PHRASES).toContain(needyEvent?.speechText);
    expect(needyEvent?.expression).toBe("curious");

    // User interaction clears inactivity timer
    scheduler.notifyUserInteraction();
    expect(scheduler.getInactivityMs()).toBe(0);
  });

  it("integrates with UpdateLoopCoordinator so Focus Mode blocks mischief scheduling", () => {
    const appState = new AppStateController({ chaosLevel: "mischievous", focusMode: true });
    const scheduler = new MischiefScheduler({
      chaosLevel: "mischievous",
      rng: createDeterministicRng(3),
    });

    let emitted = 0;
    const loop = new UpdateLoopCoordinator(appState, {
      onSchedulerTick: ({ deltaMs }) => {
        const ev = scheduler.step({
          deltaMs,
          cursor: { x: 500, y: 300 },
          petPosition: { x: 200, y: 200 },
          bounds: DEFAULT_USABLE,
        });
        if (ev) emitted += 1;
      },
    });

    for (let i = 0; i < 20; i++) {
      loop.step(500);
    }
    expect(emitted).toBe(0);

    appState.setFocusMode(false);
    for (let i = 0; i < 20; i++) {
      loop.step(500);
    }
    expect(emitted).toBeGreaterThan(0);
  });
});

describe("MouseShakeDetector and summoned pet response", () => {
  it("detects rapid horizontal, vertical, and diagonal mouse shakes", () => {
    const detector = new MouseShakeDetector();

    // Horizontal rapid shake: left -> right -> left -> right -> left
    const horizontalPoints = [
      { x: 300, y: 300, t: 0 },
      { x: 430, y: 304, t: 80 },
      { x: 290, y: 298, t: 160 },
      { x: 435, y: 302, t: 240 },
      { x: 295, y: 300, t: 320 },
    ];

    let triggered = false;
    for (const sample of horizontalPoints) {
      const result = detector.recordSample({ x: sample.x, y: sample.y }, sample.t);
      if (result.summoned) {
        triggered = true;
      }
    }
    expect(triggered).toBe(true);

    // Cooldown prevents immediate re-trigger right after a summon
    const duringCooldown = detector.recordSample({ x: 440, y: 300 }, 400);
    expect(duringCooldown.summoned).toBe(false);

    // Diagonal shake after cooldown expires
    const diagonalPoints = [
      { x: 500, y: 500, t: 2000 },
      { x: 600, y: 600, t: 2080 },
      { x: 490, y: 490, t: 2160 },
      { x: 605, y: 605, t: 2240 },
      { x: 495, y: 495, t: 2320 },
    ];
    let diagonalTriggered = false;
    for (const sample of diagonalPoints) {
      const result = detector.recordSample({ x: sample.x, y: sample.y }, sample.t);
      if (result.summoned) {
        diagonalTriggered = true;
      }
    }
    expect(diagonalTriggered).toBe(true);
  });

  it("rejects false positives during normal straight, curved, slow, single-turn, and micro-jitter motion", () => {
    // 1. Straight fast sweep across the screen
    const straightDetector = new MouseShakeDetector();
    for (let i = 0; i <= 20; i++) {
      const res = straightDetector.recordSample({ x: 50 + i * 50, y: 200 + i * 5 }, i * 20);
      expect(res.summoned).toBe(false);
    }

    // 2. Smooth circular cursor motion
    const circleDetector = new MouseShakeDetector();
    for (let i = 0; i < 36; i++) {
      const angle = (i / 36) * Math.PI * 2;
      const res = circleDetector.recordSample(
        { x: 500 + Math.cos(angle) * 120, y: 360 + Math.sin(angle) * 120 },
        i * 25,
      );
      expect(res.summoned).toBe(false);
    }

    // 3. Single quick direction reversal
    const singleTurnDetector = new MouseShakeDetector();
    expect(singleTurnDetector.recordSample({ x: 200, y: 200 }, 0).summoned).toBe(false);
    expect(singleTurnDetector.recordSample({ x: 350, y: 200 }, 80).summoned).toBe(false);
    expect(singleTurnDetector.recordSample({ x: 210, y: 200 }, 160).summoned).toBe(false);

    // 4. Micro-jitter (sub-threshold amplitude)
    const jitterDetector = new MouseShakeDetector();
    for (let i = 0; i < 12; i++) {
      const x = i % 2 === 0 ? 400 : 406;
      expect(jitterDetector.recordSample({ x, y: 300 }, i * 30).summoned).toBe(false);
    }

    // 5. Slow back-and-forth outside time window
    const slowDetector = new MouseShakeDetector();
    const slowSamples = [
      { x: 300, y: 300, t: 0 },
      { x: 420, y: 300, t: 500 },
      { x: 300, y: 300, t: 1000 },
      { x: 420, y: 300, t: 1500 },
      { x: 300, y: 300, t: 2000 },
    ];
    for (const sample of slowSamples) {
      expect(slowDetector.recordSample({ x: sample.x, y: sample.y }, sample.t).summoned).toBe(
        false,
      );
    }
  });

  it("summons the pet rapidly near the cursor even when ChaosLevel is calm", () => {
    const scheduler = new MischiefScheduler({
      chaosLevel: "calm",
      rng: createDeterministicRng(5),
    });
    const motion = new PetMotionEngine({
      bounds: { width: 1280, height: 720 },
      initialPosition: { x: 120, y: 120 },
      rng: createDeterministicRng(5),
    });

    const cursor = { x: 960, y: 520 };
    const summon = scheduler.triggerSummon(cursor, motion.getUsableBounds());

    expect(summon.kind).toBe("summoned");
    expect(summon.speedPxPerSec).toBe(SUMMON_SWIM_SPEED_PX_PER_SEC);
    expect(summon.target).not.toBeNull();

    if (summon.target && summon.motionState) {
      motion.setTarget(summon.target, summon.motionState, {
        speed: summon.speedPxPerSec ?? undefined,
        durationSec: summon.durationMs / 1000,
      });
    }

    const startDist = Math.hypot(motion.getState().x - cursor.x, motion.getState().y - cursor.y);
    for (let i = 0; i < 120; i++) {
      motion.step(25);
    }
    const endState = motion.getState();
    const endDist = Math.hypot(endState.x - cursor.x, endState.y - cursor.y);

    expect(startDist).toBeGreaterThan(700);
    expect(endDist).toBeLessThan(90);
  });
});

describe("BubbleParticle and NeedyBubbleState pure simulation", () => {
  it("spawns rising bubbles that fade in/out and expire cleanly", () => {
    const bubbles = spawnBubbles({ x: 300, y: 400 }, 5, {
      rng: createDeterministicRng(21),
    });
    expect(bubbles).toHaveLength(5);

    const afterStep = stepBubbles(bubbles, 300);
    expect(afterStep).toHaveLength(5);
    for (let i = 0; i < afterStep.length; i++) {
      const nextBubble = afterStep[i];
      const prevBubble = bubbles[i];
      if (!nextBubble || !prevBubble) continue;
      expect(nextBubble.y).toBeLessThan(prevBubble.y);
      expect(nextBubble.alpha).toBeGreaterThan(0);
    }

    // After lifetime elapses, all bubbles expire cleanly
    const expired = stepBubbles(afterStep, 3000);
    expect(expired).toHaveLength(0);
  });

  it("animates needy speech bubble alpha and clears it at duration end", () => {
    const state = createNeedyBubbleState("Tô com saudade...", 2000);
    expect(state.alpha).toBe(0);

    const mid = stepNeedyBubble(state, 500);
    expect(mid).not.toBeNull();
    expect(mid?.alpha).toBe(1);

    const fading = stepNeedyBubble(mid, 1300);
    expect(fading).not.toBeNull();
    expect(fading?.alpha).toBeLessThan(1);

    const done = stepNeedyBubble(fading, 400);
    expect(done).toBeNull();
  });
});

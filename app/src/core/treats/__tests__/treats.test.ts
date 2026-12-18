import { describe, expect, it } from "vitest";
import { computeUsableBounds, DEFAULT_PET_SIZE, PetMotionEngine } from "../../motion/index.ts";
import { DEFAULT_EATING_DURATION_MS, DEFAULT_MAX_ACTIVE_TREATS, TreatManager } from "../index.ts";

function createDeterministicRng(seed = 0x51a9c3d1): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

const DEFAULT_BOUNDS = computeUsableBounds({ width: 1280, height: 720 }, DEFAULT_PET_SIZE);

describe("TreatManager", () => {
  it("spawns treats inside usable bounds and drifts gently downward without leaving bounds", () => {
    const manager = new TreatManager({ rng: createDeterministicRng(11) });
    const spawned = manager.spawnTreat(DEFAULT_BOUNDS);

    expect(spawned).not.toBeNull();
    expect(manager.getState()).toBe("chasing_treat");
    expect(manager.getActiveTreatCount()).toBe(1);

    if (!spawned) {
      throw new Error("Expected spawned treat");
    }

    expect(spawned.x).toBeGreaterThanOrEqual(DEFAULT_BOUNDS.minX);
    expect(spawned.x).toBeLessThanOrEqual(DEFAULT_BOUNDS.maxX);
    expect(spawned.y).toBeGreaterThanOrEqual(DEFAULT_BOUNDS.minY);
    expect(spawned.y).toBeLessThanOrEqual(DEFAULT_BOUNDS.maxY);
    expect(spawned.vy).toBeGreaterThan(0);

    const initialY = spawned.y;
    const stepResult = manager.step({
      deltaMs: 200,
      petPosition: { x: 1000, y: 600 },
      bounds: DEFAULT_BOUNDS,
    });

    const moved = stepResult.treats[0];
    expect(moved).toBeDefined();
    expect(moved?.y).toBeGreaterThan(initialY);
    expect(moved?.x).toBeGreaterThanOrEqual(DEFAULT_BOUNDS.minX);
    expect(moved?.x).toBeLessThanOrEqual(DEFAULT_BOUNDS.maxX);

    // Advance long enough to reach bottom rest margin and verify it stays bounded
    for (let i = 0; i < 160; i++) {
      manager.step({
        deltaMs: 200,
        petPosition: { x: 1000, y: 100 },
        bounds: DEFAULT_BOUNDS,
      });
    }

    const settled = manager.getTreats()[0];
    expect(settled).toBeDefined();
    expect(settled?.y).toBeLessThanOrEqual(DEFAULT_BOUNDS.maxY);
    expect(settled?.y).toBeGreaterThanOrEqual(DEFAULT_BOUNDS.minY);
  });

  it("enforces the limit of 3 simultaneous treats until one is consumed", () => {
    const manager = new TreatManager({
      eatRadiusPx: 20,
      eatingDurationMs: 400,
      rng: createDeterministicRng(23),
    });

    expect(manager.getMaxTreats()).toBe(DEFAULT_MAX_ACTIVE_TREATS);

    const t1 = manager.spawnTreat(DEFAULT_BOUNDS, { x: 200, y: 150 });
    const t2 = manager.spawnTreat(DEFAULT_BOUNDS, { x: 500, y: 150 });
    const t3 = manager.spawnTreat(DEFAULT_BOUNDS, { x: 800, y: 150 });
    const t4 = manager.spawnTreat(DEFAULT_BOUNDS, { x: 950, y: 150 });

    expect(t1).not.toBeNull();
    expect(t2).not.toBeNull();
    expect(t3).not.toBeNull();
    expect(t4).toBeNull();
    expect(manager.getActiveTreatCount()).toBe(3);

    // Eat the first treat
    const eatResult = manager.step({
      deltaMs: 16,
      petPosition: { x: 200, y: 150 },
      bounds: DEFAULT_BOUNDS,
    });
    expect(eatResult.consumedTreat?.id).toBe(t1?.id);
    expect(manager.getActiveTreatCount()).toBe(2);

    // Now a new treat can be spawned again up to the limit of 3
    const t5 = manager.spawnTreat(DEFAULT_BOUNDS, { x: 950, y: 150 });
    expect(t5).not.toBeNull();
    expect(manager.getActiveTreatCount()).toBe(3);
  });

  it("prioritizes the closest treat and switches if a closer one spawns", () => {
    const manager = new TreatManager({
      eatRadiusPx: 20,
      rng: createDeterministicRng(37),
    });

    const far = manager.spawnTreat(DEFAULT_BOUNDS, { x: 900, y: 400 });
    const medium = manager.spawnTreat(DEFAULT_BOUNDS, { x: 520, y: 300 });

    expect(far).not.toBeNull();
    expect(medium).not.toBeNull();

    const firstCheck = manager.step({
      deltaMs: 16,
      petPosition: { x: 300, y: 300 },
      bounds: DEFAULT_BOUNDS,
    });
    expect(firstCheck.state).toBe("chasing_treat");
    expect(firstCheck.expression).toBe("curious");
    expect(firstCheck.targetTreat?.id).toBe(medium?.id);

    const closer = manager.spawnTreat(DEFAULT_BOUNDS, { x: 360, y: 300 });
    expect(closer).not.toBeNull();

    const secondCheck = manager.step({
      deltaMs: 16,
      petPosition: { x: 300, y: 300 },
      bounds: DEFAULT_BOUNDS,
    });
    expect(secondCheck.targetTreat?.id).toBe(closer?.id);
    expect(secondCheck.chaseTarget).toEqual({
      x: secondCheck.targetTreat?.x,
      y: secondCheck.targetTreat?.y,
    });
  });

  it("consumes treat on arrival, enters eating state with festive particles, and eats remaining treats in closest order", () => {
    const manager = new TreatManager({
      eatRadiusPx: 28,
      eatingDurationMs: 600,
      chaseSpeedPxPerSec: 260,
      fallSpeedMinPxPerSec: 12,
      fallSpeedMaxPxPerSec: 12,
      rng: createDeterministicRng(99),
    });
    const motionEngine = new PetMotionEngine({
      bounds: { width: 1280, height: 720 },
      petSize: DEFAULT_PET_SIZE,
      initialPosition: { x: 240, y: 300 },
      rng: createDeterministicRng(99),
    });

    const nearTreat = manager.spawnTreat(DEFAULT_BOUNDS, { x: 380, y: 300 });
    const farTreat = manager.spawnTreat(DEFAULT_BOUNDS, { x: 760, y: 320 });
    expect(nearTreat).not.toBeNull();
    expect(farTreat).not.toBeNull();

    const consumedIds: number[] = [];
    let sawEatingState = false;
    let sawFestiveParticles = false;

    for (let tick = 0; tick < 360; tick++) {
      const petPos = motionEngine.getState();
      const result = manager.step({
        deltaMs: 32,
        petPosition: petPos,
        bounds: DEFAULT_BOUNDS,
      });

      if (result.consumedTreat) {
        consumedIds.push(result.consumedTreat.id);
        motionEngine.setTarget(null, "floating", {
          durationSec: manager.getEatingDurationMs() / 1000,
        });
      } else if (result.state === "chasing_treat" && result.chaseTarget) {
        motionEngine.setTarget(result.chaseTarget, "swimming", {
          speed: result.chaseSpeedPxPerSec ?? undefined,
          durationSec: 1.5,
        });
      }

      if (result.state === "eating") {
        sawEatingState = true;
        expect(result.expression).toBe("happy");
      }
      if (result.spawnedParticles.length > 0) {
        sawFestiveParticles = true;
        expect(result.spawnedParticles.some((p) => p.kind === "heart")).toBe(true);
        expect(result.spawnedParticles.some((p) => p.kind === "sparkle")).toBe(true);
      }

      motionEngine.step(32);

      if (consumedIds.length === 2 && result.state === "idle") {
        break;
      }
    }

    expect(consumedIds).toEqual([nearTreat?.id, farTreat?.id]);
    expect(sawEatingState).toBe(true);
    expect(sawFestiveParticles).toBe(true);
    expect(manager.getState()).toBe("idle");
    expect(manager.getActiveTreatCount()).toBe(0);
  });

  it("pauses progression while paused and resets completely on clear", () => {
    const manager = new TreatManager({
      eatRadiusPx: 30,
      eatingDurationMs: DEFAULT_EATING_DURATION_MS,
      rng: createDeterministicRng(5),
    });

    const t1 = manager.spawnTreat(DEFAULT_BOUNDS, { x: 400, y: 200 });
    expect(t1).not.toBeNull();

    const pausedResult = manager.step({
      deltaMs: 500,
      petPosition: { x: 400, y: 200 },
      bounds: DEFAULT_BOUNDS,
      paused: true,
    });
    expect(pausedResult.consumedTreat).toBeNull();
    expect(pausedResult.treats[0]?.y).toBe(200);
    expect(manager.getActiveTreatCount()).toBe(1);

    manager.clear();
    expect(manager.getState()).toBe("idle");
    expect(manager.getActiveTreatCount()).toBe(0);
    expect(manager.isActive()).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import {
  computePetHitbox,
  computeUsableBounds,
  DEFAULT_EDGE_MARGIN,
  DEFAULT_PET_SIZE,
  type PetMotionBehaviorState,
  PetMotionEngine,
} from "../index.ts";

function createDeterministicRng(seed = 0x12345678): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

describe("PetMotionEngine bounds and clamping", () => {
  it("clamps initial position and computes usable bounds within viewport", () => {
    const engine = new PetMotionEngine({
      bounds: { width: 1280, height: 720 },
      initialPosition: { x: 5000, y: -400 },
      rng: createDeterministicRng(),
    });

    const usable = engine.getUsableBounds();
    expect(usable).toEqual({
      minX: DEFAULT_PET_SIZE.width / 2 + DEFAULT_EDGE_MARGIN,
      maxX: 1280 - DEFAULT_PET_SIZE.width / 2 - DEFAULT_EDGE_MARGIN,
      minY: DEFAULT_PET_SIZE.height / 2 + DEFAULT_EDGE_MARGIN,
      maxY: 720 - DEFAULT_PET_SIZE.height / 2 - DEFAULT_EDGE_MARGIN,
      width: 1280,
      height: 720,
    });

    const state = engine.getState();
    expect(state.x).toBe(usable.maxX);
    expect(state.y).toBe(usable.minY);
  });

  it("handles viewports smaller than the pet footprint without NaN or inverted bounds", () => {
    const usable = computeUsableBounds({ width: 60, height: 40 }, { width: 120, height: 84 }, 16);
    expect(usable.minX).toBe(30);
    expect(usable.maxX).toBe(30);
    expect(usable.minY).toBe(20);
    expect(usable.maxY).toBe(20);

    const engine = new PetMotionEngine({
      bounds: { width: 60, height: 40 },
      rng: createDeterministicRng(),
    });
    const next = engine.step(200);
    expect(next.x).toBe(30);
    expect(next.y).toBe(20);
  });

  it("keeps pet position strictly inside usable bounds when screen shrinks via setBounds", () => {
    const engine = new PetMotionEngine({
      bounds: { width: 1920, height: 1080 },
      initialPosition: { x: 1800, y: 980 },
      rng: createDeterministicRng(),
    });

    engine.setBounds({ width: 800, height: 600 });
    const usable = engine.getUsableBounds();
    const afterResize = engine.getState();

    expect(afterResize.x).toBeGreaterThanOrEqual(usable.minX);
    expect(afterResize.x).toBeLessThanOrEqual(usable.maxX);
    expect(afterResize.y).toBeGreaterThanOrEqual(usable.minY);
    expect(afterResize.y).toBeLessThanOrEqual(usable.maxY);

    if (afterResize.target) {
      expect(afterResize.target.x).toBeGreaterThanOrEqual(usable.minX);
      expect(afterResize.target.x).toBeLessThanOrEqual(usable.maxX);
      expect(afterResize.target.y).toBeGreaterThanOrEqual(usable.minY);
      expect(afterResize.target.y).toBeLessThanOrEqual(usable.maxY);
    }

    // Subsequent movement remains strictly inside the smaller bounds
    for (let i = 0; i < 120; i++) {
      const stepped = engine.step(50);
      expect(stepped.x).toBeGreaterThanOrEqual(usable.minX);
      expect(stepped.x).toBeLessThanOrEqual(usable.maxX);
      expect(stepped.y).toBeGreaterThanOrEqual(usable.minY);
      expect(stepped.y).toBeLessThanOrEqual(usable.maxY);
    }
  });
});

describe("PetMotionEngine autonomous state transitions and smoothing", () => {
  it("alternates between swimming, floating, and edge_peek over 30s inside visible bounds", () => {
    const engine = new PetMotionEngine({
      bounds: { width: 1280, height: 720 },
      rng: createDeterministicRng(42),
    });

    const usable = engine.getUsableBounds();
    const visitedStates = new Set<PetMotionBehaviorState>([engine.getState().state]);
    let stateTransitions = 0;
    let previousState = engine.getState().state;

    // Simulate 30 seconds at ~60 FPS (1800 frames * 16.67ms)
    for (let frame = 0; frame < 1800; frame++) {
      const next = engine.step(1000 / 60);
      if (next.state !== previousState) {
        stateTransitions += 1;
        previousState = next.state;
      }
      visitedStates.add(next.state);

      expect(next.x).toBeGreaterThanOrEqual(usable.minX);
      expect(next.x).toBeLessThanOrEqual(usable.maxX);
      expect(next.y).toBeGreaterThanOrEqual(usable.minY);
      expect(next.y).toBeLessThanOrEqual(usable.maxY);

      const hitbox = computePetHitbox(next);
      expect(hitbox.x).toBeGreaterThanOrEqual(0);
      expect(hitbox.y).toBeGreaterThanOrEqual(0);
      expect(hitbox.x + hitbox.width).toBeLessThanOrEqual(1280);
      expect(hitbox.y + hitbox.height).toBeLessThanOrEqual(720);
    }

    expect(visitedStates.has("swimming")).toBe(true);
    expect(visitedStates.has("floating")).toBe(true);
    expect(stateTransitions).toBeGreaterThanOrEqual(3);
  });

  it("smooths velocity and facing angle instead of snapping instantaneously", () => {
    const engine = new PetMotionEngine({
      bounds: { width: 1000, height: 700 },
      initialPosition: { x: 500, y: 350 },
      initialFacing: 1,
      rng: createDeterministicRng(7),
    });

    // Steer left from facing right (+1)
    engine.setTarget({ x: 120, y: 350 }, "swimming");

    const firstStep = engine.step(16);
    // Velocity ramps smoothly rather than reaching full cruise speed in 16ms
    expect(firstStep.vx).toBeLessThan(0);
    expect(Math.abs(firstStep.vx)).toBeLessThan(30);

    // Turning from +1 toward -1 passes smoothly through intermediate values
    const facingSamples: number[] = [firstStep.facing];
    for (let i = 0; i < 40; i++) {
      facingSamples.push(engine.step(20).facing);
    }

    const hasIntermediateFacing = facingSamples.some((value) => value > -0.9 && value < 0.9);
    expect(hasIntermediateFacing).toBe(true);
    expect(facingSamples[facingSamples.length - 1]).toBeLessThan(-0.8);
  });

  it("steers away from borders smoothly and zeroes outward velocity at boundary", () => {
    const engine = new PetMotionEngine({
      bounds: { width: 800, height: 600 },
      initialPosition: { x: 700, y: 300 },
      rng: createDeterministicRng(99),
    });

    const usable = engine.getUsableBounds();
    // Point directly toward the right wall
    engine.setTarget({ x: usable.maxX, y: 300 }, "swimming");

    for (let i = 0; i < 90; i++) {
      const state = engine.step(25);
      expect(state.x).toBeLessThanOrEqual(usable.maxX);
      if (state.x >= usable.maxX) {
        expect(state.vx).toBeLessThanOrEqual(0);
      }
    }
  });

  it("supports edge_peek and returns smoothly to swimming or floating", () => {
    // Force initial edge_peek by using an RNG stream and explicit target/state
    const engine = new PetMotionEngine({
      bounds: { width: 900, height: 600 },
      initialPosition: { x: 450, y: 300 },
      initialState: "edge_peek",
      rng: createDeterministicRng(11),
    });

    const usable = engine.getUsableBounds();
    const initial = engine.getState();
    expect(initial.state).toBe("edge_peek");
    expect(initial.target).not.toBeNull();

    let returnedToNormalState = false;
    for (let i = 0; i < 160; i++) {
      const next = engine.step(50);
      expect(next.x).toBeGreaterThanOrEqual(usable.minX);
      expect(next.x).toBeLessThanOrEqual(usable.maxX);
      expect(next.y).toBeGreaterThanOrEqual(usable.minY);
      expect(next.y).toBeLessThanOrEqual(usable.maxY);

      if (next.state === "swimming" || next.state === "floating") {
        returnedToNormalState = true;
        break;
      }
    }

    expect(returnedToNormalState).toBe(true);
  });

  it("ignores non-positive or non-finite deltaMs and advances large deltas cleanly", () => {
    const engine = new PetMotionEngine({
      bounds: { width: 800, height: 600 },
      initialState: "floating",
      rng: createDeterministicRng(5),
    });

    const before = engine.getState();
    expect(engine.step(0)).toEqual(before);
    expect(engine.step(-16)).toEqual(before);
    expect(engine.step(Number.NaN)).toEqual(before);

    // Sub-steps a 1200ms step cleanly
    const after = engine.step(1200);
    expect(after.phase).toBeGreaterThan(before.phase);
    expect(Number.isFinite(after.x)).toBe(true);
    expect(Number.isFinite(after.y)).toBe(true);
  });

  it("transitions to floating upon reaching an explicit swim target", () => {
    const engine = new PetMotionEngine({
      bounds: { width: 1280, height: 720 },
      initialPosition: { x: 200, y: 200 },
      rng: createDeterministicRng(5),
    });

    const destination = { x: 420, y: 260 };
    engine.setTarget(destination, "swimming", {
      speed: 450,
      durationSec: 4.5,
    });

    for (let i = 0; i < 40; i++) {
      engine.step(25);
    }

    const arrived = engine.getState();
    expect(arrived.state).toBe("floating");
    expect(Math.hypot(arrived.x - destination.x, arrived.y - destination.y)).toBeLessThan(40);
  });
});

describe("PetMotionEngine heading pitch", () => {
  it("points the model along its path: down when diving, up when climbing, level when resting", () => {
    const engine = new PetMotionEngine({
      bounds: { width: 1600, height: 1000 },
      initialPosition: { x: 400, y: 200 },
      rng: createDeterministicRng(),
    });
    // Swim steeply down and to the right
    engine.setTarget({ x: 700, y: 900 }, "swimming", { speed: 140, durationSec: 30 });
    let state = engine.getState();
    for (let i = 0; i < 60; i++) state = engine.step(16);
    expect(state.pitch ?? 0).toBeGreaterThan(0.5);

    // Then steeply up
    engine.setTarget({ x: 750, y: 50 }, "swimming", { speed: 140, durationSec: 30 });
    for (let i = 0; i < 120; i++) state = engine.step(16);
    expect(state.pitch ?? 0).toBeLessThan(-0.5);
    expect(Math.abs(state.pitch ?? 0)).toBeLessThanOrEqual(1.4);

    // Resting levels out
    engine.setTarget(null, "floating", { durationSec: 30 });
    for (let i = 0; i < 200; i++) state = engine.step(16);
    expect(Math.abs(state.pitch ?? 0)).toBeLessThan(0.05);
  });
});

import { describe, expect, it } from "vitest";
import {
  getMovementModeProfile,
  MOVEMENT_MODE_PROFILES,
  movementModeAllowsMischief,
} from "../movementMode.ts";
import { PetMotionEngine } from "../petMotionEngine.ts";

const BOUNDS = { width: 1600, height: 900 };

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Runs the engine for `seconds` in 16 ms frames and reports every position after `skip` s */
function simulate(
  engine: PetMotionEngine,
  seconds: number,
  skip = 0,
): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  const frames = Math.round((seconds * 1000) / 16);
  for (let i = 0; i < frames; i++) {
    const state = engine.step(16);
    if (i * 0.016 >= skip) {
      out.push({ x: state.x, y: state.y });
    }
  }
  return out;
}

describe("movement modes", () => {
  it("are ordered from the most to the least intrusive", () => {
    expect(MOVEMENT_MODE_PROFILES.map((p) => p.mode)).toEqual([
      "explorer",
      "relaxed",
      "edges",
      "corner",
      "still",
    ]);
    for (let i = 1; i < MOVEMENT_MODE_PROFILES.length; i++) {
      const prev = MOVEMENT_MODE_PROFILES[i - 1];
      const cur = MOVEMENT_MODE_PROFILES[i];
      expect(cur?.speedScale ?? 0).toBeLessThanOrEqual(prev?.speedScale ?? 0);
      expect(cur?.allowedMischief.size ?? 0).toBeLessThanOrEqual(prev?.allowedMischief.size ?? 0);
    }
    expect(getMovementModeProfile(undefined).mode).toBe("explorer");
  });

  it("filters mischief per mode but always allows a summon and needy speech", () => {
    expect(movementModeAllowsMischief("explorer", "chase_cursor")).toBe(true);
    expect(movementModeAllowsMischief("relaxed", "chase_cursor")).toBe(false);
    expect(movementModeAllowsMischief("relaxed", "window_perch")).toBe(true);
    expect(movementModeAllowsMischief("edges", "window_perch")).toBe(false);
    expect(movementModeAllowsMischief("edges", "edge_peek")).toBe(true);
    for (const mode of ["explorer", "relaxed", "edges", "corner", "still"] as const) {
      expect(movementModeAllowsMischief(mode, "summoned")).toBe(true);
      expect(movementModeAllowsMischief(mode, "needy_bubble")).toBe(true);
    }
  });

  it("keeps the pet on its spot in the still mode", () => {
    const engine = new PetMotionEngine({
      bounds: BOUNDS,
      initialPosition: { x: 700, y: 400 },
      movementMode: "still",
      rng: seeded(3),
    });
    const positions = simulate(engine, 60);
    for (const p of positions) {
      expect(Math.hypot(p.x - 700, p.y - 400)).toBeLessThan(45);
    }
    // Dropping it somewhere else moves the spot there
    engine.resumeSwimming({ x: 300, y: 250 });
    const after = simulate(engine, 20);
    for (const p of after) {
      expect(Math.hypot(p.x - 300, p.y - 250)).toBeLessThan(45);
    }
  });

  it("settles in the screen corner closest to where it was left in the corner mode", () => {
    const engine = new PetMotionEngine({
      bounds: BOUNDS,
      initialPosition: { x: 1200, y: 700 },
      movementMode: "corner",
      rng: seeded(11),
    });
    const box = engine.getRoamBox();
    expect(box.maxX).toBeGreaterThan(1400);
    expect(box.maxY).toBeGreaterThan(780);
    const positions = simulate(engine, 90, 25);
    for (const p of positions) {
      expect(p.x).toBeGreaterThan(box.minX - 40);
      expect(p.y).toBeGreaterThan(box.minY - 40);
    }
  });

  it("walks along the borders without crossing the middle in the edges mode", () => {
    const engine = new PetMotionEngine({
      bounds: BOUNDS,
      initialPosition: { x: 800, y: 120 },
      movementMode: "edges",
      rng: seeded(5),
    });
    const usable = engine.getUsableBounds();
    const positions = simulate(engine, 120, 8);
    for (const p of positions) {
      const toBorder = Math.min(
        p.x - usable.minX,
        usable.maxX - p.x,
        p.y - usable.minY,
        usable.maxY - p.y,
      );
      expect(toBorder).toBeLessThan(230);
    }
  });

  it("roams the whole screen in the explorer mode", () => {
    const engine = new PetMotionEngine({
      bounds: BOUNDS,
      initialPosition: { x: 800, y: 450 },
      rng: seeded(9),
    });
    const positions = simulate(engine, 120);
    const xs = positions.map((p) => p.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(600);
  });

  it("switches modes at runtime and resizes the hitbox with the pet size", () => {
    const engine = new PetMotionEngine({ bounds: BOUNDS, initialPosition: { x: 800, y: 450 } });
    expect(engine.getMovementMode()).toBe("explorer");
    engine.setMovementMode("still");
    expect(engine.getMovementMode()).toBe("still");
    expect(engine.getState().state).toBe("floating");

    const before = engine.getHitbox();
    engine.setPetSize({ width: before.width * 2, height: before.height * 2 });
    const after = engine.getHitbox();
    expect(after.width).toBe(before.width * 2);
    expect(after.height).toBe(before.height * 2);
    expect(engine.getUsableBounds().minX).toBeGreaterThan(before.width / 2);
  });
});

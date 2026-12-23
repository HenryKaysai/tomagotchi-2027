import { describe, expect, it } from "vitest";
import {
  SWIM_WAKE_MAX_ALPHA,
  SWIM_WAKE_MAX_PARTICLES,
  type SwimWakeParticle,
  SwimWakeSystem,
  swimWakeAlpha,
} from "../swimWake.ts";

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Moves the pet in a straight line like the real loop does, frame by frame */
function swim(
  wake: SwimWakeSystem,
  frames: number,
  vx: number,
  vy: number,
  options: { scale?: number; emitting?: boolean } = {},
): { x: number; y: number } {
  let x = 500;
  let y = 300;
  for (let i = 0; i < frames; i++) {
    x += vx * 0.016;
    y += vy * 0.016;
    wake.step({
      deltaMs: 16,
      x,
      y,
      vx,
      vy,
      scale: options.scale ?? 1,
      emitting: options.emitting ?? true,
    });
  }
  return { x, y };
}

function rings(wake: SwimWakeSystem): SwimWakeParticle[] {
  return wake.getParticles().filter((p) => p.kind === "ring");
}

describe("SwimWakeSystem", () => {
  it("drops wave rings along the path behind the pet, in any direction", () => {
    for (const [vx, vy] of [
      [120, 0],
      [-120, 0],
      [0, 120],
      [0, -120],
      [85, -85],
    ] as const) {
      const wake = new SwimWakeSystem(seeded(1));
      const end = swim(wake, 50, vx, vy);
      const dirX = vx / Math.hypot(vx, vy);
      const dirY = vy / Math.hypot(vx, vy);
      const heading = wake.getHeading();
      expect(heading.x).toBeCloseTo(dirX, 3);
      expect(heading.y).toBeCloseTo(dirY, 3);

      const list = rings(wake);
      expect(list.length).toBeGreaterThanOrEqual(5);
      for (const p of list) {
        const rx = p.x - end.x;
        const ry = p.y - end.y;
        // Behind the pet and right on its path
        expect(rx * dirX + ry * dirY).toBeLessThan(0);
        expect(Math.abs(rx * -dirY + ry * dirX)).toBeLessThan(0.5);
      }
      // Older rings (further back) are wider: the wake opens behind the pet
      const sorted = [...list].sort((a, b) => a.ageMs - b.ageMs);
      const newest = sorted[0] as SwimWakeParticle;
      const oldest = sorted[sorted.length - 1] as SwimWakeParticle;
      expect(oldest.radius).toBeGreaterThan(newest.radius);
    }
  });

  it("starts the wake at the tail tip the renderer reports", () => {
    const wake = new SwimWakeSystem(seeded(8));
    let x = 500;
    for (let i = 0; i < 40; i++) {
      x += 120 * 0.016;
      // Tail tip reported 30 px behind and 12 px above the centre (a tilted model)
      wake.step({
        deltaMs: 16,
        x,
        y: 300,
        vx: 120,
        vy: 0,
        scale: 1,
        emitting: true,
        tailX: x - 30,
        tailY: 288,
      });
    }
    const list = rings(wake);
    expect(list.length).toBeGreaterThan(0);
    for (const p of list) {
      expect(p.y).toBeCloseTo(288, 5);
    }
    const newest = list[list.length - 1] as SwimWakeParticle;
    expect(newest.x).toBeGreaterThan(x - 30 - 12);
    expect(newest.x).toBeLessThanOrEqual(x - 30 + 0.001);
  });

  it("spaces the rings evenly along the path, without randomness", () => {
    const a = new SwimWakeSystem(seeded(2));
    const b = new SwimWakeSystem(seeded(99));
    swim(a, 40, 120, 0);
    swim(b, 40, 120, 0);
    const pos = (w: SwimWakeSystem) => rings(w).map((p) => [p.x.toFixed(3), p.y.toFixed(3)]);
    expect(pos(a)).toEqual(pos(b));
  });

  it("drops a micro-bubble only once in a long while", () => {
    const wake = new SwimWakeSystem(seeded(3));
    let bubbles = 0;
    let x = 0;
    // One minute of non-stop swimming
    for (let i = 0; i < 3750; i++) {
      x += 120 * 0.016;
      wake.step({ deltaMs: 16, x, y: 300, vx: 120, vy: 0, scale: 1, emitting: true });
      bubbles += wake
        .getParticles()
        .filter((p) => p.kind === "microBubble" && p.ageMs === 0).length;
    }
    expect(bubbles).toBeGreaterThanOrEqual(1);
    expect(bubbles).toBeLessThanOrEqual(12);
  });

  it("emits nothing while still, dragged, paused or teleported", () => {
    const still = new SwimWakeSystem(seeded(4));
    swim(still, 300, 10, 0);
    swim(still, 300, 120, 0, { emitting: false });
    expect(still.getParticles()).toHaveLength(0);

    const jumpy = new SwimWakeSystem(seeded(5));
    for (let i = 0; i < 20; i++) {
      // Dropped somewhere else every frame: never a wake
      jumpy.step({ deltaMs: 16, x: i * 400, y: 300, vx: 120, vy: 0, scale: 1, emitting: true });
    }
    expect(rings(jumpy)).toHaveLength(0);
  });

  it("caps the particle count, stays faint and scales with the pet size", () => {
    const wake = new SwimWakeSystem(seeded(6));
    swim(wake, 400, 500, 0);
    expect(wake.getParticles().length).toBeLessThanOrEqual(SWIM_WAKE_MAX_PARTICLES);
    for (const p of wake.getParticles()) {
      expect(swimWakeAlpha(p)).toBeLessThanOrEqual(SWIM_WAKE_MAX_ALPHA);
    }

    const small = new SwimWakeSystem(seeded(7));
    const big = new SwimWakeSystem(seeded(7));
    swim(small, 60, 120, 0, { scale: 0.5 });
    swim(big, 60, 120, 0, { scale: 2 });
    const newest = (w: SwimWakeSystem) => rings(w)[rings(w).length - 1]?.radius ?? 0;
    expect(newest(big)).toBeGreaterThan(newest(small));
    // Bigger pet: rings further apart, so fewer of them for the same distance
    expect(rings(big).length).toBeLessThan(rings(small).length);
  });

  it("fades in quickly and out softly", () => {
    const p: SwimWakeParticle = {
      kind: "ring",
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 5,
      growth: 10,
      peakAlpha: 0.1,
      ageMs: 0,
      lifetimeMs: 1000,
    };
    expect(swimWakeAlpha(p)).toBe(0);
    expect(swimWakeAlpha({ ...p, ageMs: 120 })).toBeCloseTo(0.1, 5);
    expect(swimWakeAlpha({ ...p, ageMs: 600 })).toBeLessThan(0.05);
    expect(swimWakeAlpha({ ...p, ageMs: 1000 })).toBe(0);
  });
});

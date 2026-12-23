import { describe, expect, it } from "vitest";
import { ClickThroughController } from "../../overlay/index.ts";
import { BubbleSystem, isPointInBubble } from "../index.ts";

function createDeterministicRng(seed = 0x517cc1b7): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

describe("BubbleSystem interactive bubbles", () => {
  it("spawns clickable rising bubbles and discards them cleanly after leaving the top", () => {
    const system = new BubbleSystem({
      rng: createDeterministicRng(101),
      minRadiusPx: 12,
      maxRadiusPx: 16,
      minSpeedPxPerSec: 50,
      maxSpeedPxPerSec: 70,
      topFadeDistancePx: 40,
    });

    const spawned = system.spawn({ x: 320, y: 180 }, 4);
    expect(spawned).toHaveLength(4);
    expect(system.getActiveBubbleCount()).toBe(4);
    for (const bubble of spawned) {
      expect(bubble.popped).toBe(false);
      expect(bubble.radius).toBeGreaterThanOrEqual(12);
      expect(bubble.vy).toBeLessThan(0);
    }

    const beforeYs = system.getBubbles().map((bubble) => bubble.y);
    system.step(300, 0);
    const afterStep = system.getBubbles();
    expect(afterStep).toHaveLength(4);
    for (let i = 0; i < afterStep.length; i++) {
      const next = afterStep[i];
      const prevY = beforeYs[i];
      if (!next || prevY === undefined) continue;
      expect(next.y).toBeLessThan(prevY);
      expect(next.alpha).toBeGreaterThan(0);
    }

    // Advance enough time so all unclicked bubbles cross topBoundY = 0 and are discarded
    system.step(6000, 0);
    expect(system.getActiveBubbleCount()).toBe(0);
    expect(system.getCircleHitboxes()).toHaveLength(0);
  });

  it("caps active bubbles to avoid unbounded memory growth", () => {
    const system = new BubbleSystem({
      maxActiveBubbles: 10,
      rng: createDeterministicRng(7),
    });

    system.spawn({ x: 400, y: 500 }, 8);
    system.spawn({ x: 400, y: 500 }, 8);

    expect(system.getActiveBubbleCount()).toBe(10);
  });

  it("detects point-in-circle hits accurately and rejects bounding-box corners outside the circle", () => {
    const circle = { x: 200, y: 200, radius: 14 };

    expect(isPointInBubble({ x: 200, y: 200 }, circle)).toBe(true);
    expect(isPointInBubble({ x: 214, y: 200 }, circle)).toBe(true);
    // Corner inside square [-14, 14] x [-14, 14], but outside circle (sqrt(12^2 + 12^2) ~ 16.97 > 14)
    expect(isPointInBubble({ x: 212, y: 212 }, circle)).toBe(false);
    expect(isPointInBubble({ x: 220, y: 200 }, circle)).toBe(false);
    expect(isPointInBubble({ x: Number.NaN, y: 200 }, circle)).toBe(false);
  });

  it("pops a clicked bubble immediately, emits splash particles that expire, and ignores empty clicks", () => {
    const system = new BubbleSystem({
      rng: createDeterministicRng(42),
      minRadiusPx: 14,
      maxRadiusPx: 14,
    });

    system.spawn({ x: 300, y: 300 }, 2);
    system.step(200, 0);
    const active = system.getBubbles();
    expect(active).toHaveLength(2);

    const targetBubble = active[1];
    expect(targetBubble).toBeDefined();
    if (!targetBubble) return;

    // Click far away in empty space: nothing pops
    const missResult = system.popAtPoint({ x: 40, y: 40 });
    expect(missResult.popped).toBe(false);
    expect(missResult.bubble).toBeNull();
    expect(missResult.splashParticles).toHaveLength(0);
    expect(system.getActiveBubbleCount()).toBe(2);

    // Click inside target bubble: pops immediately and emits splash droplets
    const hitResult = system.popAtPoint({ x: targetBubble.x + 3, y: targetBubble.y - 2 });
    expect(hitResult.popped).toBe(true);
    expect(hitResult.bubble?.id).toBe(targetBubble.id);
    expect(hitResult.bubble?.popped).toBe(true);
    expect(hitResult.splashParticles.length).toBeGreaterThan(0);
    expect(system.getActiveBubbleCount()).toBe(1);
    expect(system.getSplashParticles().length).toBe(hitResult.splashParticles.length);

    // Splash particles move and expire cleanly after lifetime
    system.step(100, 0);
    expect(system.getSplashParticles().length).toBeGreaterThan(0);
    system.step(1000, 0);
    expect(system.getSplashParticles()).toHaveLength(0);
  });

  it("keeps empty screen areas click-through while active bubbles are clickable in ClickThroughController", () => {
    const system = new BubbleSystem({
      rng: createDeterministicRng(15),
      minRadiusPx: 15,
      maxRadiusPx: 15,
    });
    const clickThrough = new ClickThroughController({ padding: 10 });
    const petHitbox = { x: 80, y: 400, width: 120, height: 84 };

    system.spawn({ x: 500, y: 360 }, 1);
    system.step(200, 0);
    const bubble = system.getBubbles()[0];
    expect(bubble).toBeDefined();
    if (!bubble) return;

    clickThrough.setHitboxes([petHitbox]);
    clickThrough.setCircleHitboxes(system.getCircleHitboxes());
    expect(clickThrough.getInteractiveHitboxRects()).toHaveLength(2);

    // Empty area outside both pet and bubble remains click-through
    expect(clickThrough.evaluateCursor({ x: 300, y: 120 }).ignoreCursor).toBe(true);

    // Hovering over the active bubble turns off click-through
    expect(clickThrough.evaluateCursor({ x: bubble.x, y: bubble.y })).toEqual({
      ignoreCursor: false,
      changed: true,
    });

    // Popping the bubble and syncing hitboxes immediately restores click-through at that point
    const pop = system.popAtPoint({ x: bubble.x, y: bubble.y });
    expect(pop.popped).toBe(true);
    clickThrough.setCircleHitboxes(system.getCircleHitboxes());

    expect(clickThrough.getInteractiveHitboxRects()).toHaveLength(1);
    expect(clickThrough.evaluateCursor({ x: bubble.x, y: bubble.y })).toEqual({
      ignoreCursor: true,
      changed: true,
    });
  });
});

describe("BubbleSystem size preference", () => {
  it("scales the radius of newly spawned bubbles and clamps invalid scales", () => {
    const full = new BubbleSystem({ rng: () => 0.5 });
    const small = new BubbleSystem({ rng: () => 0.5 });
    small.setRadiusScale(0.35);

    const [fullBubble] = full.spawn({ x: 100, y: 100 }, 1);
    const [smallBubble] = small.spawn({ x: 100, y: 100 }, 1);
    expect(fullBubble).toBeDefined();
    expect(smallBubble?.radius).toBeCloseTo((fullBubble?.radius ?? 0) * 0.35, 5);

    small.setRadiusScale(Number.NaN);
    expect(small.getRadiusScale()).toBe(1);
    small.setRadiusScale(50);
    expect(small.getRadiusScale()).toBe(2);
  });
});

import { describe, expect, it } from "vitest";
import {
  computePetHitbox,
  computeUsableBounds,
  DEFAULT_PET_SIZE,
  PetMotionEngine,
} from "../../motion/index.ts";
import {
  DEFAULT_GRUMPY_CUTE_DURATION_MS,
  DEFAULT_PETTED_DURATION_MS,
  DEFAULT_POKE_WINDOW_MS,
  GRUMPY_CALM_DOWN_FADE_MS,
  MAX_ACTIVE_INTERACTION_PARTICLES,
  PetInteractionController,
  spawnInteractionParticles,
  stepInteractionParticles,
} from "../index.ts";

function createDeterministicRng(seed = 0x12345678): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

const DEFAULT_BOUNDS = computeUsableBounds({ width: 1280, height: 720 }, DEFAULT_PET_SIZE);

describe("PetInteractionController petting detection", () => {
  it("triggers pet state with happy expression and heart/sparkle particles on soft click", () => {
    const controller = new PetInteractionController({
      hitboxPadding: 10,
      rng: createDeterministicRng(7),
    });
    const hitbox = computePetHitbox({ x: 400, y: 300 });

    const down = controller.pointerDown({
      point: { x: 405, y: 302 },
      timestampMs: 100,
      hitbox,
      bounds: DEFAULT_BOUNDS,
      button: 0,
    });
    expect(down.event).toBeNull();
    expect(down.state).toBe("idle");

    const up = controller.pointerUp({
      point: { x: 406, y: 303 },
      timestampMs: 160,
      hitbox,
      bounds: DEFAULT_BOUNDS,
      button: 0,
    });

    expect(up.event).toBe("pet");
    expect(up.petSource).toBe("click");
    expect(up.state).toBe("petted");
    expect(up.expression).toBe("happy");
    expect(up.spawnedParticles.some((p) => p.kind === "heart")).toBe(true);
    expect(up.spawnedParticles.some((p) => p.kind === "sparkle")).toBe(true);

    controller.step(DEFAULT_PETTED_DURATION_MS - 100);
    expect(controller.getState()).toBe("petted");
    controller.step(100);
    expect(controller.getState()).toBe("idle");
    expect(controller.getExpression()).toBe("neutral");
  });

  it("triggers pet state when stroking cursor repeatedly across the pet hitbox", () => {
    const controller = new PetInteractionController({
      hitboxPadding: 8,
      petStrokeDistancePx: 24,
      petStrokeCooldownMs: 300,
      rng: createDeterministicRng(19),
    });
    const hitbox = computePetHitbox({ x: 500, y: 360 });

    // Hover movement outside hitbox does not accumulate stroke distance.
    const outside = controller.pointerMove({
      point: { x: 50, y: 50 },
      timestampMs: 100,
      hitbox,
      bounds: DEFAULT_BOUNDS,
    });
    expect(outside.event).toBeNull();

    // Enter hitbox and move across it.
    const enter = controller.pointerMove({
      point: { x: 475, y: 355 },
      timestampMs: 140,
      hitbox,
      bounds: DEFAULT_BOUNDS,
    });
    expect(enter.event).toBeNull();

    const shortMove = controller.pointerMove({
      point: { x: 485, y: 355 },
      timestampMs: 170,
      hitbox,
      bounds: DEFAULT_BOUNDS,
    });
    expect(shortMove.event).toBeNull();

    const strokeDone = controller.pointerMove({
      point: { x: 505, y: 360 },
      timestampMs: 210,
      hitbox,
      bounds: DEFAULT_BOUNDS,
    });
    expect(strokeDone.event).toBe("pet");
    expect(strokeDone.petSource).toBe("stroke");
    expect(strokeDone.state).toBe("petted");
    expect(strokeDone.expression).toBe("happy");
    expect(strokeDone.spawnedParticles.length).toBeGreaterThan(0);

    // Cooldown prevents flooding particles on immediate extra movement.
    const immediateFollowUp = controller.pointerMove({
      point: { x: 540, y: 360 },
      timestampMs: 260,
      hitbox,
      bounds: DEFAULT_BOUNDS,
    });
    expect(immediateFollowUp.event).toBeNull();

    // After cooldown expires, another stroke triggers petting again.
    const afterCooldown = controller.pointerMove({
      point: { x: 500, y: 360 },
      timestampMs: 550,
      hitbox,
      bounds: DEFAULT_BOUNDS,
    });
    expect(afterCooldown.event).toBe("pet");
    expect(afterCooldown.petSource).toBe("stroke");
  });

  it("ignores clicks outside hitbox and non-primary mouse buttons", () => {
    const controller = new PetInteractionController();
    const hitbox = computePetHitbox({ x: 300, y: 300 });

    controller.pointerDown({
      point: { x: 20, y: 20 },
      timestampMs: 100,
      hitbox,
      bounds: DEFAULT_BOUNDS,
      button: 0,
    });
    const outsideUp = controller.pointerUp({
      point: { x: 20, y: 20 },
      timestampMs: 140,
      hitbox,
      bounds: DEFAULT_BOUNDS,
      button: 0,
    });
    expect(outsideUp.event).toBeNull();
    expect(controller.getState()).toBe("idle");

    controller.pointerDown({
      point: { x: 300, y: 300 },
      timestampMs: 200,
      hitbox,
      bounds: DEFAULT_BOUNDS,
      button: 2,
    });
    const rightUp = controller.pointerUp({
      point: { x: 300, y: 300 },
      timestampMs: 230,
      hitbox,
      bounds: DEFAULT_BOUNDS,
      button: 2,
    });
    expect(rightUp.event).toBeNull();
    expect(controller.getState()).toBe("idle");
  });
});

describe("PetInteractionController sliding-window poke detection", () => {
  it("enters grumpy_cute on 4+ clicks within 2 seconds and calms down smoothly", () => {
    const controller = new PetInteractionController();
    const hitbox = computePetHitbox({ x: 400, y: 320 });
    const clickAt = (timestampMs: number) => {
      controller.pointerDown({
        point: { x: 400, y: 320 },
        timestampMs,
        hitbox,
        bounds: DEFAULT_BOUNDS,
        button: 0,
      });
      return controller.pointerUp({
        point: { x: 401, y: 320 },
        timestampMs: timestampMs + 30,
        hitbox,
        bounds: DEFAULT_BOUNDS,
        button: 0,
      });
    };

    expect(clickAt(100).event).toBe("pet");
    expect(clickAt(450).event).toBe("pet");
    expect(clickAt(850).event).toBe("pet");
    expect(controller.getPokeCount(1000)).toBe(3);

    const fourth = clickAt(1250);
    expect(fourth.event).toBe("poke");
    expect(fourth.state).toBe("grumpy_cute");
    expect(fourth.expression).toBe("grumpy_cute");
    expect(fourth.pokeCount).toBe(4);
    expect(controller.getGrumpyIntensity()).toBe(1);

    // Hovering gently while grumpy_cute does not immediately cancel the puffed reaction.
    const hoverWhileGrumpy = controller.pointerMove({
      point: { x: 440, y: 320 },
      timestampMs: 1400,
      hitbox,
      bounds: DEFAULT_BOUNDS,
    });
    expect(hoverWhileGrumpy.event).toBeNull();
    expect(controller.getState()).toBe("grumpy_cute");

    // Advances to the calm-down fade tail and verifies smooth ease-out back to neutral.
    controller.step(DEFAULT_GRUMPY_CUTE_DURATION_MS - GRUMPY_CALM_DOWN_FADE_MS / 2);
    expect(controller.getState()).toBe("grumpy_cute");
    expect(controller.getGrumpyIntensity()).toBeCloseTo(0.5, 2);

    controller.step(GRUMPY_CALM_DOWN_FADE_MS / 2);
    expect(controller.getState()).toBe("idle");
    expect(controller.getExpression()).toBe("neutral");
    expect(controller.getGrumpyIntensity()).toBe(0);
  });

  it("evicts old clicks outside the 2s sliding window before reaching threshold", () => {
    const controller = new PetInteractionController();
    const hitbox = computePetHitbox({ x: 400, y: 320 });
    const clickAt = (timestampMs: number) => {
      controller.pointerDown({
        point: { x: 400, y: 320 },
        timestampMs,
        hitbox,
        bounds: DEFAULT_BOUNDS,
      });
      return controller.pointerUp({
        point: { x: 400, y: 320 },
        timestampMs: timestampMs + 20,
        hitbox,
        bounds: DEFAULT_BOUNDS,
      });
    };

    expect(clickAt(0).event).toBe("pet");
    expect(clickAt(300).event).toBe("pet");
    expect(clickAt(700).event).toBe("pet");

    // At t=2500, clicks at t=20 and t=320 expired (> 2000ms ago); only t=720 remains + new click.
    const spaced = clickAt(2480);
    expect(spaced.event).toBe("pet");
    expect(spaced.state).toBe("petted");
    expect(controller.getPokeCount(2500)).toBe(2);

    // Adding 2 more rapid clicks completes 4 inside the active window (720, 2500, 2600, 2700).
    expect(clickAt(2580).event).toBe("pet");
    const triggered = clickAt(2680);
    expect(triggered.event).toBe("poke");
    expect(triggered.state).toBe("grumpy_cute");
    expect(DEFAULT_POKE_WINDOW_MS).toBe(2000);
  });
});

describe("PetInteractionController dragStart, dragMove, and dragEnd flow", () => {
  it("handles full drag lifecycle, clamps to visible usable bounds, and resumes swimming smoothly", () => {
    const engine = new PetMotionEngine({
      bounds: { width: 1280, height: 720 },
      initialPosition: { x: 400, y: 300 },
      rng: createDeterministicRng(42),
    });
    const controller = new PetInteractionController({ hitboxPadding: 10 });
    const bounds = engine.getUsableBounds();

    // Grab pet 15px to the right of its center.
    const down = controller.pointerDown({
      point: { x: 415, y: 300 },
      timestampMs: 100,
      hitbox: engine.getHitbox(),
      bounds,
      button: 0,
    });
    expect(down.event).toBeNull();

    // Tiny jitter below drag threshold stays a pending click.
    const jitter = controller.pointerMove({
      point: { x: 417, y: 301 },
      timestampMs: 115,
      hitbox: engine.getHitbox(),
      bounds,
    });
    expect(jitter.event).toBeNull();
    expect(controller.isDragging()).toBe(false);

    // Moving past drag threshold emits dragStart preserving grab offset.
    const dragStart = controller.pointerMove({
      point: { x: 430, y: 310 },
      timestampMs: 130,
      hitbox: engine.getHitbox(),
      bounds,
    });
    expect(dragStart.event).toBe("dragStart");
    expect(dragStart.state).toBe("dragging");
    expect(dragStart.expression).toBe("curious");
    expect(dragStart.position).toEqual({ x: 415, y: 310 });
    expect(controller.isDragging()).toBe(true);

    // Dragging past top-left screen corner clamps pet inside visible bounds.
    const dragCorner = controller.pointerMove({
      point: { x: -40, y: -25 },
      timestampMs: 180,
      hitbox: engine.getHitbox(),
      bounds,
    });
    expect(dragCorner.event).toBe("dragMove");
    expect(dragCorner.position).toEqual({ x: bounds.minX, y: bounds.minY });
    if (dragCorner.position) {
      engine.setPosition(dragCorner.position.x, dragCorner.position.y);
    }

    // Releasing near bottom-right corner clamps final drop position inside bounds.
    const dragEnd = controller.pointerUp({
      point: { x: 1350, y: 780 },
      timestampMs: 240,
      hitbox: engine.getHitbox(),
      bounds,
      button: 0,
    });
    expect(dragEnd.event).toBe("dragEnd");
    expect(dragEnd.state).toBe("idle");
    expect(dragEnd.expression).toBe("neutral");
    expect(dragEnd.position).toEqual({ x: bounds.maxX, y: bounds.maxY });
    expect(controller.isDragging()).toBe(false);

    // Pet resumes swimming smoothly from the clamped drop position.
    const resumed = engine.resumeSwimming(dragEnd.position ?? undefined);
    expect(resumed.x).toBe(bounds.maxX);
    expect(resumed.y).toBe(bounds.maxY);
    expect(resumed.state).toBe("swimming");
    expect(resumed.speed).toBe(0);

    const afterOneFrame = engine.step(16);
    expect(afterOneFrame.speed).toBeGreaterThan(0);
    expect(afterOneFrame.speed).toBeLessThan(25);
    expect(afterOneFrame.x).toBeLessThanOrEqual(bounds.maxX);
    expect(afterOneFrame.y).toBeLessThanOrEqual(bounds.maxY);
  });

  it("exits dragging safely on pointerCancel", () => {
    const controller = new PetInteractionController();
    const hitbox = computePetHitbox({ x: 300, y: 260 });

    controller.pointerDown({
      point: { x: 300, y: 260 },
      timestampMs: 100,
      hitbox,
      bounds: DEFAULT_BOUNDS,
    });
    const started = controller.pointerMove({
      point: { x: 320, y: 270 },
      timestampMs: 120,
      hitbox,
      bounds: DEFAULT_BOUNDS,
    });
    expect(started.event).toBe("dragStart");
    expect(controller.isDragging()).toBe(true);

    const cancelled = controller.pointerCancel();
    expect(cancelled.state).toBe("idle");
    expect(controller.isDragging()).toBe(false);
  });
});

describe("Interaction particles lifecycle", () => {
  it("spawns hearts and sparkles, updates fade and motion, and prunes expired particles", () => {
    let nextId = 1;
    const spawned = spawnInteractionParticles({ x: 320, y: 240 }, 6, {
      rng: createDeterministicRng(5),
      createId: () => nextId++,
    });

    expect(spawned).toHaveLength(6);
    expect(spawned.filter((p) => p.kind === "heart").length).toBe(3);
    expect(spawned.filter((p) => p.kind === "sparkle").length).toBe(3);

    const stepped = stepInteractionParticles(spawned, 300);
    expect(stepped).toHaveLength(6);
    for (let i = 0; i < stepped.length; i++) {
      const current = stepped[i];
      const initial = spawned[i];
      if (!current || !initial) continue;
      expect(current.y).toBeLessThan(initial.y);
      expect(current.alpha).toBeGreaterThan(0);
    }

    const expired = stepInteractionParticles(stepped, 2000);
    expect(expired).toHaveLength(0);

    const hugeBatch = [
      ...spawnInteractionParticles({ x: 200, y: 200 }, 16, { rng: createDeterministicRng(1) }),
      ...spawnInteractionParticles({ x: 200, y: 200 }, 16, { rng: createDeterministicRng(2) }),
      ...spawnInteractionParticles({ x: 200, y: 200 }, 16, { rng: createDeterministicRng(3) }),
    ];
    const capped = stepInteractionParticles(hugeBatch, 50);
    expect(capped.length).toBeLessThanOrEqual(MAX_ACTIVE_INTERACTION_PARTICLES);
  });
});

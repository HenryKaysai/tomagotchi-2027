import { describe, expect, it } from "vitest";
import {
  type CircleHitbox,
  ClickThroughController,
  circleToHitboxRect,
  clampPointToBounds,
  type HitboxRect,
  isPointInAnyCircleHitbox,
  isPointInAnyHitbox,
  isPointInCircleHitbox,
  isPointInHitbox,
} from "../index.ts";

describe("hitbox geometry helpers", () => {
  const petBox: HitboxRect = { x: 100, y: 200, width: 120, height: 80 };

  it("detects points inside and on hitbox edges", () => {
    expect(isPointInHitbox({ x: 150, y: 240 }, petBox)).toBe(true);
    expect(isPointInHitbox({ x: 100, y: 200 }, petBox)).toBe(true);
    expect(isPointInHitbox({ x: 220, y: 280 }, petBox)).toBe(true);
  });

  it("returns false for points outside the hitbox and handles padding", () => {
    expect(isPointInHitbox({ x: 95, y: 240 }, petBox)).toBe(false);
    expect(isPointInHitbox({ x: 95, y: 240 }, petBox, 8)).toBe(true);
    expect(isPointInHitbox({ x: 250, y: 240 }, petBox, 8)).toBe(false);
  });

  it("rejects invalid hitboxes or non-finite coordinates", () => {
    expect(isPointInHitbox({ x: 10, y: 10 }, { x: 0, y: 0, width: 0, height: 50 })).toBe(false);
    expect(isPointInHitbox({ x: Number.NaN, y: 10 }, petBox)).toBe(false);
  });

  it("checks multiple hitboxes cleanly", () => {
    const boxes: HitboxRect[] = [petBox, { x: 400, y: 300, width: 50, height: 50 }];
    expect(isPointInAnyHitbox({ x: 420, y: 320 }, boxes)).toBe(true);
    expect(isPointInAnyHitbox({ x: 300, y: 320 }, boxes)).toBe(false);
  });

  it("clamps coordinates within screen bounds", () => {
    expect(clampPointToBounds({ x: -20, y: 1200 }, 800, 600, 24)).toEqual({ x: 24, y: 576 });
    expect(clampPointToBounds({ x: 300, y: 250 }, 800, 600, 24)).toEqual({ x: 300, y: 250 });
  });
});

describe("ClickThroughController", () => {
  it("starts ignoring cursor events and toggles only on hitbox entry/exit", () => {
    const controller = new ClickThroughController({ padding: 6 });
    controller.setHitboxes([{ x: 200, y: 200, width: 100, height: 80 }]);

    expect(controller.isIgnoringCursor()).toBe(true);

    // Outside hitbox: stays ignoring, no state change
    expect(controller.evaluateCursor({ x: 50, y: 50 })).toEqual({
      ignoreCursor: true,
      changed: false,
    });

    // Enters hitbox (with padding): switches to interactive
    expect(controller.evaluateCursor({ x: 196, y: 220 })).toEqual({
      ignoreCursor: false,
      changed: true,
    });

    // Moves inside hitbox: stays interactive, no redundant toggle
    expect(controller.evaluateCursor({ x: 250, y: 240 })).toEqual({
      ignoreCursor: false,
      changed: false,
    });

    // Leaves hitbox: returns to click-through
    expect(controller.evaluateCursor({ x: 350, y: 240 })).toEqual({
      ignoreCursor: true,
      changed: true,
    });
  });

  it("keeps interaction locked during drag even if pointer momentarily leaves hitbox", () => {
    const controller = new ClickThroughController();
    controller.setHitboxes([{ x: 200, y: 200, width: 100, height: 80 }]);

    controller.evaluateCursor({ x: 240, y: 240 });
    expect(controller.isIgnoringCursor()).toBe(false);

    controller.setLockedInteractive(true);
    expect(controller.evaluateCursor({ x: 10, y: 10 })).toEqual({
      ignoreCursor: false,
      changed: false,
    });

    // Release lock outside hitbox -> returns to click-through
    expect(controller.setLockedInteractive(false)).toEqual({
      ignoreCursor: true,
      changed: true,
    });
  });

  it("always enables full click-through when Focus Mode pauses the overlay", () => {
    const controller = new ClickThroughController();
    controller.setHitboxes([{ x: 200, y: 200, width: 100, height: 80 }]);
    controller.evaluateCursor({ x: 240, y: 240 });
    controller.setLockedInteractive(true);

    expect(controller.setFocusModePaused(true)).toEqual({
      ignoreCursor: true,
      changed: true,
    });

    expect(controller.evaluateCursor({ x: 240, y: 240 })).toEqual({
      ignoreCursor: true,
      changed: false,
    });
  });

  it("handles circular hitboxes for bubbles without blocking surrounding empty space", () => {
    const bubbleCircle: CircleHitbox = { x: 400, y: 300, radius: 16 };
    expect(isPointInCircleHitbox({ x: 410, y: 305 }, bubbleCircle)).toBe(true);
    expect(isPointInCircleHitbox({ x: 414, y: 314 }, bubbleCircle)).toBe(false);
    expect(isPointInAnyCircleHitbox({ x: 400, y: 316 }, [bubbleCircle])).toBe(true);
    expect(circleToHitboxRect(bubbleCircle)).toEqual({
      x: 384,
      y: 284,
      width: 32,
      height: 32,
    });

    const controller = new ClickThroughController({ padding: 10 });
    controller.setHitboxes([{ x: 50, y: 50, width: 120, height: 84 }]);
    controller.setCircleHitboxes([bubbleCircle]);

    expect(controller.getInteractiveHitboxRects()).toHaveLength(2);
    expect(controller.evaluateCursor({ x: 405, y: 302 })).toEqual({
      ignoreCursor: false,
      changed: true,
    });
    expect(controller.evaluateCursor({ x: 414, y: 314 })).toEqual({
      ignoreCursor: true,
      changed: true,
    });

    controller.reset();
    expect(controller.getCircleHitboxes()).toHaveLength(0);
  });
});

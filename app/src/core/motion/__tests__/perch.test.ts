import { describe, expect, it } from "vitest";
import { MischiefScheduler } from "../../mischief/index.ts";
import { BrowserFallbackOverlayBridge } from "../../overlay/index.ts";
import {
  type ActiveWindowRect,
  computeUsableBounds,
  DEFAULT_PET_SIZE,
  PetMotionEngine,
  WindowPerchPlanner,
} from "../index.ts";

function createDeterministicRng(seed = 0x51a7_2027): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

const USABLE_BOUNDS = computeUsableBounds({ width: 1280, height: 720 }, DEFAULT_PET_SIZE);

describe("WindowPerchPlanner", () => {
  it("plans and reaches a perch on top of a normal window with sufficient top margin", () => {
    const planner = new WindowPerchPlanner({
      petSize: DEFAULT_PET_SIZE,
      rng: createDeterministicRng(11),
    });
    const motion = new PetMotionEngine({
      bounds: { width: 1280, height: 720 },
      initialPosition: { x: 240, y: 400 },
      rng: createDeterministicRng(11),
    });

    const activeWindow: ActiveWindowRect = {
      id: 1001,
      x: 320,
      y: 160,
      width: 680,
      height: 460,
      isMaximized: false,
    };

    const plan = planner.beginPerch(activeWindow, motion.getUsableBounds(), {
      petPosition: motion.getState(),
      durationMs: 4_500,
    });

    expect(plan.mode).toBe("window_top");
    expect(plan.reason).toBe("window_top_margin");
    expect(plan.edgeSide).toBe("top");
    expect(plan.anchorWindow).toEqual(activeWindow);
    expect(plan.target.y).toBeLessThan(activeWindow.y);
    expect(plan.target.y).toBeGreaterThanOrEqual(USABLE_BOUNDS.minY);
    expect(plan.target.x).toBeGreaterThanOrEqual(activeWindow.x);
    expect(plan.target.x).toBeLessThanOrEqual(activeWindow.x + activeWindow.width);

    motion.setTarget(plan.target, "edge_peek", {
      speed: 140,
      durationSec: 4.5,
      edgeSide: plan.edgeSide,
    });

    let arrivedOnWindow = false;
    for (let i = 0; i < 100; i++) {
      const petState = motion.step(50);
      const outcome = planner.step({
        deltaMs: 50,
        activeWindow,
        bounds: motion.getUsableBounds(),
        petPosition: petState,
      });
      if (outcome.arrived) {
        arrivedOnWindow = true;
        break;
      }
    }

    expect(arrivedOnWindow).toBe(true);
    expect(planner.isPerchedOnWindow()).toBe(true);
    const finalPet = motion.getState();
    expect(finalPet.y).toBeLessThan(activeWindow.y);
    expect(Math.hypot(finalPet.x - plan.target.x, finalPet.y - plan.target.y)).toBeLessThan(26);
  });

  it("falls back to top or bottom screen edge when active window is maximized or lacks top margin", () => {
    const planner = new WindowPerchPlanner({
      petSize: DEFAULT_PET_SIZE,
      rng: createDeterministicRng(23),
    });

    const maximizedWindow: ActiveWindowRect = {
      id: 2001,
      x: 0,
      y: 0,
      width: 1280,
      height: 720,
      isMaximized: true,
    };

    const maximizedPlan = planner.planPerch(maximizedWindow, USABLE_BOUNDS, {
      preferredFallbackEdge: "top",
    });
    expect(maximizedPlan.mode).toBe("screen_edge_fallback");
    expect(maximizedPlan.reason).toBe("window_maximized");
    expect(maximizedPlan.edgeSide).toBe("top");
    expect(maximizedPlan.anchorWindow).toBeNull();
    expect(maximizedPlan.target.y).toBeGreaterThanOrEqual(USABLE_BOUNDS.minY);
    expect(maximizedPlan.target.y).toBeLessThanOrEqual(USABLE_BOUNDS.minY + 12);

    const tightTopWindow: ActiveWindowRect = {
      id: 2002,
      x: 200,
      y: 28,
      width: 700,
      height: 500,
      isMaximized: false,
    };

    const tightPlan = planner.planPerch(tightTopWindow, USABLE_BOUNDS, {
      preferredFallbackEdge: "bottom",
    });
    expect(tightPlan.mode).toBe("screen_edge_fallback");
    expect(tightPlan.reason).toBe("insufficient_top_margin");
    expect(tightPlan.edgeSide).toBe("bottom");
    expect(tightPlan.target.y).toBeLessThanOrEqual(USABLE_BOUNDS.maxY);
    expect(tightPlan.target.y).toBeGreaterThanOrEqual(USABLE_BOUNDS.maxY - 12);
  });

  it("falls back cleanly to screen edge when active window is null or unavailable", async () => {
    const bridge = new BrowserFallbackOverlayBridge();
    const nativeRect = await bridge.getActiveWindowRect();
    expect(nativeRect).toBeNull();

    const planner = new WindowPerchPlanner({
      petSize: DEFAULT_PET_SIZE,
      rng: createDeterministicRng(37),
    });

    const plan = planner.beginPerch(nativeRect, USABLE_BOUNDS);
    expect(plan.mode).toBe("screen_edge_fallback");
    expect(plan.reason).toBe("window_unavailable");
    expect(plan.anchorWindow).toBeNull();
    expect(["top", "bottom"]).toContain(plan.edgeSide);
    expect(plan.target.x).toBeGreaterThanOrEqual(USABLE_BOUNDS.minX);
    expect(plan.target.x).toBeLessThanOrEqual(USABLE_BOUNDS.maxX);
    expect(plan.target.y).toBeGreaterThanOrEqual(USABLE_BOUNDS.minY);
    expect(plan.target.y).toBeLessThanOrEqual(USABLE_BOUNDS.maxY);

    const stepOutcome = planner.step({
      deltaMs: 250,
      activeWindow: null,
      bounds: USABLE_BOUNDS,
    });
    expect(stepOutcome.active).toBe(true);
    expect(stepOutcome.released).toBe(false);
    expect(stepOutcome.mode).toBe("screen_edge_fallback");
  });

  it("releases pet smoothly when perched window loses focus, moves, or maximizes", () => {
    const planner = new WindowPerchPlanner({
      petSize: DEFAULT_PET_SIZE,
      rng: createDeterministicRng(53),
    });
    const motion = new PetMotionEngine({
      bounds: { width: 1280, height: 720 },
      initialPosition: { x: 520, y: 140 },
      rng: createDeterministicRng(53),
    });

    const windowA: ActiveWindowRect = {
      id: 3001,
      x: 260,
      y: 180,
      width: 640,
      height: 440,
      isMaximized: false,
    };

    // Case 1: Focus lost (null / minimized)
    const planA = planner.beginPerch(windowA, motion.getUsableBounds(), {
      petPosition: motion.getState(),
    });
    motion.setTarget(planA.target, "edge_peek", { edgeSide: planA.edgeSide, durationSec: 4.5 });

    const lostFocusOutcome = planner.step({
      deltaMs: 180,
      activeWindow: null,
      bounds: motion.getUsableBounds(),
      petPosition: motion.getState(),
    });
    expect(lostFocusOutcome.active).toBe(false);
    expect(lostFocusOutcome.released).toBe(true);
    expect(lostFocusOutcome.releaseReason).toBe("window_lost_focus");
    const resumed = motion.resumeSwimming();
    expect(resumed.state).toBe("swimming");

    // Case 2: Focus switched to another window ID
    planner.beginPerch(windowA, motion.getUsableBounds());
    const switchedWindow: ActiveWindowRect = { ...windowA, id: 3002 };
    const switchedOutcome = planner.step({
      deltaMs: 180,
      activeWindow: switchedWindow,
      bounds: motion.getUsableBounds(),
    });
    expect(switchedOutcome.released).toBe(true);
    expect(switchedOutcome.releaseReason).toBe("window_lost_focus");

    // Case 3: Window moved beyond tolerance
    planner.beginPerch(windowA, motion.getUsableBounds());
    const movedWindow: ActiveWindowRect = { ...windowA, x: windowA.x + 36, y: windowA.y + 24 };
    const movedOutcome = planner.step({
      deltaMs: 180,
      activeWindow: movedWindow,
      bounds: motion.getUsableBounds(),
    });
    expect(movedOutcome.released).toBe(true);
    expect(movedOutcome.releaseReason).toBe("window_moved");

    // Case 4: Window maximized mid-perch
    planner.beginPerch(windowA, motion.getUsableBounds());
    const maxedOutcome = planner.step({
      deltaMs: 180,
      activeWindow: { ...windowA, isMaximized: true },
      bounds: motion.getUsableBounds(),
    });
    expect(maxedOutcome.released).toBe(true);
    expect(maxedOutcome.releaseReason).toBe("window_maximized");
  });

  it("integrates with MischiefScheduler when window perch is enabled", () => {
    const scheduler = new MischiefScheduler({
      chaosLevel: "normal",
      rng: createDeterministicRng(71),
      needyInactivityThresholdMs: 1_000_000,
      enableWindowPerch: true,
    });

    let perchEventCount = 0;
    for (let i = 0; i < 300; i++) {
      const event = scheduler.step({
        deltaMs: 1000,
        cursor: { x: 640, y: 360 },
        petPosition: { x: 400, y: 300 },
        bounds: USABLE_BOUNDS,
      });
      if (event?.kind === "window_perch") {
        perchEventCount += 1;
        expect(event.motionState).toBe("edge_peek");
        expect(event.edgeSide).toBe("top");
        expect(event.expression).toBe("curious");
      }
    }

    expect(perchEventCount).toBeGreaterThan(0);
  });
});

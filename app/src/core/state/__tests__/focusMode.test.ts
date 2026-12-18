import { describe, expect, it, vi } from "vitest";
import { ClickThroughController } from "../../overlay/index.ts";
import { AppStateController, UpdateLoopCoordinator } from "../index.ts";

describe("AppStateController and Focus Mode transitions", () => {
  it("starts active with pet visible and transitions cleanly into and out of Focus Mode", () => {
    const state = new AppStateController({ chaosLevel: "calm", resumeDurationMs: 200 });
    const snapshots: boolean[] = [];
    const unsubscribe = state.subscribe((snapshot) => {
      snapshots.push(snapshot.focusMode);
    });

    expect(state.getSnapshot()).toEqual({
      focusMode: false,
      petVisible: true,
      chaosLevel: "calm",
      schedulerPaused: false,
      animationPaused: false,
      visibilityAlpha: 1,
      resumingSmoothly: false,
    });

    // Redundant disable does not emit notification
    expect(state.setFocusMode(false).changed).toBe(false);
    expect(snapshots).toEqual([]);

    // Activating Focus Mode hides the pet immediately and pauses scheduler + animations
    const paused = state.setFocusMode(true);
    expect(paused.changed).toBe(true);
    expect(paused.snapshot).toEqual({
      focusMode: true,
      petVisible: false,
      chaosLevel: "calm",
      schedulerPaused: true,
      animationPaused: true,
      visibilityAlpha: 0,
      resumingSmoothly: false,
    });

    // Deactivating Focus Mode resumes softly starting from alpha 0
    const resumed = state.toggleFocusMode();
    expect(resumed.changed).toBe(true);
    expect(resumed.snapshot).toEqual({
      focusMode: false,
      petVisible: true,
      chaosLevel: "calm",
      schedulerPaused: false,
      animationPaused: false,
      visibilityAlpha: 0,
      resumingSmoothly: true,
    });

    expect(state.advanceResumeTransition(100)).toMatchObject({
      visibilityAlpha: 0.5,
      resumingSmoothly: true,
    });
    expect(state.advanceResumeTransition(100)).toMatchObject({
      visibilityAlpha: 1,
      resumingSmoothly: false,
    });
    expect(snapshots).toEqual([true, false]);

    unsubscribe();
  });

  it("updates chaosLevel immediately and ignores invalid or redundant values", () => {
    const state = new AppStateController({ chaosLevel: "normal" });
    const listener = vi.fn();
    state.subscribe(listener);

    expect(state.setChaosLevel("normal").changed).toBe(false);
    expect(listener).not.toHaveBeenCalled();

    const updated = state.setChaosLevel("mischievous");
    expect(updated.changed).toBe(true);
    expect(updated.snapshot.chaosLevel).toBe("mischievous");
    expect(listener).toHaveBeenCalledTimes(1);

    // Runtime guard against corrupted input
    const invalid = state.setChaosLevel("extreme" as never);
    expect(invalid.changed).toBe(false);
    expect(state.getChaosLevel()).toBe("mischievous");
  });
});

describe("UpdateLoopCoordinator scheduler and animation pause in Focus Mode", () => {
  it("never schedules mischief or dispatches animation events while Focus Mode is active", () => {
    const state = new AppStateController({ chaosLevel: "normal", resumeDurationMs: 300 });
    const onSchedulerTick = vi.fn();
    const onAnimationTick = vi.fn();
    const onFocusModeIdle = vi.fn();

    const loop = new UpdateLoopCoordinator(state, {
      onSchedulerTick,
      onAnimationTick,
      onFocusModeIdle,
    });

    // Active before Focus Mode -> both scheduler and animation run
    const activeTick = loop.step(16);
    expect(activeTick).toMatchObject({
      executed: true,
      animationDispatched: true,
      mischiefScheduled: true,
    });
    expect(onSchedulerTick).toHaveBeenCalledTimes(1);
    expect(onAnimationTick).toHaveBeenCalledTimes(1);
    expect(onFocusModeIdle).not.toHaveBeenCalled();

    // Activate Focus Mode -> scheduler and animation stay completely idle across frames
    state.setFocusMode(true);
    for (let i = 0; i < 10; i++) {
      const pausedTick = loop.step(16);
      expect(pausedTick.executed).toBe(false);
      expect(pausedTick.animationDispatched).toBe(false);
      expect(pausedTick.mischiefScheduled).toBe(false);
      expect(pausedTick.snapshot.petVisible).toBe(false);
      expect(pausedTick.snapshot.visibilityAlpha).toBe(0);
    }

    expect(onSchedulerTick).toHaveBeenCalledTimes(1);
    expect(onAnimationTick).toHaveBeenCalledTimes(1);
    expect(onFocusModeIdle).toHaveBeenCalledTimes(10);

    // Deactivate Focus Mode and switch chaos level -> resumes smoothly with updated chaosLevel
    state.setChaosLevel("mischievous");
    state.setFocusMode(false);

    const firstResumeTick = loop.step(150);
    expect(firstResumeTick.executed).toBe(true);
    expect(firstResumeTick.animationDispatched).toBe(true);
    expect(firstResumeTick.mischiefScheduled).toBe(true);
    expect(firstResumeTick.snapshot.visibilityAlpha).toBeCloseTo(0.5);
    expect(onSchedulerTick).toHaveBeenLastCalledWith({
      deltaMs: 150,
      chaosLevel: "mischievous",
      visibilityAlpha: 0.5,
    });

    const secondResumeTick = loop.step(150);
    expect(secondResumeTick.snapshot.visibilityAlpha).toBe(1);
    expect(secondResumeTick.snapshot.resumingSmoothly).toBe(false);
    expect(onSchedulerTick).toHaveBeenCalledTimes(3);
    expect(onAnimationTick).toHaveBeenCalledTimes(3);
  });

  it("forces full click-through when Focus Mode is active and restores hitbox evaluation on exit", () => {
    const state = new AppStateController();
    const clickThrough = new ClickThroughController({ padding: 8 });
    clickThrough.setHitboxes([{ x: 100, y: 100, width: 120, height: 80 }]);

    state.subscribe((snapshot) => {
      clickThrough.setFocusModePaused(snapshot.focusMode);
    });

    // Cursor inside hitbox -> interactive
    expect(clickThrough.evaluateCursor({ x: 150, y: 140 })).toEqual({
      ignoreCursor: false,
      changed: true,
    });

    // Enter Focus Mode -> click-through released across entire screen
    state.setFocusMode(true);
    expect(clickThrough.isIgnoringCursor()).toBe(true);
    expect(clickThrough.evaluateCursor({ x: 150, y: 140 })).toEqual({
      ignoreCursor: true,
      changed: false,
    });

    // Exit Focus Mode -> cursor still inside hitbox becomes interactive again
    state.setFocusMode(false);
    expect(clickThrough.isIgnoringCursor()).toBe(false);
  });
});

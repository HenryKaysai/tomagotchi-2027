import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { PetMotionState } from "../../../core/motion/index.ts";
import { getSpeciesPalette } from "../../../core/species/index.ts";
import {
  axolotlBodyTAtX,
  axolotlDorsalFinHeight,
  axolotlTailScale,
  axolotlVentralFinHeight,
  createAxolotl3DRig,
} from "../axolotl3d.ts";
import { CRITTER_RIG_FACTORIES } from "../critterRigs.ts";
import {
  createFrog3DRig,
  FROG_HEAD_RADII,
  frogHeadFrontPoint,
  frogKickExtension,
} from "../frog3d.ts";
import { createJellyfish3DRig } from "../jellyfish3d.ts";
import { seahorseSpine } from "../seahorse3d.ts";
import { createStingray3DRig, stingrayOutline, stingrayTopY } from "../stingray3d.ts";
import { offscreenSizeFor, petHeadingRotation, spritePointToScreen } from "../threePetEngine.ts";
import { parseCssColor } from "../types.ts";

const SAMPLE_STATE: PetMotionState = {
  x: 400,
  y: 300,
  vx: 45,
  vy: -12,
  facing: 1,
  tilt: -0.08,
  state: "swimming",
  target: { x: 600, y: 260 },
  phase: 1.8,
  speed: 46.5,
};

const BASE_PARAMS_FOR_TAIL = {
  state: SAMPLE_STATE,
  timeSeconds: 1,
  expression: "neutral" as const,
  isDragging: false,
  isEating: false,
  isPerching: false,
  grumpyIntensity: 0,
  yawnIntensity: 0,
  edgeClingIntensity: 0,
  glideIntensity: 0,
  spinAngleRad: 0,
  bioluminescenceIntensity: 0,
  shockIntensity: 0,
  palette: getSpeciesPalette("axolotl", "pink"),
};

describe("3D pet rigs and color parsing", () => {
  it("parses hex and rgba CSS palette strings cleanly", () => {
    const hex = parseCssColor("#f9a8d4");
    expect(hex.alpha).toBe(1);
    expect(hex.color.r).toBeGreaterThan(0.9);

    const rgba = parseCssColor("rgba(103, 232, 249, 0.78)");
    expect(rgba.alpha).toBeCloseTo(0.78, 2);
    expect(rgba.color.b).toBeGreaterThan(0.9);
  });

  it("updates axolotl, stingray, jellyfish, and frog 3D rigs across palettes and expressions without error", () => {
    const rigs = [
      { species: "axolotl" as const, rig: createAxolotl3DRig(), variant: "mint" },
      { species: "stingray" as const, rig: createStingray3DRig(), variant: "coral" },
      { species: "jellyfish" as const, rig: createJellyfish3DRig(), variant: "amethyst" },
      { species: "frog" as const, rig: createFrog3DRig(), variant: "dart" },
    ];

    for (const item of rigs) {
      const palette = getSpeciesPalette(item.species, item.variant);
      item.rig.applyPalette(palette);
      item.rig.update({
        state: SAMPLE_STATE,
        timeSeconds: 2.5,
        expression: "grumpy_cute",
        isDragging: false,
        isEating: false,
        isPerching: false,
        grumpyIntensity: 0.9,
        yawnIntensity: 0.4,
        edgeClingIntensity: 0,
        glideIntensity: 0.5,
        spinAngleRad: 0.8,
        bioluminescenceIntensity: 0.7,
        shockIntensity: 0.3,
        hopIntensity: 0.6,
        croakIntensity: 0.8,
        palette,
      });
      expect(item.rig.root.children.length).toBeGreaterThan(0);
      item.rig.dispose();
    }
  });

  it("lays frog face features on a long, flat head that is wider than tall", () => {
    expect(FROG_HEAD_RADII.z).toBeGreaterThan(FROG_HEAD_RADII.y * 1.5);
    expect(FROG_HEAD_RADII.x).toBeGreaterThan(FROG_HEAD_RADII.y);
    const center = frogHeadFrontPoint(0.02, 0);
    const side = frogHeadFrontPoint(0.02, 0.15);
    expect(center).not.toBeNull();
    expect(side).not.toBeNull();
    expect(center?.x ?? 0).toBeGreaterThan(side?.x ?? 0);
    expect(frogHeadFrontPoint(0.02, 0.3)).toBeNull();
    expect(frogHeadFrontPoint(0.2, 0)).toBeNull();
  });

  it("shapes the stingray disc with closed margins and a raised central body", () => {
    expect(stingrayOutline(1, 0).thick).toBeCloseTo(0, 5);
    expect(stingrayOutline(0, 1).thick).toBeCloseTo(0, 5);
    const centre = stingrayTopY(0.1, 0);
    expect(centre).toBeGreaterThan(stingrayTopY(0.1, 0.5));
    expect(stingrayTopY(0.1, 0.5)).toBeGreaterThan(stingrayTopY(0.1, 1.2));
    expect(stingrayTopY(0.1, -0.5)).toBeCloseTo(stingrayTopY(0.1, 0.5), 6);
  });

  it("turns side-view models to point along their path, mirrored when facing left", () => {
    expect(petHeadingRotation("axolotl", { facing: 1, pitch: 0.6 }, false)).toBeCloseTo(0.6, 5);
    expect(petHeadingRotation("frog", { facing: -1, pitch: 0.6 }, false)).toBeCloseTo(-0.6, 5);
    expect(petHeadingRotation("stingray", { facing: 1 }, false)).toBe(0);
    // Jellyfish swim bell-first; nobody is turned while being dragged
    expect(petHeadingRotation("jellyfish", { facing: 1, pitch: 0.6 }, false)).toBe(0);
    expect(petHeadingRotation("axolotl", { facing: 1, pitch: 0.6 }, true)).toBe(0);
  });

  it("maps a point of the rotated sprite back to the screen", () => {
    const center = { x: 100, y: 50 };
    const left = spritePointToScreen({ u: 0, v: 0.5 }, center, 200, 0);
    expect(left.x).toBeCloseTo(0, 5);
    expect(left.y).toBeCloseTo(50, 5);
    // Turned a quarter clockwise, the left edge ends up on top
    const turned = spritePointToScreen({ u: 0, v: 0.5 }, center, 200, Math.PI / 2);
    expect(turned.x).toBeCloseTo(100, 5);
    expect(turned.y).toBeCloseTo(-50, 5);
  });

  it("gives every rig a tail anchor behind (or below) the body", () => {
    const probe = new THREE.Vector3();
    for (const create of [createAxolotl3DRig, createFrog3DRig, createStingray3DRig]) {
      const rig = create();
      rig.update({ ...BASE_PARAMS_FOR_TAIL, state: { ...SAMPLE_STATE, facing: 1, tilt: 0 } });
      rig.root.rotation.set(0, 0, 0);
      rig.root.updateMatrixWorld(true);
      expect(rig.tailAnchor).toBeDefined();
      rig.tailAnchor?.getWorldPosition(probe);
      expect(probe.x).toBeLessThan(-0.3);
      rig.dispose();
    }
    const jelly = createJellyfish3DRig();
    jelly.update({ ...BASE_PARAMS_FOR_TAIL, state: SAMPLE_STATE });
    jelly.root.rotation.set(0, 0, 0);
    jelly.root.updateMatrixWorld(true);
    jelly.tailAnchor?.getWorldPosition(probe);
    expect(probe.y).toBeLessThan(-0.3);
    jelly.dispose();
  });

  it("builds, paints and animates every newer species, with its wake starting behind it", () => {
    const probe = new THREE.Vector3();
    const species = Object.keys(CRITTER_RIG_FACTORIES) as Array<keyof typeof CRITTER_RIG_FACTORIES>;
    expect(species).toHaveLength(8);
    for (const id of species) {
      const rig = CRITTER_RIG_FACTORIES[id]?.();
      expect(rig).toBeDefined();
      if (!rig) continue;
      rig.applyPalette(getSpeciesPalette(id, undefined));
      for (const special of [0, 0.5, 1]) {
        for (let f = 0; f < 5; f++) {
          rig.update({
            ...BASE_PARAMS_FOR_TAIL,
            timeSeconds: 1 + f * 0.033,
            specialIntensity: special,
            state: { ...SAMPLE_STATE, facing: 1, tilt: 0 },
          });
        }
      }
      rig.root.rotation.set(0, 0, 0);
      rig.root.updateMatrixWorld(true);
      rig.tailAnchor?.getWorldPosition(probe);
      expect(Number.isFinite(probe.x)).toBe(true);
      if (id === "seahorse") {
        // Upright: the wake leaves from the curled tail, below the head
        expect(probe.y).toBeLessThan(0);
      } else {
        expect(probe.x).toBeLessThan(-0.3);
      }
      rig.dispose();
    }
  });

  it("winds the seahorse tail tighter when it curls", () => {
    const loose = seahorseSpine(1, 0, 0);
    const tight = seahorseSpine(1, 1, 0);
    expect(loose.distanceTo(tight)).toBeGreaterThan(0.01);
    expect(seahorseSpine(0, 0, 0).y).toBeGreaterThan(seahorseSpine(1, 0, 0).y);
  });

  it("keeps the 3D offscreen size at 280 px for the default pet and grows it for bigger pets", () => {
    expect(offscreenSizeFor(168)).toBe(280);
    expect(offscreenSizeFor(84)).toBe(280);
    expect(offscreenSizeFor(336)).toBeGreaterThanOrEqual(560);
    expect(offscreenSizeFor(5000)).toBe(1024);
    expect(offscreenSizeFor(Number.NaN)).toBe(280);
  });

  it("gives the axolotl a fin that starts behind the gills and wraps the tail", () => {
    expect(axolotlDorsalFinHeight(0.2)).toBe(0);
    expect(axolotlDorsalFinHeight(0.5)).toBeGreaterThan(0);
    expect(axolotlDorsalFinHeight(0.8)).toBeGreaterThan(axolotlDorsalFinHeight(0.5));
    expect(axolotlDorsalFinHeight(1)).toBe(0);
    expect(axolotlVentralFinHeight(0.5)).toBe(0);
    expect(axolotlVentralFinHeight(0.8)).toBeGreaterThan(0);
    // Smooth onset where the tail starts: no kink
    expect(Math.abs(axolotlDorsalFinHeight(0.625) - axolotlDorsalFinHeight(0.615))).toBeLessThan(
      0.005,
    );
  });

  it("maps a point on the axolotl torso back to its body ring, so the legs can ride on it", () => {
    expect(axolotlBodyTAtX(0.78)).toBeCloseTo(0, 5);
    expect(axolotlBodyTAtX(0.26)).toBeCloseTo(0.3, 5);
    expect(axolotlBodyTAtX(-1.36)).toBeCloseTo(1, 5);
    const front = axolotlBodyTAtX(0.11);
    const back = axolotlBodyTAtX(-0.42);
    expect(front).toBeGreaterThan(0.3);
    expect(back).toBeGreaterThan(front);
  });

  it("puts the toy-style scale rings only on the axolotl tail", () => {
    for (let t = 0; t <= 0.62; t += 0.01) {
      expect(axolotlTailScale(t)).toBe(0);
    }
    let rings = 0;
    let prev = 0;
    for (let t = 0.62; t <= 1; t += 0.002) {
      const w = axolotlTailScale(t);
      if (w > 0.9 && prev <= 0.9) rings++;
      prev = w;
    }
    expect(rings).toBeGreaterThanOrEqual(4);
  });

  it("drives the frog breaststroke: fast kick, glide extended, slow recovery", () => {
    expect(frogKickExtension(0)).toBeCloseTo(0, 5);
    expect(frogKickExtension(0.09)).toBeGreaterThan(0.4);
    expect(frogKickExtension(0.3)).toBe(1);
    expect(frogKickExtension(0.75)).toBeGreaterThan(0.2);
    expect(frogKickExtension(0.75)).toBeLessThan(0.8);
    expect(frogKickExtension(1.3)).toBe(frogKickExtension(0.3));
    expect(frogKickExtension(-0.7)).toBeCloseTo(frogKickExtension(0.3), 5);
  });
});

import { describe, expect, it } from "vitest";
import type { PetMotionState } from "../../../core/motion/index.ts";
import { getSpeciesPalette } from "../../../core/species/index.ts";
import { createAxolotl3DRig } from "../axolotl3d.ts";
import { createJellyfish3DRig } from "../jellyfish3d.ts";
import { createStingray3DRig } from "../stingray3d.ts";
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

describe("3D pet rigs and color parsing", () => {
  it("parses hex and rgba CSS palette strings cleanly", () => {
    const hex = parseCssColor("#f9a8d4");
    expect(hex.alpha).toBe(1);
    expect(hex.color.r).toBeGreaterThan(0.9);

    const rgba = parseCssColor("rgba(103, 232, 249, 0.78)");
    expect(rgba.alpha).toBeCloseTo(0.78, 2);
    expect(rgba.color.b).toBeGreaterThan(0.9);
  });

  it("updates axolotl, stingray, and jellyfish 3D rigs across palettes and expressions without error", () => {
    const rigs = [
      { species: "axolotl" as const, rig: createAxolotl3DRig(), variant: "mint" },
      { species: "stingray" as const, rig: createStingray3DRig(), variant: "coral" },
      { species: "jellyfish" as const, rig: createJellyfish3DRig(), variant: "amethyst" },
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
        palette,
      });
      expect(item.rig.root.children.length).toBeGreaterThan(0);
      item.rig.dispose();
    }
  });
});

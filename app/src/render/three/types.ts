import * as THREE from "three";
import type { PetMotionState } from "../../core/motion/index.ts";
import type { SpeciesColorPalette } from "../../core/species/index.ts";
import type { PetRenderExpression } from "../types.ts";

export interface ThreePetUpdateParams {
  state: PetMotionState;
  timeSeconds: number;
  expression: PetRenderExpression;
  isDragging: boolean;
  isEating: boolean;
  isPerching: boolean;
  grumpyIntensity: number;
  yawnIntensity: number;
  edgeClingIntensity: number;
  glideIntensity: number;
  spinAngleRad: number;
  bioluminescenceIntensity: number;
  shockIntensity: number;
  hopIntensity?: number | undefined;
  croakIntensity?: number | undefined;
  /** Exclusive move of the newer species (0..1): puff up, spout, ink cloud, ... */
  specialIntensity?: number | undefined;
  colorVariant?: string | undefined;
  palette: SpeciesColorPalette;
}

export interface ThreePetRig {
  readonly root: THREE.Group;
  /** Point at the tip of the tail (kept up to date by `update`): where the swim wake starts */
  readonly tailAnchor?: THREE.Object3D;
  applyPalette(palette: SpeciesColorPalette): void;
  update(params: ThreePetUpdateParams): void;
  dispose(): void;
}

export function parseCssColor(css: string): { color: THREE.Color; alpha: number } {
  const trimmed = css.trim();
  const rgbaMatch = trimmed.match(
    /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d+(?:\.\d+)?))?\s*\)$/i,
  );
  if (rgbaMatch) {
    const r = Math.min(255, Math.max(0, Number(rgbaMatch[1]))) / 255;
    const g = Math.min(255, Math.max(0, Number(rgbaMatch[2]))) / 255;
    const b = Math.min(255, Math.max(0, Number(rgbaMatch[3]))) / 255;
    const alpha = rgbaMatch[4] !== undefined ? Math.min(1, Math.max(0, Number(rgbaMatch[4]))) : 1;
    return { color: new THREE.Color(r, g, b), alpha };
  }

  try {
    return { color: new THREE.Color(trimmed), alpha: 1 };
  } catch {
    return { color: new THREE.Color(0xf9a8d4), alpha: 1 };
  }
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      obj.geometry.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) {
        for (const m of mat) {
          m.dispose();
        }
      } else if (mat) {
        mat.dispose();
      }
    }
  });
}

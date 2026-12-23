import type { PetMotionState } from "../core/motion/index.ts";
import { getSpeciesPalette } from "../core/species/index.ts";
import type { PetSpecies } from "../core/storage/petProfile.ts";
import { renderPet3DToCanvas2D } from "./three/threePetEngine.ts";
import type { PetRenderOptions } from "./types.ts";

/** On-screen size of each newer species at 100%, in pixels (whales a bit bigger) */
const CRITTER_DRAW_SIZE: Partial<Record<PetSpecies, number>> = {
  fish: 168,
  pufferfish: 160,
  turtle: 176,
  octopus: 168,
  seahorse: 168,
  penguin: 168,
  otter: 180,
  whale: 190,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Renders one of the species added after the MVP: the 3D rig when WebGL is available,
 * otherwise a simple round 2D placeholder in the pet's colours.
 */
export function renderCritter(
  ctx: CanvasRenderingContext2D,
  species: PetSpecies,
  state: PetMotionState,
  options: PetRenderOptions = {},
): void {
  const alpha = clamp(options.visibilityAlpha ?? 1, 0, 1);
  if (alpha <= 0.01) {
    return;
  }
  const palette = getSpeciesPalette(species, options.colorVariant);
  const scale = options.scale ?? 1;
  const timeSeconds = options.timeSeconds ?? state.phase * 0.25;
  const isDragging = options.isDragging ?? false;
  const drawn = renderPet3DToCanvas2D(
    ctx,
    species,
    {
      state,
      timeSeconds,
      expression: options.expression ?? "neutral",
      isDragging,
      isEating: options.isEating ?? false,
      isPerching: (options.isPerching ?? false) && !isDragging,
      grumpyIntensity: options.grumpyIntensity ?? 0,
      yawnIntensity: 0,
      edgeClingIntensity: 0,
      glideIntensity: 0,
      spinAngleRad: 0,
      bioluminescenceIntensity: 0,
      shockIntensity: 0,
      specialIntensity: clamp(options.specialIntensity ?? 0, 0, 1),
      colorVariant: options.colorVariant,
      palette,
    },
    { x: state.x, y: state.y, drawSize: (CRITTER_DRAW_SIZE[species] ?? 168) * scale, alpha },
  );
  if (drawn) {
    return;
  }

  // 2D fallback when WebGL is unavailable
  const facing = state.facing >= 0 ? 1 : -1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(state.x, state.y);
  ctx.scale(facing * scale, scale);
  ctx.beginPath();
  ctx.ellipse(0, 0, 32, 22, 0, 0, Math.PI * 2);
  ctx.fillStyle = palette.body;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = palette.outline;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(4, 8, 20, 10, 0, 0, Math.PI * 2);
  ctx.fillStyle = palette.belly;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(16, -4, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = palette.eye;
  ctx.fill();
  ctx.restore();
}

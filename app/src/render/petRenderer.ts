import type { PetMotionState } from "../core/motion/index.ts";
import type { PetSpecies } from "../core/storage/petProfile.ts";
import { renderAxolotl } from "./axolotl.ts";
import { renderCritter } from "./critters.ts";
import { renderFrog } from "./frog.ts";
import { renderJellyfish } from "./jellyfish.ts";
import { renderStingray } from "./stingray.ts";
import type { PetRenderOptions } from "./types.ts";

export function renderPet(
  ctx: CanvasRenderingContext2D,
  species: PetSpecies,
  state: PetMotionState,
  options: PetRenderOptions = {},
): void {
  switch (species) {
    case "stingray":
      renderStingray(ctx, state, options);
      break;
    case "jellyfish":
      renderJellyfish(ctx, state, options);
      break;
    case "frog":
      renderFrog(ctx, state, options);
      break;
    case "axolotl":
      renderAxolotl(ctx, state, options);
      break;
    default:
      renderCritter(ctx, species, state, options);
      break;
  }
}

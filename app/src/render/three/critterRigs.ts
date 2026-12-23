import type { PetSpecies } from "../../core/storage/petProfile.ts";
import { createFish3DRig } from "./fish3d.ts";
import { createOctopus3DRig } from "./octopus3d.ts";
import { createOtter3DRig } from "./otter3d.ts";
import { createPenguin3DRig } from "./penguin3d.ts";
import { createPufferfish3DRig } from "./pufferfish3d.ts";
import { createSeahorse3DRig } from "./seahorse3d.ts";
import { createTurtle3DRig } from "./turtle3d.ts";
import type { ThreePetRig } from "./types.ts";
import { createWhale3DRig } from "./whale3d.ts";

/** Rig factories of the species added after the MVP, built from `critterKit.ts` */
export const CRITTER_RIG_FACTORIES: Partial<Record<PetSpecies, () => ThreePetRig>> = {
  fish: createFish3DRig,
  pufferfish: createPufferfish3DRig,
  turtle: createTurtle3DRig,
  octopus: createOctopus3DRig,
  seahorse: createSeahorse3DRig,
  penguin: createPenguin3DRig,
  otter: createOtter3DRig,
  whale: createWhale3DRig,
};

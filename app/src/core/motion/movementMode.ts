import type { MischiefKind } from "../mischief/types.ts";
import type { MovementMode } from "../storage/petProfile.ts";

/**
 * Where the pet may roam on its own:
 * - `full`: anywhere on the screen
 * - `edges`: walks along the screen borders without crossing the middle
 * - `corner`: a small box in the screen corner closest to where the user left it
 * - `anchor`: stays where the user left it, only bobbing in place
 */
export type MovementRegion = "full" | "edges" | "corner" | "anchor";

export interface MovementModeProfile {
  mode: MovementMode;
  labelPtBr: string;
  descriptionPtBr: string;
  region: MovementRegion;
  /** Multiplies the autonomous swim speed */
  speedScale: number;
  /** Multiplies how long the pet stays floating between swims */
  floatScale: number;
  /** Multiplies the push away from the screen borders (edge modes want to stay close) */
  borderAvoidanceScale: number;
  /** Whether the pet may wander to a screen edge to peek on its own */
  allowEdgePeek: boolean;
  /** Mischief kinds still allowed in this mode; the rest are skipped */
  allowedMischief: ReadonlySet<MischiefKind>;
}

const ALL_MISCHIEF: ReadonlySet<MischiefKind> = new Set<MischiefKind>([
  "chase_cursor",
  "cross_front_bubbles",
  "edge_peek",
  "window_perch",
  "needy_bubble",
  "summoned",
]);

/** Ordered from the mode that gets in the way the most to the one that gets in the way the least */
export const MOVEMENT_MODE_PROFILES: readonly MovementModeProfile[] = Object.freeze([
  Object.freeze({
    mode: "explorer",
    labelPtBr: "Explorador",
    descriptionPtBr: "Nada pela tela toda e faz todas as travessuras",
    region: "full",
    speedScale: 1,
    floatScale: 1,
    borderAvoidanceScale: 1,
    allowEdgePeek: true,
    allowedMischief: ALL_MISCHIEF,
  }),
  Object.freeze({
    mode: "relaxed",
    labelPtBr: "Tranquilo",
    descriptionPtBr: "Tela toda, mais devagar e parando mais; não persegue o mouse",
    region: "full",
    speedScale: 0.6,
    floatScale: 2.6,
    borderAvoidanceScale: 1,
    allowEdgePeek: true,
    allowedMischief: new Set<MischiefKind>([
      "edge_peek",
      "window_perch",
      "needy_bubble",
      "summoned",
    ]),
  }),
  Object.freeze({
    mode: "edges",
    labelPtBr: "Pelas bordas",
    descriptionPtBr: "Só passeia pelas beiradas da tela, longe do meio",
    region: "edges",
    speedScale: 0.6,
    floatScale: 1.8,
    borderAvoidanceScale: 0.2,
    allowEdgePeek: true,
    allowedMischief: new Set<MischiefKind>(["edge_peek", "needy_bubble", "summoned"]),
  }),
  Object.freeze({
    mode: "corner",
    labelPtBr: "Cantinho",
    descriptionPtBr: "Fica num canto da tela; arraste o pet para trocar de canto",
    region: "corner",
    speedScale: 0.45,
    floatScale: 2.6,
    borderAvoidanceScale: 0.2,
    allowEdgePeek: false,
    allowedMischief: new Set<MischiefKind>(["needy_bubble", "summoned"]),
  }),
  Object.freeze({
    mode: "still",
    labelPtBr: "Quietinho",
    descriptionPtBr: "Fica parado onde você deixar, só boiando",
    region: "anchor",
    speedScale: 0.35,
    floatScale: 3,
    borderAvoidanceScale: 0,
    allowEdgePeek: false,
    allowedMischief: new Set<MischiefKind>(["needy_bubble", "summoned"]),
  }),
] satisfies MovementModeProfile[]);

export function getMovementModeProfile(mode: MovementMode | undefined): MovementModeProfile {
  return (
    MOVEMENT_MODE_PROFILES.find((profile) => profile.mode === mode) ??
    (MOVEMENT_MODE_PROFILES[0] as MovementModeProfile)
  );
}

/** Whether a mischief event of this kind may run (and move the pet) in the given mode */
export function movementModeAllowsMischief(
  mode: MovementMode | undefined,
  kind: MischiefKind,
): boolean {
  return getMovementModeProfile(mode).allowedMischief.has(kind);
}

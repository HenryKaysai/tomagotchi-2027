import * as THREE from "three";
import type { PetSpecies } from "../../core/storage/petProfile.ts";
import { createAxolotl3DRig } from "./axolotl3d.ts";
import { CRITTER_RIG_FACTORIES } from "./critterRigs.ts";
import { createFrog3DRig } from "./frog3d.ts";
import { createJellyfish3DRig } from "./jellyfish3d.ts";
import { createStingray3DRig } from "./stingray3d.ts";
import type { ThreePetRig, ThreePetUpdateParams } from "./types.ts";

const OFFSCREEN_SIZE = 280;
const MAX_OFFSCREEN_SIZE = 1024;
/** Offscreen pixels per drawn pixel at the default pet size (280 px for a 168 px pet) */
const OFFSCREEN_PER_DRAW_PIXEL = OFFSCREEN_SIZE / 168;

/**
 * Offscreen render size for a pet drawn `drawSize` pixels wide: the default size keeps the
 * original 280 px, bigger pets get proportionally more pixels so they stay sharp.
 */
export function offscreenSizeFor(drawSize: number): number {
  if (!Number.isFinite(drawSize) || drawSize <= 0) {
    return OFFSCREEN_SIZE;
  }
  const wanted = Math.ceil((drawSize * OFFSCREEN_PER_DRAW_PIXEL) / 8) * 8;
  return Math.min(MAX_OFFSCREEN_SIZE, Math.max(OFFSCREEN_SIZE, wanted));
}

class ThreePetRendererEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private lastTailUv: { u: number; v: number } | null = null;
  private readonly rigs = new Map<PetSpecies, ThreePetRig>();
  private resolution = OFFSCREEN_SIZE;

  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = OFFSCREEN_SIZE;
    this.canvas.height = OFFSCREEN_SIZE;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.setSize(OFFSCREEN_SIZE, OFFSCREEN_SIZE, false);
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(31, 1, 0.1, 40);
    this.camera.position.set(0, 0.35, 7.6);
    this.camera.lookAt(0, 0, 0);

    // 3-point studio lighting: low ambient so shapes keep volume, warm key, cool fill and a
    // bright rim that separates the pet from any desktop background
    const hemi = new THREE.HemisphereLight(0xffffff, 0x475569, 0.62);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.1);
    keyLight.position.set(3.5, 5.5, 5.2);
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.45);
    fillLight.position.set(-4.0, -2.5, 4.2);
    this.scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 1.5);
    rimLight.position.set(-2.5, 3.8, -5.0);
    this.scene.add(rimLight);
  }

  private getOrCreateRig(species: PetSpecies): ThreePetRig {
    const existing = this.rigs.get(species);
    if (existing) {
      return existing;
    }

    let rig: ThreePetRig;
    switch (species) {
      case "stingray":
        rig = createStingray3DRig();
        break;
      case "jellyfish":
        rig = createJellyfish3DRig();
        break;
      case "frog":
        rig = createFrog3DRig();
        break;
      default:
        rig = CRITTER_RIG_FACTORIES[species]?.() ?? createAxolotl3DRig();
        break;
    }

    rig.root.visible = false;
    this.scene.add(rig.root);
    this.rigs.set(species, rig);
    return rig;
  }

  /** Resizes the offscreen target when the pet size changes enough to matter */
  ensureResolution(size: number): void {
    if (size === this.resolution) {
      return;
    }
    this.resolution = size;
    this.renderer.setSize(size, size, false);
  }

  renderSpecies(species: PetSpecies, params: ThreePetUpdateParams): HTMLCanvasElement {
    for (const [key, rig] of this.rigs) {
      rig.root.visible = key === species;
    }

    const activeRig = this.getOrCreateRig(species);
    activeRig.root.visible = true;
    activeRig.applyPalette(params.palette);
    activeRig.update(params);

    this.renderer.render(this.scene, this.camera);
    this.lastTailUv = this.projectTail(activeRig);
    return this.canvas;
  }

  /** Where the tail tip of the last rendered pet landed, as 0..1 coordinates on the canvas */
  getLastTailUv(): { u: number; v: number } | null {
    return this.lastTailUv;
  }

  private projectTail(rig: ThreePetRig): { u: number; v: number } | null {
    if (!rig.tailAnchor) {
      return null;
    }
    const ndc = rig.tailAnchor.getWorldPosition(new THREE.Vector3()).project(this.camera);
    if (!Number.isFinite(ndc.x) || !Number.isFinite(ndc.y)) {
      return null;
    }
    return { u: (ndc.x + 1) / 2, v: (1 - ndc.y) / 2 };
  }
}

let engineInstance: ThreePetRendererEngine | null | undefined;

function getThreeEngine(): ThreePetRendererEngine | null {
  if (engineInstance !== undefined) {
    return engineInstance;
  }

  if (typeof document === "undefined" || typeof WebGLRenderingContext === "undefined") {
    engineInstance = null;
    return null;
  }

  try {
    engineInstance = new ThreePetRendererEngine();
  } catch {
    engineInstance = null;
  }

  return engineInstance;
}

let lastTailPoint: { x: number; y: number } | null = null;

/**
 * Screen position of the tail tip of the pet drawn by the last `renderPet3DToCanvas2D` call,
 * or null when it was not drawn in 3D (or the rig has no tail anchor).
 */
export function getLastPetTailPoint(): { x: number; y: number } | null {
  return lastTailPoint;
}

/**
 * Screen rotation that makes a side-view model point along its path: `facing` mirrors the
 * model left/right, so the same pitch turns the other way when it faces left. Jellyfish swim
 * bell-first and keep their own gentle tilt instead.
 */
export function petHeadingRotation(
  species: PetSpecies,
  state: { facing: number; pitch?: number },
  isDragging: boolean,
): number {
  // Jellyfish and seahorses swim upright and keep their own gentle tilt
  if (species === "jellyfish" || species === "seahorse" || isDragging) {
    return 0;
  }
  const facing = Math.max(-1, Math.min(1, state.facing));
  return facing * (state.pitch ?? 0);
}

/** Maps a 0..1 point on the offscreen canvas to the screen, for a sprite drawn rotated */
export function spritePointToScreen(
  uv: { u: number; v: number },
  center: { x: number; y: number },
  drawSize: number,
  rotation: number,
): { x: number; y: number } {
  const lx = (uv.u - 0.5) * drawSize;
  const ly = (uv.v - 0.5) * drawSize;
  const c = Math.cos(rotation);
  const s = Math.sin(rotation);
  return { x: center.x + lx * c - ly * s, y: center.y + lx * s + ly * c };
}

export function renderPet3DToCanvas2D(
  ctx: CanvasRenderingContext2D,
  species: PetSpecies,
  params: ThreePetUpdateParams,
  options: {
    x: number;
    y: number;
    drawSize: number;
    alpha: number;
  },
): boolean {
  lastTailPoint = null;
  const engine = getThreeEngine();
  if (!engine) {
    return false;
  }

  // The whole sprite turns to point along the path; the rig then must not tilt on its own
  const rotation = petHeadingRotation(species, params.state, params.isDragging);
  const rigParams =
    species === "jellyfish" || species === "seahorse"
      ? params
      : { ...params, state: { ...params.state, tilt: 0 } };

  engine.ensureResolution(offscreenSizeFor(options.drawSize));
  const glCanvas = engine.renderSpecies(species, rigParams);
  const half = options.drawSize * 0.5;

  ctx.save();
  ctx.globalAlpha = options.alpha;
  ctx.translate(options.x, options.y);
  ctx.rotate(rotation);
  ctx.drawImage(glCanvas, -half, -half, options.drawSize, options.drawSize);
  ctx.restore();

  const tailUv = engine.getLastTailUv();
  lastTailPoint = tailUv ? spritePointToScreen(tailUv, options, options.drawSize, rotation) : null;
  return true;
}

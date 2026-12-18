import * as THREE from "three";
import type { PetSpecies } from "../../core/storage/petProfile.ts";
import { createAxolotl3DRig } from "./axolotl3d.ts";
import { createJellyfish3DRig } from "./jellyfish3d.ts";
import { createStingray3DRig } from "./stingray3d.ts";
import type { ThreePetRig, ThreePetUpdateParams } from "./types.ts";

const OFFSCREEN_SIZE = 280;

class ThreePetRendererEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly rigs = new Map<PetSpecies, ThreePetRig>();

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

    // 3-point soft toy/aquatic studio lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0x94a3b8, 1.25);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.2);
    keyLight.position.set(3.5, 5.5, 5.2);
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.55);
    fillLight.position.set(-4.0, -2.5, 4.2);
    this.scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.85);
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
      default:
        rig = createAxolotl3DRig();
        break;
    }

    rig.root.visible = false;
    this.scene.add(rig.root);
    this.rigs.set(species, rig);
    return rig;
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
    return this.canvas;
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
  const engine = getThreeEngine();
  if (!engine) {
    return false;
  }

  const glCanvas = engine.renderSpecies(species, params);
  const half = options.drawSize * 0.5;

  ctx.save();
  ctx.globalAlpha = options.alpha;
  ctx.drawImage(glCanvas, options.x - half, options.y - half, options.drawSize, options.drawSize);
  ctx.restore();
  return true;
}

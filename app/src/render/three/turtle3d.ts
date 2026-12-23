import * as THREE from "three";
import type { SpeciesColorPalette } from "../../core/species/index.ts";
import {
  createBlush,
  createCritterMaterials,
  createDotEye,
  createSmile,
  critterSpeedRatio,
  ellipsoidPoint,
  eyesClosedAmount,
  orientCritter,
  paintCritterMaterials,
  SwimClock,
  smooth01,
  spherePoints,
  spotMask,
  ToneEllipsoid,
} from "./critterKit.ts";
import { clamp, disposeObjectTree, type ThreePetRig, type ThreePetUpdateParams } from "./types.ts";

const MODEL_SCALE = 1.35;
const SHELL_RADII = new THREE.Vector3(0.56, 0.3, 0.46);
const HEAD_RADII = new THREE.Vector3(0.2, 0.165, 0.165);
const HEAD_OUT = new THREE.Vector3(0.74, 0.04, 0);
const HEAD_IN = new THREE.Vector3(0.44, 0, 0);

/** Scute (plate) centres on the shell, as unit-sphere directions */
const SCUTE_CENTERS: THREE.Vector3[] = (() => {
  const centers: THREE.Vector3[] = [];
  // Five vertebral plates along the spine
  for (let i = 0; i < 5; i++) {
    const x = -0.62 + i * 0.31;
    centers.push(new THREE.Vector3(x, 1, 0).normalize());
  }
  // Four costal plates on each side
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = -0.55 + i * 0.37;
      centers.push(new THREE.Vector3(x, 0.75, side * 0.85).normalize());
    }
  }
  // Ring of small marginal plates along the rim
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    centers.push(new THREE.Vector3(Math.cos(a), 0.12, Math.sin(a)).normalize());
  }
  return centers;
})();

/** Distance to the nearest plate centre and how close the point is to a seam (0..1) */
export function turtleScute(dir: THREE.Vector3): { center: number; seam: number } {
  let best = -2;
  let second = -2;
  for (const c of SCUTE_CENTERS) {
    const d = dir.dot(c);
    if (d > best) {
      second = best;
      best = d;
    } else if (d > second) {
      second = d;
    }
  }
  const gap = Math.acos(clamp(second, -1, 1)) - Math.acos(clamp(best, -1, 1));
  return { center: Math.acos(clamp(best, -1, 1)), seam: smooth01((0.03 - gap) / 0.015) };
}

/**
 * Little sea turtle: a domed shell with real scute plates (vertebral, costal and marginal) and
 * a raised rim, pale plastron, a big round spotted head, long wing-like front flippers that row
 * together and small back flippers. Its exclusive move tucks the head and flippers into the shell.
 */
export function createTurtle3DRig(): ThreePetRig {
  const root = new THREE.Group();
  root.scale.setScalar(MODEL_SCALE);
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);
  const mats = createCritterMaterials();
  const shellMat = mats.skin.clone();
  shellMat.roughness = 0.55;
  shellMat.clearcoat = 0.25;
  shellMat.emissiveIntensity = 0.1;
  const headMat = mats.skin.clone();
  const limbMat = mats.skin.clone();

  const shell = new ToneEllipsoid(
    shellMat,
    SHELL_RADII,
    () => 0,
    () => 0,
    [72, 44],
    (p, d) => {
      // Flat plastron, a slightly peaked dome and a narrower rear
      if (d.y < 0) p.y *= 0.42;
      else p.y *= 1 + Math.max(0, d.y - 0.6) * 0.15;
      if (d.x < 0) p.z *= 1 + d.x * 0.12;
    },
  );
  bodyRoot.add(shell.mesh);

  // Raised rim around the shell edge
  const rimGeo = new THREE.TorusGeometry(1, 0.045, 10, 64);
  rimGeo.rotateX(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, mats.accent);
  rim.scale.set(SHELL_RADII.x * 0.99, 1, SHELL_RADII.z * 0.99);
  rim.position.y = 0.01;
  bodyRoot.add(rim);

  // Head on a short neck
  const headGroup = new THREE.Group();
  headGroup.position.copy(HEAD_OUT);
  bodyRoot.add(headGroup);
  const headSpots = spherePoints(34).filter((d) => d.y > -0.1 && d.x < 0.55);
  const head = new ToneEllipsoid(
    headMat,
    HEAD_RADII,
    () => 0,
    () => 0,
    [36, 26],
    (p, d) => {
      // Gently pointed beak
      if (d.x > 0.5) p.x += (d.x - 0.5) * 0.05 * smooth01((0.2 - d.y) / 0.6);
    },
  );
  headGroup.add(head.mesh);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.12, 0.28, 16), mats.body);
  neck.rotation.z = Math.PI / 2;
  neck.position.set(-0.17, -0.03, 0);
  headGroup.add(neck);

  const eyes: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const { point, normal } = ellipsoidPoint(
      new THREE.Vector3(),
      HEAD_RADII,
      new THREE.Vector3(0.62, 0.32, side * 0.72),
    );
    const eye = createDotEye(mats, 0.046, normal);
    eye.position.copy(point).addScaledVector(normal, 0.01);
    headGroup.add(eye);
    eyes.push(eye);
    const cheek = ellipsoidPoint(
      new THREE.Vector3(),
      HEAD_RADII,
      new THREE.Vector3(0.62, -0.15, side * 0.74),
    );
    headGroup.add(createBlush(mats, 0.034, cheek.point, cheek.normal));
  }
  const smilePoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const u = (i / 10) * 2 - 1;
    const p = ellipsoidPoint(
      new THREE.Vector3(),
      HEAD_RADII,
      new THREE.Vector3(1, -0.3 - (1 - u * u) * 0.1 + u * u * 0.08, u * 0.55),
    );
    smilePoints.push(p.point.addScaledVector(p.normal, 0.004));
  }
  headGroup.add(createSmile(mats, smilePoints, 0.007));

  // Flippers: flattened, tapering, gently curved back, with spots
  const flipperSpots = spherePoints(26);
  const makeFlipper = (length: number, width: number, sweep: number) => {
    const flipper = new ToneEllipsoid(
      limbMat,
      new THREE.Vector3(length, 0.04, width),
      () => 0,
      () => 0,
      [28, 14],
      (p, d) => {
        // Root at +x, tip at -x: narrower toward the tip, swept back
        const t = (1 - d.x) / 2;
        p.z *= 1 - t * 0.55;
        p.z += t * t * sweep;
        p.y *= 1 - t * 0.5;
      },
    );
    flipper.mesh.position.x = -length;
    return flipper;
  };
  const flippers: ToneEllipsoid[] = [];
  const frontFlippers: THREE.Group[] = [];
  const backFlippers: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const front = new THREE.Group();
    front.position.set(0.3, -0.05, side * SHELL_RADII.z * 0.8);
    const fArm = new THREE.Group();
    fArm.rotation.y = side * 1.2;
    const f = makeFlipper(0.24, 0.1, -side * 0.1);
    fArm.add(f.mesh);
    front.add(fArm);
    bodyRoot.add(front);
    frontFlippers.push(front);
    flippers.push(f);

    const back = new THREE.Group();
    back.position.set(-0.4, -0.05, side * SHELL_RADII.z * 0.6);
    const bArm = new THREE.Group();
    bArm.rotation.y = side * 2.3;
    const b = makeFlipper(0.12, 0.08, 0);
    bArm.add(b.mesh);
    back.add(bArm);
    bodyRoot.add(back);
    backFlippers.push(back);
    flippers.push(b);
  }
  const tailNub = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 12), mats.body);
  tailNub.rotation.z = Math.PI / 2;
  tailNub.position.set(-SHELL_RADII.x - 0.02, -0.04, 0);
  bodyRoot.add(tailNub);

  const tailAnchor = new THREE.Object3D();
  tailAnchor.position.set(-SHELL_RADII.x - 0.1, -0.04, 0);
  bodyRoot.add(tailAnchor);

  const clock = new SwimClock();
  let appliedKey = "";

  return {
    root,
    tailAnchor,
    applyPalette(palette: SpeciesColorPalette): void {
      const key = `${palette.body}|${palette.accent}|${palette.belly}`;
      if (key === appliedKey) return;
      appliedKey = key;
      const c = paintCritterMaterials(mats, palette);
      const plate = c.accent.clone();
      const plateLight = c.accent.clone().lerp(c.belly, 0.5);
      const seam = c.accentTip.clone().lerp(c.outline, 0.6);
      const plastron = c.belly.clone().lerp(new THREE.Color(0xfef3c7), 0.4);
      shell.paintFn((d, out) => {
        const { center, seam: s } = turtleScute(d);
        // Each plate lighter in its middle, with faint growth rings
        out.copy(plateLight).lerp(plate, smooth01(center / 0.3));
        out.lerp(seam, s * 0.9);
        out.lerp(plastron, smooth01((0.02 - d.y) / 0.12));
      });
      mats.accent.color.copy(c.accent).lerp(c.belly, 0.25);
      const spot = c.shade.clone().lerp(c.outline, 0.2);
      head.paintFn((d, out) => {
        out.copy(c.body).lerp(c.belly, smooth01((-d.y - 0.05) / 0.5) * 0.8);
        out.lerp(spot, spotMask(d, headSpots, 0.035) * 0.55);
      });
      for (const f of flippers) {
        f.paintFn((d, out) => {
          out.copy(c.body).lerp(c.belly, smooth01(-d.y / 0.5) * 0.6);
          out.lerp(spot, spotMask(d, flipperSpots, 0.06) * 0.5 * smooth01((d.y + 0.2) / 0.4));
        });
      }
      limbMat.color.setRGB(1, 1, 1);
    },
    update(params: ThreePetUpdateParams): void {
      const hide = smooth01(clamp(params.specialIntensity ?? 0, 0, 1) * 1.5);
      clock.step(params.timeSeconds, critterSpeedRatio(params), 0.35, 0.55);
      const phase = clock.phase;
      const speed = clock.speed;
      orientCritter(root, params, { yawBias: 0.55, pitchX: 0.4 });
      bodyRoot.position.y = Math.sin(phase * 0.5) * 0.04;
      bodyRoot.rotation.z = Math.sin(phase) * 0.03;

      // Head pulls in when shy, looks around otherwise
      headGroup.position.lerpVectors(HEAD_OUT, HEAD_IN, hide);
      headGroup.scale.setScalar(1 - hide * 0.4);
      headGroup.rotation.y = Math.sin(params.timeSeconds * 0.6) * 0.18 * (1 - hide);
      headGroup.rotation.z = Math.sin(phase * 0.5) * 0.06 + 0.06;

      // Front flippers row together like wings; back flippers steer
      const stroke = Math.sin(phase);
      const tuck = 1 - hide * 0.9;
      frontFlippers.forEach((f, i) => {
        const side = i === 0 ? -1 : 1;
        f.rotation.x = side * stroke * (0.4 + speed * 0.3) * tuck;
        f.rotation.y = side * (Math.cos(phase) * 0.3 * tuck - hide * 0.9);
        f.scale.setScalar(1 - hide * 0.55);
      });
      backFlippers.forEach((f, i) => {
        const side = i === 0 ? -1 : 1;
        f.rotation.x = side * Math.sin(phase + 1) * 0.22 * tuck;
        f.scale.setScalar(1 - hide * 0.55);
      });

      const closed = Math.max(eyesClosedAmount(params), hide * 0.85);
      for (const eye of eyes) eye.scale.y = 1 - closed * 0.85;
    },
    dispose(): void {
      rimGeo.dispose();
      disposeObjectTree(root);
    },
  };
}

import * as THREE from "three";
import type { SpeciesColorPalette } from "../../core/species/index.ts";
import {
  createBlush,
  createCritterMaterials,
  createDotEye,
  createPaddle,
  critterSpeedRatio,
  ellipsoidPoint,
  eyesClosedAmount,
  orientCritter,
  paintCritterMaterials,
  SwimClock,
  smooth01,
  smoothOutline,
  ToneEllipsoid,
} from "./critterKit.ts";
import { clamp, disposeObjectTree, type ThreePetRig, type ThreePetUpdateParams } from "./types.ts";

const MODEL_SCALE = 1.4;
const BODY_CENTER = new THREE.Vector3(-0.1, 0, 0);
const BODY_RADII = new THREE.Vector3(0.46, 0.31, 0.31);
const HEAD_CENTER = new THREE.Vector3(0.36, 0.07, 0);
const HEAD_RADII = new THREE.Vector3(0.27, 0.25, 0.25);
/** Body rolled a little so the white belly faces the viewer while swimming */
const BELLY_ROLL = -0.55;

/**
 * Swimming penguin, chibi style: big round head with a white face and white rings around the
 * eyes, a two-part beak, a plump torpedo body with a white front, paddle-shaped flippers, webbed
 * feet and a tiny tail. Its exclusive move is a happy burst of fast flipper flapping.
 */
export function createPenguin3DRig(): ThreePetRig {
  const root = new THREE.Group();
  root.scale.setScalar(MODEL_SCALE);
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);
  const mats = createCritterMaterials();
  const headMat = mats.skin.clone();

  const body = new ToneEllipsoid(
    mats.skin,
    BODY_RADII,
    () => 0,
    () => 0,
    [48, 32],
    (p, d) => {
      const taper = 1 - smooth01((-d.x - 0.25) / 0.75) * 0.4;
      p.y *= taper;
      p.z *= taper;
    },
  );
  body.mesh.position.copy(BODY_CENTER);
  bodyRoot.add(body.mesh);

  const head = new ToneEllipsoid(
    headMat,
    HEAD_RADII,
    () => 0,
    () => 0,
    [40, 30],
  );
  head.mesh.position.copy(HEAD_CENTER);
  bodyRoot.add(head.mesh);

  // Two-part beak
  const beakTop = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 14), mats.accent);
  beakTop.rotation.z = -Math.PI / 2;
  beakTop.scale.set(1, 1, 0.85);
  beakTop.position.set(HEAD_CENTER.x + HEAD_RADII.x + 0.05, HEAD_CENTER.y - 0.02, 0);
  bodyRoot.add(beakTop);
  const beakBottom = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.11, 12), mats.accent);
  beakBottom.rotation.z = -Math.PI / 2;
  beakBottom.scale.set(1, 1, 0.8);
  beakBottom.position.set(HEAD_CENTER.x + HEAD_RADII.x + 0.025, HEAD_CENTER.y - 0.06, 0);
  bodyRoot.add(beakBottom);

  // Eyes inside white rings, blush below
  const eyes: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const { point, normal } = ellipsoidPoint(
      HEAD_CENTER,
      HEAD_RADII,
      new THREE.Vector3(0.6, 0.25, side * 0.76),
    );
    const ring = new THREE.Mesh(new THREE.SphereGeometry(0.068, 18, 12), mats.belly);
    ring.scale.set(1, 1, 0.3);
    ring.position.copy(point).addScaledVector(normal, -0.006);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    bodyRoot.add(ring);
    const eye = createDotEye(mats, 0.048, normal);
    eye.position.copy(point).addScaledVector(normal, 0.012);
    bodyRoot.add(eye);
    eyes.push(eye);
    const cheek = ellipsoidPoint(
      HEAD_CENTER,
      HEAD_RADII,
      new THREE.Vector3(0.6, -0.2, side * 0.78),
    );
    bodyRoot.add(createBlush(mats, 0.045, cheek.point, cheek.normal));
  }

  // Paddle flippers: tapered, rounded tip
  const flipperOutline = smoothOutline([
    [0.02, 0.06],
    [-0.12, 0.07],
    [-0.3, 0.04],
    [-0.38, -0.01],
    [-0.3, -0.05],
    [-0.12, -0.06],
    [0.02, -0.05],
  ]);
  const flippers: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.12, 0.02, side * BODY_RADII.z * 0.92);
    const wing = createPaddle(flipperOutline, 0.035, mats.body);
    // Hangs down along the flank, so the paddle shape shows from the side
    wing.rotation.set(side * 1.15, side * 0.3, 0);
    pivot.add(wing);
    bodyRoot.add(pivot);
    flippers.push(pivot);
  }

  // Webbed feet with three toes, trailing behind
  const footOutline = smoothOutline([
    [0.02, 0.025],
    [-0.08, 0.06],
    [-0.13, 0.05],
    [-0.11, 0.02],
    [-0.15, 0.0],
    [-0.11, -0.02],
    [-0.13, -0.05],
    [-0.08, -0.06],
    [0.02, -0.025],
  ]);
  const feet: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(BODY_CENTER.x - BODY_RADII.x * 0.78, -0.12, side * 0.09);
    pivot.add(createPaddle(footOutline, 0.025, mats.accent));
    bodyRoot.add(pivot);
    feet.push(pivot);
  }
  const tail = createPaddle(
    smoothOutline([
      [0.02, 0.05],
      [-0.1, 0.06],
      [-0.14, 0],
      [-0.1, -0.06],
      [0.02, -0.05],
    ]),
    0.03,
    mats.body,
  );
  tail.position.set(BODY_CENTER.x - BODY_RADII.x * 0.85, 0.02, 0);
  bodyRoot.add(tail);

  const tailAnchor = new THREE.Object3D();
  tailAnchor.position.set(BODY_CENTER.x - BODY_RADII.x - 0.1, 0, 0);
  bodyRoot.add(tailAnchor);

  const clock = new SwimClock();
  let flapPhase = 0;
  let appliedKey = "";

  return {
    root,
    tailAnchor,
    applyPalette(palette: SpeciesColorPalette): void {
      const key = `${palette.body}|${palette.accent}|${palette.belly}`;
      if (key === appliedKey) return;
      appliedKey = key;
      const c = paintCritterMaterials(mats, palette);
      const back = c.body.clone();
      // Belly: white front reaching up the flanks; soft grey shadow line along the boundary
      body.paintFn((d, out) => {
        const white = smooth01((-d.y + 0.3) / 0.25);
        out.copy(back).lerp(c.belly, white);
        out.lerp(
          c.belly.clone().lerp(back, 0.3),
          smooth01((0.12 - Math.abs(-d.y + 0.17)) / 0.12) * 0.3,
        );
      });
      // Head: dark cap, white chin and cheeks
      head.paintFn((d, out) => {
        const face = smooth01((-d.y - 0.05) / 0.3) * smooth01((d.x + 0.4) / 0.5);
        out.copy(back).lerp(c.belly, face);
      });
      mats.belly.color.copy(c.belly);
      mats.body.color.copy(back);
    },
    update(params: ThreePetUpdateParams): void {
      const flap = clamp(params.specialIntensity ?? 0, 0, 1);
      clock.step(params.timeSeconds, critterSpeedRatio(params), 0.6, 1.2);
      const phase = clock.phase;
      orientCritter(root, params, { yawBias: 0.45, pitchX: 0.18 });
      bodyRoot.rotation.x = BELLY_ROLL;
      bodyRoot.position.y =
        Math.sin(phase * 0.5) * 0.05 + flap * Math.abs(Math.sin(flapPhase)) * 0.05;
      bodyRoot.rotation.z = Math.sin(phase * 0.5) * 0.04 + flap * 0.12;

      // Flipper phase accumulated, so the happy burst speeds up smoothly
      flapPhase += clock.dt * (Math.PI * 2) * (0.9 + clock.speed * 1.2 + flap * 4);
      const amp = 0.4 + clock.speed * 0.25 + flap * 0.45;
      flippers.forEach((pivot, i) => {
        const side = i === 0 ? -1 : 1;
        pivot.rotation.x = side * Math.sin(flapPhase) * amp;
        pivot.rotation.y = side * (0.15 + Math.cos(flapPhase) * 0.12);
      });
      feet.forEach((foot, i) => {
        foot.rotation.z = Math.sin(phase * 1.2 + i * Math.PI) * 0.3;
      });
      tail.rotation.y = Math.sin(phase * 1.2) * 0.2;
      head.mesh.rotation.z = Math.sin(params.timeSeconds * 0.8) * 0.06;

      const closed = Math.max(eyesClosedAmount(params), flap * 0.85);
      for (const eye of eyes) eye.scale.y = 1 - closed * 0.85;
    },
    dispose(): void {
      disposeObjectTree(root);
    },
  };
}

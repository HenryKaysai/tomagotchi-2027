import * as THREE from "three";
import type { SpeciesColorPalette } from "../../core/species/index.ts";
import {
  createBlush,
  createCritterMaterials,
  createDotEye,
  createPaddle,
  createSmile,
  critterSpeedRatio,
  ellipsoidPoint,
  eyesClosedAmount,
  orientCritter,
  paintCritterMaterials,
  SwimClock,
  smooth01,
  smoothOutline,
  spherePoints,
  spotMask,
  ToneEllipsoid,
} from "./critterKit.ts";
import { clamp, disposeObjectTree, type ThreePetRig, type ThreePetUpdateParams } from "./types.ts";

const MODEL_SCALE = 1.3;
const BODY_CENTER = new THREE.Vector3(0.08, 0, 0);
const BODY_RADII = new THREE.Vector3(0.6, 0.34, 0.32);
const SPOUT_DROPS = 12;

/**
 * Baby whale: big round head tapering into the tail stock, pale grooved belly, a few light
 * freckles on the back, a small dorsal fin, long side flippers and notched flukes that beat up
 * and down. Its exclusive move blows a little water spout.
 */
export function createWhale3DRig(): ThreePetRig {
  const root = new THREE.Group();
  root.scale.setScalar(MODEL_SCALE);
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);
  const mats = createCritterMaterials();

  const freckles = spherePoints(36).filter((d) => d.y > 0.35 && d.x < 0.5);
  const body = new ToneEllipsoid(
    mats.skin,
    BODY_RADII,
    () => 0,
    () => 0,
    [60, 40],
    (p, d) => {
      // Tail stock: narrow and slightly raised behind
      const back = smooth01((-d.x - 0.1) / 0.9);
      p.y *= 1 - back * 0.52;
      p.z *= 1 - back * 0.58;
      p.y += back * 0.03;
      // Big forehead, flat-ish chin
      if (d.y > 0 && d.x > 0.2) p.y *= 1 + (d.x - 0.2) * 0.08;
      if (d.y < 0 && d.x > 0.3) p.y *= 0.9;
    },
  );
  body.mesh.position.copy(BODY_CENTER);
  bodyRoot.add(body.mesh);

  // Small dorsal fin on the back, toward the tail
  const dorsal = createPaddle(
    smoothOutline([
      [0.06, 0],
      [-0.02, 0.03],
      [-0.1, 0.1],
      [-0.12, 0.08],
      [-0.1, 0],
    ]),
    0.04,
    mats.body,
  );
  dorsal.rotation.x = -Math.PI / 2;
  dorsal.position.set(BODY_CENTER.x - 0.3, BODY_RADII.y * 0.74, 0);
  bodyRoot.add(dorsal);

  // Notched flukes on a pivot that beats up and down
  const tailPivot = new THREE.Group();
  tailPivot.position.set(BODY_CENTER.x - BODY_RADII.x * 0.92, 0.04, 0);
  bodyRoot.add(tailPivot);
  const fluke = createPaddle(
    smoothOutline([
      [0.04, 0],
      [-0.02, 0.06],
      [-0.12, 0.2],
      [-0.2, 0.26],
      [-0.22, 0.2],
      [-0.17, 0.07],
      [-0.15, 0],
      [-0.17, -0.07],
      [-0.22, -0.2],
      [-0.2, -0.26],
      [-0.12, -0.2],
      [-0.02, -0.06],
    ]),
    0.04,
    mats.body,
  );
  tailPivot.add(fluke);

  // Long flippers with a pale edge
  const flipperOutline = smoothOutline([
    [0.03, 0.04],
    [-0.1, 0.05],
    [-0.26, 0.02],
    [-0.32, -0.02],
    [-0.24, -0.05],
    [-0.1, -0.05],
    [0.03, -0.03],
  ]);
  const flippers: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    const at = ellipsoidPoint(BODY_CENTER, BODY_RADII, new THREE.Vector3(0.38, -0.5, side * 0.8));
    pivot.position.copy(at.point);
    const fin = createPaddle(flipperOutline, 0.035, mats.body);
    fin.rotation.y = side * 0.75;
    fin.rotation.x = side * 0.45;
    pivot.add(fin);
    bodyRoot.add(pivot);
    flippers.push(pivot);
  }

  // Face: eyes low on the head, long smile, blush
  const eyes: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const { point, normal } = ellipsoidPoint(
      BODY_CENTER,
      BODY_RADII,
      new THREE.Vector3(0.72, 0.02, side * 0.68),
    );
    const eye = createDotEye(mats, 0.054, normal);
    eye.position.copy(point).addScaledVector(normal, 0.012);
    bodyRoot.add(eye);
    eyes.push(eye);
    const cheek = ellipsoidPoint(
      BODY_CENTER,
      BODY_RADII,
      new THREE.Vector3(0.74, -0.24, side * 0.64),
    );
    bodyRoot.add(createBlush(mats, 0.055, cheek.point, cheek.normal));
  }
  const smilePoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 12; i++) {
    const u = (i / 12) * 2 - 1;
    const p = ellipsoidPoint(
      BODY_CENTER,
      BODY_RADII,
      new THREE.Vector3(0.93, -0.2 - (1 - u * u) * 0.06 + u * u * 0.06, u * 0.6),
    );
    smilePoints.push(p.point.addScaledVector(p.normal, 0.004));
  }
  bodyRoot.add(createSmile(mats, smilePoints, 0.009));

  // Blowhole and the spout drops
  const blowAt = ellipsoidPoint(BODY_CENTER, BODY_RADII, new THREE.Vector3(0.25, 1, 0));
  const blowhole = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), mats.dark);
  blowhole.scale.set(1, 0.4, 1.6);
  blowhole.position.copy(blowAt.point).add(new THREE.Vector3(0, 0.012, 0));
  bodyRoot.add(blowhole);
  const spoutMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.85,
    roughness: 0.1,
    emissive: 0xbae6fd,
    emissiveIntensity: 0.5,
  });
  const drops: THREE.Mesh[] = [];
  for (let i = 0; i < SPOUT_DROPS; i++) {
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), spoutMat);
    drop.visible = false;
    bodyRoot.add(drop);
    drops.push(drop);
  }

  const tailAnchor = new THREE.Object3D();
  tailAnchor.position.set(-0.2, 0, 0);
  tailPivot.add(tailAnchor);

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
      const groove = c.belly.clone().lerp(c.shade, 0.35);
      const freckle = c.body.clone().lerp(new THREE.Color(0xffffff), 0.45);
      body.paintFn((d, out) => {
        out.copy(c.body).lerp(c.shade, smooth01((d.y - 0.6) / 0.4) * 0.25);
        out.lerp(freckle, spotMask(d, freckles, 0.012) * 0.35);
        out.lerp(c.belly, smooth01((-d.y - 0.02) / 0.3));
        // Throat grooves: thin darker lines on the pale chin and chest
        const lines =
          smooth01((Math.abs(Math.sin(d.z * 26)) - 0.82) / 0.12) *
          smooth01((-d.y - 0.3) / 0.2) *
          smooth01((d.x + 0.1) / 0.4);
        out.lerp(groove, lines * 0.55);
      });
    },
    update(params: ThreePetUpdateParams): void {
      const spout = clamp(params.specialIntensity ?? 0, 0, 1);
      clock.step(params.timeSeconds, critterSpeedRatio(params), 0.4, 0.8);
      const phase = clock.phase;
      orientCritter(root, params, { yawBias: 0.5, pitchX: 0.3 });
      bodyRoot.position.y = Math.sin(phase * 0.5) * 0.04;
      tailPivot.rotation.z = Math.sin(phase) * (0.3 + clock.speed * 0.25);
      bodyRoot.rotation.z = -Math.sin(phase) * 0.04;
      flippers.forEach((pivot, i) => {
        pivot.rotation.x = (i === 0 ? -1 : 1) * Math.sin(phase * 0.8) * 0.22;
      });

      // Spout: a fountain tallest at the peak of the move, drops bubbling up and out
      const fountain = smooth01(spout * 1.6);
      drops.forEach((drop, i) => {
        drop.visible = fountain > 0.02;
        const cycle = (params.timeSeconds * 1.8 + i / SPOUT_DROPS) % 1;
        const a = (i / SPOUT_DROPS) * Math.PI * 2;
        const height = fountain * (0.12 + Math.sin(cycle * Math.PI) * 0.32);
        const spread = fountain * cycle * 0.18;
        drop.position.set(
          blowAt.point.x + Math.cos(a) * spread,
          blowAt.point.y + 0.04 + height,
          Math.sin(a) * spread,
        );
        drop.scale.setScalar(0.6 + (1 - cycle) * 0.6);
      });
      spoutMat.opacity = 0.85 * Math.min(1, spout * 2.5);

      const closed = Math.max(eyesClosedAmount(params), spout > 0.2 ? 0.85 : 0);
      for (const eye of eyes) eye.scale.y = 1 - closed * 0.85;
    },
    dispose(): void {
      disposeObjectTree(root);
    },
  };
}

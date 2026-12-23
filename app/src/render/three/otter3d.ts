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
  TaperedTube,
  ToneEllipsoid,
} from "./critterKit.ts";
import { clamp, disposeObjectTree, type ThreePetRig, type ThreePetUpdateParams } from "./types.ts";

const MODEL_SCALE = 1.35;
const BODY_CENTER = new THREE.Vector3(-0.06, 0, 0);
const BODY_RADII = new THREE.Vector3(0.5, 0.22, 0.23);
const HEAD_CENTER = new THREE.Vector3(0.5, 0.07, 0);
const HEAD_RADII = new THREE.Vector3(0.22, 0.19, 0.2);
const TAIL_SEGMENTS = 14;

/**
 * River otter: long chubby body with a pale front, a big round head with whisker pads, a big
 * nose, round ears and whiskers, small front paws, webbed back feet and a thick tapering tail.
 * Its exclusive move rolls onto its back and floats belly-up, holding a little clam shell.
 */
export function createOtter3DRig(): ThreePetRig {
  const root = new THREE.Group();
  root.scale.setScalar(MODEL_SCALE);
  const rollGroup = new THREE.Group();
  root.add(rollGroup);
  const bodyRoot = new THREE.Group();
  rollGroup.add(bodyRoot);
  const mats = createCritterMaterials();
  const headMat = mats.skin.clone();
  const tailMat = mats.skin.clone();
  const paleMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.55,
    clearcoat: 0.2,
  });
  const pawMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.5,
    clearcoat: 0.2,
  });

  const body = new ToneEllipsoid(
    mats.skin,
    BODY_RADII,
    () => 0,
    () => 0,
    [52, 32],
    (p, d) => {
      // Slight hump over the hips, chest a bit fuller
      p.y += smooth01((d.y - 0.2) / 0.8) * smooth01((0.1 - Math.abs(d.x + 0.35)) / 0.5) * 0.03;
      if (d.x > 0.3) p.z *= 1 - (d.x - 0.3) * 0.15;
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

  // Muzzle: two whisker pads and a chin, then a big nose on top
  const muzzleBase = new THREE.Vector3(
    HEAD_CENTER.x + HEAD_RADII.x * 0.78,
    HEAD_CENTER.y - 0.04,
    0,
  );
  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.06, 18, 14), paleMat);
    pad.scale.set(0.85, 0.8, 1);
    pad.position.copy(muzzleBase).add(new THREE.Vector3(0.02, 0, side * 0.045));
    bodyRoot.add(pad);
  }
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), paleMat);
  chin.scale.set(0.9, 0.7, 1);
  chin.position.copy(muzzleBase).add(new THREE.Vector3(0.0, -0.05, 0));
  bodyRoot.add(chin);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), mats.dark);
  nose.scale.set(0.75, 0.62, 1.15);
  nose.position.copy(muzzleBase).add(new THREE.Vector3(0.07, 0.045, 0));
  bodyRoot.add(nose);
  const noseShine = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 6), mats.white);
  noseShine.position.copy(nose.position).add(new THREE.Vector3(0.022, 0.016, 0.012));
  bodyRoot.add(noseShine);

  for (const side of [-1, 1]) {
    const at = ellipsoidPoint(HEAD_CENTER, HEAD_RADII, new THREE.Vector3(-0.25, 0.72, side * 0.68));
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), mats.body);
    ear.scale.set(0.55, 0.9, 0.95);
    ear.position.copy(at.point);
    bodyRoot.add(ear);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), mats.dark);
    inner.scale.set(0.4, 0.75, 0.8);
    inner.position.copy(at.point).add(new THREE.Vector3(0.018, 0, 0));
    bodyRoot.add(inner);
    // Whiskers: three gently curved strands from each pad
    for (let w = 0; w < 3; w++) {
      const start = muzzleBase.clone().add(new THREE.Vector3(0.03, 0.01 - w * 0.016, side * 0.08));
      const mid = start.clone().add(new THREE.Vector3(0.02, 0.012 - w * 0.012, side * 0.08));
      const end = start.clone().add(new THREE.Vector3(0.015, 0.0 - w * 0.035, side * 0.16));
      const whisker = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3([start, mid, end]), 6, 0.0032, 4, false),
        mats.dark,
      );
      bodyRoot.add(whisker);
    }
  }
  const eyes: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const { point, normal } = ellipsoidPoint(
      HEAD_CENTER,
      HEAD_RADII,
      new THREE.Vector3(0.58, 0.36, side * 0.68),
    );
    const eye = createDotEye(mats, 0.043, normal);
    eye.position.copy(point).addScaledVector(normal, 0.01);
    bodyRoot.add(eye);
    eyes.push(eye);
    const cheek = ellipsoidPoint(
      HEAD_CENTER,
      HEAD_RADII,
      new THREE.Vector3(0.5, -0.12, side * 0.84),
    );
    bodyRoot.add(createBlush(mats, 0.038, cheek.point, cheek.normal));
  }

  // Paws: small round front paws, webbed back feet
  const frontPawGeo = new THREE.SphereGeometry(1, 14, 10);
  frontPawGeo.scale(0.065, 0.045, 0.055);
  const backFootOutline = smoothOutline([
    [0.03, 0.03],
    [-0.08, 0.065],
    [-0.15, 0.05],
    [-0.17, 0],
    [-0.15, -0.05],
    [-0.08, -0.065],
    [0.03, -0.03],
  ]);
  const paws: Array<{ mesh: THREE.Object3D; front: boolean; side: number; rest: THREE.Vector3 }> =
    [];
  for (const front of [true, false]) {
    for (const side of [-1, 1]) {
      const rest = new THREE.Vector3(
        front ? 0.24 : -0.44,
        -BODY_RADII.y * (front ? 0.82 : 0.6),
        side * (front ? 0.14 : 0.17),
      );
      const mesh = front
        ? new THREE.Mesh(frontPawGeo, pawMat)
        : createPaddle(backFootOutline, 0.03, pawMat);
      mesh.position.copy(rest);
      bodyRoot.add(mesh);
      paws.push({ mesh, front, side, rest });
    }
  }

  // Thick tapering tail, a little flattened
  const tail = new TaperedTube(tailMat, TAIL_SEGMENTS, (t) => 0.115 * (1 - t) ** 0.75 + 0.02, {
    radial: 14,
    squash: 0.68,
  });
  bodyRoot.add(tail.mesh);
  const tailPoints = Array.from({ length: TAIL_SEGMENTS + 1 }, () => new THREE.Vector3());
  const tailStart = BODY_CENTER.x - BODY_RADII.x * 0.8;

  // Clam shell held on the belly while floating
  const clam = new THREE.Group();
  const clamMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbcfe8,
    roughness: 0.35,
    clearcoat: 0.6,
  });
  const clamGeo = new THREE.SphereGeometry(0.075, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  clamGeo.scale(1, 0.4, 0.9);
  const clamTop = new THREE.Mesh(clamGeo, clamMat);
  const clamBottom = new THREE.Mesh(clamGeo, clamMat);
  clamBottom.rotation.x = Math.PI;
  clam.add(clamTop, clamBottom);
  for (let r = -2; r <= 2; r++) {
    const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.004, 6, 16, Math.PI), clamMat);
    ridge.rotation.set(-Math.PI / 2, 0, r * 0.35);
    ridge.position.y = 0.008;
    clam.add(ridge);
  }
  clam.position.set(0.2, -BODY_RADII.y - 0.05, 0);
  clam.visible = false;
  bodyRoot.add(clam);

  const tailAnchor = new THREE.Object3D();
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
      const top = c.body.clone().lerp(c.shade, 0.25);
      body.paintFn((d, out) => {
        out.copy(c.body).lerp(top, smooth01((d.y - 0.4) / 0.6));
        out.lerp(c.belly, smooth01((-d.y - 0.15) / 0.45) * smooth01((d.x + 0.6) / 0.6) * 0.85);
      });
      head.paintFn((d, out) => {
        out.copy(c.body).lerp(top, smooth01((d.y - 0.5) / 0.5) * 0.6);
        // Pale face and throat
        out.lerp(c.belly, smooth01((d.x - 0.35) / 0.4) * smooth01((0.15 - d.y) / 0.4) * 0.9);
        out.lerp(c.belly, smooth01((-d.y - 0.35) / 0.4) * 0.8);
      });
      tail.paint((t) => c.body.clone().lerp(c.shade, 0.2 + t * 0.2));
      paleMat.color.copy(c.belly).lerp(new THREE.Color(0xffffff), 0.25);
      pawMat.color.copy(c.shade).lerp(c.outline, 0.3);
      mats.body.color.copy(c.body);
    },
    update(params: ThreePetUpdateParams): void {
      const float = smooth01(clamp(params.specialIntensity ?? 0, 0, 1) * 1.5);
      clock.step(params.timeSeconds, critterSpeedRatio(params), 0.5, 1);
      const phase = clock.phase;
      const speed = clock.speed * (1 - float);
      orientCritter(root, params, { yawBias: 0.5, pitchX: 0.3 });
      // Roll onto the back to float; gentle bob while floating
      rollGroup.rotation.x = float * Math.PI * 0.92;
      bodyRoot.position.y = Math.sin(phase * 0.5) * 0.04;
      bodyRoot.rotation.z = Math.sin(phase) * 0.06 * (0.4 + speed);

      for (const paw of paws) {
        const stroke = Math.sin(phase * 1.3 + (paw.front ? 0 : Math.PI) + (paw.side > 0 ? 0.5 : 0));
        paw.mesh.position.copy(paw.rest);
        paw.mesh.position.x += stroke * 0.06 * (1 - float);
        if (!paw.front) paw.mesh.rotation.z = stroke * 0.3 * (1 - float);
        // Floating: front paws hold the clam on the chest
        if (paw.front) {
          paw.mesh.position.y -= float * 0.04;
          paw.mesh.position.x -= float * 0.02;
          paw.mesh.position.z *= 1 - float * 0.55;
        }
      }
      clam.visible = float > 0.3;
      clam.scale.setScalar(smooth01((float - 0.3) / 0.4));
      clam.rotation.z = Math.sin(params.timeSeconds * 2) * 0.1;

      for (let i = 0; i <= TAIL_SEGMENTS; i++) {
        const t = i / TAIL_SEGMENTS;
        const wave = Math.sin(phase - t * 2.5) * (0.04 + t * 0.12) * (0.5 + speed);
        tailPoints[i]?.set(tailStart - t * 0.6, -0.02 + wave, 0);
      }
      tail.update(tailPoints);

      const closed = Math.max(eyesClosedAmount(params), float * 0.85);
      for (const eye of eyes) eye.scale.y = 1 - closed * 0.85;

      const tip = tailPoints[TAIL_SEGMENTS];
      if (tip) tailAnchor.position.copy(tip);
    },
    dispose(): void {
      frontPawGeo.dispose();
      clamGeo.dispose();
      disposeObjectTree(root);
    },
  };
}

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
  TaperedTube,
  ToneEllipsoid,
} from "./critterKit.ts";
import { clamp, disposeObjectTree, type ThreePetRig, type ThreePetUpdateParams } from "./types.ts";

const MODEL_SCALE = 1.3;
const HEAD_CENTER = new THREE.Vector3(0.18, 0.12, 0);
const HEAD_RADII = new THREE.Vector3(0.4, 0.38, 0.36);
const ARM_COUNT = 8;
const ARM_SEGMENTS = 20;
const ARM_LENGTH = 1.25;
const SUCKERS_PER_ARM = 8;
/** Where the arms leave the head (back and underneath) */
const ARM_ROOT = new THREE.Vector3(HEAD_CENTER.x - 0.12, HEAD_CENTER.y - 0.28, 0);

function armRadius(t: number): number {
  return 0.105 * (1 - t) ** 0.8 + 0.012;
}

/**
 * Little octopus: a big round head with freckles leading the way, large eyes on the sides, a
 * web joining the arm roots and eight thick arms trailing behind, with suckers underneath and
 * tips that curl. Its exclusive move puffs a small ink cloud.
 */
export function createOctopus3DRig(): ThreePetRig {
  const root = new THREE.Group();
  root.scale.setScalar(MODEL_SCALE);
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);
  const mats = createCritterMaterials();
  const armMat = mats.skin.clone();

  const freckles = spherePoints(46).filter((d) => d.y > -0.1 && d.x < 0.6);
  const head = new ToneEllipsoid(
    mats.skin,
    HEAD_RADII,
    () => 0,
    () => 0,
    [52, 38],
    (p, d) => {
      // Mantle bulb rising up and back, like a little hood
      const hood = smooth01((d.y - 0.1) / 0.8) * smooth01((0.3 - d.x) / 0.9);
      p.x -= hood * 0.14;
      p.y += hood * 0.06;
    },
  );
  head.mesh.position.copy(HEAD_CENTER);
  bodyRoot.add(head.mesh);

  // Web: a soft skin bulge hiding where the arms meet
  const web = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), mats.body);
  web.scale.set(0.24, 0.17, 0.27);
  web.position.copy(ARM_ROOT).add(new THREE.Vector3(-0.02, 0.02, 0));
  bodyRoot.add(web);

  const arms: Array<{ tube: TaperedTube; angle: number; points: THREE.Vector3[] }> = [];
  for (let i = 0; i < ARM_COUNT; i++) {
    const angle = (i / ARM_COUNT) * Math.PI * 2 + Math.PI / ARM_COUNT;
    const tube = new TaperedTube(armMat, ARM_SEGMENTS, armRadius, { radial: 12 });
    bodyRoot.add(tube.mesh);
    const points = Array.from({ length: ARM_SEGMENTS + 1 }, () => new THREE.Vector3());
    arms.push({ tube, angle, points });
  }

  // Suckers: little discs on the inner side of each arm
  const suckerGeo = new THREE.SphereGeometry(1, 10, 8);
  suckerGeo.scale(1, 0.45, 1);
  const suckerMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.45,
    clearcoat: 0.4,
  });
  const suckers = new THREE.InstancedMesh(suckerGeo, suckerMat, ARM_COUNT * SUCKERS_PER_ARM);
  suckers.frustumCulled = false;
  bodyRoot.add(suckers);

  // Eyes on the sides of the head, smile and cheeks
  const eyes: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const { point, normal } = ellipsoidPoint(
      HEAD_CENTER,
      HEAD_RADII,
      new THREE.Vector3(0.66, -0.08, side * 0.74),
    );
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.095, 18, 12), mats.body);
    lid.position.copy(point).addScaledVector(normal, -0.025);
    bodyRoot.add(lid);
    const eye = createDotEye(mats, 0.08, normal);
    eye.position.copy(point).addScaledVector(normal, 0.02);
    bodyRoot.add(eye);
    eyes.push(eye);
    const cheek = ellipsoidPoint(
      HEAD_CENTER,
      HEAD_RADII,
      new THREE.Vector3(0.78, -0.38, side * 0.5),
    );
    bodyRoot.add(createBlush(mats, 0.05, cheek.point, cheek.normal));
  }
  const smilePoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) {
    const u = (i / 8) * 2 - 1;
    const p = ellipsoidPoint(
      HEAD_CENTER,
      HEAD_RADII,
      new THREE.Vector3(1, -0.45 - (1 - u * u) * 0.08, u * 0.28),
    );
    smilePoints.push(p.point.addScaledVector(p.normal, 0.004));
  }
  bodyRoot.add(createSmile(mats, smilePoints, 0.009));

  // Siphon: a little tube on the side it puffs the ink from
  const siphon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.04, 0.12, 12, 1, true),
    mats.body,
  );
  siphon.rotation.z = Math.PI / 2 + 0.5;
  siphon.position.set(HEAD_CENTER.x - 0.22, HEAD_CENTER.y - 0.22, HEAD_RADII.z * 0.75);
  bodyRoot.add(siphon);

  const inkMat = new THREE.MeshStandardMaterial({
    color: 0x1e1b2e,
    transparent: true,
    opacity: 0,
    roughness: 1,
    depthWrite: false,
  });
  const inkPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), inkMat);
    puff.visible = false;
    bodyRoot.add(puff);
    inkPuffs.push(puff);
  }

  const tailAnchor = new THREE.Object3D();
  bodyRoot.add(tailAnchor);

  const clock = new SwimClock();
  let appliedKey = "";
  const tmp = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const inward = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const scaleV = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);

  return {
    root,
    tailAnchor,
    applyPalette(palette: SpeciesColorPalette): void {
      const key = `${palette.body}|${palette.accent}|${palette.belly}`;
      if (key === appliedKey) return;
      appliedKey = key;
      const c = paintCritterMaterials(mats, palette);
      const freckle = c.accent.clone().lerp(c.shade, 0.4);
      head.paintFn((d, out) => {
        out.copy(c.body).lerp(c.shade, smooth01((d.y - 0.55) / 0.45) * 0.2);
        out.lerp(c.belly, smooth01((-d.y - 0.2) / 0.6) * 0.7);
        out.lerp(freckle, spotMask(d, freckles, 0.0045) * 0.6);
      });
      // Arms: body colour on top, paler toward the inner side, tips a touch paler
      armMat.color.setRGB(1, 1, 1);
      for (const arm of arms) {
        arm.tube.paint((t, around) => {
          const under = smooth01((-Math.sin(around * Math.PI * 2) + 0.1) / 0.9);
          return c.body.clone().lerp(c.belly, under * 0.6 + t * 0.2);
        });
      }
      mats.body.color.copy(c.body);
      suckerMat.color.copy(c.belly).lerp(new THREE.Color(0xffe4e6), 0.35);
      inkMat.color.copy(c.outline).lerp(new THREE.Color(0x1e1b2e), 0.6);
    },
    update(params: ThreePetUpdateParams): void {
      const ink = clamp(params.specialIntensity ?? 0, 0, 1);
      clock.step(params.timeSeconds, critterSpeedRatio(params), 0.45, 0.9);
      const phase = clock.phase;
      const speed = clock.speed;
      orientCritter(root, params, { yawBias: 0.55, pitchX: 0.25 });
      bodyRoot.position.y = Math.sin(phase * 0.5) * 0.05;
      // Jet pulse: the head squeezes a little on each push
      const pulse = Math.max(0, Math.sin(phase)) * (0.03 + speed * 0.05);
      head.mesh.scale.set(1 + pulse * 0.5, 1 - pulse, 1 - pulse);

      let s = 0;
      for (const arm of arms) {
        const ca = Math.cos(arm.angle);
        const sa = Math.sin(arm.angle);
        const spread = 0.12 + (1 - speed) * 0.2;
        for (let i = 0; i <= ARM_SEGMENTS; i++) {
          const t = i / ARM_SEGMENTS;
          const len = t * ARM_LENGTH;
          const wave = Math.sin(phase * 1.1 - t * 4.2 + arm.angle * 1.7) * (0.04 + t * 0.1);
          // Tips curl up and inward, more when resting
          const curlAmount = (0.35 + (1 - speed) * 0.65) * smooth01((t - 0.6) / 0.4);
          const curlAngle = curlAmount * 2.2;
          tmp.set(
            ARM_ROOT.x - len * (0.72 + speed * 0.22) + Math.sin(curlAngle) * 0.05,
            ARM_ROOT.y +
              sa * spread * len * 0.75 -
              len * 0.16 +
              wave * ca +
              (1 - Math.cos(curlAngle)) * 0.08,
            ca * (0.12 + spread * len) + wave * sa,
          );
          arm.points[i]?.copy(tmp);
        }
        arm.tube.update(arm.points);

        // Suckers along the inner side
        for (let k = 0; k < SUCKERS_PER_ARM; k++) {
          const t = 0.12 + (k / SUCKERS_PER_ARM) * 0.72;
          const idx = Math.round(t * ARM_SEGMENTS);
          const p = arm.points[idx] as THREE.Vector3;
          const prev = arm.points[Math.max(0, idx - 1)] as THREE.Vector3;
          const next = arm.points[Math.min(ARM_SEGMENTS, idx + 1)] as THREE.Vector3;
          tangent.subVectors(next, prev).normalize();
          axis.set(p.x, ARM_ROOT.y - 0.1, 0);
          inward.subVectors(axis, p);
          inward.addScaledVector(tangent, -inward.dot(tangent));
          if (inward.lengthSq() < 1e-8) inward.set(0, -1, 0);
          inward.normalize();
          const r = armRadius(t);
          quat.setFromUnitVectors(yAxis, inward);
          const size = r * 0.42;
          scaleV.set(size, size, size);
          tmp.copy(p).addScaledVector(inward, r * 0.85);
          matrix.compose(tmp, quat, scaleV);
          suckers.setMatrixAt(s++, matrix);
        }
      }
      suckers.instanceMatrix.needsUpdate = true;

      inkPuffs.forEach((puff, i) => {
        const k = clamp(ink * 1.3 - i * 0.07, 0, 1);
        puff.visible = k > 0.01;
        puff.scale.setScalar(0.5 + k * (0.9 + i * 0.12));
        puff.position.set(
          HEAD_CENTER.x - 0.95 - i * 0.12 - k * 0.3,
          HEAD_CENTER.y - 0.15 + Math.sin(i * 2.1) * 0.2 * k,
          Math.cos(i * 1.7) * 0.22 * k,
        );
      });
      inkMat.opacity = Math.min(1, ink * 1.8) * 0.55;

      const closed = eyesClosedAmount(params);
      for (const eye of eyes) eye.scale.y = 1 - closed * 0.85;

      const mid = arms[0]?.points[Math.floor(ARM_SEGMENTS * 0.7)];
      tailAnchor.position.set(mid?.x ?? -0.6, ARM_ROOT.y - 0.05, 0);
    },
    dispose(): void {
      suckerGeo.dispose();
      disposeObjectTree(root);
    },
  };
}

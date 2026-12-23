import * as THREE from "three";
import type { SpeciesColorPalette } from "../../core/species/index.ts";
import {
  createBlush,
  createCritterMaterials,
  createDotEye,
  critterSpeedRatio,
  ellipsoidPoint,
  eyesClosedAmount,
  orientCritter,
  paintCritterMaterials,
  SwimClock,
  smooth01,
  TaperedTube,
  ToneEllipsoid,
  VeilFin,
} from "./critterKit.ts";
import { clamp, disposeObjectTree, type ThreePetRig, type ThreePetUpdateParams } from "./types.ts";

const MODEL_SCALE = 1.45;
const SPINE_SEGMENTS = 56;
const HEAD_CENTER = new THREE.Vector3(0.05, 0.63, 0);
const HEAD_RADII = new THREE.Vector3(0.19, 0.17, 0.15);
const BACK_SPIKES = 12;

/** Smooth body radius along the spine: neck, round belly, then a long thin tail */
function baseRadius(t: number): number {
  if (t < 0.12) return 0.1 + (t / 0.12) * 0.04;
  if (t < 0.5) return 0.14 + Math.sin(((t - 0.12) / 0.38) * Math.PI) * 0.075;
  return Math.max(0.014, 0.14 * (1 - (t - 0.5) / 0.5) ** 1.15);
}

/** Body radius with the bony rings in relief */
function spineRadius(t: number): number {
  const ridge = smooth01((Math.cos(t * Math.PI * 2 * 17) - 0.55) / 0.45);
  return baseRadius(t) * (1 + ridge * 0.07);
}

/**
 * Seahorse spine (head at the top, curled tail at the bottom), in rig units. `curl` 0..1
 * winds the tail tighter; `sway` bends the whole body.
 */
export function seahorseSpine(t: number, curl: number, sway: number): THREE.Vector3 {
  if (t <= 0.5) {
    // Neck curving into a belly that bulges to the front
    const u = t / 0.5;
    const x = 0.02 + Math.sin(u * Math.PI) * 0.15 - u * 0.04 + sway * u * 0.05;
    const y = 0.5 - u * 0.62;
    return new THREE.Vector3(x, y, 0);
  }
  // Tail: goes down, then winds into a forward spiral
  const u = (t - 0.5) / 0.5;
  const turns = 0.9 + curl * 0.8;
  const startY = -0.12;
  const straight = 0.35;
  if (u < straight) {
    const k = u / straight;
    return new THREE.Vector3(-0.02 - k * 0.03 + sway * 0.05, startY - k * 0.34, 0);
  }
  const k = (u - straight) / (1 - straight);
  const angle = k * turns * Math.PI * 2;
  const radius = 0.13 * (1 - k * 0.65) * (1 - curl * 0.25);
  const cx = -0.05 + radius;
  const cy = startY - 0.34;
  return new THREE.Vector3(
    cx - Math.cos(angle) * radius + sway * 0.04,
    cy - Math.sin(angle) * radius,
    0,
  );
}

/**
 * Seahorse: upright ringed body with little spikes down the back, a long snout with a flared
 * tip, a three-point crown, a fin behind each eye, a fast-fluttering rayed dorsal fin and a
 * curled tail. Its exclusive move curls the tail tighter and dances.
 */
export function createSeahorse3DRig(): ThreePetRig {
  const root = new THREE.Group();
  root.scale.setScalar(MODEL_SCALE);
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);
  const mats = createCritterMaterials();

  const spine = new TaperedTube(mats.skin, SPINE_SEGMENTS, spineRadius, { radial: 18 });
  bodyRoot.add(spine.mesh);
  const spinePoints = Array.from({ length: SPINE_SEGMENTS + 1 }, () => new THREE.Vector3());

  // Head, snout and crown
  const headMat = mats.skin.clone();
  const head = new ToneEllipsoid(
    headMat,
    HEAD_RADII,
    () => 0,
    () => 0,
    [32, 24],
    (p, d) => {
      // Bony brow ridge above the eyes
      p.y += smooth01((d.y - 0.3) / 0.4) * smooth01((d.x + 0.2) / 0.6) * 0.02;
    },
  );
  head.mesh.position.copy(HEAD_CENTER);
  bodyRoot.add(head.mesh);
  const snoutMat = mats.skin.clone();
  const snout = new TaperedTube(
    snoutMat,
    10,
    (t) => 0.06 - t * 0.028 + smooth01((t - 0.82) / 0.18) * 0.018,
    { radial: 12 },
  );
  const snoutPoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    snoutPoints.push(
      new THREE.Vector3(
        HEAD_CENTER.x + 0.1 + t * 0.26,
        HEAD_CENTER.y - 0.03 - t * 0.08 + t * t * 0.02,
        0,
      ),
    );
  }
  snout.update(snoutPoints);
  bodyRoot.add(snout.mesh);
  for (const [dx, h, tilt] of [
    [-0.06, 0.09, 0.35],
    [0.0, 0.11, 0],
    [0.06, 0.08, -0.35],
  ] as const) {
    const point = new THREE.Mesh(new THREE.ConeGeometry(0.03, h, 10), mats.accent);
    point.position.set(HEAD_CENTER.x - 0.03 + dx, HEAD_CENTER.y + HEAD_RADII.y + h * 0.35, 0);
    point.rotation.z = tilt;
    bodyRoot.add(point);
  }

  const eyes: THREE.Group[] = [];
  const earFins: VeilFin[] = [];
  const earPivots: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const { point, normal } = ellipsoidPoint(
      HEAD_CENTER,
      HEAD_RADII,
      new THREE.Vector3(0.42, 0.22, side * 0.86),
    );
    const eye = createDotEye(mats, 0.052, normal);
    eye.position.copy(point).addScaledVector(normal, 0.012);
    bodyRoot.add(eye);
    eyes.push(eye);
    const cheek = ellipsoidPoint(
      HEAD_CENTER,
      HEAD_RADII,
      new THREE.Vector3(0.55, -0.4, side * 0.72),
    );
    bodyRoot.add(createBlush(mats, 0.036, cheek.point, cheek.normal));

    // Little fin behind each eye, like an ear
    const pivot = new THREE.Group();
    const at = ellipsoidPoint(HEAD_CENTER, HEAD_RADII, new THREE.Vector3(-0.55, -0.25, side * 0.8));
    pivot.position.copy(at.point);
    const fin = new VeilFin(
      mats.fin,
      (u) => new THREE.Vector3(0, (u - 0.5) * 0.05, 0),
      (u) => new THREE.Vector3(-0.05 - Math.sin(u * Math.PI) * 0.07, (u - 0.5) * 0.11, side * 0.03),
      [6, 3],
    );
    pivot.add(fin.mesh);
    bodyRoot.add(pivot);
    earFins.push(fin);
    earPivots.push(pivot);
  }

  // Dorsal fin on the back of the belly
  const dorsalAt = (u: number) => {
    const t = 0.24 + u * 0.22;
    const p = seahorseSpine(t, 0, 0);
    return { p, r: baseRadius(t) };
  };
  const dorsal = new VeilFin(
    mats.fin,
    (u) => {
      const { p, r } = dorsalAt(u);
      return new THREE.Vector3(p.x - r * 0.85, p.y, 0);
    },
    (u) => {
      const { p, r } = dorsalAt(u);
      return new THREE.Vector3(p.x - r - 0.15 - Math.sin(u * Math.PI) * 0.05, p.y + 0.02, 0);
    },
    [14, 5],
  );
  bodyRoot.add(dorsal.mesh);

  // Spikes down the back, placed along the spine every frame
  const spikeGeo = new THREE.ConeGeometry(0.018, 0.06, 8);
  spikeGeo.translate(0, 0.03, 0);
  const spikes: THREE.Mesh[] = [];
  for (let i = 0; i < BACK_SPIKES; i++) {
    const spike = new THREE.Mesh(spikeGeo, mats.accent);
    bodyRoot.add(spike);
    spikes.push(spike);
  }

  const tailAnchor = new THREE.Object3D();
  bodyRoot.add(tailAnchor);

  const clock = new SwimClock();
  let appliedKey = "";
  const offset = new THREE.Vector3();
  const backDir = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);

  return {
    root,
    tailAnchor,
    applyPalette(palette: SpeciesColorPalette): void {
      const key = `${palette.body}|${palette.accent}|${palette.belly}`;
      if (key === appliedKey) return;
      appliedKey = key;
      const c = paintCritterMaterials(mats, palette);
      // Ringed body: soft bands along the spine, lighter belly in front, tail a bit darker
      spine.paint((t, around) => {
        const front = smooth01((Math.cos(around * Math.PI * 2) - 0.1) / 0.9);
        const ring = smooth01((Math.cos(t * Math.PI * 2 * 17) - 0.55) / 0.45);
        return c.body
          .clone()
          .lerp(c.belly, front * 0.6 * (t < 0.52 ? 1 : 0.35))
          .lerp(c.accent, ring * 0.35)
          .lerp(c.shade, smooth01((t - 0.6) / 0.4) * 0.25);
      });
      head.paintFn((d, out) => {
        out.copy(c.body).lerp(c.belly, smooth01((-d.y + 0.1) / 0.7) * 0.5);
      });
      snout.paint((t) => c.body.clone().lerp(c.shade, smooth01((t - 0.8) / 0.2) * 0.4));
      const rays = (u: number, v: number, out: THREE.Color) => {
        const ray = smooth01((Math.cos(u * Math.PI * 14) - 0.5) / 0.5) * smooth01((0.92 - v) / 0.2);
        out
          .copy(c.body)
          .lerp(c.belly, 0.3)
          .lerp(c.accent, v * 0.6)
          .lerp(c.shade, ray * 0.3);
        return 0.45 + v * 0.35 + ray * 0.1;
      };
      dorsal.paintFn(rays);
      for (const fin of earFins) fin.paintFn(rays);
    },
    update(params: ThreePetUpdateParams): void {
      const dance = clamp(params.specialIntensity ?? 0, 0, 1);
      clock.step(params.timeSeconds, critterSpeedRatio(params), 0.5, 0.8);
      const phase = clock.phase;
      orientCritter(root, params, { yawBias: 0.45, pitchX: 0.12 });
      // Upright bobbing, a little dance (spin and bounce) for the exclusive move
      bodyRoot.position.y =
        Math.sin(phase * 0.6) * 0.05 + Math.abs(Math.sin(params.timeSeconds * 6)) * 0.06 * dance;
      bodyRoot.rotation.y = Math.sin(params.timeSeconds * 3) * 0.5 * dance;
      bodyRoot.rotation.z =
        -0.08 - clock.speed * 0.12 + Math.sin(params.timeSeconds * 6) * 0.08 * dance;

      const sway = Math.sin(phase * 0.8) * 0.6;
      const curl = smooth01(dance * 1.4) + (1 - clock.speed) * 0.15;
      for (let i = 0; i <= SPINE_SEGMENTS; i++) {
        spinePoints[i]?.copy(seahorseSpine(i / SPINE_SEGMENTS, curl, sway));
      }
      spine.update(spinePoints);

      // Back spikes follow the spine
      spikes.forEach((spike, i) => {
        const t = 0.1 + (i / BACK_SPIKES) * 0.62;
        const idx = Math.round(t * SPINE_SEGMENTS);
        const prev = spinePoints[Math.max(0, idx - 1)] as THREE.Vector3;
        const next = spinePoints[Math.min(SPINE_SEGMENTS, idx + 1)] as THREE.Vector3;
        backDir.set(next.y - prev.y, -(next.x - prev.x), 0).normalize();
        const p = spinePoints[idx] as THREE.Vector3;
        spike.position.copy(p).addScaledVector(backDir, baseRadius(t) * 0.92);
        spike.quaternion.setFromUnitVectors(yAxis, backDir);
        spike.scale.setScalar(1 - (i / BACK_SPIKES) * 0.45);
      });

      dorsal.update((u, v) => {
        offset.set(0, 0, Math.sin(params.timeSeconds * 28 - u * 6) * 0.035 * v);
        return offset;
      });
      earPivots.forEach((pivot, i) => {
        pivot.rotation.y = Math.sin(params.timeSeconds * 14 + i * Math.PI) * 0.4;
      });

      const closed = eyesClosedAmount(params);
      for (const eye of eyes) eye.scale.y = 1 - closed * 0.85;

      const tip = spinePoints[Math.floor(SPINE_SEGMENTS * 0.8)];
      if (tip) tailAnchor.position.copy(tip);
    },
    dispose(): void {
      spikeGeo.dispose();
      disposeObjectTree(root);
    },
  };
}

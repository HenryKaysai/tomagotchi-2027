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
  spherePoints,
  spotMask,
  ToneEllipsoid,
  VeilFin,
} from "./critterKit.ts";
import { clamp, disposeObjectTree, type ThreePetRig, type ThreePetUpdateParams } from "./types.ts";

const MODEL_SCALE = 1.55;
const BODY_RADII = new THREE.Vector3(0.44, 0.36, 0.34);
const ORIGIN = new THREE.Vector3();

/**
 * Chubby pufferfish: round body tapering into a short tail stock, spotted back and white belly,
 * bulging eyes, pouty lips, tiny fast fins and short spines all over. Its exclusive move puffs
 * it up into a round ball as the spines pop out.
 */
export function createPufferfish3DRig(): ThreePetRig {
  const root = new THREE.Group();
  root.scale.setScalar(MODEL_SCALE);
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);
  const puffGroup = new THREE.Group();
  puffGroup.position.set(0.04, 0, 0);
  bodyRoot.add(puffGroup);
  const mats = createCritterMaterials();

  const spotDirs = spherePoints(90).filter((d) => d.y > 0.05 && d.x < 0.7);
  const body = new ToneEllipsoid(
    mats.skin,
    BODY_RADII,
    () => 0,
    () => 0,
    [56, 40],
    (p, d) => {
      // Short tail stock behind, a little flatter under the belly
      const back = smooth01((-d.x - 0.55) / 0.45);
      p.y *= 1 - back * 0.45;
      p.z *= 1 - back * 0.5;
      p.x *= 1 + back * 0.12;
      if (d.y < 0) p.y *= 0.92;
    },
  );
  puffGroup.add(body.mesh);

  // Spines: short nubs all the time, long spikes when puffed
  const spikeGeo = new THREE.ConeGeometry(0.026, 0.13, 8);
  spikeGeo.translate(0, 0.065, 0);
  const spikes: THREE.Mesh[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (const dir of spherePoints(90)) {
    if (dir.x > 0.62 && Math.abs(dir.y) < 0.62) continue;
    if (dir.x < -0.8) continue;
    const { point, normal } = ellipsoidPoint(ORIGIN, BODY_RADII, dir);
    const spike = new THREE.Mesh(spikeGeo, mats.belly);
    spike.position.copy(point).addScaledVector(normal, -0.012);
    spike.quaternion.setFromUnitVectors(up, normal);
    puffGroup.add(spike);
    spikes.push(spike);
  }

  // Tail fan with rays on the tail stock, small dorsal and anal fins near the back
  const tailBase = new THREE.Vector3(-BODY_RADII.x * 1.05, 0.0, 0);
  const tail = new VeilFin(
    mats.fin,
    (u) => tailBase.clone().add(new THREE.Vector3(0, (u - 0.5) * 0.1, 0)),
    (u) => {
      const a = (u - 0.5) * Math.PI * 0.75;
      const reach = 0.22 + Math.cos((u - 0.5) * Math.PI) * 0.02 + Math.sin(u * Math.PI * 5) * 0.012;
      return tailBase.clone().add(new THREE.Vector3(-Math.cos(a) * reach, Math.sin(a) * 0.3, 0));
    },
    [18, 5],
  );
  puffGroup.add(tail.mesh);
  const smallFin = (y: number) =>
    new VeilFin(
      mats.fin,
      (u) => new THREE.Vector3(-0.2 - u * 0.12, y * (0.75 - u * 0.25), 0),
      (u) =>
        new THREE.Vector3(
          -0.27 - u * 0.12,
          y * (0.75 - u * 0.25) + Math.sign(y) * (0.06 + Math.sin(u * Math.PI) * 0.06),
          0,
        ),
      [8, 4],
    );
  const dorsal = smallFin(BODY_RADII.y);
  const anal = smallFin(-BODY_RADII.y);
  puffGroup.add(dorsal.mesh, anal.mesh);

  const pectorals: VeilFin[] = [];
  const pectoralPivots: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    const at = ellipsoidPoint(ORIGIN, BODY_RADII, new THREE.Vector3(0.25, -0.08, side));
    pivot.position.copy(at.point);
    const fin = new VeilFin(
      mats.fin,
      (u) => new THREE.Vector3(0, (u - 0.5) * 0.07, 0),
      (u) => new THREE.Vector3(-0.04 - Math.sin(u * Math.PI) * 0.14, (u - 0.5) * 0.16, side * 0.05),
      [8, 4],
    );
    pivot.add(fin.mesh);
    puffGroup.add(pivot);
    pectorals.push(fin);
    pectoralPivots.push(pivot);
  }

  // Bulging eyes: a skin dome with a big shiny eye on top
  const eyes: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const { point, normal } = ellipsoidPoint(
      ORIGIN,
      BODY_RADII,
      new THREE.Vector3(0.62, 0.42, side * 0.62),
    );
    const bulge = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 14), mats.body);
    bulge.position.copy(point).addScaledVector(normal, -0.02);
    puffGroup.add(bulge);
    const eye = createDotEye(mats, 0.07, normal);
    eye.position.copy(point).addScaledVector(normal, 0.035);
    puffGroup.add(eye);
    eyes.push(eye);
    const cheek = ellipsoidPoint(ORIGIN, BODY_RADII, new THREE.Vector3(0.72, -0.12, side * 0.66));
    puffGroup.add(createBlush(mats, 0.055, cheek.point, cheek.normal));
  }
  // Pouty lips around a little dark mouth
  const mouthAt = ellipsoidPoint(ORIGIN, BODY_RADII, new THREE.Vector3(1, -0.12, 0));
  const mouth = new THREE.Group();
  mouth.position.copy(mouthAt.point).addScaledVector(mouthAt.normal, 0.008);
  mouth.rotation.y = Math.PI / 2;
  const lips = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.018, 12, 24), mats.accent);
  mouth.add(lips);
  const inner = new THREE.Mesh(new THREE.CircleGeometry(0.03, 18), mats.dark);
  inner.position.z = -0.004;
  mouth.add(inner);
  puffGroup.add(mouth);

  const tailAnchor = new THREE.Object3D();
  puffGroup.add(tailAnchor);

  const clock = new SwimClock();
  let appliedKey = "";
  const offset = new THREE.Vector3();

  return {
    root,
    tailAnchor,
    applyPalette(palette: SpeciesColorPalette): void {
      const key = `${palette.body}|${palette.accent}|${palette.belly}`;
      if (key === appliedKey) return;
      appliedKey = key;
      const c = paintCritterMaterials(mats, palette);
      const spotColor = c.accent.clone().lerp(c.shade, 0.25);
      body.paintFn((d, out) => {
        out.copy(c.body).lerp(c.shade, smooth01((d.y - 0.6) / 0.4) * 0.25);
        out.lerp(spotColor, spotMask(d, spotDirs, 0.008) * 0.9);
        // White belly with soft side stripes along the boundary
        const belly = smooth01((-d.y + 0.02) / 0.3);
        const stripe =
          smooth01((Math.sin(d.x * 18) - 0.3) / 0.4) *
          smooth01((0.3 - Math.abs(d.y + 0.08)) / 0.15);
        out.lerp(spotColor, stripe * 0.35 * (1 - belly));
        out.lerp(c.belly, belly);
      });
      // Spines pale like the belly, a bit tinted
      mats.belly.color.copy(c.belly).lerp(c.body, 0.3);
      mats.accent.color.copy(c.accent).lerp(new THREE.Color(0xfb7185), 0.35);
      const finRoot = c.body.clone().lerp(c.belly, 0.2);
      const rays = (u: number, v: number, out: THREE.Color) => {
        const ray = smooth01((Math.cos(u * Math.PI * 12) - 0.5) / 0.5) * smooth01((0.9 - v) / 0.2);
        out
          .copy(finRoot)
          .lerp(c.accent, v * 0.7)
          .lerp(c.shade, ray * 0.35);
        return 0.5 + v * 0.35 + ray * 0.1;
      };
      for (const fin of [tail, dorsal, anal, ...pectorals]) fin.paintFn(rays);
    },
    update(params: ThreePetUpdateParams): void {
      const puff = smooth01(clamp(params.specialIntensity ?? 0, 0, 1) * 1.6);
      clock.step(params.timeSeconds, critterSpeedRatio(params), 0.8, 1.6);
      const phase = clock.phase;
      orientCritter(root, params, { yawBias: 0.55, pitchX: 0.2 });
      bodyRoot.position.y = Math.sin(phase * 0.45) * 0.05;
      bodyRoot.rotation.y = Math.sin(phase) * 0.06;
      // Puffing up: a rounder, much bigger ball with a little wobble
      const wobble = Math.sin(params.timeSeconds * 11) * 0.02 * puff;
      const grow = 1 + puff * 0.42;
      puffGroup.scale.set(
        grow * (1 - puff * 0.08) + wobble,
        grow * (1 + puff * 0.1) - wobble,
        grow * (1 + puff * 0.12),
      );
      // Spines: short nubs at rest, long when puffed
      const spikeLength = 0.25 + puff * 0.6;
      for (const spike of spikes) spike.scale.set(0.8 + puff * 0.3, spikeLength, 0.8 + puff * 0.3);

      tail.update((u, v) => {
        offset.set(0, 0, Math.sin(phase * 1.4 - v * 1.8 - u) * 0.08 * v);
        return offset;
      });
      for (const fin of [dorsal, anal]) {
        fin.update((u, v) => {
          offset.set(0, 0, Math.sin(phase * 2.2 - u * 3) * 0.04 * v);
          return offset;
        });
      }
      pectoralPivots.forEach((pivot, i) => {
        pivot.rotation.y = Math.sin(phase * 3.2 + i * Math.PI) * 0.65;
      });

      const closed = eyesClosedAmount(params);
      for (const eye of eyes) eye.scale.y = 1 - closed * 0.85;
      // Lips pout into a surprised "o" when puffed
      mouth.scale.setScalar(1 + puff * 0.45);

      tailAnchor.position.set(tailBase.x - 0.22, 0, Math.sin(phase * 1.4 - 1.8) * 0.08);
    },
    dispose(): void {
      spikeGeo.dispose();
      disposeObjectTree(root);
    },
  };
}

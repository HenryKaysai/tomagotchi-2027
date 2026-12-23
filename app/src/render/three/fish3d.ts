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
  ToneEllipsoid,
  VeilFin,
} from "./critterKit.ts";
import { clamp, disposeObjectTree, type ThreePetRig, type ThreePetUpdateParams } from "./types.ts";

const MODEL_SCALE = 1.45;
const BODY_CENTER = new THREE.Vector3(0.16, 0, 0);
const BODY_RADII = new THREE.Vector3(0.5, 0.3, 0.19);

function fract(v: number): number {
  return v - Math.floor(v);
}

/** Overlapping scale rims (0..1) on the fish's flank, for a unit-sphere direction */
function scaleRims(dir: THREE.Vector3): number {
  const a = dir.x * 9;
  const b = dir.y * 11;
  const row = Math.floor(b);
  const fx = fract(a + (row % 2 === 0 ? 0 : 0.5)) - 0.5;
  const fy = fract(b) - 0.5;
  const d = Math.hypot(fx, fy + 0.35);
  return smooth01((d - 0.42) / 0.07) * smooth01((0.5 - d) / 0.06);
}

/**
 * Betta-style little fish: a plump body with overlapping scales and a gill line, a huge
 * double-lobed veil tail with rays and ruffled edges, tall flowing dorsal and anal veils, long
 * pelvic streamers and small pectoral fans. Its exclusive move flares every fin open to show off.
 */
export function createFish3DRig(): ThreePetRig {
  const root = new THREE.Group();
  root.scale.setScalar(MODEL_SCALE);
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);
  const mats = createCritterMaterials();

  const body = new ToneEllipsoid(
    mats.skin,
    BODY_RADII,
    () => 0,
    () => 0,
    [56, 36],
    (p, d) => {
      // Round head, body narrowing into a slim tail stock; slightly arched back
      const back = smooth01((-d.x - 0.05) / 0.95);
      p.y *= 1 - back * 0.5;
      p.z *= 1 - back * 0.45;
      p.y += (1 - d.x * d.x) * 0.02;
      // Blunt little snout
      if (d.x > 0.6) p.x -= (d.x - 0.6) * 0.06;
    },
  );
  body.mesh.position.copy(BODY_CENTER);
  bodyRoot.add(body.mesh);

  const tailBase = new THREE.Vector3(BODY_CENTER.x - BODY_RADII.x * 0.9, 0.01, 0);

  // Ruffled, double-lobed veil tail
  const tailEdge = (u: number) => {
    const a = (u - 0.5) * Math.PI * 0.95;
    const lobes = 1 - Math.cos(u * Math.PI * 2) * 0.12;
    const ruffle = Math.sin(u * Math.PI * 9) * 0.025;
    const reach = (0.62 + ruffle) * lobes;
    return tailBase
      .clone()
      .add(new THREE.Vector3(-Math.cos(a) * reach - 0.05, Math.sin(a) * 0.72, 0));
  };
  const tail = new VeilFin(
    mats.fin,
    (u) => tailBase.clone().add(new THREE.Vector3(0, (u - 0.5) * 0.14, 0)),
    tailEdge,
    [44, 10],
  );
  bodyRoot.add(tail.mesh);

  const dorsal = new VeilFin(
    mats.fin,
    (u) => {
      const x = BODY_CENTER.x + 0.12 - u * 0.5;
      return new THREE.Vector3(x, BODY_RADII.y * 0.86 * (1 - u * 0.45), 0);
    },
    (u) => {
      const x = BODY_CENTER.x + 0.02 - u * 0.78;
      const ruffle = Math.sin(u * Math.PI * 6) * 0.02;
      return new THREE.Vector3(
        x,
        BODY_RADII.y + 0.12 + Math.sin(u * Math.PI * 0.9) * 0.16 + ruffle,
        0,
      );
    },
    [24, 8],
  );
  bodyRoot.add(dorsal.mesh);

  const anal = new VeilFin(
    mats.fin,
    (u) =>
      new THREE.Vector3(BODY_CENTER.x + 0.02 - u * 0.48, -BODY_RADII.y * 0.8 * (1 - u * 0.4), 0),
    (u) => {
      const ruffle = Math.sin(u * Math.PI * 7) * 0.02;
      return new THREE.Vector3(
        BODY_CENTER.x - 0.08 - u * 0.7,
        -BODY_RADII.y - 0.14 - Math.sin(u * Math.PI * 0.85) * 0.2 + ruffle,
        0,
      );
    },
    [24, 8],
  );
  bodyRoot.add(anal.mesh);

  // Long pelvic streamers hanging under the chest
  const pelvics: VeilFin[] = [];
  for (const side of [-1, 1]) {
    const fin = new VeilFin(
      mats.fin,
      (u) => new THREE.Vector3(BODY_CENTER.x + 0.18 - u * 0.05, -BODY_RADII.y * 0.85, side * 0.05),
      (u) =>
        new THREE.Vector3(
          BODY_CENTER.x + 0.05 - u * 0.2,
          -BODY_RADII.y - 0.3 - u * 0.04,
          side * (0.07 + u * 0.03),
        ),
      [4, 8],
    );
    bodyRoot.add(fin.mesh);
    pelvics.push(fin);
  }

  const pectorals: THREE.Group[] = [];
  const pectoralFins: VeilFin[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(BODY_CENTER.x + 0.16, -0.06, side * BODY_RADII.z * 0.92);
    const fin = new VeilFin(
      mats.fin,
      (u) => new THREE.Vector3(0, (u - 0.5) * 0.06, 0),
      (u) =>
        new THREE.Vector3(
          -0.05 - Math.sin(u * Math.PI) * 0.15,
          (u - 0.5) * 0.18 - 0.03,
          side * 0.05,
        ),
      [8, 4],
    );
    pivot.add(fin.mesh);
    bodyRoot.add(pivot);
    pectorals.push(pivot);
    pectoralFins.push(fin);
  }

  // Face: big shiny eyes, pouty lips, smile and blush
  const eyes: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const { point, normal } = ellipsoidPoint(
      BODY_CENTER,
      BODY_RADII,
      new THREE.Vector3(0.72, 0.24, side * 0.66),
    );
    const eye = createDotEye(mats, 0.064, normal);
    eye.position.copy(point).addScaledVector(normal, 0.014);
    bodyRoot.add(eye);
    eyes.push(eye);
    const cheek = ellipsoidPoint(
      BODY_CENTER,
      BODY_RADII,
      new THREE.Vector3(0.78, -0.16, side * 0.6),
    );
    bodyRoot.add(createBlush(mats, 0.04, cheek.point, cheek.normal));
  }
  const lipAt = ellipsoidPoint(BODY_CENTER, BODY_RADII, new THREE.Vector3(1, -0.1, 0));
  const lips: THREE.Mesh[] = [];
  for (const dy of [0.016, -0.016]) {
    const lip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 14, 10), mats.accent);
    lip.scale.set(0.7, 0.55, 1.25);
    lip.position.copy(lipAt.point).add(new THREE.Vector3(0.004, dy, 0));
    bodyRoot.add(lip);
    lips.push(lip);
  }
  const smilePoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) {
    const u = (i / 8) * 2 - 1;
    const p = ellipsoidPoint(
      BODY_CENTER,
      BODY_RADII,
      new THREE.Vector3(0.96, -0.1 - (1 - u * u) * 0.03 + u * u * 0.04, u * 0.36),
    );
    smilePoints.push(p.point.addScaledVector(p.normal, 0.004));
  }
  bodyRoot.add(createSmile(mats, smilePoints, 0.006));

  const tailAnchor = new THREE.Object3D();
  bodyRoot.add(tailAnchor);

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
      const iridescent = c.body.clone().lerp(c.accent, 0.45);
      const rim = c.shade.clone();
      body.paintFn((d, out) => {
        // Back tinted toward the accent, pale belly, lighter face, scale rims and a gill arc
        out.copy(c.body).lerp(iridescent, smooth01((d.y - 0.1) / 0.6) * 0.6);
        out.lerp(c.belly, smooth01((-d.y + 0.05) / 0.6) * 0.85);
        out.lerp(c.belly, smooth01((d.x - 0.7) / 0.3) * 0.35);
        const flank = smooth01((0.5 - d.x) / 0.3) * smooth01((d.y + 0.35) / 0.4);
        out.lerp(rim, scaleRims(d) * flank * 0.35);
        const gill = smooth01((0.035 - Math.abs(d.x - 0.5 + d.y * d.y * 0.4)) / 0.025);
        out.lerp(rim, gill * smooth01((0.75 - Math.abs(d.y)) / 0.3) * 0.5);
      });
      const finRoot = c.body.clone().lerp(c.accent, 0.4);
      const finEdge = c.accent.clone();
      const rayColor = c.accentTip.clone().lerp(c.body, 0.3);
      const raysFor = (count: number) => (u: number, v: number, out: THREE.Color) => {
        const ray =
          smooth01((Math.cos(u * Math.PI * count) - 0.55) / 0.45) * smooth01((0.92 - v) / 0.2);
        out
          .copy(finRoot)
          .lerp(finEdge, v ** 1.2)
          .lerp(rayColor, ray * 0.45);
        // Pale see-through tip at the very edge
        out.lerp(c.belly, smooth01((v - 0.88) / 0.12) * 0.25);
        return 0.42 + v * 0.38 + ray * 0.12;
      };
      tail.paintFn(raysFor(22));
      dorsal.paintFn(raysFor(12));
      anal.paintFn(raysFor(12));
      for (const fin of [...pelvics, ...pectoralFins]) fin.paintFn(raysFor(5));
    },
    update(params: ThreePetUpdateParams): void {
      const flare = smooth01(clamp(params.specialIntensity ?? 0, 0, 1) * 1.4);
      clock.step(params.timeSeconds, critterSpeedRatio(params), 0.55, 1.1);
      const phase = clock.phase;
      const speed = clock.speed;
      orientCritter(root, params, { yawBias: 0.5, pitchX: 0.2 });
      bodyRoot.position.y = Math.sin(phase * 0.5) * 0.04;
      bodyRoot.rotation.y = Math.sin(phase) * (0.05 + speed * 0.06);
      // Showing off: puffs the chest and lifts the head a little
      bodyRoot.rotation.z = flare * 0.08;

      const sway = 0.12 + speed * 0.18;
      tail.update((u, v) => {
        const wave = Math.sin(phase - v * 2.4 - Math.abs(u - 0.5) * 1.4) * sway * v;
        // Billowing folds that travel outward
        const fold =
          Math.sin(params.timeSeconds * 2.2 + u * 9 - v * 3) * 0.035 * v * (1 - flare * 0.6);
        offset.set(-v * flare * 0.06, (u - 0.5) * v * 0.3 * flare, wave + fold);
        return offset;
      });
      const finWave = (u: number, v: number, amount: number) => {
        offset.set(0, 0, Math.sin(phase * 1.1 - u * 3 - v * 1.5) * amount * v);
        return offset;
      };
      dorsal.update((u, v) => {
        const o = finWave(u, v, 0.06 + speed * 0.05);
        o.y += v * flare * 0.1;
        o.x -= v * (1 - flare) * speed * 0.05;
        return o;
      });
      anal.update((u, v) => {
        const o = finWave(u, v, 0.06 + speed * 0.05);
        o.y -= v * flare * 0.1;
        o.x -= v * (1 - flare) * speed * 0.05;
        return o;
      });
      pelvics.forEach((fin, i) => {
        fin.update((_u, v) => {
          offset.set(
            -v * (0.05 + speed * 0.12),
            v * speed * 0.06,
            Math.sin(phase * 1.3 + i * Math.PI - v * 2) * 0.05 * v +
              (i === 0 ? -1 : 1) * flare * v * 0.08,
          );
          return offset;
        });
      });
      pectorals.forEach((pivot, i) => {
        pivot.rotation.y = Math.sin(phase * 2.4 + i * Math.PI) * 0.5;
      });

      const closed = eyesClosedAmount(params);
      for (const eye of eyes) eye.scale.y = 1 - closed * 0.85;
      for (const lip of lips) lip.scale.z = 1.25 + flare * 0.3;

      tailAnchor.position.set(tailBase.x - 0.55, 0, Math.sin(phase - 2.4) * sway);
    },
    dispose(): void {
      disposeObjectTree(root);
    },
  };
}

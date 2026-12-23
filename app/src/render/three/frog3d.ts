import * as THREE from "three";
import type { SpeciesColorPalette } from "../../core/species/index.ts";
import {
  clamp,
  disposeObjectTree,
  parseCssColor,
  type ThreePetRig,
  type ThreePetUpdateParams,
} from "./types.ts";

// Swimming frog built from parts: a long streamlined body that continues into a pointed,
// flat head, a dark stripe along each flank, short arms under the chest and very long
// jointed hind legs (thigh, shin, tarsus, long webbed toes) that trail behind in the glide.
// Axes: +x forward (snout), +y up, +z to the frog's left.

// Head ellipsoid: long and flat, wider than tall, flowing out of the body
export const FROG_HEAD_CENTER = new THREE.Vector3(0.32, 0.0, 0);
export const FROG_HEAD_RADII = new THREE.Vector3(0.27, 0.15, 0.235);

const BODY_CENTER = new THREE.Vector3(-0.16, -0.03, 0);
const BODY_RADII = new THREE.Vector3(0.52, 0.17, 0.22);
// Sitting posture leans the body back; while swimming it lies flat and streamlined
const BODY_LEAN_SITTING = 0.42;
const BODY_LEAN_SWIMMING = 0.02;

/** Unit-sphere point -> body shape: flat belly, back humped toward the hips, tapered rump */
function shapeBody(p: THREE.Vector3): THREE.Vector3 {
  const taper = 1 - clamp(-p.x - 0.4, 0, 1) * 0.35;
  const flatBelly = p.y < 0 ? 0.75 : 1 + clamp(-p.x * 0.5 + 0.2, 0, 1) * 0.12;
  return p.set(p.x, p.y * flatBelly * taper, p.z * taper);
}

function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

/**
 * Breaststroke ("frog kick") leg extension over one stroke cycle in [0, 1):
 * a fast power kick that straightens the legs, a glide with the legs extended,
 * then a slow recovery that folds them back. 0 = folded, 1 = fully extended.
 */
export function frogKickExtension(cycle: number): number {
  const c = ((cycle % 1) + 1) % 1;
  if (c < 0.18) {
    return smoothstep(c / 0.18);
  }
  if (c < 0.5) {
    return 1;
  }
  return 1 - smoothstep((c - 0.5) / 0.5);
}

/**
 * Point on the front of the head at height y and sideways offset z (rig space), used to lay
 * the face features flush on the head. Returns null outside the head silhouette.
 */
export function frogHeadFrontPoint(y: number, z: number): THREE.Vector3 | null {
  const dy = (y - FROG_HEAD_CENTER.y) / FROG_HEAD_RADII.y;
  const dz = z / FROG_HEAD_RADII.z;
  const inside = 1 - dy * dy - dz * dz;
  if (inside <= 0) {
    return null;
  }
  return new THREE.Vector3(FROG_HEAD_CENTER.x + FROG_HEAD_RADII.x * Math.sqrt(inside), y, z);
}

function headPoint(y: number, z: number): THREE.Vector3 {
  return frogHeadFrontPoint(y, z) ?? FROG_HEAD_CENTER.clone();
}

function headNormal(p: THREE.Vector3): THREE.Vector3 {
  const r = FROG_HEAD_RADII;
  const c = FROG_HEAD_CENTER;
  return new THREE.Vector3(
    (p.x - c.x) / (r.x * r.x),
    (p.y - c.y) / (r.y * r.y),
    (p.z - c.z) / (r.z * r.z),
  ).normalize();
}

interface ToneSphere {
  geo: THREE.SphereGeometry;
  /** Cream belly weight per vertex */
  weights: number[];
  /** Dark flank stripe weight per vertex */
  stripes: number[];
  colors: THREE.BufferAttribute;
}

/** Unit sphere with per-vertex belly and flank-stripe weights computed from its local direction */
function createToneSphere(
  widthSegments: number,
  heightSegments: number,
  bellyWeight: (dir: THREE.Vector3) => number,
  stripeWeight: (dir: THREE.Vector3) => number,
): ToneSphere {
  const geo = new THREE.SphereGeometry(1, widthSegments, heightSegments);
  const pos = geo.attributes.position;
  const count = pos?.count ?? 0;
  const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  geo.setAttribute("color", colors);
  const weights: number[] = [];
  const stripes: number[] = [];
  const dir = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    dir.set(pos?.getX(i) ?? 0, pos?.getY(i) ?? 0, pos?.getZ(i) ?? 0).normalize();
    weights.push(clamp(bellyWeight(dir), 0, 1));
    stripes.push(clamp(stripeWeight(dir), 0, 1));
  }
  return { geo, weights, stripes, colors };
}

/** 1 inside [center - half, center + half], fading to 0 over `soft` on each side */
function band(value: number, center: number, half: number, soft: number): number {
  return 1 - smoothstep((Math.abs(value - center) - half) / soft);
}

/** Flat webbed foot/hand: toes fan out forward, each ending in a round sticky pad */
function createWebbedFoot(
  mat: THREE.Material,
  webMat: THREE.Material,
  side: number,
  size: number,
  toeAngles: readonly number[],
  toeStretch = 1,
): THREE.Group {
  const foot = new THREE.Group();
  const toeLength = 0.13 * size * toeStretch;
  const toeGeo = new THREE.CapsuleGeometry(0.016 * size, toeLength, 6, 10);
  const padGeo = new THREE.SphereGeometry(0.026 * size, 12, 10);
  const tips: THREE.Vector2[] = [];
  for (const a of toeAngles) {
    const dir = new THREE.Vector3(Math.cos(a), 0, side * Math.sin(a)).normalize();
    const toe = new THREE.Mesh(toeGeo, mat);
    toe.position.copy(dir).multiplyScalar(toeLength * 0.6);
    toe.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    foot.add(toe);
    const tip = dir.clone().multiplyScalar(toeLength * 1.2);
    const pad = new THREE.Mesh(padGeo, mat);
    pad.position.copy(tip);
    pad.scale.set(1, 0.55, 1);
    foot.add(pad);
    tips.push(new THREE.Vector2(tip.x, tip.z));
  }
  // Thin web between the toes
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  for (const t of tips) {
    shape.lineTo(t.x * 0.82, -t.y * 0.82);
  }
  shape.lineTo(0, 0);
  const web = new THREE.Mesh(new THREE.ShapeGeometry(shape), webMat);
  web.rotation.x = -Math.PI / 2;
  web.position.y = -0.004;
  foot.add(web);
  // Palm
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.042 * size, 14, 10), mat);
  palm.scale.set(1.3, 0.5, 1);
  foot.add(palm);
  return foot;
}

interface FrogHindLeg {
  hip: THREE.Group;
  knee: THREE.Group;
  ankle: THREE.Group;
  heel: THREE.Group;
  side: number;
}

// Very long legs, like a real frog: extended they are almost as long as the whole body
const THIGH_LENGTH = 0.3;
const SHIN_LENGTH = 0.31;
const TARSUS_LENGTH = 0.17;

/** Tapered limb segment from the joint along +x */
function createSegment(mat: THREE.Material, length: number, r0: number, r1: number): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(r1, r0, length, 14, 1);
  geo.rotateZ(-Math.PI / 2);
  geo.translate(length * 0.5, 0, 0);
  return new THREE.Mesh(geo, mat);
}

/** Each segment points along its local +x; joints rotate around y (spread) and z (droop) */
function createHindLeg(mat: THREE.Material, webMat: THREE.Material, side: number): FrogHindLeg {
  const hip = new THREE.Group();
  // Muscular thigh
  const thigh = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 16), mat);
  thigh.scale.set(THIGH_LENGTH * 0.56, 0.062, 0.066);
  thigh.position.x = THIGH_LENGTH * 0.5;
  hip.add(thigh);

  const knee = new THREE.Group();
  knee.position.x = THIGH_LENGTH;
  hip.add(knee);
  const kneeBall = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 10), mat);
  knee.add(kneeBall);
  // Shin: thick calf tapering to the ankle
  knee.add(createSegment(mat, SHIN_LENGTH, 0.044, 0.026));
  const calf = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), mat);
  calf.scale.set(SHIN_LENGTH * 0.32, 0.042, 0.044);
  calf.position.x = SHIN_LENGTH * 0.33;
  knee.add(calf);

  const ankle = new THREE.Group();
  ankle.position.x = SHIN_LENGTH;
  knee.add(ankle);
  ankle.add(new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 8), mat));
  // Long tarsus: the extra "segment" that makes frog legs look so long
  ankle.add(createSegment(mat, TARSUS_LENGTH, 0.025, 0.018));

  const heel = new THREE.Group();
  heel.position.x = TARSUS_LENGTH;
  ankle.add(heel);
  // Long webbed toes: the paddle that pushes the water
  const foot = createWebbedFoot(mat, webMat, side, 1.15, [-0.42, -0.14, 0.14, 0.42], 1.45);
  heel.add(foot);
  return { hip, knee, ankle, heel, side };
}

// Absolute directions (radians from forward, toward the frog's outer side) of each segment.
// Folded = crouched "Z" (thigh forward, shin back, tarsus and toes forward); extended = the
// legs trail almost straight behind, as in the glide after a kick.
const LEG_FOLDED = { thigh: 0.72, shin: 2.85, tarsus: 0.8, foot: 0.45 };
const LEG_EXTENDED = { thigh: 2.78, shin: 2.95, tarsus: 3.02, foot: 3.08 };

function poseHindLeg(leg: FrogHindLeg, extension: number, droop: number): void {
  const e = clamp(extension, 0, 1);
  const thigh = THREE.MathUtils.lerp(LEG_FOLDED.thigh, LEG_EXTENDED.thigh, e);
  const shin = THREE.MathUtils.lerp(LEG_FOLDED.shin, LEG_EXTENDED.shin, e);
  const tarsus = THREE.MathUtils.lerp(LEG_FOLDED.tarsus, LEG_EXTENDED.tarsus, e);
  const foot = THREE.MathUtils.lerp(LEG_FOLDED.foot, LEG_EXTENDED.foot, e);
  // rotation.y = +a turns +x toward -z, so the outer side (+z for side = 1) needs -side
  leg.hip.rotation.set(0, -leg.side * thigh, -droop);
  leg.knee.rotation.set(0, -leg.side * (shin - thigh), droop * 0.4);
  leg.ankle.rotation.set(0, -leg.side * (tarsus - shin), droop * 0.3);
  leg.heel.rotation.set(0, -leg.side * (foot - tarsus), droop * 0.3);
}

function createFrontArm(mat: THREE.Material, webMat: THREE.Material, side: number): THREE.Group {
  const arm = new THREE.Group();
  const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.12, 8, 12), mat);
  limb.position.y = -0.075;
  limb.rotation.z = -0.15;
  limb.rotation.x = side * 0.12;
  arm.add(limb);
  const hand = createWebbedFoot(mat, webMat, side, 0.6, [-0.5, -0.15, 0.2, 0.55], 1.2);
  hand.position.set(0.03, -0.15, side * 0.015);
  arm.add(hand);
  return arm;
}

export function createFrog3DRig(): ThreePetRig {
  const root = new THREE.Group();
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.38,
    clearcoat: 0.45,
    clearcoatRoughness: 0.28,
    // A little self-light keeps the cream belly from turning grey in the shade
    emissive: 0xffffff,
    emissiveIntensity: 0.07,
  });
  const limbMat = new THREE.MeshPhysicalMaterial({
    color: 0x4ade80,
    roughness: 0.4,
    clearcoat: 0.35,
  });
  const webMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    roughness: 0.5,
    side: THREE.DoubleSide,
  });
  const spotMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.5 });
  const scleraMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.2,
    clearcoat: 0.6,
    emissive: 0xffffff,
    emissiveIntensity: 0.12,
  });
  const pupilMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    clearcoat: 1.0,
  });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.4 });
  const openMouthMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.35 });
  const throatMat = new THREE.MeshPhysicalMaterial({
    color: 0xfefce8,
    roughness: 0.3,
    clearcoat: 0.5,
    emissive: 0xfefce8,
    emissiveIntensity: 0.2,
    transparent: true,
    opacity: 0.95,
  });
  const blushMat = new THREE.MeshStandardMaterial({
    color: 0xec4899,
    transparent: true,
    opacity: 0.7,
    roughness: 0.65,
  });

  const toneParts: ToneSphere[] = [];

  // 1. Long streamlined body: cream belly, dark stripe along each flank
  const bodyGroup = new THREE.Group();
  bodyGroup.position.copy(BODY_CENTER);
  bodyGroup.rotation.z = BODY_LEAN_SITTING;
  const bodyTone = createToneSphere(
    48,
    28,
    (d) => smoothstep((-0.12 - d.y) / 0.25),
    (d) =>
      band(d.y, 0.4, 0.13, 0.1) * smoothstep(Math.abs(d.z) / 0.5) * smoothstep((d.x + 0.4) / 0.5),
  );
  // Flat belly, back slightly humped toward the hips, rump tapering into the legs
  const bodyPos = bodyTone.geo.attributes.position;
  const shaped = new THREE.Vector3();
  for (let i = 0; i < (bodyPos?.count ?? 0); i++) {
    shapeBody(shaped.set(bodyPos?.getX(i) ?? 0, bodyPos?.getY(i) ?? 0, bodyPos?.getZ(i) ?? 0));
    bodyPos?.setXYZ(i, shaped.x, shaped.y, shaped.z);
  }
  bodyTone.geo.computeVertexNormals();
  const bodyMesh = new THREE.Mesh(bodyTone.geo, skinMat);
  bodyMesh.scale.copy(BODY_RADII);
  bodyGroup.add(bodyMesh);
  toneParts.push(bodyTone);
  bodyRoot.add(bodyGroup);
  // Rump, between the kicking legs: where the swim wake starts
  const tailAnchor = new THREE.Object3D();
  tailAnchor.position.set(-BODY_RADII.x, 0, 0);
  bodyGroup.add(tailAnchor);

  // Spots on the back (children of the leaning body group)
  const spotGeo = new THREE.SphereGeometry(0.055, 14, 10);
  spotGeo.scale(1.25, 0.3, 1);
  const spotDirs: Array<[number, number, number]> = [
    [-0.15, 0.9, 0.35],
    [0.25, 0.85, -0.4],
    [-0.5, 0.75, -0.3],
    [0.5, 0.8, 0.3],
    [-0.75, 0.6, 0.35],
    [-0.1, 0.6, -0.75],
  ];
  for (const [dx, dy, dz] of spotDirs) {
    const unit = shapeBody(new THREE.Vector3(dx, dy, dz).normalize());
    const p = unit.clone().multiply(BODY_RADII);
    const n = new THREE.Vector3(
      p.x / BODY_RADII.x ** 2,
      p.y / BODY_RADII.y ** 2,
      p.z / BODY_RADII.z ** 2,
    ).normalize();
    const spot = new THREE.Mesh(spotGeo, spotMat);
    spot.position.copy(p).addScaledVector(n, -0.008);
    spot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    bodyGroup.add(spot);
  }

  // 2. Long flat head with a cream lower jaw and the flank stripe running to the eye
  const headTone = createToneSphere(
    48,
    32,
    (d) => smoothstep((-0.2 - d.y) / 0.3),
    (d) =>
      band(d.y, 0.32, 0.12, 0.1) *
      smoothstep(Math.abs(d.z) / 0.55) *
      smoothstep((0.55 - d.x) / 0.4),
  );
  const headMesh = new THREE.Mesh(headTone.geo, skinMat);
  headMesh.position.copy(FROG_HEAD_CENTER);
  headMesh.scale.copy(FROG_HEAD_RADII);
  toneParts.push(headTone);
  bodyRoot.add(headMesh);

  // 3. Eyes: domes on top of the head, eyes looking forward and to the side
  const openEyes: THREE.Group[] = [];
  const closedEyes: THREE.Mesh[] = [];
  const domeCenters: THREE.Vector3[] = [];
  for (const side of [-1, 1]) {
    const domeCenter = new THREE.Vector3(0.35, 0.12, side * 0.13);
    domeCenters.push(domeCenter);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.095, 26, 20), limbMat);
    dome.position.copy(domeCenter);
    dome.scale.set(1.05, 0.9, 0.95);
    bodyRoot.add(dome);

    const eyeYaw = -side * 0.55;
    const outward = new THREE.Vector3(Math.cos(eyeYaw), 0, -Math.sin(eyeYaw));
    const eyeCenter = domeCenter
      .clone()
      .addScaledVector(outward, 0.058)
      .add(new THREE.Vector3(0, 0.018, 0));
    const eye = new THREE.Group();
    eye.position.copy(eyeCenter);
    eye.rotation.y = eyeYaw;
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.072, 24, 18), scleraMat);
    sclera.scale.set(0.62, 1, 1);
    eye.add(sclera);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.052, 22, 16), pupilMat);
    pupil.scale.set(0.5, 0.95, 0.95);
    pupil.position.set(0.027, -0.006, 0);
    eye.add(pupil);
    const highlight = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), whiteMat);
    highlight.position.set(0.055, 0.023, -side * 0.015);
    eye.add(highlight);
    const highlightSmall = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), whiteMat);
    highlightSmall.position.set(0.055, -0.023, side * 0.02);
    eye.add(highlightSmall);
    bodyRoot.add(eye);
    openEyes.push(eye);

    // Happy closed eye: an upward arc in the eye's own frame
    const blinkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.045, -0.012, -0.05),
      new THREE.Vector3(0.058, 0.02, 0),
      new THREE.Vector3(0.045, -0.012, 0.05),
    ]);
    const blink = new THREE.Mesh(new THREE.TubeGeometry(blinkCurve, 14, 0.01, 8, false), mouthMat);
    blink.position.copy(eyeCenter);
    blink.rotation.y = eyeYaw;
    blink.visible = false;
    bodyRoot.add(blink);
    closedEyes.push(blink);
  }

  // 4. Face: ear-to-ear smile, cheeks, nostrils, brows and open mouth
  const mouthY = FROG_HEAD_CENTER.y - 0.035;
  const smilePoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 16; i++) {
    const u = (i / 16) * 2 - 1;
    const z = u * 0.205;
    // Gentle U across the snout whose corners curl up
    const y = mouthY - (1 - u * u) * 0.022 + u ** 6 * 0.03;
    const p = headPoint(y, z);
    smilePoints.push(p.addScaledVector(headNormal(p), 0.004));
  }
  const smileMesh = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(smilePoints), 48, 0.011, 8, false),
    mouthMat,
  );
  bodyRoot.add(smileMesh);

  const openMouthMesh = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 14), openMouthMat);
  const openMouthAnchor = headPoint(mouthY - 0.025, 0);
  openMouthMesh.position.copy(openMouthAnchor).addScaledVector(headNormal(openMouthAnchor), -0.012);
  openMouthMesh.scale.set(0.35, 0.6, 1.6);
  openMouthMesh.visible = false;
  bodyRoot.add(openMouthMesh);

  const cheeks: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const cheekPoint = headPoint(mouthY + 0.03, side * 0.17);
    const cheekNormal = headNormal(cheekPoint);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 12), blushMat);
    cheek.scale.set(0.3, 0.62, 1);
    cheek.position.copy(cheekPoint).addScaledVector(cheekNormal, 0.003);
    cheek.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), cheekNormal);
    bodyRoot.add(cheek);
    cheeks.push(cheek);

    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), mouthMat);
    nostril.position.copy(headPoint(FROG_HEAD_CENTER.y + 0.05, side * 0.045));
    bodyRoot.add(nostril);
  }

  const browsGroup = new THREE.Group();
  browsGroup.visible = false;
  for (const [i, side] of [-1, 1].entries()) {
    const dome = domeCenters[i] ?? FROG_HEAD_CENTER;
    const brow = new THREE.CatmullRomCurve3([
      dome.clone().add(new THREE.Vector3(0.02, 0.12, side * 0.08)),
      dome.clone().add(new THREE.Vector3(0.07, 0.085, -side * 0.03)),
    ]);
    browsGroup.add(new THREE.Mesh(new THREE.TubeGeometry(brow, 8, 0.011, 8, false), mouthMat));
  }
  bodyRoot.add(browsGroup);

  // 5. Vocal sac under the chin that inflates when croaking
  const throat = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 18), throatMat);
  const throatBase = new THREE.Vector3(FROG_HEAD_CENTER.x + 0.1, FROG_HEAD_CENTER.y - 0.13, 0);
  throat.position.copy(throatBase);
  bodyRoot.add(throat);

  // 6. Short front arms under the chest
  const arms: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const arm = createFrontArm(limbMat, webMat, side);
    arm.position.set(0.16, -0.12, side * 0.13);
    bodyRoot.add(arm);
    arms.push(arm);
  }

  // 7. Jointed hind legs on both sides of the rump
  const legs: FrogHindLeg[] = [];
  for (const side of [-1, 1]) {
    const leg = createHindLeg(limbMat, webMat, side);
    leg.hip.position.set(-0.56, -0.04, side * 0.1);
    poseHindLeg(leg, 0, 0.3);
    bodyRoot.add(leg.hip);
    legs.push(leg);
  }

  let appliedKey = "";
  // Stroke phase is accumulated frame by frame: deriving it from time * frequency makes the
  // legs jitter wildly whenever the speed (and so the frequency) changes
  let strokePhase = 0;
  let smoothSpeed = 0;
  let lastTime: number | null = null;

  return {
    root,
    tailAnchor,
    applyPalette(palette: SpeciesColorPalette): void {
      const key = `${palette.body}|${palette.bodyShade}|${palette.belly}|${palette.accent}|${palette.eye}`;
      if (key === appliedKey) {
        return;
      }
      appliedKey = key;

      const bodyColor = parseCssColor(palette.body).color;
      const bellyColor = parseCssColor(palette.belly).color;
      const shadeColor = parseCssColor(palette.bodyShade).color;
      const skinColor = bodyColor.clone().lerp(shadeColor, 0.15);
      const stripeColor = parseCssColor(palette.accent).color.lerp(
        parseCssColor(palette.outline).color,
        0.3,
      );
      const c = new THREE.Color();
      for (const part of toneParts) {
        for (let i = 0; i < part.weights.length; i++) {
          c.copy(skinColor).lerp(bellyColor, part.weights[i] ?? 0);
          c.lerp(stripeColor, (part.stripes[i] ?? 0) * 0.8);
          part.colors.setXYZ(i, c.r, c.g, c.b);
        }
        part.colors.needsUpdate = true;
      }

      limbMat.color.copy(skinColor);
      webMat.color.copy(skinColor.clone().lerp(shadeColor, 0.35));
      spotMat.color.copy(parseCssColor(palette.accent).color);
      pupilMat.color.copy(parseCssColor(palette.eye).color);
      mouthMat.color.copy(parseCssColor(palette.outline).color);
      // Creamy, slightly golden vocal sac
      throatMat.color.copy(bellyColor.clone().lerp(parseCssColor(palette.accentTip).color, 0.3));
      throatMat.emissive.copy(throatMat.color);
      blushMat.color.copy(parseCssColor(palette.cheek).color);
    },
    update(params: ThreePetUpdateParams): void {
      const { state, timeSeconds, expression, isDragging, isEating, isPerching, grumpyIntensity } =
        params;
      const hopBoost = clamp(params.hopIntensity ?? 0, 0, 1);
      const croak = clamp(params.croakIntensity ?? 0, 0, 1);

      const dt = lastTime === null ? 0 : clamp(timeSeconds - lastTime, 0, 0.1);
      lastTime = timeSeconds;
      const targetSpeed = isDragging ? 0 : isPerching ? 0.15 : clamp(state.speed / 110, 0, 1);
      // Ease toward the real speed so slowing down settles into gentle treading
      smoothSpeed += (targetSpeed - smoothSpeed) * (1 - Math.exp(-dt * 3));
      const speedRatio = smoothSpeed;

      // 0 = sitting on a window edge, 1 = swimming flat through the "water"
      const swim = isPerching ? 0 : 0.55 + speedRatio * 0.45;

      const normFacing = clamp(state.facing, -1, 1);
      const baseYaw = (1 - normFacing) * 0.5 * Math.PI;
      // Three-quarter view at rest so the face reads; almost in profile while swimming so the
      // long legs and the kick show, like a frog seen through an aquarium glass
      const yawBias = 0.95 - swim * 0.55;
      root.rotation.y = baseYaw + (normFacing >= 0 ? -yawBias : yawBias);
      root.rotation.z =
        clamp(state.tilt, -0.45, 0.45) * 0.5 +
        (isDragging ? Math.sin(timeSeconds * 8.2) * 0.16 : 0);
      // Seen a little more from above while swimming so the legs spread out on screen
      root.rotation.x = 0.26 + swim * 0.12;
      bodyGroup.rotation.z = THREE.MathUtils.lerp(BODY_LEAN_SITTING, BODY_LEAN_SWIMMING, swim);

      // Breaststroke: faster strokes when moving fast, slow treading when idle
      const strokeHz = 0.45 + speedRatio * 0.95;
      strokePhase = (strokePhase + dt * strokeHz) % 1;
      const cycle = strokePhase;
      const kick = frogKickExtension(cycle);
      const idleTread = 0.22 + kick * 0.35;
      let extension = THREE.MathUtils.lerp(idleTread, kick, speedRatio);
      if (isPerching) {
        extension = 0;
      }
      if (isDragging) {
        extension = 0.75 + Math.sin(timeSeconds * 9) * 0.2;
      }
      // Poke: one strong kick away
      extension = Math.max(extension, hopBoost);
      const droop = 0.3 * (1 - swim) + 0.08;
      for (const leg of legs) {
        poseHindLeg(leg, extension, droop);
      }

      // The power kick pushes the body forward, then it glides
      const c = ((cycle % 1) + 1) % 1;
      const thrust = c < 0.5 ? Math.sin((c / 0.5) * Math.PI) : 0;
      const surge = (thrust * (0.35 + speedRatio * 0.65) + hopBoost) * swim;
      const breathe = Math.sin(timeSeconds * 2.6) * 0.01;
      bodyRoot.position.set(
        surge * 0.06,
        Math.sin(timeSeconds * 1.7) * 0.02 * swim +
          (isDragging ? Math.sin(timeSeconds * 7.5) * 0.05 : 0),
        0,
      );
      // Streamlines (longer, thinner) during the kick
      bodyRoot.scale.set(1 + surge * 0.05 + breathe, 1 - surge * 0.03 - breathe, 1 - surge * 0.03);
      bodyRoot.rotation.z = -surge * 0.05;

      // Arms: tucked back along the body during the kick, sweep forward-out to steer on recovery
      for (let i = 0; i < arms.length; i++) {
        const arm = arms[i];
        if (!arm) continue;
        const side = i === 0 ? -1 : 1;
        if (isDragging) {
          arm.rotation.set(0, 0, Math.sin(timeSeconds * 10 + i) * 0.4);
          continue;
        }
        const tuck = extension;
        arm.rotation.set(
          -side * (0.15 + (1 - tuck) * 0.45) * swim,
          0,
          THREE.MathUtils.lerp(0, -0.35 - tuck * 0.85, swim),
        );
      }

      // Vocal sac: soft breathing pulse, big balloon when croaking
      const throatSize = 0.38 + Math.max(0, Math.sin(timeSeconds * 2.6)) * 0.07 + croak * 0.95;
      throat.scale.set(throatSize * 0.85, throatSize * 0.75, throatSize);
      throat.position.set(
        throatBase.x - 0.06 + croak * 0.1,
        throatBase.y - croak * 0.04,
        throatBase.z,
      );

      const blinkCycle = timeSeconds % 3.8;
      const isBlinking = blinkCycle > 3.66;
      const showClosedEyes = isBlinking || expression === "happy" || isEating || croak > 0.4;
      for (let i = 0; i < openEyes.length; i++) {
        const open = openEyes[i];
        const closed = closedEyes[i];
        if (open) open.visible = !showClosedEyes;
        if (closed) closed.visible = showClosedEyes;
      }

      const puff = expression === "grumpy_cute" ? clamp(grumpyIntensity, 0, 1) : 0;
      for (const cheek of cheeks) {
        cheek.scale.set(0.3 + puff * 0.15, 0.62 + puff * 0.3, 1 + puff * 0.35);
      }
      blushMat.opacity = 0.7 + puff * 0.2;
      browsGroup.visible = expression === "grumpy_cute";

      if (isEating) {
        smileMesh.visible = false;
        openMouthMesh.visible = true;
        const chew = (Math.sin(timeSeconds * 15) + 1) * 0.5;
        openMouthMesh.scale.set(0.35, 0.35 + chew * 0.55, 1.6);
      } else {
        smileMesh.visible = expression !== "grumpy_cute";
        openMouthMesh.visible = false;
      }
    },
    dispose(): void {
      disposeObjectTree(root);
    },
  };
}

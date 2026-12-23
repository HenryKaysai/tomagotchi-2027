import * as THREE from "three";
import type { SpeciesColorPalette } from "../../core/species/index.ts";
import {
  clamp,
  disposeObjectTree,
  parseCssColor,
  type ThreePetRig,
  type ThreePetUpdateParams,
} from "./types.ts";

interface BodyVertexRef {
  x: number;
  y: number;
  z: number;
  t: number;
  isBelly: boolean;
  /** Weight of the toy-style scale ring on the tail (0 = none, 1 = ring centre) */
  scale: number;
}

interface FinVertexRef {
  x: number;
  y: number;
  z: number;
  t: number;
  /** 0 at the body edge, 1 at the free edge of the membrane */
  row: number;
}

interface BodyProfile {
  x: number;
  rx: number;
  ry: number;
  centerY: number;
}

// Short, broad axolotl cushion head (t = 0..0.30, x = +0.78 -> +0.26), tucked neck, plump body & curved paddle tail
function sampleBodyProfile(t: number): BodyProfile {
  const clampedT = clamp(t, 0, 1);
  const x =
    clampedT <= 0.3 ? 0.78 - (clampedT / 0.3) * 0.52 : 0.26 - ((clampedT - 0.3) / 0.7) * 1.62;

  if (clampedT <= 0.3) {
    const headU = clampedT / 0.3;
    if (headU <= 0.55) {
      // Flat wedge-shaped snout that widens toward the gills (real axolotl: broad, flat, sloping head)
      const s = clamp(headU / 0.55, 0, 1);
      const dome = Math.sin(s * Math.PI * 0.5);
      return {
        x,
        rx: 0.004 + dome ** 0.5 * 0.64,
        ry: 0.004 + dome ** 0.55 * 0.3,
        centerY: -0.035 * (1 - s) ** 1.5 + 0.012,
      };
    }

    // Long smooth blend from the wide cheeks into the torso (no neck collar)
    const backU = (headU - 0.55) / 0.45;
    const ease = 0.5 - 0.5 * Math.cos(backU * Math.PI);
    return {
      x,
      rx: 0.644 - ease * 0.284,
      ry: 0.304 - ease * 0.034,
      centerY: 0.012 - ease * 0.027,
    };
  }

  // Soft oval torso that flows into a real axolotl tail: flattened side to side (a thin,
  // tall paddle) tapering to a soft tip. The two shapes are cross-faded over the hips so
  // there is no ring or kink where the tail starts.
  const torsoU = (clampedT - 0.3) / (TAIL_START - 0.3);
  const bellySwell = Math.sin(clamp(torsoU, 0, 1) * Math.PI) * 0.035;
  const torso = {
    rx: 0.335 + bellySwell - torsoU * 0.065,
    ry: 0.268 + bellySwell * 0.6 - torsoU * 0.038,
    centerY: -0.015 - Math.sin(clamp(torsoU, 0, 1) * Math.PI) * 0.012,
  };
  const u = clamp((clampedT - TAIL_START) / (1 - TAIL_START), 0, 1);
  const tail = {
    rx: Math.max(0.002, 0.2 * (1 - u) ** 1.45 + 0.035 * Math.sqrt(1 - u)),
    ry: Math.max(0.002, 0.23 * (1 - u) ** 0.85),
    centerY: -0.015 + u ** 1.6 * 0.025,
  };
  const w = smooth01((clampedT - 0.5) / 0.24);
  return {
    x,
    rx: torso.rx + (tail.rx - torso.rx) * w,
    ry: torso.ry + (tail.ry - torso.ry) * w,
    centerY: torso.centerY + (tail.centerY - torso.centerY) * w,
  };
}

const TAIL_START = 0.62;

/** Body parameter t at a given x along the torso and tail (inverse of the profile's x) */
export function axolotlBodyTAtX(x: number): number {
  if (x >= 0.26) {
    return clamp(((0.78 - x) / 0.52) * 0.3, 0, 0.3);
  }
  return clamp(0.3 + ((0.26 - x) / 1.62) * 0.7, 0.3, 1);
}

// Toy-style scale rings, only on the tail (the torso stays smooth)
const TAIL_SCALE_COUNT = 5;
/** Weight of the tail scale ring at t: 0 between rings, 1 at a ring centre */
export function axolotlTailScale(t: number): number {
  const start = TAIL_START + 0.03;
  const end = 0.95;
  if (t <= start || t >= end) {
    return 0;
  }
  const s = ((t - start) / (end - start)) * TAIL_SCALE_COUNT;
  const f = s - Math.round(s);
  const width = 0.1;
  return Math.exp(-(f * f) / (2 * width * width));
}

function smooth01(v: number): number {
  const c = clamp(v, 0, 1);
  return c * c * (3 - 2 * c);
}

/**
 * Height of the fin membrane above the back at t: a low crest that starts behind the gills
 * and grows into the tall tail fin, closing at the tip.
 */
export function axolotlDorsalFinHeight(t: number): number {
  if (t < 0.36 || t >= 1) {
    return 0;
  }
  const rise = smooth01((t - 0.36) / 0.22);
  if (t <= TAIL_START) {
    return rise * 0.03;
  }
  const u = (t - TAIL_START) / (1 - TAIL_START);
  return (0.03 + 0.085 * Math.sin(u * Math.PI) ** 1.3) * (1 - u) ** 0.35;
}

/** Height of the fin membrane under the tail at t (the tail has a fin on both edges) */
export function axolotlVentralFinHeight(t: number): number {
  if (t <= TAIL_START + 0.02 || t >= 1) {
    return 0;
  }
  const u = (t - TAIL_START) / (1 - TAIL_START);
  return 0.065 * Math.sin(u * Math.PI) ** 1.3 * (1 - u) ** 0.35;
}

function sampleBodySurface(t: number, theta: number): THREE.Vector3 {
  const p = sampleBodyProfile(t);
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);

  // Soft anatomical cheek & brow sculpt refinement across the high-poly mesh
  const cheekWeight =
    t < 0.24 ? Math.sin(clamp(t / 0.24, 0, 1) * Math.PI) * Math.abs(sin) ** 1.6 : 0;
  const cheekPuff = cos < 0.2 ? cheekWeight * 0.022 : 0;
  const browWeight =
    t > 0.02 && t < 0.18
      ? Math.sin(clamp((t - 0.02) / 0.16, 0, 1) * Math.PI) * Math.max(0, cos) * Math.abs(sin) ** 1.2
      : 0;

  const verticalFactor = cos < 0 ? 0.9 : 0.92;
  return new THREE.Vector3(
    p.x,
    p.centerY + cos * (p.ry + browWeight * 0.012) * verticalFactor,
    sin * (p.rx + cheekPuff),
  );
}

/** Height multiplier of the translucent membrane over the fin height functions */
const FIN_VEIL_SCALE = 1.8;
/** How far the membrane reaches past the tail tip */
const FIN_TIP_REACH = 0.11;

// Welds seam normals along j=0 and j=radialSegments so no dorsal ridge line appears
function weldCylinderSeamNormals(
  geo: THREE.BufferGeometry,
  lengthSegs: number,
  radialSegs: number,
): void {
  const normAttr = geo.attributes.normal;
  if (!normAttr) return;
  const stride = radialSegs + 1;

  for (let i = 0; i <= lengthSegs; i++) {
    const startIdx = i * stride;
    const endIdx = i * stride + radialSegs;
    const nx = normAttr.getX(startIdx) + normAttr.getX(endIdx);
    const ny = normAttr.getY(startIdx) + normAttr.getY(endIdx);
    const nz = normAttr.getZ(startIdx) + normAttr.getZ(endIdx);
    const len = Math.hypot(nx, ny, nz) || 1;
    normAttr.setXYZ(startIdx, nx / len, ny / len, nz / len);
    normAttr.setXYZ(endIdx, nx / len, ny / len, nz / len);
  }
  normAttr.needsUpdate = true;
}

// Solves exact surface point + normal on front cushion face for flush eye/smile placement
function solveFrontHeadSurface(
  y: number,
  z: number,
): { point: THREE.Vector3; normal: THREE.Vector3 } {
  let lo = 0.002;
  let hi = 0.165; // headU = 0.55

  for (let iter = 0; iter < 24; iter++) {
    const mid = (lo + hi) * 0.5;
    const p = sampleBodyProfile(mid);
    const dy = y - p.centerY;
    const ryEff = dy < 0 ? p.ry * 0.9 : p.ry * 0.92;
    const normSq = (dy / Math.max(0.005, ryEff)) ** 2 + (z / Math.max(0.005, p.rx)) ** 2;
    if (normSq > 1) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const p = sampleBodyProfile(hi);
  const normal = new THREE.Vector3(0.88, (y - p.centerY) * 1.1, z * 0.78).normalize();
  return {
    point: new THREE.Vector3(p.x, y, z),
    normal,
  };
}

interface PaddleGill {
  group: THREE.Group;
  geo: THREE.ExtrudeGeometry;
  length: number;
}

// Flat, rounded petal-shaped gill (like the articulated toy), broad face turned to the front
function createPaddleGill(
  mat: THREE.Material,
  direction: THREE.Vector3,
  length: number,
  width: number,
): PaddleGill {
  const hw = width / 2;
  const shape = new THREE.Shape();
  shape.moveTo(0, -hw * 0.5);
  shape.quadraticCurveTo(length * 0.45, -hw * 1.05, length * 0.8, -hw);
  shape.quadraticCurveTo(length * 1.05, -hw * 0.8, length, 0);
  shape.quadraticCurveTo(length * 1.05, hw * 0.8, length * 0.8, hw);
  shape.quadraticCurveTo(length * 0.45, hw * 1.05, 0, hw * 0.5);
  shape.lineTo(0, -hw * 0.5);

  const thickness = 0.028;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.016,
    bevelSegments: 4,
    curveSegments: 18,
  });
  geo.translate(0, 0, -thickness / 2);
  geo.computeVertexNormals();
  const vertexCount = geo.attributes.position?.count ?? 0;
  geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3));

  // Shape +X runs along the gill; its flat face (+Z) turns toward the front of the head
  const d = direction.clone().normalize();
  const forward = new THREE.Vector3(1, 0, 0);
  const normal = forward.sub(d.clone().multiplyScalar(forward.dot(d))).normalize();
  const sideAxis = new THREE.Vector3().crossVectors(normal, d).normalize();
  const paddle = new THREE.Mesh(geo, mat);
  paddle.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(d, sideAxis, normal));

  const group = new THREE.Group();
  group.add(paddle);
  return { group, geo, length };
}

// Pink at the root fading to the skin colour toward the rounded tip
function paintPaddleGill(gill: PaddleGill, base: THREE.Color, tip: THREE.Color): void {
  const pos = gill.geo.attributes.position;
  const col = gill.geo.attributes.color;
  if (!pos || !col) return;
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const f = clamp(pos.getX(i) / (gill.length * 0.75), 0, 1);
    const ease = f * f * (3 - 2 * f);
    c.copy(base).lerp(tip, ease);
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
}

function createSalamanderLimb(
  limbMat: THREE.Material,
  side: number,
  isFront: boolean,
): THREE.Group {
  const leg = new THREE.Group();
  leg.scale.setScalar(1.25);

  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.12, 14, 20), limbMat);
  arm.position.set(isFront ? 0.04 : -0.02, -0.055, side * 0.055);
  arm.rotation.z = isFront ? 0.38 : -0.25;
  arm.rotation.x = side * 0.54;
  leg.add(arm);

  const paw = new THREE.Mesh(new THREE.SphereGeometry(0.064, 20, 16), limbMat);
  paw.scale.set(1.12, 0.56, 1.1);
  paw.position.set(isFront ? 0.075 : -0.042, -0.118, side * 0.095);
  leg.add(paw);

  const toeGeo = new THREE.CapsuleGeometry(0.016, 0.028, 10, 14);
  const toeUp = new THREE.Vector3(0, 1, 0);
  const toeAngles = [-0.7, -0.22, 0.24, 0.72];
  for (const a of toeAngles) {
    const toe = new THREE.Mesh(toeGeo, limbMat);
    const dir = new THREE.Vector3(
      (isFront ? 0.85 : 0.4) * Math.cos(a),
      -0.1,
      side * (0.56 + Math.sin(a) * 0.62),
    ).normalize();
    toe.quaternion.setFromUnitVectors(toeUp, dir);
    toe.position.set(isFront ? 0.075 : -0.042, -0.12, side * 0.095).addScaledVector(dir, 0.054);
    leg.add(toe);
  }

  return leg;
}

export function createAxolotl3DRig(): ThreePetRig {
  const root = new THREE.Group();
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.32,
    metalness: 0.0,
    clearcoat: 0.42,
    clearcoatRoughness: 0.24,
    emissive: 0xfbcfe8,
    emissiveIntensity: 0.1,
  });

  const limbMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbcfe8,
    roughness: 0.32,
    clearcoat: 0.38,
    emissive: 0xfbcfe8,
    emissiveIntensity: 0.1,
  });

  const limbShadeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf9a8d4,
    roughness: 0.35,
    clearcoat: 0.35,
    emissive: 0xf9a8d4,
    emissiveIntensity: 0.12,
  });

  const gillMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.42,
    clearcoat: 0.25,
    emissive: 0xffffff,
    emissiveIntensity: 0.1,
  });

  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e1b2e,
    roughness: 0.08,
    clearcoat: 1.0,
  });

  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x6b2c4e, roughness: 0.4 });
  const openMouthMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.35 });
  const blushMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.34,
    roughness: 0.65,
  });

  // 1. High-poly subdivided head + torso + finned paddle tail mesh
  // Uses cosine-blended ring spacing to pack dense polygons around the curved front snout and tail tip
  const lengthSegs = 200;
  const radialSegs = 64;
  const bodyPositions: number[] = [];
  const bodyColors: number[] = [];
  const bodyIndices: number[] = [];
  const bodyRefs: BodyVertexRef[] = [];

  for (let i = 0; i <= lengthSegs; i++) {
    const u = i / lengthSegs;
    const t = 0.28 * u + 0.72 * (0.5 - 0.5 * Math.cos(u * Math.PI));

    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      const pt = sampleBodySurface(t, theta);
      const cos = Math.cos(theta);
      // Scale ring: a soft groove in the tail flesh
      const scale = axolotlTailScale(t);
      if (scale > 0) {
        const prof = sampleBodyProfile(t);
        const k = 1 - scale * 0.13;
        pt.y = prof.centerY + (pt.y - prof.centerY) * k;
        pt.z *= k;
      }
      bodyPositions.push(pt.x, pt.y, pt.z);
      bodyColors.push(1, 1, 1);
      bodyRefs.push({ x: pt.x, y: pt.y, z: pt.z, t, isBelly: cos < -0.1, scale });
    }
  }

  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * (radialSegs + 1) + j;
      const b = (i + 1) * (radialSegs + 1) + j;
      const c = (i + 1) * (radialSegs + 1) + (j + 1);
      const d = i * (radialSegs + 1) + (j + 1);
      bodyIndices.push(a, b, d, b, c, d);
    }
  }

  const bodyGeo = new THREE.BufferGeometry();
  const bodyPosAttr = new THREE.Float32BufferAttribute(bodyPositions, 3);
  const bodyColorAttr = new THREE.Float32BufferAttribute(bodyColors, 3);
  bodyGeo.setAttribute("position", bodyPosAttr);
  bodyGeo.setAttribute("color", bodyColorAttr);
  bodyGeo.setIndex(bodyIndices);
  bodyGeo.computeVertexNormals();
  weldCylinderSeamNormals(bodyGeo, lengthSegs, radialSegs);
  bodyRoot.add(new THREE.Mesh(bodyGeo, bodyMat));

  // 1b. Translucent fin membrane: a thin veil from behind the gills along the back, around
  // the tail tip and back under the tail, like a real axolotl's see-through fin
  const finSamples: Array<{ t: number; side: number }> = [];
  const dorsalSegs = 72;
  const ventralSegs = 30;
  for (let i = 0; i <= dorsalSegs; i++) {
    finSamples.push({ t: 0.37 + (1 - 0.37) * (i / dorsalSegs), side: 1 });
  }
  for (let i = 0; i <= ventralSegs; i++) {
    finSamples.push({ t: 1 - (1 - (TAIL_START + 0.02)) * (i / ventralSegs), side: -1 });
  }
  const finRows = 8;
  const finPositions: number[] = [];
  const finColors: number[] = [];
  const finIndices: number[] = [];
  const finRefs: FinVertexRef[] = [];
  for (const { t, side } of finSamples) {
    const p = sampleBodyProfile(t);
    const edgeY = p.centerY + side * p.ry * (side > 0 ? 0.92 : 0.9);
    const height = side > 0 ? axolotlDorsalFinHeight(t) : axolotlVentralFinHeight(t);
    const tip = smooth01((t - 0.88) / 0.12);
    // Root tucked a little inside the body so no gap shows along the seam
    const innerY = edgeY - side * Math.min(0.03, p.ry * 0.3);
    const outerX = p.x - tip * FIN_TIP_REACH;
    const outerY = edgeY + side * (height * FIN_VEIL_SCALE + tip * 0.05);
    for (let j = 0; j <= finRows; j++) {
      const row = j / finRows;
      const x = p.x + (outerX - p.x) * row;
      const y = innerY + (outerY - innerY) * row;
      finPositions.push(x, y, 0);
      finColors.push(1, 1, 1, 1);
      finRefs.push({ x, y, z: 0, t, row });
    }
  }
  for (let i = 0; i < finSamples.length - 1; i++) {
    for (let j = 0; j < finRows; j++) {
      const a = i * (finRows + 1) + j;
      const b = (i + 1) * (finRows + 1) + j;
      const c = (i + 1) * (finRows + 1) + (j + 1);
      const d = i * (finRows + 1) + (j + 1);
      finIndices.push(a, b, d, b, c, d);
    }
  }
  const finGeo = new THREE.BufferGeometry();
  const finPosAttr = new THREE.Float32BufferAttribute(finPositions, 3);
  // RGBA: the membrane is see-through at the root and more solid toward its free edge
  const finColorAttr = new THREE.Float32BufferAttribute(finColors, 4);
  finGeo.setAttribute("position", finPosAttr);
  finGeo.setAttribute("color", finColorAttr);
  finGeo.setIndex(finIndices);
  finGeo.computeVertexNormals();
  const finMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity: 1,
    roughness: 0.4,
    clearcoat: 0.3,
    emissive: 0xfbcfe8,
    emissiveIntensity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const finMesh = new THREE.Mesh(finGeo, finMat);
  finMesh.renderOrder = 2;
  bodyRoot.add(finMesh);

  // 2. Gill crown: three flat rounded paddles per side, fanning out from the back of the head
  const gillRoots: Array<{ group: THREE.Group; side: number; idx: number }> = [];
  const paddleGills: PaddleGill[] = [];
  const gillCrownSpecs = [
    { t: 0.2, theta: 0.72, dir: new THREE.Vector3(-0.2, 0.85, 0.48), length: 0.38, width: 0.2 },
    { t: 0.21, theta: 1.32, dir: new THREE.Vector3(-0.22, 0.3, 0.93), length: 0.4, width: 0.21 },
    { t: 0.22, theta: 1.9, dir: new THREE.Vector3(-0.3, -0.22, 0.9), length: 0.34, width: 0.18 },
  ];

  for (const side of [-1, 1]) {
    for (let i = 0; i < gillCrownSpecs.length; i++) {
      const spec = gillCrownSpecs[i];
      if (!spec) continue;
      const rootSurf = sampleBodySurface(spec.t, spec.theta);
      const dir = new THREE.Vector3(spec.dir.x, spec.dir.y, side * spec.dir.z);
      const gill = createPaddleGill(gillMat, dir, spec.length, spec.width);
      gill.group.position.set(rootSurf.x, rootSurf.y, side * Math.abs(rootSurf.z) * 0.92);
      bodyRoot.add(gill.group);
      paddleGills.push(gill);
      gillRoots.push({ group: gill.group, side, idx: i });
    }
  }

  // 4. High-Poly Flush Axolotl Face
  const openEyes: THREE.Group[] = [];
  const closedEyes: THREE.Mesh[] = [];
  const cheeks: THREE.Mesh[] = [];
  const upVec = new THREE.Vector3(1, 0, 0);

  for (const side of [-1, 1]) {
    const eyeSurf = solveFrontHeadSurface(0.03, side * 0.27);
    const eyeGrp = new THREE.Group();
    eyeGrp.position.copy(eyeSurf.point).addScaledVector(eyeSurf.normal, -0.01);
    eyeGrp.quaternion.setFromUnitVectors(upVec, eyeSurf.normal);
    bodyRoot.add(eyeGrp);

    const eyeLens = new THREE.Mesh(new THREE.SphereGeometry(0.04, 28, 22), eyeMat);
    eyeLens.scale.set(0.7, 1.0, 1.0);
    eyeGrp.add(eyeLens);

    const hlBig = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 14, 12), whiteMat);
    hlBig.position.set(0.026, 0.013, side * 0.008);
    eyeGrp.add(hlBig);
    openEyes.push(eyeGrp);

    const blinkCurve = new THREE.CatmullRomCurve3([
      solveFrontHeadSurface(0.02, side * 0.225).point.addScaledVector(eyeSurf.normal, 0.012),
      solveFrontHeadSurface(0.046, side * 0.27).point.addScaledVector(eyeSurf.normal, 0.016),
      solveFrontHeadSurface(0.02, side * 0.315).point.addScaledVector(eyeSurf.normal, 0.012),
    ]);
    const blinkMesh = new THREE.Mesh(
      new THREE.TubeGeometry(blinkCurve, 18, 0.009, 10, false),
      mouthMat,
    );
    blinkMesh.visible = false;
    bodyRoot.add(blinkMesh);
    closedEyes.push(blinkMesh);

    const cheekSurf = solveFrontHeadSurface(-0.04, side * 0.4);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.072, 20, 16), blushMat);
    cheek.scale.set(0.32, 0.56, 0.9);
    cheek.position.copy(cheekSurf.point).addScaledVector(cheekSurf.normal, -0.004);
    cheek.quaternion.setFromUnitVectors(upVec, cheekSurf.normal);
    bodyRoot.add(cheek);
    cheeks.push(cheek);
  }

  const mouthZ = [-0.13, -0.065, 0, 0.065, 0.13];
  const mouthY = [-0.045, -0.06, -0.064, -0.06, -0.045];
  const smileCurve = new THREE.CatmullRomCurve3(
    mouthZ.map((z, i) =>
      solveFrontHeadSurface(mouthY[i] ?? -0.09, z).point.add(new THREE.Vector3(0.008, 0, 0)),
    ),
  );
  const smileMesh = new THREE.Mesh(
    new THREE.TubeGeometry(smileCurve, 32, 0.0075, 12, false),
    mouthMat,
  );
  bodyRoot.add(smileMesh);

  const openMouthSurf = solveFrontHeadSurface(-0.08, 0);
  const openMouthMesh = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 16), openMouthMat);
  openMouthMesh.scale.set(0.4, 0.78, 1.15);
  openMouthMesh.position.copy(openMouthSurf.point).addScaledVector(openMouthSurf.normal, 0.014);
  openMouthMesh.visible = false;
  bodyRoot.add(openMouthMesh);

  const browsGroup = new THREE.Group();
  browsGroup.visible = false;
  for (const side of [-1, 1]) {
    const browCurve = new THREE.CatmullRomCurve3([
      solveFrontHeadSurface(0.085, side * 0.33).point.add(new THREE.Vector3(0.012, 0, 0)),
      solveFrontHeadSurface(0.07, side * 0.2).point.add(new THREE.Vector3(0.012, 0, 0)),
    ]);
    browsGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(browCurve, 14, 0.009, 10, false), mouthMat),
    );
  }
  const poutCurve = new THREE.CatmullRomCurve3([
    solveFrontHeadSurface(-0.088, -0.08).point.add(new THREE.Vector3(0.009, 0, 0)),
    solveFrontHeadSurface(-0.065, 0).point.add(new THREE.Vector3(0.009, 0, 0)),
    solveFrontHeadSurface(-0.088, 0.08).point.add(new THREE.Vector3(0.009, 0, 0)),
  ]);
  browsGroup.add(new THREE.Mesh(new THREE.TubeGeometry(poutCurve, 18, 0.008, 10, false), mouthMat));
  bodyRoot.add(browsGroup);

  // 5. 4 High-Poly Plump Salamander Limbs
  const legFrontL = createSalamanderLimb(limbMat, 1, true);
  legFrontL.position.set(0.11, -0.145, 0.235);
  bodyRoot.add(legFrontL);

  const legFrontR = createSalamanderLimb(limbShadeMat, -1, true);
  legFrontR.position.set(0.11, -0.145, -0.235);
  bodyRoot.add(legFrontR);

  const legBackL = createSalamanderLimb(limbMat, 1, false);
  legBackL.position.set(-0.42, -0.14, 0.195);
  bodyRoot.add(legBackL);

  const legBackR = createSalamanderLimb(limbShadeMat, -1, false);
  legBackR.position.set(-0.42, -0.14, -0.195);
  bodyRoot.add(legBackR);

  // Tip of the tail (it rides the body wave in update): where the swim wake starts
  const tailAnchor = new THREE.Object3D();
  const TAIL_ANCHOR_T = 0.98;
  const tailTip = sampleBodyProfile(TAIL_ANCHOR_T);
  tailAnchor.position.set(tailTip.x, tailTip.centerY, 0);
  bodyRoot.add(tailAnchor);

  // Each leg rides on the body ring it is attached to: same sideways wave and the same local
  // heading, so it never slides off the body while the torso undulates
  const legMounts = [
    { leg: legFrontL, side: 1, isFront: true },
    { leg: legFrontR, side: -1, isFront: true },
    { leg: legBackL, side: 1, isFront: false },
    { leg: legBackR, side: -1, isFront: false },
  ].map((mount) => ({
    ...mount,
    restZ: mount.leg.position.z,
    t: axolotlBodyTAtX(mount.leg.position.x),
  }));

  let appliedKey = "";

  return {
    root,
    tailAnchor,
    applyPalette(palette: SpeciesColorPalette): void {
      const key = `${palette.body}|${palette.accent}|${palette.accentTip}|${palette.eye}`;
      if (key === appliedKey) {
        return;
      }
      appliedKey = key;

      const bodyColor = parseCssColor(palette.body).color;
      const shadeColor = parseCssColor(palette.bodyShade).color;
      const bellyColor = parseCssColor(palette.belly).color;
      const accentColor = parseCssColor(palette.accent).color;
      // Soft skin with a hint of the body colour, slightly deeper along the back
      const skinColor = bellyColor.clone().lerp(bodyColor, 0.5);
      const backColor = skinColor.clone().lerp(bodyColor, 0.35);
      // Warm, saturated pink for the gill roots
      const rosyColor = accentColor.clone().lerp(parseCssColor(palette.accentTip).color, 0.25);
      // Membrane: pale near the body, a touch of the accent toward the free edge
      const finRoot = bellyColor.clone().lerp(skinColor, 0.4);
      const finEdge = bellyColor.clone().lerp(accentColor, 0.45);
      for (let i = 0; i < finRefs.length; i++) {
        const ref = finRefs[i];
        if (!ref) continue;
        const c = finRoot.clone().lerp(finEdge, ref.row ** 1.4);
        finColorAttr.setXYZW(i, c.r, c.g, c.b, 0.3 + 0.5 * ref.row ** 1.6);
      }
      finColorAttr.needsUpdate = true;
      finMat.emissive.copy(finRoot);

      for (let i = 0; i < bodyRefs.length; i++) {
        const ref = bodyRefs[i];
        if (!ref) continue;
        const prof = sampleBodyProfile(ref.t);
        const rel = (ref.y - prof.centerY) / Math.max(0.01, prof.ry);
        const belly = ref.isBelly ? clamp(-rel, 0, 1) : 0;
        const back = clamp(rel, 0, 1) * (ref.t > 0.26 ? 1 : 0.4);
        const c = skinColor
          .clone()
          .lerp(backColor, back * 0.6)
          .lerp(bellyColor, belly * 0.6)
          .lerp(rosyColor, ref.scale * 0.8);
        bodyColorAttr.setXYZ(i, c.r, c.g, c.b);
      }
      bodyColorAttr.needsUpdate = true;

      bodyMat.emissive.copy(skinColor);
      limbMat.color.copy(skinColor);
      limbMat.emissive.copy(skinColor);
      limbShadeMat.color.copy(skinColor.clone().lerp(shadeColor, 0.3));
      limbShadeMat.emissive.copy(limbShadeMat.color);
      const gillBase = rosyColor.clone();
      for (const gill of paddleGills) {
        paintPaddleGill(gill, gillBase, skinColor.clone().lerp(accentColor, 0.35));
      }
      gillMat.emissive.copy(skinColor);
      eyeMat.color.copy(parseCssColor(palette.eye).color);
      mouthMat.color.copy(
        parseCssColor(palette.outline).color.lerp(parseCssColor(palette.eye).color, 0.45),
      );
      blushMat.color.copy(parseCssColor(palette.cheek).color);
      blushMat.opacity = 0.34;
    },
    update(params: ThreePetUpdateParams): void {
      const {
        state,
        timeSeconds,
        expression,
        isDragging,
        isEating,
        isPerching,
        grumpyIntensity,
        yawnIntensity,
        edgeClingIntensity,
      } = params;

      const speedRatio = isDragging
        ? 0.55
        : isPerching
          ? Math.max(0.35, clamp(state.speed / 110, 0, 1))
          : clamp(state.speed / 110, 0, 1);
      const motionPhase = isDragging ? timeSeconds * 7.2 : state.phase;

      const normFacing = clamp(state.facing, -1, 1);
      const baseYaw = (1 - normFacing) * 0.5 * Math.PI;
      // Mostly front-facing 3/4 view: shows the wide flat head framed by the gill crown
      const threeQuarterBias = normFacing >= 0 ? -0.6 : 0.6;
      root.rotation.y = baseYaw + threeQuarterBias;
      root.rotation.z =
        clamp(state.tilt, -0.45, 0.45) + (isDragging ? Math.sin(timeSeconds * 8.2) * 0.14 : 0);
      root.rotation.x = 0.3 + Math.sin(motionPhase * 0.7) * 0.035;

      const bobAmp = isDragging
        ? 0.06
        : isPerching
          ? 0.04
          : state.state === "floating"
            ? 0.095
            : 0.048;
      const eatingHop = isEating ? Math.abs(Math.sin(timeSeconds * 9.5)) * 0.1 : 0;
      bodyRoot.position.y = Math.sin(motionPhase * 0.9) * bobAmp + eatingHop;
      bodyRoot.position.x = 0.28;

      const waveAmp = 0.12 + speedRatio * 0.27;
      const waveOffset = (t: number): number => {
        const w = t < 0.22 ? 0 : ((t - 0.22) / 0.78) ** 1.3;
        return Math.sin(motionPhase * 1.45 - t * 4.5) * waveAmp * w;
      };

      // Whole-body S-curve: the head swings against the tail like a real swimming axolotl
      bodyRoot.rotation.y = Math.sin(motionPhase * 1.45 - 0.9) * 0.085 * (0.35 + speedRatio);

      for (let i = 0; i < bodyRefs.length; i++) {
        const ref = bodyRefs[i];
        if (!ref) continue;
        bodyPosAttr.setXYZ(i, ref.x, ref.y, ref.z + waveOffset(ref.t));
      }
      bodyPosAttr.needsUpdate = true;
      tailAnchor.position.z = waveOffset(TAIL_ANCHOR_T);
      bodyGeo.computeVertexNormals();
      weldCylinderSeamNormals(bodyGeo, lengthSegs, radialSegs);

      // The membrane follows the body wave, its free edge trailing a little behind
      for (let i = 0; i < finRefs.length; i++) {
        const ref = finRefs[i];
        if (!ref) continue;
        const flutter =
          Math.sin(motionPhase * 1.45 - ref.t * 4.8 - 0.55) * 0.04 * (0.5 + speedRatio) * ref.row;
        finPosAttr.setXYZ(i, ref.x, ref.y, ref.z + waveOffset(ref.t) + flutter);
      }
      finPosAttr.needsUpdate = true;
      finGeo.computeVertexNormals();

      for (const gill of gillRoots) {
        const sway =
          Math.sin(motionPhase * 1.4 + gill.idx * 0.75 + gill.side * 0.35) *
          (0.08 + speedRatio * 0.09);
        gill.group.rotation.y = gill.side * (sway + yawnIntensity * 0.15);
        gill.group.rotation.z =
          sway * 0.38 + yawnIntensity * (1 - gill.idx) * 0.1 + speedRatio * 0.12;
      }

      // Coordinated gait in step with the body wave: diagonal pairs (front-left with
      // back-right) stroke together; the faster it swims, the more the legs fold back
      // against the body and the smaller the stroke, like a real axolotl
      const gaitPhase = isDragging ? timeSeconds * 6 : motionPhase * 1.45;
      const strokeAmp = isDragging ? 0.22 : isPerching ? 0.07 : 0.2 * (1 - speedRatio * 0.65);
      const fold =
        (isDragging ? 0.2 : isPerching ? 0.12 + edgeClingIntensity * 0.12 : 0.1) + speedRatio * 0.6;
      const tuck = speedRatio * 0.22;
      const xAt = (t: number): number => sampleBodyProfile(t).x;
      for (const mount of legMounts) {
        // Follow the torso's sideways wave and turn with its local heading
        const e = 0.01;
        const slope =
          (waveOffset(mount.t + e) - waveOffset(mount.t - e)) /
          (xAt(mount.t + e) - xAt(mount.t - e));
        mount.leg.position.z = mount.restZ + waveOffset(mount.t);
        mount.leg.rotation.order = "YZX";
        mount.leg.rotation.y = -Math.atan(slope);
        const diagonal = mount.isFront === mount.side > 0 ? 1 : -1;
        const stroke = Math.sin(gaitPhase + (diagonal > 0 ? 0 : Math.PI)) * strokeAmp;
        mount.leg.rotation.z = stroke * (mount.isFront ? 1 : 0.85) - fold;
        // Paws pulled in toward the belly while swimming fast
        mount.leg.rotation.x = mount.side * tuck;
      }

      const blinkCycle = timeSeconds % 4.2;
      const isBlinking = blinkCycle > 4.04;
      const isYawning = yawnIntensity > 0.12 && expression !== "grumpy_cute" && !isEating;
      const showClosedEyes = isBlinking || expression === "happy" || isEating || isYawning;

      for (let i = 0; i < openEyes.length; i++) {
        const openEye = openEyes[i];
        const closedEye = closedEyes[i];
        if (openEye) openEye.visible = !showClosedEyes;
        if (closedEye) closedEye.visible = showClosedEyes;
      }

      const puff = expression === "grumpy_cute" ? clamp(grumpyIntensity, 0, 1) : 0;
      for (const cheek of cheeks) {
        cheek.scale.set(0.32 + puff * 0.12, 0.56 + puff * 0.24, 0.9 + puff * 0.28);
      }
      blushMat.opacity = 0.34 + puff * 0.3;

      browsGroup.visible = expression === "grumpy_cute";
      if (isEating) {
        smileMesh.visible = false;
        openMouthMesh.visible = true;
        const chew = (Math.sin(timeSeconds * 16) + 1) * 0.5;
        openMouthMesh.scale.set(0.4, 0.52 + chew * 0.62, 1.15);
      } else if (isYawning) {
        smileMesh.visible = false;
        openMouthMesh.visible = true;
        openMouthMesh.scale.set(0.4, 0.58 + yawnIntensity * 0.8, 1.05 + yawnIntensity * 0.28);
      } else if (expression === "grumpy_cute") {
        smileMesh.visible = false;
        openMouthMesh.visible = false;
      } else {
        // Like the toy: no mouth at rest, a tiny smile when happy
        smileMesh.visible = expression === "happy";
        openMouthMesh.visible = false;
      }
    },
    dispose(): void {
      disposeObjectTree(root);
    },
  };
}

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
}

interface FinVertexRef {
  x: number;
  y: number;
  z: number;
  t: number;
  isOuterEdge: boolean;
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
    if (headU <= 0.48) {
      // Very blunt, wide, flat-fronted axolotl cushion head
      const s = clamp(headU / 0.48, 0, 1);
      const dome = Math.sin(s * Math.PI * 0.5) ** 0.32;
      return {
        x,
        rx: 0.004 + dome * 0.54,
        ry: 0.004 + dome * 0.32,
        centerY: 0.012 + s * 0.01,
      };
    }

    // Distinct soft neck tuck behind the broad axolotl cheeks
    const backU = (headU - 0.48) / 0.52;
    const ease = 0.5 - 0.5 * Math.cos(backU * Math.PI);
    return {
      x,
      rx: 0.544 - ease * 0.249,
      ry: 0.324 - ease * 0.084,
      centerY: 0.022 - ease * 0.037,
    };
  }

  if (clampedT <= 0.64) {
    const u = (clampedT - 0.3) / 0.34;
    const bellySwell = Math.sin(u * Math.PI) * 0.055;
    return {
      x,
      rx: 0.295 + bellySwell - u * 0.09,
      ry: 0.24 + bellySwell * 0.75 - u * 0.05,
      centerY: -0.015 - Math.sin(u * Math.PI) * 0.012,
    };
  }

  // Lateral-compressed paddle tail curving gracefully upward
  const u = (clampedT - 0.64) / 0.36;
  return {
    x,
    rx: Math.max(0.002, 0.205 * (1 - u) ** 1.48),
    ry: Math.max(0.002, 0.19 * (1 - u) ** 0.85),
    centerY: -0.015 + u ** 1.6 * 0.14,
  };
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
  let hi = 0.144; // headU = 0.48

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

function createTaperedCurveGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  tubularSegments: number,
  radiusStart: number,
  radiusEnd: number,
  radialSegments = 18,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    const pt = curve.getPointAt(u);
    const n = frames.normals[i] ?? new THREE.Vector3(0, 1, 0);
    const b = frames.binormals[i] ?? new THREE.Vector3(0, 0, 1);
    const r = radiusStart * (1 - u) + radiusEnd * u;

    for (let j = 0; j <= radialSegments; j++) {
      const phi = (j / radialSegments) * Math.PI * 2;
      const cos = Math.cos(phi);
      const sin = Math.sin(phi);
      positions.push(
        pt.x + r * (cos * n.x + sin * b.x),
        pt.y + r * (cos * n.y + sin * b.y),
        pt.z + r * (cos * n.z + sin * b.z),
      );
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * (radialSegments + 1) + j;
      const b = (i + 1) * (radialSegments + 1) + j;
      const c = (i + 1) * (radialSegments + 1) + (j + 1);
      const d = i * (radialSegments + 1) + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  weldCylinderSeamNormals(geo, tubularSegments, radialSegments);
  return geo;
}

// High-poly plush gill plumes with velvety overlapping rounded frills
function createPlushGillPlume(
  stalkMat: THREE.Material,
  frillMat: THREE.Material,
  tipOffset: THREE.Vector3,
  midArch: THREE.Vector3,
  side: number,
  widthScale: number,
): THREE.Group {
  const group = new THREE.Group();

  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), midArch, tipOffset);

  const stalkGeo = createTaperedCurveGeometry(curve, 28, 0.048 * widthScale, 0.02 * widthScale, 18);
  group.add(new THREE.Mesh(stalkGeo, stalkMat));

  const tipOrb = new THREE.Mesh(new THREE.SphereGeometry(0.026 * widthScale, 18, 14), frillMat);
  tipOrb.scale.set(1.2, 0.85, 0.85);
  tipOrb.position.copy(tipOffset);
  group.add(tipOrb);

  const puffGeo = new THREE.SphereGeometry(0.043 * widthScale, 18, 14);
  puffGeo.scale(0.68, 1.32, 0.64);
  const upRef = new THREE.Vector3(0, 1, 0);
  const stops = [0.2, 0.29, 0.38, 0.47, 0.56, 0.65, 0.74, 0.83, 0.92];

  for (let i = 0; i < stops.length; i++) {
    const u = stops[i] ?? 0.5;
    const pt = curve.getPointAt(u);
    const tan = curve.getTangentAt(u).normalize();
    const env = (Math.sin(((i + 0.75) / (stops.length + 0.3)) * Math.PI) * 0.8 + 0.38) * widthScale;

    const perpA = new THREE.Vector3(-tan.y, tan.x, side * 0.14).normalize();
    const perpB = new THREE.Vector3(tan.y, -tan.x, side * 0.14).normalize();

    for (const perp of [perpA, perpB]) {
      const puff = new THREE.Mesh(puffGeo, frillMat);
      const dir = new THREE.Vector3()
        .addScaledVector(perp, 0.76)
        .addScaledVector(tan, 0.55)
        .normalize();
      puff.quaternion.setFromUnitVectors(upRef, dir);
      puff.position.copy(pt).addScaledVector(dir, 0.03 * env);
      puff.scale.setScalar(env);
      group.add(puff);
    }
  }

  return group;
}

function createSalamanderLimb(
  limbMat: THREE.Material,
  side: number,
  isFront: boolean,
): THREE.Group {
  const leg = new THREE.Group();

  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.11, 14, 20), limbMat);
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
    emissiveIntensity: 0.16,
  });

  const limbMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbcfe8,
    roughness: 0.32,
    clearcoat: 0.38,
    emissive: 0xfbcfe8,
    emissiveIntensity: 0.14,
  });

  const limbShadeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf9a8d4,
    roughness: 0.35,
    clearcoat: 0.35,
    emissive: 0xf9a8d4,
    emissiveIntensity: 0.12,
  });

  const finMat = new THREE.MeshPhysicalMaterial({
    color: 0xfdf2f8,
    transparent: true,
    opacity: 0.62,
    roughness: 0.22,
    clearcoat: 0.55,
    emissive: 0xfbcfe8,
    emissiveIntensity: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const gillMat = new THREE.MeshPhysicalMaterial({
    color: 0xf472b6,
    roughness: 0.3,
    clearcoat: 0.4,
    emissive: 0xf472b6,
    emissiveIntensity: 0.14,
  });

  const frillMat = new THREE.MeshPhysicalMaterial({
    color: 0xfb7185,
    roughness: 0.28,
    clearcoat: 0.42,
    emissive: 0xf472b6,
    emissiveIntensity: 0.16,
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

  // 1. High-poly subdivided Head + Collar + Torso + Paddle Tail mesh
  // Uses cosine-blended ring spacing to pack dense polygons around the curved front snout and tail tip
  const lengthSegs = 104;
  const radialSegs = 48;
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
      bodyPositions.push(pt.x, pt.y, pt.z);
      bodyColors.push(1, 1, 1);
      bodyRefs.push({ x: pt.x, y: pt.y, z: pt.z, t, isBelly: cos < -0.1 });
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

  // 2. High-poly Smooth Translucent Dorsal + Caudal + Lower-Tail Fin Veil
  const finSegs = 80;
  const finRows = 8;
  const finPositions: number[] = [];
  const finIndices: number[] = [];
  const finRefs: FinVertexRef[] = [];

  for (let i = 0; i <= finSegs; i++) {
    const f = i / finSegs;
    let innerX: number;
    let innerY: number;
    let outerX: number;
    let outerY: number;
    let t: number;

    if (f <= 0.74) {
      const d = f / 0.74;
      t = 0.34 + d * 0.66;
      const p = sampleBodyProfile(t);
      const gentleRipple = 1 + 0.035 * Math.sin(d * Math.PI * 8);
      const finH = Math.sin(d * Math.PI * 0.92) ** 1.25 * 0.22 * gentleRipple;
      innerX = p.x;
      innerY = p.centerY + p.ry * 0.88 - 0.04;
      outerX = p.x - (d > 0.75 ? (d - 0.75) * 0.28 : 0);
      outerY = p.centerY + p.ry * 0.92 + finH;
    } else {
      const v = (f - 0.74) / 0.26;
      t = 1.0 - v * 0.3;
      const p = sampleBodyProfile(t);
      const tailBellyY = p.centerY - p.ry * 0.88;
      const lowerH = Math.sin((1 - v) * Math.PI * 0.7) * 0.14;
      innerX = p.x;
      innerY = tailBellyY + 0.03;
      outerX = p.x - (1 - v) * 0.08;
      outerY = tailBellyY - lowerH;
    }

    for (let j = 0; j <= finRows; j++) {
      const rowMix = j / finRows;
      const fx = innerX + (outerX - innerX) * rowMix;
      const fy = innerY + (outerY - innerY) * rowMix;
      finPositions.push(fx, fy, 0);
      finRefs.push({ x: fx, y: fy, z: 0, t, isOuterEdge: rowMix > 0.55 });
    }
  }

  for (let i = 0; i < finSegs; i++) {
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
  finGeo.setAttribute("position", finPosAttr);
  finGeo.setIndex(finIndices);
  finGeo.computeVertexNormals();
  bodyRoot.add(new THREE.Mesh(finGeo, finMat));

  // 3. Plush 6-Plume External Gill Crown framing both sides of the wide face
  const gillRoots: Array<{ group: THREE.Group; side: number; idx: number }> = [];
  const gillCrownSpecs = [
    {
      root: sampleBodySurface(0.21, 0.88),
      tip: new THREE.Vector3(-0.22, 0.38, 0.24),
      mid: new THREE.Vector3(-0.04, 0.24, 0.17),
      width: 0.94,
    },
    {
      root: sampleBodySurface(0.22, 1.32),
      tip: new THREE.Vector3(-0.28, 0.16, 0.36),
      mid: new THREE.Vector3(-0.1, 0.11, 0.23),
      width: 0.98,
    },
    {
      root: sampleBodySurface(0.23, 1.72),
      tip: new THREE.Vector3(-0.26, -0.06, 0.33),
      mid: new THREE.Vector3(-0.1, -0.02, 0.2),
      width: 0.88,
    },
  ];

  for (const side of [-1, 1]) {
    for (let i = 0; i < gillCrownSpecs.length; i++) {
      const spec = gillCrownSpecs[i];
      if (!spec) continue;
      const rootPos = new THREE.Vector3(spec.root.x, spec.root.y, side * Math.abs(spec.root.z));
      const tipVec = new THREE.Vector3(spec.tip.x, spec.tip.y, side * spec.tip.z);
      const midVec = new THREE.Vector3(spec.mid.x, spec.mid.y, side * spec.mid.z);
      const gill = createPlushGillPlume(gillMat, frillMat, tipVec, midVec, side, spec.width);
      gill.position.copy(rootPos);
      bodyRoot.add(gill);
      gillRoots.push({ group: gill, side, idx: i });
    }
  }

  // 4. High-Poly Flush Axolotl Face
  const openEyes: THREE.Group[] = [];
  const closedEyes: THREE.Mesh[] = [];
  const cheeks: THREE.Mesh[] = [];
  const upVec = new THREE.Vector3(1, 0, 0);

  for (const side of [-1, 1]) {
    const eyeSurf = solveFrontHeadSurface(0.024, side * 0.225);
    const eyeGrp = new THREE.Group();
    eyeGrp.position.copy(eyeSurf.point).addScaledVector(eyeSurf.normal, -0.01);
    eyeGrp.quaternion.setFromUnitVectors(upVec, eyeSurf.normal);
    bodyRoot.add(eyeGrp);

    const eyeLens = new THREE.Mesh(new THREE.SphereGeometry(0.054, 28, 22), eyeMat);
    eyeLens.scale.set(0.76, 1.0, 0.98);
    eyeGrp.add(eyeLens);

    const hlBig = new THREE.Mesh(new THREE.SphereGeometry(0.016, 14, 12), whiteMat);
    hlBig.position.set(0.036, 0.018, side * 0.01);
    eyeGrp.add(hlBig);
    openEyes.push(eyeGrp);

    const blinkCurve = new THREE.CatmullRomCurve3([
      solveFrontHeadSurface(0.018, side * 0.175).point.addScaledVector(eyeSurf.normal, 0.012),
      solveFrontHeadSurface(0.046, side * 0.225).point.addScaledVector(eyeSurf.normal, 0.016),
      solveFrontHeadSurface(0.018, side * 0.275).point.addScaledVector(eyeSurf.normal, 0.012),
    ]);
    const blinkMesh = new THREE.Mesh(
      new THREE.TubeGeometry(blinkCurve, 18, 0.009, 10, false),
      mouthMat,
    );
    blinkMesh.visible = false;
    bodyRoot.add(blinkMesh);
    closedEyes.push(blinkMesh);

    const cheekSurf = solveFrontHeadSurface(-0.068, side * 0.34);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.072, 20, 16), blushMat);
    cheek.scale.set(0.32, 0.56, 0.9);
    cheek.position.copy(cheekSurf.point).addScaledVector(cheekSurf.normal, -0.004);
    cheek.quaternion.setFromUnitVectors(upVec, cheekSurf.normal);
    bodyRoot.add(cheek);
    cheeks.push(cheek);

    const nostrilSurf = solveFrontHeadSurface(-0.018, side * 0.068);
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 14, 12), mouthMat);
    nostril.position.copy(nostrilSurf.point).addScaledVector(nostrilSurf.normal, 0.002);
    bodyRoot.add(nostril);
  }

  const smileCurve = new THREE.CatmullRomCurve3([
    solveFrontHeadSurface(-0.052, -0.215).point.add(new THREE.Vector3(0.008, 0, 0)),
    solveFrontHeadSurface(-0.076, -0.105).point.add(new THREE.Vector3(0.009, 0, 0)),
    solveFrontHeadSurface(-0.08, 0.0).point.add(new THREE.Vector3(0.009, 0, 0)),
    solveFrontHeadSurface(-0.076, 0.105).point.add(new THREE.Vector3(0.009, 0, 0)),
    solveFrontHeadSurface(-0.052, 0.215).point.add(new THREE.Vector3(0.008, 0, 0)),
  ]);
  const smileMesh = new THREE.Mesh(
    new THREE.TubeGeometry(smileCurve, 36, 0.0078, 12, false),
    mouthMat,
  );
  bodyRoot.add(smileMesh);

  const openMouthSurf = solveFrontHeadSurface(-0.084, 0);
  const openMouthMesh = new THREE.Mesh(new THREE.SphereGeometry(0.048, 20, 16), openMouthMat);
  openMouthMesh.scale.set(0.4, 0.78, 1.15);
  openMouthMesh.position.copy(openMouthSurf.point).addScaledVector(openMouthSurf.normal, 0.004);
  openMouthMesh.visible = false;
  bodyRoot.add(openMouthMesh);

  const browsGroup = new THREE.Group();
  browsGroup.visible = false;
  for (const side of [-1, 1]) {
    const browCurve = new THREE.CatmullRomCurve3([
      solveFrontHeadSurface(0.095, side * 0.295).point.add(new THREE.Vector3(0.012, 0, 0)),
      solveFrontHeadSurface(0.068, side * 0.185).point.add(new THREE.Vector3(0.012, 0, 0)),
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

  let appliedKey = "";

  return {
    root,
    applyPalette(palette: SpeciesColorPalette): void {
      const key = `${palette.body}|${palette.accent}|${palette.accentTip}|${palette.eye}`;
      if (key === appliedKey) {
        return;
      }
      appliedKey = key;

      const bodyColor = parseCssColor(palette.body).color;
      const shadeColor = parseCssColor(palette.bodyShade).color;
      const bellyColor = parseCssColor(palette.belly).color;

      for (let i = 0; i < bodyRefs.length; i++) {
        const ref = bodyRefs[i];
        if (!ref) continue;
        const mix = ref.isBelly ? clamp(-ref.y / 0.28, 0, 1) : 0;
        const c = bodyColor.clone().lerp(bellyColor, mix * 0.9);
        bodyColorAttr.setXYZ(i, c.r, c.g, c.b);
      }
      bodyColorAttr.needsUpdate = true;

      bodyMat.emissive.copy(bodyColor);
      limbMat.color.copy(bodyColor);
      limbMat.emissive.copy(bodyColor);
      limbShadeMat.color.copy(bodyColor.clone().lerp(shadeColor, 0.45));
      limbShadeMat.emissive.copy(limbShadeMat.color);
      finMat.color.copy(bellyColor.clone().lerp(parseCssColor(palette.fin).color, 0.35));
      finMat.emissive.copy(bodyColor);
      gillMat.color.copy(parseCssColor(palette.accent).color);
      gillMat.emissive.copy(gillMat.color);
      frillMat.color.copy(parseCssColor(palette.accentTip).color);
      frillMat.emissive.copy(gillMat.color);
      eyeMat.color.copy(parseCssColor(palette.eye).color);
      mouthMat.color.copy(
        parseCssColor(palette.outline).color.lerp(parseCssColor(palette.eye).color, 0.45),
      );
      blushMat.color.copy(parseCssColor(palette.cheek).color);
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
      const threeQuarterBias = normFacing >= 0 ? -0.62 : 0.62;
      root.rotation.y = baseYaw + threeQuarterBias;
      root.rotation.z =
        clamp(state.tilt, -0.45, 0.45) + (isDragging ? Math.sin(timeSeconds * 8.2) * 0.14 : 0);
      root.rotation.x = 0.06 + Math.sin(motionPhase * 0.7) * 0.035;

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

      const waveAmp = 0.1 + speedRatio * 0.19;
      const waveOffset = (t: number): number => {
        const w = t < 0.31 ? 0 : ((t - 0.31) / 0.69) ** 1.42;
        return Math.sin(motionPhase * 1.45 - t * 4.5) * waveAmp * w;
      };

      for (let i = 0; i < bodyRefs.length; i++) {
        const ref = bodyRefs[i];
        if (!ref) continue;
        bodyPosAttr.setXYZ(i, ref.x, ref.y, ref.z + waveOffset(ref.t));
      }
      bodyPosAttr.needsUpdate = true;
      bodyGeo.computeVertexNormals();
      weldCylinderSeamNormals(bodyGeo, lengthSegs, radialSegs);

      for (let i = 0; i < finRefs.length; i++) {
        const ref = finRefs[i];
        if (!ref) continue;
        const flutter = ref.isOuterEdge
          ? Math.sin(motionPhase * 1.45 - ref.t * 4.8 - 0.55) * 0.045 * (0.5 + speedRatio)
          : 0;
        finPosAttr.setXYZ(i, ref.x, ref.y, ref.z + waveOffset(ref.t) + flutter);
      }
      finPosAttr.needsUpdate = true;
      finGeo.computeVertexNormals();

      for (const gill of gillRoots) {
        const sway =
          Math.sin(motionPhase * 1.4 + gill.idx * 0.75 + gill.side * 0.35) *
          (0.08 + speedRatio * 0.09);
        gill.group.rotation.y = gill.side * (sway + yawnIntensity * 0.15);
        gill.group.rotation.z = sway * 0.38 + yawnIntensity * (1 - gill.idx) * 0.1;
      }

      const paddle = isDragging
        ? Math.sin(timeSeconds * 11) * 0.3
        : isPerching
          ? Math.sin(motionPhase * 1.1) * 0.08
          : Math.sin(motionPhase * 1.45) * (0.1 + speedRatio * 0.22);
      const hang = isDragging ? 0.18 : isPerching ? 0.12 + edgeClingIntensity * 0.12 : 0;
      legFrontL.rotation.z = -paddle - hang;
      legBackR.rotation.z = -paddle * 0.9 - hang;
      legFrontR.rotation.z = paddle - hang;
      legBackL.rotation.z = paddle * 0.9 - hang;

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
      blushMat.opacity = 0.34 + puff * 0.36;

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
        smileMesh.visible = true;
        openMouthMesh.visible = false;
      }
    },
    dispose(): void {
      disposeObjectTree(root);
    },
  };
}

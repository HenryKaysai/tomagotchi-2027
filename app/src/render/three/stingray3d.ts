import * as THREE from "three";
import type { SpeciesColorPalette } from "../../core/species/index.ts";
import {
  clamp,
  disposeObjectTree,
  parseCssColor,
  type ThreePetRig,
  type ThreePetUpdateParams,
} from "./types.ts";

// Cute stingray: a closed manta disc (dorsal + ventral skins) with a raised central body,
// a light rim along the wing margin, freckles, eyes on little mounds with spiracles behind
// them, a row of tiny dorsal bumps, pelvic fins, a banded whip tail with a small barb and,
// on the belly, gill slits that show during the pirouette.
// Axes: +x forward (snout), +y up (dorsal), +z to the ray's left.

const SPAN = 1.6;
const HALF_LEN = 0.86;

/** Fixed pseudo-random sequence so the freckle layout is the same on every run */
function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Disc outline at (u, v) in [-1, 1]^2: position on the plane and dorsal thickness, which
 * is zero on the margin so both skins meet, thick on the muscular centre with a raised
 * body ridge along the midline.
 */
export function stingrayOutline(u: number, v: number): { x: number; z: number; thick: number } {
  const av = Math.abs(v);
  // Rounded snout, swept wingtips, soft trailing edge (no hard cut-offs)
  const sweep = -0.5 * av ** 1.6;
  const chordHalf = HALF_LEN * Math.max(0.045, (1 - av ** 1.9) ** 0.8);
  const x = u * chordHalf + sweep + 0.12;
  const z = v * SPAN;
  const uFall = Math.max(0, 1 - Math.abs(u) ** 2.4) ** 0.7;
  const vFall = Math.max(0, 1 - av ** 1.5) ** 0.85;
  // Central body: a smooth dome along the midline that stands out from the thin wings
  const ridge = Math.exp(-((z / 0.3) ** 2)) * Math.max(0, 1 - Math.abs(u) ** 2) ** 0.9;
  const thick = (0.15 + ridge * 0.06) * uFall * vFall;
  return { x, z, thick };
}

function toUv(x: number, z: number): { u: number; v: number } {
  const v = clamp(z / SPAN, -1, 1);
  const av = Math.abs(v);
  const sweep = -0.5 * av ** 1.6;
  const chordHalf = HALF_LEN * Math.max(0.045, (1 - av ** 1.9) ** 0.8);
  const u = clamp((x - sweep - 0.12) / chordHalf, -1, 1);
  return { u, v };
}

/** Dorsal skin height at a plane point (at rest, before the wing wave) */
export function stingrayTopY(x: number, z: number): number {
  const { u, v } = toUv(x, z);
  return stingrayOutline(u, v).thick;
}

const VENTRAL_SCALE = 0.55;

export function createStingray3DRig(): ThreePetRig {
  const root = new THREE.Group();
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.3,
    metalness: 0.04,
    clearcoat: 0.55,
    clearcoatRoughness: 0.2,
    side: THREE.DoubleSide,
  });
  const bellyMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.4,
    clearcoat: 0.25,
    side: THREE.DoubleSide,
  });
  const shadeMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.34,
    clearcoat: 0.4,
  });
  const bandMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c4a6e,
    roughness: 0.34,
    clearcoat: 0.4,
  });
  const moundMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.3,
    clearcoat: 0.5,
  });
  const spotMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.35 });
  const bumpMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    roughness: 0.3,
    clearcoat: 0.6,
  });
  const barbMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.25,
    clearcoat: 0.8,
  });
  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.06,
    clearcoat: 1.0,
  });
  const irisMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    roughness: 0.2,
    clearcoat: 1.0,
  });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.35 });
  const openMouthMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.35 });
  const blushMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    transparent: true,
    opacity: 0.42,
    roughness: 0.6,
  });

  // 1. Closed manta disc: dorsal + ventral skins sharing one rounded diamond outline
  const cols = 64;
  const rows = 64;

  interface WingVertex {
    x: number;
    y: number;
    z: number;
    u: number;
    spanFrac: number;
    thick: number;
  }

  interface WingLayer {
    geo: THREE.BufferGeometry;
    pos: THREE.BufferAttribute;
    colors: THREE.BufferAttribute;
    base: WingVertex[];
  }

  function buildLayer(sign: 1 | -1): WingLayer {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array((cols + 1) * (rows + 1) * 3);
    const base: WingVertex[] = [];
    for (let j = 0; j <= rows; j++) {
      const v = (j / rows) * 2 - 1;
      for (let i = 0; i <= cols; i++) {
        const u = (i / cols) * 2 - 1;
        const o = stingrayOutline(u, v);
        const y = sign > 0 ? o.thick : -o.thick * VENTRAL_SCALE;
        const idx = j * (cols + 1) + i;
        positions[idx * 3] = o.x;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = o.z;
        base.push({ x: o.x, y, z: o.z, u, spanFrac: Math.abs(v), thick: o.thick });
      }
    }
    const indices: number[] = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = j * (cols + 1) + i;
        const b = a + 1;
        const c = a + (cols + 1);
        const d = c + 1;
        if (sign > 0) {
          indices.push(a, c, b, b, c, d);
        } else {
          indices.push(a, b, c, b, d, c);
        }
      }
    }
    const pos = new THREE.BufferAttribute(positions, 3);
    geo.setAttribute("position", pos);
    const colors = new THREE.BufferAttribute(new Float32Array(base.length * 3), 3);
    geo.setAttribute("color", colors);
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return { geo, pos, colors, base };
  }

  const dorsal = buildLayer(1);
  const ventral = buildLayer(-1);
  const wingLayers = [dorsal, ventral];
  bodyRoot.add(new THREE.Mesh(dorsal.geo, bodyMat));
  bodyRoot.add(new THREE.Mesh(ventral.geo, bellyMat));

  // Everything glued to the skin follows the wing wave: offset from the rest surface at (x, z)
  interface SkinAttachment {
    obj: THREE.Object3D;
    baseY: number;
    spanFrac: number;
  }
  const attachments: SkinAttachment[] = [];
  function attach(
    obj: THREE.Object3D,
    x: number,
    z: number,
    lift: number,
    ventralSide = false,
  ): void {
    const topY = stingrayTopY(x, z);
    const baseY = ventralSide ? -topY * VENTRAL_SCALE - lift : topY + lift;
    obj.position.set(x, baseY, z);
    attachments.push({ obj, baseY, spanFrac: Math.abs(z) / SPAN });
    bodyRoot.add(obj);
  }

  // Freckles: soft spots mirrored on both wings, bigger toward the body, none on the face
  const spotGeo = new THREE.SphereGeometry(0.05, 12, 8);
  spotGeo.scale(1.15, 0.22, 1);
  const rand = seededRandom(7);
  let placed = 0;
  for (let tries = 0; tries < 400 && placed < 10; tries++) {
    const x = -0.6 + rand() * 1.15;
    const z = 0.12 + rand() * 1.13;
    const { u, v } = toUv(x, z);
    // Keep inside the disc (away from the margin), off the face and off the midline ridge
    if (Math.abs(u) > 0.78 || Math.abs(v) > 0.8) continue;
    if (x > 0.32 && Math.abs(z) < 0.55) continue;
    if (Math.abs(z) < 0.12) continue;
    const size = 0.75 + rand() * 0.9 * (1 - Math.abs(v));
    const turn = rand() * Math.PI;
    // Slight jitter on the mirrored side so the pattern looks natural, not stamped
    const jitter = (rand() - 0.5) * 0.06;
    for (const side of [-1, 1]) {
      const spot = new THREE.Mesh(spotGeo, spotMat);
      spot.scale.setScalar(size);
      spot.rotation.y = side * turn;
      attach(spot, x + (side > 0 ? 0 : jitter), side * z, 0.003);
    }
    placed++;
  }

  // Row of tiny dorsal bumps (denticles) along the spine toward the tail
  const bumpGeo = new THREE.ConeGeometry(0.022, 0.04, 10);
  for (let i = 0; i < 6; i++) {
    const x = 0.28 - i * 0.15;
    const bump = new THREE.Mesh(bumpGeo, bumpMat);
    bump.scale.setScalar(1 - i * 0.1);
    attach(bump, x, 0, 0.012);
  }

  // 2. Face: eyes on little mounds, spiracles behind them, cheeks, smile
  const openEyes: THREE.Group[] = [];
  const closedEyes: THREE.Mesh[] = [];
  const cheeks: THREE.Mesh[] = [];
  const EYE_X = 0.6;
  const EYE_Z = 0.26;

  for (const side of [-1, 1]) {
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 14), moundMat);
    mound.scale.set(1.15, 0.42, 1);
    attach(mound, EYE_X - 0.01, side * EYE_Z, -0.012);

    // The anchor follows the skin; it holds the open eye and the closed (blink) arc
    const eyeAnchor = new THREE.Group();
    attach(eyeAnchor, EYE_X, side * EYE_Z, 0.03);
    const eyeGrp = new THREE.Group();
    eyeAnchor.add(eyeGrp);
    const eyeSphere = new THREE.Mesh(new THREE.SphereGeometry(0.058, 20, 16), eyeMat);
    eyeGrp.add(eyeSphere);
    // Glossy iris ring and two highlights make the eye read as a real, wet eye
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), irisMat);
    iris.position.set(0.024, 0.01, 0);
    iris.scale.set(0.6, 1, 1);
    eyeGrp.add(iris);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), whiteMat);
    hl.position.set(0.032, 0.03, side * 0.012);
    eyeGrp.add(hl);
    const hlSmall = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), whiteMat);
    hlSmall.position.set(0.044, -0.008, -side * 0.02);
    eyeGrp.add(hlSmall);
    openEyes.push(eyeGrp);

    const blinkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.04, -0.005, -side * 0.06),
      new THREE.Vector3(-0.02, 0.035, 0),
      new THREE.Vector3(-0.04, -0.005, side * 0.06),
    ]);
    const blinkMesh = new THREE.Mesh(
      new THREE.TubeGeometry(blinkCurve, 10, 0.015, 6, false),
      mouthMat,
    );
    blinkMesh.visible = false;
    eyeAnchor.add(blinkMesh);
    closedEyes.push(blinkMesh);

    // Spiracle: the breathing hole just behind each eye, a dark oval with a pale lip
    const spiracleLip = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 10), moundMat);
    spiracleLip.scale.set(1, 0.4, 1);
    attach(spiracleLip, EYE_X - 0.15, side * (EYE_Z + 0.015), -0.004);
    const spiracle = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 8), irisMat);
    spiracle.scale.set(1, 0.4, 0.85);
    attach(spiracle, EYE_X - 0.15, side * (EYE_Z + 0.015), 0.006);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), blushMat);
    cheek.scale.set(0.55, 0.3, 1.0);
    attach(cheek, 0.58, side * 0.44, 0.0);
    cheeks.push(cheek);
  }

  const smilePoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) {
    const u = (i / 8) * 2 - 1; // -1..1 across the muzzle
    const sx = 0.8 + (1 - u * u) * 0.05; // centre bulges toward the snout => a "U" seen from the front
    const sz = u * 0.09;
    smilePoints.push(new THREE.Vector3(sx, stingrayTopY(sx, sz) + 0.02, sz));
  }
  const smileMesh = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(smilePoints), 32, 0.016, 8, false),
    mouthMat,
  );
  bodyRoot.add(smileMesh);

  const openMouthMesh = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), openMouthMat);
  openMouthMesh.scale.set(0.5, 0.85, 1.1);
  openMouthMesh.position.set(0.86, stingrayTopY(0.86, 0) + 0.02, 0);
  openMouthMesh.visible = false;
  bodyRoot.add(openMouthMesh);

  const browsGroup = new THREE.Group();
  browsGroup.visible = false;
  for (const side of [-1, 1]) {
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.54, 0.24, side * 0.28),
      new THREE.Vector3(0.57, 0.21, side * 0.15),
    ]);
    browsGroup.add(new THREE.Mesh(new THREE.TubeGeometry(browCurve, 6, 0.016, 6, false), mouthMat));
  }
  bodyRoot.add(browsGroup);

  // 3. Belly details (seen during the pirouette): five gill slits per side and the mouth
  for (const side of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const gx = 0.28 - k * 0.07;
      const gz = side * (0.17 + k * 0.012);
      const slit = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.07, 4, 6), mouthMat);
      slit.rotation.x = Math.PI / 2;
      slit.rotation.y = side * 0.25;
      attach(slit, gx, gz, 0.002, true);
    }
  }
  const bellyMouth = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.1, 4, 8), mouthMat);
  bellyMouth.rotation.x = Math.PI / 2;
  attach(bellyMouth, 0.5, 0, 0.003, true);

  // 4. Pelvic fins: two small rounded lobes at the back of the disc, beside the tail base
  const pelvicFins: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 12), shadeMat);
    fin.scale.set(1.25, 0.16, 0.7);
    fin.position.set(-0.74, -0.01, side * 0.13);
    fin.rotation.y = side * 0.35;
    bodyRoot.add(fin);
    pelvicFins.push(fin);
  }

  // 5. Articulated whip tail: 7 tapering segments with darker bands toward the tip,
  //    a small barb near the base and a tiny finlet at the end
  const tailSegments: THREE.Group[] = [];
  let parentJoint: THREE.Group = bodyRoot;
  const TAIL_SEGMENTS = 7;
  const segLen = 0.19;
  for (let i = 0; i < TAIL_SEGMENTS; i++) {
    const joint = new THREE.Group();
    joint.position.set(i === 0 ? -0.64 : -segLen * 0.92, i === 0 ? 0.02 : 0, 0);
    parentJoint.add(joint);

    const rStart = 0.085 * (1 - i / (TAIL_SEGMENTS + 0.6)) + 0.006;
    const rEnd = 0.085 * (1 - (i + 1) / (TAIL_SEGMENTS + 0.6)) + 0.006;
    const geo = new THREE.CylinderGeometry(rEnd, rStart, segLen, 12);
    geo.rotateZ(Math.PI / 2);
    const banded = i >= 3 && i % 2 === 1;
    const mesh = new THREE.Mesh(geo, banded ? bandMat : shadeMat);
    mesh.position.set(-segLen * 0.5, 0, 0);
    joint.add(mesh);
    // Ball at each joint hides the seams while the tail bends
    const knuckle = new THREE.Mesh(
      new THREE.SphereGeometry(rStart, 12, 8),
      banded ? bandMat : shadeMat,
    );
    joint.add(knuckle);

    if (i === 1) {
      const barb = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.13, 8), barbMat);
      barb.rotation.z = Math.PI / 2 + 0.35;
      barb.position.set(-segLen * 0.55, rStart * 0.9, 0);
      joint.add(barb);
    }
    if (i === TAIL_SEGMENTS - 1) {
      const finlet = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), bandMat);
      finlet.scale.set(1.4, 0.7, 0.12);
      finlet.position.set(-segLen * 0.95, 0.015, 0);
      joint.add(finlet);
    }

    tailSegments.push(joint);
    parentJoint = joint;
  }
  // Tip of the whip tail, carried by the last joint as the tail waves
  const tailAnchor = new THREE.Object3D();
  tailAnchor.position.set(-segLen * 0.95, 0, 0);
  parentJoint.add(tailAnchor);

  let appliedKey = "";
  // Wing wave phase accumulated over real time with an eased frequency: multiplying a phase
  // by a frequency that changes (glide vs. swim, speed) made the wings jump and flap wildly
  let flapPhase = 0;
  let tailPhase = 0;
  let lastTime: number | null = null;
  let smoothFlapHz = 0.7;
  let smoothFlapAmp = 0.2;

  return {
    root,
    tailAnchor,
    applyPalette(palette: SpeciesColorPalette): void {
      const key = `${palette.body}|${palette.bodyShade}|${palette.belly}|${palette.accent}|${palette.outline}`;
      if (key === appliedKey) {
        return;
      }
      appliedKey = key;

      const body = parseCssColor(palette.body).color;
      const shade = parseCssColor(palette.bodyShade).color;
      const belly = parseCssColor(palette.belly).color;
      // Darker raised body along the spine, lighter wings and a pale rim along the margin
      const spine = shade.clone().lerp(body, 0.3);
      const wing = body.clone().lerp(new THREE.Color(0xffffff), 0.12);
      const rim = body.clone().lerp(belly, 0.55);
      const tmp = new THREE.Color();
      for (let i = 0; i < dorsal.base.length; i++) {
        const v = dorsal.base[i];
        if (!v) continue;
        const ridge = Math.exp(-((v.z / 0.3) ** 2)) * clamp(1 - Math.abs(v.u) ** 2, 0, 1);
        const f = clamp(v.spanFrac ** 0.8, 0, 1);
        tmp.copy(wing).lerp(spine, clamp(ridge * 0.85 + (1 - f) * 0.25, 0, 1));
        const edge = clamp(1 - v.thick / 0.03, 0, 1);
        tmp.lerp(rim, edge * 0.7);
        dorsal.colors.setXYZ(i, tmp.r, tmp.g, tmp.b);
      }
      dorsal.colors.needsUpdate = true;
      // Belly: creamy centre, a soft tint of the body colour toward the margin
      const bellyEdge = belly.clone().lerp(body, 0.35);
      for (let i = 0; i < ventral.base.length; i++) {
        const v = ventral.base[i];
        if (!v) continue;
        const edge = clamp(1 - v.thick / 0.05, 0, 1);
        tmp.copy(belly).lerp(bellyEdge, edge);
        ventral.colors.setXYZ(i, tmp.r, tmp.g, tmp.b);
      }
      ventral.colors.needsUpdate = true;

      shadeMat.color.copy(shade);
      bandMat.color.copy(shade.clone().lerp(parseCssColor(palette.outline).color, 0.55));
      moundMat.color.copy(spine.clone().lerp(body, 0.35));
      const accent = parseCssColor(palette.accent).color;
      // Freckles always contrast with the skin: pale accents stay pale, dark ones lighten
      spotMat.color.copy(accent.clone().lerp(new THREE.Color(0xffffff), 0.25));
      bumpMat.color.copy(spine.clone().lerp(accent, 0.45));
      barbMat.color.copy(belly);
      eyeMat.color.copy(parseCssColor(palette.eye).color);
      irisMat.color.copy(parseCssColor(palette.eye).color.lerp(shade, 0.35));
      mouthMat.color.copy(parseCssColor(palette.outline).color);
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
        glideIntensity,
        spinAngleRad,
      } = params;

      const speedRatio = isDragging ? 0.5 : isPerching ? 0.28 : clamp(state.speed / 115, 0, 1);
      const motionPhase = isDragging ? timeSeconds * 7.0 : state.phase;

      const normFacing = clamp(state.facing, -1, 1);
      const baseYaw = (1 - normFacing) * 0.5 * Math.PI;
      const threeQuarterBias = normFacing >= 0 ? -0.38 : 0.38;
      root.rotation.y = baseYaw + threeQuarterBias;
      root.rotation.z =
        clamp(state.tilt, -0.45, 0.45) + (isDragging ? Math.sin(timeSeconds * 8.2) * 0.14 : 0);

      // Gentle 3/4 pitch toward camera so dorsal wings and cute face read clearly, plus 3D pirouette roll!
      const isSpinning = Math.abs(spinAngleRad) > 0.001;
      root.rotation.x = 0.6 + (isSpinning ? spinAngleRad : Math.sin(motionPhase * 0.8) * 0.06);

      const bobAmp = isDragging ? 0.06 : isPerching ? 0.03 : 0.08 + glideIntensity * 0.05;
      bodyRoot.position.y = Math.sin(motionPhase * 0.95) * bobAmp;

      // Real per-frame 3D sinusoidal wing flap (both skins and everything on them move together)
      // Calm manta rhythm: ~0.45 Hz gliding, 0.7 Hz idle, up to ~1.15 Hz swimming fast
      const targetFlapHz = isDragging
        ? 1.3
        : glideIntensity > 0.05
          ? 0.45
          : isPerching
            ? 0.5
            : 0.7 + speedRatio * 0.45;
      const targetFlapAmp = isDragging
        ? 0.22
        : isPerching
          ? 0.1
          : 0.2 + speedRatio * 0.16 + glideIntensity * 0.18;
      const dt = lastTime === null ? 0 : clamp(timeSeconds - lastTime, 0, 0.1);
      lastTime = timeSeconds;
      const ease = 1 - Math.exp(-dt * 1.5);
      smoothFlapHz += (targetFlapHz - smoothFlapHz) * ease;
      smoothFlapAmp += (targetFlapAmp - smoothFlapAmp) * ease;
      flapPhase = (flapPhase + dt * smoothFlapHz * Math.PI * 2) % (Math.PI * 2);
      // Tail and pelvic fins follow the same calm rhythm, a little faster than the wings
      tailPhase = (tailPhase + dt * smoothFlapHz * 1.2 * Math.PI * 2) % (Math.PI * 2);
      const flapAmp = smoothFlapAmp;
      const waveAt = (spanFrac: number): number =>
        Math.sin(flapPhase - spanFrac * 2.1) * flapAmp * spanFrac ** 1.35;
      for (const layer of wingLayers) {
        for (let i = 0; i < layer.base.length; i++) {
          const base = layer.base[i];
          if (!base) continue;
          layer.pos.setY(i, base.y + waveAt(base.spanFrac));
        }
        layer.pos.needsUpdate = true;
        layer.geo.computeVertexNormals();
      }
      for (const a of attachments) {
        a.obj.position.y = a.baseY + waveAt(a.spanFrac);
      }

      // Pelvic fins paddle softly with the tail rhythm
      for (let i = 0; i < pelvicFins.length; i++) {
        const fin = pelvicFins[i];
        if (!fin) continue;
        fin.rotation.x = Math.sin(tailPhase + i * Math.PI) * 0.18;
      }

      // Whip tail wave
      const tailAmp = 0.1 + speedRatio * 0.15;
      for (let i = 0; i < tailSegments.length; i++) {
        const seg = tailSegments[i];
        if (!seg) continue;
        seg.rotation.y = Math.sin(tailPhase - i * 0.55) * tailAmp * (0.6 + i * 0.12);
        seg.rotation.z = Math.cos(tailPhase * 0.9 - i * 0.45) * 0.06;
      }

      const blinkCycle = timeSeconds % 4.4;
      const isBlinking = blinkCycle > 4.24;
      const showClosedEyes = isBlinking || expression === "happy" || isEating;
      for (let i = 0; i < openEyes.length; i++) {
        const openEye = openEyes[i];
        const closedEye = closedEyes[i];
        if (openEye) openEye.visible = !showClosedEyes;
        if (closedEye) closedEye.visible = showClosedEyes;
      }

      const puff = expression === "grumpy_cute" ? clamp(grumpyIntensity, 0, 1) : 0;
      for (const cheek of cheeks) {
        cheek.scale.set(0.55 + puff * 0.25, 0.3 + puff * 0.2, 1.0 + puff * 0.35);
      }
      browsGroup.visible = expression === "grumpy_cute";
      if (isEating) {
        smileMesh.visible = false;
        openMouthMesh.visible = true;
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

import * as THREE from "three";
import type { SpeciesColorPalette } from "../../core/species/index.ts";
import {
  clamp,
  disposeObjectTree,
  parseCssColor,
  type ThreePetRig,
  type ThreePetUpdateParams,
} from "./types.ts";

export function createStingray3DRig(): ThreePetRig {
  const root = new THREE.Group();
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    roughness: 0.28,
    metalness: 0.04,
    clearcoat: 0.55,
    clearcoatRoughness: 0.2,
    side: THREE.DoubleSide,
  });

  const shadeMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.34,
    clearcoat: 0.4,
  });

  const bellyMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.4,
  });

  const spotMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    roughness: 0.35,
  });

  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.06,
    clearcoat: 1.0,
  });

  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.35 });
  const openMouthMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.35 });
  const blushMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    transparent: true,
    opacity: 0.36,
    roughness: 0.6,
  });

  // 1. Parametric vertex-waved 3D Manta Wing Mesh
  const cols = 26;
  const rows = 26;
  const wingGeo = new THREE.PlaneGeometry(1.85, 2.55, cols, rows);
  wingGeo.rotateX(-Math.PI / 2);

  const posAttr = wingGeo.attributes.position;
  const baseCoords: Array<{ x: number; y: number; z: number; spanFrac: number }> = [];

  if (posAttr) {
    for (let i = 0; i < posAttr.count; i++) {
      const u = posAttr.getX(i) / 0.925; // -1 (tail) .. +1 (snout)
      const v = posAttr.getZ(i) / 1.275; // -1 (right wingtip) .. +1 (left wingtip)
      const av = Math.abs(v);

      // Manta diamond silhouette: swept backward wingtips + rounded snout
      const wingSweepBack = -0.35 * av ** 1.45;
      const chordHalf = Math.max(0.08, 0.95 * (1 - av * 0.88));
      const x = u * chordHalf + wingSweepBack + 0.14;
      const z = v * 1.22;

      // Central muscular dome tapering to thin wing margins
      const bodyThickness = Math.max(0, 1 - av * 1.15);
      const uDome = Math.max(0, 1 - u * u);
      const y = (0.04 + 0.22 * bodyThickness ** 1.4 * uDome) * (posAttr.getY(i) >= 0 ? 1 : 0);

      posAttr.setXYZ(i, x, y, z);
      baseCoords.push({ x, y, z, spanFrac: av });
    }
    wingGeo.computeVertexNormals();
  }

  const wingMesh = new THREE.Mesh(wingGeo, bodyMat);
  bodyRoot.add(wingMesh);

  // Soft white-aqua central belly underside
  const bellyGeo = new THREE.SphereGeometry(0.45, 18, 12);
  bellyGeo.scale(1.45, 0.36, 1.05);
  const bellyMesh = new THREE.Mesh(bellyGeo, bellyMat);
  bellyMesh.position.set(0.08, -0.05, 0);
  bodyRoot.add(bellyMesh);

  // Curved cephalic lobes framing the front snout
  for (const side of [-1, 1]) {
    const lobeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.65, 0.02, side * 0.22),
      new THREE.Vector3(0.95, 0.0, side * 0.32),
      new THREE.Vector3(1.06, -0.04, side * 0.19),
    ]);
    const lobe = new THREE.Mesh(new THREE.TubeGeometry(lobeCurve, 10, 0.048, 8, false), shadeMat);
    bodyRoot.add(lobe);
  }

  // Dorsal spots on wings (moving slightly with inner wing area)
  const spotGeo = new THREE.SphereGeometry(0.065, 10, 8);
  spotGeo.scale(1.2, 0.3, 0.9);
  for (const side of [-1, 1]) {
    const spot1 = new THREE.Mesh(spotGeo, spotMat);
    spot1.position.set(0.05, 0.17, side * 0.34);
    bodyRoot.add(spot1);

    const spot2 = new THREE.Mesh(spotGeo, spotMat);
    spot2.scale.setScalar(0.75);
    spot2.position.set(-0.15, 0.13, side * 0.52);
    bodyRoot.add(spot2);
  }

  // 2. Expressive 3D Face
  const openEyes: THREE.Group[] = [];
  const closedEyes: THREE.Mesh[] = [];
  const cheeks: THREE.Mesh[] = [];

  for (const side of [-1, 1]) {
    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(0.54, 0.14, side * 0.22);
    bodyRoot.add(eyeGrp);

    const eyeSphere = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 12), eyeMat);
    eyeGrp.add(eyeSphere);

    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), whiteMat);
    hl.position.set(0.052, 0.032, side * 0.018);
    eyeGrp.add(hl);
    openEyes.push(eyeGrp);

    const blinkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.56, 0.13, side * 0.16),
      new THREE.Vector3(0.58, 0.17, side * 0.22),
      new THREE.Vector3(0.56, 0.13, side * 0.28),
    ]);
    const blinkMesh = new THREE.Mesh(
      new THREE.TubeGeometry(blinkCurve, 8, 0.015, 6, false),
      mouthMat,
    );
    blinkMesh.visible = false;
    bodyRoot.add(blinkMesh);
    closedEyes.push(blinkMesh);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), blushMat);
    cheek.scale.set(0.55, 0.5, 1.0);
    cheek.position.set(0.5, 0.04, side * 0.3);
    bodyRoot.add(cheek);
    cheeks.push(cheek);
  }

  const smileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.68, 0.04, -0.14),
    new THREE.Vector3(0.75, 0.0, 0),
    new THREE.Vector3(0.68, 0.04, 0.14),
  ]);
  const smileMesh = new THREE.Mesh(
    new THREE.TubeGeometry(smileCurve, 10, 0.015, 6, false),
    mouthMat,
  );
  bodyRoot.add(smileMesh);

  const openMouthMesh = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), openMouthMat);
  openMouthMesh.scale.set(0.5, 0.85, 1.1);
  openMouthMesh.position.set(0.74, 0.01, 0);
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

  // 3. Articulated 5-segment whip tail
  const tailSegments: THREE.Group[] = [];
  let parentJoint = bodyRoot;
  const segLen = 0.26;
  for (let i = 0; i < 5; i++) {
    const joint = new THREE.Group();
    joint.position.set(i === 0 ? -0.64 : -segLen * 0.88, i === 0 ? 0.02 : 0, 0);
    parentJoint.add(joint);

    const rStart = 0.095 * (1 - i / 5.5);
    const rEnd = 0.095 * (1 - (i + 1) / 5.5);
    const geo = new THREE.CylinderGeometry(rEnd, rStart, segLen, 10);
    geo.rotateZ(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, shadeMat);
    mesh.position.set(-segLen * 0.5, 0, 0);
    joint.add(mesh);

    tailSegments.push(joint);
    parentJoint = joint;
  }

  let appliedKey = "";

  return {
    root,
    applyPalette(palette: SpeciesColorPalette): void {
      const key = `${palette.body}|${palette.accent}|${palette.outline}`;
      if (key === appliedKey) {
        return;
      }
      appliedKey = key;

      bodyMat.color.copy(parseCssColor(palette.body).color);
      shadeMat.color.copy(parseCssColor(palette.bodyShade).color);
      bellyMat.color.copy(parseCssColor(palette.belly).color);
      spotMat.color.copy(parseCssColor(palette.accent).color);
      eyeMat.color.copy(parseCssColor(palette.eye).color);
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
      const threeQuarterBias = normFacing >= 0 ? -0.45 : 0.45;
      root.rotation.y = baseYaw + threeQuarterBias;
      root.rotation.z =
        clamp(state.tilt, -0.45, 0.45) + (isDragging ? Math.sin(timeSeconds * 8.2) * 0.14 : 0);

      // Gentle 3/4 pitch toward camera so dorsal wings and cute face read clearly, plus 3D pirouette roll!
      const isSpinning = Math.abs(spinAngleRad) > 0.001;
      root.rotation.x = 0.36 + (isSpinning ? spinAngleRad : Math.sin(motionPhase * 0.8) * 0.06);

      const bobAmp = isDragging ? 0.06 : isPerching ? 0.03 : 0.08 + glideIntensity * 0.05;
      bodyRoot.position.y = Math.sin(motionPhase * 0.95) * bobAmp;

      // Real per-frame 3D sinusoidal wing flap
      if (posAttr) {
        const waveSpeed = glideIntensity > 0.05 ? 1.2 : 1.65 + speedRatio * 0.65;
        const flapAmp = isDragging
          ? 0.22
          : isPerching
            ? 0.1
            : 0.2 + speedRatio * 0.16 + glideIntensity * 0.18;
        for (let i = 0; i < baseCoords.length; i++) {
          const base = baseCoords[i];
          if (!base) continue;
          const wave =
            Math.sin(motionPhase * waveSpeed - base.spanFrac * 2.1) *
            flapAmp *
            base.spanFrac ** 1.35;
          posAttr.setY(i, base.y + wave);
        }
        posAttr.needsUpdate = true;
        wingGeo.computeVertexNormals();
      }

      // Whip tail wave
      const tailAmp = 0.14 + speedRatio * 0.2;
      for (let i = 0; i < tailSegments.length; i++) {
        const seg = tailSegments[i];
        if (!seg) continue;
        seg.rotation.y = Math.sin(motionPhase * 1.45 - i * 0.72) * tailAmp * (0.6 + i * 0.14);
        seg.rotation.z = Math.cos(motionPhase * 1.3 - i * 0.6) * 0.08;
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
        cheek.scale.set(0.55 + puff * 0.25, 0.5 + puff * 0.25, 1.0 + puff * 0.35);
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

import * as THREE from "three";
import type { SpeciesColorPalette } from "../../core/species/index.ts";
import {
  clamp,
  disposeObjectTree,
  parseCssColor,
  type ThreePetRig,
  type ThreePetUpdateParams,
} from "./types.ts";

interface StrandMeshRecord {
  geometry: THREE.BufferGeometry;
  posAttr: THREE.Float32BufferAttribute;
  baseVerts: Array<{ x: number; y: number; z: number; t: number }>;
  phaseOffset: number;
  ampScale: number;
}

function createGracefulSCurveTentacle(
  material: THREE.Material,
  originX: number,
  originZ: number,
  length: number,
  baseRadius: number,
  phaseOffset: number,
  ampScale: number,
  isRibbon: boolean,
): { mesh: THREE.Mesh; record: StrandMeshRecord } {
  const segs = 20;
  const radSegs = isRibbon ? 8 : 8;
  const positions: number[] = [];
  const indices: number[] = [];
  const baseVerts: Array<{ x: number; y: number; z: number; t: number }> = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const y = -t * length;
    // Built-in gentle resting S-curve so it never looks like a stiff straight stick
    const restCurveX = Math.sin(t * Math.PI * 1.6 + phaseOffset) * 0.08 * t;
    const restCurveZ = Math.cos(t * Math.PI * 1.4 + phaseOffset) * 0.06 * t;

    const r = isRibbon
      ? Math.max(0.005, baseRadius * (0.7 + Math.sin(t * Math.PI) * 0.65) * (1 - t * 0.88))
      : Math.max(0.004, baseRadius * (1 - t * 0.86));
    const widthScale = isRibbon ? 1.85 : 1.0;
    const depthScale = isRibbon ? 0.35 : 1.0;

    for (let j = 0; j <= radSegs; j++) {
      const theta = (j / radSegs) * Math.PI * 2;
      const vx = originX + restCurveX + Math.cos(theta) * r * widthScale;
      const vz = originZ + restCurveZ + Math.sin(theta) * r * depthScale;
      positions.push(vx, y, vz);
      baseVerts.push({ x: vx, y, z: vz, t });
    }
  }

  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * (radSegs + 1) + j;
      const b = (i + 1) * (radSegs + 1) + j;
      const c = (i + 1) * (radSegs + 1) + (j + 1);
      const d = i * (radSegs + 1) + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.Float32BufferAttribute(positions, 3);
  geometry.setAttribute("position", posAttr);
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return {
    mesh: new THREE.Mesh(geometry, material),
    record: { geometry, posAttr, baseVerts, phaseOffset, ampScale },
  };
}

export function createJellyfish3DRig(): ThreePetRig {
  const root = new THREE.Group();
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  // Match the clean, smooth, silky toy aesthetic of the stingray
  const bellMat = new THREE.MeshPhysicalMaterial({
    color: 0x67e8f9,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.78,
    roughness: 0.16,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    side: THREE.DoubleSide,
  });

  const rimMat = new THREE.MeshPhysicalMaterial({
    color: 0xecfeff,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.7,
    roughness: 0.2,
  });

  const armMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.24,
    transparent: true,
    opacity: 0.78,
    roughness: 0.24,
    clearcoat: 0.5,
    side: THREE.DoubleSide,
  });

  const tentacleMat = new THREE.MeshPhysicalMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.34,
    roughness: 0.28,
    clearcoat: 0.4,
  });

  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: 0x083344,
    roughness: 0.06,
    clearcoat: 1.0,
  });

  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x155e75, roughness: 0.35 });
  const openMouthMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.35 });
  const blushMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    transparent: true,
    opacity: 0.4,
    roughness: 0.55,
  });

  // 1. Clean smooth mushroom/umbrella dome with subtle scalloped skirt (matches stingray smoothness)
  const bellGroup = new THREE.Group();
  bellGroup.position.set(0, 0.32, 0);
  bodyRoot.add(bellGroup);

  const radialSegs = 40;
  const ringSegs = 20;
  const bellPositions: number[] = [];
  const bellIndices: number[] = [];

  for (let i = 0; i <= ringSegs; i++) {
    const v = i / ringSegs;
    const phi = v * Math.PI * 0.52;
    const baseR = Math.sin(phi) * 0.78;
    const baseY = Math.cos(phi) * 0.62;

    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      const skirtWeight = v ** 2.6;
      const scallop = Math.cos(theta * 8);
      const r = baseR + skirtWeight * (0.04 + scallop * 0.028);
      const y = baseY + skirtWeight * scallop * 0.036;
      bellPositions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
    }
  }

  for (let i = 0; i < ringSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * (radialSegs + 1) + j;
      const b = (i + 1) * (radialSegs + 1) + j;
      const c = (i + 1) * (radialSegs + 1) + (j + 1);
      const d = i * (radialSegs + 1) + (j + 1);
      bellIndices.push(a, b, d, b, c, d);
    }
  }

  const bellGeo = new THREE.BufferGeometry();
  bellGeo.setAttribute("position", new THREE.Float32BufferAttribute(bellPositions, 3));
  bellGeo.setIndex(bellIndices);
  bellGeo.computeVertexNormals();
  bellGroup.add(new THREE.Mesh(bellGeo, bellMat));

  // Soft glowing inner cap inside dome (clean, no messy floating rings)
  const innerCapGeo = new THREE.SphereGeometry(0.46, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55);
  innerCapGeo.scale(1.0, 0.76, 1.0);
  const innerCap = new THREE.Mesh(innerCapGeo, rimMat);
  innerCap.position.set(0, 0.14, 0);
  bellGroup.add(innerCap);

  // Cute glossy spots on top of dome (matching stingray's clean dorsal spots!)
  const spotGeo = new THREE.SphereGeometry(0.055, 10, 8);
  spotGeo.scale(1.2, 0.4, 1.0);
  for (const spot of [
    { x: -0.28, y: 0.46, z: 0.34, s: 1.0 },
    { x: 0.3, y: 0.44, z: 0.32, s: 0.85 },
    { x: 0.04, y: 0.56, z: 0.22, s: 0.75 },
  ]) {
    const m = new THREE.Mesh(spotGeo, rimMat);
    m.position.set(spot.x, spot.y, spot.z);
    m.scale.setScalar(spot.s);
    m.lookAt(spot.x * 2, spot.y * 2 + 0.5, spot.z * 2);
    bellGroup.add(m);
  }

  // 2. Cute kawaii face matching the Stingray's face proportions
  const openEyes: THREE.Group[] = [];
  const closedEyes: THREE.Mesh[] = [];
  const cheeks: THREE.Mesh[] = [];

  for (const side of [-1, 1]) {
    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(side * 0.22, 0.21, 0.7);
    bellGroup.add(eyeGrp);

    const eyeSphere = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 14), eyeMat);
    eyeGrp.add(eyeSphere);

    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.023, 8, 8), whiteMat);
    hl.position.set(-0.018, 0.028, 0.058);
    eyeGrp.add(hl);
    openEyes.push(eyeGrp);

    const blinkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.16, 0.2, 0.72),
      new THREE.Vector3(side * 0.22, 0.24, 0.73),
      new THREE.Vector3(side * 0.28, 0.2, 0.72),
    ]);
    const blinkMesh = new THREE.Mesh(
      new THREE.TubeGeometry(blinkCurve, 8, 0.015, 6, false),
      mouthMat,
    );
    blinkMesh.visible = false;
    bellGroup.add(blinkMesh);
    closedEyes.push(blinkMesh);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), blushMat);
    cheek.scale.set(1.15, 0.65, 0.4);
    cheek.position.set(side * 0.32, 0.11, 0.67);
    bellGroup.add(cheek);
    cheeks.push(cheek);
  }

  const smileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, 0.14, 0.74),
    new THREE.Vector3(0, 0.095, 0.76),
    new THREE.Vector3(0.08, 0.14, 0.74),
  ]);
  const smileMesh = new THREE.Mesh(
    new THREE.TubeGeometry(smileCurve, 10, 0.015, 6, false),
    mouthMat,
  );
  bellGroup.add(smileMesh);

  const openMouthMesh = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), openMouthMat);
  openMouthMesh.scale.set(1.1, 0.85, 0.45);
  openMouthMesh.position.set(0, 0.11, 0.75);
  openMouthMesh.visible = false;
  bellGroup.add(openMouthMesh);

  const browsGroup = new THREE.Group();
  browsGroup.visible = false;
  for (const side of [-1, 1]) {
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.31, 0.31, 0.69),
      new THREE.Vector3(side * 0.16, 0.27, 0.72),
    ]);
    browsGroup.add(new THREE.Mesh(new THREE.TubeGeometry(browCurve, 6, 0.016, 6, false), mouthMat));
  }
  bellGroup.add(browsGroup);

  // 3. Graceful curved ribbon arms + slender S-curved tentacles
  const strandsGroup = new THREE.Group();
  strandsGroup.position.set(0, 0.32, 0);
  bodyRoot.add(strandsGroup);

  const strandRecords: StrandMeshRecord[] = [];

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + 0.4;
    const { mesh, record } = createGracefulSCurveTentacle(
      armMat,
      Math.cos(angle) * 0.19,
      Math.sin(angle) * 0.19,
      0.98,
      0.075,
      i * 1.15,
      0.16,
      true,
    );
    strandsGroup.add(mesh);
    strandRecords.push(record);
  }

  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + 0.25;
    const { mesh, record } = createGracefulSCurveTentacle(
      tentacleMat,
      Math.cos(angle) * 0.54,
      Math.sin(angle) * 0.54,
      1.05 + (i % 2) * 0.18,
      0.025,
      i * 0.95,
      0.2,
      false,
    );
    strandsGroup.add(mesh);
    strandRecords.push(record);
  }

  // Below the tentacle tips: a jellyfish trails its tentacles behind the bell
  const tailAnchor = new THREE.Object3D();
  tailAnchor.position.set(0, -1.05, 0);
  strandsGroup.add(tailAnchor);

  let appliedKey = "";

  return {
    root,
    tailAnchor,
    applyPalette(palette: SpeciesColorPalette): void {
      const key = `${palette.body}|${palette.accent}|${palette.accentTip}`;
      if (key === appliedKey) {
        return;
      }
      appliedKey = key;

      const bodyParsed = parseCssColor(palette.body);
      bellMat.color.copy(bodyParsed.color);
      bellMat.opacity = Math.max(0.72, bodyParsed.alpha * 0.92);
      bellMat.emissive.copy(parseCssColor(palette.accent).color);
      rimMat.color.copy(parseCssColor(palette.belly).color);
      rimMat.emissive.copy(parseCssColor(palette.accentTip).color);
      armMat.color.copy(parseCssColor(palette.fin).color);
      armMat.emissive.copy(parseCssColor(palette.accent).color);
      tentacleMat.color.copy(parseCssColor(palette.accent).color);
      tentacleMat.emissive.copy(parseCssColor(palette.accentTip).color);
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
        bioluminescenceIntensity,
        shockIntensity,
      } = params;

      const motionPhase = isDragging ? timeSeconds * 6.5 : state.phase;
      const pulseWave = Math.sin(motionPhase * 1.55);

      const shockShakeX =
        shockIntensity > 0.05 ? Math.sin(timeSeconds * 48) * shockIntensity * 0.08 : 0;
      const bobAmp = isDragging ? 0.06 : isPerching ? 0.04 : 0.11;
      const eatingHop = isEating ? Math.abs(Math.sin(timeSeconds * 9.5)) * 0.09 : 0;
      bodyRoot.position.set(shockShakeX, Math.sin(motionPhase * 1.1) * bobAmp + eatingHop, 0);

      root.rotation.z =
        clamp(state.tilt * 0.45, -0.35, 0.35) +
        (isDragging ? Math.sin(timeSeconds * 8.2) * 0.14 : 0);
      root.rotation.y = Math.sin(motionPhase * 0.55) * 0.24;
      root.rotation.x = 0.16;

      const radialScale = 1 + pulseWave * 0.075 + bioluminescenceIntensity * 0.05;
      const heightScale = 1 - pulseWave * 0.065;
      bellGroup.scale.set(radialScale, heightScale, radialScale);

      const glowLevel = 0.25 + bioluminescenceIntensity * 0.75 + shockIntensity * 0.85;
      bellMat.emissiveIntensity = glowLevel * 0.52;
      rimMat.emissiveIntensity = 0.32 + glowLevel * 0.65;
      tentacleMat.emissiveIntensity = 0.3 + glowLevel * 0.65;

      const swayMult = 1 + shockIntensity * 1.3 + (isDragging ? 0.5 : 0);
      for (const strand of strandRecords) {
        const { baseVerts, posAttr, geometry, phaseOffset, ampScale } = strand;
        for (let i = 0; i < baseVerts.length; i++) {
          const bv = baseVerts[i];
          if (!bv) continue;
          const w = bv.t ** 1.2;
          const dx =
            Math.sin(motionPhase * 1.75 - bv.t * 4.2 + phaseOffset) * ampScale * swayMult * w;
          const dz =
            Math.cos(motionPhase * 1.45 - bv.t * 3.8 + phaseOffset) *
            ampScale *
            0.75 *
            swayMult *
            w;
          posAttr.setXYZ(i, bv.x + dx, bv.y, bv.z + dz);
        }
        posAttr.needsUpdate = true;
        geometry.computeVertexNormals();
      }

      const blinkCycle = timeSeconds % 4.5;
      const isBlinking = blinkCycle > 4.34 && shockIntensity < 0.1;
      const showClosedEyes = isBlinking || expression === "happy" || isEating;
      for (let i = 0; i < openEyes.length; i++) {
        const openEye = openEyes[i];
        const closedEye = closedEyes[i];
        if (openEye) openEye.visible = !showClosedEyes;
        if (closedEye) closedEye.visible = showClosedEyes;
      }

      const puff = expression === "grumpy_cute" ? clamp(grumpyIntensity, 0, 1) : 0;
      for (const cheek of cheeks) {
        cheek.scale.set(1.15 + puff * 0.35, 0.65 + puff * 0.35, 0.4 + puff * 0.2);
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

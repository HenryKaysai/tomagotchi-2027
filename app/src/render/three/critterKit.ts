import * as THREE from "three";
import type { SpeciesColorPalette } from "../../core/species/index.ts";
import { clamp, parseCssColor, type ThreePetUpdateParams } from "./types.ts";

/**
 * Shared building blocks for the procedural pets added after the MVP (fish, pufferfish,
 * turtle, octopus, seahorse, penguin, otter, whale). Conventions match the original rigs:
 * +x is the head (swim direction), +y is up, z is the pet's side; units are scene units
 * (~2 units long for a whole pet). Everything here is pure geometry and animation math.
 */

export interface CritterMaterials {
  /** Vertex-coloured skin (body colour blended toward the belly) */
  skin: THREE.MeshPhysicalMaterial;
  /** Plain body-coloured parts (limbs, flippers) */
  body: THREE.MeshPhysicalMaterial;
  belly: THREE.MeshPhysicalMaterial;
  accent: THREE.MeshPhysicalMaterial;
  /** Thin translucent membranes (fins, veils); vertex colours fade toward the accent */
  fin: THREE.MeshPhysicalMaterial;
  dark: THREE.MeshStandardMaterial;
  pupil: THREE.MeshPhysicalMaterial;
  white: THREE.MeshBasicMaterial;
  blush: THREE.MeshStandardMaterial;
}

export function createCritterMaterials(): CritterMaterials {
  return {
    skin: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.38,
      clearcoat: 0.45,
      clearcoatRoughness: 0.3,
      emissive: 0xffffff,
      emissiveIntensity: 0.07,
    }),
    body: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.4, clearcoat: 0.35 }),
    belly: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.42, clearcoat: 0.3 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.38, clearcoat: 0.4 }),
    // Matte and softly self-lit, so thin membranes read smooth instead of faceted
    fin: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      transparent: true,
      roughness: 0.75,
      clearcoat: 0,
      emissive: 0xffffff,
      emissiveIntensity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1e1b2e, roughness: 0.4 }),
    pupil: new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.08, clearcoat: 1 }),
    white: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    blush: new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      transparent: true,
      opacity: 0.6,
      roughness: 0.65,
    }),
  };
}

export interface CritterColors {
  body: THREE.Color;
  shade: THREE.Color;
  belly: THREE.Color;
  accent: THREE.Color;
  accentTip: THREE.Color;
  outline: THREE.Color;
}

export function critterColors(palette: SpeciesColorPalette): CritterColors {
  return {
    body: parseCssColor(palette.body).color,
    shade: parseCssColor(palette.bodyShade).color,
    belly: parseCssColor(palette.belly).color,
    accent: parseCssColor(palette.accent).color,
    accentTip: parseCssColor(palette.accentTip).color,
    outline: parseCssColor(palette.outline).color,
  };
}

/** Paints the shared materials from a palette (tone meshes and fins are painted separately) */
export function paintCritterMaterials(
  mats: CritterMaterials,
  palette: SpeciesColorPalette,
): CritterColors {
  const colors = critterColors(palette);
  mats.body.color.copy(colors.body);
  mats.belly.color.copy(colors.belly);
  mats.accent.color.copy(colors.accent);
  // Fins glow softly in their own colour, so they stay saturated instead of washing out
  mats.fin.emissive.copy(colors.accent).lerp(colors.belly, 0.25);
  mats.dark.color.copy(colors.outline).lerp(new THREE.Color(0x1e1b2e), 0.4);
  mats.pupil.color.copy(parseCssColor(palette.eye).color);
  const cheek = parseCssColor(palette.cheek);
  mats.blush.color.copy(cheek.color);
  mats.blush.opacity = clamp(cheek.alpha + 0.15, 0.3, 0.75);
  return colors;
}

export function smooth01(value: number): number {
  const c = clamp(value, 0, 1);
  return c * c * (3 - 2 * c);
}

/**
 * Ellipsoid with per-vertex colour weights, so one mesh carries the body colour, a lighter
 * belly and markings. `weight(dir)` returns 0 (body) .. 1 (belly) for a unit-sphere direction;
 * `mark(dir)` returns 0..1 for accent markings.
 */
export class ToneEllipsoid {
  readonly mesh: THREE.Mesh;
  private readonly weights: number[] = [];
  private readonly marks: number[] = [];
  private readonly dirs: THREE.Vector3[] = [];
  private readonly colors: THREE.BufferAttribute;

  constructor(
    material: THREE.Material,
    radii: THREE.Vector3,
    weight: (dir: THREE.Vector3) => number,
    mark: (dir: THREE.Vector3) => number = () => 0,
    segments: [number, number] = [40, 28],
    shape?: (point: THREE.Vector3, dir: THREE.Vector3) => void,
  ) {
    const geo = new THREE.SphereGeometry(1, segments[0], segments[1]);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const dir = new THREE.Vector3();
    const point = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      dir.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      this.weights.push(clamp(weight(dir), 0, 1));
      this.marks.push(clamp(mark(dir), 0, 1));
      this.dirs.push(dir.clone());
      point.set(dir.x * radii.x, dir.y * radii.y, dir.z * radii.z);
      shape?.(point, dir);
      pos.setXYZ(i, point.x, point.y, point.z);
    }
    geo.computeVertexNormals();
    this.colors = new THREE.Float32BufferAttribute(new Array(pos.count * 3).fill(1), 3);
    geo.setAttribute("color", this.colors);
    this.mesh = new THREE.Mesh(geo, material);
  }

  paint(base: THREE.Color, belly: THREE.Color, mark: THREE.Color, markStrength = 0.85): void {
    const c = new THREE.Color();
    for (let i = 0; i < this.weights.length; i++) {
      c.copy(base).lerp(belly, this.weights[i] ?? 0);
      c.lerp(mark, (this.marks[i] ?? 0) * markStrength);
      this.colors.setXYZ(i, c.r, c.g, c.b);
    }
    this.colors.needsUpdate = true;
  }

  /** Free-form colouring: `fn(dir, out)` writes the colour for each unit-sphere direction */
  paintFn(fn: (dir: THREE.Vector3, out: THREE.Color) => void): void {
    const c = new THREE.Color();
    this.dirs.forEach((dir, i) => {
      fn(dir, c);
      this.colors.setXYZ(i, c.r, c.g, c.b);
    });
    this.colors.needsUpdate = true;
  }
}

/** Point on an axis-aligned ellipsoid surface toward a direction, plus its outward normal */
export function ellipsoidPoint(
  center: THREE.Vector3,
  radii: THREE.Vector3,
  direction: THREE.Vector3,
): { point: THREE.Vector3; normal: THREE.Vector3 } {
  const d = direction.clone().normalize();
  const point = new THREE.Vector3(d.x * radii.x, d.y * radii.y, d.z * radii.z).add(center);
  const normal = new THREE.Vector3(d.x / radii.x, d.y / radii.y, d.z / radii.z).normalize();
  return { point, normal };
}

interface VeilRef {
  base: THREE.Vector3;
  u: number;
  v: number;
}

/**
 * Thin translucent membrane between a root line and a free edge, both given as functions of
 * u (0..1 along the fin). Animated by moving vertices with `update(offset)`.
 */
export class VeilFin {
  readonly mesh: THREE.Mesh;
  private readonly refs: VeilRef[] = [];
  private readonly position: THREE.BufferAttribute;
  private readonly colors: THREE.BufferAttribute;

  constructor(
    material: THREE.Material,
    root: (u: number) => THREE.Vector3,
    edge: (u: number) => THREE.Vector3,
    segments: [number, number] = [24, 6],
  ) {
    const [segU, segV] = segments;
    const positions: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      const r = root(u);
      const e = edge(u);
      for (let j = 0; j <= segV; j++) {
        const v = j / segV;
        const p = r.clone().lerp(e, v);
        positions.push(p.x, p.y, p.z);
        this.refs.push({ base: p, u, v });
      }
    }
    for (let i = 0; i < segU; i++) {
      for (let j = 0; j < segV; j++) {
        const a = i * (segV + 1) + j;
        const b = (i + 1) * (segV + 1) + j;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    this.position = new THREE.Float32BufferAttribute(positions, 3);
    this.colors = new THREE.Float32BufferAttribute(new Array(this.refs.length * 4).fill(1), 4);
    geo.setAttribute("position", this.position);
    geo.setAttribute("color", this.colors);
    geo.setIndex(indices);
    geo.computeVertexNormals();
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.renderOrder = 2;
  }

  /** Root colour fading into the edge colour; see-through at the root, firmer at the edge */
  paint(rootColor: THREE.Color, edgeColor: THREE.Color, alphaRoot = 0.45, alphaEdge = 0.85): void {
    const c = new THREE.Color();
    this.refs.forEach((ref, i) => {
      const t = ref.v ** 1.3;
      c.copy(rootColor).lerp(edgeColor, t);
      this.colors.setXYZW(i, c.r, c.g, c.b, alphaRoot + (alphaEdge - alphaRoot) * t);
    });
    this.colors.needsUpdate = true;
  }

  /** Free-form colouring: `fn(u, v, out)` writes the colour and returns the alpha */
  paintFn(fn: (u: number, v: number, out: THREE.Color) => number): void {
    const c = new THREE.Color();
    this.refs.forEach((ref, i) => {
      const alpha = fn(ref.u, ref.v, c);
      this.colors.setXYZW(i, c.r, c.g, c.b, alpha);
    });
    this.colors.needsUpdate = true;
  }

  /** Moves each vertex by `offset(u, v, base)` from its rest position */
  update(offset: (u: number, v: number, base: THREE.Vector3) => THREE.Vector3 | null): void {
    this.refs.forEach((ref, i) => {
      const o = offset(ref.u, ref.v, ref.base);
      this.position.setXYZ(
        i,
        ref.base.x + (o?.x ?? 0),
        ref.base.y + (o?.y ?? 0),
        ref.base.z + (o?.z ?? 0),
      );
    });
    this.position.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

/**
 * Tapered tube with a fixed topology whose centre line is rebuilt every frame (tentacles,
 * tails). Cross-sections can be elliptical (`squash` < 1 flattens them vertically).
 */
export class TaperedTube {
  readonly mesh: THREE.Mesh;
  readonly segments: number;
  private readonly radial: number;
  private readonly radius: (t: number) => number;
  private readonly squash: number;
  private readonly position: THREE.BufferAttribute;
  private readonly colors: THREE.BufferAttribute;

  constructor(
    material: THREE.Material,
    segments: number,
    radius: (t: number) => number,
    options: { radial?: number; squash?: number } = {},
  ) {
    this.segments = segments;
    this.radial = options.radial ?? 12;
    this.radius = radius;
    this.squash = options.squash ?? 1;
    const ringCount = segments + 1;
    const vertsPerRing = this.radial + 1;
    const positions = new Float32Array((ringCount * vertsPerRing + 1) * 3);
    const indices: number[] = [];
    for (let i = 0; i < segments; i++) {
      for (let j = 0; j < this.radial; j++) {
        const a = i * vertsPerRing + j;
        const b = (i + 1) * vertsPerRing + j;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    // Cap at the tip
    const tip = ringCount * vertsPerRing;
    for (let j = 0; j < this.radial; j++) {
      const a = segments * vertsPerRing + j;
      indices.push(a, tip, a + 1);
    }
    const geo = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(positions, 3);
    this.colors = new THREE.Float32BufferAttribute(
      new Array((positions.length / 3) * 3).fill(1),
      3,
    );
    geo.setAttribute("position", this.position);
    geo.setAttribute("color", this.colors);
    geo.setIndex(indices);
    this.mesh = new THREE.Mesh(geo, material);
  }

  /** Colours along the tube: `color(t, around)` with around 0..1 (0.25 = top, 0.75 = bottom) */
  paint(color: (t: number, around: number) => THREE.Color): void {
    const vertsPerRing = this.radial + 1;
    for (let i = 0; i <= this.segments; i++) {
      for (let j = 0; j <= this.radial; j++) {
        const c = color(i / this.segments, j / this.radial);
        this.colors.setXYZ(i * vertsPerRing + j, c.r, c.g, c.b);
      }
    }
    const last = color(1, 0.5);
    this.colors.setXYZ((this.segments + 1) * vertsPerRing, last.r, last.g, last.b);
    this.colors.needsUpdate = true;
  }

  /** Rebuilds the surface around `points` (segments + 1 centre points) */
  update(points: readonly THREE.Vector3[]): void {
    const vertsPerRing = this.radial + 1;
    const tangent = new THREE.Vector3();
    const side = new THREE.Vector3();
    const up = new THREE.Vector3();
    const ref = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i <= this.segments; i++) {
      const p = points[Math.min(i, points.length - 1)] as THREE.Vector3;
      const prev = points[Math.max(0, i - 1)] as THREE.Vector3;
      const next = points[Math.min(points.length - 1, i + 1)] as THREE.Vector3;
      tangent.subVectors(next, prev);
      if (tangent.lengthSq() < 1e-10) tangent.set(1, 0, 0);
      tangent.normalize();
      // Keep a stable frame: "up" is as close to +y as the tangent allows
      if (Math.abs(tangent.z) > 0.95) ref.set(0, 1, 0);
      else ref.set(0, 0, 1);
      // No sign flip here: flipping "up" mid-tube twists the surface and its colours
      up.crossVectors(ref, tangent).normalize();
      side.crossVectors(tangent, up).normalize();
      const r = this.radius(i / this.segments);
      for (let j = 0; j <= this.radial; j++) {
        const a = (j / this.radial) * Math.PI * 2;
        const cy = Math.sin(a) * r * this.squash;
        const cz = Math.cos(a) * r;
        this.position.setXYZ(
          i * vertsPerRing + j,
          p.x + up.x * cy + side.x * cz,
          p.y + up.y * cy + side.y * cz,
          p.z + up.z * cy + side.z * cz,
        );
      }
    }
    const tipPoint = points[points.length - 1] as THREE.Vector3;
    this.position.setXYZ((this.segments + 1) * vertsPerRing, tipPoint.x, tipPoint.y, tipPoint.z);
    this.position.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

/** Shiny dot eye with two highlights that blinks by squashing; returns the eye group */
export function createDotEye(
  mats: CritterMaterials,
  radius: number,
  outward: THREE.Vector3,
): THREE.Group {
  const eye = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 16), mats.pupil);
  ball.scale.set(1, 1.08, 1);
  eye.add(ball);
  const n = outward.clone().normalize();
  const hi = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.36, 10, 8), mats.white);
  hi.position
    .copy(n)
    .multiplyScalar(radius * 0.78)
    .add(new THREE.Vector3(0.0, radius * 0.38, 0));
  eye.add(hi);
  const hi2 = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.16, 8, 6), mats.white);
  hi2.position
    .copy(n)
    .multiplyScalar(radius * 0.86)
    .add(new THREE.Vector3(0, -radius * 0.34, 0));
  eye.add(hi2);
  return eye;
}

/** Soft blush disc lying on a surface */
export function createBlush(
  mats: CritterMaterials,
  size: number,
  point: THREE.Vector3,
  normal: THREE.Vector3,
): THREE.Mesh {
  const cheek = new THREE.Mesh(new THREE.SphereGeometry(size, 14, 10), mats.blush);
  cheek.scale.set(0.28, 0.62, 1);
  cheek.position.copy(point).addScaledVector(normal, 0.004);
  cheek.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), normal.clone().normalize());
  return cheek;
}

/** Small smile curve through the given points */
export function createSmile(
  mats: CritterMaterials,
  points: THREE.Vector3[],
  thickness = 0.009,
): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, thickness, 8, false),
    mats.dark,
  );
}

/** Eyes closed: blinking every few seconds, or squinting when happy / eating */
export function eyesClosedAmount(params: ThreePetUpdateParams, blinkOffset = 0): number {
  const happy = params.expression === "happy" || params.isEating;
  if (happy) return 0.85;
  const cycle = (params.timeSeconds + blinkOffset) % 4.4;
  return cycle > 4.26 ? 1 : 0;
}

/**
 * Swim rhythm with a phase accumulated frame by frame from an eased speed: multiplying time by
 * a frequency that changes with speed makes limbs jitter wildly when the pet slows down.
 */
export class SwimClock {
  phase = 0;
  speed = 0;
  dt = 0;
  private lastTime: number | null = null;

  step(timeSeconds: number, targetSpeed: number, baseHz: number, speedHz: number): void {
    this.dt = this.lastTime === null ? 0 : clamp(timeSeconds - this.lastTime, 0, 0.1);
    this.lastTime = timeSeconds;
    this.speed += (clamp(targetSpeed, 0, 1) - this.speed) * (1 - Math.exp(-this.dt * 3));
    const hz = baseHz + this.speed * speedHz;
    this.phase = (this.phase + this.dt * hz * Math.PI * 2) % (Math.PI * 200);
  }
}

/** Normalised swim speed (0..1) for the rig, as the original rigs compute it */
export function critterSpeedRatio(params: ThreePetUpdateParams): number {
  if (params.isDragging) return 0.55;
  if (params.isPerching) return 0.2;
  return clamp(params.state.speed / 110, 0, 1);
}

/**
 * Faces the pet left/right with a three-quarter view (so the face reads), a small look from
 * above and a wobble while dragged. The heading pitch is applied to the whole sprite outside.
 */
export function orientCritter(
  root: THREE.Object3D,
  params: ThreePetUpdateParams,
  options: { yawBias: number; pitchX: number; roll?: number },
): void {
  const facing = clamp(params.state.facing, -1, 1);
  const baseYaw = (1 - facing) * 0.5 * Math.PI;
  root.rotation.y = baseYaw + (facing >= 0 ? -options.yawBias : options.yawBias);
  root.rotation.z =
    clamp(params.state.tilt, -0.45, 0.45) * 0.5 +
    (params.isDragging ? Math.sin(params.timeSeconds * 8.2) * 0.15 : 0) +
    (options.roll ?? 0);
  root.rotation.x = options.pitchX;
}

/**
 * Soft-edged flat part (flukes, flippers, feet) extruded from a 2D outline drawn in the x/y
 * plane, then laid flat (outline in x/z, thickness along y).
 */
export function createPaddle(
  outline: ReadonlyArray<readonly [number, number]>,
  thickness: number,
  material: THREE.Material,
): THREE.Mesh {
  const shape = new THREE.Shape();
  outline.forEach(([x, y], i) => {
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  const bevel = thickness * 0.5;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, thickness - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.9,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.translate(0, 0, -(thickness - bevel * 2) / 2);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

/** Smooth closed outline through control points (Catmull-Rom), for `createPaddle` */
export function smoothOutline(
  points: ReadonlyArray<readonly [number, number]>,
  samples = 48,
): Array<[number, number]> {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    true,
    "centripetal",
  );
  return curve.getPoints(samples).map((p) => [p.x, p.y] as [number, number]);
}

/** Deterministic spread of directions over a sphere (golden spiral) */
export function spherePoints(count: number): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - ((i + 0.5) / count) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = i * golden;
    points.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  return points;
}

/** 0..1 "spots" mask: 1 inside any of the given unit directions' small caps */
export function spotMask(
  dir: THREE.Vector3,
  spots: readonly THREE.Vector3[],
  size: number,
): number {
  let m = 0;
  const edge = 1 - size;
  for (const spot of spots) m = Math.max(m, smooth01((dir.dot(spot) - edge) / (size * 0.35)));
  return m;
}

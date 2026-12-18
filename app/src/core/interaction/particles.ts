import type { MotionPoint } from "../motion/index.ts";
import type { InteractionParticle, InteractionParticleKind } from "./types.ts";

export const MAX_ACTIVE_INTERACTION_PARTICLES = 40;

const HEART_COLORS: readonly string[] = ["#fb7185", "#f43f5e", "#f472b6"];
const SPARKLE_COLORS: readonly string[] = ["#fde047", "#fbcfe8", "#fef08a"];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function nextRandomUnit(rng: () => number): number {
  const raw = rng();
  if (!Number.isFinite(raw)) {
    return 0.5;
  }
  return clamp(raw, 0, 0.999999);
}

function randomRange(min: number, max: number, rng: () => number): number {
  return min + (max - min) * nextRandomUnit(rng);
}

let sequentialParticleId = 1;

function defaultNextParticleId(): number {
  const id = sequentialParticleId;
  sequentialParticleId += 1;
  return id;
}

export interface SpawnInteractionParticlesOptions {
  rng?: (() => number) | undefined;
  createId?: (() => number) | undefined;
}

export function spawnInteractionParticles(
  origin: MotionPoint,
  count = 6,
  options: SpawnInteractionParticlesOptions = {},
): InteractionParticle[] {
  if (!Number.isFinite(count) || count <= 0) {
    return [];
  }

  const rng = options.rng ?? Math.random;
  const createId = options.createId ?? defaultNextParticleId;
  const safeOriginX = Number.isFinite(origin.x) ? origin.x : 0;
  const safeOriginY = Number.isFinite(origin.y) ? origin.y : 0;
  const safeCount = Math.min(16, Math.floor(count));

  const created: InteractionParticle[] = [];
  for (let i = 0; i < safeCount; i++) {
    const kind: InteractionParticleKind = i % 2 === 0 ? "heart" : "sparkle";
    const palette = kind === "heart" ? HEART_COLORS : SPARKLE_COLORS;
    const colorIndex = Math.floor(nextRandomUnit(rng) * palette.length);
    const color = palette[colorIndex] ?? (kind === "heart" ? "#fb7185" : "#fde047");
    const lifetimeMs = randomRange(900, 1450, rng);

    created.push({
      id: createId(),
      kind,
      x: safeOriginX + randomRange(-26, 26, rng),
      y: safeOriginY + randomRange(-28, -4, rng),
      vx: randomRange(-24, 24, rng),
      vy: randomRange(-68, -32, rng),
      size: kind === "heart" ? randomRange(6.5, 10.5, rng) : randomRange(5.5, 9.0, rng),
      rotation: randomRange(-0.28, 0.28, rng),
      rotationSpeed: kind === "sparkle" ? randomRange(-2.2, 2.2, rng) : randomRange(-0.4, 0.4, rng),
      alpha: 0,
      ageMs: 0,
      lifetimeMs,
      swayPhase: randomRange(0, Math.PI * 2, rng),
      swayAmplitude: randomRange(10, 22, rng),
      color,
    });
  }

  return created;
}

export function stepInteractionParticles(
  particles: readonly InteractionParticle[],
  deltaMs: number,
): InteractionParticle[] {
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) {
    return particles.slice(-MAX_ACTIVE_INTERACTION_PARTICLES);
  }

  const dt = Math.min(deltaMs, 250) / 1000;
  const next: InteractionParticle[] = [];

  for (const particle of particles) {
    const ageMs = particle.ageMs + deltaMs;
    if (ageMs >= particle.lifetimeMs) {
      continue;
    }

    const progress = clamp(ageMs / particle.lifetimeMs, 0, 1);
    const swayPhase = particle.swayPhase + dt * 4.8;
    const swayVx = Math.cos(swayPhase) * particle.swayAmplitude;
    const x = particle.x + (particle.vx + swayVx) * dt;
    const y = particle.y + particle.vy * dt;
    const rotation = particle.rotation + particle.rotationSpeed * dt;

    const fadeIn = clamp(progress / 0.16, 0, 1);
    const fadeOut = clamp((1 - progress) / 0.34, 0, 1);
    const alpha = Math.min(fadeIn, fadeOut) * 0.95;

    next.push({
      ...particle,
      x,
      y,
      rotation,
      ageMs,
      swayPhase,
      alpha,
    });
  }

  return next.slice(-MAX_ACTIVE_INTERACTION_PARTICLES);
}

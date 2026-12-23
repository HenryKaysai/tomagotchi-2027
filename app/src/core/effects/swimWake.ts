/**
 * Very subtle water wake behind a swimming pet, built the way a real wake forms: the body
 * keeps dropping small circular waves along its path, each one spreading and fading. The
 * older (further back) rings are wider, so together they open into a soft trail behind the
 * pet. Being only circles, it looks right in every direction and through every turn.
 * - `ring`: a soft-edged wave ring left behind the tail at an even spacing along the path
 * - `glow`: a faint diffuse patch of stirred water right behind the tail
 * - `microBubble`: only once in a long while
 * The rings are dropped at the tip of the tail as the renderer reports it (so they always
 * come out of the tail, whatever the pose); the swim direction comes from the pet's real
 * on-screen displacement. Purely decorative: never clickable and never blocking the desktop.
 */

export type SwimWakeKind = "ring" | "glow" | "microBubble";

export interface SwimWakeParticle {
  kind: SwimWakeKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Current radius in pixels */
  radius: number;
  /** How fast the radius grows, in px/s */
  growth: number;
  /** Peak opacity; the effective one fades in and out over the lifetime */
  peakAlpha: number;
  ageMs: number;
  lifetimeMs: number;
}

export interface SwimWakeInput {
  deltaMs: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Pet size multiplier (1 = default size) */
  scale: number;
  /** False while dragging, eating, perched or paused: nothing new is emitted */
  emitting: boolean;
  /**
   * Screen position of the tip of the tail, when the renderer knows it. Without it the wake
   * starts a fixed distance behind the centre, along the swim direction.
   */
  tailX?: number | undefined;
  tailY?: number | undefined;
}

export const SWIM_WAKE_MAX_PARTICLES = 48;
/** Below this on-screen speed (px/s) the pet leaves no wake */
export const SWIM_WAKE_MIN_SPEED = 30;
/** The strongest any wake particle ever gets: "barely visible" */
export const SWIM_WAKE_MAX_ALPHA = 0.085;
/** Path distance between two wave rings, at the default size */
export const SWIM_WAKE_SPACING_PX = 10;
/** How long a wave ring lives */
export const SWIM_WAKE_RING_LIFETIME_MS = 1100;
/** Average seconds between two micro-bubbles while swimming: rare on purpose */
export const SWIM_BUBBLE_INTERVAL_SEC = 14;
/** Distance from the pet centre to where the wake starts (its tail), at the default size */
const TAIL_OFFSET_PX = 22;
/** Moving more than this in one frame is a jump (drag & drop, perch), not swimming */
const MAX_FRAME_JUMP_PX = 60;

export class SwimWakeSystem {
  private readonly rng: () => number;
  private particles: SwimWakeParticle[] = [];
  private lastX: number | null = null;
  private lastY: number | null = null;
  private headingX = 1;
  private headingY = 0;
  private hasHeading = false;
  private smoothSpeed = 0;
  private distanceSinceEmit = 0;
  private bubbleDebt = 0;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  getParticles(): readonly SwimWakeParticle[] {
    return this.particles;
  }

  /** Smoothed on-screen swim direction the wake is laid along */
  getHeading(): { x: number; y: number } {
    return { x: this.headingX, y: this.headingY };
  }

  clear(): void {
    this.particles = [];
    this.lastX = null;
    this.lastY = null;
    this.hasHeading = false;
    this.smoothSpeed = 0;
    this.distanceSinceEmit = 0;
    this.bubbleDebt = 0;
  }

  step(input: SwimWakeInput): readonly SwimWakeParticle[] {
    const dtMs = Number.isFinite(input.deltaMs) ? Math.min(Math.max(input.deltaMs, 0), 100) : 0;
    const dt = dtMs / 1000;

    // Age, grow and drop finished particles; waves spread more slowly as they weaken
    const alive: SwimWakeParticle[] = [];
    for (const p of this.particles) {
      const ageMs = p.ageMs + dtMs;
      if (ageMs >= p.lifetimeMs) continue;
      const life = ageMs / p.lifetimeMs;
      alive.push({
        ...p,
        ageMs,
        x: p.x + p.vx * dt,
        y: p.y + p.vy * dt,
        vy: p.kind === "microBubble" ? p.vy - 6 * dt : p.vy,
        radius: p.radius + p.growth * dt * (1 - life * 0.6),
      });
    }
    this.particles = alive;

    // Real on-screen displacement since the last frame
    const moveX = this.lastX === null ? 0 : input.x - this.lastX;
    const moveY = this.lastY === null ? 0 : input.y - this.lastY;
    this.lastX = input.x;
    this.lastY = input.y;
    const moved = Math.hypot(moveX, moveY);
    if (moved > MAX_FRAME_JUMP_PX * Math.max(1, dt / 0.016)) {
      // Teleport (dropped, perched): start the wake afresh from here
      this.hasHeading = false;
      this.smoothSpeed = 0;
      this.distanceSinceEmit = 0;
      return this.particles;
    }

    const scale = Number.isFinite(input.scale) && input.scale > 0 ? input.scale : 1;
    const rawSpeed = dt > 0 ? moved / dt : 0;
    const follow = 1 - Math.exp(-dt * 6);
    this.smoothSpeed += (rawSpeed - this.smoothSpeed) * follow;
    if (moved > 0.01) {
      const ux = moveX / moved;
      const uy = moveY / moved;
      if (!this.hasHeading) {
        this.headingX = ux;
        this.headingY = uy;
        this.hasHeading = true;
      } else {
        const hx = this.headingX + (ux - this.headingX) * follow;
        const hy = this.headingY + (uy - this.headingY) * follow;
        const len = Math.hypot(hx, hy) || 1;
        this.headingX = hx / len;
        this.headingY = hy / len;
      }
    }

    if (!input.emitting || this.smoothSpeed < SWIM_WAKE_MIN_SPEED || dt <= 0 || !this.hasHeading) {
      this.distanceSinceEmit = 0;
      return this.particles;
    }

    const dirX = this.headingX;
    const dirY = this.headingY;
    const speedRatio = Math.min(1.5, this.smoothSpeed / 120);
    const hasTail =
      typeof input.tailX === "number" &&
      typeof input.tailY === "number" &&
      Number.isFinite(input.tailX) &&
      Number.isFinite(input.tailY);
    const tailX = hasTail ? (input.tailX as number) : input.x - dirX * TAIL_OFFSET_PX * scale;
    const tailY = hasTail ? (input.tailY as number) : input.y - dirY * TAIL_OFFSET_PX * scale;

    // A wave ring (and a puff of stirred water) at the tail tip every few pixels of travel:
    // evenly spaced along the path, no randomness
    this.distanceSinceEmit = Math.min(
      this.distanceSinceEmit + moved,
      SWIM_WAKE_SPACING_PX * scale * 2,
    );
    const spacing = SWIM_WAKE_SPACING_PX * scale;
    if (this.distanceSinceEmit >= spacing) {
      this.distanceSinceEmit -= spacing;
      const x = tailX;
      const y = tailY;
      this.push({
        kind: "ring",
        x,
        y,
        vx: 0,
        vy: 0,
        radius: 4 * scale,
        growth: (14 + speedRatio * 6) * scale,
        peakAlpha: SWIM_WAKE_MAX_ALPHA * Math.min(1, 0.7 + speedRatio * 0.25),
        ageMs: 0,
        lifetimeMs: SWIM_WAKE_RING_LIFETIME_MS,
      });
      this.push({
        kind: "glow",
        x,
        y,
        vx: 0,
        vy: 0,
        radius: 7 * scale,
        growth: 8 * scale,
        peakAlpha: SWIM_WAKE_MAX_ALPHA * 0.45,
        ageMs: 0,
        lifetimeMs: 650,
      });
    }

    // Rare micro-bubble behind the tail
    this.bubbleDebt += (dt / SWIM_BUBBLE_INTERVAL_SEC) * speedRatio * (0.4 + this.rng() * 1.2);
    while (this.bubbleDebt >= 1) {
      this.bubbleDebt -= 1;
      this.push({
        kind: "microBubble",
        x: tailX - dirY * (this.rng() - 0.5) * 10 * scale,
        y: tailY + dirX * (this.rng() - 0.5) * 10 * scale,
        vx: -dirX * 10,
        vy: -8 - this.rng() * 8,
        radius: (0.9 + this.rng() * 1.2) * Math.sqrt(scale),
        growth: 0,
        peakAlpha: SWIM_WAKE_MAX_ALPHA * 0.8,
        ageMs: 0,
        lifetimeMs: 1400,
      });
    }
    return this.particles;
  }

  private push(particle: SwimWakeParticle): void {
    this.particles.push(particle);
    if (this.particles.length > SWIM_WAKE_MAX_PARTICLES) {
      this.particles.splice(0, this.particles.length - SWIM_WAKE_MAX_PARTICLES);
    }
  }
}

/** Opacity of a particle right now: quick fade-in, soft fade-out */
export function swimWakeAlpha(particle: SwimWakeParticle): number {
  const life = particle.lifetimeMs > 0 ? particle.ageMs / particle.lifetimeMs : 1;
  if (life >= 1) return 0;
  const fadeIn = Math.min(1, life / 0.12);
  const fadeOut = 1 - Math.max(0, (life - 0.12) / 0.88);
  return particle.peakAlpha * fadeIn * fadeOut * fadeOut;
}

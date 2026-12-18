import type { MotionPoint } from "../motion/index.ts";
import type { TentacleChainOptions, TentacleNode, TentacleStrand } from "./types.ts";

export const DEFAULT_TENTACLE_STRAND_COUNT = 5;
export const DEFAULT_TENTACLE_NODES_PER_STRAND = 6;
export const DEFAULT_TENTACLE_SEGMENT_LENGTH = 7.5;

const MAX_SUBSTEP_MS = 32;
const MAX_TOTAL_STEP_MS = 500;

interface MutableTentacleStrand {
  anchorOffsetX: number;
  anchorOffsetY: number;
  segmentLength: number;
  thickness: number;
  hasTipGlow: boolean;
  nodes: TentacleNode[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function sanitizePositiveInt(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return Math.max(2, Math.floor(value));
}

function sanitizePositiveNumber(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return value;
}

export class TentacleChainSimulation {
  private readonly strandCount: number;
  private readonly nodesPerStrand: number;
  private readonly baseSegmentLength: number;
  private strands: MutableTentacleStrand[] = [];
  private initialized = false;

  constructor(options: TentacleChainOptions = {}) {
    this.strandCount = sanitizePositiveInt(options.strandCount, DEFAULT_TENTACLE_STRAND_COUNT);
    this.nodesPerStrand = sanitizePositiveInt(
      options.nodesPerStrand,
      DEFAULT_TENTACLE_NODES_PER_STRAND,
    );
    this.baseSegmentLength = sanitizePositiveNumber(
      options.baseSegmentLength,
      DEFAULT_TENTACLE_SEGMENT_LENGTH,
    );
  }

  reset(origin: MotionPoint = { x: 0, y: 0 }): void {
    const safeX = Number.isFinite(origin.x) ? origin.x : 0;
    const safeY = Number.isFinite(origin.y) ? origin.y : 0;
    this.strands = [];

    for (let s = 0; s < this.strandCount; s++) {
      const normalized = this.strandCount === 1 ? 0 : (s / (this.strandCount - 1)) * 2 - 1;
      const anchorOffsetX = normalized * 14;
      const anchorOffsetY = 6 + (1 - Math.abs(normalized)) * 2;
      const lengthFactor = 1.08 - Math.abs(normalized) * 0.22;
      const segmentLength = this.baseSegmentLength * lengthFactor;
      const thickness = s % 2 === 0 ? 2.4 : 1.75;
      const hasTipGlow = s % 2 === 0;

      const nodes: TentacleNode[] = [];
      for (let n = 0; n < this.nodesPerStrand; n++) {
        nodes.push({
          x: safeX + anchorOffsetX,
          y: safeY + anchorOffsetY + n * segmentLength,
          vx: 0,
          vy: 0,
        });
      }

      this.strands.push({
        anchorOffsetX,
        anchorOffsetY,
        segmentLength,
        thickness,
        hasTipGlow,
        nodes,
      });
    }

    this.initialized = true;
  }

  getStrands(): readonly TentacleStrand[] {
    return this.strands.map((strand) => ({
      anchorOffsetX: strand.anchorOffsetX,
      anchorOffsetY: strand.anchorOffsetY,
      segmentLength: strand.segmentLength,
      thickness: strand.thickness,
      hasTipGlow: strand.hasTipGlow,
      nodes: strand.nodes.map((node) => ({ ...node })),
    }));
  }

  step(input: {
    anchor: MotionPoint;
    tilt?: number | undefined;
    pulsePhase?: number | undefined;
    shockIntensity?: number | undefined;
    deltaMs: number;
  }): readonly TentacleStrand[] {
    const safeAnchorX = Number.isFinite(input.anchor.x) ? input.anchor.x : 0;
    const safeAnchorY = Number.isFinite(input.anchor.y) ? input.anchor.y : 0;

    if (!this.initialized || this.strands.length === 0) {
      this.reset({ x: safeAnchorX, y: safeAnchorY });
    }

    if (!Number.isFinite(input.deltaMs) || input.deltaMs <= 0) {
      return this.getStrands();
    }

    const tilt = Number.isFinite(input.tilt) ? (input.tilt as number) : 0;
    const pulsePhase = Number.isFinite(input.pulsePhase) ? (input.pulsePhase as number) : 0;
    const shockIntensity = clamp(
      Number.isFinite(input.shockIntensity) ? (input.shockIntensity as number) : 0,
      0,
      1,
    );

    const cosTilt = Math.cos(tilt * 0.45);
    const sinTilt = Math.sin(tilt * 0.45);

    let remainingMs = Math.min(input.deltaMs, MAX_TOTAL_STEP_MS);
    while (remainingMs > 0) {
      const sliceMs = Math.min(remainingMs, MAX_SUBSTEP_MS);
      const dt = sliceMs / 1000;
      this.stepSlice(safeAnchorX, safeAnchorY, cosTilt, sinTilt, pulsePhase, shockIntensity, dt);
      remainingMs -= sliceMs;
    }

    return this.getStrands();
  }

  private stepSlice(
    anchorX: number,
    anchorY: number,
    cosTilt: number,
    sinTilt: number,
    pulsePhase: number,
    shockIntensity: number,
    dt: number,
  ): void {
    const damping = Math.exp(-5.4 * dt);
    const gravityY = 78;

    for (let s = 0; s < this.strands.length; s++) {
      const strand = this.strands[s];
      if (!strand || strand.nodes.length === 0) {
        continue;
      }

      const root = strand.nodes[0];
      if (!root) {
        continue;
      }

      const rotatedOffsetX = strand.anchorOffsetX * cosTilt - strand.anchorOffsetY * sinTilt;
      const rotatedOffsetY = strand.anchorOffsetX * sinTilt + strand.anchorOffsetY * cosTilt;
      root.x = anchorX + rotatedOffsetX;
      root.y = anchorY + rotatedOffsetY;
      root.vx = 0;
      root.vy = 0;

      for (let i = 1; i < strand.nodes.length; i++) {
        const prev = strand.nodes[i - 1];
        const curr = strand.nodes[i];
        if (!prev || !curr) {
          continue;
        }

        const waveForceX =
          Math.sin(pulsePhase * 1.9 - i * 0.72 + s * 1.15) * (36 + shockIntensity * 95);
        const shockJitterY =
          shockIntensity > 0.02 ? Math.cos(pulsePhase * 18 + i * 2.1 + s) * shockIntensity * 60 : 0;

        curr.vx = curr.vx * damping + waveForceX * dt;
        curr.vy = curr.vy * damping + (gravityY + shockJitterY) * dt;

        curr.vx = clamp(curr.vx, -260, 260);
        curr.vy = clamp(curr.vy, -260, 260);

        curr.x += curr.vx * dt;
        curr.y += curr.vy * dt;

        const dx = curr.x - prev.x;
        const dy = curr.y - prev.y;
        const dist = Math.hypot(dx, dy);

        if (dist > 0.0001) {
          const correction = (dist - strand.segmentLength) / dist;
          const nextX = curr.x - dx * correction * 0.92;
          const nextY = curr.y - dy * correction * 0.92;
          curr.vx += (nextX - curr.x) * 4.5;
          curr.vy += (nextY - curr.y) * 4.5;
          curr.x = nextX;
          curr.y = nextY;
        } else {
          curr.y = prev.y + strand.segmentLength;
        }
      }
    }
  }
}

import type { MotionPoint } from "../motion/index.ts";

export interface MouseShakeDetectorOptions {
  windowMs?: number | undefined;
  minSegmentPx?: number | undefined;
  minReversals?: number | undefined;
  minTotalDistancePx?: number | undefined;
  reversalDotThreshold?: number | undefined;
  cooldownMs?: number | undefined;
}

export interface MouseShakeResult {
  summoned: boolean;
  reversals: number;
  cursor: MotionPoint;
  timestampMs: number;
}

interface RecordedSegment {
  timestampMs: number;
  distance: number;
  ux: number;
  uy: number;
}

const DEFAULT_WINDOW_MS = 700;
const DEFAULT_MIN_SEGMENT_PX = 18;
const DEFAULT_MIN_REVERSALS = 3;
const DEFAULT_MIN_TOTAL_DISTANCE_PX = 120;
const DEFAULT_REVERSAL_DOT_THRESHOLD = -0.35;
const DEFAULT_COOLDOWN_MS = 1400;

function sanitizePositive(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : fallback;
}

export class MouseShakeDetector {
  private readonly windowMs: number;
  private readonly minSegmentPx: number;
  private readonly minReversals: number;
  private readonly minTotalDistancePx: number;
  private readonly reversalDotThreshold: number;
  private readonly cooldownMs: number;

  private anchor: MotionPoint | null = null;
  private lastTimestampMs: number | null = null;
  private cooldownUntilMs = -Infinity;
  private segments: RecordedSegment[] = [];
  private reversalTimestamps: number[] = [];

  constructor(options: MouseShakeDetectorOptions = {}) {
    this.windowMs = sanitizePositive(options.windowMs, DEFAULT_WINDOW_MS);
    this.minSegmentPx = sanitizePositive(options.minSegmentPx, DEFAULT_MIN_SEGMENT_PX);
    this.minReversals = Math.max(
      2,
      Math.floor(sanitizePositive(options.minReversals, DEFAULT_MIN_REVERSALS)),
    );
    this.minTotalDistancePx = sanitizePositive(
      options.minTotalDistancePx,
      DEFAULT_MIN_TOTAL_DISTANCE_PX,
    );
    const threshold = options.reversalDotThreshold ?? DEFAULT_REVERSAL_DOT_THRESHOLD;
    this.reversalDotThreshold =
      Number.isFinite(threshold) && threshold < 0 && threshold >= -1
        ? threshold
        : DEFAULT_REVERSAL_DOT_THRESHOLD;
    this.cooldownMs = sanitizePositive(options.cooldownMs, DEFAULT_COOLDOWN_MS);
  }

  reset(): void {
    this.anchor = null;
    this.lastTimestampMs = null;
    this.cooldownUntilMs = -Infinity;
    this.segments = [];
    this.reversalTimestamps = [];
  }

  recordSample(point: MotionPoint, timestampMs: number): MouseShakeResult {
    const safePoint: MotionPoint = {
      x: Number.isFinite(point.x) ? point.x : 0,
      y: Number.isFinite(point.y) ? point.y : 0,
    };

    if (!Number.isFinite(timestampMs)) {
      return {
        summoned: false,
        reversals: 0,
        cursor: safePoint,
        timestampMs: 0,
      };
    }

    if (this.lastTimestampMs !== null && timestampMs <= this.lastTimestampMs) {
      return {
        summoned: false,
        reversals: this.reversalTimestamps.length,
        cursor: safePoint,
        timestampMs,
      };
    }

    this.lastTimestampMs = timestampMs;
    this.pruneOldEntries(timestampMs);

    if (this.anchor === null) {
      this.anchor = safePoint;
      return {
        summoned: false,
        reversals: 0,
        cursor: safePoint,
        timestampMs,
      };
    }

    const dx = safePoint.x - this.anchor.x;
    const dy = safePoint.y - this.anchor.y;
    const distance = Math.hypot(dx, dy);

    if (distance < this.minSegmentPx) {
      return {
        summoned: false,
        reversals: this.reversalTimestamps.length,
        cursor: safePoint,
        timestampMs,
      };
    }

    const ux = dx / distance;
    const uy = dy / distance;
    const prevSegment = this.segments[this.segments.length - 1];

    if (prevSegment) {
      const dot = prevSegment.ux * ux + prevSegment.uy * uy;
      if (dot <= this.reversalDotThreshold) {
        this.reversalTimestamps.push(timestampMs);
      }
    }

    this.segments.push({ timestampMs, distance, ux, uy });
    this.anchor = safePoint;

    const totalDistance = this.segments.reduce((sum, seg) => sum + seg.distance, 0);
    const reversals = this.reversalTimestamps.length;

    if (
      timestampMs >= this.cooldownUntilMs &&
      reversals >= this.minReversals &&
      totalDistance >= this.minTotalDistancePx
    ) {
      this.cooldownUntilMs = timestampMs + this.cooldownMs;
      this.segments = [];
      this.reversalTimestamps = [];
      return {
        summoned: true,
        reversals,
        cursor: safePoint,
        timestampMs,
      };
    }

    return {
      summoned: false,
      reversals,
      cursor: safePoint,
      timestampMs,
    };
  }

  private pruneOldEntries(nowMs: number): void {
    const cutoff = nowMs - this.windowMs;
    this.segments = this.segments.filter((seg) => seg.timestampMs >= cutoff);
    this.reversalTimestamps = this.reversalTimestamps.filter((ts) => ts >= cutoff);
  }
}

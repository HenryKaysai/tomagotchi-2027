import type { PetMotionState } from "../core/motion/index.ts";

export type AxolotlExpression = "neutral" | "happy" | "curious" | "grumpy_cute";

export interface AxolotlRenderOptions {
  colorVariant?: string | undefined;
  visibilityAlpha?: number | undefined;
  timeSeconds?: number | undefined;
  expression?: AxolotlExpression | undefined;
  scale?: number | undefined;
  isDragging?: boolean | undefined;
  isEating?: boolean | undefined;
  isPerching?: boolean | undefined;
  grumpyIntensity?: number | undefined;
}

interface AxolotlPalette {
  body: string;
  bodyShade: string;
  belly: string;
  fin: string;
  gill: string;
  gillTip: string;
  outline: string;
  cheek: string;
  eye: string;
}

const DEFAULT_PALETTE: AxolotlPalette = {
  body: "#fbcfe8",
  bodyShade: "#f9a8d4",
  belly: "#fdf2f8",
  fin: "rgba(244, 114, 182, 0.52)",
  gill: "#f472b6",
  gillTip: "#fb7185",
  outline: "#9d174d",
  cheek: "rgba(244, 63, 94, 0.34)",
  eye: "#1e1b2e",
};

const PALETTES: Record<string, AxolotlPalette> = {
  pink: DEFAULT_PALETTE,
  lavender: {
    body: "#ddd6fe",
    bodyShade: "#c4b5fd",
    belly: "#f5f3ff",
    fin: "rgba(167, 139, 250, 0.52)",
    gill: "#a78bfa",
    gillTip: "#8b5cf6",
    outline: "#5b21b6",
    cheek: "rgba(236, 72, 153, 0.28)",
    eye: "#1e1b2e",
  },
  golden: {
    body: "#fde68a",
    bodyShade: "#fcd34d",
    belly: "#fefce8",
    fin: "rgba(251, 191, 36, 0.52)",
    gill: "#f59e0b",
    gillTip: "#f97316",
    outline: "#92400e",
    cheek: "rgba(249, 115, 22, 0.3)",
    eye: "#1e1b2e",
  },
  mint: {
    body: "#a7f3d0",
    bodyShade: "#6ee7b7",
    belly: "#ecfdf5",
    fin: "rgba(52, 211, 153, 0.5)",
    gill: "#34d399",
    gillTip: "#10b981",
    outline: "#065f46",
    cheek: "rgba(244, 114, 182, 0.32)",
    eye: "#1e1b2e",
  },
};

function resolvePalette(colorVariant?: string): AxolotlPalette {
  const key = colorVariant?.trim().toLowerCase() ?? "pink";
  return PALETTES[key] ?? DEFAULT_PALETTE;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function drawSinuousTail(
  ctx: CanvasRenderingContext2D,
  palette: AxolotlPalette,
  phase: number,
  speedRatio: number,
): void {
  const segments = 8;
  const startX = -8;
  const length = 42;
  const amplitude = 3.2 + speedRatio * 5.2;

  const spine: Array<{ x: number; y: number; t: number }> = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = startX - t * length;
    const wave = Math.sin(phase * 1.35 - t * 3.4) * amplitude * (0.2 + t * 0.95);
    spine.push({ x, y: wave, t });
  }

  // Translucent outer tail fin ribbon
  ctx.beginPath();
  for (let i = 0; i < spine.length; i++) {
    const pt = spine[i];
    if (!pt) continue;
    const finHalfHeight = (1 - pt.t * 0.65) * 11.5 + Math.sin(pt.t * Math.PI) * 3.5;
    if (i === 0) {
      ctx.moveTo(pt.x, pt.y - finHalfHeight * 0.55);
    } else {
      ctx.lineTo(pt.x, pt.y - finHalfHeight);
    }
  }
  for (let i = spine.length - 1; i >= 0; i--) {
    const pt = spine[i];
    if (!pt) continue;
    const finHalfHeight = (1 - pt.t * 0.65) * 10.5 + Math.sin(pt.t * Math.PI) * 3.0;
    ctx.lineTo(pt.x, pt.y + finHalfHeight);
  }
  ctx.closePath();
  ctx.fillStyle = palette.fin;
  ctx.fill();

  // Solid tapered inner tail
  ctx.beginPath();
  for (let i = 0; i < spine.length; i++) {
    const pt = spine[i];
    if (!pt) continue;
    const radius = (1 - pt.t * 0.85) * 8.2 + 1.1;
    if (i === 0) {
      ctx.moveTo(pt.x, pt.y - radius);
    } else {
      ctx.lineTo(pt.x, pt.y - radius);
    }
  }
  for (let i = spine.length - 1; i >= 0; i--) {
    const pt = spine[i];
    if (!pt) continue;
    const radius = (1 - pt.t * 0.85) * 8.2 + 1.1;
    ctx.lineTo(pt.x, pt.y + radius);
  }
  ctx.closePath();
  ctx.fillStyle = palette.bodyShade;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = palette.outline;
  ctx.stroke();
}

function drawLimb(
  ctx: CanvasRenderingContext2D,
  palette: AxolotlPalette,
  x: number,
  y: number,
  angle: number,
  fill: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  ctx.beginPath();
  ctx.ellipse(0, 5.5, 4.4, 7.2, 0.15, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = palette.outline;
  ctx.stroke();

  // Tiny rounded toes
  ctx.fillStyle = fill;
  for (const offsetX of [-2.3, 0, 2.3]) {
    ctx.beginPath();
    ctx.arc(offsetX, 11.4, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawGillCluster(
  ctx: CanvasRenderingContext2D,
  palette: AxolotlPalette,
  originX: number,
  originY: number,
  phase: number,
  speedRatio: number,
  flipSign: number,
  alphaScale: number,
): void {
  const stalks: ReadonlyArray<{ angle: number; length: number }> = [
    { angle: -0.68, length: 15.5 },
    { angle: -0.15, length: 18 },
    { angle: 0.42, length: 14.5 },
  ];

  ctx.save();
  ctx.globalAlpha *= alphaScale;

  for (let i = 0; i < stalks.length; i++) {
    const stalk = stalks[i];
    if (!stalk) continue;
    const sway = Math.sin(phase * 1.25 + i * 0.85) * (0.14 + speedRatio * 0.12);
    const angle = stalk.angle + sway;

    ctx.save();
    ctx.translate(originX, originY + (i - 1) * 3.8);
    ctx.rotate(flipSign * angle);

    // Feathery gill fringes along the stalk
    ctx.fillStyle = palette.gillTip;
    for (let f = 1; f <= 3; f++) {
      const fx = -f * (stalk.length * 0.27);
      ctx.beginPath();
      ctx.ellipse(fx, -2.5, 2.4, 4.1, -0.25, 0, Math.PI * 2);
      ctx.ellipse(fx + 0.5, 2.5, 2.2, 3.6, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }

    // Main gill branch
    ctx.beginPath();
    ctx.roundRect(-stalk.length, -2.4, stalk.length + 2, 4.8, 2.4);
    ctx.fillStyle = palette.gill;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = palette.outline;
    ctx.stroke();

    ctx.restore();
  }

  ctx.restore();
}

function drawBodyAndHead(ctx: CanvasRenderingContext2D, palette: AxolotlPalette): void {
  // Torso capsule
  ctx.beginPath();
  ctx.ellipse(2, 1, 21.5, 14.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = palette.body;
  ctx.fill();
  ctx.lineWidth = 1.65;
  ctx.strokeStyle = palette.outline;
  ctx.stroke();

  // Soft belly highlight
  ctx.beginPath();
  ctx.ellipse(3, 6.2, 15, 6.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = palette.belly;
  ctx.fill();

  // Cute round axolotl head
  ctx.beginPath();
  ctx.ellipse(22.5, -1, 17.5, 15.2, 0.04, 0, Math.PI * 2);
  ctx.fillStyle = palette.body;
  ctx.fill();
  ctx.lineWidth = 1.65;
  ctx.strokeStyle = palette.outline;
  ctx.stroke();

  // Smooth blend patch over neck seam
  ctx.beginPath();
  ctx.ellipse(12, 0.5, 9, 11.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = palette.body;
  ctx.fill();
}

function drawFace(
  ctx: CanvasRenderingContext2D,
  palette: AxolotlPalette,
  state: PetMotionState,
  expression: AxolotlExpression,
  timeSeconds: number,
  grumpyIntensity: number,
  isEating: boolean,
  isPerching: boolean,
): void {
  const blinkCycle = timeSeconds % 4.2;
  const isBlinking = blinkCycle > 4.04;
  const isCurious = expression === "curious" || state.state === "edge_peek" || isPerching;
  const puffAmount = expression === "grumpy_cute" ? clamp(grumpyIntensity, 0, 1) : 0;

  if (puffAmount > 0.02) {
    const puffPulse = 1 + Math.sin(timeSeconds * 9.5) * 0.06 * puffAmount;
    const rightCheekR = (4.2 + puffAmount * 3.1) * puffPulse;
    const leftCheekR = (3.6 + puffAmount * 2.8) * puffPulse;

    // Puffed cheeks protruding slightly outward
    ctx.fillStyle = palette.body;
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 1.4;

    ctx.beginPath();
    ctx.arc(32.5, 4.4, rightCheekR, -Math.PI * 0.45, Math.PI * 0.58);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(14.5, 4.6, leftCheekR, Math.PI * 0.42, Math.PI * 1.45);
    ctx.fill();
    ctx.stroke();
  }

  // Rosy cheeks (larger and warmer when puffed in grumpy_cute)
  ctx.fillStyle = palette.cheek;
  ctx.beginPath();
  ctx.ellipse(30.2, 4.2, 4.2 + puffAmount * 2.4, 2.5 + puffAmount * 1.9, 0, 0, Math.PI * 2);
  ctx.ellipse(16.0, 4.5, 3.6 + puffAmount * 2.1, 2.2 + puffAmount * 1.7, 0, 0, Math.PI * 2);
  ctx.fill();

  const eyePositions: ReadonlyArray<{ x: number; y: number; r: number }> = [
    { x: 18.8, y: -3.2, r: isCurious ? 3.1 : 2.75 },
    { x: 31.2, y: -3.2, r: isCurious ? 3.3 : 2.95 },
  ];

  const lookOffsetY = isPerching ? 1.05 : clamp(state.vy / 120, -0.7, 0.7);
  const lookOffsetX = 0.55;

  for (const eye of eyePositions) {
    if (isBlinking || expression === "happy" || isEating) {
      ctx.beginPath();
      ctx.arc(eye.x, eye.y + 0.8, eye.r, Math.PI * 1.1, Math.PI * 1.9);
      ctx.lineWidth = 1.8;
      ctx.lineCap = "round";
      ctx.strokeStyle = palette.outline;
      ctx.stroke();
      continue;
    }

    ctx.beginPath();
    ctx.arc(eye.x, eye.y, eye.r, 0, Math.PI * 2);
    ctx.fillStyle = palette.eye;
    ctx.fill();

    // Specular catchlight
    ctx.beginPath();
    ctx.arc(eye.x + lookOffsetX - 0.7, eye.y + lookOffsetY - 0.9, 1.05, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(eye.x + lookOffsetX + 0.8, eye.y + lookOffsetY + 0.9, 0.5, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
    ctx.fill();
  }

  if (expression === "grumpy_cute") {
    // Cute furrowed brows
    ctx.beginPath();
    ctx.moveTo(15.8, -7.8);
    ctx.lineTo(21.4, -6.0);
    ctx.moveTo(34.2, -7.8);
    ctx.lineTo(28.6, -6.0);
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.strokeStyle = palette.outline;
    ctx.stroke();

    // Small pout
    ctx.beginPath();
    ctx.arc(25.2, 4.8, 2.6, Math.PI * 1.15, Math.PI * 1.85);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
    return;
  }

  if (isEating) {
    // Happy rhythmic munching mouth while eating a treat
    const chewPhase = (Math.sin(timeSeconds * 16) + 1) * 0.5;
    const mouthHeight = 1.2 + chewPhase * 2.1;
    ctx.beginPath();
    ctx.ellipse(25.6, 3.6, 2.7, mouthHeight, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#fb7185";
    ctx.fill();
    ctx.lineWidth = 1.35;
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
    return;
  }

  // Gentle ":3" / happy smile
  ctx.beginPath();
  ctx.arc(23.5, 2.8, 2.2, 0.15, Math.PI - 0.15);
  ctx.arc(27.7, 2.8, 2.2, 0.15, Math.PI - 0.15);
  ctx.lineWidth = 1.45;
  ctx.lineCap = "round";
  ctx.strokeStyle = palette.outline;
  ctx.stroke();
}

export function renderAxolotl(
  ctx: CanvasRenderingContext2D,
  state: PetMotionState,
  options: AxolotlRenderOptions = {},
): void {
  const alpha = clamp(options.visibilityAlpha ?? 1, 0, 1);
  if (alpha <= 0) {
    return;
  }

  const palette = resolvePalette(options.colorVariant);
  const timeSeconds = options.timeSeconds ?? state.phase * 0.25;
  const scale = options.scale ?? 1;
  const expression = options.expression ?? "neutral";
  const isDragging = options.isDragging ?? false;
  const isEating = options.isEating ?? false;
  const isPerching = (options.isPerching ?? false) && !isDragging;
  const grumpyIntensity = options.grumpyIntensity ?? (expression === "grumpy_cute" ? 1 : 0);
  const speedRatio = isDragging
    ? 0.55
    : isPerching
      ? Math.max(0.36, clamp(state.speed / 110, 0, 1))
      : clamp(state.speed / 110, 0, 1);

  const bobAmplitude = isDragging
    ? 1.4
    : isPerching
      ? 1.05
      : state.state === "floating"
        ? 2.6
        : 1.3;
  const eatingHop = isEating ? -Math.abs(Math.sin(timeSeconds * 9.5)) * 2.8 : 0;
  const bobOffset =
    (isDragging
      ? Math.sin(timeSeconds * 7.5) * bobAmplitude
      : Math.sin(state.phase * 0.9) * bobAmplitude) + eatingHop;

  const facingSign = state.facing >= 0 ? 1 : -1;
  const facingScaleX = facingSign * Math.max(0.22, Math.abs(state.facing));
  const dragSway = isDragging ? Math.sin(timeSeconds * 8.2) * 0.14 : 0;
  const motionPhase = isDragging ? timeSeconds * 7.2 : state.phase;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(state.x, state.y + bobOffset);
  ctx.scale(facingScaleX * scale, scale);
  ctx.rotate(state.tilt + dragSway);

  // Subtle ambient shadow for contrast over light/dark wallpapers
  ctx.beginPath();
  ctx.ellipse(
    -2,
    isDragging ? 25 : 18,
    isDragging ? 22 : 30,
    isDragging ? 5 : 7,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = isDragging ? "rgba(15, 23, 42, 0.09)" : "rgba(15, 23, 42, 0.14)";
  ctx.fill();

  const paddleSwing = isDragging
    ? Math.sin(timeSeconds * 11) * 0.34
    : isPerching
      ? Math.sin(motionPhase * 1.1) * 0.08
      : Math.sin(motionPhase * 1.45) * (0.1 + speedRatio * 0.26);
  const limbHangOffset = isDragging ? 0.28 : isPerching ? 0.14 : 0;

  // Far-side limbs and gills (behind body)
  drawLimb(ctx, palette, -6, 10, -paddleSwing * 0.8 + 0.15 + limbHangOffset, palette.bodyShade);
  drawLimb(ctx, palette, 13, 10, paddleSwing * 0.8 - 0.1 - limbHangOffset, palette.bodyShade);
  drawGillCluster(ctx, palette, 15, -4, motionPhase + 0.4, speedRatio, 1, 0.82);

  // Animated sinuous tail
  drawSinuousTail(ctx, palette, motionPhase, speedRatio);

  // Torso and head
  drawBodyAndHead(ctx, palette);

  // Near-side limbs and gills (in front)
  drawLimb(ctx, palette, -9, 10.5, paddleSwing + 0.2 + limbHangOffset, palette.body);
  drawLimb(ctx, palette, 10.5, 11, -paddleSwing - 0.08 - limbHangOffset, palette.body);
  drawGillCluster(ctx, palette, 12.5, -3.5, motionPhase, speedRatio, 1, 1);

  // Expressive face
  drawFace(ctx, palette, state, expression, timeSeconds, grumpyIntensity, isEating, isPerching);

  ctx.restore();
}

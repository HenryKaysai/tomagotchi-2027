import type { PetMotionState } from "../core/motion/index.ts";
import { getSpeciesPalette, type SpeciesColorPalette } from "../core/species/index.ts";
import type { PetRenderExpression, PetRenderOptions } from "./types.ts";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function drawFluidTail(
  ctx: CanvasRenderingContext2D,
  palette: SpeciesColorPalette,
  phase: number,
  speedRatio: number,
  glideIntensity: number,
): void {
  const segments = 10;
  const startX = -14;
  const length = 46 + glideIntensity * 5;
  const amplitude = 3.2 + speedRatio * 4.8 + glideIntensity * 1.4;

  const spine: Array<{ x: number; y: number; t: number }> = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = startX - t * length;
    const wave = Math.sin(phase * 1.45 - t * 3.8) * amplitude * (0.18 + t * 0.95);
    spine.push({ x, y: wave, t });
  }

  ctx.beginPath();
  for (let i = 0; i < spine.length; i++) {
    const pt = spine[i];
    if (!pt) continue;
    const radius = (1 - pt.t * 0.88) * 5.2 + 0.9;
    if (i === 0) {
      ctx.moveTo(pt.x, pt.y - radius);
    } else {
      ctx.lineTo(pt.x, pt.y - radius);
    }
  }
  for (let i = spine.length - 1; i >= 0; i--) {
    const pt = spine[i];
    if (!pt) continue;
    const radius = (1 - pt.t * 0.88) * 5.2 + 0.9;
    ctx.lineTo(pt.x, pt.y + radius);
  }
  ctx.closePath();
  ctx.fillStyle = palette.bodyShade;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = palette.outline;
  ctx.stroke();

  const tip = spine[spine.length - 1];
  if (tip) {
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = palette.accentTip;
    ctx.fill();
  }
}

function drawWingSilhouettes(
  ctx: CanvasRenderingContext2D,
  palette: SpeciesColorPalette,
  phase: number,
  speedRatio: number,
  glideIntensity: number,
  isDragging: boolean,
  isPerching: boolean,
): void {
  const waveSpeed = glideIntensity > 0.05 ? 1.15 : 1.55 + speedRatio * 0.65;
  const flapAmp = isDragging
    ? 6.5
    : isPerching
      ? 3.2
      : 5.5 + speedRatio * 4.5 + glideIntensity * 5.5;
  const wingReach = 29 + glideIntensity * 4.5;

  const upperTipFlap = Math.sin(phase * waveSpeed) * flapAmp;
  const lowerTipFlap = Math.sin(phase * waveSpeed - 0.55) * flapAmp;
  const midWave = Math.cos(phase * waveSpeed - 0.35) * (flapAmp * 0.45);

  if (glideIntensity > 0.08) {
    ctx.save();
    ctx.globalAlpha *= clamp(glideIntensity, 0, 1) * 0.55;
    ctx.strokeStyle = palette.glow;
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";

    ctx.beginPath();
    ctx.moveTo(-6, -wingReach + upperTipFlap * 0.6);
    ctx.quadraticCurveTo(-24, -wingReach - 2, -40, -wingReach + 3);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-6, wingReach + lowerTipFlap * 0.6);
    ctx.quadraticCurveTo(-24, wingReach + 2, -40, wingReach - 3);
    ctx.stroke();
    ctx.restore();
  }

  // Translucent outer pectoral fin rim
  ctx.beginPath();
  ctx.moveTo(31, 0);
  ctx.bezierCurveTo(22, -16, 4, -wingReach - 2 + upperTipFlap, -8, -wingReach + upperTipFlap);
  ctx.bezierCurveTo(-18, -wingReach * 0.65 + midWave, -22, -12, -19, 0);
  ctx.bezierCurveTo(-22, 12, -18, wingReach * 0.65 + midWave, -8, wingReach + lowerTipFlap);
  ctx.bezierCurveTo(4, wingReach + 2 + lowerTipFlap, 22, 16, 31, 0);
  ctx.closePath();

  ctx.fillStyle = palette.fin;
  ctx.fill();

  // Main diamond manta body + wings
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.bezierCurveTo(20, -14, 3, -wingReach + 2 + upperTipFlap, -7, -wingReach + 3 + upperTipFlap);
  ctx.bezierCurveTo(-16, -wingReach * 0.55 + midWave, -19, -10, -16, 0);
  ctx.bezierCurveTo(-19, 10, -16, wingReach * 0.55 + midWave, -7, wingReach - 3 + lowerTipFlap);
  ctx.bezierCurveTo(3, wingReach - 2 + lowerTipFlap, 20, 14, 30, 0);
  ctx.closePath();

  ctx.fillStyle = palette.body;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = palette.outline;
  ctx.stroke();

  // Soft dorsal highlight & belly center
  ctx.beginPath();
  ctx.ellipse(3, 0, 17, 10.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = palette.belly;
  ctx.fill();

  // Cute cephalic lobes near snout
  ctx.fillStyle = palette.bodyShade;
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = 1.3;
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(27, sign * 6.5, 4.8, 2.5, sign * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Symmetrical dorsal spots on the wings
  ctx.fillStyle = palette.accent;
  const spots: ReadonlyArray<{ x: number; y: number; r: number }> = [
    { x: -1, y: -14 + upperTipFlap * 0.35, r: 2.3 },
    { x: -6, y: -19 + upperTipFlap * 0.5, r: 1.7 },
    { x: -1, y: 14 + lowerTipFlap * 0.35, r: 2.3 },
    { x: -6, y: 19 + lowerTipFlap * 0.5, r: 1.7 },
  ];
  for (const spot of spots) {
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, spot.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStingrayFace(
  ctx: CanvasRenderingContext2D,
  palette: SpeciesColorPalette,
  state: PetMotionState,
  expression: PetRenderExpression,
  timeSeconds: number,
  grumpyIntensity: number,
  isEating: boolean,
  isPerching: boolean,
): void {
  const blinkCycle = timeSeconds % 4.4;
  const isBlinking = blinkCycle > 4.24;
  const isCurious = expression === "curious" || state.state === "edge_peek" || isPerching;
  const puffAmount = expression === "grumpy_cute" ? clamp(grumpyIntensity, 0, 1) : 0;

  // Rosy cheeks
  ctx.fillStyle = palette.cheek;
  ctx.beginPath();
  ctx.ellipse(15.5, -7.2, 2.6 + puffAmount * 1.4, 3.6 + puffAmount * 1.3, 0, 0, Math.PI * 2);
  ctx.ellipse(15.5, 7.2, 2.6 + puffAmount * 1.4, 3.6 + puffAmount * 1.3, 0, 0, Math.PI * 2);
  ctx.fill();

  const eyePositions: ReadonlyArray<{ x: number; y: number; r: number }> = [
    { x: 18.2, y: -5.4, r: isCurious ? 2.9 : 2.55 },
    { x: 18.2, y: 5.4, r: isCurious ? 2.9 : 2.55 },
  ];

  const lookOffsetX = 0.5;
  const lookOffsetY = isPerching ? 0.85 : clamp(state.vy / 140, -0.6, 0.6);

  for (const eye of eyePositions) {
    if (isBlinking || expression === "happy" || isEating) {
      ctx.beginPath();
      ctx.arc(eye.x, eye.y + 0.5, eye.r, Math.PI * 1.15, Math.PI * 1.85);
      ctx.lineWidth = 1.7;
      ctx.lineCap = "round";
      ctx.strokeStyle = palette.outline;
      ctx.stroke();
      continue;
    }

    ctx.beginPath();
    ctx.arc(eye.x, eye.y, eye.r, 0, Math.PI * 2);
    ctx.fillStyle = palette.eye;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(eye.x + lookOffsetX - 0.6, eye.y + lookOffsetY - 0.8, 0.95, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
  }

  if (expression === "grumpy_cute") {
    ctx.beginPath();
    ctx.moveTo(16.2, -9.2);
    ctx.lineTo(20.2, -6.9);
    ctx.moveTo(16.2, 9.2);
    ctx.lineTo(20.2, 6.9);
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = palette.outline;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(22.2, 0, 2.2, -0.8, 0.8);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
    return;
  }

  if (isEating) {
    const chewPhase = (Math.sin(timeSeconds * 16) + 1) * 0.5;
    ctx.beginPath();
    ctx.ellipse(22.8, 0, 1.8 + chewPhase * 1.4, 2.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#fb7185";
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
    return;
  }

  // Gentle happy smile
  ctx.beginPath();
  ctx.arc(21.4, 0, 2.8, -Math.PI * 0.35, Math.PI * 0.35);
  ctx.lineWidth = 1.45;
  ctx.lineCap = "round";
  ctx.strokeStyle = palette.outline;
  ctx.stroke();
}

export function renderStingray(
  ctx: CanvasRenderingContext2D,
  state: PetMotionState,
  options: PetRenderOptions = {},
): void {
  const alpha = clamp(options.visibilityAlpha ?? 1, 0, 1);
  if (alpha <= 0) {
    return;
  }

  const palette = getSpeciesPalette("stingray", options.colorVariant);
  const timeSeconds = options.timeSeconds ?? state.phase * 0.25;
  const scale = options.scale ?? 1;
  const expression = options.expression ?? "neutral";
  const isDragging = options.isDragging ?? false;
  const isEating = options.isEating ?? false;
  const isPerching = (options.isPerching ?? false) && !isDragging;
  const grumpyIntensity = options.grumpyIntensity ?? (expression === "grumpy_cute" ? 1 : 0);
  const glideIntensity = clamp(options.glideIntensity ?? 0, 0, 1);
  const spinAngleRad = options.spinAngleRad ?? 0;

  const speedRatio = isDragging ? 0.5 : isPerching ? 0.28 : clamp(state.speed / 115, 0, 1);

  const bobAmplitude = isDragging
    ? 1.5
    : isPerching
      ? 1.0
      : state.state === "floating"
        ? 2.8
        : 1.8 + glideIntensity * 1.4;
  const eatingHop = isEating ? -Math.abs(Math.sin(timeSeconds * 9.5)) * 2.5 : 0;
  const bobOffset =
    (isDragging
      ? Math.sin(timeSeconds * 7.2) * bobAmplitude
      : Math.sin(state.phase * 0.95) * bobAmplitude) + eatingHop;

  const facingSign = state.facing >= 0 ? 1 : -1;
  const facingScaleX = facingSign * Math.max(0.24, Math.abs(state.facing));
  const dragSway = isDragging ? Math.sin(timeSeconds * 8.2) * 0.14 : 0;
  const motionPhase = isDragging ? timeSeconds * 7.0 : state.phase;

  // Pirouette / rapid-spin roll transform
  const isSpinning = Math.abs(spinAngleRad) > 0.001;
  const rollScaleY = isSpinning ? clamp(Math.abs(Math.cos(spinAngleRad)), 0.32, 1) : 1;
  const spinOrbitY = isSpinning ? -Math.sin(Math.min(Math.PI, spinAngleRad * 0.5)) * 6 : 0;
  const spinTilt = isSpinning ? Math.sin(spinAngleRad) * 0.42 : 0;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(state.x, state.y + bobOffset + spinOrbitY);
  ctx.scale(facingScaleX * scale, scale * rollScaleY);
  ctx.rotate(state.tilt + dragSway + spinTilt);

  // Ambient shadow
  ctx.beginPath();
  ctx.ellipse(-2, isDragging ? 24 : 18, 28, isDragging ? 5 : 6.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = isDragging ? "rgba(15, 23, 42, 0.09)" : "rgba(15, 23, 42, 0.14)";
  ctx.fill();

  // Twirl ribbon trail during pirouette / rapid spin
  if (isSpinning) {
    ctx.save();
    ctx.strokeStyle = palette.glow;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 34, 18, 0, 0, Math.PI * 1.45);
    ctx.stroke();
    ctx.restore();
  }

  drawFluidTail(ctx, palette, motionPhase, speedRatio, glideIntensity);
  drawWingSilhouettes(
    ctx,
    palette,
    motionPhase,
    speedRatio,
    glideIntensity,
    isDragging,
    isPerching,
  );
  drawStingrayFace(
    ctx,
    palette,
    state,
    expression,
    timeSeconds,
    grumpyIntensity,
    isEating,
    isPerching,
  );

  ctx.restore();
}

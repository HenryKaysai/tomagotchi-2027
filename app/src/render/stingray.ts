import type { PetMotionState } from "../core/motion/index.ts";
import { getSpeciesPalette, type SpeciesColorPalette } from "../core/species/index.ts";
import { renderPet3DToCanvas2D } from "./three/threePetEngine.ts";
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
  const segments = 14;
  const startX = -15;
  const length = 54 + glideIntensity * 6;
  const amplitude = 3.0 + speedRatio * 4.8 + glideIntensity * 1.5;

  const spine: Array<{ x: number; y: number; t: number }> = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = startX - t * length;
    const wave = Math.sin(phase * 1.45 - t * 4.2) * amplitude * (0.14 + t * 0.98);
    spine.push({ x, y: wave, t });
  }

  const tailGrad = ctx.createLinearGradient(startX, 0, startX - length, 0);
  tailGrad.addColorStop(0, palette.bodyShade);
  tailGrad.addColorStop(0.7, palette.accent);
  tailGrad.addColorStop(1, palette.accentTip);

  ctx.beginPath();
  for (let i = 0; i < spine.length; i++) {
    const pt = spine[i];
    if (!pt) continue;
    const radius = (1 - pt.t) ** 1.35 * 4.8 + 0.65;
    if (i === 0) {
      ctx.moveTo(pt.x, pt.y - radius);
    } else {
      ctx.lineTo(pt.x, pt.y - radius);
    }
  }
  for (let i = spine.length - 1; i >= 0; i--) {
    const pt = spine[i];
    if (!pt) continue;
    const radius = (1 - pt.t) ** 1.35 * 4.8 + 0.65;
    ctx.lineTo(pt.x, pt.y + radius);
  }
  ctx.closePath();

  ctx.fillStyle = tailGrad;
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.lineJoin = "round";
  ctx.strokeStyle = palette.outline;
  ctx.stroke();

  const tip = spine[spine.length - 1];
  if (tip) {
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 1.8, 0, Math.PI * 2);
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
      : 5.5 + speedRatio * 4.6 + glideIntensity * 5.8;
  const wingReach = 34 + glideIntensity * 5.0;

  const upperTipFlap = Math.sin(phase * waveSpeed) * flapAmp;
  const lowerTipFlap = Math.sin(phase * waveSpeed - 0.45) * flapAmp;
  const upperMidWave = Math.cos(phase * waveSpeed - 0.35) * (flapAmp * 0.5);
  const lowerMidWave = Math.cos(phase * waveSpeed - 0.75) * (flapAmp * 0.5);

  if (glideIntensity > 0.08) {
    ctx.save();
    ctx.globalAlpha *= clamp(glideIntensity, 0, 1) * 0.58;
    ctx.strokeStyle = palette.glow;
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";

    ctx.beginPath();
    ctx.moveTo(-8, -wingReach + upperTipFlap * 0.65);
    ctx.quadraticCurveTo(-26, -wingReach - 3, -44, -wingReach + 4);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-8, wingReach + lowerTipFlap * 0.65);
    ctx.quadraticCurveTo(-26, wingReach + 3, -44, wingReach - 4);
    ctx.stroke();
    ctx.restore();
  }

  // Translucent outer pectoral fin membrane
  ctx.beginPath();
  ctx.moveTo(32, 0);
  ctx.bezierCurveTo(23, -15, 7, -wingReach - 4 + upperTipFlap, -10, -wingReach + upperTipFlap);
  ctx.bezierCurveTo(-19, -wingReach * 0.7 + upperMidWave, -15, -14, -22, -4);
  ctx.quadraticCurveTo(-24, 0, -22, 4);
  ctx.bezierCurveTo(-15, 14, -19, wingReach * 0.7 + lowerMidWave, -10, wingReach + lowerTipFlap);
  ctx.bezierCurveTo(7, wingReach + 4 + lowerTipFlap, 23, 15, 32, 0);
  ctx.closePath();

  ctx.fillStyle = palette.fin;
  ctx.fill();

  // Volumetric diamond manta wing + mantle gradient
  const bodyGrad = ctx.createRadialGradient(8, 0, 3, 2, 0, wingReach + 8);
  bodyGrad.addColorStop(0, palette.belly);
  bodyGrad.addColorStop(0.38, palette.body);
  bodyGrad.addColorStop(1, palette.bodyShade);

  ctx.beginPath();
  ctx.moveTo(31, 0);
  ctx.bezierCurveTo(21, -13, 6, -wingReach + 1 + upperTipFlap, -9, -wingReach + 3 + upperTipFlap);
  ctx.bezierCurveTo(-17, -wingReach * 0.62 + upperMidWave, -14, -12, -19, -3.5);
  ctx.quadraticCurveTo(-21, 0, -19, 3.5);
  ctx.bezierCurveTo(
    -14,
    12,
    -17,
    wingReach * 0.62 + lowerMidWave,
    -9,
    wingReach - 3 + lowerTipFlap,
  );
  ctx.bezierCurveTo(6, wingReach - 1 + lowerTipFlap, 21, 13, 31, 0);
  ctx.closePath();

  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.lineWidth = 1.65;
  ctx.lineJoin = "round";
  ctx.strokeStyle = palette.outline;
  ctx.stroke();

  // Soft dorsal central mantle highlight + spine ridge
  ctx.beginPath();
  ctx.ellipse(3, 0, 17, 9.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = palette.belly;
  ctx.fill();

  ctx.save();
  ctx.globalAlpha *= 0.35;
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-16, 0);
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  ctx.strokeStyle = palette.bodyShade;
  ctx.stroke();
  ctx.restore();

  // Curved manta cephalic lobes framing the snout
  ctx.fillStyle = palette.bodyShade;
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = 1.3;
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(25.5, sign * 5.2);
    ctx.quadraticCurveTo(33.5, sign * 9.8, 35.2, sign * 4.5);
    ctx.quadraticCurveTo(31.2, sign * 3.0, 25.5, sign * 5.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Symmetrical organic oceanic spots across the wings
  ctx.save();
  ctx.globalAlpha *= 0.65;
  ctx.fillStyle = palette.accent;
  const spots: ReadonlyArray<{ x: number; y: number; rx: number; ry: number; rot: number }> = [
    { x: 1, y: -15 + upperTipFlap * 0.34, rx: 3.1, ry: 2.1, rot: -0.3 },
    { x: -5, y: -21 + upperTipFlap * 0.52, rx: 2.2, ry: 1.5, rot: -0.45 },
    { x: 7, y: -11 + upperTipFlap * 0.2, rx: 1.7, ry: 1.3, rot: -0.2 },
    { x: 1, y: 15 + lowerTipFlap * 0.34, rx: 3.1, ry: 2.1, rot: 0.3 },
    { x: -5, y: 21 + lowerTipFlap * 0.52, rx: 2.2, ry: 1.5, rot: 0.45 },
    { x: 7, y: 11 + lowerTipFlap * 0.2, rx: 1.7, ry: 1.3, rot: 0.2 },
  ];
  for (const spot of spots) {
    ctx.beginPath();
    ctx.ellipse(spot.x, spot.y, spot.rx, spot.ry, spot.rot, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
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

  // Soft cheek blush
  for (const sign of [-1, 1]) {
    const cy = sign * 7.6;
    const blush = ctx.createRadialGradient(16.2, cy, 0.5, 16.2, cy, 4.2 + puffAmount * 1.5);
    blush.addColorStop(0, palette.cheek);
    blush.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.ellipse(16.2, cy, 2.8 + puffAmount * 1.4, 3.8 + puffAmount * 1.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const eyePositions: ReadonlyArray<{ x: number; y: number; r: number }> = [
    { x: 18.8, y: -5.8, r: isCurious ? 3.0 : 2.65 },
    { x: 18.8, y: 5.8, r: isCurious ? 3.0 : 2.65 },
  ];

  const lookOffsetX = 0.45;
  const lookOffsetY = isPerching ? 0.85 : clamp(state.vy / 140, -0.6, 0.6);

  for (const eye of eyePositions) {
    if (isBlinking || expression === "happy" || isEating) {
      ctx.beginPath();
      ctx.arc(eye.x, eye.y + 0.5, eye.r, Math.PI * 1.15, Math.PI * 1.85);
      ctx.lineWidth = 1.75;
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
    ctx.arc(eye.x + lookOffsetX - 0.65, eye.y + lookOffsetY - 0.8, 1.0, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(eye.x + lookOffsetX + 0.6, eye.y + lookOffsetY + 0.7, 0.48, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
    ctx.fill();
  }

  if (expression === "grumpy_cute") {
    ctx.beginPath();
    ctx.moveTo(16.6, -9.6);
    ctx.lineTo(20.6, -7.2);
    ctx.moveTo(16.6, 9.6);
    ctx.lineTo(20.6, 7.2);
    ctx.lineWidth = 1.55;
    ctx.lineCap = "round";
    ctx.strokeStyle = palette.outline;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(23.0, 0, 2.2, -0.8, 0.8);
    ctx.lineWidth = 1.45;
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
    return;
  }

  if (isEating) {
    const chewPhase = (Math.sin(timeSeconds * 16) + 1) * 0.5;
    ctx.beginPath();
    ctx.ellipse(23.5, 0, 1.8 + chewPhase * 1.4, 2.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#fb7185";
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
    return;
  }

  // Gentle happy smile
  ctx.beginPath();
  ctx.arc(22.2, 0, 2.9, -Math.PI * 0.36, Math.PI * 0.36);
  ctx.lineWidth = 1.5;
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

  if (
    renderPet3DToCanvas2D(
      ctx,
      "stingray",
      {
        state,
        timeSeconds,
        expression,
        isDragging,
        isEating,
        isPerching,
        grumpyIntensity,
        yawnIntensity: clamp(options.yawnIntensity ?? 0, 0, 1),
        edgeClingIntensity: clamp(options.edgeClingIntensity ?? 0, 0, 1),
        glideIntensity,
        spinAngleRad,
        bioluminescenceIntensity: clamp(options.bioluminescenceIntensity ?? 0, 0, 1),
        shockIntensity: clamp(options.shockIntensity ?? 0, 0, 1),
        palette,
      },
      {
        x: state.x,
        y: state.y,
        drawSize: 168 * scale,
        alpha,
      },
    )
  ) {
    return;
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(state.x, state.y + bobOffset + spinOrbitY);
  ctx.scale(facingScaleX * scale * 1.06, scale * 1.06 * rollScaleY);
  ctx.rotate(state.tilt + dragSway + spinTilt);

  // Ambient shadow
  ctx.beginPath();
  ctx.ellipse(-2, isDragging ? 25 : 19, 30, isDragging ? 5 : 6.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = isDragging ? "rgba(15, 23, 42, 0.1)" : "rgba(15, 23, 42, 0.15)";
  ctx.fill();

  // Twirl ribbon trail during pirouette / rapid spin
  if (isSpinning) {
    ctx.save();
    ctx.strokeStyle = palette.glow;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 36, 19, 0, 0, Math.PI * 1.45);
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

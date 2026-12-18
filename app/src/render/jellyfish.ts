import type { PetMotionState } from "../core/motion/index.ts";
import {
  getSpeciesPalette,
  type SpeciesColorPalette,
  type TentacleStrand,
} from "../core/species/index.ts";
import type { PetRenderExpression, PetRenderOptions } from "./types.ts";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function drawBioluminescentAura(
  ctx: CanvasRenderingContext2D,
  palette: SpeciesColorPalette,
  centerX: number,
  centerY: number,
  bellRadius: number,
  pulseFactor: number,
  bioluminescenceIntensity: number,
  shockIntensity: number,
): void {
  const baseGlow = 0.24 + (pulseFactor + 1) * 0.08;
  const totalGlow = clamp(baseGlow + bioluminescenceIntensity * 0.65 + shockIntensity * 0.55, 0, 1);
  const auraRadius = bellRadius * (1.55 + bioluminescenceIntensity * 0.55 + shockIntensity * 0.35);

  const grad = ctx.createRadialGradient(
    centerX,
    centerY - 2,
    bellRadius * 0.25,
    centerX,
    centerY,
    auraRadius,
  );
  grad.addColorStop(0, shockIntensity > 0.15 ? "rgba(254, 240, 138, 0.72)" : palette.glow);
  grad.addColorStop(0.55, palette.glow);
  grad.addColorStop(1, "rgba(255, 255, 255, 0)");

  ctx.save();
  ctx.globalAlpha *= totalGlow;
  ctx.beginPath();
  ctx.arc(centerX, centerY, auraRadius, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
}

function drawFallbackTentacles(
  ctx: CanvasRenderingContext2D,
  palette: SpeciesColorPalette,
  phase: number,
  shockIntensity: number,
  bioluminescenceIntensity: number,
): void {
  const offsets = [-14, -7, 0, 7, 14];
  for (let s = 0; s < offsets.length; s++) {
    const startX = offsets[s] ?? 0;
    const startY = 6;
    const length = 27 - Math.abs(startX) * 0.45;
    const segments = 5;

    ctx.beginPath();
    ctx.moveTo(startX, startY);

    let tipX = startX;
    let tipY = startY + length;

    for (let i = 1; i <= segments; i++) {
      const t = i / segments;
      const sway = Math.sin(phase * 1.8 - t * 2.8 + s * 1.1) * (4.2 + shockIntensity * 5.2) * t;
      const px = startX + sway;
      const py = startY + t * length;
      if (i === segments) {
        tipX = px;
        tipY = py;
      }
      ctx.lineTo(px, py);
    }

    ctx.lineCap = "round";
    ctx.lineWidth = s % 2 === 0 ? 2.4 : 1.75;
    ctx.strokeStyle = palette.accent;
    ctx.stroke();

    if (s % 2 === 0 || bioluminescenceIntensity > 0.15) {
      ctx.beginPath();
      ctx.arc(tipX, tipY, 2.0 + bioluminescenceIntensity * 1.1, 0, Math.PI * 2);
      ctx.fillStyle = palette.accentTip;
      ctx.fill();
    }
  }
}

function drawChainTentacles(
  ctx: CanvasRenderingContext2D,
  palette: SpeciesColorPalette,
  strands: readonly TentacleStrand[],
  anchorOriginX: number,
  anchorOriginY: number,
  scale: number,
  bioluminescenceIntensity: number,
): void {
  ctx.save();
  for (const strand of strands) {
    if (strand.nodes.length < 2) {
      continue;
    }

    ctx.beginPath();
    for (let i = 0; i < strand.nodes.length; i++) {
      const node = strand.nodes[i];
      if (!node) continue;
      const localX = (node.x - anchorOriginX) / Math.max(0.1, scale);
      const localY = (node.y - anchorOriginY) / Math.max(0.1, scale);

      if (i === 0) {
        ctx.moveTo(localX, localY);
      } else {
        const prev = strand.nodes[i - 1];
        if (prev) {
          const prevX = (prev.x - anchorOriginX) / Math.max(0.1, scale);
          const prevY = (prev.y - anchorOriginY) / Math.max(0.1, scale);
          const midX = (prevX + localX) * 0.5;
          const midY = (prevY + localY) * 0.5;
          ctx.quadraticCurveTo(prevX, prevY, midX, midY);
        }
      }
    }

    const last = strand.nodes[strand.nodes.length - 1];
    if (last) {
      const lastX = (last.x - anchorOriginX) / Math.max(0.1, scale);
      const lastY = (last.y - anchorOriginY) / Math.max(0.1, scale);
      ctx.lineTo(lastX, lastY);

      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = strand.thickness;
      ctx.strokeStyle = palette.accent;
      ctx.stroke();

      if (strand.hasTipGlow || bioluminescenceIntensity > 0.15) {
        ctx.beginPath();
        ctx.arc(lastX, lastY, 2.0 + bioluminescenceIntensity * 1.2, 0, Math.PI * 2);
        ctx.fillStyle = palette.accentTip;
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawOralArms(
  ctx: CanvasRenderingContext2D,
  palette: SpeciesColorPalette,
  phase: number,
): void {
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sign * 5, 6);
    const sway1 = Math.sin(phase * 1.5 + sign) * 3.2;
    const sway2 = Math.cos(phase * 1.5 + sign) * 3.8;
    ctx.bezierCurveTo(sign * 6 + sway1, 15, sign * 4 + sway2, 22, sign * 6 + sway1, 29);
    ctx.lineWidth = 4.2;
    ctx.lineCap = "round";
    ctx.strokeStyle = palette.fin;
    ctx.stroke();
  }
}

function drawBellDome(
  ctx: CanvasRenderingContext2D,
  palette: SpeciesColorPalette,
  bellWidth: number,
  bellHeight: number,
  bioluminescenceIntensity: number,
): void {
  // Translucent dome
  ctx.beginPath();
  ctx.moveTo(-bellWidth, 6);
  ctx.bezierCurveTo(
    -bellWidth * 1.04,
    -bellHeight * 0.95,
    bellWidth * 1.04,
    -bellHeight * 0.95,
    bellWidth,
    6,
  );

  // Scalloped frilled bottom rim
  const scallops = 4;
  const stepX = (bellWidth * 2) / scallops;
  for (let i = 0; i < scallops; i++) {
    const rightX = bellWidth - i * stepX;
    const leftX = rightX - stepX;
    const midX = (rightX + leftX) * 0.5;
    ctx.quadraticCurveTo(midX, 11.2, leftX, 6);
  }
  ctx.closePath();

  ctx.fillStyle = palette.body;
  ctx.fill();
  ctx.lineWidth = 1.65;
  ctx.strokeStyle = palette.outline;
  ctx.stroke();

  // Inner glowing core
  ctx.beginPath();
  ctx.ellipse(0, -bellHeight * 0.25, bellWidth * 0.62, bellHeight * 0.38, 0, 0, Math.PI * 2);
  ctx.fillStyle = palette.belly;
  ctx.fill();

  // Bioluminescent dome spots
  ctx.save();
  ctx.globalAlpha *= 0.72 + bioluminescenceIntensity * 0.28;
  ctx.fillStyle = palette.accentTip;
  const spots: ReadonlyArray<{ x: number; y: number; r: number }> = [
    { x: -10, y: -bellHeight * 0.42, r: 2.3 },
    { x: 11, y: -bellHeight * 0.38, r: 2.1 },
    { x: 0, y: -bellHeight * 0.58, r: 2.7 },
  ];
  for (const spot of spots) {
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, spot.r + bioluminescenceIntensity * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawJellyfishFace(
  ctx: CanvasRenderingContext2D,
  palette: SpeciesColorPalette,
  state: PetMotionState,
  expression: PetRenderExpression,
  timeSeconds: number,
  grumpyIntensity: number,
  shockIntensity: number,
  isEating: boolean,
  isPerching: boolean,
): void {
  const blinkCycle = timeSeconds % 4.5;
  const isBlinking = blinkCycle > 4.34 && shockIntensity < 0.1;
  const isCurious =
    expression === "curious" || state.state === "edge_peek" || isPerching || shockIntensity > 0.1;
  const puffAmount = expression === "grumpy_cute" ? clamp(grumpyIntensity, 0, 1) : 0;

  // Rosy cheeks
  ctx.fillStyle = palette.cheek;
  ctx.beginPath();
  ctx.ellipse(-9.5, -1.2, 3.3 + puffAmount * 1.6, 2.0 + puffAmount * 1.2, 0, 0, Math.PI * 2);
  ctx.ellipse(9.5, -1.2, 3.3 + puffAmount * 1.6, 2.0 + puffAmount * 1.2, 0, 0, Math.PI * 2);
  ctx.fill();

  const eyePositions: ReadonlyArray<{ x: number; y: number; r: number }> = [
    { x: -6.8, y: -5.4, r: isCurious ? 2.85 : 2.5 },
    { x: 6.8, y: -5.4, r: isCurious ? 2.85 : 2.5 },
  ];

  const lookOffsetX = clamp(state.vx / 130, -0.65, 0.65);
  const lookOffsetY = isPerching ? 0.9 : clamp(state.vy / 140, -0.6, 0.6);

  for (const eye of eyePositions) {
    if (isBlinking || expression === "happy" || isEating) {
      ctx.beginPath();
      ctx.arc(eye.x, eye.y + 0.6, eye.r, Math.PI * 1.1, Math.PI * 1.9);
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
    ctx.arc(eye.x + lookOffsetX - 0.6, eye.y + lookOffsetY - 0.75, 0.95, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
  }

  if (expression === "grumpy_cute") {
    ctx.beginPath();
    ctx.moveTo(-10.2, -9.2);
    ctx.lineTo(-4.8, -7.6);
    ctx.moveTo(10.2, -9.2);
    ctx.lineTo(4.8, -7.6);
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = palette.outline;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -0.4, 2.2, Math.PI * 1.15, Math.PI * 1.85);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
    return;
  }

  if (isEating) {
    const chewPhase = (Math.sin(timeSeconds * 16) + 1) * 0.5;
    ctx.beginPath();
    ctx.ellipse(0, -1.6, 2.3, 1.1 + chewPhase * 1.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#fb7185";
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
    return;
  }

  ctx.beginPath();
  ctx.arc(-1.7, -2.1, 1.8, 0.15, Math.PI - 0.15);
  ctx.arc(1.7, -2.1, 1.8, 0.15, Math.PI - 0.15);
  ctx.lineWidth = 1.35;
  ctx.lineCap = "round";
  ctx.strokeStyle = palette.outline;
  ctx.stroke();
}

function drawMiniShockArcs(
  ctx: CanvasRenderingContext2D,
  timeSeconds: number,
  shockIntensity: number,
): void {
  if (shockIntensity <= 0.02) {
    return;
  }

  const flicker = 0.6 + 0.4 * Math.sin(timeSeconds * 34);
  ctx.save();
  ctx.globalAlpha *= clamp(shockIntensity * flicker, 0, 1);
  ctx.strokeStyle = "#fef08a";
  ctx.lineWidth = 1.9;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const bolts = 4;
  for (let b = 0; b < bolts; b++) {
    const angle = (b / bolts) * Math.PI * 2 + Math.floor(timeSeconds * 14) * 0.65;
    const r0 = 24;
    const r1 = 31;
    const r2 = 38;
    const jitter = Math.sin(timeSeconds * 28 + b * 2.1) * 0.22;

    const x0 = Math.cos(angle) * r0;
    const y0 = Math.sin(angle) * r0 * 0.78 - 6;
    const x1 = Math.cos(angle + jitter) * r1;
    const y1 = Math.sin(angle + jitter) * r1 * 0.78 - 6;
    const x2 = Math.cos(angle - jitter * 0.8) * r2;
    const y2 = Math.sin(angle - jitter * 0.8) * r2 * 0.78 - 6;

    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x2, y2, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = "#a5f3fc";
    ctx.fill();
  }

  ctx.restore();
}

export function renderJellyfish(
  ctx: CanvasRenderingContext2D,
  state: PetMotionState,
  options: PetRenderOptions = {},
): void {
  const alpha = clamp(options.visibilityAlpha ?? 1, 0, 1);
  if (alpha <= 0) {
    return;
  }

  const palette = getSpeciesPalette("jellyfish", options.colorVariant);
  const timeSeconds = options.timeSeconds ?? state.phase * 0.25;
  const scale = options.scale ?? 1;
  const expression = options.expression ?? "neutral";
  const isDragging = options.isDragging ?? false;
  const isEating = options.isEating ?? false;
  const isPerching = (options.isPerching ?? false) && !isDragging;
  const grumpyIntensity = options.grumpyIntensity ?? (expression === "grumpy_cute" ? 1 : 0);
  const bioluminescenceIntensity = clamp(options.bioluminescenceIntensity ?? 0, 0, 1);
  const shockIntensity = clamp(options.shockIntensity ?? 0, 0, 1);

  const motionPhase = isDragging ? timeSeconds * 6.5 : state.phase;
  const pulseWave = Math.sin(motionPhase * 1.55);
  const bellWidth = 23 + pulseWave * 2.6 + bioluminescenceIntensity * 1.8;
  const bellHeight = 29 - pulseWave * 2.4;

  const bobAmplitude = isDragging ? 1.8 : isPerching ? 1.1 : 3.2;
  const eatingHop = isEating ? -Math.abs(Math.sin(timeSeconds * 9.5)) * 2.4 : 0;
  const bobOffset = Math.sin(motionPhase * 1.1) * bobAmplitude + eatingHop;

  const dragSway = isDragging ? Math.sin(timeSeconds * 8.2) * 0.14 : 0;
  const shockShakeX = shockIntensity > 0.05 ? Math.sin(timeSeconds * 48) * shockIntensity * 2.2 : 0;
  const anchorX = state.x + shockShakeX;
  const anchorY = state.y + bobOffset;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(anchorX, anchorY);
  ctx.scale(scale, scale);
  ctx.rotate(state.tilt * 0.45 + dragSway);

  drawBioluminescentAura(
    ctx,
    palette,
    0,
    -6,
    bellWidth,
    pulseWave,
    bioluminescenceIntensity,
    shockIntensity,
  );

  drawOralArms(ctx, palette, motionPhase);

  if (options.tentacles && options.tentacles.length > 0) {
    drawChainTentacles(
      ctx,
      palette,
      options.tentacles,
      state.x,
      state.y,
      scale,
      bioluminescenceIntensity,
    );
  } else {
    drawFallbackTentacles(ctx, palette, motionPhase, shockIntensity, bioluminescenceIntensity);
  }

  drawBellDome(ctx, palette, bellWidth, bellHeight, bioluminescenceIntensity);
  drawJellyfishFace(
    ctx,
    palette,
    state,
    expression,
    timeSeconds,
    grumpyIntensity,
    shockIntensity,
    isEating,
    isPerching,
  );
  drawMiniShockArcs(ctx, timeSeconds, shockIntensity);

  ctx.restore();
}

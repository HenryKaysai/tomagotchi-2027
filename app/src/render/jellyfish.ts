import type { PetMotionState } from "../core/motion/index.ts";
import {
  getSpeciesPalette,
  type SpeciesColorPalette,
  type TentacleStrand,
} from "../core/species/index.ts";
import { renderPet3DToCanvas2D } from "./three/threePetEngine.ts";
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
  const baseGlow = 0.28 + (pulseFactor + 1) * 0.08;
  const totalGlow = clamp(baseGlow + bioluminescenceIntensity * 0.65 + shockIntensity * 0.55, 0, 1);
  const auraRadius = bellRadius * (1.68 + bioluminescenceIntensity * 0.58 + shockIntensity * 0.35);

  const grad = ctx.createRadialGradient(
    centerX,
    centerY - 2,
    bellRadius * 0.2,
    centerX,
    centerY,
    auraRadius,
  );
  grad.addColorStop(0, shockIntensity > 0.15 ? "rgba(254, 240, 138, 0.78)" : palette.glow);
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
  const offsets = [-15, -8, 0, 8, 15];
  for (let s = 0; s < offsets.length; s++) {
    const startX = offsets[s] ?? 0;
    const startY = 6;
    const length = 30 - Math.abs(startX) * 0.45;
    const segments = 6;

    const tentacleGrad = ctx.createLinearGradient(startX, startY, startX, startY + length);
    tentacleGrad.addColorStop(0, palette.accent);
    tentacleGrad.addColorStop(0.75, palette.accentTip);
    tentacleGrad.addColorStop(1, palette.fin);

    ctx.beginPath();
    ctx.moveTo(startX, startY);

    let tipX = startX;
    let tipY = startY + length;

    for (let i = 1; i <= segments; i++) {
      const t = i / segments;
      const sway = Math.sin(phase * 1.8 - t * 3.0 + s * 1.1) * (4.6 + shockIntensity * 5.2) * t;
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
    ctx.strokeStyle = tentacleGrad;
    ctx.stroke();

    if (s % 2 === 0 || bioluminescenceIntensity > 0.15) {
      ctx.beginPath();
      ctx.arc(tipX, tipY, 2.1 + bioluminescenceIntensity * 1.2, 0, Math.PI * 2);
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

    const first = strand.nodes[0];
    const last = strand.nodes[strand.nodes.length - 1];
    if (!first || !last) {
      continue;
    }

    const firstX = (first.x - anchorOriginX) / Math.max(0.1, scale);
    const firstY = (first.y - anchorOriginY) / Math.max(0.1, scale);
    const lastX = (last.x - anchorOriginX) / Math.max(0.1, scale);
    const lastY = (last.y - anchorOriginY) / Math.max(0.1, scale);

    const grad = ctx.createLinearGradient(firstX, firstY, lastX, lastY);
    grad.addColorStop(0, palette.accent);
    grad.addColorStop(0.7, palette.accentTip);
    grad.addColorStop(1, palette.fin);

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

    ctx.lineTo(lastX, lastY);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = strand.thickness;
    ctx.strokeStyle = grad;
    ctx.stroke();

    if (strand.hasTipGlow || bioluminescenceIntensity > 0.15) {
      ctx.beginPath();
      ctx.arc(lastX, lastY, 2.1 + bioluminescenceIntensity * 1.25, 0, Math.PI * 2);
      ctx.fillStyle = palette.accentTip;
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawOralArms(
  ctx: CanvasRenderingContext2D,
  palette: SpeciesColorPalette,
  phase: number,
): void {
  // 4 layered translucent undulating ribbon arms beneath the bell
  const arms: ReadonlyArray<{ x: number; length: number; width: number; phaseOffset: number }> = [
    { x: -7.5, length: 24, width: 3.8, phaseOffset: 0.2 },
    { x: -2.5, length: 29, width: 4.5, phaseOffset: 1.3 },
    { x: 2.5, length: 29, width: 4.5, phaseOffset: 2.4 },
    { x: 7.5, length: 24, width: 3.8, phaseOffset: 3.5 },
  ];

  for (const arm of arms) {
    const sway1 = Math.sin(phase * 1.55 + arm.phaseOffset) * 3.8;
    const sway2 = Math.cos(phase * 1.55 + arm.phaseOffset) * 4.2;

    ctx.save();
    ctx.globalAlpha *= 0.85;
    ctx.beginPath();
    ctx.moveTo(arm.x, 6);
    ctx.bezierCurveTo(
      arm.x + sway1,
      6 + arm.length * 0.36,
      arm.x + sway2,
      6 + arm.length * 0.72,
      arm.x + sway1 * 0.85,
      6 + arm.length,
    );
    ctx.lineWidth = arm.width;
    ctx.lineCap = "round";
    ctx.strokeStyle = palette.fin;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(arm.x, 6);
    ctx.bezierCurveTo(
      arm.x + sway1,
      6 + arm.length * 0.36,
      arm.x + sway2,
      6 + arm.length * 0.72,
      arm.x + sway1 * 0.85,
      6 + arm.length,
    );
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = palette.belly;
    ctx.stroke();
    ctx.restore();
  }
}

function drawBellDome(
  ctx: CanvasRenderingContext2D,
  palette: SpeciesColorPalette,
  bellWidth: number,
  bellHeight: number,
  bioluminescenceIntensity: number,
): void {
  // Inner glowing dome gradient
  const domeGrad = ctx.createRadialGradient(
    -bellWidth * 0.2,
    -bellHeight * 0.45,
    bellWidth * 0.12,
    0,
    -bellHeight * 0.15,
    bellWidth * 1.2,
  );
  domeGrad.addColorStop(0, palette.belly);
  domeGrad.addColorStop(0.45, palette.body);
  domeGrad.addColorStop(1, palette.bodyShade);

  // Translucent dome + scalloped frilled bottom rim
  ctx.beginPath();
  ctx.moveTo(-bellWidth, 6);
  ctx.bezierCurveTo(
    -bellWidth * 1.06,
    -bellHeight * 0.98,
    bellWidth * 1.06,
    -bellHeight * 0.98,
    bellWidth,
    6,
  );

  const scallops = 5;
  const stepX = (bellWidth * 2) / scallops;
  for (let i = 0; i < scallops; i++) {
    const rightX = bellWidth - i * stepX;
    const leftX = rightX - stepX;
    const midX = (rightX + leftX) * 0.5;
    ctx.quadraticCurveTo(midX, 11.4, leftX, 6);
  }
  ctx.closePath();

  ctx.fillStyle = domeGrad;
  ctx.fill();
  ctx.lineWidth = 1.65;
  ctx.lineJoin = "round";
  ctx.strokeStyle = palette.outline;
  ctx.stroke();

  // Subtle internal glowing radial ribs inside the translucent umbrella
  ctx.save();
  ctx.globalAlpha *= 0.35 + bioluminescenceIntensity * 0.25;
  ctx.strokeStyle = palette.belly;
  ctx.lineWidth = 1.25;
  for (const ribFactor of [-0.55, 0, 0.55]) {
    ctx.beginPath();
    ctx.moveTo(0, -bellHeight * 0.68);
    ctx.quadraticCurveTo(
      bellWidth * ribFactor * 0.8,
      -bellHeight * 0.28,
      bellWidth * ribFactor * 0.92,
      6.5,
    );
    ctx.stroke();
  }
  ctx.restore();

  // Soft 4-petal bioluminescent clover core (signature moon-jellyfish motif)
  ctx.save();
  ctx.globalAlpha *= 0.52 + bioluminescenceIntensity * 0.42;
  ctx.fillStyle = palette.accentTip;
  for (const angle of [0.4, 1.97, 3.54, 5.11]) {
    const cx = Math.cos(angle) * 4.8;
    const cy = -bellHeight * 0.42 + Math.sin(angle) * 2.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 3.1, 2.0, angle, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Glossy translucent dome specular crescent highlight
  ctx.save();
  ctx.globalAlpha *= 0.55;
  ctx.beginPath();
  ctx.ellipse(
    -bellWidth * 0.32,
    -bellHeight * 0.42,
    bellWidth * 0.26,
    bellHeight * 0.1,
    -0.55,
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();

  // Bioluminescent dome speckles
  ctx.save();
  ctx.globalAlpha *= 0.72 + bioluminescenceIntensity * 0.28;
  ctx.fillStyle = palette.accentTip;
  const spots: ReadonlyArray<{ x: number; y: number; r: number }> = [
    { x: -11, y: -bellHeight * 0.32, r: 2.0 },
    { x: 12, y: -bellHeight * 0.34, r: 2.2 },
    { x: 2, y: -bellHeight * 0.6, r: 2.4 },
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

  // Soft cheek blush
  for (const sign of [-1, 1]) {
    const cx = sign * 9.8;
    const blush = ctx.createRadialGradient(cx, -1.0, 0.5, cx, -1.0, 4.2 + puffAmount * 1.4);
    blush.addColorStop(0, palette.cheek);
    blush.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.ellipse(cx, -1.0, 3.6 + puffAmount * 1.6, 2.2 + puffAmount * 1.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const eyePositions: ReadonlyArray<{ x: number; y: number; r: number }> = [
    { x: -7.0, y: -5.2, r: isCurious ? 2.9 : 2.55 },
    { x: 7.0, y: -5.2, r: isCurious ? 2.9 : 2.55 },
  ];

  const lookOffsetX = clamp(state.vx / 130, -0.65, 0.65);
  const lookOffsetY = isPerching ? 0.9 : clamp(state.vy / 140, -0.6, 0.6);

  for (const eye of eyePositions) {
    if (isBlinking || expression === "happy" || isEating) {
      ctx.beginPath();
      ctx.arc(eye.x, eye.y + 0.6, eye.r, Math.PI * 1.1, Math.PI * 1.9);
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
  }

  if (expression === "grumpy_cute") {
    ctx.beginPath();
    ctx.moveTo(-10.4, -9.2);
    ctx.lineTo(-4.8, -7.4);
    ctx.moveTo(10.4, -9.2);
    ctx.lineTo(4.8, -7.4);
    ctx.lineWidth = 1.55;
    ctx.lineCap = "round";
    ctx.strokeStyle = palette.outline;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -0.2, 2.2, Math.PI * 1.15, Math.PI * 1.85);
    ctx.lineWidth = 1.45;
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
    return;
  }

  if (isEating) {
    const chewPhase = (Math.sin(timeSeconds * 16) + 1) * 0.5;
    ctx.beginPath();
    ctx.ellipse(0, -1.4, 2.3, 1.1 + chewPhase * 1.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#fb7185";
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
    return;
  }

  ctx.beginPath();
  ctx.arc(0, -2.0, 2.8, 0.15, Math.PI - 0.15);
  ctx.lineWidth = 1.45;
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
  const bellWidth = 24 + pulseWave * 2.6 + bioluminescenceIntensity * 1.8;
  const bellHeight = 30 - pulseWave * 2.4;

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
  ctx.scale(scale * 1.05, scale * 1.05);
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
  ctx.restore();

  if (
    renderPet3DToCanvas2D(
      ctx,
      "jellyfish",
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
        glideIntensity: clamp(options.glideIntensity ?? 0, 0, 1),
        spinAngleRad: options.spinAngleRad ?? 0,
        bioluminescenceIntensity,
        shockIntensity,
        colorVariant: options.colorVariant,
        palette,
      },
      {
        x: state.x,
        y: state.y,
        drawSize: 176 * scale,
        alpha,
      },
    )
  ) {
    if (shockIntensity > 0.02) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(anchorX, anchorY);
      ctx.scale(scale * 1.05, scale * 1.05);
      drawMiniShockArcs(ctx, timeSeconds, shockIntensity);
      ctx.restore();
    }
    return;
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(anchorX, anchorY);
  ctx.scale(scale * 1.05, scale * 1.05);
  ctx.rotate(state.tilt * 0.45 + dragSway);

  drawOralArms(ctx, palette, motionPhase);

  if (options.tentacles && options.tentacles.length > 0) {
    drawChainTentacles(
      ctx,
      palette,
      options.tentacles,
      state.x,
      state.y,
      scale * 1.05,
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

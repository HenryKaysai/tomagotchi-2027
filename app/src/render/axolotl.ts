import type { PetMotionState } from "../core/motion/index.ts";
import { getSpeciesPalette, type SpeciesColorPalette } from "../core/species/index.ts";
import { renderPet3DToCanvas2D } from "./three/threePetEngine.ts";
import type { PetRenderExpression, PetRenderOptions } from "./types.ts";

export type AxolotlExpression = PetRenderExpression;
export type AxolotlRenderOptions = PetRenderOptions;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

interface TailSpinePoint {
  x: number;
  y: number;
  t: number;
  halfWidth: number;
}

function buildTailSpine(phase: number, speedRatio: number): TailSpinePoint[] {
  const segments = 12;
  const startX = 6;
  const length = 54;
  const amplitude = 2.8 + speedRatio * 5.8;
  const points: TailSpinePoint[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = startX - t * length;
    const wave = Math.sin(phase * 1.4 - t * 3.6) * amplitude * (t * t * 0.85 + t * 0.25);
    // Smooth taper from plump lower torso to fine tail tip
    const halfWidth = (1 - t ** 0.78) * 12.6 + 1.4;
    points.push({ x, y: wave + 1.2, t, halfWidth });
  }

  return points;
}

function drawDorsalAndCaudalFin(
  ctx: CanvasRenderingContext2D,
  palette: SpeciesColorPalette,
  spine: readonly TailSpinePoint[],
): void {
  if (spine.length < 2) {
    return;
  }

  const tip = spine[spine.length - 1];
  const root = spine[0];
  if (!tip || !root) {
    return;
  }

  const finGrad = ctx.createLinearGradient(root.x, -22, tip.x - 8, 18);
  finGrad.addColorStop(0, palette.fin);
  finGrad.addColorStop(0.55, palette.accent);
  finGrad.addColorStop(1, palette.fin);

  ctx.save();
  ctx.globalAlpha *= 0.62;
  ctx.beginPath();

  // Start softly along the upper back behind the head
  ctx.moveTo(12, -9.5);
  for (let i = 0; i < spine.length; i++) {
    const pt = spine[i];
    if (!pt) continue;
    const crestHeight = 5.5 + Math.sin(pt.t * Math.PI * 0.92) * 8.2;
    ctx.lineTo(pt.x, pt.y - pt.halfWidth - crestHeight);
  }

  // Soft rounded caudal paddle wrapping around the tail tip
  ctx.quadraticCurveTo(tip.x - 9.5, tip.y, tip.x - 1.5, tip.y + tip.halfWidth + 5.2);

  // Lower caudal fin returning toward the rear legs
  for (let i = spine.length - 1; i >= 3; i--) {
    const pt = spine[i];
    if (!pt) continue;
    const lowerFin = (pt.t - 0.2) * 6.8;
    ctx.lineTo(pt.x, pt.y + pt.halfWidth + Math.max(0.8, lowerFin));
  }

  ctx.closePath();
  ctx.fillStyle = finGrad;
  ctx.fill();

  ctx.lineWidth = 1.05;
  ctx.strokeStyle = palette.accentTip;
  ctx.stroke();
  ctx.restore();
}

function drawUnifiedBodyAndTail(
  ctx: CanvasRenderingContext2D,
  palette: SpeciesColorPalette,
  spine: readonly TailSpinePoint[],
): void {
  if (spine.length < 2) {
    return;
  }

  const tip = spine[spine.length - 1];
  if (!tip) {
    return;
  }

  const bodyGrad = ctx.createLinearGradient(0, -15, 0, 16);
  bodyGrad.addColorStop(0, palette.body);
  bodyGrad.addColorStop(0.62, palette.body);
  bodyGrad.addColorStop(1, palette.belly);

  // Continuous salamander torso + tail path (connects cleanly into the wide head)
  ctx.beginPath();
  ctx.moveTo(20, -11.5);
  ctx.bezierCurveTo(14, -12.5, 10, -11.8, spine[0]?.x ?? 6, (spine[0]?.y ?? 1) - 12.2);

  for (let i = 1; i < spine.length; i++) {
    const pt = spine[i];
    if (!pt) continue;
    ctx.lineTo(pt.x, pt.y - pt.halfWidth);
  }

  ctx.quadraticCurveTo(tip.x - 3.6, tip.y, tip.x, tip.y + tip.halfWidth);

  for (let i = spine.length - 1; i >= 0; i--) {
    const pt = spine[i];
    if (!pt) continue;
    ctx.lineTo(pt.x, pt.y + pt.halfWidth);
  }

  ctx.bezierCurveTo(12, 14.2, 16, 13.5, 22, 11.2);
  ctx.closePath();

  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.lineWidth = 1.65;
  ctx.lineJoin = "round";
  ctx.strokeStyle = palette.outline;
  ctx.stroke();

  // Subtle translucent belly highlight
  ctx.beginPath();
  ctx.ellipse(3, 8.2, 14.5, 4.8, -0.04, 0, Math.PI * 2);
  ctx.fillStyle = palette.belly;
  ctx.fill();

  // Cute faint dorsal freckles along the back
  ctx.save();
  ctx.globalAlpha *= 0.24;
  ctx.fillStyle = palette.accentTip;
  for (const spot of [
    { x: 6, y: -7.5, r: 1.7 },
    { x: -1.5, y: -8.0, r: 2.1 },
    { x: -9.5, y: -6.4, r: 1.5 },
    { x: -18, y: -4.8, r: 1.3 },
  ]) {
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, spot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawLimb(
  ctx: CanvasRenderingContext2D,
  palette: SpeciesColorPalette,
  x: number,
  y: number,
  angle: number,
  fill: string,
  scaleSize = 1,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scaleSize, scaleSize);

  // Plump rounded upper limb + forearm
  ctx.beginPath();
  ctx.moveTo(-3.4, -1.5);
  ctx.bezierCurveTo(-4.8, 3.8, -3.5, 9.2, -0.8, 11.0);
  ctx.bezierCurveTo(2.4, 11.6, 4.8, 8.2, 3.8, 2.2);
  ctx.bezierCurveTo(3.2, -1.0, 0.2, -2.4, -3.4, -1.5);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.45;
  ctx.lineJoin = "round";
  ctx.strokeStyle = palette.outline;
  ctx.stroke();

  // 4 splayed little amphibian toes
  const toes: ReadonlyArray<{ x: number; y: number; angle: number }> = [
    { x: -2.9, y: 10.6, angle: 0.35 },
    { x: -0.9, y: 11.8, angle: 0.1 },
    { x: 1.3, y: 11.6, angle: -0.14 },
    { x: 3.1, y: 10.2, angle: -0.4 },
  ];

  for (const toe of toes) {
    ctx.save();
    ctx.translate(toe.x, toe.y);
    ctx.rotate(toe.angle);
    ctx.beginPath();
    ctx.ellipse(0, 1.1, 1.05, 1.9, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1.05;
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawGillCluster(
  ctx: CanvasRenderingContext2D,
  palette: SpeciesColorPalette,
  originX: number,
  originY: number,
  phase: number,
  speedRatio: number,
  sideSign: number,
  alphaScale: number,
  yawnIntensity: number,
): void {
  const stalks: ReadonlyArray<{ angle: number; length: number; curve: number }> = [
    { angle: -0.86, length: 18.5 + yawnIntensity * 2.5, curve: -4.2 },
    { angle: -0.32, length: 21.5 + yawnIntensity * 2.8, curve: -2.4 },
    { angle: 0.24, length: 17.5 + yawnIntensity * 2.2, curve: 1.8 },
  ];

  ctx.save();
  ctx.globalAlpha *= alphaScale;

  for (let i = 0; i < stalks.length; i++) {
    const stalk = stalks[i];
    if (!stalk) continue;

    const sway = Math.sin(phase * 1.3 + i * 0.9) * (0.14 + speedRatio * 0.13);
    const angle = stalk.angle + sway + yawnIntensity * (i - 1) * 0.15;

    ctx.save();
    ctx.translate(originX, originY + (i - 1) * 4.2);
    ctx.rotate(sideSign * angle);

    const tipX = -stalk.length;
    const tipY = stalk.curve + Math.sin(phase * 1.6 + i) * (1.2 + speedRatio * 1.6);
    const ctrlX = -stalk.length * 0.52;
    const ctrlY = stalk.curve * 0.45;

    // Soft feathery gill filaments (fimbriae) radiating along the curved stalk
    const filamentPairs = 6;
    for (let f = 1; f <= filamentPairs; f++) {
      const t = f / (filamentPairs + 0.6);
      const inv = 1 - t;
      const sx = inv * inv * 0 + 2 * inv * t * ctrlX + t * t * tipX;
      const sy = inv * inv * 0 + 2 * inv * t * ctrlY + t * t * tipY;
      const filLen = (5.8 - t * 2.3) * (1 + yawnIntensity * 0.14);

      for (const edge of [-1, 1]) {
        const filAngle = edge * (1.12 - t * 0.25) + sway * 0.5;
        const ex = sx - Math.cos(filAngle) * filLen * 0.48;
        const ey = sy + Math.sin(filAngle) * filLen;

        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo((sx + ex) * 0.5 - 1.4, (sy + ey) * 0.5, ex, ey);
        ctx.lineCap = "round";
        ctx.lineWidth = 2.3 - t * 0.9;
        ctx.strokeStyle = palette.accentTip;
        ctx.stroke();

        // Delicate glowing tip highlight on each gill feather
        ctx.beginPath();
        ctx.arc(ex, ey, 1.05 - t * 0.35, 0, Math.PI * 2);
        ctx.fillStyle = palette.accent;
        ctx.fill();
      }
    }

    // Tapered curved main gill branch
    ctx.beginPath();
    ctx.moveTo(1.5, -2.5);
    ctx.quadraticCurveTo(ctrlX, ctrlY - 1.9, tipX, tipY - 0.8);
    ctx.arc(tipX, tipY, 0.9, -Math.PI * 0.5, Math.PI * 0.5, true);
    ctx.quadraticCurveTo(ctrlX, ctrlY + 1.9, 1.5, 2.5);
    ctx.closePath();
    ctx.fillStyle = palette.accent;
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.lineJoin = "round";
    ctx.strokeStyle = palette.outline;
    ctx.stroke();

    ctx.restore();
  }

  ctx.restore();
}

function drawWideAxolotlHead(
  ctx: CanvasRenderingContext2D,
  palette: SpeciesColorPalette,
  puffAmount: number,
): void {
  const cheekBulge = puffAmount * 2.8;

  const headGrad = ctx.createRadialGradient(28, -7, 3, 27, 0, 22);
  headGrad.addColorStop(0, palette.belly);
  headGrad.addColorStop(0.35, palette.body);
  headGrad.addColorStop(1, palette.bodyShade);

  // Broad, slightly flattened amphibian head silhouette (wider jaw, softly tapered snout)
  ctx.beginPath();
  ctx.moveTo(15.5, -11.5);
  ctx.bezierCurveTo(22.5, -16.8, 36.0, -14.8, 41.2, -5.8);
  ctx.bezierCurveTo(44.2, -0.6, 43.8, 6.2, 38.6, 10.6 + cheekBulge * 0.4);
  ctx.bezierCurveTo(32.5, 15.2 + cheekBulge, 20.5, 15.0 + cheekBulge, 15.2, 11.4);
  ctx.bezierCurveTo(12.2, 6.5, 12.2, -6.5, 15.5, -11.5);
  ctx.closePath();

  ctx.fillStyle = headGrad;
  ctx.fill();
  ctx.lineWidth = 1.7;
  ctx.lineJoin = "round";
  ctx.strokeStyle = palette.outline;
  ctx.stroke();

  // Seamless blend patch into the neck (no harsh line across torso)
  ctx.beginPath();
  ctx.ellipse(14.8, 0.2, 4.5, 10.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = palette.body;
  ctx.fill();

  // Soft glossy forehead shine
  ctx.save();
  ctx.globalAlpha *= 0.42;
  ctx.beginPath();
  ctx.ellipse(26.5, -9.2, 7.2, 2.4, 0.08, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();
}

function drawFace(
  ctx: CanvasRenderingContext2D,
  palette: SpeciesColorPalette,
  state: PetMotionState,
  expression: AxolotlExpression,
  timeSeconds: number,
  grumpyIntensity: number,
  yawnIntensity: number,
  isEating: boolean,
  isPerching: boolean,
): void {
  const blinkCycle = timeSeconds % 4.2;
  const isBlinking = blinkCycle > 4.04;
  const isYawning = yawnIntensity > 0.12 && expression !== "grumpy_cute" && !isEating;
  const isCurious = expression === "curious" || state.state === "edge_peek" || isPerching;
  const puffAmount = expression === "grumpy_cute" ? clamp(grumpyIntensity, 0, 1) : 0;

  // Soft rosy cheeks positioned below the wide-set eyes
  const drawCheekBlush = (cx: number, cy: number, rx: number, ry: number): void => {
    const blush = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, Math.max(rx, ry));
    blush.addColorStop(0, palette.cheek);
    blush.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  drawCheekBlush(21.0, 4.6, 4.6 + puffAmount * 2.2, 2.8 + puffAmount * 1.6);
  drawCheekBlush(36.2, 4.0, 4.2 + puffAmount * 2.0, 2.6 + puffAmount * 1.5);

  if (puffAmount > 0.04) {
    // Cute puffed lower cheek contour when grumpy_cute
    const puffPulse = 1 + Math.sin(timeSeconds * 9.5) * 0.05 * puffAmount;
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(36.5, 5.2, (3.2 + puffAmount * 2.1) * puffPulse, -0.3, Math.PI * 0.65);
    ctx.stroke();
  }

  // Wide-set round axolotl eyes
  const eyePositions: ReadonlyArray<{ x: number; y: number; r: number }> = [
    { x: 22.8, y: -3.2, r: isCurious ? 3.25 : 2.9 },
    { x: 35.8, y: -2.4, r: isCurious ? 3.1 : 2.75 },
  ];

  const lookOffsetY = isPerching ? 0.95 : clamp(state.vy / 120, -0.65, 0.65);
  const lookOffsetX = 0.45;

  for (const eye of eyePositions) {
    if (isBlinking || expression === "happy" || isEating || isYawning) {
      ctx.beginPath();
      ctx.arc(eye.x, eye.y + 0.9, eye.r * 0.95, Math.PI * 1.12, Math.PI * 1.88);
      ctx.lineWidth = 1.85;
      ctx.lineCap = "round";
      ctx.strokeStyle = palette.outline;
      ctx.stroke();
      continue;
    }

    // Glossy eye base
    ctx.beginPath();
    ctx.arc(eye.x, eye.y, eye.r, 0, Math.PI * 2);
    ctx.fillStyle = palette.eye;
    ctx.fill();

    // Soft subtle iris sheen at bottom
    ctx.beginPath();
    ctx.arc(eye.x + 0.2, eye.y + 0.9, eye.r * 0.55, 0, Math.PI);
    ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
    ctx.fill();

    // Primary crisp catchlight
    ctx.beginPath();
    ctx.arc(eye.x + lookOffsetX - 0.85, eye.y + lookOffsetY - 0.95, 1.1, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();

    // Secondary micro catchlight
    ctx.beginPath();
    ctx.arc(eye.x + lookOffsetX + 0.85, eye.y + lookOffsetY + 0.85, 0.52, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
    ctx.fill();
  }

  // Tiny amphibian nostrils near the snout front
  ctx.save();
  ctx.globalAlpha *= 0.52;
  ctx.fillStyle = palette.outline;
  ctx.beginPath();
  ctx.arc(38.4, 0.8, 0.72, 0, Math.PI * 2);
  ctx.arc(33.2, 1.3, 0.68, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (expression === "grumpy_cute") {
    ctx.beginPath();
    ctx.moveTo(19.6, -7.8);
    ctx.lineTo(25.2, -5.9);
    ctx.moveTo(38.4, -7.0);
    ctx.lineTo(33.2, -5.3);
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.strokeStyle = palette.outline;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(30.2, 5.8, 2.5, Math.PI * 1.15, Math.PI * 1.85);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
    return;
  }

  if (isEating) {
    const chewPhase = (Math.sin(timeSeconds * 16) + 1) * 0.5;
    ctx.beginPath();
    ctx.ellipse(30.6, 5.0, 2.9, 1.2 + chewPhase * 2.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#fb7185";
    ctx.fill();
    ctx.lineWidth = 1.35;
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
    return;
  }

  if (isYawning) {
    const open = clamp(yawnIntensity, 0, 1);
    ctx.beginPath();
    ctx.ellipse(30.4, 5.2, 2.6 + open * 1.5, 1.8 + open * 3.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#fb7185";
    ctx.fill();
    ctx.lineWidth = 1.35;
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
    return;
  }

  // Signature wide, sweet axolotl smile spanning across the snout
  ctx.beginPath();
  ctx.moveTo(25.2, 4.4);
  ctx.quadraticCurveTo(30.8, 7.6, 36.2, 3.8);
  ctx.lineWidth = 1.55;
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

  const palette = getSpeciesPalette("axolotl", options.colorVariant);
  const timeSeconds = options.timeSeconds ?? state.phase * 0.25;
  const scale = options.scale ?? 1;
  const expression = options.expression ?? "neutral";
  const isDragging = options.isDragging ?? false;
  const isEating = options.isEating ?? false;
  const edgeClingIntensity = clamp(options.edgeClingIntensity ?? 0, 0, 1);
  const isPerching = ((options.isPerching ?? false) || edgeClingIntensity > 0.15) && !isDragging;
  const grumpyIntensity = options.grumpyIntensity ?? (expression === "grumpy_cute" ? 1 : 0);
  const yawnIntensity = clamp(options.yawnIntensity ?? 0, 0, 1);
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
  const yawnStretch = yawnIntensity * 1.8;
  const bobOffset =
    (isDragging
      ? Math.sin(timeSeconds * 7.5) * bobAmplitude
      : Math.sin(state.phase * 0.9) * bobAmplitude) +
    eatingHop -
    yawnStretch;

  const facingSign = state.facing >= 0 ? 1 : -1;
  const facingScaleX = facingSign * Math.max(0.22, Math.abs(state.facing));
  const dragSway = isDragging ? Math.sin(timeSeconds * 8.2) * 0.14 : 0;
  const motionPhase = isDragging ? timeSeconds * 7.2 : state.phase;
  const puffAmount = expression === "grumpy_cute" ? clamp(grumpyIntensity, 0, 1) : 0;

  if (
    renderPet3DToCanvas2D(
      ctx,
      "axolotl",
      {
        state,
        timeSeconds,
        expression,
        isDragging,
        isEating,
        isPerching,
        grumpyIntensity,
        yawnIntensity,
        edgeClingIntensity,
        glideIntensity: clamp(options.glideIntensity ?? 0, 0, 1),
        spinAngleRad: options.spinAngleRad ?? 0,
        bioluminescenceIntensity: clamp(options.bioluminescenceIntensity ?? 0, 0, 1),
        shockIntensity: clamp(options.shockIntensity ?? 0, 0, 1),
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
    return;
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(state.x, state.y + bobOffset);
  ctx.scale(facingScaleX * scale * 1.08, scale * 1.08);
  ctx.rotate(state.tilt + dragSway);

  // Subtle ambient shadow for contrast over light/dark wallpapers
  ctx.beginPath();
  ctx.ellipse(
    -4,
    isDragging ? 26 : 19,
    isDragging ? 24 : 33,
    isDragging ? 5 : 7,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = isDragging ? "rgba(15, 23, 42, 0.1)" : "rgba(15, 23, 42, 0.15)";
  ctx.fill();

  const paddleSwing = isDragging
    ? Math.sin(timeSeconds * 11) * 0.34
    : isPerching
      ? Math.sin(motionPhase * 1.1) * 0.08
      : Math.sin(motionPhase * 1.45) * (0.1 + speedRatio * 0.26);
  const limbHangOffset = isDragging ? 0.28 : isPerching ? 0.18 + edgeClingIntensity * 0.16 : 0;

  const spine = buildTailSpine(motionPhase, speedRatio);

  // Far-side limbs and far-side feathery gill cluster behind head
  drawLimb(
    ctx,
    palette,
    -5,
    10.5,
    -paddleSwing * 0.8 + 0.18 + limbHangOffset,
    palette.bodyShade,
    0.92,
  );
  drawLimb(
    ctx,
    palette,
    14.5,
    10.5,
    paddleSwing * 0.8 - 0.1 - limbHangOffset,
    palette.bodyShade,
    0.92,
  );
  drawGillCluster(
    ctx,
    palette,
    22.5,
    -8.5,
    motionPhase + 0.45,
    speedRatio,
    0.72,
    0.85,
    yawnIntensity,
  );

  // Translucent dorsal & caudal crest fin + unified body/tail contour
  drawDorsalAndCaudalFin(ctx, palette, spine);
  drawUnifiedBodyAndTail(ctx, palette, spine);

  // Wide flattened amphibian head
  drawWideAxolotlHead(ctx, palette, puffAmount);

  // Near-side limbs and near-side feathery gill plumes framing the cheek
  drawLimb(ctx, palette, -8.5, 11, paddleSwing + 0.22 + limbHangOffset, palette.body, 1);
  drawLimb(ctx, palette, 11.5, 11.5, -paddleSwing - 0.08 - limbHangOffset, palette.body, 1);
  drawGillCluster(ctx, palette, 16.2, -2.5, motionPhase, speedRatio, 1, 1, yawnIntensity);

  // Expressive face
  drawFace(
    ctx,
    palette,
    state,
    expression,
    timeSeconds,
    grumpyIntensity,
    yawnIntensity,
    isEating,
    isPerching,
  );

  ctx.restore();
}

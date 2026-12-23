import type { PetMotionState } from "../core/motion/index.ts";
import { getSpeciesPalette } from "../core/species/index.ts";
import { renderPet3DToCanvas2D } from "./three/threePetEngine.ts";
import type { PetRenderOptions } from "./types.ts";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function renderFrog(
  ctx: CanvasRenderingContext2D,
  state: PetMotionState,
  options: PetRenderOptions = {},
): void {
  const alpha = clamp(options.visibilityAlpha ?? 1, 0, 1);
  if (alpha <= 0) {
    return;
  }

  const palette = getSpeciesPalette("frog", options.colorVariant);
  const timeSeconds = options.timeSeconds ?? state.phase * 0.25;
  const scale = options.scale ?? 1;
  const expression = options.expression ?? "neutral";
  const isDragging = options.isDragging ?? false;
  const isEating = options.isEating ?? false;
  const isPerching = (options.isPerching ?? false) && !isDragging;
  const grumpyIntensity = options.grumpyIntensity ?? (expression === "grumpy_cute" ? 1 : 0);
  const hopIntensity = clamp(options.hopIntensity ?? 0, 0, 1);
  const croakIntensity = clamp(options.croakIntensity ?? 0, 0, 1);

  if (
    renderPet3DToCanvas2D(
      ctx,
      "frog",
      {
        state,
        timeSeconds,
        expression,
        isDragging,
        isEating,
        isPerching,
        grumpyIntensity,
        yawnIntensity: 0,
        edgeClingIntensity: 0,
        glideIntensity: 0,
        spinAngleRad: 0,
        bioluminescenceIntensity: 0,
        shockIntensity: 0,
        hopIntensity,
        croakIntensity,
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

  // 2D fallback when WebGL is unavailable: simple round frog
  const speedRatio = isDragging ? 0 : clamp(state.speed / 110, 0, 1);
  const hop = Math.max(0, Math.sin(state.phase * 1.3)) * speedRatio + hopIntensity;
  const facing = state.facing >= 0 ? 1 : -1;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(state.x, state.y - hop * 14);
  ctx.scale(facing * scale, scale);
  ctx.rotate(state.tilt * 0.5);

  // Body
  ctx.beginPath();
  ctx.ellipse(0, 4, 30, 22, 0, 0, Math.PI * 2);
  ctx.fillStyle = palette.body;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = palette.outline;
  ctx.stroke();

  // Belly
  ctx.beginPath();
  ctx.ellipse(6, 12, 18, 11, 0, 0, Math.PI * 2);
  ctx.fillStyle = palette.belly;
  ctx.fill();

  // Throat sac
  if (croakIntensity > 0.05) {
    ctx.beginPath();
    ctx.ellipse(18, 14, 6 + croakIntensity * 9, 5 + croakIntensity * 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = palette.belly;
    ctx.fill();
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
  }

  // Eyes
  for (const ex of [4, 18]) {
    ctx.beginPath();
    ctx.arc(ex, -16, 8, 0, Math.PI * 2);
    ctx.fillStyle = palette.body;
    ctx.fill();
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
    const closed = expression === "happy" || isEating || croakIntensity > 0.4;
    if (closed) {
      ctx.beginPath();
      ctx.arc(ex, -15, 4, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(ex + 1, -16, 4, 0, Math.PI * 2);
      ctx.fillStyle = palette.eye;
      ctx.fill();
    }
  }

  // Mouth
  ctx.beginPath();
  if (isEating) {
    ctx.ellipse(20, 2, 4, 3, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#fb7185";
    ctx.fill();
  } else {
    ctx.arc(14, -4, 12, Math.PI * 0.2, Math.PI * 0.75);
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
  }

  // Cheek
  ctx.beginPath();
  ctx.ellipse(24, 2, 4, 2.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = palette.cheek;
  ctx.globalAlpha = alpha * (0.6 + grumpyIntensity * 0.4);
  ctx.fill();

  ctx.restore();
}

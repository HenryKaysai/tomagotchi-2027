import { type SwimWakeParticle, swimWakeAlpha } from "../core/effects/index.ts";
import type {
  BubbleParticle,
  BubbleSplashParticle,
  NeedyBubbleState,
} from "../core/mischief/index.ts";
import type { MotionPoint } from "../core/motion/index.ts";
import type { ViewportSize } from "./canvasLoop.ts";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function renderBubbles(
  ctx: CanvasRenderingContext2D,
  bubbles: readonly BubbleParticle[],
  visibilityAlpha = 1,
): void {
  const baseAlpha = clamp(visibilityAlpha, 0, 1);
  if (baseAlpha <= 0 || bubbles.length === 0) {
    return;
  }

  ctx.save();
  for (const bubble of bubbles) {
    const alpha = clamp(bubble.alpha * baseAlpha, 0, 1);
    if (alpha <= 0.01 || bubble.radius <= 0.4) {
      continue;
    }

    ctx.globalAlpha = alpha;

    // Translucent aqua interior
    ctx.beginPath();
    ctx.arc(bubble.x, bubble.y, bubble.radius, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(186, 230, 253, 0.34)";
    ctx.fill();

    // Soft bright rim
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.stroke();

    // Specular catchlight
    ctx.beginPath();
    ctx.arc(
      bubble.x - bubble.radius * 0.32,
      bubble.y - bubble.radius * 0.32,
      Math.max(0.8, bubble.radius * 0.26),
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.fill();

    // Subtle secondary crescent highlight on larger bubbles
    if (bubble.radius >= 9) {
      ctx.beginPath();
      ctx.arc(bubble.x, bubble.y, bubble.radius * 0.68, Math.PI * 0.15, Math.PI * 0.45);
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function renderBubbleSplashParticles(
  ctx: CanvasRenderingContext2D,
  particles: readonly BubbleSplashParticle[],
  visibilityAlpha = 1,
): void {
  const baseAlpha = clamp(visibilityAlpha, 0, 1);
  if (baseAlpha <= 0 || particles.length === 0) {
    return;
  }

  ctx.save();
  for (const particle of particles) {
    const alpha = clamp(particle.alpha * baseAlpha, 0, 1);
    if (alpha <= 0.01 || particle.radius <= 0.3) {
      continue;
    }

    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
    ctx.fillStyle = particle.color;
    ctx.fill();

    ctx.lineWidth = 0.8;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
    ctx.stroke();
  }
  ctx.restore();
}

export function renderNeedySpeechBubble(
  ctx: CanvasRenderingContext2D,
  anchor: MotionPoint,
  bubble: NeedyBubbleState | null,
  viewport: ViewportSize,
  visibilityAlpha = 1,
  /** Pet size multiplier, so the balloon clears bigger or smaller pets */
  petScale = 1,
): void {
  if (!bubble) {
    return;
  }

  const alpha = clamp(bubble.alpha * visibilityAlpha, 0, 1);
  if (alpha <= 0.01) {
    return;
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  // Compact balloon: small type and tight padding so it never covers much of the screen
  ctx.font = '600 11px "Segoe UI", system-ui, -apple-system, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const horizontalPadding = 9;
  const textWidth = ctx.measureText(bubble.text).width;
  const boxWidth = Math.max(52, Math.ceil(textWidth + horizontalPadding * 2));
  const boxHeight = 23;
  const margin = 10;

  const floatOffset = Math.sin(bubble.elapsedMs * 0.006) * 2;
  const clearance = 46 * petScale;
  const placeBelow = anchor.y < clearance + 28;
  const rawCenterX = anchor.x;
  const clampedCenterX = clamp(
    rawCenterX,
    margin + boxWidth / 2,
    Math.max(margin + boxWidth / 2, viewport.width - margin - boxWidth / 2),
  );

  const boxX = clampedCenterX - boxWidth / 2;
  const boxY = placeBelow
    ? anchor.y + clearance + floatOffset
    : anchor.y - clearance - 2 - boxHeight + floatOffset;
  const tailTipX = clamp(anchor.x, boxX + 10, boxX + boxWidth - 10);

  // Drop shadow
  ctx.shadowColor = "rgba(15, 23, 42, 0.16)";
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 2;

  // Rounded speech bubble pill
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 11);
  ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
  ctx.fill();

  ctx.shadowColor = "transparent";
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = "#f472b6";
  ctx.stroke();

  // Pointer triangle toward the pet
  ctx.beginPath();
  if (placeBelow) {
    ctx.moveTo(tailTipX - 4.5, boxY + 1);
    ctx.lineTo(tailTipX, boxY - 5);
    ctx.lineTo(tailTipX + 4.5, boxY + 1);
  } else {
    ctx.moveTo(tailTipX - 4.5, boxY + boxHeight - 1);
    ctx.lineTo(tailTipX, boxY + boxHeight + 5);
    ctx.lineTo(tailTipX + 4.5, boxY + boxHeight - 1);
  }
  ctx.closePath();
  ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
  ctx.fill();
  ctx.stroke();

  // Text
  ctx.fillStyle = "#1e1b2e";
  ctx.fillText(bubble.text, clampedCenterX, boxY + boxHeight / 2 + 0.5);
  ctx.restore();
}

/**
 * Very subtle water wake drawn under the pet: soft-edged wave rings spreading from the path
 * behind the tail, a faint patch of stirred water right behind it and, rarely, a micro-bubble.
 * Rings are radial gradients (a light crest with a hint of shadow just outside it), so they
 * read as water rather than as drawn lines, on dark and light wallpapers alike.
 */
export function renderSwimWake(
  ctx: CanvasRenderingContext2D,
  particles: readonly SwimWakeParticle[],
  visibilityAlpha = 1,
): void {
  const baseAlpha = clamp(visibilityAlpha, 0, 1);
  if (baseAlpha <= 0 || particles.length === 0) {
    return;
  }

  ctx.save();
  for (const p of particles) {
    const alpha = swimWakeAlpha(p) * baseAlpha;
    if (alpha <= 0.004 || p.radius <= 0.3) {
      continue;
    }
    ctx.globalAlpha = 1;
    if (p.kind === "ring") {
      // Crest of a small wave: transparent inside, a soft light band, a faint shadow outside
      const outer = p.radius * 1.4;
      const grad = ctx.createRadialGradient(p.x, p.y, p.radius * 0.15, p.x, p.y, outer);
      grad.addColorStop(0, "rgba(224, 242, 254, 0)");
      grad.addColorStop(0.3, `rgba(224, 242, 254, ${alpha * 0.45})`);
      grad.addColorStop(0.6, `rgba(240, 249, 255, ${alpha})`);
      grad.addColorStop(0.85, `rgba(15, 23, 42, ${alpha * 0.14})`);
      grad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, outer, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === "glow") {
      // Stirred water: a diffuse light patch
      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius);
      grad.addColorStop(0, `rgba(224, 242, 254, ${alpha})`);
      grad.addColorStop(1, "rgba(224, 242, 254, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(224, 242, 254, 0.35)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 1)";
      ctx.stroke();
    }
  }
  ctx.restore();
}

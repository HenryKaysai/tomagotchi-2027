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
  ctx.font = '600 13px "Segoe UI", system-ui, -apple-system, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const horizontalPadding = 14;
  const textWidth = ctx.measureText(bubble.text).width;
  const boxWidth = Math.max(88, Math.ceil(textWidth + horizontalPadding * 2));
  const boxHeight = 32;
  const margin = 12;

  const floatOffset = Math.sin(bubble.elapsedMs * 0.006) * 2.5;
  const placeBelow = anchor.y < 88;
  const rawCenterX = anchor.x;
  const clampedCenterX = clamp(
    rawCenterX,
    margin + boxWidth / 2,
    Math.max(margin + boxWidth / 2, viewport.width - margin - boxWidth / 2),
  );

  const boxX = clampedCenterX - boxWidth / 2;
  const boxY = placeBelow ? anchor.y + 52 + floatOffset : anchor.y - 54 - boxHeight + floatOffset;
  const tailTipX = clamp(anchor.x, boxX + 14, boxX + boxWidth - 14);

  // Drop shadow
  ctx.shadowColor = "rgba(15, 23, 42, 0.18)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;

  // Rounded speech bubble pill
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 14);
  ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
  ctx.fill();

  ctx.shadowColor = "transparent";
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = "#f472b6";
  ctx.stroke();

  // Pointer triangle toward the pet
  ctx.beginPath();
  if (placeBelow) {
    ctx.moveTo(tailTipX - 6, boxY + 1);
    ctx.lineTo(tailTipX, boxY - 7);
    ctx.lineTo(tailTipX + 6, boxY + 1);
  } else {
    ctx.moveTo(tailTipX - 6, boxY + boxHeight - 1);
    ctx.lineTo(tailTipX, boxY + boxHeight + 7);
    ctx.lineTo(tailTipX + 6, boxY + boxHeight - 1);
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

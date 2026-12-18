import type { InteractionParticle } from "../core/interaction/index.ts";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function drawHeart(ctx: CanvasRenderingContext2D, size: number, color: string): void {
  const s = size * 0.55;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.85);
  ctx.bezierCurveTo(-s * 1.35, s * 0.05, -s * 1.15, -s * 1.15, 0, -s * 0.42);
  ctx.bezierCurveTo(s * 1.15, -s * 1.15, s * 1.35, s * 0.05, 0, s * 0.85);
  ctx.closePath();

  ctx.fillStyle = color;
  ctx.fill();

  ctx.lineWidth = 0.9;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
  ctx.stroke();

  // Tiny highlight
  ctx.beginPath();
  ctx.arc(-s * 0.42, -s * 0.42, Math.max(0.8, s * 0.2), 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
  ctx.fill();
}

function drawSparkle(ctx: CanvasRenderingContext2D, size: number, color: string): void {
  const outer = size * 0.82;
  const inner = outer * 0.28;

  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const radius = i % 2 === 0 ? outer : inner;
    const px = Math.cos(angle) * radius;
    const py = Math.sin(angle) * radius;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();

  ctx.fillStyle = color;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, Math.max(0.9, inner * 0.7), 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.fill();
}

export function renderInteractionParticles(
  ctx: CanvasRenderingContext2D,
  particles: readonly InteractionParticle[],
  visibilityAlpha = 1,
): void {
  const baseAlpha = clamp(visibilityAlpha, 0, 1);
  if (baseAlpha <= 0 || particles.length === 0) {
    return;
  }

  ctx.save();
  for (const particle of particles) {
    const alpha = clamp(particle.alpha * baseAlpha, 0, 1);
    if (alpha <= 0.01 || particle.size <= 0.5) {
      continue;
    }

    const progress = clamp(particle.ageMs / Math.max(1, particle.lifetimeMs), 0, 1);
    const popScale = progress < 0.18 ? 0.55 + (progress / 0.18) * 0.5 : 1 - progress * 0.18;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(particle.x, particle.y);
    ctx.rotate(particle.rotation);
    ctx.scale(popScale, popScale);

    if (particle.kind === "heart") {
      drawHeart(ctx, particle.size, particle.color);
    } else {
      drawSparkle(ctx, particle.size, particle.color);
    }

    ctx.restore();
  }
  ctx.restore();
}

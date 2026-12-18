import type { Treat } from "../core/treats/index.ts";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function drawAquaticTreat(ctx: CanvasRenderingContext2D, treat: Treat, timeSeconds: number): void {
  const pulse = 1 + Math.sin(timeSeconds * 4.5 + treat.swayPhase) * 0.05;
  const radius = Math.max(6, treat.radius) * pulse;
  const tilt = Math.sin(treat.swayPhase * 0.8) * 0.16;

  ctx.save();
  ctx.translate(treat.x, treat.y);
  ctx.rotate(tilt);

  // Soft aquatic glow halo
  const halo = ctx.createRadialGradient(0, 0, radius * 0.2, 0, 0, radius * 1.9);
  halo.addColorStop(0, "rgba(251, 191, 36, 0.36)");
  halo.addColorStop(1, "rgba(251, 146, 60, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.9, 0, Math.PI * 2);
  ctx.fill();

  // Aquatic shrimp-cookie pellet body
  const bodyGrad = ctx.createLinearGradient(-radius, -radius, radius, radius);
  bodyGrad.addColorStop(0, "#fde68a");
  bodyGrad.addColorStop(0.55, "#fb923c");
  bodyGrad.addColorStop(1, "#ea580c");

  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 1.05, radius * 0.78, -0.15, 0, Math.PI * 2);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  ctx.lineWidth = 1.4;
  ctx.strokeStyle = "#9a3412";
  ctx.stroke();

  // Cute decorative pellet ridges
  ctx.beginPath();
  ctx.arc(-radius * 0.22, -radius * 0.04, radius * 0.14, 0, Math.PI * 2);
  ctx.arc(radius * 0.26, radius * 0.12, radius * 0.12, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(154, 52, 18, 0.42)";
  ctx.fill();

  // Specular highlight
  ctx.beginPath();
  ctx.ellipse(-radius * 0.32, -radius * 0.28, radius * 0.34, radius * 0.16, -0.35, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
  ctx.fill();

  ctx.restore();
}

export function renderTreats(
  ctx: CanvasRenderingContext2D,
  treats: readonly Treat[],
  visibilityAlpha = 1,
  timeSeconds = 0,
): void {
  const baseAlpha = clamp(visibilityAlpha, 0, 1);
  if (baseAlpha <= 0 || treats.length === 0) {
    return;
  }

  ctx.save();
  ctx.globalAlpha *= baseAlpha;
  for (const treat of treats) {
    drawAquaticTreat(ctx, treat, timeSeconds);
  }
  ctx.restore();
}

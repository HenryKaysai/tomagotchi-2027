import { invoke } from "@tauri-apps/api/core";
import {
  ClickThroughController,
  createOverlayBridge,
  type HitboxRect,
  isTauriRuntime,
} from "./core/overlay/index.ts";
import {
  LocalStorageProfileTransport,
  type PetProfile,
  ProfileRepository,
  TauriProfileTransport,
} from "./core/storage/index.ts";

const PET_WIDTH = 120;
const PET_HEIGHT = 84;
const HITBOX_PADDING = 10;

interface OverlayApp {
  profile: PetProfile;
  clickThrough: ClickThroughController;
}

function createProfileRepository(): ProfileRepository {
  if (isTauriRuntime()) {
    return new ProfileRepository(new TauriProfileTransport(invoke));
  }
  return new ProfileRepository(new LocalStorageProfileTransport(window.localStorage));
}

function resizeCanvas(canvas: HTMLCanvasElement): { width: number; height: number } {
  const width = Math.max(1, window.innerWidth);
  const height = Math.max(1, window.innerHeight);
  const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));

  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);

  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  return { width, height };
}

function computeCenterHitbox(width: number, height: number): HitboxRect {
  return {
    x: Math.round((width - PET_WIDTH) / 2),
    y: Math.round((height - PET_HEIGHT) / 2),
    width: PET_WIDTH,
    height: PET_HEIGHT,
  };
}

function drawBootstrapPlaceholder(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  hitbox: HitboxRect,
  profile: PetProfile,
): void {
  ctx.clearRect(0, 0, width, height);

  const centerX = hitbox.x + hitbox.width / 2;
  const centerY = hitbox.y + hitbox.height / 2;

  ctx.save();
  ctx.translate(centerX, centerY);

  // Minimal placeholder silhouette until S01-AP-03 procedural Axolotl renderer lands.
  ctx.fillStyle = profile.colorVariant === "lavender" ? "#d5b8ff" : "#f9a8d4";
  ctx.beginPath();
  ctx.ellipse(0, 0, 42, 24, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f472b6";
  for (const side of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.ellipse(side * 34, i * 8, 12, 4, side * i * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = "#1f2937";
  ctx.beginPath();
  ctx.arc(-13, -4, 3.2, 0, Math.PI * 2);
  ctx.arc(13, -4, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

async function bootstrap(): Promise<OverlayApp | null> {
  const canvas = document.getElementById("pet-canvas");
  if (!(canvas instanceof HTMLCanvasElement)) {
    return null;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }

  const repository = createProfileRepository();
  const { profile } = await repository.load();

  const overlayBridge = createOverlayBridge();
  const clickThrough = new ClickThroughController({ padding: HITBOX_PADDING });

  let viewport = resizeCanvas(canvas);
  let hitbox = computeCenterHitbox(viewport.width, viewport.height);

  const syncHitbox = async (): Promise<void> => {
    clickThrough.setHitboxes([hitbox]);
    await overlayBridge.updateHitboxes([hitbox]);
  };

  const renderFrame = (): void => {
    drawBootstrapPlaceholder(ctx, viewport.width, viewport.height, hitbox, profile);
  };

  await overlayBridge.syncBounds();
  await syncHitbox();
  renderFrame();

  window.addEventListener("resize", () => {
    viewport = resizeCanvas(canvas);
    hitbox = computeCenterHitbox(viewport.width, viewport.height);
    void syncHitbox();
    renderFrame();
  });

  await overlayBridge.onBoundsChanged(() => {
    viewport = resizeCanvas(canvas);
    hitbox = computeCenterHitbox(viewport.width, viewport.height);
    void syncHitbox();
    renderFrame();
  });

  window.addEventListener("pointermove", (event) => {
    const evaluation = clickThrough.evaluateCursor({ x: event.clientX, y: event.clientY });
    if (evaluation.changed) {
      void overlayBridge.setIgnoreCursorEvents(evaluation.ignoreCursor);
    }
  });

  return { profile, clickThrough };
}

void bootstrap();

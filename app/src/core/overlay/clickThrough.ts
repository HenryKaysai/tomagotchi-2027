export interface Point {
  x: number;
  y: number;
}

export interface HitboxRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CircleHitbox {
  x: number;
  y: number;
  radius: number;
}

export interface WorkAreaBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  scaleFactor: number;
}

export interface CursorEvaluation {
  ignoreCursor: boolean;
  changed: boolean;
}

export function isValidHitbox(hitbox: HitboxRect): boolean {
  return (
    Number.isFinite(hitbox.x) &&
    Number.isFinite(hitbox.y) &&
    Number.isFinite(hitbox.width) &&
    Number.isFinite(hitbox.height) &&
    hitbox.width > 0 &&
    hitbox.height > 0
  );
}

export function isPointInHitbox(point: Point, hitbox: HitboxRect, padding = 0): boolean {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || !isValidHitbox(hitbox)) {
    return false;
  }

  const safePadding = Number.isFinite(padding) && padding > 0 ? padding : 0;
  const minX = hitbox.x - safePadding;
  const maxX = hitbox.x + hitbox.width + safePadding;
  const minY = hitbox.y - safePadding;
  const maxY = hitbox.y + hitbox.height + safePadding;

  return point.x >= minX && point.x <= maxX && point.y >= minY && point.y <= maxY;
}

export function isPointInAnyHitbox(
  point: Point,
  hitboxes: readonly HitboxRect[],
  padding = 0,
): boolean {
  for (const hitbox of hitboxes) {
    if (isPointInHitbox(point, hitbox, padding)) {
      return true;
    }
  }
  return false;
}

export function isValidCircleHitbox(circle: CircleHitbox): boolean {
  return (
    Number.isFinite(circle.x) &&
    Number.isFinite(circle.y) &&
    Number.isFinite(circle.radius) &&
    circle.radius > 0
  );
}

export function isPointInCircleHitbox(point: Point, circle: CircleHitbox, padding = 0): boolean {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || !isValidCircleHitbox(circle)) {
    return false;
  }

  const safePadding = Number.isFinite(padding) && padding > 0 ? padding : 0;
  const effectiveRadius = circle.radius + safePadding;
  const dx = point.x - circle.x;
  const dy = point.y - circle.y;

  return dx * dx + dy * dy <= effectiveRadius * effectiveRadius;
}

export function isPointInAnyCircleHitbox(
  point: Point,
  circles: readonly CircleHitbox[],
  padding = 0,
): boolean {
  for (const circle of circles) {
    if (isPointInCircleHitbox(point, circle, padding)) {
      return true;
    }
  }
  return false;
}

export function circleToHitboxRect(circle: CircleHitbox): HitboxRect {
  return {
    x: circle.x - circle.radius,
    y: circle.y - circle.radius,
    width: circle.radius * 2,
    height: circle.radius * 2,
  };
}

export function clampPointToBounds(point: Point, width: number, height: number, margin = 0): Point {
  const safeMargin = Number.isFinite(margin) && margin > 0 ? margin : 0;
  const minX = Math.min(safeMargin, width / 2);
  const maxX = Math.max(minX, width - safeMargin);
  const minY = Math.min(safeMargin, height / 2);
  const maxY = Math.max(minY, height - safeMargin);

  return {
    x: Math.min(maxX, Math.max(minX, point.x)),
    y: Math.min(maxY, Math.max(minY, point.y)),
  };
}

export class ClickThroughController {
  private readonly padding: number;
  private readonly circlePadding: number;
  private ignoreCursor = true;
  private lockedInteractive = false;
  private focusModePaused = false;
  private hitboxes: HitboxRect[] = [];
  private circleHitboxes: CircleHitbox[] = [];
  private lastCursor: Point | null = null;

  constructor(options?: { padding?: number; circlePadding?: number }) {
    const padding = options?.padding ?? 0;
    const circlePadding = options?.circlePadding ?? 0;
    this.padding = Number.isFinite(padding) && padding > 0 ? padding : 0;
    this.circlePadding = Number.isFinite(circlePadding) && circlePadding > 0 ? circlePadding : 0;
  }

  isIgnoringCursor(): boolean {
    return this.ignoreCursor;
  }

  isLockedInteractive(): boolean {
    return this.lockedInteractive;
  }

  isFocusModePaused(): boolean {
    return this.focusModePaused;
  }

  getHitboxes(): readonly HitboxRect[] {
    return this.hitboxes;
  }

  setHitboxes(hitboxes: readonly HitboxRect[]): void {
    this.hitboxes = hitboxes.filter(isValidHitbox).map((box) => ({ ...box }));
  }

  getCircleHitboxes(): readonly CircleHitbox[] {
    return this.circleHitboxes;
  }

  setCircleHitboxes(circles: readonly CircleHitbox[]): void {
    this.circleHitboxes = circles.filter(isValidCircleHitbox).map((circle) => ({ ...circle }));
  }

  getInteractiveHitboxRects(): HitboxRect[] {
    return [
      ...this.hitboxes.map((box) => ({ ...box })),
      ...this.circleHitboxes.map(circleToHitboxRect),
    ];
  }

  setLockedInteractive(locked: boolean): CursorEvaluation {
    this.lockedInteractive = locked;
    return this.recompute(this.lastCursor);
  }

  setFocusModePaused(paused: boolean): CursorEvaluation {
    this.focusModePaused = paused;
    return this.recompute(this.lastCursor);
  }

  evaluateCursor(point: Point): CursorEvaluation {
    this.lastCursor = { x: point.x, y: point.y };
    return this.recompute(this.lastCursor);
  }

  reset(): void {
    this.ignoreCursor = true;
    this.lockedInteractive = false;
    this.focusModePaused = false;
    this.hitboxes = [];
    this.circleHitboxes = [];
    this.lastCursor = null;
  }

  private recompute(cursor: Point | null): CursorEvaluation {
    const previous = this.ignoreCursor;
    let nextIgnore: boolean;

    if (this.focusModePaused) {
      nextIgnore = true;
    } else if (this.lockedInteractive) {
      nextIgnore = false;
    } else if (cursor === null) {
      nextIgnore = true;
    } else {
      const overRect = isPointInAnyHitbox(cursor, this.hitboxes, this.padding);
      const overCircle = isPointInAnyCircleHitbox(cursor, this.circleHitboxes, this.circlePadding);
      nextIgnore = !(overRect || overCircle);
    }

    this.ignoreCursor = nextIgnore;
    return {
      ignoreCursor: nextIgnore,
      changed: previous !== nextIgnore,
    };
  }
}

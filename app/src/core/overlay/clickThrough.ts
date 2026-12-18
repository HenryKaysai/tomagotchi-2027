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
  private ignoreCursor = true;
  private lockedInteractive = false;
  private focusModePaused = false;
  private hitboxes: HitboxRect[] = [];
  private lastCursor: Point | null = null;

  constructor(options?: { padding?: number }) {
    const padding = options?.padding ?? 0;
    this.padding = Number.isFinite(padding) && padding > 0 ? padding : 0;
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
      nextIgnore = !isPointInAnyHitbox(cursor, this.hitboxes, this.padding);
    }

    this.ignoreCursor = nextIgnore;
    return {
      ignoreCursor: nextIgnore,
      changed: previous !== nextIgnore,
    };
  }
}

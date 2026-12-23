import {
  clampPointToUsableBounds,
  type EdgeSide,
  type MotionPoint,
  type UsableMotionBounds,
} from "../motion/index.ts";
import type { ChaosLevel } from "../storage/petProfile.ts";
import type { ChaosProfile, MischiefEvent } from "./types.ts";

export const SUMMON_SWIM_SPEED_PX_PER_SEC = 450;
export const SUMMON_CURSOR_OFFSET_PX = 34;
export const SUMMON_MIN_DURATION_MS = 4_500;
export const NEEDY_BUBBLE_COOLDOWN_MS = 22_000;
export const NEEDY_BUBBLE_DURATION_MS = 4_200;

/** Short on purpose: the balloon stays small. Shown in a shuffled order, no quick repeats */
export const NEEDY_PHRASES: readonly string[] = [
  "Ei, faz um carinho? 💙",
  "Tô com saudade...",
  "Olha eu aqui! ✨",
  "Brinca comigo?",
  "Psiu! Aqui embaixo 👀",
  "Tem petisco aí? 🍤",
  "Me dá atenção? 🥺",
  "Bora dar uma pausa?",
  "Bebe uma água! 💧",
  "Já alongou hoje?",
  "Você tá indo bem! 💪",
  "Que tela bonita!",
  "Glub glub 🫧",
  "Nadei até aqui pra te ver",
  "Que tédio...",
  "Faz cosquinha? 🤭",
  "Oiê! 👋",
  "Lembra de piscar 👁️",
  "Respira fundo... 🌊",
  "Que tal um lanchinho?",
  "Me nota! ✨",
  "Cadê você?",
  "Posso ajudar? 🫶",
  "Tô de olho no cursor 🖱️",
  "Hoje tô na fofura 💕",
  "Achei uma bolha! 🫧",
  "Tá muito quieto aqui...",
  "Me leva pra passear?",
  "Bocejei de tédio 🥱",
  "Uma pausa faz bem 🌿",
  "Bora, você consegue!",
  "Sorria um pouquinho 😊",
  "Fiz uma bolhinha pra você",
  "Água fresquinha hoje!",
  "Aqui é o meu aquário 🏠",
  "Tô dando voltinhas 🔄",
  "Carinho é de graça 💙",
  "Escuta o som do mar 🐚",
  "Quase dormi aqui 😴",
  "Você esqueceu de mim?",
  "Psiu, ainda tô aqui",
  "Que dia legal! ☀️",
  "Bora organizar a mesa?",
  "Hidratação em dia? 💦",
  "Já salvou o arquivo? 💾",
  "Ombros relaxados! 🙆",
  "Mexe esse pescoço 🦒",
  "Um abraço molhado 🤗",
  "Te achei! 🔎",
  "Brilhei hoje? ✨",
  "Me dá um nome legal? 📝",
  "Vamos nadar juntos? 🏊",
  "Tô com fominha 🍤",
  "Valeu por cuidar de mim 💖",
];

export const CHAOS_PROFILES: Readonly<Record<ChaosLevel, ChaosProfile>> = Object.freeze({
  calm: Object.freeze({
    level: "calm",
    intervalMinMs: 16_000,
    intervalMaxMs: 28_000,
    cursorDistancePx: 145,
    edgePreference: 0.85,
    swimSpeedPxPerSec: 96,
    needyInactivityThresholdMs: 45_000,
  }),
  normal: Object.freeze({
    level: "normal",
    intervalMinMs: 8_000,
    intervalMaxMs: 15_000,
    cursorDistancePx: 72,
    edgePreference: 0.3,
    swimSpeedPxPerSec: 128,
    needyInactivityThresholdMs: 25_000,
  }),
  mischievous: Object.freeze({
    level: "mischievous",
    intervalMinMs: 3_500,
    intervalMaxMs: 7_000,
    cursorDistancePx: 32,
    edgePreference: 0.12,
    swimSpeedPxPerSec: 168,
    needyInactivityThresholdMs: 15_000,
  }),
});

export interface MischiefSchedulerOptions {
  chaosLevel?: ChaosLevel | undefined;
  rng?: (() => number) | undefined;
  needyInactivityThresholdMs?: number | undefined;
  enableWindowPerch?: boolean | undefined;
}

export interface MischiefStepInput {
  deltaMs: number;
  cursor: MotionPoint | null;
  petPosition: MotionPoint;
  bounds: UsableMotionBounds;
  paused?: boolean | undefined;
  enableWindowPerch?: boolean | undefined;
}

const VALID_CHAOS_LEVELS: ReadonlySet<string> = new Set(["calm", "normal", "mischievous"]);

function isChaosLevel(value: unknown): value is ChaosLevel {
  return typeof value === "string" && VALID_CHAOS_LEVELS.has(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export class MischiefScheduler {
  private readonly rng: () => number;
  private readonly needyThresholdOverrideMs: number | null;
  private readonly windowPerchEnabled: boolean;

  private chaosLevel: ChaosLevel;
  private nextMischiefInMs: number;
  private inactivityMs = 0;
  private needyCooldownMs = 0;
  /** Shuffled deck of phrase indexes still to be shown; refilled (reshuffled) when empty */
  private needyPhraseDeck: number[] = [];
  private lastNeedyPhrase = -1;
  private lastMischiefKind: MischiefEvent["kind"] | null = null;

  constructor(options: MischiefSchedulerOptions = {}) {
    this.rng = options.rng ?? Math.random;
    this.chaosLevel = isChaosLevel(options.chaosLevel) ? options.chaosLevel : "normal";
    this.windowPerchEnabled = options.enableWindowPerch ?? false;
    this.needyThresholdOverrideMs =
      options.needyInactivityThresholdMs !== undefined &&
      Number.isFinite(options.needyInactivityThresholdMs) &&
      options.needyInactivityThresholdMs > 0
        ? options.needyInactivityThresholdMs
        : null;

    this.nextMischiefInMs = this.scheduleNextIntervalMs(this.getProfile());
  }

  getChaosLevel(): ChaosLevel {
    return this.chaosLevel;
  }

  getProfile(): ChaosProfile {
    const base = CHAOS_PROFILES[this.chaosLevel];
    if (this.needyThresholdOverrideMs === null) {
      return base;
    }
    return {
      ...base,
      needyInactivityThresholdMs: this.needyThresholdOverrideMs,
    };
  }

  getNextMischiefInMs(): number {
    return this.nextMischiefInMs;
  }

  getInactivityMs(): number {
    return this.inactivityMs;
  }

  setChaosLevel(level: ChaosLevel): boolean {
    if (!isChaosLevel(level) || level === this.chaosLevel) {
      return false;
    }
    this.chaosLevel = level;
    const profile = this.getProfile();
    this.nextMischiefInMs = clamp(
      this.scheduleNextIntervalMs(profile),
      profile.intervalMinMs,
      profile.intervalMaxMs,
    );
    return true;
  }

  notifyUserInteraction(): void {
    this.inactivityMs = 0;
    this.needyCooldownMs = 0;
  }

  triggerSummon(cursor: MotionPoint, bounds: UsableMotionBounds): MischiefEvent {
    this.notifyUserInteraction();
    const profile = this.getProfile();
    this.nextMischiefInMs = this.scheduleNextIntervalMs(profile);

    const safeCursor = clampPointToUsableBounds(cursor, bounds);
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const offsetDirection = safeCursor.x > centerX ? -1 : 1;
    const target = clampPointToUsableBounds(
      {
        x: safeCursor.x + offsetDirection * SUMMON_CURSOR_OFFSET_PX,
        y: safeCursor.y - 8,
      },
      bounds,
    );

    this.lastMischiefKind = "summoned";

    const maxSpan = Math.hypot(
      Math.max(0, bounds.maxX - bounds.minX),
      Math.max(0, bounds.maxY - bounds.minY),
    );
    const estimatedTravelMs = Math.ceil((maxSpan / SUMMON_SWIM_SPEED_PX_PER_SEC) * 1000) + 800;

    return {
      kind: "summoned",
      target,
      motionState: "swimming",
      edgeSide: null,
      speedPxPerSec: SUMMON_SWIM_SPEED_PX_PER_SEC,
      emitBubblesCount: 4,
      speechText: null,
      expression: "happy",
      durationMs: Math.max(SUMMON_MIN_DURATION_MS, estimatedTravelMs),
    };
  }

  step(input: MischiefStepInput): MischiefEvent | null {
    if (input.paused || !Number.isFinite(input.deltaMs) || input.deltaMs <= 0) {
      return null;
    }

    const deltaMs = input.deltaMs;
    const profile = this.getProfile();

    this.inactivityMs += deltaMs;
    if (this.needyCooldownMs > 0) {
      this.needyCooldownMs = Math.max(0, this.needyCooldownMs - deltaMs);
    }

    if (this.inactivityMs >= profile.needyInactivityThresholdMs && this.needyCooldownMs <= 0) {
      this.needyCooldownMs = NEEDY_BUBBLE_COOLDOWN_MS;
      const phrase = this.nextNeedyPhrase();
      this.lastMischiefKind = "needy_bubble";

      return {
        kind: "needy_bubble",
        target: null,
        motionState: null,
        edgeSide: null,
        speedPxPerSec: null,
        emitBubblesCount: 2,
        speechText: phrase,
        expression: "curious",
        durationMs: NEEDY_BUBBLE_DURATION_MS,
      };
    }

    this.nextMischiefInMs -= deltaMs;
    if (this.nextMischiefInMs > 0) {
      return null;
    }

    this.nextMischiefInMs = this.scheduleNextIntervalMs(profile);
    return this.createAutonomousMischief(profile, input);
  }

  private createAutonomousMischief(profile: ChaosProfile, input: MischiefStepInput): MischiefEvent {
    const canPerch = input.enableWindowPerch ?? this.windowPerchEnabled;
    if (canPerch && this.lastMischiefKind !== "window_perch") {
      const perchChance =
        profile.level === "calm" ? 0.24 : profile.level === "normal" ? 0.22 : 0.14;
      if (this.nextRandom() < perchChance) {
        return this.createWindowPerchEvent(profile);
      }
    }

    const roll = this.nextRandom();
    const shouldPeekEdge = input.cursor === null || roll < profile.edgePreference;

    if (shouldPeekEdge) {
      return this.createEdgePeekEvent(input.bounds);
    }

    const cursor = input.cursor as MotionPoint;
    const pickCrossFront =
      this.lastMischiefKind === "chase_cursor" ||
      (this.lastMischiefKind !== "cross_front_bubbles" && this.nextRandom() < 0.5);

    if (pickCrossFront) {
      return this.createCrossFrontBubblesEvent(profile, cursor, input.petPosition, input.bounds);
    }

    return this.createChaseCursorEvent(profile, cursor, input.petPosition, input.bounds);
  }

  private createWindowPerchEvent(profile: ChaosProfile): MischiefEvent {
    this.lastMischiefKind = "window_perch";
    return {
      kind: "window_perch",
      target: null,
      motionState: "edge_peek",
      edgeSide: "top",
      speedPxPerSec: Math.round(profile.swimSpeedPxPerSec * 0.92),
      emitBubblesCount: 1,
      speechText: null,
      expression: "curious",
      durationMs: 4_500,
    };
  }

  private createChaseCursorEvent(
    profile: ChaosProfile,
    cursor: MotionPoint,
    petPosition: MotionPoint,
    bounds: UsableMotionBounds,
  ): MischiefEvent {
    const dx = petPosition.x - cursor.x;
    const dy = petPosition.y - cursor.y;
    const dist = Math.hypot(dx, dy);
    const angle = dist > 1 ? Math.atan2(dy, dx) : this.randomRange(-Math.PI, Math.PI);

    const target = clampPointToUsableBounds(
      {
        x: cursor.x + Math.cos(angle) * profile.cursorDistancePx,
        y: cursor.y + Math.sin(angle) * profile.cursorDistancePx,
      },
      bounds,
    );

    this.lastMischiefKind = "chase_cursor";
    return {
      kind: "chase_cursor",
      target,
      motionState: "swimming",
      edgeSide: null,
      speedPxPerSec: profile.swimSpeedPxPerSec,
      emitBubblesCount: 2,
      speechText: null,
      expression: "curious",
      durationMs: 3200,
    };
  }

  private createCrossFrontBubblesEvent(
    profile: ChaosProfile,
    cursor: MotionPoint,
    petPosition: MotionPoint,
    bounds: UsableMotionBounds,
  ): MischiefEvent {
    const crossDir = petPosition.x <= cursor.x ? 1 : -1;
    const passDistance = profile.cursorDistancePx + 56;
    const verticalOffset = this.randomRange(-28, 28);

    const target = clampPointToUsableBounds(
      {
        x: cursor.x + crossDir * passDistance,
        y: cursor.y + verticalOffset,
      },
      bounds,
    );

    this.lastMischiefKind = "cross_front_bubbles";
    return {
      kind: "cross_front_bubbles",
      target,
      motionState: "swimming",
      edgeSide: null,
      speedPxPerSec: Math.round(profile.swimSpeedPxPerSec * 1.12),
      emitBubblesCount: 7,
      speechText: null,
      expression: "happy",
      durationMs: 3000,
    };
  }

  private createEdgePeekEvent(bounds: UsableMotionBounds): MischiefEvent {
    const sides: readonly EdgeSide[] = ["left", "right", "bottom"];
    const sideIndex = Math.floor(this.nextRandom() * sides.length) % sides.length;
    const side = sides[sideIndex] ?? "right";

    const insetX = Math.min(10, (bounds.maxX - bounds.minX) * 0.1);
    const insetY = Math.min(10, (bounds.maxY - bounds.minY) * 0.1);

    let target: MotionPoint;
    if (side === "left") {
      target = {
        x: bounds.minX + insetX,
        y: this.randomRange(bounds.minY + insetY, bounds.maxY - insetY),
      };
    } else if (side === "right") {
      target = {
        x: bounds.maxX - insetX,
        y: this.randomRange(bounds.minY + insetY, bounds.maxY - insetY),
      };
    } else {
      target = {
        x: this.randomRange(bounds.minX + insetX, bounds.maxX - insetX),
        y: bounds.maxY - insetY,
      };
    }

    this.lastMischiefKind = "edge_peek";
    return {
      kind: "edge_peek",
      target: clampPointToUsableBounds(target, bounds),
      motionState: "edge_peek",
      edgeSide: side,
      speedPxPerSec: 78,
      emitBubblesCount: 1,
      speechText: null,
      expression: "curious",
      durationMs: 3600,
    };
  }

  private scheduleNextIntervalMs(profile: ChaosProfile): number {
    return Math.round(this.randomRange(profile.intervalMinMs, profile.intervalMaxMs));
  }

  private nextRandom(): number {
    const raw = this.rng();
    if (!Number.isFinite(raw)) {
      return 0.5;
    }
    return clamp(raw, 0, 0.999999);
  }

  /** Next phrase from a shuffled deck: every phrase shows once before any repeats */
  private nextNeedyPhrase(): string {
    if (this.needyPhraseDeck.length === 0) {
      const deck = NEEDY_PHRASES.map((_, index) => index);
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(this.randomRange(0, i + 1));
        const k = Math.min(i, Math.max(0, j));
        [deck[i], deck[k]] = [deck[k] as number, deck[i] as number];
      }
      // Never the same phrase twice in a row across two decks
      if (deck.length > 1 && deck[deck.length - 1] === this.lastNeedyPhrase) {
        [deck[0], deck[deck.length - 1]] = [deck[deck.length - 1] as number, deck[0] as number];
      }
      this.needyPhraseDeck = deck;
    }
    const index = this.needyPhraseDeck.pop() ?? 0;
    this.lastNeedyPhrase = index;
    return NEEDY_PHRASES[index] ?? "Oi! 💙";
  }

  private randomRange(min: number, max: number): number {
    if (max <= min) {
      return min;
    }
    return min + (max - min) * this.nextRandom();
  }
}

import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events } from "../events/types";

export const highScoreStorageKey = "space-shooter:high-score:v1";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Validate that a parsed value is a nonnegative safe integer high score. */
export function isValidHighScore(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/** Safely acquire `window.localStorage`, returning undefined when unavailable. */
function defaultStorage(): StorageLike | undefined {
  try {
    if (typeof window === "undefined") return undefined;
    return window.localStorage;
  } catch {
    return undefined;
  }
}

/**
 * Browser storage adapter for the dedicated local high score record.
 * Never throws on unavailable/corrupt/failing storage and retains the highest
 * score seen in memory for the current session.
 */
export class HighScoreStorage {
  private inMemoryBest = 0;
  private readonly storage: StorageLike | undefined;

  /** Bind to an injected storage backend (used in tests) or browser `localStorage`. */
  constructor(storage?: StorageLike | null) {
    this.storage = storage === null ? undefined : (storage ?? defaultStorage());
  }

  /** Read and validate the persisted local high score, defaulting to in-memory best (0 initially). */
  load(): number {
    if (!this.storage) return this.inMemoryBest;
    let raw: string | null;
    try {
      raw = this.storage.getItem(highScoreStorageKey);
    } catch {
      return this.inMemoryBest;
    }
    if (raw === null) return this.inMemoryBest;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isValidHighScore(parsed) && parsed > this.inMemoryBest) {
        this.inMemoryBest = parsed;
      }
    } catch {
      // Ignore malformed data and preserve the current in-memory best.
    }
    return this.inMemoryBest;
  }

  /** Subscribe to `highScore:save` and persist strictly higher records safely. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("highScore:save", ({ highScore }) => this.persist(highScore)),
    ]);
  }

  /** Retain the best score in memory and attempt to write it to local storage. */
  private persist(highScore: number): void {
    if (!isValidHighScore(highScore)) return;
    if (highScore <= this.inMemoryBest) return;
    this.inMemoryBest = highScore;
    if (!this.storage) return;
    try {
      this.storage.setItem(highScoreStorageKey, JSON.stringify(highScore));
    } catch {
      // Keep the best score in memory when storage writes are blocked.
    }
  }
}

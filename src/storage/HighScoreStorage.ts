import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events } from "../events/types";

export const highScoreStorageKey = "space-shooter:high-score:v1";

export const leaderboardStorageKey = "space-shooter:leaderboard:v1";
const leaderboardLimit = 10;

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
  private leaderboard?: number[];
  private readonly storage: StorageLike | undefined;

  /** Bind to an injected storage backend (used in tests) or browser `localStorage`. */
  constructor(storage?: StorageLike | null) {
    this.storage = storage === null ? undefined : (storage ?? defaultStorage());
  }

  /** Read JSON defensively. Private browsing and invalid JSON must not stop play. */
  private read(key: string): unknown {
    try {
      const raw = this.storage?.getItem(key);
      return raw ? JSON.parse(raw) : undefined;
    } catch {
      return undefined;
    }
  }

  /** Seed both score views before the first run can replace the legacy best. */
  load(): number {
    const best = this.read(highScoreStorageKey);
    if (isValidHighScore(best))
      this.inMemoryBest = Math.max(best, this.inMemoryBest);
    if (!this.leaderboard) {
      const saved = this.read(leaderboardStorageKey);
      const scores = Array.isArray(saved) ? saved.filter(isValidHighScore) : [];
      scores.sort((a, b) => b - a);
      // Import a pre-leaderboard record once, without duplicating an existing entry.
      if (this.inMemoryBest > (scores[0] ?? 0))
        scores.unshift(this.inMemoryBest);
      this.leaderboard = scores.slice(0, leaderboardLimit);
      this.inMemoryBest = Math.max(this.inMemoryBest, this.leaderboard[0] ?? 0);
    }
    return this.inMemoryBest;
  }

  /** Return a detached ranking that remains available when storage is blocked. */
  loadLeaderboard(): readonly number[] {
    if (!this.leaderboard) this.load();
    return this.leaderboard?.slice() ?? [];
  }

  /** Insert one completed run after existing ties; return its one-based rank if placed. */
  recordScore(score: number): number | null {
    if (!isValidHighScore(score)) return null;
    const scores = [...this.loadLeaderboard()];
    // A second tab may have completed runs since this one loaded. Match ties
    // individually to preserve both stored history and unsaved session scores.
    const saved = this.read(leaderboardStorageKey);
    if (Array.isArray(saved)) {
      const unmatched = scores.slice();
      for (const value of saved.filter(isValidHighScore)) {
        const match = unmatched.indexOf(value);
        if (match < 0) scores.push(value);
        else unmatched.splice(match, 1);
      }
      scores.sort((a, b) => b - a);
      this.leaderboard = scores.slice(0, leaderboardLimit);
    }
    const index = scores.findIndex((value) => score > value);
    const position = index < 0 ? scores.length : index;
    if (position >= leaderboardLimit) return null;
    scores.splice(position, 0, score);
    this.leaderboard = scores.slice(0, leaderboardLimit);
    this.persist(score);
    try {
      this.storage?.setItem(
        leaderboardStorageKey,
        JSON.stringify(this.leaderboard),
      );
    } catch {
      // Keep all qualifying runs for this session even when quota is exhausted.
    }
    return position + 1;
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

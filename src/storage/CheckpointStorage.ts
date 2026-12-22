import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { CheckpointRecord, Events } from "../events/types";
import { isValidCheckpoint } from "../game/CheckpointSystem";

export const checkpointStorageKey = "space-shooter:checkpoint:v1";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface CheckpointLoadResult {
  readonly checkpoint: CheckpointRecord | null;
  readonly error: string | null;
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
 * Browser storage adapter for versioned boss checkpoints. Never throws on
 * unavailable storage, malformed JSON, or failed writes, and preserves the last
 * usable checkpoint in memory when errors occur.
 */
export class CheckpointStorage {
  private lastUsable: CheckpointRecord | null = null;
  private readonly storage: StorageLike | undefined;

  /** Bind to an injected storage backend (used in tests) or browser `localStorage`. */
  constructor(storage?: StorageLike | null) {
    this.storage = storage === null ? undefined : (storage ?? defaultStorage());
  }

  /** Read and validate the persisted checkpoint, returning a recovery message on failure. */
  load(): CheckpointLoadResult {
    if (!this.storage) {
      return {
        checkpoint: this.lastUsable,
        error: "Save storage unavailable. Progress will not persist.",
      };
    }

    let raw: string | null;
    try {
      raw = this.storage.getItem(checkpointStorageKey);
    } catch {
      return {
        checkpoint: this.lastUsable,
        error: "Could not read saved checkpoint. Starting without recovery.",
      };
    }

    if (raw === null) {
      return { checkpoint: this.lastUsable, error: null };
    }

    try {
      const parsed: unknown = JSON.parse(raw);
      if (!isValidCheckpoint(parsed)) {
        return {
          checkpoint: this.lastUsable,
          error: "Saved checkpoint data was invalid and could not be loaded.",
        };
      }
      this.lastUsable = parsed;
      return { checkpoint: parsed, error: null };
    } catch {
      return {
        checkpoint: this.lastUsable,
        error: "Saved checkpoint data was corrupted and could not be loaded.",
      };
    }
  }

  /** Subscribe to `checkpoint:save` and emit either `checkpoint:saved` or `checkpoint:error`. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("checkpoint:save", ({ checkpoint }) =>
        this.persist(loop, checkpoint),
      ),
    ]);
  }

  /** Write a checkpoint to storage while preserving `lastUsable` if persistence fails. */
  private persist(loop: EventLoop<Events>, checkpoint: CheckpointRecord): void {
    if (!this.storage) {
      loop.emit({
        type: "checkpoint:error",
        message: "Save storage unavailable. Progress was not saved.",
      });
      return;
    }

    try {
      this.storage.setItem(checkpointStorageKey, JSON.stringify(checkpoint));
      this.lastUsable = checkpoint;
      loop.emit({ type: "checkpoint:saved", checkpoint });
    } catch {
      loop.emit({
        type: "checkpoint:error",
        message:
          "Failed to save boss checkpoint. Previous valid save was preserved.",
      });
    }
  }
}

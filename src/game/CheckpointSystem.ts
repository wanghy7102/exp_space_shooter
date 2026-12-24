import {
  campaignConfig,
  isBossWaveNumber,
  isUpgradeId,
} from "../config/campaign";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { CheckpointRecord, Events } from "../events/types";

import { maxWeaponLevel } from "../config/weapons";
const checkpointVersion = 1;

/** Pre-M7 records omit the level and resume with a single cannon. */
function validLevel(level: unknown): boolean {
  return (
    level === undefined ||
    (typeof level === "number" &&
      Number.isInteger(level) &&
      level >= 0 &&
      level <= maxWeaponLevel)
  );
}

/** Validate an untrusted parsed value against the versioned checkpoint schema. */
export function isValidCheckpoint(value: unknown): value is CheckpointRecord {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.version !== checkpointVersion) return false;
  if (typeof candidate.completedBossWave !== "number") return false;
  if (!isBossWaveNumber(candidate.completedBossWave)) return false;
  if (typeof candidate.campaignCompleted !== "boolean") return false;
  if (!validLevel(candidate.weaponLevel)) return false;
  if (!isValidUpgradeList(candidate.upgrades)) return false;
  return isValidNextWaveField(
    candidate.completedBossWave,
    candidate.campaignCompleted,
    candidate.nextWave,
  );
}

/** Verify upgrades is a non-empty list of unique valid UpgradeId strings. */
function isValidUpgradeList(value: unknown): boolean {
  if (!Array.isArray(value) || value.length === 0) return false;
  const seen = new Set<string>();
  for (const item of value) {
    if (!isUpgradeId(item) || seen.has(item)) return false;
    seen.add(item);
  }
  return true;
}

/** Verify `nextWave` matches `completedBossWave` and `campaignCompleted`. */
function isValidNextWaveField(
  completedBossWave: number,
  campaignCompleted: boolean,
  nextWave: unknown,
): boolean {
  if (campaignCompleted) {
    return completedBossWave === campaignConfig.totalWaves && nextWave === null;
  }
  return (
    completedBossWave < campaignConfig.totalWaves &&
    nextWave === completedBossWave + 1
  );
}

/** Return true only when a checkpoint represents an unfinished campaign ready to continue. */
export function canContinueCheckpoint(
  checkpoint: CheckpointRecord | null,
): boolean {
  return (
    checkpoint !== null &&
    !checkpoint.campaignCompleted &&
    checkpoint.nextWave !== null
  );
}

/**
 * Create versioned checkpoint save requests strictly after `upgrade:granted`
 * so saved progress always includes the permanent upgrade just earned.
 */
export class CheckpointSystem {
  private latestCheckpoint: CheckpointRecord | null;
  private storageError: string | null;

  /** Seed the system with the last valid checkpoint loaded from storage. */
  constructor(
    initialCheckpoint: CheckpointRecord | null = null,
    initialError: string | null = null,
  ) {
    this.latestCheckpoint = initialCheckpoint;
    this.storageError = initialError;
  }

  /** Subscribe to upgrade grants, storage acknowledgments, and render snapshots. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("upgrade:granted", ({ waveNumber, upgrades, weaponLevel }) =>
        this.requestSave(loop, waveNumber, weaponLevel, upgrades),
      ),
      loop.on("checkpoint:saved", ({ checkpoint }) => {
        this.latestCheckpoint = checkpoint;
        this.storageError = null;
      }),
      loop.on("checkpoint:error", ({ message }) => {
        this.storageError = message;
      }),
      loop.on("render", () =>
        loop.emit({
          type: "render:checkpoint",
          checkpoint: {
            record: this.latestCheckpoint,
            canContinue: canContinueCheckpoint(this.latestCheckpoint),
            storageError: this.storageError,
          },
        }),
      ),
    ]);
  }

  /** Emit a versioned checkpoint save payload for the storage adapter. */
  private requestSave(
    loop: EventLoop<Events>,
    waveNumber: number,
    weaponLevel: number,
    upgrades: readonly CheckpointRecord["upgrades"][number][],
  ): void {
    const campaignCompleted = waveNumber >= campaignConfig.totalWaves;
    const checkpoint: CheckpointRecord = {
      version: checkpointVersion,
      ...(weaponLevel > 0 ? { weaponLevel } : {}),
      completedBossWave: waveNumber,
      nextWave: campaignCompleted ? null : waveNumber + 1,
      upgrades: [...upgrades],
      campaignCompleted,
    };
    loop.emit({ type: "checkpoint:save", checkpoint });
  }
}

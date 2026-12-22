import { enemyConfig, waveOneSchedule, type EnemySpawnSpec } from "../config";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events } from "../events/types";

/**
 * Spawn Wave 1 enemies on schedule and emit `wave:cleared` once every
 * scheduled enemy has been killed or escaped.
 */
export class WaveDirector {
  private elapsedTicks = 0;
  private nextSpawnIndex = 0;
  private nextEnemyId = 1;
  private readonly activeEnemyIds = new Set<number>();
  private resolvedCount = 0;
  private waveCleared = false;

  /** Create a director using the default Wave 1 schedule or a tick-sorted test override. */
  constructor(
    private readonly schedule: readonly EnemySpawnSpec[] = waveOneSchedule,
  ) {}

  /** Subscribe to spawn, resolution, outcome, and render phases. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("spawn", () => this.spawnDue(loop)),
      loop.on("enemy:killed", ({ enemyId }) => this.markResolved(enemyId)),
      loop.on("enemy:escaped", ({ enemyId }) => this.markResolved(enemyId)),
      loop.on("evaluateOutcome", () => this.checkWaveClear(loop)),
      loop.on("render", () =>
        loop.emit({
          type: "render:wave",
          wave: {
            totalEnemies: this.schedule.length,
            remainingEnemies: this.schedule.length - this.resolvedCount,
          },
        }),
      ),
    ]);
  }

  /** Advance the wave tick counter (1-indexed on first spawn) and emit due spawns. */
  private spawnDue(loop: EventLoop<Events>): void {
    this.elapsedTicks += 1;
    let entry = this.schedule[this.nextSpawnIndex];
    while (entry && entry.tick <= this.elapsedTicks) {
      const enemyId = this.nextEnemyId;
      this.nextEnemyId += 1;
      this.activeEnemyIds.add(enemyId);
      this.nextSpawnIndex += 1;
      loop.emit({
        type: "enemy:spawn",
        enemyId,
        kind: entry.kind,
        x: entry.x,
        y: enemyConfig.spawnY,
      });
      entry = this.schedule[this.nextSpawnIndex];
    }
  }

  /** Record a unique enemy resolution so duplicate events never double-count. */
  private markResolved(enemyId: number): void {
    if (this.activeEnemyIds.delete(enemyId)) {
      this.resolvedCount += 1;
    }
  }

  /** Emit `wave:cleared` exactly once after all scheduled enemies resolve. */
  private checkWaveClear(loop: EventLoop<Events>): void {
    if (this.waveCleared) return;
    if (this.nextSpawnIndex < this.schedule.length) return;
    if (this.activeEnemyIds.size > 0) return;
    this.waveCleared = true;
    loop.emit({ type: "wave:cleared" });
  }
}

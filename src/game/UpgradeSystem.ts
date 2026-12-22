import { upgradeForBossWave } from "../config/campaign";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events, UpgradeId } from "../events/types";

/**
 * Grant exactly one permanent ship upgrade when each boss wave is cleared.
 * Emits `upgrade:granted` before checkpoints save so saves always include the reward.
 */
export class UpgradeSystem {
  private readonly upgrades: UpgradeId[];
  private readonly grantedWaves = new Set<number>();

  /** Initialize with any permanent upgrades restored from a checkpoint or fixture. */
  constructor(initialUpgrades: readonly UpgradeId[] = []) {
    this.upgrades = [...initialUpgrades];
  }

  /** Subscribe to `wave:cleared` to award boss upgrades exactly once per wave. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("wave:cleared", ({ waveNumber, isBossWave }) =>
        this.maybeGrant(loop, waveNumber, isBossWave),
      ),
    ]);
  }

  /** Grant the boss wave's upgrade once and broadcast the full owned upgrade list. */
  private maybeGrant(
    loop: EventLoop<Events>,
    waveNumber: number,
    isBossWave: boolean,
  ): void {
    if (!isBossWave || this.grantedWaves.has(waveNumber)) return;
    const reward = upgradeForBossWave(waveNumber);
    if (!reward) return;

    this.grantedWaves.add(waveNumber);
    if (!this.upgrades.includes(reward.id)) {
      this.upgrades.push(reward.id);
    }
    loop.emit({
      type: "upgrade:granted",
      waveNumber,
      upgradeId: reward.id,
      upgrades: [...this.upgrades],
    });
  }
}

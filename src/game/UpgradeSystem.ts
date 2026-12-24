import { maxWeaponLevel } from "../config/weapons";
import {
  campaignConfig,
  aftermath,
  rewardModules,
  upgradeScaling,
} from "../config/campaign";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events, UpgradeId } from "../events/types";

const killsPerDrop = { recovery: 2, first: 3, normal: 6, special: 5 } as const;

/**
 * Grant exactly one permanent ship upgrade when each boss wave is cleared.
 * Emits `upgrade:granted` before checkpoints save so saves always include the reward.
 */
export class UpgradeSystem {
  private pendingWave: number | undefined;
  private remainingTicks = 0;
  private upgrades: UpgradeId[];
  private recoveryTarget: number;
  private killsSinceModule = 0;
  private killsSinceSpecial = 0;
  private nextSpecial: "missile" | "blast" = "missile";
  private readonly grantedWaves = new Set<number>();

  /** Initialize with any permanent upgrades restored from a checkpoint or fixture. */
  constructor(
    initialUpgrades: readonly UpgradeId[] = [],
    private weaponLevel = 0,
  ) {
    this.recoveryTarget = weaponLevel;
    this.upgrades = [...initialUpgrades];
  }

  /** Subscribe to `wave:cleared` to award boss upgrades exactly once per wave. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("pickup:collected", ({ kind }) => {
        if (kind !== "weapon" || this.weaponLevel === maxWeaponLevel) return;
        this.weaponLevel++;
        this.recoveryTarget = Math.max(this.recoveryTarget, this.weaponLevel);
        this.notify(loop);
      }),
      loop.on("player:damaged", () => {
        this.weaponLevel = 0;
        // Preserve progress and help even a pilot who lost a legacy plasma core.
        this.recoveryTarget = Math.max(1, this.recoveryTarget);
        this.upgrades = this.upgrades.filter(
          (id) => !upgradeScaling.damageUpgradeIds.includes(id),
        );
        this.notify(loop);
      }),
      loop.on("enemy:killed", (event) => this.drop(loop, event)),
      this.connectRewards(loop),
    ]);
  }
  /** Keep the offer pending until collection, including while the player is paused. */
  private connectRewards(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("wave:cleared", ({ waveNumber, isBossWave }) => {
        if (
          !isBossWave ||
          this.pendingWave ||
          this.grantedWaves.has(waveNumber)
        )
          return;
        this.pendingWave = waveNumber;
        this.remainingTicks = aftermath.burstTicks + aftermath.quietTicks;
        loop.emit({ type: "boss:aftermath", stage: "destroying" });
      }),
      loop.on("move", () => {
        if (this.remainingTicks <= 0 || --this.remainingTicks > 0) return;
        if (this.pendingWave === campaignConfig.totalWaves)
          this.grant(loop, "vanguard-emblem");
        else loop.emit({ type: "boss:aftermath", stage: "choosing" });
      }),
      loop.on("player:position", ({ x, y }) => {
        if (!this.pendingWave || this.remainingTicks > 0) return;
        const choice = rewardModules.find(
          (module) =>
            Math.hypot(module.x - x, aftermath.moduleY - y) <= aftermath.radius,
        );
        const id = choice?.tiers.find((tier) => !this.upgrades.includes(tier));
        if (id) this.grant(loop, id);
      }),
    ]);
  }

  /** Publish changes without triggering a boss checkpoint. */
  private notify(loop: EventLoop<Events>): void {
    loop.emit({
      type: "loadout:changed",
      weaponLevel: this.weaponLevel,
      upgrades: [...this.upgrades],
    });
  }

  /** Count regular kills across waves. Defer drops on scripted pickup slots to avoid stacking. */
  private drop(
    loop: EventLoop<Events>,
    { isBoss, dropPickup, x, y }: Events["enemy:killed"],
  ): void {
    if (isBoss) return;
    this.killsSinceModule++;
    this.killsSinceSpecial++;
    if (dropPickup) return;
    const moduleInterval =
      this.weaponLevel < this.recoveryTarget
        ? killsPerDrop.recovery
        : this.weaponLevel === 0
          ? killsPerDrop.first
          : killsPerDrop.normal;
    if (
      this.weaponLevel < maxWeaponLevel &&
      this.killsSinceModule >= moduleInterval
    ) {
      this.killsSinceModule = 0;
      loop.emit({ type: "pickup:spawn", kind: "weapon", x, y });
    } else if (this.killsSinceSpecial >= killsPerDrop.special) {
      this.killsSinceSpecial = 0;
      loop.emit({ type: "pickup:spawn", kind: this.nextSpecial, x, y });
      this.nextSpecial = this.nextSpecial === "missile" ? "blast" : "missile";
    }
  }

  /** Grant the boss wave's upgrade once and broadcast the full owned upgrade list. */
  private grant(loop: EventLoop<Events>, upgradeId: UpgradeId): void {
    const waveNumber = this.pendingWave;
    if (!waveNumber) return;
    this.pendingWave = undefined;
    this.grantedWaves.add(waveNumber);
    if (!this.upgrades.includes(upgradeId)) this.upgrades.push(upgradeId);
    loop.emit({
      type: "upgrade:granted",
      waveNumber,
      upgradeId,
      weaponLevel: this.weaponLevel,
      upgrades: [...this.upgrades],
    });
  }
}

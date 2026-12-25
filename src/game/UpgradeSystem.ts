import { maxWeaponLevel } from "../config/weapons";
import { aftermath, dropThresholds } from "../config/campaign";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events } from "../events/types";

/**
 * Manage regular-enemy weapon/special drops with recovery pacing and emit
 * exactly one automatic extra life award after each boss destruction sequence.
 */
export class UpgradeSystem {
  private pendingWave: number | undefined;
  private remainingTicks = 0;
  private runEnded = false;
  private recoveryTarget: number;
  private killsSinceModule = 0;
  private killsSinceSpecial = 0;
  private nextSpecial: "missile" | "blast" = "missile";
  private readonly awardedWaves = new Set<number>();

  /** Initialize with an optional starting cannon weapon stage. */
  constructor(private weaponLevel = 0) {
    this.recoveryTarget = weaponLevel;
  }

  /**
   * Subscribe to pickups, player damage, regular kills, defeat, movement, and
   * boss wave clears so weapon drops, recovery, and extra lives stay synced.
   */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("pickup:collected", ({ kind }) => {
        if (kind !== "weapon" || this.weaponLevel === maxWeaponLevel) return;
        this.weaponLevel++;
        this.recoveryTarget = Math.max(this.recoveryTarget, this.weaponLevel);
        if (this.weaponLevel === maxWeaponLevel) this.killsSinceModule = 0;
        this.notify(loop);
      }),
      loop.on("player:damaged", () => {
        this.weaponLevel = 0;
        this.recoveryTarget = Math.max(1, this.recoveryTarget);
        this.notify(loop);
      }),
      loop.on("player:defeated", () => {
        this.cancelPendingAward();
      }),
      loop.on("run:ended", () => {
        this.cancelPendingAward();
      }),
      loop.on("enemy:killed", (event) => this.drop(loop, event)),
      this.connectBossLifeAwards(loop),
    ]);
  }

  /** Cancel any pending boss extra-life award once the run has ended. */
  private cancelPendingAward(): void {
    this.runEnded = true;
    this.pendingWave = undefined;
    this.remainingTicks = 0;
  }

  /** Start the destruction countdown on boss clear and award one life when it finishes. */
  private connectBossLifeAwards(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("wave:cleared", ({ waveNumber, isBossWave }) => {
        if (
          !isBossWave ||
          this.runEnded ||
          this.pendingWave !== undefined ||
          this.awardedWaves.has(waveNumber)
        ) {
          return;
        }
        this.pendingWave = waveNumber;
        this.remainingTicks = aftermath.burstTicks + aftermath.quietTicks;
        loop.emit({ type: "boss:aftermath", stage: "destroying" });
      }),
      loop.on("move", () => {
        if (this.runEnded || this.pendingWave === undefined) return;
        if (this.remainingTicks <= 0 || --this.remainingTicks > 0) return;
        this.awardLife(loop);
      }),
    ]);
  }

  /** Publish weapon-stage changes to the player entity. */
  private notify(loop: EventLoop<Events>): void {
    loop.emit({
      type: "loadout:changed",
      weaponLevel: this.weaponLevel,
    });
  }

  /** Compute how many regular kills are required before the next cannon drop. */
  private moduleDropInterval(): number {
    if (this.weaponLevel < this.recoveryTarget) return dropThresholds.recovery;
    return this.weaponLevel === 0
      ? dropThresholds.first
      : dropThresholds.normal;
  }

  /**
   * Count regular kills across waves (skipping bosses and freezing module progress
   * at max cannon level). Defer drops on scripted pickup slots and prioritize
   * weapon modules over specials so each kill releases at most one item.
   */
  private drop(
    loop: EventLoop<Events>,
    { isBoss, noUpgradeDrop, dropPickup, x, y }: Events["enemy:killed"],
  ): void {
    if (isBoss || noUpgradeDrop) return;
    if (this.weaponLevel < maxWeaponLevel) this.killsSinceModule++;
    this.killsSinceSpecial++;
    if (dropPickup) return;
    const moduleInterval = this.moduleDropInterval();
    if (
      this.weaponLevel < maxWeaponLevel &&
      this.killsSinceModule >= moduleInterval
    ) {
      this.killsSinceModule = 0;
      loop.emit({ type: "pickup:spawn", kind: "weapon", x, y });
    } else if (this.killsSinceSpecial >= dropThresholds.special) {
      this.killsSinceSpecial = 0;
      loop.emit({ type: "pickup:spawn", kind: this.nextSpecial, x, y });
      this.nextSpecial = this.nextSpecial === "missile" ? "blast" : "missile";
    }
  }

  /** Award exactly one extra life for the cleared boss wave. */
  private awardLife(loop: EventLoop<Events>): void {
    const waveNumber = this.pendingWave;
    if (waveNumber === undefined || this.awardedWaves.has(waveNumber)) return;
    this.pendingWave = undefined;
    this.awardedWaves.add(waveNumber);
    loop.emit({ type: "boss:lifeAwarded", waveNumber });
  }
}

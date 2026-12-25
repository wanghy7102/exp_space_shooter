import { maxWeaponLevel } from "../config/weapons";
import { aftermath, dropThresholds } from "../config/campaign";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { Events } from "../events/types";
import { bossDestructionNodes, getDetonationOrder } from "../utils/bossStaging";

interface PendingDestruction {
  readonly waveNumber: number;
  readonly bossId: number;
  readonly sector: number;
  elapsed: number;
  readonly totalTicks: number;
  emittedImpacts: number;
  emittedFinal: boolean;
}

/**
 * Manage regular-enemy weapon/special drops with recovery pacing, coordinate
 * sector-varied chained boss destruction beats, and award one automatic extra
 * life after the silent beat decays.
 */
export class UpgradeSystem {
  private pending: PendingDestruction | undefined;
  private lastDefeated: { bossId: number; sector: number } | undefined;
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
   * boss wave clears so weapon drops, recovery, destruction beats, and extra lives stay synced.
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
      loop.on("boss:defeated", ({ bossId, sector }) => {
        this.lastDefeated = { bossId, sector };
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

  /** Cancel any pending boss destruction/extra-life award once the run has ended. */
  private cancelPendingAward(): void {
    this.runEnded = true;
    this.pending = undefined;
  }

  /** Start chained destruction on boss clear and award one life after silent beat. */
  private connectBossLifeAwards(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("wave:cleared", ({ waveNumber, isBossWave }) => {
        if (
          !isBossWave ||
          this.runEnded ||
          this.pending !== undefined ||
          this.awardedWaves.has(waveNumber)
        ) {
          return;
        }
        const bossId = this.lastDefeated?.bossId ?? waveNumber;
        const sector = this.lastDefeated?.sector ?? 1;
        this.pending = {
          waveNumber,
          bossId,
          sector,
          elapsed: 0,
          totalTicks: aftermath.burstTicks + aftermath.quietTicks,
          emittedImpacts: 0,
          emittedFinal: false,
        };
        loop.emit({ type: "boss:aftermath", stage: "destroying" });
        this.emitDestructionBeats(loop, this.pending);
      }),
      loop.on("move", () => {
        const pending = this.pending;
        if (this.runEnded || !pending) return;
        pending.elapsed += 1;
        this.emitDestructionBeats(loop, pending);
        if (pending.elapsed >= pending.totalTicks) {
          this.awardLife(loop);
        }
      }),
    ]);
  }

  /** Emit staggered sector-ordered component impact cues and one final blast cue. */
  private emitDestructionBeats(
    loop: EventLoop<Events>,
    pending: PendingDestruction,
  ): void {
    const order = getDetonationOrder(pending.sector);
    const impactCount = bossDestructionNodes.length - 1;
    while (
      pending.emittedImpacts < impactCount &&
      pending.elapsed >= pending.emittedImpacts * aftermath.impactIntervalTicks
    ) {
      const nodeIndex = order[pending.emittedImpacts] ?? pending.emittedImpacts;
      pending.emittedImpacts += 1;
      loop.emit({
        type: "boss:destructionBeat",
        sector: pending.sector,
        bossId: pending.bossId,
        kind: "impact",
        nodeIndex,
      });
    }
    if (!pending.emittedFinal && pending.elapsed >= aftermath.chainTicks) {
      pending.emittedFinal = true;
      loop.emit({
        type: "boss:destructionBeat",
        sector: pending.sector,
        bossId: pending.bossId,
        kind: "final-blast",
        nodeIndex: order[impactCount] ?? impactCount,
      });
    }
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
    const pending = this.pending;
    if (!pending || this.awardedWaves.has(pending.waveNumber)) return;
    this.pending = undefined;
    this.awardedWaves.add(pending.waveNumber);
    loop.emit({ type: "boss:lifeAwarded", waveNumber: pending.waveNumber });
  }
}

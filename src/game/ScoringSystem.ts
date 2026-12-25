import { playerConfig } from "../config";
import { scoringConfig } from "../config/campaign";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { EnemyKind, Events, WaveBonusBreakdown } from "../events/types";

export interface ScoringSystemOptions {
  readonly initialScore?: number;
  readonly initialLives?: number;
}

/**
 * Own score, combo multiplier/window, and per-wave performance bonus
 * calculations. Deduplicates kills, hit projectiles, and wave bonus settlements.
 */
export class ScoringSystem {
  private intermission = false;
  private score: number;
  private lives: number;
  private comboMultiplier = 1;
  private comboTimerTicks = 0;
  private waveShotsFired = 0;
  private readonly waveHitProjectiles = new Set<number>();
  private readonly scoredEnemyIds = new Set<number>();
  private readonly settledWaves = new Set<number>();
  private waveDamageTaken = 0;
  private waveEscaped = 0;
  private activeBossId: number | undefined;
  private lastBonuses: WaveBonusBreakdown | undefined;

  /** Initialize score tracking with optional starting score and life count. */
  constructor(options: ScoringSystemOptions = {}) {
    this.score = Math.max(0, Math.trunc(options.initialScore ?? 0));
    this.lives = options.initialLives ?? playerConfig.initialLives;
  }

  /** Subscribe to combat, wave lifecycle, damage, and render events. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      this.connectWaveEvents(loop),
      this.connectCombatEvents(loop),
      loop.on("move", () => this.tickCombo(loop)),
      loop.on("render", () => this.emitSnapshot(loop)),
    ]);
  }

  /** Subscribe to wave transitions and boss intermission boundaries. */
  private connectWaveEvents(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("wave:start", () => this.resetWaveCounters()),
      loop.on("boss:staging", ({ phase }) => {
        this.intermission =
          phase === "empty-sky" ||
          phase === "rumble" ||
          phase === "shadow" ||
          phase === "approach";
      }),
      loop.on("boss:spawn", ({ bossId }) => {
        this.activeBossId = bossId;
      }),
      loop.on("boss:defeated", () => {
        this.intermission = true;
        this.activeBossId = undefined;
      }),
      loop.on("wave:cleared", ({ waveNumber }) =>
        this.settleWaveBonuses(loop, waveNumber),
      ),
    ]);
  }

  /** Subscribe to shots, hits, kills, escapes, and player life changes. */
  private connectCombatEvents(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("enemy:escaped", () => {
        this.waveEscaped += 1;
      }),
      loop.on("projectile:spawn", ({ owner }) => {
        if (owner === "player") this.waveShotsFired += 1;
      }),
      loop.on("satellite:damaged", ({ projectileId }) => {
        if (projectileId !== undefined)
          this.waveHitProjectiles.add(projectileId);
      }),
      loop.on("satellite:destroyed", ({ projectileId }) => {
        if (projectileId !== undefined)
          this.waveHitProjectiles.add(projectileId);
      }),
      loop.on("collision:playerShotHitEnemy", ({ projectileId, enemyId }) => {
        this.recordEnemyHit(loop, projectileId, enemyId);
      }),
      loop.on("enemy:killed", ({ enemyId, kind, isBoss }) =>
        this.scoreKill(loop, enemyId, kind, Boolean(isBoss)),
      ),
      loop.on("player:damaged", ({ livesRemaining }) =>
        this.handleDamage(loop, livesRemaining),
      ),
      loop.on("player:livesChanged", ({ lives }) => {
        this.lives = Math.max(0, lives);
      }),
    ]);
  }

  /** Track hit accuracy and refresh active combos when hitting the boss. */
  private recordEnemyHit(
    loop: EventLoop<Events>,
    projectileId: number,
    enemyId: number,
  ): void {
    this.waveHitProjectiles.add(projectileId);
    if (enemyId === this.activeBossId && this.comboTimerTicks > 0) {
      this.comboTimerTicks = scoringConfig.comboWindowTicks;
      this.emitUpdated(loop);
    }
  }

  /** Reset per-wave accuracy, escape, and damage tracking while keeping score and combo. */
  private resetWaveCounters(): void {
    this.intermission = false;
    this.waveShotsFired = 0;
    this.waveHitProjectiles.clear();
    this.waveDamageTaken = 0;
    this.waveEscaped = 0;
    this.activeBossId = undefined;
    this.lastBonuses = undefined;
  }

  /** Award deduplicated kill points and advance the combo multiplier within the active window. */
  private scoreKill(
    loop: EventLoop<Events>,
    enemyId: number,
    kind: EnemyKind,
    isBoss: boolean,
  ): void {
    if (this.scoredEnemyIds.has(enemyId)) return;
    this.scoredEnemyIds.add(enemyId);

    this.comboMultiplier =
      this.comboTimerTicks > 0
        ? Math.min(scoringConfig.maxComboMultiplier, this.comboMultiplier + 1)
        : 1;
    this.comboTimerTicks = scoringConfig.comboWindowTicks;

    const basePoints = isBoss
      ? scoringConfig.bossPoints
      : scoringConfig.enemyPoints[kind];
    this.score += basePoints * this.comboMultiplier;
    this.emitUpdated(loop);
  }

  /** Reset active combo and record damage for the current wave's flawless bonus check. */
  private handleDamage(loop: EventLoop<Events>, livesRemaining: number): void {
    this.lives = Math.max(0, livesRemaining);
    this.waveDamageTaken += 1;
    this.comboMultiplier = 1;
    this.comboTimerTicks = 0;
    this.emitUpdated(loop);
  }

  /** Count down the combo window and reset the multiplier once it expires. */
  private tickCombo(loop: EventLoop<Events>): void {
    if (this.intermission) return;
    if (this.comboTimerTicks <= 0) return;
    this.comboTimerTicks -= 1;
    if (this.comboTimerTicks === 0 && this.comboMultiplier !== 1) {
      this.comboMultiplier = 1;
      this.emitUpdated(loop);
    }
  }

  /** Compute and award wave accuracy, survival, and flawless bonuses strictly once. */
  private settleWaveBonuses(loop: EventLoop<Events>, waveNumber: number): void {
    if (this.settledWaves.has(waveNumber)) return;
    this.settledWaves.add(waveNumber);

    const accuracyRatio =
      this.waveShotsFired > 0
        ? Math.min(1, this.waveHitProjectiles.size / this.waveShotsFired)
        : 0;
    const accuracyBonus =
      this.waveShotsFired > 0
        ? Math.round(accuracyRatio * scoringConfig.accuracyMaxBonus)
        : 0;
    const survivalBonus = this.lives * scoringConfig.survivalBonusPerLife;
    const flawlessBonus =
      this.waveDamageTaken === 0 && this.waveEscaped === 0
        ? scoringConfig.flawlessBonus
        : 0;
    const totalBonus = accuracyBonus + survivalBonus + flawlessBonus;

    this.score += totalBonus;
    this.lastBonuses = {
      waveNumber,
      accuracyRatio,
      accuracyBonus,
      survivalBonus,
      flawlessBonus,
      totalBonus,
      escapedCount: this.waveEscaped,
    };
    loop.emit({ type: "score:bonusesSettled", breakdown: this.lastBonuses });
    this.emitUpdated(loop);
  }

  /** Emit the reactive `score:updated` event. */
  private emitUpdated(loop: EventLoop<Events>): void {
    loop.emit({
      type: "score:updated",
      score: this.score,
      comboMultiplier: this.comboMultiplier,
      comboTimerTicks: this.comboTimerTicks,
    });
  }

  /** Emit an immutable score snapshot for rendering and HUD sync. */
  private emitSnapshot(loop: EventLoop<Events>): void {
    loop.emit({
      type: "render:score",
      score: {
        score: this.score,
        comboMultiplier: this.comboMultiplier,
        comboTimerTicks: this.comboTimerTicks,
        lastBonuses: this.lastBonuses,
      },
    });
  }
}

import { fireCurrentPattern } from "../utils/bossVolley";
import { playerConfig } from "../config";
import { bossConfig, type BossWaveSpec } from "../config/campaign";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { BossSnapshot, Events } from "../events/types";

type BossPhase = "entering" | "patrol" | "telegraph";

interface BossRecord {
  stage: 1 | 2 | 3;
  shielded: boolean;
  leftHp: number;
  rightHp: number;
  readonly id: number;
  readonly waveNumber: number;
  readonly spec: BossWaveSpec;
  x: number;
  y: number;
  hp: number;
  dirX: -1 | 1;
  phase: BossPhase;
  phaseTimerTicks: number;
  patternIndex: number;
  phase2VolleyCount: number;
  phase3VolleyCount: number;
  ageTicks: number;
}

/**
 * Own the active boss entity: entrance, patrol, attack telegraph, deterministic
 * projectile patterns, HP tracking, and single-defeat enforcement.
 */
export class Boss {
  private boss: BossRecord | undefined;
  private targetX: number = playerConfig.startX;
  private targetY: number = playerConfig.startY;

  /** Subscribe to wave transitions, player tracking, combat phases, and render snapshots. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("wave:start", () => {
        this.boss = undefined;
      }),
      loop.on("player:position", ({ x, y }) => {
        this.targetX = x;
        this.targetY = y;
      }),
      loop.on("boss:spawn", ({ bossId, waveNumber, spec }) => {
        this.spawnBoss(bossId, waveNumber, spec);
      }),
      loop.on("move", () => this.step(loop)),
      loop.on("collectColliders", () => this.emitCollider(loop)),
      loop.on(
        "collision:playerShotHitEnemy",
        ({ enemyId, damage, wingDamage, x, spreadRay }) =>
          this.applyDamage(loop, enemyId, damage, x, spreadRay, wingDamage),
      ),
      loop.on("render", () =>
        loop.emit({ type: "render:boss", boss: this.createSnapshot() }),
      ),
    ]);
  }

  /** Initialize a fresh boss record entering from above the top playfield edge. */
  private spawnBoss(
    bossId: number,
    waveNumber: number,
    spec: BossWaveSpec,
  ): void {
    this.boss = {
      id: bossId,
      waveNumber,
      spec,
      x: bossConfig.spawnX,
      y: bossConfig.spawnY,
      hp: spec.maxHp,
      stage: 1,
      shielded: true,
      leftHp: Math.ceil(spec.maxHp * bossConfig.cannonHealthFraction),
      rightHp: Math.ceil(spec.maxHp * bossConfig.cannonHealthFraction),
      dirX: 1,
      phase: "entering",
      phaseTimerTicks: spec.attackCooldownTicks,
      patternIndex: 0,
      phase2VolleyCount: 0,
      phase3VolleyCount: 0,
      ageTicks: 0,
    };
  }

  /** Advance boss motion, telegraph countdown, and pattern firing. */
  private step(loop: EventLoop<Events>): void {
    const boss = this.boss;
    if (!boss) return;

    boss.ageTicks += 1;
    if (boss.phase === "entering") {
      boss.y += bossConfig.enterSpeedPxPerTick;
      if (boss.y >= bossConfig.patrolY) {
        boss.y = bossConfig.patrolY;
        boss.phase = "telegraph";
        boss.phaseTimerTicks = boss.spec.telegraphTicks;
      }
      return;
    }

    this.advancePatrol(boss);
    boss.phaseTimerTicks -= 1;
    if (boss.phaseTimerTicks > 0) return;

    if (boss.phase === "patrol") {
      boss.phase = "telegraph";
      boss.phaseTimerTicks = boss.spec.telegraphTicks;
      return;
    }

    boss.shielded = false;
    fireCurrentPattern(loop, boss, this.targetX, this.targetY);
    if (boss.stage === 2) boss.phase2VolleyCount += 1;
    if (boss.stage === 3) boss.phase3VolleyCount += 1;
    boss.patternIndex = (boss.patternIndex + 1) % boss.spec.patterns.length;
    boss.phase = "patrol";
    boss.phaseTimerTicks = Math.ceil(
      boss.spec.attackCooldownTicks * bossConfig.stageCooldown[boss.stage],
    );
  }

  /** Sweep the boss horizontally between clamped bounds with optional vertical bobbing. */
  private advancePatrol(boss: BossRecord): void {
    boss.x +=
      boss.dirX *
      boss.spec.patrolSpeedPxPerTick *
      bossConfig.stageSpeed[boss.stage];
    if (boss.x <= bossConfig.minX) {
      boss.x = bossConfig.minX;
      boss.dirX = 1;
    } else if (boss.x >= bossConfig.maxX) {
      boss.x = bossConfig.maxX;
      boss.dirX = -1;
    }

    if (boss.spec.verticalBobAmplitudePx > 0) {
      const bobPhase =
        (boss.ageTicks * Math.PI * 2) / bossConfig.verticalBobPeriodTicks;
      boss.y =
        bossConfig.patrolY +
        Math.sin(bobPhase) * boss.spec.verticalBobAmplitudePx;
    }
  }

  /** Expose one hull segment at a time so even a piercing volley cannot skip the next warning. */
  private emitCollider(loop: EventLoop<Events>): void {
    const boss = this.boss;
    if (!boss || boss.shielded) return;
    const reservedHull = Math.floor(((3 - boss.stage) * boss.spec.maxHp) / 3);
    loop.emit({
      type: "collider:enemy",
      enemyId: boss.id,
      hp: boss.hp - reservedHull,
      isBoss: true,
      box: {
        x: boss.x,
        y: boss.y,
        halfWidth: bossConfig.hitHalfWidth,
        halfHeight: bossConfig.hitHalfHeight,
      },
    });
  }

  /** Track wing damage and trigger a full warning when the attack changes. */
  private damageBattery(boss: BossRecord, x: number, damage: number) {
    const offset = x - boss.x;
    if (Math.abs(offset) >= bossConfig.cannonInnerEdge) {
      const side = offset < 0 ? "leftHp" : "rightHp";
      boss[side] = Math.max(0, boss[side] - damage);
    }
    // Crossing a third of hull health brings the next warning forward, never skips it.
    const stage =
      boss.hp * 3 <= boss.spec.maxHp
        ? 3
        : boss.hp * 3 <= 2 * boss.spec.maxHp
          ? 2
          : 1;
    if (stage !== boss.stage && boss.phase !== "entering") {
      boss.shielded = true;
      boss.phase = "telegraph";
      boss.phaseTimerTicks = boss.spec.telegraphTicks;
    }
    boss.stage = stage;
  }

  /** Reduce boss HP and clear state before emitting defeat to block duplicate lethal hits. */
  private applyDamage(
    loop: EventLoop<Events>,
    enemyId: number,
    damage: number,
    x?: number,
    spreadRay?: boolean,
    wingDamage?: number,
  ): void {
    const boss = this.boss;
    if (!boss || boss.id !== enemyId) return;
    const rawDamage = Math.max(1, damage);
    const mountDamage = Math.max(1, wingDamage ?? rawDamage);
    // Outer spread rays deal glancing chip damage to main hull while hitting wings at full force.
    const hullDamage = spreadRay ? bossConfig.spreadRayHullDamage : rawDamage;
    boss.hp -= hullDamage;
    if (boss.hp > 0) {
      this.damageBattery(boss, x ?? boss.x, mountDamage);
      return;
    }

    this.boss = undefined;
    loop.emit({
      type: "boss:defeated",
      bossId: boss.id,
      waveNumber: boss.waveNumber,
      sector: boss.spec.sector,
      name: boss.spec.name,
      x: boss.x,
      y: boss.y,
    });
    loop.emit({
      type: "enemy:killed",
      enemyId: boss.id,
      kind: "shooter",
      isBoss: true,
      x: boss.x,
      y: boss.y,
    });
  }

  /** Build an immutable snapshot for boss rendering and HUD health/warning display. */
  private createSnapshot(): BossSnapshot | undefined {
    const boss = this.boss;
    if (!boss) return undefined;
    const telegraphing = boss.phase === "telegraph";
    const telegraphProgress = telegraphing
      ? 1 - boss.phaseTimerTicks / Math.max(1, boss.spec.telegraphTicks)
      : 0;
    return {
      id: boss.id,
      name: boss.spec.name,
      sector: boss.spec.sector,
      x: boss.x,
      y: boss.y,
      hp: Math.max(0, boss.hp),
      maxHp: boss.spec.maxHp,
      shielded: boss.shielded,
      stage: boss.stage,
      leftHp: boss.leftHp,
      rightHp: boss.rightHp,
      telegraphing,
      telegraphProgress: Math.min(1, Math.max(0, telegraphProgress)),
      entering: boss.phase === "entering",
    };
  }
}

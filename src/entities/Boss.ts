import { playerConfig, projectileConfig } from "../config";
import {
  bossConfig,
  type BossAttackPattern,
  type BossWaveSpec,
} from "../config/campaign";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { BossSnapshot, Events } from "../events/types";

type BossPhase = "entering" | "patrol" | "telegraph";

interface BossRecord {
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
  ageTicks: number;
}

/** Return the unit vector from origin to target, defaulting straight down. */
function aimUnitVector(
  originX: number,
  originY: number,
  targetX: number,
  targetY: number,
): { readonly x: number; readonly y: number } {
  const dx = targetX - originX;
  const dy = targetY - originY;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) return { x: 0, y: 1 };
  return { x: dx / distance, y: dy / distance };
}

/** Rotate a 2D vector by `angleRad` radians. */
function rotateVector(
  vx: number,
  vy: number,
  angleRad: number,
): { readonly x: number; readonly y: number } {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  return { x: vx * cos - vy * sin, y: vx * sin + vy * cos };
}

/** Map spread pattern names to odd projectile counts. */
function spreadCountFor(pattern: BossAttackPattern): number {
  if (pattern === "spread-3") return 3;
  if (pattern === "spread-5") return 5;
  return 7;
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
      loop.on("collision:playerShotHitEnemy", ({ enemyId, damage }) =>
        this.applyDamage(loop, enemyId, damage),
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
      dirX: 1,
      phase: "entering",
      phaseTimerTicks: spec.attackCooldownTicks,
      patternIndex: 0,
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
        boss.phase = "patrol";
        boss.phaseTimerTicks = boss.spec.attackCooldownTicks;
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

    this.fireCurrentPattern(loop, boss);
    boss.patternIndex = (boss.patternIndex + 1) % boss.spec.patterns.length;
    boss.phase = "patrol";
    boss.phaseTimerTicks = boss.spec.attackCooldownTicks;
  }

  /** Sweep the boss horizontally between clamped bounds with optional vertical bobbing. */
  private advancePatrol(boss: BossRecord): void {
    boss.x += boss.dirX * boss.spec.patrolSpeedPxPerTick;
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

  /** Emit the projectile volley for the boss's active attack pattern. */
  private fireCurrentPattern(loop: EventLoop<Events>, boss: BossRecord): void {
    const pattern = boss.spec.patterns[boss.patternIndex] ?? "spread-3";
    const muzzleY =
      boss.y + bossConfig.halfHeight + projectileConfig.enemy.halfHeight;
    const speed = boss.spec.shotSpeedPxPerTick;

    if (pattern === "aimed-burst-2" || pattern === "aimed-burst-3") {
      const count = pattern === "aimed-burst-2" ? 2 : 3;
      this.fireAimedBurst(loop, boss.x, muzzleY, speed, count);
      return;
    }

    const count = spreadCountFor(pattern);
    const halfSpan = (count - 1) / 2;
    for (let i = 0; i < count; i++) {
      const angle = (i - halfSpan) * bossConfig.spreadAngleStepRad;
      const dir = rotateVector(0, 1, angle);
      loop.emit({
        type: "projectile:spawn",
        owner: "enemy",
        x: boss.x,
        y: muzzleY,
        vx: dir.x * speed,
        vy: dir.y * speed,
      });
    }
  }

  /** Emit a narrow aimed volley directed at the player's last known position. */
  private fireAimedBurst(
    loop: EventLoop<Events>,
    originX: number,
    originY: number,
    speed: number,
    count: number,
  ): void {
    const aim = aimUnitVector(originX, originY, this.targetX, this.targetY);
    const halfSpan = (count - 1) / 2;
    for (let i = 0; i < count; i++) {
      const offset = i - halfSpan;
      const dir = rotateVector(
        aim.x,
        aim.y,
        offset * bossConfig.aimedBurstSpreadRad,
      );
      loop.emit({
        type: "projectile:spawn",
        owner: "enemy",
        x: originX + offset * bossConfig.aimedBurstOffsetPx,
        y: originY,
        vx: dir.x * speed,
        vy: dir.y * speed,
      });
    }
  }

  /** Emit the boss collider once it enters the visible playfield. */
  private emitCollider(loop: EventLoop<Events>): void {
    const boss = this.boss;
    if (!boss || boss.y + bossConfig.halfHeight <= 0) return;
    loop.emit({
      type: "collider:enemy",
      enemyId: boss.id,
      hp: boss.hp,
      box: {
        x: boss.x,
        y: boss.y,
        halfWidth: bossConfig.hitHalfWidth,
        halfHeight: bossConfig.hitHalfHeight,
      },
    });
  }

  /** Reduce boss HP and clear state before emitting defeat to block duplicate lethal hits. */
  private applyDamage(
    loop: EventLoop<Events>,
    enemyId: number,
    damage: number,
  ): void {
    const boss = this.boss;
    if (!boss || boss.id !== enemyId) return;
    boss.hp -= Math.max(1, damage);
    if (boss.hp > 0) return;

    this.boss = undefined;
    loop.emit({
      type: "boss:defeated",
      bossId: boss.id,
      waveNumber: boss.waveNumber,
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
      telegraphing,
      telegraphProgress: Math.min(1, Math.max(0, telegraphProgress)),
      entering: boss.phase === "entering",
    };
  }
}

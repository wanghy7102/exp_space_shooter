import { enemyConfig, playerConfig, projectileConfig } from "../config";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { EnemyKind, EnemySnapshot, Events } from "../events/types";

interface EnemyRecord {
  readonly id: number;
  readonly kind: EnemyKind;
  readonly spawnX: number;
  x: number;
  y: number;
  ageTicks: number;
  fireCooldownTicks: number;
}

/** Clamp a numeric value into the closed interval `[min, max]`. */
function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Compute the unit direction vector toward the target, defaulting straight down. */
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

/**
 * Own active Wave 1 enemies (straight, zigzag, shooter), advance their paths,
 * fire aimed shots, and enforce single-kill removal on hits.
 */
export class EnemyFleet {
  private readonly enemies = new Map<number, EnemyRecord>();
  private targetX: number = playerConfig.startX;
  private targetY: number = playerConfig.startY;

  /** Subscribe to spawning, player tracking, movement, collision, and render events. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("player:position", ({ x, y }) => {
        this.targetX = x;
        this.targetY = y;
      }),
      loop.on("enemy:spawn", ({ enemyId, kind, x, y }) => {
        this.enemies.set(enemyId, {
          id: enemyId,
          kind,
          spawnX: x,
          x,
          y,
          ageTicks: 0,
          fireCooldownTicks: enemyConfig.shooterFirstFireDelayTicks,
        });
      }),
      loop.on("move", () => this.stepAll(loop)),
      loop.on("collectColliders", () => this.emitColliders(loop)),
      loop.on("collision:playerShotHitEnemy", ({ enemyId }) =>
        this.killEnemy(loop, enemyId),
      ),
      loop.on("render", () =>
        loop.emit({
          type: "render:enemies",
          enemies: this.createSnapshots(),
        }),
      ),
    ]);
  }

  /** Advance every active enemy, removing escaped enemies and firing aimed shots. */
  private stepAll(loop: EventLoop<Events>): void {
    for (const enemy of Array.from(this.enemies.values())) {
      this.advanceEnemy(enemy);
      if (enemy.y > enemyConfig.escapeY) {
        this.enemies.delete(enemy.id);
        loop.emit({
          type: "enemy:escaped",
          enemyId: enemy.id,
          kind: enemy.kind,
        });
        continue;
      }
      if (enemy.kind === "shooter") {
        this.updateShooterWeapon(loop, enemy);
      }
    }
  }

  /** Update position for one enemy based on its movement archetype. */
  private advanceEnemy(enemy: EnemyRecord): void {
    enemy.ageTicks += 1;
    if (enemy.kind === "straight") {
      enemy.y += enemyConfig.straightSpeedPxPerTick;
      return;
    }
    if (enemy.kind === "zigzag") {
      const phase =
        (enemy.ageTicks * Math.PI * 2) / enemyConfig.zigzagPeriodTicks;
      enemy.x = clamp(
        enemy.spawnX + Math.sin(phase) * enemyConfig.zigzagAmplitudePx,
        enemyConfig.minX,
        enemyConfig.maxX,
      );
      enemy.y += enemyConfig.zigzagSpeedPxPerTick;
      return;
    }
    enemy.y += enemyConfig.shooterSpeedPxPerTick;
  }

  /**
   * Count down a shooter's cooldown and emit an aimed projectile when ready.
   * Aims at the last drained `player:position` reaction (1-tick deterministic lag).
   */
  private updateShooterWeapon(
    loop: EventLoop<Events>,
    enemy: EnemyRecord,
  ): void {
    enemy.fireCooldownTicks -= 1;
    if (enemy.fireCooldownTicks > 0) return;
    if (enemy.y >= enemyConfig.shooterMaxFireY) return;

    const muzzleY =
      enemy.y + enemyConfig.halfHeight + projectileConfig.enemy.halfHeight;
    const direction = aimUnitVector(
      enemy.x,
      muzzleY,
      this.targetX,
      this.targetY,
    );
    const speed = projectileConfig.enemy.speedPxPerTick;
    loop.emit({
      type: "projectile:spawn",
      owner: "enemy",
      x: enemy.x,
      y: muzzleY,
      vx: direction.x * speed,
      vy: direction.y * speed,
    });
    enemy.fireCooldownTicks = enemyConfig.shooterFireIntervalTicks;
  }

  /** Emit collision boxes for all surviving enemies. */
  private emitColliders(loop: EventLoop<Events>): void {
    for (const enemy of this.enemies.values()) {
      loop.emit({
        type: "collider:enemy",
        enemyId: enemy.id,
        box: {
          x: enemy.x,
          y: enemy.y,
          halfWidth: enemyConfig.halfWidth,
          halfHeight: enemyConfig.halfHeight,
        },
      });
    }
  }

  /** Remove an enemy once and emit `enemy:killed`, ignoring duplicate hits. */
  private killEnemy(loop: EventLoop<Events>, enemyId: number): void {
    const enemy = this.enemies.get(enemyId);
    if (!enemy) return;
    this.enemies.delete(enemyId);
    loop.emit({
      type: "enemy:killed",
      enemyId: enemy.id,
      kind: enemy.kind,
      x: enemy.x,
      y: enemy.y,
    });
  }

  /** Build immutable snapshots for rendering. */
  private createSnapshots(): EnemySnapshot[] {
    const snapshots: EnemySnapshot[] = [];
    for (const enemy of this.enemies.values()) {
      snapshots.push({
        id: enemy.id,
        kind: enemy.kind,
        x: enemy.x,
        y: enemy.y,
      });
    }
    return snapshots;
  }
}

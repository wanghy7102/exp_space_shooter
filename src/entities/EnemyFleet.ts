import {
  advanceFormation,
  isFullyVisibleInViewport,
  isLowerFlank,
  sideEntry,
} from "../utils/flightPaths";
import {
  formationConfig,
  viewport,
  type FlightPath,
  enemyConfig,
  playerConfig,
  projectileConfig,
} from "../config";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type {
  EnemyKind,
  EnemySnapshot,
  Events,
  PickupKind,
} from "../events/types";

interface EnemyRecord {
  readonly path?: FlightPath;
  diveX?: number;
  readonly id: number;
  readonly kind: EnemyKind;
  readonly spawnX: number;
  readonly maxHp: number;
  readonly speedMultiplier: number;
  readonly dropPickup?: PickupKind;
  readonly noUpgradeDrop?: boolean;
  hp: number;
  x: number;
  y: number;
  ageTicks: number;
  visibleTicks: number;
  fireCooldownTicks: number;
}

/** Return true while a lower-flank enemy is still inside its 45-tick protected window. */
function isFlankProtected(enemy: EnemyRecord): boolean {
  return (
    isLowerFlank(enemy.path) &&
    enemy.visibleTicks <= formationConfig.flankProtectionTicks
  );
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
 * Own active regular enemies (straight, zigzag, shooter), advance their paths,
 * fire aimed shots, apply multi-HP damage, and enforce single-kill removal.
 */
export class EnemyFleet {
  private readonly enemies = new Map<number, EnemyRecord>();
  private targetX: number = playerConfig.startX;
  private targetY: number = playerConfig.startY;

  /** Subscribe to spawning, player tracking, movement, collision, wave start, and render events. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("boss:aftermath", () => this.enemies.clear()),
      loop.on("wave:start", () => {
        this.enemies.clear();
      }),
      loop.on("player:position", ({ x, y }) => {
        this.targetX = x;
        this.targetY = y;
      }),
      loop.on("enemy:spawn", (event) => this.spawnEnemy(event)),
      loop.on("move", () => this.stepAll(loop)),
      loop.on("collectColliders", () => this.emitColliders(loop)),
      loop.on("collision:blastHitEnemy", ({ enemyId, damage }) =>
        this.damageEnemy(loop, enemyId, damage),
      ),
      loop.on("collision:playerShotHitEnemy", ({ enemyId, damage }) =>
        this.damageEnemy(loop, enemyId, damage),
      ),
      loop.on("render", () =>
        loop.emit({
          type: "render:enemies",
          enemies: this.createSnapshots(),
        }),
      ),
    ]);
  }

  /** Register a newly spawned enemy with clamped HP and speed multiplier. */
  private spawnEnemy(event: Events["enemy:spawn"]): void {
    const maxHp = Math.max(1, event.hp ?? 1);
    const speedMultiplier = Math.max(0.5, event.speedMultiplier ?? 1);
    this.enemies.set(event.enemyId, {
      id: event.enemyId,
      path: event.path,
      kind: event.kind,
      spawnX: event.x,
      maxHp,
      hp: maxHp,
      speedMultiplier,
      dropPickup: event.dropPickup,
      noUpgradeDrop: event.noUpgradeDrop,
      ...sideEntry(event),
      ageTicks: 0,
      visibleTicks: 0,
      fireCooldownTicks: Math.max(
        15,
        Math.round(enemyConfig.shooterFirstFireDelayTicks / speedMultiplier),
      ),
    });
  }

  /** Advance every active enemy, removing escaped enemies and firing aimed shots. */
  private stepAll(loop: EventLoop<Events>): void {
    for (const enemy of Array.from(this.enemies.values())) {
      this.advanceEnemy(enemy);
      if (
        isLowerFlank(enemy.path) &&
        isFullyVisibleInViewport(enemy.x, enemy.y)
      ) {
        enemy.visibleTicks += 1;
      }
      if (
        enemy.y > enemyConfig.escapeY ||
        enemy.x < -enemyConfig.halfWidth ||
        enemy.x > viewport.width + enemyConfig.halfWidth
      ) {
        this.enemies.delete(enemy.id);
        loop.emit({
          type: "enemy:escaped",
          enemyId: enemy.id,
          kind: enemy.kind,
        });
        continue;
      }
      if (enemy.kind === "shooter" && !isFlankProtected(enemy)) {
        this.updateShooterWeapon(loop, enemy);
      }
    }
  }

  /** Update position for one enemy based on its movement archetype and speed multiplier. */
  private advanceEnemy(enemy: EnemyRecord): void {
    enemy.ageTicks += 1;
    if (enemy.path) {
      advanceFormation(enemy, enemy.path, this.targetX);
      return;
    }
    if (enemy.kind === "straight") {
      enemy.y += enemyConfig.straightSpeedPxPerTick * enemy.speedMultiplier;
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
      enemy.y += enemyConfig.zigzagSpeedPxPerTick * enemy.speedMultiplier;
      return;
    }
    enemy.y += enemyConfig.shooterSpeedPxPerTick * enemy.speedMultiplier;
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
    const speed =
      projectileConfig.enemy.speedPxPerTick *
      Math.min(1.35, enemy.speedMultiplier);
    loop.emit({
      type: "projectile:spawn",
      owner: "enemy",
      x: enemy.x,
      y: muzzleY,
      vx: direction.x * speed,
      vy: direction.y * speed,
    });
    enemy.fireCooldownTicks = Math.max(
      45,
      Math.round(enemyConfig.shooterFireIntervalTicks / enemy.speedMultiplier),
    );
  }

  /** Emit collision boxes and remaining HP for all surviving enemies. */
  private emitColliders(loop: EventLoop<Events>): void {
    for (const enemy of this.enemies.values()) {
      loop.emit({
        type: "collider:enemy",
        enemyId: enemy.id,
        hp: enemy.hp,
        contactHarmless: isFlankProtected(enemy),
        box: {
          x: enemy.x,
          y: enemy.y,
          halfWidth: enemyConfig.hitHalfWidth,
          halfHeight: enemyConfig.hitHalfHeight,
        },
      });
    }
  }

  /** Apply shot damage and emit `enemy:killed` exactly once when HP reaches zero. */
  private damageEnemy(
    loop: EventLoop<Events>,
    enemyId: number,
    damage: number,
  ): void {
    const enemy = this.enemies.get(enemyId);
    if (!enemy) return;
    enemy.hp -= Math.max(1, damage);
    if (enemy.hp > 0) return;

    this.enemies.delete(enemyId);
    loop.emit({
      type: "enemy:killed",
      enemyId: enemy.id,
      kind: enemy.kind,
      x: enemy.x,
      y: enemy.y,
      dropPickup: enemy.dropPickup,
      ...(enemy.noUpgradeDrop ? { noUpgradeDrop: true } : {}),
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
        hp: enemy.hp,
        maxHp: enemy.maxHp,
        ...(isFlankProtected(enemy) ? { protected: true } : {}),
      });
    }
    return snapshots;
  }
}

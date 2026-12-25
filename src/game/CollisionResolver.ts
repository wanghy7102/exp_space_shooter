import { satelliteConfig } from "../config";
import { bossConfig } from "../config/campaign";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type {
  ColliderBox,
  Events,
  HazardKind,
  PickupKind,
  ProjectileOwner,
} from "../events/types";

interface SatelliteCandidate {
  readonly box: ColliderBox;
  readonly kind: HazardKind;
  readonly hp: number;
  readonly blastRadius: number;
  readonly damage: number;
}

interface EnemyCandidate {
  readonly enemyId: number;
  readonly box: ColliderBox;
  readonly hp: number;
  readonly isBoss?: boolean;
  readonly contactHarmless?: boolean;
}

interface ProjectileCandidate {
  readonly projectileId: number;
  readonly owner: ProjectileOwner;
  readonly box: ColliderBox;
  readonly damage: number;
  readonly pierce?: boolean;
  readonly spreadRay?: boolean;
}

interface PickupCandidate {
  readonly pickupId: number;
  readonly kind: PickupKind;
  readonly box: ColliderBox;
}

/** Return the projectile contact point clamped to the struck target box. */
function clampImpactPoint(
  shotBox: ColliderBox,
  enemyBox: ColliderBox,
): { readonly x: number; readonly y: number } {
  return {
    x: Math.min(
      enemyBox.x + enemyBox.halfWidth,
      Math.max(enemyBox.x - enemyBox.halfWidth, shotBox.x),
    ),
    y: Math.min(
      enemyBox.y + enemyBox.halfHeight,
      Math.max(enemyBox.y - enemyBox.halfHeight, shotBox.y),
    ),
  };
}

/** Return true when two axis-aligned bounding boxes strictly overlap. */
function boxesOverlap(a: ColliderBox, b: ColliderBox): boolean {
  return (
    Math.abs(a.x - b.x) < a.halfWidth + b.halfWidth &&
    Math.abs(a.y - b.y) < a.halfHeight + b.halfHeight
  );
}

/**
 * Gather collider candidates during `collectColliders` and emit deduplicated
 * collision outcomes during `resolveCollisions`.
 */
export class CollisionResolver {
  private satellite?: SatelliteCandidate;
  private playerBox: ColliderBox | undefined;
  private readonly enemies: EnemyCandidate[] = [];
  private readonly playerProjectiles: ProjectileCandidate[] = [];
  private readonly enemyProjectiles: ProjectileCandidate[] = [];
  private readonly pickups: PickupCandidate[] = [];

  /** Subscribe to collider collection and resolution phases. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("collectColliders", () => this.resetCandidates()),
      loop.on(
        "collider:satellite",
        ({ box, kind, hp, blastRadius, damage }) => {
          this.satellite = {
            box,
            kind: kind ?? "satellite",
            hp: Math.max(1, hp ?? 1),
            blastRadius: blastRadius ?? satelliteConfig.blastRadius,
            damage: damage ?? satelliteConfig.damage,
          };
        },
      ),
      loop.on("collider:player", ({ box }) => {
        this.playerBox = box;
      }),
      loop.on("collider:enemy", (candidate) => {
        this.enemies.push(candidate);
      }),
      loop.on("collider:pickup", (candidate) => {
        this.pickups.push(candidate);
      }),
      loop.on("collider:projectile", (candidate) => {
        if (candidate.owner === "player") {
          this.playerProjectiles.push(candidate);
        } else {
          this.enemyProjectiles.push(candidate);
        }
      }),
      loop.on("resolveCollisions", () => this.resolve(loop)),
    ]);
  }

  /** Clear candidates at the start of each tick's collection phase. */
  private resetCandidates(): void {
    this.satellite = undefined;
    this.playerBox = undefined;
    this.enemies.length = 0;
    this.playerProjectiles.length = 0;
    this.enemyProjectiles.length = 0;
    this.pickups.length = 0;
  }

  /** Resolve player shots, then hazards, then pickup collection in deterministic order. */
  private resolve(loop: EventLoop<Events>): void {
    this.resolveSatellite(loop);
    const destroyedEnemies = this.resolvePlayerShots(loop);
    this.resolvePlayerHazards(loop, destroyedEnemies);
    this.resolvePlayerPickups(loop);
  }

  /**
   * Match overlapping player shots against the active hazard first. Multi-HP
   * hazards absorb shots before detonating (consuming each colliding bolt,
   * including piercing shots, per M8 interception rules); destroying one
   * applies radial splash damage to nearby regular enemies.
   */
  private resolveSatellite(loop: EventLoop<Events>): void {
    const hazard = this.satellite;
    if (!hazard) return;
    const { box, kind, blastRadius, damage: blastDamage } = hazard;
    const { x, y } = box;
    let remainingHp = hazard.hp;

    for (let i = 0; i < this.playerProjectiles.length;) {
      const shot = this.playerProjectiles[i];
      if (!shot || !boxesOverlap(shot.box, box)) {
        i += 1;
        continue;
      }
      this.playerProjectiles.splice(i, 1);
      const { projectileId } = shot;
      loop.emit({ type: "projectile:consume", projectileId });
      remainingHp -= Math.max(1, shot.damage);
      if (remainingHp > 0) {
        loop.emit({
          type: "satellite:damaged",
          damage: Math.max(1, shot.damage),
          projectileId,
        });
        continue;
      }
      loop.emit({
        type: "satellite:destroyed",
        x,
        y,
        projectileId,
        kind,
        blastRadius,
      });
      this.applyHazardBlast(loop, x, y, blastRadius, blastDamage);
      return;
    }

    if (this.playerBox && boxesOverlap(this.playerBox, box)) {
      loop.emit({ type: "satellite:destroyed", x, y, kind, blastRadius });
      loop.emit({ type: "player:hit", source: "satellite" });
    }
  }

  /** Damage nearby regular enemies (skipping bosses) and update candidate HP immediately. */
  private applyHazardBlast(
    loop: EventLoop<Events>,
    x: number,
    y: number,
    blastRadius: number,
    blastDamage: number,
  ): void {
    for (const [i, enemy] of this.enemies.entries()) {
      if (enemy.isBoss) continue;
      if (Math.hypot(enemy.box.x - x, enemy.box.y - y) > blastRadius) continue;
      const damage = Math.min(enemy.hp, blastDamage);
      loop.emit({
        type: "collision:blastHitEnemy",
        enemyId: enemy.enemyId,
        damage,
      });
      this.enemies[i] = { ...enemy, hp: enemy.hp - damage };
    }
  }

  /**
   * Match each player shot against living enemies in bottom-to-top spatial order.
   * Non-piercing shots stop on their first hit; piercing shots carry excess
   * damage through destroyed enemies until damage is depleted.
   */
  private resolvePlayerShots(loop: EventLoop<Events>): Set<number> {
    const destroyedEnemies = new Set<number>();
    const remainingHp = new Map(this.enemies.map((e) => [e.enemyId, e.hp]));
    for (const enemy of this.enemies) {
      if (enemy.hp === 0) destroyedEnemies.add(enemy.enemyId);
    }
    for (const shot of this.playerProjectiles) {
      this.resolveShotAgainstEnemies(loop, shot, remainingHp, destroyedEnemies);
    }
    return destroyedEnemies;
  }

  /** Apply one player projectile against overlapping enemies in bottom-to-top order. */
  private resolveShotAgainstEnemies(
    loop: EventLoop<Events>,
    shot: ProjectileCandidate,
    remainingHp: Map<number, number>,
    destroyedEnemies: Set<number>,
  ): void {
    const candidates = this.enemies
      .filter(
        (enemy) =>
          !destroyedEnemies.has(enemy.enemyId) &&
          boxesOverlap(shot.box, enemy.box),
      )
      // Player shots travel upward, so higher Y is struck first.
      .sort((a, b) => b.box.y - a.box.y);
    let shotRemaining = shot.damage;
    for (const enemy of candidates) {
      const currentHp = remainingHp.get(enemy.enemyId) ?? enemy.hp;
      const glancedBoss = Boolean(enemy.isBoss && shot.spreadRay);
      const hullCap = glancedBoss
        ? Math.min(shotRemaining, bossConfig.spreadRayHullDamage)
        : shotRemaining;
      const dealt = Math.min(hullCap, currentHp);
      const hpAfterHit = currentHp - dealt;
      remainingHp.set(enemy.enemyId, hpAfterHit);
      if (hpAfterHit <= 0) destroyedEnemies.add(enemy.enemyId);
      // Glancing boss hits stop piercing so remainingDamage never inflates past armor.
      const canPierce =
        !glancedBoss && Boolean(shot.pierce) && shotRemaining > currentHp;
      const wingDamage = glancedBoss ? shotRemaining : dealt;
      shotRemaining = canPierce ? shotRemaining - dealt : 0;
      const impact = clampImpactPoint(shot.box, enemy.box);
      loop.emit({
        type: "collision:playerShotHitEnemy",
        projectileId: shot.projectileId,
        enemyId: enemy.enemyId,
        damage: dealt,
        remainingDamage: shotRemaining,
        wingDamage,
        spreadRay: shot.spreadRay,
        x: impact.x,
        y: impact.y,
      });
      if (shotRemaining <= 0) break;
    }
  }

  /** Emit hits for overlapping enemy projectiles and surviving enemies. */
  private resolvePlayerHazards(
    loop: EventLoop<Events>,
    destroyedEnemies: ReadonlySet<number>,
  ): void {
    const playerBox = this.playerBox;
    if (!playerBox) return;

    for (const shot of this.enemyProjectiles) {
      if (!boxesOverlap(shot.box, playerBox)) continue;
      // Consume overlapping enemy shots even while shielded so they cannot double-hit on expiry.
      loop.emit({
        type: "projectile:consume",
        projectileId: shot.projectileId,
      });
      loop.emit({ type: "player:hit", source: "enemy-projectile" });
    }

    for (const enemy of this.enemies) {
      if (destroyedEnemies.has(enemy.enemyId) || enemy.contactHarmless) {
        continue;
      }
      if (!boxesOverlap(enemy.box, playerBox)) continue;
      loop.emit({ type: "player:hit", source: "enemy" });
    }
  }

  /** Collect every pickup overlapping the player's collider box. */
  private resolvePlayerPickups(loop: EventLoop<Events>): void {
    const playerBox = this.playerBox;
    if (!playerBox) return;

    for (const pickup of this.pickups) {
      if (!boxesOverlap(pickup.box, playerBox)) continue;
      loop.emit({
        type: "collision:playerCollectedPickup",
        pickupId: pickup.pickupId,
        kind: pickup.kind,
      });
    }
  }
}

import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { ColliderBox, Events, ProjectileOwner } from "../events/types";

interface EnemyCandidate {
  readonly enemyId: number;
  readonly box: ColliderBox;
}

interface ProjectileCandidate {
  readonly projectileId: number;
  readonly owner: ProjectileOwner;
  readonly box: ColliderBox;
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
  private playerBox: ColliderBox | undefined;
  private readonly enemies: EnemyCandidate[] = [];
  private readonly playerProjectiles: ProjectileCandidate[] = [];
  private readonly enemyProjectiles: ProjectileCandidate[] = [];

  /** Subscribe to collider collection and resolution phases. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("collectColliders", () => this.resetCandidates()),
      loop.on("collider:player", ({ box }) => {
        this.playerBox = box;
      }),
      loop.on("collider:enemy", (candidate) => {
        this.enemies.push(candidate);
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
    this.playerBox = undefined;
    this.enemies.length = 0;
    this.playerProjectiles.length = 0;
    this.enemyProjectiles.length = 0;
  }

  /** Resolve player shots before hazards so a destroyed enemy cannot also ram the player. */
  private resolve(loop: EventLoop<Events>): void {
    const hitEnemies = this.resolvePlayerShots(loop);
    this.resolvePlayerHazards(loop, hitEnemies);
  }

  /** Match each player shot to at most one living enemy and each enemy to at most one shot. */
  private resolvePlayerShots(loop: EventLoop<Events>): Set<number> {
    const hitEnemies = new Set<number>();
    for (const shot of this.playerProjectiles) {
      for (const enemy of this.enemies) {
        if (hitEnemies.has(enemy.enemyId)) continue;
        if (!boxesOverlap(shot.box, enemy.box)) continue;
        hitEnemies.add(enemy.enemyId);
        loop.emit({
          type: "collision:playerShotHitEnemy",
          projectileId: shot.projectileId,
          enemyId: enemy.enemyId,
        });
        break;
      }
    }
    return hitEnemies;
  }

  /** Emit hits for overlapping enemy projectiles and surviving enemies. */
  private resolvePlayerHazards(
    loop: EventLoop<Events>,
    hitEnemies: ReadonlySet<number>,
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
      if (hitEnemies.has(enemy.enemyId)) continue;
      if (!boxesOverlap(enemy.box, playerBox)) continue;
      loop.emit({ type: "player:hit", source: "enemy" });
    }
  }
}

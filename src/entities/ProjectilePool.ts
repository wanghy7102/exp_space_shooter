import { projectileConfig, viewport } from "../config";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type {
  Events,
  ProjectileOwner,
  ProjectileSnapshot,
} from "../events/types";

interface ProjectileRecord {
  readonly id: number;
  readonly effect?: ProjectileSnapshot["effect"];
  readonly owner: ProjectileOwner;
  readonly halfWidth: number;
  readonly halfHeight: number;
  readonly vx: number;
  readonly vy: number;
  readonly pierce: boolean;
  readonly spreadRay: boolean;
  damage: number;
  x: number;
  y: number;
}

/** Return true once a projectile has fully left the playfield viewport. */
function isOffscreen(shot: ProjectileRecord): boolean {
  return (
    shot.x + shot.halfWidth < 0 ||
    shot.x - shot.halfWidth > viewport.width ||
    shot.y + shot.halfHeight < 0 ||
    shot.y - shot.halfHeight > viewport.height
  );
}

/**
 * Own active player and enemy projectiles, advance their motion, cull offscreen
 * shots, and remove consumed projectiles on impact.
 */
export class ProjectilePool {
  private readonly projectiles = new Map<number, ProjectileRecord>();
  private nextId = 1;

  /** Subscribe to spawn, move, collision, consumption, wave start, and render events. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("boss:aftermath", () => this.projectiles.clear()),
      loop.on("boss:staging", ({ phase }) => {
        if (phase === "clearing-drops" || phase === "empty-sky") {
          for (const [id, shot] of this.projectiles.entries()) {
            if (shot.owner === "enemy") this.projectiles.delete(id);
          }
        }
      }),
      loop.on("wave:start", ({ seamless }) => {
        if (!seamless) this.projectiles.clear();
      }),
      loop.on("projectile:spawn", (event) => this.spawnProjectile(event)),
      loop.on("move", () => this.stepAll()),
      loop.on("collectColliders", () => this.emitColliders(loop)),
      loop.on(
        "collision:playerShotHitEnemy",
        ({ projectileId, remainingDamage }) =>
          this.handlePlayerShotHit(projectileId, remainingDamage),
      ),
      loop.on("projectile:consume", ({ projectileId }) => {
        this.projectiles.delete(projectileId);
      }),
      loop.on("render", () =>
        loop.emit({
          type: "render:projectiles",
          projectiles: this.createSnapshots(),
        }),
      ),
    ]);
  }

  /** Register a newly spawned player or enemy projectile record. */
  private spawnProjectile(event: Events["projectile:spawn"]): void {
    const bounds = projectileConfig[event.owner];
    const id = this.nextId;
    this.nextId += 1;
    this.projectiles.set(id, {
      id,
      owner: event.owner,
      effect: event.effect,
      x: event.x,
      y: event.y,
      vx: event.vx,
      vy: event.vy,
      damage: Math.max(1, event.damage ?? 1),
      halfWidth: event.halfWidth ?? bounds.halfWidth,
      halfHeight: bounds.halfHeight,
      pierce: Boolean(event.pierce),
      spreadRay: Boolean(event.spreadRay),
    });
  }

  /** Reduce remaining damage for piercing hits or remove depleted projectiles. */
  private handlePlayerShotHit(
    projectileId: number,
    remainingDamage?: number,
  ): void {
    const shot = this.projectiles.get(projectileId);
    if (!shot) return;
    if (remainingDamage !== undefined && remainingDamage > 0) {
      shot.damage = remainingDamage;
      return;
    }
    this.projectiles.delete(projectileId);
  }

  /** Advance every active projectile and delete shots that leave the viewport. */
  private stepAll(): void {
    for (const [id, shot] of Array.from(this.projectiles.entries())) {
      shot.x += shot.vx;
      shot.y += shot.vy;
      if (isOffscreen(shot)) {
        this.projectiles.delete(id);
      }
    }
  }

  /** Emit collision boxes and damage values for all active projectiles. */
  private emitColliders(loop: EventLoop<Events>): void {
    for (const shot of this.projectiles.values()) {
      loop.emit({
        type: "collider:projectile",
        projectileId: shot.id,
        owner: shot.owner,
        damage: shot.damage,
        pierce: shot.pierce,
        ...(shot.spreadRay ? { spreadRay: true } : {}),
        box: {
          x: shot.x,
          y: shot.y,
          halfWidth: shot.halfWidth,
          halfHeight: shot.halfHeight,
        },
      });
    }
  }

  /** Build immutable snapshots for rendering. */
  private createSnapshots(): ProjectileSnapshot[] {
    const snapshots: ProjectileSnapshot[] = [];
    for (const shot of this.projectiles.values()) {
      snapshots.push({
        id: shot.id,
        effect: shot.effect,
        owner: shot.owner,
        x: shot.x,
        y: shot.y,
        damage: shot.damage,
        halfWidth: shot.halfWidth,
        pierce: shot.pierce,
      });
    }
    return snapshots;
  }
}

import { playerConfig, projectileConfig } from "../config";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type { AxisInput, Events } from "../events/types";

/** Clamp a numeric value into the closed interval `[min, max]`. */
function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Own player position, queued manual fire, remaining lives, and post-hit
 * invulnerability ticks. Communicates solely through `EventLoop`.
 */
export class Player {
  private x = playerConfig.startX;
  private y = playerConfig.startY;
  private moveX: AxisInput = 0;
  private moveY: AxisInput = 0;
  private fireQueued = false;
  private lives = playerConfig.initialLives;
  private invulnerabilityTicks = 0;

  /** Subscribe to input, simulation phases, damage facts, and render snapshots. */
  connect(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("input:move", ({ x, y }) => {
        this.moveX = x;
        this.moveY = y;
      }),
      loop.on("input:fire", () => {
        this.fireQueued = true;
      }),
      loop.on("move", () => this.step(loop)),
      loop.on("collectColliders", () =>
        loop.emit({
          type: "collider:player",
          box: {
            x: this.x,
            y: this.y,
            halfWidth: playerConfig.halfWidth,
            halfHeight: playerConfig.halfHeight,
          },
        }),
      ),
      loop.on("player:hit", () => this.applyHit(loop)),
      loop.on("render", () =>
        loop.emit({
          type: "render:player",
          player: {
            x: this.x,
            y: this.y,
            lives: this.lives,
            invulnerabilityTicks: this.invulnerabilityTicks,
          },
        }),
      ),
    ]);
  }

  /**
   * Advance invulnerability, move with clamped playfield bounds, publish the
   * current position for aimed enemies, and emit at most one straight-up shot.
   */
  private step(loop: EventLoop<Events>): void {
    // Decrement before collision resolution: hit on tick T sets 90; tick T+89
    // decrements to 1 (last protected tick); tick T+90 reaches 0 (vulnerable).
    if (this.invulnerabilityTicks > 0) {
      this.invulnerabilityTicks -= 1;
    }

    const scale = this.moveX !== 0 && this.moveY !== 0 ? Math.SQRT1_2 : 1;
    const stepDistance = playerConfig.speedPxPerTick * scale;
    this.x = clamp(
      this.x + this.moveX * stepDistance,
      playerConfig.minX,
      playerConfig.maxX,
    );
    this.y = clamp(
      this.y + this.moveY * stepDistance,
      playerConfig.minY,
      playerConfig.maxY,
    );

    loop.emit({ type: "player:position", x: this.x, y: this.y });

    if (this.fireQueued) {
      this.fireQueued = false;
      loop.emit({
        type: "projectile:spawn",
        owner: "player",
        x: this.x,
        y:
          this.y - playerConfig.halfHeight - projectileConfig.player.halfHeight,
        vx: 0,
        vy: -projectileConfig.player.speedPxPerTick,
      });
    }
  }

  /** Apply one unprotected hit, granting brief immunity or ending the run. */
  private applyHit(loop: EventLoop<Events>): void {
    if (this.lives <= 0 || this.invulnerabilityTicks > 0) return;
    this.lives -= 1;

    if (this.lives <= 0) {
      loop.emit({
        type: "player:damaged",
        livesRemaining: 0,
        invulnerabilityTicks: 0,
      });
      loop.emit({ type: "player:defeated" });
      return;
    }

    this.invulnerabilityTicks = playerConfig.invulnerabilityDurationTicks;
    loop.emit({
      type: "player:damaged",
      livesRemaining: this.lives,
      invulnerabilityTicks: this.invulnerabilityTicks,
    });
  }
}

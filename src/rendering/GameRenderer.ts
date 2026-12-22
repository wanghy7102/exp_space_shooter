import type Phaser from "phaser";
import {
  enemyConfig,
  playerConfig,
  projectileConfig,
  viewport,
} from "../config";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type {
  EnemySnapshot,
  Events,
  PlayerSnapshot,
  ProjectileSnapshot,
} from "../events/types";

interface StarSpec {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly alpha: number;
}

const backdropColor = 0x0b1324;
const playerHullColor = 0x72ebd9;
const playerCoreColor = 0xe8fffb;
const shieldBlinkPeriodTicks = 6;
const shieldBlinkHalfPeriod = shieldBlinkPeriodTicks / 2;
const shieldRingRadius = playerConfig.halfWidth + 7;
const straightHullColor = 0xff9f43;
const straightCoreColor = 0xffe5b4;
const zigzagHullColor = 0xd96bff;
const zigzagCoreColor = 0xf6d6ff;
const shooterHullColor = 0xff5c7a;
const shooterCoreColor = 0xffe066;
const enemyShotOuterColor = 0xff5c7a;
const enemyShotInnerColor = 0xffe066;

/** Deterministic static starfield coordinates for crisp, flicker-free depth. */
const stars: readonly StarSpec[] = [
  { x: 42, y: 58, radius: 1.5, alpha: 0.55 },
  { x: 118, y: 122, radius: 1, alpha: 0.4 },
  { x: 204, y: 44, radius: 1.5, alpha: 0.65 },
  { x: 296, y: 96, radius: 1, alpha: 0.45 },
  { x: 382, y: 68, radius: 2, alpha: 0.5 },
  { x: 446, y: 148, radius: 1, alpha: 0.4 },
  { x: 76, y: 214, radius: 1, alpha: 0.35 },
  { x: 162, y: 258, radius: 1.5, alpha: 0.55 },
  { x: 258, y: 192, radius: 1, alpha: 0.4 },
  { x: 344, y: 242, radius: 1.5, alpha: 0.6 },
  { x: 424, y: 292, radius: 1, alpha: 0.35 },
  { x: 34, y: 344, radius: 1.5, alpha: 0.5 },
  { x: 132, y: 394, radius: 1, alpha: 0.45 },
  { x: 222, y: 356, radius: 1.5, alpha: 0.55 },
  { x: 318, y: 418, radius: 1, alpha: 0.4 },
  { x: 408, y: 378, radius: 2, alpha: 0.5 },
  { x: 88, y: 486, radius: 1, alpha: 0.45 },
  { x: 184, y: 528, radius: 1.5, alpha: 0.5 },
  { x: 282, y: 472, radius: 1, alpha: 0.35 },
  { x: 372, y: 534, radius: 1.5, alpha: 0.6 },
  { x: 452, y: 488, radius: 1, alpha: 0.4 },
  { x: 54, y: 594, radius: 1.5, alpha: 0.55 },
  { x: 248, y: 604, radius: 1, alpha: 0.45 },
  { x: 414, y: 612, radius: 1, alpha: 0.4 },
];

/**
 * Draw original geometric placeholder art for the player ship, three enemy
 * archetypes, projectiles, and brief invulnerability shield on `present`.
 */
export class GameRenderer {
  private player: PlayerSnapshot | undefined;
  private enemies: readonly EnemySnapshot[] = [];
  private projectiles: readonly ProjectileSnapshot[] = [];

  /** Subscribe to render snapshots and repaint atomically on `present`. */
  connect(
    loop: EventLoop<Events>,
    graphics: Phaser.GameObjects.Graphics,
  ): Unsubscribe {
    return combineUnsubscribes([
      loop.on("render:player", ({ player }) => {
        this.player = player;
      }),
      loop.on("render:enemies", ({ enemies }) => {
        this.enemies = enemies;
      }),
      loop.on("render:projectiles", ({ projectiles }) => {
        this.projectiles = projectiles;
      }),
      loop.on("present", () => this.drawFrame(graphics)),
    ]);
  }

  /** Repaint the entire playfield for the current frame. */
  private drawFrame(graphics: Phaser.GameObjects.Graphics): void {
    graphics.clear();
    this.drawBackdrop(graphics);
    for (const enemy of this.enemies) {
      this.drawEnemy(graphics, enemy);
    }
    for (const shot of this.projectiles) {
      this.drawProjectile(graphics, shot);
    }
    if (this.player && this.player.lives > 0) {
      this.drawPlayer(graphics, this.player);
    }
  }

  /** Paint the deep-space background and deterministic static stars. */
  private drawBackdrop(graphics: Phaser.GameObjects.Graphics): void {
    graphics.fillStyle(backdropColor, 1);
    graphics.fillRect(0, 0, viewport.width, viewport.height);
    for (const star of stars) {
      graphics.fillStyle(playerCoreColor, star.alpha);
      graphics.fillCircle(star.x, star.y, star.radius);
    }
  }

  /** Draw the cyan delta player fighter and optional invulnerability ring. */
  private drawPlayer(
    graphics: Phaser.GameObjects.Graphics,
    player: PlayerSnapshot,
  ): void {
    const hw = playerConfig.halfWidth;
    const hh = playerConfig.halfHeight;
    const protectedNow = player.invulnerabilityTicks > 0;
    const bodyAlpha =
      protectedNow &&
      player.invulnerabilityTicks % shieldBlinkPeriodTicks >=
        shieldBlinkHalfPeriod
        ? 0.55
        : 1;

    graphics.fillStyle(playerHullColor, bodyAlpha);
    graphics.fillTriangle(
      player.x,
      player.y - hh,
      player.x - hw,
      player.y + hh,
      player.x + hw,
      player.y + hh,
    );
    graphics.fillStyle(playerCoreColor, bodyAlpha);
    graphics.fillTriangle(
      player.x,
      player.y - hh * 0.45,
      player.x - hw * 0.35,
      player.y + hh * 0.55,
      player.x + hw * 0.35,
      player.y + hh * 0.55,
    );

    if (protectedNow) {
      graphics.lineStyle(2, playerHullColor, 0.9);
      graphics.strokeCircle(player.x, player.y, shieldRingRadius);
    }
  }

  /** Draw one enemy silhouette matching its movement and attack archetype. */
  private drawEnemy(
    graphics: Phaser.GameObjects.Graphics,
    enemy: EnemySnapshot,
  ): void {
    const hw = enemyConfig.halfWidth;
    const hh = enemyConfig.halfHeight;

    if (enemy.kind === "straight") {
      graphics.fillStyle(straightHullColor, 1);
      graphics.fillTriangle(
        enemy.x - hw,
        enemy.y - hh,
        enemy.x + hw,
        enemy.y - hh,
        enemy.x,
        enemy.y + hh,
      );
      graphics.fillStyle(straightCoreColor, 1);
      graphics.fillRect(enemy.x - 4, enemy.y - 6, 8, 8);
      return;
    }

    if (enemy.kind === "zigzag") {
      graphics.fillStyle(zigzagHullColor, 1);
      graphics.beginPath();
      graphics.moveTo(enemy.x, enemy.y - hh);
      graphics.lineTo(enemy.x + hw, enemy.y);
      graphics.lineTo(enemy.x, enemy.y + hh);
      graphics.lineTo(enemy.x - hw, enemy.y);
      graphics.closePath();
      graphics.fillPath();
      graphics.fillStyle(zigzagCoreColor, 1);
      graphics.fillCircle(enemy.x, enemy.y, 4);
      return;
    }

    // Twin-pod gunship silhouette for aimed shooters.
    graphics.fillStyle(shooterHullColor, 1);
    graphics.fillRect(enemy.x - hw, enemy.y - hh * 0.7, hw * 2, hh * 1.15);
    graphics.fillRect(enemy.x - hw, enemy.y + hh * 0.15, 7, hh * 0.85);
    graphics.fillRect(enemy.x + hw - 7, enemy.y + hh * 0.15, 7, hh * 0.85);
    graphics.fillStyle(shooterCoreColor, 1);
    graphics.fillCircle(enemy.x, enemy.y - 1, 5);
  }

  /** Draw high-contrast player bolts and enemy orbs. */
  private drawProjectile(
    graphics: Phaser.GameObjects.Graphics,
    shot: ProjectileSnapshot,
  ): void {
    if (shot.owner === "player") {
      const bounds = projectileConfig.player;
      graphics.fillStyle(playerHullColor, 1);
      graphics.fillRect(
        shot.x - bounds.halfWidth,
        shot.y - bounds.halfHeight,
        bounds.width,
        bounds.height,
      );
      graphics.fillStyle(playerCoreColor, 1);
      graphics.fillRect(
        shot.x - 1,
        shot.y - bounds.halfHeight + 2,
        2,
        bounds.height - 4,
      );
      return;
    }

    const radius = projectileConfig.enemy.halfWidth;
    graphics.fillStyle(enemyShotOuterColor, 1);
    graphics.fillCircle(shot.x, shot.y, radius);
    graphics.fillStyle(enemyShotInnerColor, 1);
    graphics.fillCircle(shot.x, shot.y, radius * 0.5);
  }
}

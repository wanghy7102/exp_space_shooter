import type Phaser from "phaser";
import { playerConfig, viewport } from "../config";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type {
  BossSnapshot,
  EnemySnapshot,
  Events,
  PickupSnapshot,
  PlayerSnapshot,
  ProjectileSnapshot,
} from "../events/types";
import {
  drawBossShape,
  drawEnemyShape,
  drawPickupShape,
  drawProjectileShape,
} from "./drawShapes";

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
const tempShieldColor = 0x4da6ff;
const tempShieldRingRadius = playerConfig.halfWidth + 11;
const overchargeColor = 0xffc940;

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
 * Draw original geometric placeholder art for the player ship, regular enemies,
 * bosses (with telegraph warning), pickups, projectiles, and active shields.
 */
export class GameRenderer {
  private player: PlayerSnapshot | undefined;
  private enemies: readonly EnemySnapshot[] = [];
  private boss: BossSnapshot | undefined;
  private pickups: readonly PickupSnapshot[] = [];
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
      loop.on("render:boss", ({ boss }) => {
        this.boss = boss;
      }),
      loop.on("render:pickups", ({ pickups }) => {
        this.pickups = pickups;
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
    if (this.boss) drawBossShape(graphics, this.boss);
    for (const enemy of this.enemies) drawEnemyShape(graphics, enemy);
    for (const pickup of this.pickups) drawPickupShape(graphics, pickup);
    for (const shot of this.projectiles) drawProjectileShape(graphics, shot);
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

  /** Draw the cyan delta player fighter and optional shield/overcharge rings. */
  private drawPlayer(
    graphics: Phaser.GameObjects.Graphics,
    player: PlayerSnapshot,
  ): void {
    const hw = playerConfig.halfWidth;
    const hh = playerConfig.halfHeight;
    const protectedNow = player.invulnerabilityTicks > 0;
    const alpha =
      protectedNow &&
      player.invulnerabilityTicks % shieldBlinkPeriodTicks >=
        shieldBlinkHalfPeriod
        ? 0.55
        : 1;

    graphics.fillStyle(playerHullColor, alpha);
    graphics.fillTriangle(
      player.x,
      player.y - hh,
      player.x - hw,
      player.y + hh,
      player.x + hw,
      player.y + hh,
    );
    graphics.fillStyle(playerCoreColor, alpha);
    graphics.fillTriangle(
      player.x,
      player.y - hh * 0.45,
      player.x - hw * 0.35,
      player.y + hh * 0.55,
      player.x + hw * 0.35,
      player.y + hh * 0.55,
    );
    this.drawPlayerAuras(graphics, player, hw, protectedNow);
  }

  /** Draw post-hit invulnerability, temporary shield, and overcharge rings. */
  private drawPlayerAuras(
    graphics: Phaser.GameObjects.Graphics,
    player: PlayerSnapshot,
    halfWidth: number,
    protectedNow: boolean,
  ): void {
    if (protectedNow) {
      graphics.lineStyle(2, playerHullColor, 0.9);
      graphics.strokeCircle(player.x, player.y, shieldRingRadius);
    }
    if (player.tempShieldTicks > 0) {
      graphics.lineStyle(2, tempShieldColor, 0.95);
      graphics.strokeCircle(player.x, player.y, tempShieldRingRadius);
    }
    if (player.tempOverchargeTicks > 0) {
      graphics.lineStyle(2, overchargeColor, 0.85);
      graphics.strokeCircle(player.x, player.y, halfWidth + 3);
    }
  }
}

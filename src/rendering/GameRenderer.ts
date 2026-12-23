import type Phaser from "phaser";
import { playerConfig } from "../config";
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

const explosionTicks = 24;
const playerHullColor = 0x72ebd9;
const playerCoreColor = 0xe8fffb;
const shieldBlinkPeriodTicks = 6;
const shieldBlinkHalfPeriod = shieldBlinkPeriodTicks / 2;
const shieldRingRadius = playerConfig.halfWidth + 7;
const tempShieldColor = 0x4da6ff;
const tempShieldRingRadius = playerConfig.halfWidth + 11;
const overchargeColor = 0xffc940;

interface Explosion {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  age: number;
}

/** Paint the combat snapshots and tick-driven effects over the space backdrop. */
export class GameRenderer {
  private readonly explosions: Explosion[] = [];
  private readonly reducedMotion = matchMedia(
    "(prefers-reduced-motion: reduce)",
  );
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
      loop.on("enemy:killed", ({ x, y, isBoss }) => {
        this.explosions.push({ x, y, radius: isBoss ? 54 : 21, age: 0 });
      }),
      loop.on("advance", () => this.ageExplosions()),
      loop.on("wave:start", () => {
        this.explosions.length = 0;
      }),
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
    this.drawExplosions(graphics);
    if (this.boss) drawBossShape(graphics, this.boss);
    for (const enemy of this.enemies) drawEnemyShape(graphics, enemy);
    for (const pickup of this.pickups) drawPickupShape(graphics, pickup);
    for (const shot of this.projectiles) drawProjectileShape(graphics, shot);
    if (this.player && this.player.lives > 0) {
      this.drawPlayer(graphics, this.player);
    }
  }

  /** Age effects in simulation ticks and discard expired bursts. */
  private ageExplosions(): void {
    for (const explosion of this.explosions) explosion.age++;
    while ((this.explosions[0]?.age ?? 0) >= explosionTicks)
      this.explosions.shift();
  }

  /** Paint fading thermal cores and debris behind ships and shots. */
  private drawExplosions(graphics: Phaser.GameObjects.Graphics): void {
    for (const explosion of this.explosions) {
      const { x, y, radius, age } = explosion;
      const fraction = age / explosionTicks;
      const opacity = (1 - fraction) * 0.68;
      const size = this.reducedMotion.matches
        ? radius * 0.32
        : radius * (0.28 + fraction);
      graphics.fillStyle(0xea5430, opacity * 0.45);
      graphics.fillCircle(x, y, size);
      graphics.fillStyle(0xffdcaa, opacity);
      graphics.fillCircle(x, y, size * 0.43);
      if (this.reducedMotion.matches) continue;
      for (let index = 0; index < 7; index++) {
        const angle = index * ((Math.PI * 2) / 7);
        graphics.fillCircle(
          x + Math.cos(angle) * size,
          y + Math.sin(angle) * size,
          1.5,
        );
      }
    }
  }

  /** Draw the cyan delta player fighter and optional shield/overcharge rings. */
  private drawPlayer(
    graphics: Phaser.GameObjects.Graphics,
    player: PlayerSnapshot,
  ): void {
    const hw = playerConfig.halfWidth;
    const protectedNow = player.invulnerabilityTicks > 0;
    const alpha =
      protectedNow &&
      !this.reducedMotion.matches &&
      player.invulnerabilityTicks % shieldBlinkPeriodTicks >=
        shieldBlinkHalfPeriod
        ? 0.55
        : 1;

    this.drawPlayerHull(graphics, player, alpha);
    this.drawPlayerAuras(graphics, player, hw, protectedNow);
  }

  /** Paint the fighter silhouette and inset armor using the collision dimensions. */
  private drawPlayerHull(
    graphics: Phaser.GameObjects.Graphics,
    player: PlayerSnapshot,
    alpha: number,
  ): void {
    const hw = playerConfig.halfWidth;
    const hh = playerConfig.halfHeight;
    graphics.fillStyle(playerHullColor, alpha);
    graphics.fillTriangle(
      player.x,
      player.y - hh,
      player.x - hw,
      player.y + hh,
      player.x + hw,
      player.y + hh,
    );
    // Graphite armor leaves the cyan wing edges visible against the backdrop.
    graphics.fillStyle(0x253a50, alpha);
    graphics.fillTriangle(
      player.x,
      player.y - hh * 0.85,
      player.x - hw * 0.55,
      player.y + hh * 0.85,
      player.x + hw * 0.55,
      player.y + hh * 0.85,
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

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
  drawArmorPips,
  drawBossWarning,
  drawPickupShape,
  drawProjectileShape,
} from "./drawShapes";
import { MotionPreference } from "./MotionPreference";
import { ShipSprites } from "./ShipSprites";

const explosionTicks = 24;
const playerHullColor = 0x72ebd9;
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
  private readonly motion = new MotionPreference();
  private paused = false;
  private player: PlayerSnapshot | undefined;
  private enemies: readonly EnemySnapshot[] = [];
  private boss: BossSnapshot | undefined;
  private pickups: readonly PickupSnapshot[] = [];
  private projectiles: readonly ProjectileSnapshot[] = [];

  /** Subscribe to render snapshots and repaint atomically on `present`. */
  connect(loop: EventLoop<Events>, scene: Phaser.Scene): Unsubscribe {
    const effects = scene.add.graphics();
    const ships = new ShipSprites(scene);
    // Later enemy allocations stay beneath the combat indicators.
    const graphics = scene.add.graphics().setDepth(1);
    const button = document.querySelector<HTMLButtonElement>("#motion-toggle");
    return combineUnsubscribes([
      button ? this.motion.connect(button) : () => undefined,
      this.subscribe(loop),
      loop.on("present", () => this.drawFrame(effects, graphics, ships)),
    ]);
  }

  /** Collect snapshots and age visual effects alongside simulation ticks. */
  private subscribe(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("enemy:killed", ({ x, y, isBoss }) => {
        this.explosions.push({ x, y, radius: isBoss ? 54 : 21, age: 0 });
      }),
      loop.on("run:pauseChanged", ({ paused }) => {
        this.paused = paused;
      }),
      loop.on("advance", () => {
        if (!this.paused) this.ageExplosions();
      }),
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
    ]);
  }

  /** Repaint the entire playfield for the current frame. */
  private drawFrame(
    effects: Phaser.GameObjects.Graphics,
    graphics: Phaser.GameObjects.Graphics,
    ships: ShipSprites,
  ): void {
    effects.clear();
    graphics.clear();
    this.drawExplosions(effects);
    ships.showBoss(this.boss);
    ships.showEnemies(this.enemies);
    ships.showPlayer(this.player, this.playerOpacity());
    if (this.boss) drawBossWarning(graphics, this.boss, this.motion.reduced);
    for (const enemy of this.enemies) {
      if (enemy.maxHp > 1) drawArmorPips(graphics, enemy);
    }
    for (const pickup of this.pickups) drawPickupShape(graphics, pickup);
    for (const shot of this.projectiles) drawProjectileShape(graphics, shot);
    if (this.player && this.player.lives > 0) {
      this.drawNavigationLights(graphics, this.player);
      this.drawPlayerAuras(graphics, this.player);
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
      const size = this.motion.reduced
        ? radius * 0.32
        : radius * (0.28 + fraction);
      graphics.fillStyle(0xea5430, opacity * 0.45);
      graphics.fillCircle(x, y, size);
      graphics.fillStyle(0xffdcaa, opacity);
      graphics.fillCircle(x, y, size * 0.43);
      if (this.motion.reduced) continue;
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

  /** Lower hull opacity during alternate shield frames unless motion is reduced. */
  private playerOpacity(): number {
    const ticks = this.player?.invulnerabilityTicks ?? 0;
    return !this.motion.reduced &&
      ticks % shieldBlinkPeriodTicks >= shieldBlinkHalfPeriod
      ? 0.72
      : 1;
  }

  /** Mark the fighter's wings, nose and tail with small cyan running lights. */
  private drawNavigationLights(
    graphics: Phaser.GameObjects.Graphics,
    player: PlayerSnapshot,
  ): void {
    const { halfWidth, halfHeight } = playerConfig;
    graphics.fillStyle(playerHullColor, this.playerOpacity());
    graphics.fillRect(player.x - 1, player.y - halfHeight + 1, 2, 2);
    graphics.fillRect(player.x - 1, player.y + halfHeight - 3, 2, 2);
    for (const side of [-1, 1]) {
      graphics.fillRect(
        player.x + side * (halfWidth - 2) - 1,
        player.y + 8,
        2,
        2,
      );
    }
  }

  /** Draw post-hit invulnerability, temporary shield, and overcharge rings. */
  private drawPlayerAuras(
    graphics: Phaser.GameObjects.Graphics,
    player: PlayerSnapshot,
  ): void {
    if (player.invulnerabilityTicks > 0) {
      graphics.lineStyle(2, playerHullColor, 0.9);
      graphics.strokeCircle(player.x, player.y, shieldRingRadius);
    }
    if (player.tempShieldTicks > 0) {
      graphics.lineStyle(2, tempShieldColor, 0.95);
      graphics.strokeCircle(player.x, player.y, tempShieldRingRadius);
    }
    if (player.tempOverchargeTicks > 0) {
      graphics.lineStyle(2, overchargeColor, 0.85);
      graphics.strokeCircle(player.x, player.y, playerConfig.halfWidth + 3);
    }
  }
}

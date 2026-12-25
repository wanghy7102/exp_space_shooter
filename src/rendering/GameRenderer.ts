import { drawPickupShape, pickupLabels } from "./Pickups";
import { connectFlight } from "./Flight";
import { connectBossEffects, drawBossDamage } from "./BossEffects";
import { drawPlayerAuras } from "./playerAuras";
import type Phaser from "phaser";
import { drawSatellite } from "./satellite";
import { satelliteConfig, playerConfig } from "../config";
import { getSectorProgress } from "../config/sectorBounds";
import {
  combineUnsubscribes,
  type EventLoop,
  type Unsubscribe,
} from "../events/EventLoop";
import type {
  BossSnapshot,
  BossStagingSnapshot,
  EnemySnapshot,
  Events,
  PickupSnapshot,
  PlayerSnapshot,
  ProjectileSnapshot,
} from "../events/types";
import {
  drawBossWarning,
  drawEnemyDamage,
  drawProjectileShape,
} from "./drawShapes";
import { CombatEffects } from "./effects";
import { MotionPreference } from "./MotionPreference";
import { SectorPanorama } from "./SectorPanorama";
import { ShipSprites } from "./ShipSprites";

const explosionTicks = 24;
const shakeDurationTicks = 6;
const playerHullColor = 0x72ebd9;
const shieldBlinkPeriodTicks = 6;
const shieldBlinkHalfPeriod = shieldBlinkPeriodTicks / 2;

interface Explosion {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  age: number;
}

/** Paint the combat snapshots, layered panoramas, and tick-driven effects. */
export class GameRenderer {
  private readonly explosions: Explosion[] = [];
  private readonly combatEffects = new CombatEffects();
  private readonly panorama = new SectorPanorama();
  private readonly motion = new MotionPreference();
  private paused = false;
  private effectTick = 0;
  private shakeTicks = 0;
  private shakeAmplitudePx = 0;
  private player: PlayerSnapshot | undefined;
  private enemies: readonly EnemySnapshot[] = [];
  private sector = 1;
  private satellite: Events["render:satellite"]["satellite"];
  private boss: BossSnapshot | undefined;
  private staging: BossStagingSnapshot | undefined;
  private pickups: readonly PickupSnapshot[] = [];
  private projectiles: readonly ProjectileSnapshot[] = [];

  /** Subscribe to render snapshots and repaint atomically on `present`. */
  connect(
    loop: EventLoop<Events>,
    scene: Phaser.Scene,
    onPanoramaY?: (y: number, progress: number) => void,
  ): Unsubscribe {
    const margins = document.getElementById("margin-stars");
    const effects = scene.add.graphics();
    const flight = connectFlight(loop, scene, () => this.motion.reduced);
    const ships = new ShipSprites(scene);
    const updateLabels = pickupLabels(scene);
    // Later enemy allocations stay beneath the combat indicators.
    const graphics = scene.add.graphics().setDepth(1);
    const button = document.querySelector<HTMLButtonElement>("#motion-toggle");
    return combineUnsubscribes([
      button ? this.motion.connect(button) : () => undefined,
      flight.disconnect,
      this.subscribe(loop),
      connectBossEffects(loop, scene, () => this.motion.reduced),
      loop.on("present", () => {
        if (margins) {
          margins.style.transform =
            "translateY(" + this.combatEffects.marginOffsetPx + "px)";
        }
        onPanoramaY?.(
          this.panorama.backdropY(this.motion.reduced),
          this.panorama.progress,
        );
        this.drawFrame(scene, effects, graphics, ships, flight.launching());
        updateLabels(flight.launching() ? [] : this.pickups);
      }),
      () => scene.cameras?.main?.setScroll(0, 0),
    ]);
  }

  /** Collect snapshots and age visual effects alongside simulation ticks. */
  private subscribe(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      this.subscribeSnapshots(loop),
      this.subscribeEffects(loop),
    ]);
  }

  /** Subscribe to combat bursts, muzzle flashes, shakes, and pause resets. */
  private subscribeEffects(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("satellite:destroyed", ({ x, y, projectileId, blastRadius }) => {
        const radius =
          projectileId === undefined
            ? 30
            : (blastRadius ?? satelliteConfig.blastRadius);
        this.explosions.push({ x, y, radius, age: 0 });
      }),
      loop.on("enemy:killed", ({ x, y, isBoss }) => {
        this.explosions.push({ x, y, radius: isBoss ? 54 : 21, age: 0 });
      }),
      loop.on("projectile:spawn", ({ owner, x, y, secondary }) => {
        if (owner === "player" && !secondary)
          this.combatEffects.triggerMuzzle(x, y);
      }),
      loop.on("collision:playerShotHitEnemy", ({ x, y }) => {
        if (x !== undefined && y !== undefined) {
          this.combatEffects.triggerHitSpark(x, y);
        }
      }),
      loop.on("player:damaged", () => this.triggerShake(3)),
      loop.on("boss:defeated", () => this.triggerShake(5)),
      loop.on("run:pauseChanged", ({ paused }) => {
        this.paused = paused;
        if (paused) this.resetShake();
      }),
      loop.on("run:ended", () => this.resetShake()),
      loop.on("advance", () => {
        if (!this.paused) this.stepEffects();
      }),
      loop.on("wave:start", ({ seamless }) => {
        if (seamless) return;
        this.explosions.length = 0;
        this.combatEffects.reset();
        this.resetShake();
      }),
    ]);
  }

  /** Capture immutable render snapshots for the next `present` pass. */
  private subscribeSnapshots(loop: EventLoop<Events>): Unsubscribe {
    return combineUnsubscribes([
      loop.on("render:wave", ({ wave }) => {
        this.sector = wave.sector;
        const progress = getSectorProgress(wave.waveNumber);
        this.panorama.setSector(wave.sector, progress);
        this.panorama.setTargetProgress(progress);
      }),
      loop.on("render:bossStaging", ({ staging }) => {
        this.staging = staging;
      }),
      loop.on("render:satellite", ({ satellite }) => {
        this.satellite = satellite;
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

  /** Clear active shake timer and amplitude so later smaller hits use their own amplitude. */
  private resetShake(): void {
    this.shakeTicks = 0;
    this.shakeAmplitudePx = 0;
  }

  /** Start a brief reduced-motion-safe camera micro-shake impulse. */
  private triggerShake(amplitudePx: number): void {
    if (this.motion.reduced) return;
    this.shakeTicks = shakeDurationTicks;
    this.shakeAmplitudePx = Math.max(this.shakeAmplitudePx, amplitudePx);
  }

  /** Advance explosions, panorama parallax, muzzle flash, hit sparks, and shake decay. */
  private stepEffects(): void {
    this.effectTick += 1;
    this.ageExplosions();
    this.combatEffects.tick(this.motion.reduced);
    const bossActive = Boolean(this.boss || this.staging);
    this.panorama.tick(bossActive, this.motion.reduced);
    if (this.shakeTicks > 0) {
      this.shakeTicks -= 1;
      if (this.shakeTicks === 0) this.shakeAmplitudePx = 0;
    }
  }

  /** Apply deterministic micro-shake camera offset or reset to origin. */
  private applyCameraShake(scene: Phaser.Scene): void {
    const camera = scene.cameras?.main;
    if (!camera) return;
    if (this.motion.reduced || this.paused || this.shakeTicks <= 0) {
      camera.setScroll(0, 0);
      return;
    }
    const sign = this.shakeTicks % 2 === 0 ? 1 : -1;
    const decay = this.shakeTicks / shakeDurationTicks;
    const offset = Math.round(this.shakeAmplitudePx * decay) * sign;
    camera.setScroll(offset, Math.round(offset * 0.5));
  }

  /** Repaint the entire playfield for the current frame. */
  private drawFrame(
    scene: Phaser.Scene,
    effects: Phaser.GameObjects.Graphics,
    graphics: Phaser.GameObjects.Graphics,
    ships: ShipSprites,
    launching: boolean,
  ): void {
    this.applyCameraShake(scene);
    effects.clear();
    graphics.clear();
    this.panorama.drawLayers(effects, this.motion.reduced);
    this.combatEffects.drawStars(effects);
    this.drawExplosions(effects);
    if (launching) {
      ships.showPlayer(undefined, 0);
      return;
    }
    if (this.player && this.player.lives > 0) {
      this.combatEffects.drawThrusterPlume(
        effects,
        this.player,
        this.motion.reduced,
      );
    }
    ships.showBoss(this.boss);
    ships.showEnemies(this.enemies, this.sector);
    ships.showPlayer(this.player, this.playerOpacity());
    this.drawIndicators(graphics);
  }

  /** Draw combat feedback above ship sprites in impact order (no enemy health bars/pips). */
  private drawIndicators(graphics: Phaser.GameObjects.Graphics): void {
    if (this.boss) {
      drawBossDamage(graphics, this.boss);
      drawBossWarning(graphics, this.boss, this.motion.reduced);
      this.combatEffects.drawBossBar(graphics, this.boss, this.motion.reduced);
    }
    for (const enemy of this.enemies) {
      drawEnemyDamage(graphics, enemy, this.effectTick, this.motion.reduced);
    }
    drawSatellite(graphics, this.satellite);
    for (const pickup of this.pickups) drawPickupShape(graphics, pickup);
    for (const shot of this.projectiles) drawProjectileShape(graphics, shot);
    this.combatEffects.drawImpacts(graphics, this.motion.reduced);
    if (this.player && this.player.lives > 0) {
      this.drawNavigationLights(graphics, this.player);
      drawPlayerAuras(graphics, this.player);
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
}

import type Phaser from "phaser";
import { playerConfig, viewport } from "../config";
import { computePlayerStats } from "../config/campaign";
import type { BossSnapshot, PlayerSnapshot } from "../events/types";

// Palette carefully avoids player hull cyan (0x72ebd9 ±20) so M1 canvas scanners stay clean.
const farStarColor = 0xd8e8ff;
const nearStarColor = 0x9bb4d4;
const thrusterOuterColor = 0x4da6ff;
const thrusterCoreColor = 0xe8f4ff;
const muzzleOuterColor = 0xffe066;
const muzzleCoreColor = 0xfff6d1;
const sparkOuterColor = 0xff8c42;
const sparkCoreColor = 0xffe066;
const bossBarBgColor = 0x111c2e;
const bossBarFillColor = 0xe04868;
const bossBarBorderColor = 0x592238;
const bossBarAlertColor = 0xffe066;

const muzzleFlashTicks = 3;
const hitSparkTicks = 5;
const bossBarMarginX = 128;
const bossBar = {
  x: bossBarMarginX,
  y: 17,
  width: viewport.width - bossBarMarginX * 2,
  height: 5,
} as const;

interface Star {
  readonly x: number;
  readonly baseY: number;
  readonly radius: number;
  readonly speed: number;
  readonly alpha: number;
  readonly color: number;
}

interface HitSpark {
  readonly x: number;
  readonly y: number;
  age: number;
}

/** Generate a deterministic two-layer parallax starfield without Math.random(). */
function createStarfield(): readonly Star[] {
  const stars: Star[] = [];
  const farCount = 26;
  const nearCount = 16;
  for (let i = 0; i < farCount; i++) {
    stars.push({
      x: ((i * 197 + 43) % (viewport.width - 16)) + 8,
      baseY: (i * 131 + 29) % viewport.height,
      radius: 1,
      speed: 0.45,
      alpha: 0.34,
      color: farStarColor,
    });
  }
  for (let i = 0; i < nearCount; i++) {
    stars.push({
      x: ((i * 251 + 89) % (viewport.width - 16)) + 8,
      baseY: (i * 179 + 61) % viewport.height,
      radius: 1.5,
      speed: 1.15,
      alpha: 0.56,
      color: nearStarColor,
    });
  }
  return stars;
}

/**
 * Own tick-driven combat juice visuals: scrolling parallax starfield, thruster
 * plume, muzzle flashes, exact-coordinate impact sparks, and diegetic boss bar.
 */
export class CombatEffects {
  private readonly stars = createStarfield();
  private readonly sparks: HitSpark[] = [];
  private starScrollTick = 0;
  private muzzleTicks = 0;
  private muzzleX = playerConfig.startX;
  private muzzleY = playerConfig.startY;
  private plumeTick = 0;

  /** Reset transient flashes and sparks on hard scene restarts or non-seamless waves. */
  reset(): void {
    this.sparks.length = 0;
    this.muzzleTicks = 0;
  }

  /** Advance parallax scrolling, plume flicker, muzzle flash, and hit sparks by one tick. */
  tick(reducedMotion: boolean): void {
    if (!reducedMotion) {
      this.starScrollTick += 1;
      this.plumeTick += 1;
    }
    if (this.muzzleTicks > 0) this.muzzleTicks -= 1;
    for (const spark of this.sparks) spark.age += 1;
    while ((this.sparks[0]?.age ?? 0) >= hitSparkTicks) this.sparks.shift();
  }

  /** Trigger a short muzzle flash just above the player's nose cannon. */
  triggerMuzzle(x: number, y: number): void {
    this.muzzleX = x;
    this.muzzleY = y;
    this.muzzleTicks = muzzleFlashTicks;
  }

  /** Spawn impact sparks at the exact collision coordinate. */
  triggerHitSpark(x: number, y: number): void {
    this.sparks.push({ x, y, age: 0 });
  }

  /** Match the margin starfield to the same pause-aware simulation clock. */
  get marginOffsetPx(): number {
    return (this.starScrollTick * 0.25) % 320;
  }

  /** Paint the two-layer parallax starfield behind all ships and explosions. */
  drawStars(graphics: Phaser.GameObjects.Graphics): void {
    for (const star of this.stars) {
      const y =
        (star.baseY + this.starScrollTick * star.speed) % viewport.height;
      graphics.fillStyle(star.color, star.alpha);
      graphics.fillCircle(star.x, y, star.radius);
    }
  }

  /** Draw the player's animated thruster plume (boosted after Thruster Boost). */
  drawThrusterPlume(
    graphics: Phaser.GameObjects.Graphics,
    player: PlayerSnapshot,
    reducedMotion: boolean,
  ): void {
    const boosted = computePlayerStats(player.upgrades, false).hasThrusterBoost;
    const baseLen = boosted ? 18 : 12;
    const flicker = reducedMotion ? 0 : (this.plumeTick % 4) * 2.2;
    const len = baseLen + flicker;
    const halfW = boosted ? 5 : 4;
    const topY = player.y + playerConfig.halfHeight - 1;
    graphics.fillStyle(thrusterOuterColor, boosted ? 0.88 : 0.72);
    graphics.fillTriangle(
      player.x - halfW,
      topY,
      player.x + halfW,
      topY,
      player.x,
      topY + len,
    );
    graphics.fillStyle(thrusterCoreColor, 0.92);
    graphics.fillTriangle(
      player.x - halfW * 0.48,
      topY,
      player.x + halfW * 0.48,
      topY,
      player.x,
      topY + len * 0.62,
    );
  }

  /** Draw the brief muzzle flash and impact sparks on top of ships. */
  drawImpacts(
    graphics: Phaser.GameObjects.Graphics,
    reducedMotion: boolean,
  ): void {
    if (this.muzzleTicks > 0) {
      const alpha = this.muzzleTicks / muzzleFlashTicks;
      graphics.fillStyle(muzzleOuterColor, alpha * 0.75);
      graphics.fillCircle(this.muzzleX, this.muzzleY, 6 + alpha * 3);
      graphics.fillStyle(muzzleCoreColor, alpha);
      graphics.fillCircle(this.muzzleX, this.muzzleY, 3);
    }
    for (const spark of this.sparks) {
      this.drawSpark(graphics, spark, reducedMotion);
    }
  }

  /** Render one hit spark burst or static reduced-motion impact ring. */
  private drawSpark(
    graphics: Phaser.GameObjects.Graphics,
    spark: HitSpark,
    reducedMotion: boolean,
  ): void {
    const progress = spark.age / hitSparkTicks;
    const alpha = 1 - progress;
    if (reducedMotion) {
      graphics.lineStyle(2, sparkCoreColor, alpha);
      graphics.strokeCircle(spark.x, spark.y, 10);
      return;
    }
    const radius = 5 + progress * 12;
    graphics.fillStyle(sparkOuterColor, alpha * 0.85);
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3 + 0.3;
      graphics.fillCircle(
        spark.x + Math.cos(angle) * radius,
        spark.y + Math.sin(angle) * radius,
        1.8,
      );
    }
    graphics.fillStyle(sparkCoreColor, alpha);
    graphics.fillCircle(spark.x, spark.y, 4 * alpha + 1.5);
  }

  /** Draw the diegetic top-of-canvas boss health bar with attack telegraph border. */
  drawBossBar(
    graphics: Phaser.GameObjects.Graphics,
    boss: BossSnapshot,
    reducedMotion: boolean,
  ): void {
    const ratio = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
    const pulseOn =
      !reducedMotion && boss.telegraphing && this.plumeTick % 12 < 6;
    const borderColor = boss.telegraphing
      ? pulseOn
        ? bossBarAlertColor
        : bossBarFillColor
      : bossBarBorderColor;
    graphics.fillStyle(bossBarBgColor, 0.85);
    graphics.fillRect(bossBar.x, bossBar.y, bossBar.width, bossBar.height);
    graphics.fillStyle(bossBarFillColor, 0.95);
    graphics.fillRect(
      bossBar.x + 1,
      bossBar.y + 1,
      Math.max(0, (bossBar.width - 2) * ratio),
      bossBar.height - 2,
    );
    graphics.lineStyle(boss.telegraphing ? 2 : 1, borderColor, 0.98);
    graphics.strokeRect(bossBar.x, bossBar.y, bossBar.width, bossBar.height);
  }
}
